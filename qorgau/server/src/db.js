// PostgreSQL: қосылу, кестелерді жасау және бастапқы деректер.
const { Pool, types } = require('pg');
const config = require('./config');
const { seedLaws, seedTariffs } = require('./seed');

// DATE бағандарын мәтін ретінде қайтарамыз (уақыт белдеуі ығыспауы үшін)
types.setTypeParser(1082, (v) => v);

let pool;

function getPool() {
  if (!pool) pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
  return pool;
}

const q = (text, params) => getPool().query(text, params);
const one = async (text, params) => (await q(text, params)).rows[0] || null;
const all = async (text, params) => (await q(text, params)).rows;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  phone         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL DEFAULT '',
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  lang          TEXT NOT NULL DEFAULT 'kk',
  blocked       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

-- Заңнама базасы: әр норма редакциясымен, күшіне енген күнімен және тексерілу белгісімен
CREATE TABLE IF NOT EXISTS law_articles (
  id             SERIAL PRIMARY KEY,
  ref_key        TEXT UNIQUE NOT NULL,
  source         TEXT NOT NULL,            -- KoAP, PDD, NP_VS, OTHER
  article        TEXT,                     -- бап нөмірі (белгісіз болса NULL)
  part           TEXT,
  title_kk       TEXT NOT NULL,
  title_ru       TEXT NOT NULL,
  summary_kk     TEXT NOT NULL DEFAULT '',
  summary_ru     TEXT NOT NULL DEFAULT '',
  source_url     TEXT NOT NULL DEFAULT '',
  edition_date   DATE,                     -- редакция күні
  effective_from DATE,
  effective_to   DATE,                     -- күшін жойса
  verified       BOOLEAN NOT NULL DEFAULT FALSE,
  tags           TEXT[] NOT NULL DEFAULT '{}',
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Сот практикасы: тек нақты, дереккөзі бар шешімдер енгізіледі
CREATE TABLE IF NOT EXISTS court_cases (
  id            SERIAL PRIMARY KEY,
  court         TEXT NOT NULL,
  case_number   TEXT NOT NULL,
  decision_date DATE,
  article       TEXT,                      -- КоАП бабы
  violation_type TEXT,
  outcome       TEXT NOT NULL DEFAULT 'cancelled' CHECK (outcome IN ('cancelled','upheld','changed')),
  summary_kk    TEXT NOT NULL DEFAULT '',
  summary_ru    TEXT NOT NULL DEFAULT '',
  source_url    TEXT NOT NULL DEFAULT '',
  verified      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tariffs (
  code        TEXT PRIMARY KEY,
  name_kk     TEXT NOT NULL,
  name_ru     TEXT NOT NULL,
  desc_kk     TEXT NOT NULL DEFAULT '',
  desc_ru     TEXT NOT NULL DEFAULT '',
  price       INTEGER NOT NULL DEFAULT 0,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  sort        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cases (
  id             SERIAL PRIMARY KEY,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  violation_type TEXT NOT NULL CHECK (violation_type IN ('camera','police','parking','other')),
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','analyzed','complaint_ready')),
  facts          JSONB NOT NULL DEFAULT '{}',
  circumstances  JSONB NOT NULL DEFAULT '[]',
  notes          TEXT NOT NULL DEFAULT '',
  extracted      JSONB,                     -- ЖИ/OCR танып алған деректер (пайдаланушы растағанға дейін)
  analysis       JSONB,
  verdict        TEXT,
  deadline       DATE,
  applicant      JSONB NOT NULL DEFAULT '{}',
  complaint_lang TEXT NOT NULL DEFAULT 'kk',
  complaint_text TEXT,
  paid           BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cases_user_idx ON cases(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS case_files (
  id             SERIAL PRIMARY KEY,
  case_id        INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('decree','evidence')),
  original_name  TEXT NOT NULL,
  mime           TEXT NOT NULL,
  size           INTEGER NOT NULL,
  storage_name   TEXT NOT NULL,
  extracted_text TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payments (
  id           SERIAL PRIMARY KEY,
  case_id      INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tariff_code  TEXT NOT NULL,
  amount       INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','refunded')),
  provider     TEXT NOT NULL,
  provider_ref TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at      TIMESTAMPTZ
);

-- SMS растау кодтары (тек хэші сақталады)
CREATE TABLE IF NOT EXISTS sms_codes (
  id         SERIAL PRIMARY KEY,
  phone      TEXT NOT NULL,
  purpose    TEXT NOT NULL CHECK (purpose IN ('register','reset')),
  code_hash  TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  used       BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sms_codes_phone_idx ON sms_codes(phone, purpose, created_at DESC);

-- Кейінгі нұсқаларда қосылған бағандар
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS notify BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE cases ADD COLUMN IF NOT EXISTS reminded_at TIMESTAMPTZ;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS redirect_url TEXT;
`;

async function migrate() {
  await q(SCHEMA);
  for (const t of seedTariffs) {
    await q(
      `INSERT INTO tariffs (code,name_kk,name_ru,desc_kk,desc_ru,price,sort) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (code) DO NOTHING`,
      [t.code, t.name_kk, t.name_ru, t.desc_kk, t.desc_ru, t.price, t.sort],
    );
  }
  for (const a of seedLaws) {
    await q(
      `INSERT INTO law_articles (ref_key,source,article,part,title_kk,title_ru,summary_kk,summary_ru,source_url,tags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (ref_key) DO NOTHING`,
      [a.ref_key, a.source, a.article || null, a.part || null, a.title_kk, a.title_ru, a.summary_kk, a.summary_ru, a.source_url, a.tags || []],
    );
  }
}

async function close() {
  if (pool) await pool.end();
  pool = null;
}

module.exports = { q, one, all, migrate, close, getPool };
