const express = require('express');
const path = require('node:path');
const crypto = require('node:crypto');
const cfg = require('./config');
const { db, hashPassword, checkPassword, tx } = require('./db');
const payments = require('./payments');
const { startBackups } = require('./backup');

const app = express();
app.set('trust proxy', 'loopback, uniquelocal'); // за Caddy адрес клиента приходит в X-Forwarded-For
app.use(express.json({ limit: '100kb' }));
app.use((req, res, next) => { // CORS для мобильного приложения
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// ---------- helpers ----------
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

function normPhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  if (!/^7\d{10}$/.test(d)) fail(400, 'Телефонды +7 7XX XXX XX XX түрінде жазыңыз');
  return d;
}
const str = (v, name, max = 300) => {
  const s = String(v ?? '').trim();
  if (!s) fail(400, `«${name}» өрісін толтырыңыз`);
  if (s.length > max) fail(400, `«${name}» өрісі тым ұзын`);
  return s;
};
const randCode = (len) => {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(len), (b) => abc[b % abc.length]).join('');
};
const publicUser = (u) => u && ({ id: u.id, role: u.role, name: u.name, phone: u.phone, shop_name: u.shop_name, pickup_address: u.pickup_address, active: !!u.active, created_at: u.created_at });

function logEvent(orderId, status, note, actorId) {
  db.prepare('INSERT INTO order_events (order_id,status,note,actor_id) VALUES (?,?,?,?)').run(orderId, status, note || null, actorId || null);
}
function setStatus(order, status, note, actorId, extra = {}) {
  const sets = ['status = ?', "updated_at = datetime('now')"];
  const vals = [status];
  for (const [k, v] of Object.entries(extra)) { sets.push(`${k} = ?`); vals.push(v); }
  if (status === 'delivered') sets.push("delivered_at = datetime('now')");
  db.prepare(`UPDATE orders SET ${sets.join(', ')} WHERE id = ?`).run(...vals, order.id);
  logEvent(order.id, status, note, actorId);
}
function getOrder(id) {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!o) fail(404, 'Тапсырыс табылмады');
  return o;
}
// Обещанный срок: «30.12, 22:00-ге дейін» по местному времени
function deliverBy(createdAt) {
  const d = new Date(Date.parse(createdAt.replace(' ', 'T') + 'Z') + cfg.UTC_OFFSET_HOURS * 3600e3);
  if (d.getUTCHours() >= cfg.CUTOFF_HOUR) d.setUTCDate(d.getUTCDate() + 1);
  const z = (n) => String(n).padStart(2, '0');
  return `${z(d.getUTCDate())}.${z(d.getUTCMonth() + 1)}, ${cfg.DELIVER_UNTIL_HOUR}:00-ге дейін`;
}
function fullOrder(o, { hideConfirm = true } = {}) {
  const seller = db.prepare('SELECT name, shop_name, phone FROM users WHERE id = ?').get(o.seller_id);
  const courier = o.courier_id ? db.prepare('SELECT name, phone FROM users WHERE id = ?').get(o.courier_id) : null;
  const events = db.prepare('SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id').all(o.id);
  const r = { ...o, seller_paid: !!o.seller_paid, buyer_paid: !!o.buyer_paid, status_text: cfg.STATUSES[o.status], deliver_by: deliverBy(o.created_at), seller, courier, events };
  if (hideConfirm) delete r.confirm_code;
  return r;
}

