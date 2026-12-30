const crypto = require('node:crypto');
const express = require('express');
const path = require('node:path');
const cfg = require('./config');
const { db, tx } = require('./db');
const { HttpError, fail, parseAmount, convert, systemAccount, post, transferLines, reconcile } = require('./ledger');
const { hashPassword, checkPassword, sha, startSession, endSession, requireUser, limiter } = require('./auth');
const { createClient, seed } = require('./clients');
const { translate, accountName, operationTitle } = require('./public/i18n.mjs');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', cfg.TRUST_PROXY);
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  });
  if (cfg.SECURE_COOKIE) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});
app.use(express.json({ limit: '20kb' }));

const api = express.Router();
api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// ---------- проверка ввода ----------
function normPhone(p) {
  let d = String(p ?? '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  if (!/^7\d{10}$/.test(d)) fail(400, 'Введите телефон в формате +7 7XX XXX XX XX');
  return d;
}
function text(v, name, max) {
  const s = String(v ?? '').trim();
  if (!s) fail(400, `Заполните поле «${name}»`);
  if (s.length > max) fail(400, `Поле «${name}» длиннее ${max} символов`);
  return s;
}
const optional = (v, name, max) => (String(v ?? '').trim() ? text(v, name, max) : null);
const shortName = (u) => `${u.first_name} ${[...u.last_name][0]}.`;
const publicUser = (u) => ({ id: u.id, role: u.role, first_name: u.first_name, last_name: u.last_name, phone: u.phone, active: !!u.active });

function ownAccount(user, id) {
  const a = db.prepare("SELECT * FROM accounts WHERE id = ? AND user_id = ?").get(Number(id) || 0, user.id);
  if (!a) fail(404, 'Счёт не найден');
  return a;
}
const mainAccount = (userId, currency) => db.prepare("SELECT * FROM accounts WHERE user_id = ? AND kind = 'main' AND currency = ?").get(userId, currency);
const cardOf = (userId) => db.prepare('SELECT * FROM cards WHERE user_id = ?').get(userId);

// Повтор запроса с тем же ключом (двойной клик, обрыв связи) не спишет деньги второй раз
function once(req, run) {
  const key = String(req.body?.key ?? '');
  if (!/^[\w-]{16,64}$/.test(key)) fail(400, 'Нет ключа операции');
  const hash = sha(req.path + JSON.stringify(req.body));
  return tx(() => {
    const done = db.prepare('SELECT id, idem_hash FROM operations WHERE user_id = ? AND idem_key = ?').get(req.user.id, key);
    if (done && done.idem_hash !== hash) fail(409, 'Этот ключ уже использован для другой операции');
    return done ? done.id : run({ userId: req.user.id, idemKey: key, idemHash: hash });
  });
}

// ---------- вход ----------
const HOUR = 3600e3;
// Без похожих символов (0/O, 1/I), чтобы код можно было продиктовать
const INVITE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newInviteCode = () => Array.from(crypto.randomBytes(10), (b) => INVITE_ABC[b % 32]).join('');
const normInvite = (v) => String(v ?? '').toUpperCase().replace(/[\s-]/g, '').slice(0, 20);
const findInvite = (code) => db.prepare('SELECT * FROM invites WHERE code = ? AND used_by IS NULL AND revoked = 0 AND expires_at > ?').get(code, Date.now())
  || fail(403, 'Код приглашения не подходит: он неверный, уже использован или истёк');

api.get('/auth/options', (req, res) => res.json({ invite_required: !cfg.OPEN_REGISTRATION }));
api.post('/auth/register', async (req, res) => {
  const b = req.body || {};
  const phone = normPhone(b.phone);
  const firstName = text(b.first_name, 'Имя', 50);
  const lastName = text(b.last_name, 'Фамилия', 50);
  const password = String(b.password ?? '');
  if (password.length < 8 || password.length > 200) fail(400, 'Пароль: от 8 символов');
  if (limiter.blocked(`reg:${req.ip}`, 20)) fail(429, 'Слишком много регистраций. Попробуйте через час');
  limiter.hit(`reg:${req.ip}`, HOUR);
  // Сначала приглашение: без него нельзя узнать, чей телефон уже есть в банке
  const code = normInvite(b.invite);
  if (!cfg.OPEN_REGISTRATION) findInvite(code);
  const passwordHash = await hashPassword(password);
  const id = tx(() => {
    const invite = cfg.OPEN_REGISTRATION ? null : findInvite(code); // повторно: код могли занять, пока считался хеш
    if (db.prepare('SELECT 1 FROM users WHERE phone = ?').get(phone)) fail(409, 'Этот телефон уже зарегистрирован. Войдите с паролем');
    const userId = createClient({ firstName, lastName, phone, passwordHash });
    if (invite) {
      db.prepare('UPDATE invites SET used_by = ? WHERE id = ?').run(userId, invite.id);
      audit({ user: { id: userId } }, 'Регистрация по приглашению', userId, invite.note);
    }
    return userId;
  });
  startSession(res, id);
  res.status(201).json({ ok: true });
});

const dummyHash = hashPassword('nobody');
api.post('/auth/login', async (req, res) => {
  const phone = normPhone(req.body?.phone);
  const pair = `login:${phone}:${req.ip}`; const whole = `login:${phone}`;
  if (limiter.blocked(pair, 5) || limiter.blocked(whole, 50)) fail(429, 'Много неверных попыток. Попробуйте через 15 минут');
  limiter.hit(pair, HOUR / 4); limiter.hit(whole, HOUR / 4); // считаем до проверки, чтобы не обойти параллельными запросами
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  const ok = await checkPassword(String(req.body?.password ?? '').slice(0, 200), user ? user.password_hash : await dummyHash);
  if (!user || !ok) fail(401, 'Неверный телефон или пароль');
  if (!user.active) fail(403, 'Доступ заблокирован. Обратитесь к администратору банка');
  limiter.clear(pair);
  startSession(res, user.id);
  res.json({ ok: true });
});
api.post('/auth/logout', (req, res) => { endSession(req, res); res.json({ ok: true }); });

// ---------- клиент ----------
const me = requireUser();
const client = requireUser('client');

api.get('/me', me, (req, res) => {
  const user = publicUser(req.user);
  if (user.role === 'admin') return res.json({ user });
  const accounts = db.prepare('SELECT id, kind, name, currency, target, balance FROM accounts WHERE user_id = ? ORDER BY kind DESC, id').all(req.user.id);
  const { number, expires, frozen } = cardOf(req.user.id);
  res.json({
    user, accounts, card: { number, expires, frozen: !!frozen },
    total_kzt: accounts.reduce((s, a) => s + convert(a.balance, a.currency, 'KZT'), 0),
    rates: cfg.RATES, services: cfg.SERVICES, daily_limit: cfg.DAILY_LIMIT,
  });
});

api.post('/accounts', client, (req, res) => {
  const b = req.body || {};
  const id = tx(() => {
    if (db.prepare('SELECT COUNT(*) AS n FROM accounts WHERE user_id = ?').get(req.user.id).n >= cfg.MAX_ACCOUNTS) fail(400, `Можно открыть не больше ${cfg.MAX_ACCOUNTS} счетов`);
    const ins = db.prepare('INSERT INTO accounts (user_id, kind, name, currency, target) VALUES (?,?,?,?,?)');
    if (b.kind === 'goal') return ins.run(req.user.id, 'goal', text(b.name, 'Название', 40), 'KZT', parseAmount(b.target)).lastInsertRowid;
    const names = { USD: 'Счёт в долларах', EUR: 'Счёт в евро' };
    if (!Object.hasOwn(names, b.currency)) fail(400, 'Выберите валюту: USD или EUR');
    if (mainAccount(req.user.id, b.currency)) fail(409, 'Такой счёт уже открыт');
    return ins.run(req.user.id, 'main', names[b.currency], b.currency, null).lastInsertRowid;
  });
  res.status(201).json({ id: Number(id) });
});

function findRecipient(user, to) {
  const key = `lookup:${user.id}`; // не даём перебирать базу клиентов
  if (limiter.blocked(key, 100)) fail(429, 'Слишком много переводов и поисков. Попробуйте через час');
  limiter.hit(key, HOUR);
  const digits = String(to ?? '').replace(/\D/g, '');
  let target;
  if (digits.length === 16) {
    const card = db.prepare('SELECT * FROM cards WHERE number = ?').get(digits);
    if (card?.frozen) fail(400, 'Карта получателя заморожена. Переведите по номеру телефона');
    target = card && db.prepare('SELECT * FROM users WHERE id = ?').get(card.user_id);
  } else {
    target = db.prepare("SELECT * FROM users WHERE phone = ? AND role = 'client'").get(normPhone(to));
  }
  if (!target || !target.active) fail(404, 'В банке нет клиента с таким номером');
  if (target.id === user.id) fail(400, 'Это ваш номер. Для своих счетов выберите «Между своими»');
  return target;
}
api.post('/recipient', client, (req, res) => {
  res.json({ name: shortName(findRecipient(req.user, req.body?.to)) });
});

api.post('/transfer', client, (req, res) => {
  const b = req.body || {};
  const amount = parseAmount(b.amount);
  const note = optional(b.note, 'Сообщение', 100);
  const id = once(req, (op) => {
    const from = ownAccount(req.user, b.from);
    if (from.kind !== 'main') fail(400, 'Из копилки сначала переведите деньги на свой счёт');
    const target = findRecipient(req.user, b.to);
    const to = mainAccount(target.id, from.currency) || mainAccount(target.id, 'KZT');
    return post({ ...op, type: 'transfer', title: shortName(target), counterTitle: shortName(req.user), note, limitKzt: convert(amount, from.currency, 'KZT') },
      transferLines(from, to, amount));
  });
  res.json({ id });
});

api.post('/transfer/own', client, (req, res) => {
  const b = req.body || {};
  const amount = parseAmount(b.amount);
  const id = once(req, (op) => {
    const from = ownAccount(req.user, b.from); const to = ownAccount(req.user, b.to);
    if (from.id === to.id) fail(400, 'Выберите два разных счёта');
    const title = from.currency !== to.currency ? `Обмен ${from.currency} на ${to.currency}`
      : to.kind === 'goal' ? `В копилку «${to.name}»` : from.kind === 'goal' ? `Из копилки «${from.name}»` : 'Между своими счетами';
    return post({ ...op, type: 'own', title }, transferLines(from, to, amount));
  });
  res.json({ id });
});

api.post('/pay', client, (req, res) => {
  const b = req.body || {};
  const service = cfg.SERVICES.find((s) => s.id === b.service) || fail(400, 'Выберите услугу');
  const ref = text(b.ref, service.field, 40).replace(/[\s()-]/g, '');
  if (!new RegExp(service.pattern).test(ref)) fail(400, `Проверьте поле «${service.field}»: ${service.hint}`);
  const amount = parseAmount(b.amount);
  const id = once(req, (op) => {
    if (cardOf(req.user.id).frozen) fail(400, 'Карта заморожена. Разморозьте её, чтобы платить за услуги');
    return post({ ...op, type: 'payment', title: service.name, note: ref, limitKzt: amount },
      [{ account: mainAccount(req.user.id, 'KZT'), amount: -amount }, { account: systemAccount('services', 'KZT'), amount }]);
  });
  res.json({ id });
});

api.post('/card/freeze', client, (req, res) => {
  if (typeof req.body?.frozen !== 'boolean') fail(400, 'Укажите состояние карты');
  db.prepare('UPDATE cards SET frozen = ? WHERE user_id = ?').run(req.body.frozen ? 1 : 0, req.user.id);
  res.json({ frozen: req.body.frozen });
});

const HISTORY = `SELECT e.id, e.amount, e.balance_after, e.account_id, a.name AS account_name, a.kind AS account_kind, a.currency, o.type, o.note, o.created_at,
    CASE WHEN o.user_id = a.user_id OR o.counter_title IS NULL THEN o.title ELSE o.counter_title END AS title
  FROM entries e JOIN accounts a ON a.id = e.account_id JOIN operations o ON o.id = e.operation_id WHERE a.user_id = ?`;
api.get('/history', client, (req, res) => {
  const before = Number(req.query.before) || Number.MAX_SAFE_INTEGER;
  const account = req.query.account ? ownAccount(req.user, req.query.account).id : null;
  const rows = db.prepare(`${HISTORY} AND e.id < ? AND (? IS NULL OR a.id = ?) ORDER BY e.id DESC LIMIT 51`).all(req.user.id, before, account, account);
  res.json({ items: rows.slice(0, 50), more: rows.length > 50 });
});
api.get('/spending', client, (req, res) => {
  const since = new Date(Date.now() - 30 * 24 * HOUR).toISOString();
  res.json({ items: db.prepare(`SELECT CASE type WHEN 'transfer' THEN 'Переводы людям' ELSE title END AS name, SUM(limit_kzt) AS total
    FROM operations WHERE user_id = ? AND type IN ('transfer','payment') AND created_at > ? GROUP BY name ORDER BY total DESC`).all(req.user.id, since) });
});
api.get('/statement.csv', client, (req, res) => {
  const lang = req.query.lang === 'kk' ? 'kk' : 'ru';
  // Апостроф не даёт Excel выполнить чужой текст как формулу
  const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const money = (n) => (n / 100).toFixed(2).replace('.', ',');
  const lines = db.prepare(`${HISTORY} ORDER BY e.id DESC`).all(req.user.id).map((r) =>
    [cell(r.created_at), cell(accountName(lang, r.account_kind, r.account_name)), cell(operationTitle(lang, r.type, r.title)), cell(r.note), money(r.amount), r.currency, money(r.balance_after)].join(';'));
  res.attachment('sandyq-vypiska.csv').type('text/csv; charset=utf-8')
    .send('\ufeff' + [['Дата (UTC)', 'Счёт', 'Операция', 'Комментарий', 'Сумма', 'Валюта', 'Остаток'].map((h) => translate(lang, h)).join(';'), ...lines].join('\r\n'));
});

// ---------- администратор ----------
const admin = requireUser('admin');
const audit = (req, action, target, detail) => db.prepare('INSERT INTO audit (actor_id, action, target_id, detail) VALUES (?,?,?,?)').run(req.user.id, action, target, detail ?? null);
const getClient = (id) => db.prepare("SELECT * FROM users WHERE id = ? AND role = 'client'").get(Number(id) || 0) || fail(404, 'Клиент не найден');

api.get('/admin', admin, (req, res) => {
  const clients = db.prepare(`SELECT u.id, u.first_name, u.last_name, u.phone, u.active, a.balance
    FROM users u JOIN accounts a ON a.user_id = u.id AND a.kind = 'main' AND a.currency = 'KZT' ORDER BY u.id DESC LIMIT 500`).all();
  const held = db.prepare("SELECT currency, SUM(balance) AS total FROM accounts WHERE kind <> 'system' GROUP BY currency ORDER BY currency = 'KZT' DESC, currency").all();
  const invites = db.prepare('SELECT id, code, note, expires_at FROM invites WHERE used_by IS NULL AND revoked = 0 AND expires_at > ? ORDER BY id DESC').all(Date.now());
  const log = db.prepare(`SELECT l.action, l.detail, l.created_at, u.first_name, u.last_name FROM audit l LEFT JOIN users u ON u.id = l.target_id ORDER BY l.id DESC LIMIT 30`).all();
  res.json({ clients: clients.map((c) => ({ ...c, active: !!c.active })), held, log, reconcile: reconcile(), invites });
});
api.post('/admin/invites', admin, (req, res) => {
  const note = optional(req.body?.note, 'Для кого', 60);
  const code = newInviteCode();
  tx(() => {
    if (db.prepare('SELECT COUNT(*) AS n FROM invites WHERE used_by IS NULL AND revoked = 0 AND expires_at > ?').get(Date.now()).n >= 100) fail(400, 'Слишком много действующих приглашений. Отзовите лишние');
    db.prepare('INSERT INTO invites (code, note, expires_at) VALUES (?,?,?)').run(code, note, Date.now() + cfg.INVITE_DAYS * 24 * HOUR);
    audit(req, 'Приглашение создано', null, note);
  });
  res.status(201).json({ code });
});
api.post('/admin/invites/:id/revoke', admin, (req, res) => {
  tx(() => {
    const invite = db.prepare('SELECT * FROM invites WHERE id = ? AND used_by IS NULL AND revoked = 0').get(Number(req.params.id) || 0) || fail(404, 'Приглашение уже использовано или отозвано');
    db.prepare('UPDATE invites SET revoked = 1 WHERE id = ?').run(invite.id);
    audit(req, 'Приглашение отозвано', null, invite.note);
  });
  res.json({ ok: true });
});
api.post('/admin/clients/:id/active', admin, (req, res) => {
  const c = getClient(req.params.id);
  if (typeof req.body?.active !== 'boolean') fail(400, 'Укажите состояние');
  tx(() => {
    db.prepare('UPDATE users SET active = ? WHERE id = ?').run(req.body.active ? 1 : 0, c.id);
    if (!req.body.active) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(c.id);
    audit(req, req.body.active ? 'Доступ открыт' : 'Доступ заблокирован', c.id);
  });
  res.json({ ok: true });
});
api.post('/admin/clients/:id/topup', admin, (req, res) => {
  const c = getClient(req.params.id);
  const amount = parseAmount(req.body?.amount);
  const id = once(req, (op) => {
    audit(req, 'Пополнение', c.id, `${amount / 100} ₸`);
    return post({ ...op, type: 'topup', title: 'Пополнение', counterTitle: 'Пополнение от банка' },
      [{ account: systemAccount('cash', 'KZT'), amount: -amount }, { account: mainAccount(c.id, 'KZT'), amount }]);
  });
  res.json({ id });
});

api.use((req, res) => res.status(404).json({ error: 'Не найдено' }));
app.get('/healthz', (req, res) => { db.prepare('SELECT 1 FROM users LIMIT 1').get(); res.json({ ok: true }); });
app.use('/api', api);
app.use(express.static(path.join(__dirname, 'public')));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Некорректный запрос' });
  console.error(err);
  res.status(500).json({ error: 'Ошибка на сервере. Деньги не списаны, попробуйте ещё раз' });
});

module.exports = { app, seed };
if (require.main === module) {
  seed().then(() => {
    const server = app.listen(cfg.PORT, (err) => {
      if (err) { console.error(err.message); process.exit(1); }
      console.log(`Sandyq: порт ${cfg.PORT}`);
    });
    const stop = () => { // дослушиваем начатые запросы и закрываем базу
      server.close(() => { db.close(); process.exit(0); });
      setTimeout(() => process.exit(1), 8000).unref();
    };
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
