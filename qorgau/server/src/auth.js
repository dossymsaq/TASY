// Авторизация: телефон + құпиясөз. Құпиясөз scrypt арқылы хэштеледі,
// сессия кездейсоқ токен (cookie, httpOnly), базада тек оның хэші сақталады.
const crypto = require('node:crypto');
const db = require('./db');
const config = require('./config');

const COOKIE = 'qorgau_sid';

function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10 && d[0] === '7') d = '7' + d;
  return /^7\d{10}$/.test(d) ? d : null;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const hash = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
  return crypto.timingSafeEqual(hash, Buffer.from(hashHex, 'hex'));
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + config.sessionDays * 86400e3);
  await db.q('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES ($1,$2,$3)', [sha256(token), userId, expires]);
  return { token, expires };
}

function setSessionCookie(res, { token, expires }) {
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.isProd, expires, path: '/' });
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

async function loadUser(req, _res, next) {
  try {
    const token = readCookie(req, COOKIE) || (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || null;
    if (token) {
      req.user = await db.one(
        `SELECT u.id,u.phone,u.full_name,u.role,u.lang,u.blocked,u.notify,u.phone_verified FROM sessions s JOIN users u ON u.id=s.user_id
         WHERE s.token_hash=$1 AND s.expires_at>now()`,
        [sha256(token)],
      );
      if (req.user?.blocked) req.user = null;
      req.sessionToken = token;
    }
    next();
  } catch (e) {
    next(e);
  }
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'auth_required' });
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'auth_required' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  next();
}

async function destroySession(token) {
  if (token) await db.q('DELETE FROM sessions WHERE token_hash=$1', [sha256(token)]);
}

// Қарапайым шектеу: бір IP/телефоннан 15 минутта 10 сәтсіз кіру әрекеті
const attempts = new Map();
function tooManyAttempts(key) {
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < 15 * 60e3);
  attempts.set(key, list);
  return list.length >= 10;
}
function recordFailure(key) {
  attempts.set(key, [...(attempts.get(key) || []), Date.now()]);
}

// ---------- SMS растау кодтары ----------
const codeHash = (phone, code) => sha256(`${phone}:${code}`);

// Бір нөмірге: минутына 1, сағатына 5 код
async function issueCode(phone, purpose) {
  const recent = await db.one(
    `SELECT count(*) FILTER (WHERE created_at > now()-interval '60 seconds')::int AS minute,
            count(*) FILTER (WHERE created_at > now()-interval '1 hour')::int AS hour
     FROM sms_codes WHERE phone=$1`,
    [phone],
  );
  if (recent.minute >= 1) throw Object.assign(new Error('code_too_soon'), { status: 429 });
  if (recent.hour >= 5) throw Object.assign(new Error('too_many_attempts'), { status: 429 });
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  await db.q(`UPDATE sms_codes SET used=TRUE WHERE phone=$1 AND purpose=$2 AND NOT used`, [phone, purpose]);
  await db.q(
    `INSERT INTO sms_codes (phone,purpose,code_hash,expires_at) VALUES ($1,$2,$3,now()+interval '10 minutes')`,
    [phone, purpose, codeHash(phone, code)],
  );
  return code;
}

async function checkCode(phone, purpose, code) {
  const row = await db.one(
    `SELECT * FROM sms_codes WHERE phone=$1 AND purpose=$2 AND NOT used AND expires_at>now() ORDER BY created_at DESC LIMIT 1`,
    [phone, purpose],
  );
  if (!row || row.attempts >= 5) return false;
  const ok = crypto.timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(codeHash(phone, String(code || '').trim())));
  await db.q(ok ? 'UPDATE sms_codes SET used=TRUE WHERE id=$1' : 'UPDATE sms_codes SET attempts=attempts+1 WHERE id=$1', [row.id]);
  return ok;
}

async function ensureAdmin(log = console) {
  let phone = normalizePhone(config.adminPhone);
  let password = config.adminPassword;
  if (!phone || !password) {
    if (config.isProd) return;
    phone = '77000000000';
    password = 'admin12345';
  }
  const existing = await db.one('SELECT id FROM users WHERE phone=$1', [phone]);
  if (!existing) {
    await db.q(`INSERT INTO users (phone,password_hash,full_name,role,phone_verified) VALUES ($1,$2,'Әкімші','admin',TRUE)`, [phone, hashPassword(password)]);
    log.log(`[qorgau] Әкімші аккаунты жасалды: ${phone}`);
  }
}

module.exports = {
  COOKIE, normalizePhone, hashPassword, verifyPassword, createSession, setSessionCookie,
  loadUser, requireUser, requireAdmin, destroySession, tooManyAttempts, recordFailure, ensureAdmin, issueCode, checkCode,
};
