// «НЕМЕУРІН» қайырымдылық қорының сервері. Қор тек баспана алып береді.
// Тәуелділіксіз: Node.js 22.5+ (node:http, node:sqlite). Іске қосу: node server.js
// - Қор шотындағы жалпы сома барлық ашық беттерге тікелей (SSE) жіберіледі.
// - Сайтта садақа берушінің тек «Жалғас С.» түріндегі аты шығады, сомасы — тек басшыға.
// - Кезектегі мұқтаж отбасылар тізімін тек садақа берген адам (жеке коды бар) көреді.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 3100);
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'charity.sqlite');
const DEMO = process.env.DEMO === '1';                         // кездейсоқ садақалар (тек көрсету үшін)
const SECURE = process.env.HTTPS === '1' ? '; Secure' : '';
const PUBLIC = path.join(__dirname, 'public');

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
CREATE TABLE IF NOT EXISTS queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,              -- басшы толық жазады; садақа берушілерге «Айгүл Б.» болып көрінеді
  family TEXT NOT NULL DEFAULT '', -- «Ана және 4 бала»
  city TEXT NOT NULL DEFAULT '',
  story TEXT NOT NULL DEFAULT '',  -- қысқа жағдайы (мекенжай, телефон жазылмайды)
  need TEXT NOT NULL DEFAULT '',   -- «2 бөлмелі пәтер»
  price INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','housed')),
  housed_at INTEGER,
  created_at INTEGER NOT NULL
);
`);
// ескі нұсқадан көшу: садақаға жеке код бағаны
if (!db.prepare(`PRAGMA table_info(donations)`).all().some(c => c.name === 'donor_code')) {
  db.exec(`ALTER TABLE donations ADD COLUMN donor_code TEXT NOT NULL DEFAULT ''`);
}
db.exec(`CREATE INDEX IF NOT EXISTS idx_don_code ON donations(donor_code)`);
db.exec(`CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL DEFAULT '',
  pass TEXT NOT NULL,              -- scrypt: salt$hash
  created_at INTEGER NOT NULL
)`);

// ---- Көмекші функциялар ----
function shortName(full) {
  const w = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '';
  return w.length > 1 ? `${w[0]} ${w[1][0].toUpperCase()}.` : w[0];
}
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.randomBytes(8), b => CODE_ABC[b % CODE_ABC.length]).join('');
const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const showCode = c => c.slice(0, 4) + '-' + c.slice(4);
const cookie = (req, k) => (new RegExp(`(?:^|;\\s*)${k}=([\\w-]+)`).exec(req.headers.cookie || '') || [])[1];

// ---- Санақ ----
function stats() {
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const t = db.prepare(`SELECT COALESCE(SUM(amount),0) total, COUNT(*) count,
      COUNT(DISTINCT CASE WHEN donor_code<>'' THEN donor_code WHEN donor_key<>'' THEN donor_key ELSE id END) donors
      FROM donations WHERE status='paid'`).get();
  const today = db.prepare(`SELECT COALESCE(SUM(amount),0) s FROM donations WHERE status='paid' AND created_at>=?`).get(midnight.getTime()).s;
  const q = db.prepare(`SELECT
      COALESCE(SUM(status='waiting'),0) waiting, COALESCE(SUM(status='housed'),0) housed,
      COALESCE(SUM(CASE WHEN status='housed' THEN price END),0) spent FROM queue`).get();
  const next = db.prepare(`SELECT price FROM queue WHERE status='waiting' ORDER BY position LIMIT 1`).get();
  return {
    total: t.total, count: t.count, donors: t.donors, today,
    waiting: q.waiting, housed: q.housed,
    balance: Math.max(0, t.total - q.spent),   // қордағы қалдық (алынған баспаналардан кейін)
    nextPrice: next ? next.price : 0,          // кезектегі бірінші отбасының баспанасының құны
  };
}
const publicRow = r => ({ id: r.id, name: shortName(r.name), at: r.at });
function recent() {
  return db.prepare(`SELECT id, name, created_at at FROM donations WHERE status='paid' ORDER BY created_at DESC LIMIT 20`).all().map(publicRow);
}

// ---- Тікелей ағын (SSE) ----
const clients = new Set();
function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}
const pushStats = () => broadcast('stats', stats());
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 25_000);

// ---- Төлем ----
// Төлем Kaspi-дің тұрақты төлем сілтемесі арқылы өтеді (index.html, KASPI_URL).
// Сайт садақаны «күтуде» (pending) деп жазады. Қор басшысы Kaspi-ден ақшаның түскенін көріп,
// кабинетте «Төленді» басқанда ғана сома санауышқа қосылып, садақа берушіге кезек ашылады.
// Kaspi Pay API (webhook) қосылса, markPaid(id)-ті сол жерден шақыруға болады.
function setStatus(id, status) {
  const old = db.prepare(`SELECT status FROM donations WHERE id=?`).get(id);
  if (!old) return false;
  if (old.status === status) return true;
  db.prepare(`UPDATE donations SET status=? WHERE id=?`).run(status, id);
  if (status === 'paid') announce(id); else if (old.status === 'paid') pushStats();
  return true;
}
const markPaid = id => setStatus(id, 'paid');
function announce(id) {
  const d = db.prepare(`SELECT id, name, created_at at FROM donations WHERE id=?`).get(id);
  broadcast('donation', { donation: publicRow(d), stats: stats() });
}
function createDonation({ amount, name, method, donorKey, code, status = 'pending' }) {
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO donations (id,name,amount,method,status,donor_key,donor_code,created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(id, name, amount, method, status, donorKey, code, Date.now());
  if (status === 'paid') announce(id);
  return { id, code: showCode(code), status };
}
// Код тек төленген садақаға тиесілі болса ғана жарамды
const validCode = c => c.length === 8 && !!db.prepare(`SELECT 1 FROM donations WHERE donor_code=? AND status='paid' LIMIT 1`).get(c);
const isDonor = req => { const c = normCode(cookie(req, 'donor')); return validCode(c) ? c : ''; };
// төлемі әлі расталмаған код (садақа жазылған, бірақ басшы растамаған)
const pendingCode = c => c.length === 8 && !validCode(c) && !!db.prepare(`SELECT 1 FROM donations WHERE donor_code=? AND status='pending' LIMIT 1`).get(c);
const knownCode = c => c.length === 8 && !!db.prepare(`SELECT 1 FROM donations WHERE donor_code=? LIMIT 1`).get(c);
const donorCookie = c => `donor=${c}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${365 * 86400}${SECURE}`;

// ---- Кезек ----
const Q_FIELDS = ['name', 'family', 'city', 'story', 'need', 'price'];
function queueForDonors() {
  const rows = db.prepare(`SELECT id, position, name, family, city, story, need, price, status, housed_at, created_at FROM queue
    ORDER BY status='housed', CASE WHEN status='waiting' THEN position END, housed_at DESC`).all();
  let n = 0;
  return rows.map(r => ({ ...r, name: shortName(r.name), place: r.status === 'waiting' ? ++n : null, position: undefined }));
}
function queueReadBody(b) {
  const o = {
    name: clean(b.name, 60), family: clean(b.family, 80), city: clean(b.city, 40),
    story: clean(b.story, 400), need: clean(b.need, 80), price: Math.max(0, Math.round(Number(b.price) || 0)),
  };
  if (!o.name) throw new Error('Аты-жөнін жазыңыз');
  return o;
}
function renumber() {
  db.prepare(`SELECT id FROM queue WHERE status='waiting' ORDER BY position, id`).all()
    .forEach((r, i) => db.prepare(`UPDATE queue SET position=? WHERE id=?`).run(i + 1, r.id));
}

// ---- Басшы (админ) ----
// Құпиясөздер scrypt арқылы тұзбен хэштеліп сақталады, ашық түрде ешқайда жазылмайды.
function hashPass(pw) {
  const salt = crypto.randomBytes(16);
  return salt.toString('base64url') + '$' + crypto.scryptSync(String(pw), salt, 32).toString('base64url');
}
function checkPass(pw, stored) {
  const [salt, h] = String(stored).split('$');
  const got = crypto.scryptSync(String(pw), Buffer.from(salt || '', 'base64url'), 32), want = Buffer.from(h || '', 'base64url');
  return want.length === got.length && crypto.timingSafeEqual(got, want);
}
const DUMMY_HASH = hashPass(crypto.randomBytes(8)); // жоқ логинге де уақыт бірдей кетсін
const LOGIN_RE = /^[a-z0-9._-]{3,32}$/i;
const passProblem = pw => String(pw || '').length < 10 ? 'Құпиясөз кемінде 10 таңбадан тұруы керек' : '';
let firstAdmin = null;
if (!db.prepare(`SELECT COUNT(*) n FROM admins`).get().n) {
  const login = LOGIN_RE.test(process.env.ADMIN_LOGIN || '') ? process.env.ADMIN_LOGIN : 'admin';
  const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url');
  db.prepare(`INSERT INTO admins (login,name,pass,created_at) VALUES (?,?,?,?)`).run(login, 'Қор басшысы', hashPass(password), Date.now());
  firstAdmin = { login, password: process.env.ADMIN_PASSWORD ? null : password };
}
const adminSessions = new Map(); // token -> {exp, id}
function currentAdmin(req) {
  const t = cookie(req, 'adm'), s = t && adminSessions.get(t);
  if (!s || s.exp < Date.now()) { if (t) adminSessions.delete(t); return null; }
  const a = db.prepare(`SELECT id, login, name FROM admins WHERE id=?`).get(s.id);
  if (!a) adminSessions.delete(t);
  return a || null;
}
const dropSessions = (id, keep) => { for (const [t, s] of adminSessions) if (s.id === id && t !== keep) adminSessions.delete(t); };
const adminList = () => db.prepare(`SELECT id, login, name, created_at FROM admins ORDER BY id`).all();
function adminDonations(q, status) {
  let where = q ? `AND (name LIKE ? OR CAST(amount AS TEXT) LIKE ? OR donor_code LIKE ?)` : '';
  const args = q ? [`%${q}%`, `%${q}%`, `%${normCode(q) || q}%`] : [];
  if (['pending', 'paid', 'failed'].includes(status)) { where += ` AND status=?`; args.push(status); }
  const rows = db.prepare(`SELECT id, name, amount, method, status, donor_code code, created_at at FROM donations
    WHERE 1=1 ${where} ORDER BY created_at DESC LIMIT 500`).all(...args).map(r => ({ ...r, code: r.code ? showCode(r.code) : '' }));
  const pending = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(amount),0) s FROM donations WHERE status='pending'`).get();
  return { ...stats(), pendingCount: pending.n, pendingSum: pending.s, rows };
}
const adminQueue = () => db.prepare(`SELECT * FROM queue ORDER BY status='housed', position, housed_at DESC`).all();

