// Замены модулей Node.js для браузера. Пароли демо открыты, поэтому «хеш» здесь условный
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
class Bytes extends Uint8Array { static get [Symbol.species]() { return Uint8Array; } toString() { return hex(this); } }
const Buffer = { from: (s) => Bytes.from(s.match(/../g) || [], (x) => parseInt(x, 16)) };
def['node:path'] = (module) => { module.exports = { join: (...a) => a.join('/') }; };
def['./backup'] = (module) => { module.exports = { startBackups() {} }; };
def['node:crypto'] = (module) => {
  const randomBytes = (n) => crypto.getRandomValues(new Bytes(n));
  module.exports = {
    randomBytes,
    randomInt: (a, b) => a + (crypto.getRandomValues(new Uint32Array(1))[0] % (b - a)),
    scryptSync: (pw, salt, n) => {
      const src = new TextEncoder().encode(salt + pw), out = new Bytes(n);
      let h = 2166136261;
      for (let i = 0; i < n; i++) { for (const c of src) h = Math.imul(h ^ (c + i), 16777619); out[i] = h >>> 24; }
      return out;
    },
    timingSafeEqual: (a, b) => hex(a) === hex(b),
  };
};
// База живёт в памяти, копия хранится в localStorage этого браузера
const DB_KEY = 'tasy_demo_db_2';
let sql;
def['node:sqlite'] = (module) => {
  module.exports.DatabaseSync = function () {
    let saved;
    try { saved = window.TASY_SHARED ? null : localStorage.getItem(DB_KEY); } catch {}
    sql = saved ? new SQL.Database(Uint8Array.from(atob(saved), (c) => c.charCodeAt(0))) : new SQL.Database();
    const rows = (q, args, one) => {
      const st = sql.prepare(q), out = [];
      try { st.bind(args.map((v) => (v === undefined ? null : v))); while (st.step()) { out.push(st.getAsObject()); if (one) break; } } finally { st.free(); }
      return out;
    };
    return {
      exec: (q) => { sql.exec(q); },
      prepare: (q) => ({
        get: (...a) => rows(q, a, true)[0],
        all: (...a) => rows(q, a),
        run: (...a) => { rows(q, a); return { changes: sql.getRowsModified(), lastInsertRowid: rows('SELECT last_insert_rowid() AS id', [])[0].id }; },
      }),
    };
  };
};
function saveDb() {
  const bytes = sql.export();
  sql.exec('PRAGMA foreign_keys = ON'); // export() сбрасывает настройки соединения
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  try { localStorage.setItem(DB_KEY, btoa(s)); } catch {}
}
