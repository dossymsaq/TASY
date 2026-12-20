// «НЕМЕУРІН» қайырымдылық қорының сервері.
// Тәуелділіксіз: Node.js 22+ (node:http, node:sqlite). Іске қосу: node server.js
// Қор шотындағы сома барлық ашық беттерге Server-Sent Events арқылы тікелей жіберіледі.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 3100);
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'charity.sqlite');
const GOAL = Number(process.env.GOAL || 50_000_000);          // жылдық мақсат, ₸
const DEMO = process.env.DEMO === '1';                         // кездейсоқ садақалар (тек көрсету үшін)
const PUBLIC = path.join(__dirname, 'public');

const PROJECTS = [
  { id: 'school', title: 'Ауыл мектебіне кітапхана', text: 'Шалғай ауылдағы мектепке 2 000 кітап, сөрелер мен компьютерлер.', goal: 3_500_000, color: '#f2b632' },
  { id: 'winter', title: 'Балаларға қысқы киім', text: 'Көпбалалы отбасылардағы 400 балаға күртке, етік және бөрік.', goal: 6_000_000, color: '#2b8fd6' },
  { id: 'health', title: 'Науқас балалардың емі', text: 'Ота мен оңалтуды қажет ететін балалардың ем ақысын төлеу.', goal: 15_000_000, color: '#e8486f' },
];

const db = new DatabaseSync(DB_FILE);
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS donations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL CHECK (amount > 0),
  project TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT 'kaspi',
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('pending','paid','failed')),
  donor_key TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_don_status ON donations(status, created_at);
`);

function stats() {
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const t = db.prepare(`SELECT COALESCE(SUM(amount),0) total, COUNT(*) count,
      COUNT(DISTINCT CASE WHEN donor_key<>'' THEN donor_key ELSE id END) donors FROM donations WHERE status='paid'`).get();
  const today = db.prepare(`SELECT COALESCE(SUM(amount),0) s FROM donations WHERE status='paid' AND created_at>=?`).get(midnight.getTime()).s;
  const byProj = Object.fromEntries(db.prepare(`SELECT project, SUM(amount) s FROM donations WHERE status='paid' GROUP BY project`).all().map(r => [r.project, r.s]));
  return {
    total: t.total, count: t.count, donors: t.donors, today, goal: GOAL,
    projects: PROJECTS.map(p => ({ ...p, raised: byProj[p.id] || 0 })),
  };
}
// Сайтта тек «Жалғас С.» түрінде көрсетіледі; толық аты-жөні мен сомасы — тек басшыға.
function shortName(full) {
  const w = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '';
  return w.length > 1 ? `${w[0]} ${w[1][0].toUpperCase()}.` : w[0];
}
const publicRow = r => ({ id: r.id, name: shortName(r.name), project: r.project, at: r.at });
function recent() {
  return db.prepare(`SELECT id, name, project, created_at at FROM donations WHERE status='paid' ORDER BY created_at DESC LIMIT 20`).all().map(publicRow);
}

// ---- Тікелей ағын (SSE) ----
const clients = new Set();
function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 25_000);

// ---- Төлем ----
// Қазір тест режимі: төлем бірден «төленді» болады.
// Нақты іске қосу үшін: Kaspi Pay / Freedom Pay / Halyk ePay шартын жасап,
// createPayment() ішінде төлем сілтемесін қайтарып, status='pending' сақтаңыз,
// ал банктің webhook-ы келгенде markPaid(id) шақырыңыз (төменде /api/webhook).
function markPaid(id) {
  const r = db.prepare(`UPDATE donations SET status='paid' WHERE id=? AND status='pending'`).run(id);
  if (r.changes) announce(id);
}
function announce(id) {
  const d = db.prepare(`SELECT id, name, project, created_at at FROM donations WHERE id=?`).get(id);
  broadcast('donation', { donation: publicRow(d), stats: stats() });
}
function createDonation({ amount, name, project, method, donorKey }) {
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO donations (id,name,amount,project,method,status,donor_key,created_at) VALUES (?,?,?,?,?,'paid',?,?)`)
    .run(id, name, amount, project, method, donorKey, Date.now());
  announce(id);
  return { id };
}

// ---- HTTP ----
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise((ok, fail) => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 10_000) { fail(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch (e) { fail(e); } });
  });
}
// ---- Басшы (админ) ----
// Құпиясөз ADMIN_PASSWORD айнымалысынан алынады; берілмесе, іске қосқанда консольге шығады.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
const adminSessions = new Map(); // token -> мерзімі
const sha = x => crypto.createHash('sha256').update(String(x)).digest();
function isAdmin(req) {
  const m = /(?:^|;\s*)adm=([\w-]+)/.exec(req.headers.cookie || '');
  const exp = m && adminSessions.get(m[1]);
  if (!exp || exp < Date.now()) { if (m) adminSessions.delete(m[1]); return false; }
  return true;
}
function adminData(q) {
  const where = q ? `AND (name LIKE ? OR CAST(amount AS TEXT) LIKE ?)` : '';
  const args = q ? [`%${q}%`, `%${q}%`] : [];
  const rows = db.prepare(`SELECT id, name, amount, project, method, status, created_at at FROM donations
    WHERE 1=1 ${where} ORDER BY created_at DESC LIMIT 500`).all(...args);
  return { ...stats(), rows };
}

