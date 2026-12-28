// A-CLASS cleaning сайтын өз серверіңізде іске қосу (Node.js 18+, қосымша пакет керек емес):
//   ADMIN_PASSWORD='ұзын-құпиясөз' PORT=8080 node server.js
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PASSWORD = process.env.ADMIN_PASSWORD || '';
if (PASSWORD.length < 10) {
  console.error('ADMIN_PASSWORD орнатыңыз (кемінде 10 таңба).');
  process.exit(1);
}
const FILE = process.env.SETTINGS_FILE || path.join(__dirname, 'settings.json');
const MARK = /(<script id="settings" type="application\/json">)([^<]*)(<\/script>)/;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
// Тек осы файлдар беріледі, settings.json мен server.js сыртқа шықпайды
const PUBLIC = /^\/(?:(?:styles|motion)\.css|(?:config|ru|app|admin|motion)\.js|img\/[\w-]+\.(?:webp|svg)|fonts\/[\w-]+\.woff2)$/;

const page = () => fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const defaults = JSON.parse(page().match(MARK)[2]);
const IDS = Object.keys(defaults.prices);
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return defaults; throw e; } };
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();
const secret = hash(PASSWORD);

function clean(b) {
  if (!/^7\d{10}$/.test(b?.phone)) return null;
  const prices = {};
  for (const id of IDS) {
    const n = b.prices?.[id];
    if (!Number.isInteger(n) || n < 1 || n > 1e6) return null;
    prices[id] = n;
  }
  return { phone: b.phone, prices };
}

// Құпиясөзді таңдап табуға қарсы: 15 минутта жалпы 10 қате әрекет
let fails = [];
const send = (res, code, body = '', type = 'text/plain') => { res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-cache' }); res.end(body); };

http.createServer(async (req, res) => {
  try {
    const url = req.url.split('?')[0];
    if (req.method === 'POST' && url === '/api/settings') {
      fails = fails.filter((x) => Date.now() - x < 9e5);
      if (fails.length >= 10) return send(res, 429);
      let raw = '';
      for await (const c of req) { raw += c; if (raw.length > 5000) return send(res, 413); }
      let b;
      try { b = JSON.parse(raw); } catch { return send(res, 400); }
      if (!crypto.timingSafeEqual(hash(b?.password), secret)) { fails.push(Date.now()); return send(res, 401); }
      const data = clean(b);
      if (!data) return send(res, 400);
      fs.writeFileSync(FILE + '.tmp', JSON.stringify(data, null, 2));
      fs.renameSync(FILE + '.tmp', FILE);
      return send(res, 204);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405);
    if (url === '/' || url === '/index.html') {
      const json = JSON.stringify({ ...load(), server: true });
      return send(res, 200, page().replace(MARK, (_, a, x, z) => a + json + z), 'text/html');
    }
    if (!PUBLIC.test(url)) return send(res, 404);
    const f = path.join(__dirname, url);
    if (!fs.existsSync(f)) return send(res, 404);
    send(res, 200, fs.readFileSync(f), TYPES[path.extname(f)]);
  } catch (e) { console.error(e); if (!res.headersSent) send(res, 500); }
}).listen(process.env.PORT || 8080, () => console.log('http://localhost:' + (process.env.PORT || 8080)));
