const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const { DB_FILE, DEMO } = require('./config');

const db = new DatabaseSync(DB_FILE);
db.exec(`
PRAGMA busy_timeout = 5000;
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('client','seller','courier','support','admin')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  shop_name TEXT,
  pickup_address TEXT,
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  seller_id INTEGER NOT NULL REFERENCES users(id),
  pickup_address TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  address TEXT NOT NULL,
  district TEXT NOT NULL,
  item_desc TEXT NOT NULL,
  weight_kg REAL NOT NULL,
  comment TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  seller_paid INTEGER NOT NULL DEFAULT 0,
  buyer_paid INTEGER NOT NULL DEFAULT 0,
  courier_id INTEGER REFERENCES users(id),
  confirm_code TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  delivered_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id);
CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_phone);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  actor_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  payer TEXT NOT NULL CHECK (payer IN ('seller','buyer')),
  amount INTEGER NOT NULL,
  method TEXT NOT NULL,          -- online | cash
  status TEXT NOT NULL,          -- paid | refunded
  provider_ref TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  order_id INTEGER REFERENCES orders(id),
  contact_name TEXT,
  contact_phone TEXT,
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',  -- open | answered | closed
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_id INTEGER,
  author_role TEXT NOT NULL,
  author_name TEXT,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// Названия районов раньше хранились по-русски
for (const [ru, kk] of [['Байконур', 'Байқоңыр'], ['Есиль', 'Есіл'], ['Сарыарка', 'Сарыарқа'], ['Нура', 'Нұра']]) {
  db.prepare('UPDATE orders SET district = ? WHERE district = ?').run(kk, ru);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

// Пароли демо-аккаунтов известны всем, поэтому они работают только в демо-режиме
const DEMO_USERS = [
  ['admin', 'Әкімші', '77000000001', null, null, 'admin123'],
  ['support', 'Айгерім (қолдау)', '77000000002', null, null, 'support123'],
  ['courier', 'Ерлан (курьер)', '77000000003', null, null, 'courier123'],
  ['seller', 'Дана', '77000000004', 'Dana Flowers', 'Мәңгілік Ел даңғылы, 55', 'seller123'],
  ['client', 'Әсел', '77000000005', null, null, 'client123'],
];
function seedDemo() {
  if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0) return;
  const ins = db.prepare('INSERT INTO users (role,name,phone,shop_name,pickup_address,password_hash) VALUES (?,?,?,?,?,?)');
  for (const [role, name, phone, shop, addr, pw] of DEMO_USERS) ins.run(role, name, phone, shop, addr, hashPassword(pw));
  console.log('Демо-аккаунттар жасалды (телефон / құпиясөз):');
  for (const d of DEMO_USERS) console.log(`  ${d[0].padEnd(8)} ${d[2]} / ${d[5]}`);
}
// В рабочей базе могли остаться демо-аккаунты: блокируем их, если пароль не меняли
function blockDemo() {
  for (const [, , phone, , , pw] of DEMO_USERS) {
    const u = db.prepare('SELECT * FROM users WHERE phone = ? AND active = 1').get(phone);
    if (!u || !checkPassword(pw, u.password_hash)) continue;
    db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(u.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    console.log(`Демо-аккаунт бұғатталды: ${phone}`);
  }
}
if (DEMO) seedDemo(); else blockDemo();

module.exports = { db, hashPassword, checkPassword, tx };
