const { DatabaseSync } = require('node:sqlite');
const { DB_FILE } = require('./config');

const db = new DatabaseSync(DB_FILE);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL DEFAULT 'client' CHECK (role IN ('client','admin')),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Храним только хеш токена: утечка базы не даёт войти в чужой кабинет
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

-- Деньги — целые числа в минимальных единицах (тиын, цент).
-- У счетов клиентов минуса быть не может, это проверяет сама база.
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('main','goal','system')),
  code TEXT,
  name TEXT NOT NULL,
  currency TEXT NOT NULL,
  target INTEGER,
  balance INTEGER NOT NULL DEFAULT 0,
  CHECK (kind = 'system' OR balance >= 0),
  CHECK ((kind = 'system') = (user_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_main ON accounts(user_id, currency) WHERE kind = 'main';
CREATE UNIQUE INDEX IF NOT EXISTS uq_system ON accounts(code, currency) WHERE kind = 'system';

CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  number TEXT NOT NULL UNIQUE,
  expires TEXT NOT NULL,
  frozen INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS operations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  idem_key TEXT,
  idem_hash TEXT,
  type TEXT NOT NULL CHECK (type IN ('transfer','own','payment','topup')),
  title TEXT NOT NULL,
  counter_title TEXT,             -- как операцию видит получатель
  note TEXT,
  limit_kzt INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, idem_key)
);
CREATE INDEX IF NOT EXISTS idx_ops_limit ON operations(user_id, created_at);

CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operation_id INTEGER NOT NULL REFERENCES operations(id),
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  amount INTEGER NOT NULL CHECK (amount <> 0),
  balance_after INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entries_account ON entries(account_id, id);
CREATE INDEX IF NOT EXISTS idx_entries_op ON entries(operation_id);

-- Проводки нельзя переписать задним числом
CREATE TRIGGER IF NOT EXISTS entries_no_update BEFORE UPDATE ON entries BEGIN SELECT RAISE(ABORT, 'entries are append-only'); END;
CREATE TRIGGER IF NOT EXISTS entries_no_delete BEFORE DELETE ON entries BEGIN SELECT RAISE(ABORT, 'entries are append-only'); END;

CREATE TABLE IF NOT EXISTS invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  note TEXT,
  expires_at INTEGER NOT NULL,
  used_by INTEGER REFERENCES users(id),
  revoked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  target_id INTEGER,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
`);

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { db, tx };
