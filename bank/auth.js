const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { db } = require('./db');
const cfg = require('./config');
const scrypt = promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}
async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(await scrypt(password, salt, 64), Buffer.from(hash, 'hex'));
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

const COOKIE = 'sandyq_session';
const cookieOpts = { httpOnly: true, sameSite: 'strict', secure: cfg.SECURE_COOKIE, path: '/' };

function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const ttl = cfg.SESSION_HOURS * 3600e3;
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)').run(sha(token), userId, Date.now() + ttl);
  res.cookie(COOKIE, token, { ...cookieOpts, maxAge: ttl });
}
function readToken(req) {
  const m = (req.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`));
  return m && m[1];
}
function endSession(req, res) {
  const token = readToken(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token));
  res.clearCookie(COOKIE, cookieOpts);
}
function requireUser(role) {
  return (req, res, next) => {
    const token = readToken(req);
    const user = token && db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`).get(sha(token), Date.now());
    if (!user) return res.status(401).json({ error: 'Войдите в банк' });
    if (role && user.role !== role) return res.status(403).json({ error: 'Нет доступа' });
    req.user = user;
    next();
  };
}

// Простой ограничитель в памяти: достаточно для одного процесса
const buckets = new Map();
const live = (key) => { const b = buckets.get(key); if (b && b.until > Date.now()) return b; buckets.delete(key); return null; };
const limiter = {
  blocked: (key, max) => (live(key)?.n || 0) >= max,
  hit(key, windowMs) {
    if (buckets.size > 10000) for (const k of [...buckets.keys()]) live(k);
    const b = live(key) || { n: 0, until: Date.now() + windowMs };
    b.n++; buckets.set(key, b);
  },
  clear: (key) => buckets.delete(key),
};

module.exports = { hashPassword, checkPassword, sha, startSession, endSession, requireUser, limiter };