async function pay(order, payer, method, actorId) {
  const field = payer === 'seller' ? 'seller_paid' : 'buyer_paid';
  if (order[field]) fail(400, 'Төленіп қойған');
  if (order.status === 'cancelled') fail(400, 'Тапсырыстан бас тартылды');
  const amount = payer === 'seller' ? cfg.PRICE_SELLER : cfg.PRICE_BUYER;
  let ref = null;
  if (method === 'online') {
    if (!payments.ONLINE) fail(400, 'Онлайн төлем әзірге жоқ. Курьерге қолма-қол төлеңіз.');
    const r = await payments.charge({ orderCode: order.code, payer, amount });
    if (!r.ok) fail(402, 'Төлем өтпеді');
    ref = r.provider_ref;
  }
  tx(() => {
    db.prepare('INSERT INTO payments (order_id,payer,amount,method,status,provider_ref) VALUES (?,?,?,?,?,?)').run(order.id, payer, amount, method, 'paid', ref);
    db.prepare(`UPDATE orders SET ${field} = 1, updated_at = datetime('now') WHERE id = ?`).run(order.id);
    const who = payer === 'seller' ? 'Сатушы' : 'Сатып алушы';
    if (payer === 'seller') crm.sellerPaid(order.seller_id);
    if (payer === 'seller' && order.status === 'new') setStatus(order, 'ready', `${who} ${amount} ₸ төледі`, actorId);
    else logEvent(order.id, order.status, `${who} ${amount} ₸ төледі${method === 'cash' ? ' (курьерге қолма-қол)' : ''}`, actorId);
  });
}

async function cancelOrder(order, reason, actorId) {
  if (['delivered', 'cancelled'].includes(order.status)) fail(400, 'Бұл тапсырыстан бас тартуға болмайды');
  const paid = db.prepare("SELECT * FROM payments WHERE order_id = ? AND status = 'paid'").all(order.id);
  const cash = paid.filter((p) => p.method === 'cash').reduce((sum, p) => sum + p.amount, 0);
  for (const p of paid) if (p.method === 'online') await payments.refund(p);
  tx(() => {
    db.prepare("UPDATE payments SET status = 'refunded' WHERE order_id = ? AND status = 'paid'").run(order.id);
    setStatus(order, 'cancelled', (reason || 'Тапсырыстан бас тартылды') + (paid.some((p) => p.method === 'online') ? ', төлем қайтарылды' : '') + (cash ? `, қолма-қол алынған ${cash} ₸ қайтарылуы керек` : ''), actorId);
  });
}

// ---------- auth ----------
function auth(...roles) {
  return (req, res, next) => {
    const token = (req.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const row = token && db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').get(token);
    if (!row) return res.status(401).json({ error: 'Алдымен кіріңіз' });
    if (!row.active) return res.status(403).json({ error: 'Аккаунт бұғатталған' });
    if (roles.length && !roles.includes(row.role)) return res.status(403).json({ error: 'Рұқсат жоқ' });
    req.user = row; req.token = token;
    next();
  };
}
function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token,user_id) VALUES (?,?)').run(token, userId);
  return token;
}

const crm = require('./crm')({ auth, fail, str, normPhone });
const api = express.Router();
api.use(crm.router);

api.get('/config', (req, res) => res.json({
  city: cfg.CITY, cutoff: `${cfg.CUTOFF_HOUR}:00`, deliver_until: `${cfg.DELIVER_UNTIL_HOUR}:00`, price_seller: cfg.PRICE_SELLER, price_buyer: cfg.PRICE_BUYER,
  price_total: cfg.PRICE_SELLER + cfg.PRICE_BUYER, max_weight_kg: cfg.MAX_WEIGHT_KG,
  districts: cfg.DISTRICTS, statuses: cfg.STATUSES, payment_mode: payments.MODE, online_pay: payments.ONLINE, demo: cfg.DEMO,
}));

api.post('/auth/register', (req, res) => {
  const b = req.body || {};
  const role = b.role === 'seller' ? 'seller' : 'client';
  const phone = normPhone(b.phone);
  const name = str(b.name, 'Аты', 100);
  if (String(b.password || '').length < 6) fail(400, 'Құпиясөз кемінде 6 таңбадан тұруы керек');
  const shop = role === 'seller' ? str(b.shop_name, 'Дүкен атауы', 100) : null;
  const pickup = role === 'seller' ? str(b.pickup_address, 'Тауарды алып кететін мекенжай') : null;
  if (db.prepare('SELECT 1 FROM users WHERE phone = ?').get(phone)) fail(409, 'Бұл телефон тіркеліп қойған');
  const r = db.prepare('INSERT INTO users (role,name,phone,shop_name,pickup_address,password_hash) VALUES (?,?,?,?,?,?)')
    .run(role, name, phone, shop, pickup, hashPassword(String(b.password)));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid);
  if (role === 'seller') tx(() => crm.linkSeller(user));
  res.status(201).json({ token: newSession(user.id), user: publicUser(user) });
});