// ---- HTTP ----
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise((ok, fail) => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 20_000) { fail(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch (e) { fail(e); } });
  });
}
const hits = new Map(); // қарапайым шектеу: бір кілтке минутына 10 сұраныс
function limited(key) {
  const now = Date.now(), a = (hits.get(key) || []).filter(t => now - t < 60_000);
  a.push(now); hits.set(key, a);
  return a.length > 10;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = req.socket.remoteAddress || '';
  const p = url.pathname, M = req.method;
  try {
    // --- ашық ---
    if (p === '/api/stats' && M === 'GET') return json(res, 200, { ...stats(), recent: recent(), donor: !!isDonor(req), pending: pendingCode(normCode(cookie(req, 'donor'))) });

    if (p === '/api/stream') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write(`event: snapshot\ndata: ${JSON.stringify({ ...stats(), recent: recent() })}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }

    if (p === '/api/donate' && M === 'POST') {
      if (limited('don:' + ip)) return json(res, 429, { error: 'Тым көп сұраныс, сәл күтіңіз' });
      const b = await readBody(req);
      const amount = Math.round(Number(b.amount));
      if (!Number.isFinite(amount) || amount < 100 || amount > 10_000_000) return json(res, 400, { error: 'Сома 100 ₸ мен 10 000 000 ₸ аралығында болуы керек' });
      const name = clean(b.name, 60);
      const method = 'kaspi';
      const donorKey = name ? crypto.createHash('sha256').update(name.toLowerCase() + ip).digest('hex').slice(0, 16) : '';
      const old = normCode(cookie(req, 'donor'));
      const code = knownCode(old) ? old : newCode();   // бұрын садақа берген болса — сол код
      const r = createDonation({ amount, name, method, donorKey, code });
      res.setHeader('Set-Cookie', donorCookie(code));
      return json(res, 200, r);
    }

    // --- садақа берушілерге: кезек ---
    if (p === '/api/donor/login' && M === 'POST') {
      if (limited('code:' + ip)) return json(res, 429, { error: 'Тым көп әрекет, бір минут күтіңіз' });
      const c = normCode((await readBody(req)).code);
      if (pendingCode(c)) {
        res.setHeader('Set-Cookie', donorCookie(c));
        return json(res, 202, { pending: true, code: showCode(c) });
      }
      if (!validCode(c)) return json(res, 401, { error: 'Мұндай код табылмады' });
      res.setHeader('Set-Cookie', donorCookie(c));
      return json(res, 200, { ok: true, code: showCode(c) });
    }
    if (p === '/api/queue' && M === 'GET') {
      const c = isDonor(req);
      if (!c) {
        const pc = normCode(cookie(req, 'donor'));
        if (pendingCode(pc)) return json(res, 403, { pending: true, code: showCode(pc), error: 'Төлеміңіз расталған соң тізім ашылады' });
        return json(res, 401, { error: 'Тізімді тек садақа берген жандар көре алады' });
      }
      return json(res, 200, { code: showCode(c), queue: queueForDonors(), stats: stats() });
    }

    // --- басшы ---
    if (p === '/api/admin/login' && M === 'POST') {
      if (limited('login:' + ip)) return json(res, 429, { error: 'Тым көп әрекет, бір минут күтіңіз' });
      const b = await readBody(req);
      const a = db.prepare(`SELECT * FROM admins WHERE login=?`).get(clean(b.login, 40));
      const ok = checkPass(b.password || '', a ? a.pass : DUMMY_HASH);
      if (!a || !ok) return json(res, 401, { error: 'Логин немесе құпиясөз қате' });
      const token = crypto.randomBytes(24).toString('base64url');
      adminSessions.set(token, { exp: Date.now() + 12 * 3600_000, id: a.id });
      res.setHeader('Set-Cookie', `adm=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${SECURE}`);
      return json(res, 200, { ok: true });
    }
    if (p === '/api/admin/logout' && M === 'POST') {
      const t = cookie(req, 'adm'); if (t) adminSessions.delete(t);
      res.setHeader('Set-Cookie', 'adm=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
      return json(res, 200, { ok: true });
    }
    if (p.startsWith('/api/admin/')) {
      const me = currentAdmin(req);
      if (!me) return json(res, 401, { error: 'Кіру қажет' });
      if (M !== 'GET' && !/application\/json/.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'JSON қажет' });
      if (p === '/api/admin/me' && M === 'GET') return json(res, 200, me);
      if (p === '/api/admin/password' && M === 'POST') {
        if (limited('pw:' + me.id)) return json(res, 429, { error: 'Тым көп әрекет, бір минут күтіңіз' });
        const b = await readBody(req), row = db.prepare(`SELECT pass FROM admins WHERE id=?`).get(me.id);
        if (!checkPass(b.old || '', row.pass)) return json(res, 400, { error: 'Қазіргі құпиясөз қате' });
        const bad = passProblem(b.password); if (bad) return json(res, 400, { error: bad });
        db.prepare(`UPDATE admins SET pass=? WHERE id=?`).run(hashPass(b.password), me.id);
        dropSessions(me.id, cookie(req, 'adm')); // басқа құрылғылардағы кірулер жабылады
        return json(res, 200, { ok: true });
      }
      if (p === '/api/admin/users' && M === 'GET') return json(res, 200, { me: me.id, users: adminList() });
      if (p === '/api/admin/users' && M === 'POST') {
        const b = await readBody(req), login = String(b.login || '').trim();
        if (!LOGIN_RE.test(login)) return json(res, 400, { error: 'Логин: 3–32 латын әрпі, сан, нүкте, сызықша' });
        const bad = passProblem(b.password); if (bad) return json(res, 400, { error: bad });
        if (db.prepare(`SELECT 1 FROM admins WHERE login=?`).get(login)) return json(res, 400, { error: 'Мұндай логин бар' });
        db.prepare(`INSERT INTO admins (login,name,pass,created_at) VALUES (?,?,?,?)`).run(login, clean(b.name, 60), hashPass(b.password), Date.now());
        return json(res, 200, { ok: true });
      }
      const um = /^\/api\/admin\/users\/(\d+)$/.exec(p);
      if (um && M === 'DELETE') {
        const id = Number(um[1]);
        if (id === me.id) return json(res, 400, { error: 'Өзіңізді өшіре алмайсыз' });
        if (!db.prepare(`DELETE FROM admins WHERE id=?`).run(id).changes) return json(res, 404, { error: 'Табылмады' });
        dropSessions(id); return json(res, 200, { ok: true });
      }
      if (p === '/api/admin/donations' && M === 'GET') return json(res, 200, adminDonations(clean(url.searchParams.get('q'), 40), url.searchParams.get('status')));
      const dm = /^\/api\/admin\/donations\/([\w-]{8,40})\/(paid|failed|pending)$/.exec(p);
      if (dm && M === 'POST') return setStatus(dm[1], dm[2]) ? json(res, 200, { ok: true }) : json(res, 404, { error: 'Табылмады' });
      if (p === '/api/admin/queue' && M === 'GET') return json(res, 200, { queue: adminQueue(), stats: stats() });
      if (p === '/api/admin/queue' && M === 'POST') {
        const o = queueReadBody(await readBody(req));
        const pos = db.prepare(`SELECT COALESCE(MAX(position),0)+1 n FROM queue WHERE status='waiting'`).get().n;
        db.prepare(`INSERT INTO queue (position,name,family,city,story,need,price,created_at) VALUES (?,?,?,?,?,?,?,?)`)
          .run(pos, o.name, o.family, o.city, o.story, o.need, o.price, Date.now());
        pushStats(); return json(res, 200, { ok: true });
      }
      const m = /^\/api\/admin\/queue\/(\d+)(?:\/(move|housed|waiting))?$/.exec(p);
      if (m) {
        const id = Number(m[1]), row = db.prepare(`SELECT * FROM queue WHERE id=?`).get(id);
        if (!row) return json(res, 404, { error: 'Табылмады' });
        if (!m[2] && M === 'PUT') {
          const o = queueReadBody(await readBody(req));
          db.prepare(`UPDATE queue SET ${Q_FIELDS.map(f => f + '=?').join(',')} WHERE id=?`).run(...Q_FIELDS.map(f => o[f]), id);
        } else if (!m[2] && M === 'DELETE') {
          db.prepare(`DELETE FROM queue WHERE id=?`).run(id); renumber();
        } else if (m[2] === 'move' && M === 'POST') {
          const dir = (await readBody(req)).dir === 'up' ? -1 : 1;
          const other = db.prepare(`SELECT id, position FROM queue WHERE status='waiting' AND position ${dir < 0 ? '<' : '>'} ? ORDER BY position ${dir < 0 ? 'DESC' : 'ASC'} LIMIT 1`).get(row.position);
          if (row.status === 'waiting' && other) {
            db.prepare(`UPDATE queue SET position=? WHERE id=?`).run(other.position, id);
            db.prepare(`UPDATE queue SET position=? WHERE id=?`).run(row.position, other.id);
          }
        } else if (m[2] === 'housed' && M === 'POST') {
          db.prepare(`UPDATE queue SET status='housed', housed_at=?, position=0 WHERE id=?`).run(Date.now(), id); renumber();
        } else if (m[2] === 'waiting' && M === 'POST') {
          const pos = db.prepare(`SELECT COALESCE(MAX(position),0)+1 n FROM queue WHERE status='waiting'`).get().n;
          db.prepare(`UPDATE queue SET status='waiting', housed_at=NULL, position=? WHERE id=?`).run(pos, id);
        } else return json(res, 405, { error: 'Рұқсат етілмеген' });
        pushStats(); return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'Табылмады' });
    }

    if (p === '/api/webhook' && M === 'POST') {
      // Банк қосылғанда: қолтаңбаны (signature) тексеріп, markPaid(id) шақыру керек.
      return json(res, 501, { error: 'Төлем жүйесі әлі қосылмаған' });
    }

    // --- статикалық файлдар ---
    const rel = p === '/' ? 'index.html' : p === '/admin' ? 'admin.html' : p;
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Табылмады'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    json(res, 400, { error: e.message && /[А-Яа-яӘәҒғҚқҢңӨөҰұҮүІі]/.test(e.message) ? e.message : 'Сұраныс қате' });
  }
});

if (DEMO) {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  if (!db.prepare(`SELECT 1 FROM queue LIMIT 1`).get()) {
    const ins = db.prepare(`INSERT INTO queue (position,name,family,city,story,need,price,status,housed_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`);
    const day = 86400_000, now = Date.now();
    [
      ['Айгүл Бекова', 'Ана және 4 бала', 'Астана', 'Жолдасынан айырылған, жалдамалы пәтерде тұрады, ақысын төлеуге шамасы жетпейді.', '2 бөлмелі пәтер', 18_500_000],
      ['Нұргүл Сейітова', 'Ана және 3 бала', 'Қарағанды', 'Баласы мүгедек, тұрақты жұмысқа шыға алмайды.', '2 бөлмелі пәтер', 14_000_000],
      ['Ерлан Жақыпов', 'Ата-ана және 5 бала', 'Шымкент', 'Үйі өрттен жанып кеткен, туыстарында уақытша тұрып жатыр.', '3 бөлмелі үй', 21_000_000],
      ['Гүлмира Әбенова', 'Әже және 2 немере', 'Түркістан', 'Ата-анасыз қалған немерелерін жалғыз өзі бағып отыр.', '1 бөлмелі пәтер', 9_500_000],
      ['Самат Оразов', 'Ата-ана және 3 бала', 'Павлодар', 'Апатты жағдайдағы баракта тұрады, қыста жылу жоқ.', '2 бөлмелі пәтер', 13_000_000],
    ].forEach((r, i) => ins.run(i + 1, ...r, 'waiting', null, now - (120 - i * 15) * day));
    ins.run(0, 'Мадина Құсайынова', 'Ана және 3 бала', 'Астана', 'Жалдамалы пәтерден шығарылған еді.', '2 бөлмелі пәтер', 17_000_000, 'housed', now - 20 * day, now - 300 * day);
  }
  const names = ['Айгерім Бекова', 'Нұрлан Сапаров', 'Әсел Қайратқызы', 'Ерлан Төлеуов', 'Дана Маратқызы', 'Бауыржан Жұмабаев', '', 'Жалғас Серікұлы', ''];
  const amts = [500, 1000, 2000, 2000, 5000, 5000, 10000, 20000];
  const tick = () => {
    const name = pick(names);
    createDonation({ amount: pick(amts), name, method: 'kaspi', donorKey: name || '', code: newCode(), status: Math.random() < .2 ? 'pending' : 'paid' });
    setTimeout(tick, 3000 + Math.random() * 4000);
  };
  setTimeout(tick, 3000);
}

if (require.main === module) server.listen(PORT, () => {
  console.log(`НЕМЕУРІН: http://localhost:${PORT}${DEMO ? '  (DEMO режимі)' : ''}`);
  console.log(`Басшы беті: http://localhost:${PORT}/admin`);
  if (firstAdmin) console.log(`Алғашқы басшы жасалды. Логин: ${firstAdmin.login}` +
    (firstAdmin.password ? `  Құпиясөз: ${firstAdmin.password}  (кіргеннен кейін ауыстырыңыз)` : '  (құпиясөз ADMIN_PASSWORD-тан алынды)'));
});
module.exports = { server, db, stats };