const hits = new Map(); // қарапайым шектеу: бір IP-ден минутына 10 садақа
function limited(ip) {
  const now = Date.now(), a = (hits.get(ip) || []).filter(t => now - t < 60_000);
  a.push(now); hits.set(ip, a);
  return a.length > 10;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/stats' && req.method === 'GET') return json(res, 200, { ...stats(), recent: recent() });

    if (url.pathname === '/api/stream') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write(`event: snapshot\ndata: ${JSON.stringify({ ...stats(), recent: recent() })}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }

    if (url.pathname === '/api/donate' && req.method === 'POST') {
      const ip = req.socket.remoteAddress || '';
      if (limited(ip)) return json(res, 429, { error: 'Тым көп сұраныс, сәл күтіңіз' });
      const b = await readBody(req);
      const amount = Math.round(Number(b.amount));
      if (!Number.isFinite(amount) || amount < 100 || amount > 10_000_000) return json(res, 400, { error: 'Сома 100 ₸ мен 10 000 000 ₸ аралығында болуы керек' });
      const project = PROJECTS.some(p => p.id === b.project) ? b.project : '';
      const name = String(b.name || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
      const method = b.method === 'card' ? 'card' : 'kaspi';
      const donorKey = name ? crypto.createHash('sha256').update(name.toLowerCase() + ip).digest('hex').slice(0, 16) : '';
      return json(res, 200, createDonation({ amount, name, project, method, donorKey }));
    }

    if (url.pathname === '/api/admin/login' && req.method === 'POST') {
      const ip = req.socket.remoteAddress || '';
      if (limited('login:' + ip)) return json(res, 429, { error: 'Тым көп әрекет, бір минут күтіңіз' });
      const b = await readBody(req);
      if (!crypto.timingSafeEqual(sha(b.password || ''), sha(ADMIN_PASSWORD))) return json(res, 401, { error: 'Құпиясөз қате' });
      const token = crypto.randomBytes(24).toString('base64url');
      adminSessions.set(token, Date.now() + 12 * 3600_000);
      res.setHeader('Set-Cookie', `adm=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${process.env.HTTPS === '1' ? '; Secure' : ''}`);
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/admin/logout' && req.method === 'POST') {
      const m = /(?:^|;\s*)adm=([\w-]+)/.exec(req.headers.cookie || ''); if (m) adminSessions.delete(m[1]);
      res.setHeader('Set-Cookie', 'adm=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/admin/donations' && req.method === 'GET') {
      if (!isAdmin(req)) return json(res, 401, { error: 'Кіру қажет' });
      return json(res, 200, adminData(String(url.searchParams.get('q') || '').slice(0, 40)));
    }
    if (url.pathname === '/admin') { url.pathname = '/admin.html'; }

    if (url.pathname === '/api/webhook' && req.method === 'POST') {
      // Банк қосылғанда: қолтаңбаны (signature) тексеріп, markPaid(id) шақыру керек.
      return json(res, 501, { error: 'Төлем жүйесі әлі қосылмаған' });
    }

    // статикалық файлдар
    const file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Табылмады'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    json(res, 400, { error: 'Сұраныс қате' });
  }
});

if (DEMO) {
  const names = ['Айгерім Бекова', 'Нұрлан Сапаров', 'Әсел Қайратқызы', 'Ерлан Төлеуов', 'Дана Маратқызы', 'Бауыржан Жұмабаев', '', 'Жалғас Серікұлы', ''];
  const amts = [500, 1000, 2000, 2000, 5000, 5000, 10000, 20000];
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const tick = () => {
    const name = pick(names);  // демо
    createDonation({ amount: pick(amts), name, project: pick(['', ...PROJECTS.map(p => p.id)]), method: 'kaspi', donorKey: name || '' });
    setTimeout(tick, 3000 + Math.random() * 4000);
  };
  setTimeout(tick, 3000);
}

if (require.main === module) server.listen(PORT, () => {
  console.log(`НЕМЕУРІН: http://localhost:${PORT}${DEMO ? '  (DEMO режимі)' : ''}`);
  console.log(`Басшы беті: http://localhost:${PORT}/admin`);
  if (!process.env.ADMIN_PASSWORD) console.log(`Басшы құпиясөзі (уақытша, ADMIN_PASSWORD орнатыңыз): ${ADMIN_PASSWORD}`);
});
module.exports = { server, db, stats };