// Защита от подбора пароля: 10 ошибок за 15 минут на пару «телефон + адрес»
const LOGIN_TRIES = 10, LOGIN_WINDOW = 15 * 60e3;
const loginFails = new Map();
setInterval(() => { for (const [k, f] of loginFails) if (f.until < Date.now()) loginFails.delete(k); }, LOGIN_WINDOW).unref();

api.post('/auth/login', (req, res) => {
  const phone = normPhone(req.body?.phone);
  const key = `${phone} ${req.ip}`;
  let f = loginFails.get(key);
  if (f && f.until < Date.now()) f = null;
  if (f?.n >= LOGIN_TRIES) fail(429, 'Құпиясөз тым көп рет қате терілді. 15 минуттан кейін қайталаңыз.');
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (!user || !checkPassword(String(req.body?.password || ''), user.password_hash)) {
    loginFails.set(key, { n: (f?.n || 0) + 1, until: f?.until || Date.now() + LOGIN_WINDOW });
    fail(401, 'Телефон немесе құпиясөз қате');
  }
  loginFails.delete(key);
  if (!user.active) fail(403, 'Аккаунт бұғатталған');
  res.json({ token: newSession(user.id), user: publicUser(user) });
});

api.post('/auth/logout', auth(), (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
  res.json({ ok: true });
});

api.get('/me', auth(), (req, res) => res.json({ user: publicUser(req.user) }));

api.patch('/me', auth(), (req, res) => {
  const b = req.body || {};
  const u = req.user;
  const name = b.name !== undefined ? str(b.name, 'Аты', 100) : u.name;
  const shop = u.role === 'seller' && b.shop_name !== undefined ? str(b.shop_name, 'Дүкен атауы', 100) : u.shop_name;
  const pickup = u.role === 'seller' && b.pickup_address !== undefined ? str(b.pickup_address, 'Алып кететін мекенжай') : u.pickup_address;
  db.prepare('UPDATE users SET name=?, shop_name=?, pickup_address=? WHERE id=?').run(name, shop, pickup, u.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) });
});

// ---------- публичное отслеживание (ссылка для покупателя) ----------
function byCode(code) {
  const o = db.prepare('SELECT * FROM orders WHERE code = ?').get(String(code || '').toUpperCase());
  if (!o) fail(404, 'Тапсырыс табылмады. Кодты тексеріңіз.');
  return o;
}
api.get('/track/:code', (req, res) => {
  const o = fullOrder(byCode(req.params.code), { hideConfirm: false });
  // Покупатель видит код подтверждения — его он называет курьеру при получении
  delete o.seller.phone;
  res.json({ order: o, price_buyer: cfg.PRICE_BUYER, online_pay: payments.ONLINE });
});
api.post('/track/:code/pay', async (req, res) => {
  const o = byCode(req.params.code);
  await pay(o, 'buyer', 'online', null);
  res.json({ ok: true });
});

