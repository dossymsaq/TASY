const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DATA_DIR } = require('./config');

fs.mkdirSync(path.join(DATA_DIR, 'uploads'), { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'mektep.sqlite'));

// Барлық уақыт — Unix миллисекунд (UTC).
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('student','parent','teacher','admin')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  grade INTEGER,
  link_code TEXT UNIQUE,              -- ата-ана баласын осы кодпен қосады
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  consent_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS children (
  parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (parent_id, student_id)
);
CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  target TEXT NOT NULL,               -- nis | rfmsh | bil | english | ielts | other
  grade INTEGER,
  lang TEXT NOT NULL DEFAULT 'kk',
  description TEXT NOT NULL DEFAULT '',
  schedule TEXT NOT NULL DEFAULT '',
  live_url TEXT NOT NULL DEFAULT '',
  price INTEGER,
  published INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS enrollments (
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending','active')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (course_id, user_id)
);
CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  video_url TEXT NOT NULL DEFAULT '',
  file_url TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS lesson_done (
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  done_at INTEGER NOT NULL,
  PRIMARY KEY (lesson_id, user_id)
);
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  grade INTEGER,
  lang TEXT NOT NULL DEFAULT 'kk',
  difficulty INTEGER NOT NULL DEFAULT 1 CHECK (difficulty BETWEEN 1 AND 3),
  type TEXT NOT NULL CHECK (type IN ('single','multi','number','text')),
  body TEXT NOT NULL,
  image TEXT NOT NULL DEFAULT '',
  options TEXT NOT NULL DEFAULT '[]', -- JSON: ["...", "..."]
  answer TEXT NOT NULL,               -- JSON: [1] нұсқа индексі немесе ["47"]
  explanation TEXT NOT NULL DEFAULT '',
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_questions_filter ON questions(archived, subject, grade, topic);
CREATE TABLE IF NOT EXISTS tests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  lesson_id INTEGER REFERENCES lessons(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_min INTEGER NOT NULL,
  max_attempts INTEGER NOT NULL DEFAULT 1,
  opens_at INTEGER,
  closes_at INTEGER,
  review TEXT NOT NULL DEFAULT 'after_submit' CHECK (review IN ('after_submit','after_close','never')),
  shuffle INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS test_questions (
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id),
  position INTEGER NOT NULL,
  points REAL NOT NULL DEFAULT 1,
  PRIMARY KEY (test_id, question_id)
);
CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  test_id INTEGER NOT NULL REFERENCES tests(id),
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  deadline INTEGER NOT NULL,
  submitted_at INTEGER,
  paper TEXT NOT NULL,                -- басталған сәттегі сұрақтардың көшірмесі
  answers TEXT NOT NULL DEFAULT '{}',
  score REAL,
  max_score REAL
);
CREATE INDEX IF NOT EXISTS idx_attempts_test ON attempts(test_id, user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_attempts_open ON attempts(test_id, user_id) WHERE submitted_at IS NULL;
`);

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
}
function checkPassword(pw, stored) {
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(crypto.scryptSync(pw, salt, 32), Buffer.from(hash, 'hex'));
}
function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
const q = {
  get: (sql, ...a) => db.prepare(sql).get(...a),
  all: (sql, ...a) => db.prepare(sql).all(...a),
  run: (sql, ...a) => db.prepare(sql).run(...a),
  insert(table, row) {
    const k = Object.keys(row);
    return Number(db.prepare(`INSERT INTO ${table} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`).run(...Object.values(row)).lastInsertRowid);
  },
  update(table, id, row) {
    const k = Object.keys(row);
    db.prepare(`UPDATE ${table} SET ${k.map((x) => x + ' = ?').join(', ')} WHERE id = ?`).run(...Object.values(row), id);
  },
};
module.exports = { db, q, tx, hashPassword, checkPassword };