// ---------- продавец ----------
api.get('/seller/orders', auth('seller'), (req, res) => {
  const rows = db.prepare('SELECT * FROM orders WHERE seller_id = ? ORDER BY id DESC LIMIT 500').all(req.user.id);
  res.json({ orders: rows.map((o) => fullOrder(o)) });
});
api.get('/seller/stats', auth('seller'), (req, res) => {
  const s = db.prepare(`SELECT COUNT(*) total,
      SUM(status='delivered') delivered, SUM(status IN ('new','ready','assigned','picked_up')) active,
      COALESCE((SELECT SUM(amount) FROM payments p JOIN orders o ON o.id=p.order_id WHERE o.seller_id=? AND p.payer='seller' AND p.status='paid'),0) spent
    FROM orders WHERE seller_id = ?`).get(req.user.id, req.user.id);
  res.json(s);
});
api.post('/seller/orders', auth('seller'), async (req, res) => {
  const b = req.body || {};
  const weight = Number(b.weight_kg);
  if (!(weight > 0)) fail(400, 'Сәлемдеме салмағын көрсетіңіз');
  if (weight > cfg.MAX_WEIGHT_KG) fail(400, `Салмағы ${cfg.MAX_WEIGHT_KG} кг-ға дейінгі сәлемдемелерді жеткіземіз`);
  if (!cfg.DISTRICTS.includes(b.district)) fail(400, `${cfg.CITY} ауданын таңдаңыз`);
  const data = {
    pickup: str(b.pickup_address || req.user.pickup_address, 'Алып кететін мекенжай'),
    buyer_name: str(b.buyer_name, 'Сатып алушының аты', 100),
    buyer_phone: normPhone(b.buyer_phone),
    address: str(b.address, 'Жеткізу мекенжайы'),
    item: str(b.item_desc, 'Не жеткіземіз', 200),
    comment: String(b.comment || '').trim().slice(0, 500) || null,
  };
  let code; do { code = randCode(8); } while (db.prepare('SELECT 1 FROM orders WHERE code = ?').get(code));
  const confirm = String(crypto.randomInt(1000, 10000));
  const id = tx(() => {
    const r = db.prepare(`INSERT INTO orders (code,seller_id,pickup_address,buyer_name,buyer_phone,address,district,item_desc,weight_kg,comment,confirm_code)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(code, req.user.id, data.pickup, data.buyer_name, data.buyer_phone, data.address, b.district, data.item, weight, data.comment, confirm);
    logEvent(r.lastInsertRowid, 'new', 'Тапсырыс жасалды', req.user.id);
    // Без онлайн-оплаты продавец платит курьеру при заборе, поэтому заказ сразу доступен курьерам
    if (!payments.ONLINE) db.prepare("UPDATE orders SET status = 'ready' WHERE id = ?").run(r.lastInsertRowid);
    return r.lastInsertRowid;
  });
  if (b.pay_now && payments.ONLINE) await pay(getOrder(id), 'seller', 'online', req.user.id);
  res.status(201).json({ order: fullOrder(getOrder(id)) });
});
function ownOrder(req) {
  const o = getOrder(req.params.id);
  if (o.seller_id !== req.user.id) fail(404, 'Тапсырыс табылмады');
  return o;
}
api.post('/seller/orders/:id/pay', auth('seller'), async (req, res) => {
  await pay(ownOrder(req), 'seller', 'online', req.user.id);
  res.json({ order: fullOrder(getOrder(req.params.id)) });
});
api.post('/seller/orders/:id/cancel', auth('seller'), async (req, res) => {
  const o = ownOrder(req);
  if (!['new', 'ready'].includes(o.status)) fail(400, 'Курьер тағайындалған — бас тарту үшін қолдау қызметіне жазыңыз');
  await cancelOrder(o, 'Сатушы бас тартты', req.user.id);
  res.json({ order: fullOrder(getOrder(o.id)) });
});

// ---------- покупатель (клиент) ----------
api.get('/client/orders', auth('client'), (req, res) => {
  const rows = db.prepare('SELECT * FROM orders WHERE buyer_phone = ? ORDER BY id DESC LIMIT 200').all(req.user.phone);
  res.json({ orders: rows.map((o) => fullOrder(o, { hideConfirm: false })) });
});

// ---------- курьер ----------
api.get('/courier/orders', auth('courier'), (req, res) => {
  const available = db.prepare("SELECT * FROM orders WHERE status = 'ready' AND courier_id IS NULL ORDER BY id").all();
  const mine = db.prepare("SELECT * FROM orders WHERE courier_id = ? AND status IN ('assigned','picked_up') ORDER BY id").all(req.user.id);
  const done = db.prepare("SELECT * FROM orders WHERE courier_id = ? AND status = 'delivered' ORDER BY delivered_at DESC LIMIT 50").all(req.user.id);
  const sellerPhone = (o) => ({ ...fullOrder(o), seller_phone: db.prepare('SELECT phone FROM users WHERE id=?').get(o.seller_id).phone });
  res.json({ available: available.map((o) => fullOrder(o)), mine: mine.map(sellerPhone), done: done.map((o) => fullOrder(o)) });
});
function courierOrder(req, statuses) {
  const o = getOrder(req.params.id);
  if (o.courier_id !== req.user.id) fail(403, 'Бұл сіздің тапсырысыңыз емес');
  if (!statuses.includes(o.status)) fail(400, 'Тапсырыс күйі сәйкес емес');
  return o;
}
api.post('/courier/orders/:id/take', auth('courier'), (req, res) => {
  const r = db.prepare("UPDATE orders SET courier_id = ?, status = 'assigned', updated_at = datetime('now') WHERE id = ? AND status = 'ready' AND courier_id IS NULL").run(req.user.id, req.params.id);
  if (!r.changes) fail(409, 'Тапсырысты басқа курьер алып қойған');
  logEvent(Number(req.params.id), 'assigned', `Курьер: ${req.user.name}`, req.user.id);
  res.json({ ok: true });
});
api.post('/courier/orders/:id/pickup', auth('courier'), async (req, res) => {
  const o = courierOrder(req, ['assigned']);
  if (!o.seller_paid) {
    if (!req.body?.cash_received) fail(400, `Сатушы төлемеген — ${cfg.PRICE_SELLER} ₸ қолма-қол алыңыз`);
    await pay(o, 'seller', 'cash', req.user.id);
  }
  setStatus(o, 'picked_up', 'Курьер сәлемдемені сатушыдан алды', req.user.id);
  res.json({ ok: true });
});
api.post('/courier/orders/:id/deliver', auth('courier'), async (req, res) => {
  const o = courierOrder(req, ['picked_up']);
  if (String(req.body?.confirm_code || '').trim() !== o.confirm_code) fail(400, 'Сатып алушының коды қате');
  if (!o.buyer_paid) {
    if (!req.body?.cash_received) fail(400, `Сатып алушы онлайн төлемеген — ${cfg.PRICE_BUYER} ₸ қолма-қол алыңыз`);
    await pay(o, 'buyer', 'cash', req.user.id);
  }
  setStatus(getOrder(o.id), 'delivered', 'Сәлемдеме сатып алушыға берілді', req.user.id);
  res.json({ ok: true });
});

// ---------- управление (админ) ----------
api.get('/admin/stats', auth('admin', 'support'), (req, res) => {
  const q = (sql, ...a) => db.prepare(sql).get(...a);
  const byStatus = Object.fromEntries(db.prepare('SELECT status, COUNT(*) n FROM orders GROUP BY status').all().map((r) => [r.status, r.n]));
  const revenue = q("SELECT COALESCE(SUM(amount),0) v FROM payments WHERE status='paid'").v;
  const revenueToday = q("SELECT COALESCE(SUM(amount),0) v FROM payments WHERE status='paid' AND date(created_at)=date('now')").v;
  const ordersToday = q("SELECT COUNT(*) v FROM orders WHERE date(created_at)=date('now')").v;
  const deliveredToday = q("SELECT COUNT(*) v FROM orders WHERE status='delivered' AND date(delivered_at)=date('now')").v;
  const users = Object.fromEntries(db.prepare('SELECT role, COUNT(*) n FROM users GROUP BY role').all().map((r) => [r.role, r.n]));
  const openTickets = q("SELECT COUNT(*) v FROM tickets WHERE status != 'closed'").v;
  const cash = q("SELECT COALESCE(SUM(amount),0) v FROM payments WHERE status='paid' AND method='cash'").v;
  const daily = db.prepare(`SELECT date(created_at) day, SUM(amount) revenue, COUNT(DISTINCT order_id) orders FROM payments
    WHERE status='paid' AND created_at >= date('now','-13 days') GROUP BY day ORDER BY day`).all();
  res.json({ byStatus, revenue, revenueToday, ordersToday, deliveredToday, users, openTickets, cash, daily });
});
api.get('/admin/orders', auth('admin', 'support'), (req, res) => {
  const where = []; const args = [];
  if (req.query.status) { where.push('status = ?'); args.push(req.query.status); }
  if (req.query.q) {
    const q = String(req.query.q).trim();
    where.push('(code LIKE ? OR buyer_phone LIKE ? OR buyer_name LIKE ? OR address LIKE ?)');
    const like = `%${q.replace(/^\+/, '')}%`; args.push(like.toUpperCase(), like, like, like);
  }
  const rows = db.prepare(`SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 300`).all(...args);
  res.json({ orders: rows.map((o) => fullOrder(o)) });
});
api.post('/admin/orders/:id/assign', auth('admin'), (req, res) => {
  const o = getOrder(req.params.id);
  if (!['ready', 'assigned'].includes(o.status)) fail(400, 'Бұл тапсырысқа курьер тағайындауға болмайды');
  const c = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'courier' AND active = 1").get(req.body?.courier_id);
  if (!c) fail(400, 'Курьер табылмады');
  setStatus(o, 'assigned', `Курьер тағайындалды: ${c.name}`, req.user.id, { courier_id: c.id });
  res.json({ ok: true });
});
api.post('/admin/orders/:id/cancel', auth('admin'), async (req, res) => {
  await cancelOrder(getOrder(req.params.id), req.body?.reason ? `Әкімші бас тартты: ${req.body.reason}` : 'Әкімші бас тартты', req.user.id);
  res.json({ ok: true });
});
api.get('/admin/users', auth('admin'), (req, res) => {
  const rows = req.query.role
    ? db.prepare('SELECT * FROM users WHERE role = ? ORDER BY id DESC').all(req.query.role)
    : db.prepare('SELECT * FROM users ORDER BY id DESC').all();
  res.json({ users: rows.map(publicUser) });
});
api.get('/admin/couriers', auth('admin'), (req, res) => {
  const rows = db.prepare(`SELECT u.id, u.name, u.phone, u.active,
      (SELECT COUNT(*) FROM orders o WHERE o.courier_id=u.id AND o.status IN ('assigned','picked_up')) active_orders,
      (SELECT COUNT(*) FROM orders o WHERE o.courier_id=u.id AND o.status='delivered') delivered
    FROM users u WHERE role='courier' ORDER BY u.name`).all();
  res.json({ couriers: rows });
});
api.post('/admin/users', auth('admin'), (req, res) => {
  const b = req.body || {};
  if (!['courier', 'support', 'admin', 'seller'].includes(b.role)) fail(400, 'Рөл қате');
  const phone = normPhone(b.phone);
  if (String(b.password || '').length < 6) fail(400, 'Құпиясөз кемінде 6 таңбадан тұруы керек');
  if (db.prepare('SELECT 1 FROM users WHERE phone = ?').get(phone)) fail(409, 'Телефон тіркеліп қойған');
  const r = db.prepare('INSERT INTO users (role,name,phone,shop_name,pickup_address,password_hash) VALUES (?,?,?,?,?,?)')
    .run(b.role, str(b.name, 'Аты', 100), phone, b.shop_name || null, b.pickup_address || null, hashPassword(String(b.password)));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid);
  if (user.role === 'seller') tx(() => crm.linkSeller(user));
  res.status(201).json({ user: publicUser(user) });
});
api.patch('/admin/users/:id', auth('admin'), (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!u) fail(404, 'Пайдаланушы табылмады');
  if (u.id === req.user.id) fail(400, 'Өз аккаунтыңызды өзгертуге болмайды');
  if (req.body?.active !== undefined) {
    db.prepare('UPDATE users SET active = ? WHERE id = ?').run(req.body.active ? 1 : 0, u.id);
    if (!req.body.active) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  }
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) });
});

// ---------- техподдержка ----------
const staff = (u) => u && ['support', 'admin'].includes(u.role);
function optionalAuth(req, res, next) {
  const token = (req.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  req.user = token ? db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND u.active = 1').get(token) : null;
  next();
}
api.post('/tickets', optionalAuth, (req, res) => {
  const b = req.body || {};
  const subject = str(b.subject, 'Тақырып', 150);
  const body = str(b.message, 'Хабарлама', 3000);
  let orderId = null;
  if (b.order_code) orderId = byCode(b.order_code).id;
  const u = req.user;
  const contactName = u ? u.name : str(b.contact_name, 'Аты', 100);
  const contactPhone = u ? u.phone : normPhone(b.contact_phone);
  const id = tx(() => {
    const r = db.prepare('INSERT INTO tickets (user_id,order_id,contact_name,contact_phone,subject) VALUES (?,?,?,?,?)').run(u?.id ?? null, orderId, contactName, contactPhone, subject);
    db.prepare('INSERT INTO ticket_messages (ticket_id,author_id,author_role,author_name,body) VALUES (?,?,?,?,?)').run(r.lastInsertRowid, u?.id ?? null, u?.role || 'guest', contactName, body);
    return r.lastInsertRowid;
  });
  res.status(201).json({ ticket: { id } });
});
const ticketList = (where, ...args) => db.prepare(`SELECT t.*, o.code order_code,
    (SELECT body FROM ticket_messages m WHERE m.ticket_id=t.id ORDER BY m.id DESC LIMIT 1) last_message,
    (SELECT author_role FROM ticket_messages m WHERE m.ticket_id=t.id ORDER BY m.id DESC LIMIT 1) last_role
  FROM tickets t LEFT JOIN orders o ON o.id=t.order_id ${where} ORDER BY (t.status='closed'), t.updated_at DESC LIMIT 300`).all(...args);
api.get('/tickets', auth(), (req, res) => {
  if (staff(req.user)) {
    const st = req.query.status;
    return res.json({ tickets: st ? ticketList('WHERE t.status = ?', st) : ticketList('') });
  }
  res.json({ tickets: ticketList('WHERE t.user_id = ?', req.user.id) });
});
function getTicket(req) {
  const t = db.prepare('SELECT t.*, o.code order_code FROM tickets t LEFT JOIN orders o ON o.id=t.order_id WHERE t.id = ?').get(req.params.id);
  if (!t || (!staff(req.user) && t.user_id !== req.user.id)) fail(404, 'Сұрақ табылмады');
  return t;
}
api.get('/tickets/:id', auth(), (req, res) => {
  const t = getTicket(req);
  const messages = db.prepare('SELECT author_role, author_name, body, created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY id').all(t.id);
  const order = t.order_id && staff(req.user) ? fullOrder(getOrder(t.order_id)) : null;
  res.json({ ticket: t, messages, order });
});
api.post('/tickets/:id/messages', auth(), (req, res) => {
  const t = getTicket(req);
  const body = str(req.body?.message, 'Хабарлама', 3000);
  const status = staff(req.user) ? 'answered' : 'open';
  tx(() => {
    db.prepare('INSERT INTO ticket_messages (ticket_id,author_id,author_role,author_name,body) VALUES (?,?,?,?,?)').run(t.id, req.user.id, req.user.role, req.user.name, body);
    db.prepare("UPDATE tickets SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, t.id);
  });
  res.json({ ok: true });
});
api.post('/tickets/:id/close', auth(), (req, res) => {
  const t = getTicket(req);
  db.prepare("UPDATE tickets SET status = 'closed', updated_at = datetime('now') WHERE id = ?").run(t.id);
  res.json({ ok: true });
});

app.use('/api', api);
app.use('/api', (req, res) => res.status(404).json({ error: 'Табылмады' }));

// ---------- сайт ----------
const WEB = path.join(__dirname, '..', 'web');
app.use(express.static(WEB, { extensions: ['html'] }));
app.get('/t/:code', (req, res) => res.sendFile(path.join(WEB, 'track.html')));

app.use((err, req, res, next) => {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Сервер қатесі' : err.message });
});

if (require.main === module) {
  app.listen(cfg.PORT, () => {
    console.log(`TASY іске қосылды: http://localhost:${cfg.PORT}`);
    if (cfg.DEMO) return;
    startBackups(db);
    if (!db.prepare("SELECT 1 FROM users WHERE role = 'admin' AND active = 1").get()) console.log('Әкімші жоқ. Қосу үшін: npm run admin -- +77011234567 "Атыңыз"');
    if (payments.MODE === 'mock') console.warn('НАЗАР АУДАРЫҢЫЗ: төлем сынақ режимінде, нақты ақша алынбайды.');
  });
}
module.exports = app;
