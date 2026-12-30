// CRM: лиды и клиенты-продавцы, воронка, заметки, задачи
const express = require('express');
const cfg = require('./config');
const { db, tx } = require('./db');

db.exec(`
CREATE TABLE IF NOT EXISTS crm_contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE REFERENCES users(id),  -- кабинет продавца, если уже зарегистрирован
  name TEXT NOT NULL,
  phone TEXT UNIQUE,
  shop_name TEXT,
  instagram TEXT,
  tiktok TEXT,
  source TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'new',
  lost_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS crm_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id INTEGER NOT NULL REFERENCES crm_contacts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,            -- note | call | chat | system
  body TEXT NOT NULL,
  actor_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_crm_events_contact ON crm_events(contact_id);
CREATE TABLE IF NOT EXISTS crm_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id INTEGER NOT NULL REFERENCES crm_contacts(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  due_at TEXT NOT NULL,          -- местное время Астаны, YYYY-MM-DDTHH:MM
  done_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_crm_tasks_contact ON crm_tasks(contact_id);
`);

const localNow = () => new Date(Date.now() + cfg.UTC_OFFSET_HOURS * 3600e3).toISOString().slice(0, 16);

function log(contactId, kind, body, actorId) {
  db.prepare('INSERT INTO crm_events (contact_id,kind,body,actor_id) VALUES (?,?,?,?)').run(contactId, kind, body, actorId ?? null);
  db.prepare("UPDATE crm_contacts SET updated_at = datetime('now') WHERE id = ?").run(contactId);
}
function moveStage(c, stage, note, actorId, reason = null) {
  db.prepare('UPDATE crm_contacts SET stage = ?, lost_reason = ? WHERE id = ?').run(stage, reason, c.id);
  log(c.id, 'system', note, actorId);
}

// Продавец получил кабинет: привязываем к лиду с тем же телефоном или заводим карточку
function linkSeller(user) {
  const c = db.prepare('SELECT * FROM crm_contacts WHERE user_id = ? OR phone = ?').get(user.id, user.phone);
  if (!c) {
    const r = db.prepare("INSERT INTO crm_contacts (user_id,name,phone,shop_name,source,stage,created_at) VALUES (?,?,?,?,'signup','connected',?)")
      .run(user.id, user.name, user.phone, user.shop_name, user.created_at);
    log(r.lastInsertRowid, 'system', 'Сатушы кабинетін ашты');
  } else if (!c.user_id) {
    db.prepare('UPDATE crm_contacts SET user_id = ? WHERE id = ?').run(user.id, c.id);
    moveStage(c, 'connected', 'Сатушы кабинетін ашты');
  }
}
// Продавец оплатил доставку — он активный клиент
function sellerPaid(sellerId) {
  const c = db.prepare('SELECT * FROM crm_contacts WHERE user_id = ?').get(sellerId);
  if (c && c.stage !== 'active') moveStage(c, 'active', 'Жеткізу ақысын төледі');
}
// Продавцы, зарегистрированные до появления CRM
tx(() => {
  const old = db.prepare("SELECT * FROM users u WHERE role = 'seller' AND NOT EXISTS (SELECT 1 FROM crm_contacts c WHERE c.user_id = u.id)").all();
  for (const u of old) {
    linkSeller(u);
    if (db.prepare("SELECT 1 FROM payments p JOIN orders o ON o.id = p.order_id WHERE o.seller_id = ? AND p.payer = 'seller' AND p.status = 'paid'").get(u.id)) sellerPaid(u.id);
  }
});

const SELECT = `SELECT c.id, c.user_id, COALESCE(u.name, c.name) name, COALESCE(u.phone, c.phone) phone,
    COALESCE(u.shop_name, c.shop_name) shop_name, c.instagram, c.tiktok, c.source, c.stage, c.lost_reason, c.created_at, c.updated_at,
    COALESCE(o.orders, 0) orders, COALESCE(o.delivered, 0) delivered, o.last_order_at, COALESCE(p.revenue, 0) revenue,
    (SELECT MAX(created_at) FROM crm_events e WHERE e.contact_id = c.id AND e.kind != 'system') last_contact_at,
    (SELECT body FROM crm_events e WHERE e.contact_id = c.id ORDER BY e.id DESC LIMIT 1) last_event,
    (SELECT MIN(due_at) FROM crm_tasks t WHERE t.contact_id = c.id AND t.done_at IS NULL) next_task_at
  FROM crm_contacts c
  LEFT JOIN users u ON u.id = c.user_id
  LEFT JOIN (SELECT seller_id, COUNT(*) orders, SUM(status = 'delivered') delivered, MAX(created_at) last_order_at FROM orders GROUP BY seller_id) o ON o.seller_id = c.user_id
  LEFT JOIN (SELECT o.seller_id, SUM(p.amount) revenue FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.status = 'paid' GROUP BY o.seller_id) p ON p.seller_id = c.user_id`;

function present(c) {
  const idle = c.last_order_at ? Math.floor((Date.now() - Date.parse(c.last_order_at.replace(' ', 'T') + 'Z')) / 864e5) : null;
  return { ...c, idle_days: idle, sleeping: c.stage === 'active' && idle !== null && idle >= cfg.CRM_SLEEP_DAYS };
}

module.exports = ({ auth, fail, str, normPhone }) => {
  const r = express.Router();
  const staff = auth('admin', 'support');

  const getContact = (id) => db.prepare(`${SELECT} WHERE c.id = ?`).get(id) || fail(404, 'Клиент табылмады');
  const opt = (v, name, max = 100) => (String(v ?? '').trim() ? str(v, name, max) : null);
  // Принимает @ник, ник или ссылку на профиль
  function handle(v, name) {
    let s = String(v ?? '').trim();
    if (!s) return null;
    s = s.replace(/^(https?:\/\/)?(www\.|vm\.|m\.)?(instagram|tiktok)\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
    if (!/^[\w.]{1,40}$/.test(s)) fail(400, `${name} никін немесе профиль сілтемесін жазыңыз`);
    return s;
  }
  const checkSource = (s) => (Object.hasOwn(cfg.CRM_SOURCES, s ?? '') ? s : fail(400, 'Қайдан келгенін таңдаңыз'));
  function freePhone(phone, exceptId = 0) {
    const d = phone && db.prepare('SELECT id, name FROM crm_contacts WHERE phone = ? AND id != ?').get(phone, exceptId);
    if (d) fail(409, `Бұл телефон CRM-де бар: ${d.name}`);
  }
  function addTask(contactId, title, due) {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(due || '') || Number.isNaN(Date.parse(due + 'Z'))) fail(400, 'Тапсырманың күні мен уақытын көрсетіңіз');
    db.prepare('INSERT INTO crm_tasks (contact_id,title,due_at) VALUES (?,?,?)').run(contactId, str(title, 'Тапсырма', 200), due);
  }

  // ---------- заявка с сайта (без входа) ----------
  r.post('/leads', (req, res) => {
    const b = req.body || {};
    if (b.website) return res.status(201).json({ ok: true }); // скрытое поле заполняют только боты
    const name = str(b.name, 'Аты', 100);
    const phone = normPhone(b.phone);
    const shop = opt(b.shop_name, 'Дүкен');
    const comment = opt(b.comment, 'Түсініктеме', 1000);
    const source = ['instagram', 'tiktok', 'whatsapp'].includes(b.source) ? b.source : 'site';
    tx(() => {
      let c = db.prepare('SELECT * FROM crm_contacts WHERE phone = ?').get(phone);
      const text = comment ? `: ${comment}` : '';
      if (c) {
        if (c.stage === 'lost') moveStage(c, 'new', 'Қайта оралды: сайттан жаңа өтінім');
        log(c.id, 'system', `Сайттан қайталанған өтінім${text}`);
      } else {
        const id = db.prepare('INSERT INTO crm_contacts (name,phone,shop_name,source) VALUES (?,?,?,?)').run(name, phone, shop, source).lastInsertRowid;
        c = { id };
        log(id, 'system', `Сайттан өтінім${text}`);
      }
      const title = 'Сайттағы өтінімге жауап беру';
      if (!db.prepare('SELECT 1 FROM crm_tasks WHERE contact_id = ? AND title = ? AND done_at IS NULL').get(c.id, title)) addTask(c.id, title, localNow());
    });
    res.status(201).json({ ok: true });
  });

  // ---------- для сотрудников ----------
  r.get('/crm', staff, (req, res) => {
    const all = db.prepare(`${SELECT} ORDER BY c.updated_at DESC, c.id DESC`).all().map(present);
    const sources = Object.keys(cfg.CRM_SOURCES).map((key) => {
      const m = all.filter((c) => c.source === key);
      return { key, contacts: m.length, active: m.filter((c) => c.stage === 'active').length, revenue: m.reduce((s, c) => s + c.revenue, 0) };
    }).filter((s) => s.contacts);
    // Поиск в JS: LIKE в SQLite не умеет кириллицу без учёта регистра
    const q = String(req.query.q || '').trim().toLowerCase().replace(/^@/, '');
    const digits = /^[\d\s()+-]+$/.test(q) ? q.replace(/\D/g, '').replace(/^8(?=\d{3})/, '7') : '';
    const contacts = all.filter((c) =>
      (!req.query.source || c.source === req.query.source) &&
      (!req.query.sleeping || c.sleeping) &&
      (!q || [c.name, c.shop_name, c.instagram, c.tiktok].some((v) => v && v.toLowerCase().includes(q)) || (digits && c.phone?.includes(digits))));
    res.json({ contacts, sources, stages: cfg.CRM_STAGES, source_names: cfg.CRM_SOURCES, sleep_days: cfg.CRM_SLEEP_DAYS, now: localNow() });
  });

  // ---------- показатели за месяц (границы месяца — по времени Астаны) ----------
  const utc = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  const monthStart = (y, m) => Date.UTC(y, m, 1) - cfg.UTC_OFFSET_HOURS * 3600e3;
  const count = (sql, ...a) => db.prepare(sql).get(...a).v;
  const revenueIn = (a, b) => count("SELECT COALESCE(SUM(amount),0) v FROM payments WHERE status='paid' AND created_at >= ? AND created_at < ?", utc(a), utc(b));
  const deliveredIn = (a, b) => count("SELECT COUNT(*) v FROM orders WHERE status='delivered' AND delivered_at >= ? AND delivered_at < ?", utc(a), utc(b));
  function metrics(a, b) {
    const fresh = count('SELECT COUNT(*) v FROM crm_contacts WHERE created_at >= ? AND created_at < ?', utc(a), utc(b));
    const converted = count('SELECT COUNT(*) v FROM crm_contacts c WHERE created_at >= ? AND created_at < ? AND EXISTS (SELECT 1 FROM orders o WHERE o.seller_id = c.user_id AND o.seller_paid = 1)', utc(a), utc(b));
    return {
      total: count('SELECT COUNT(*) v FROM crm_contacts WHERE created_at < ?', utc(b)),
      active: count("SELECT COUNT(DISTINCT seller_id) v FROM orders WHERE seller_paid = 1 AND status != 'cancelled' AND created_at >= ? AND created_at < ?", utc(a), utc(b)),
      fresh, conversion: fresh ? Math.round((converted / fresh) * 100) : null,
      revenue: revenueIn(a, b), delivered: deliveredIn(a, b),
    };
  }
  r.get('/crm/overview', staff, (req, res) => {
    const month = String(req.query.month || localNow().slice(0, 7));
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail(400, 'Ай қате көрсетілген');
    const [y, m] = [Number(month.slice(0, 4)), Number(month.slice(5)) - 1];
    const start = monthStart(y, m);
    const now = Date.now() + 1000; // включая текущую секунду
    const end = Math.max(start, Math.min(monthStart(y, m + 1), now));
    // Незаконченный месяц сравниваем с тем же числом дней прошлого
    const partial = end < monthStart(y, m + 1);
    const prevEnd = partial ? Math.min(monthStart(y, m - 1) + (end - start), start) : start;
    const months = [3, 2, 1, 0].map((i) => {
      const [a, b] = [monthStart(y, m - i), monthStart(y, m - i + 1)];
      return { month: new Date(Date.UTC(y, m - i, 1)).toISOString().slice(0, 7), revenue: revenueIn(a, b), delivered: deliveredIn(a, b) };
    });
    const districts = cfg.DISTRICTS.map((name) => ({ name, orders: count("SELECT COUNT(*) v FROM orders WHERE district = ? AND status != 'cancelled' AND created_at >= ? AND created_at < ?", name, utc(start), utc(end)) }));
    const weeks = Array.from({ length: 8 }, (_, i) => {
      const a = end - (8 - i) * 7 * 864e5;
      const w = db.prepare("SELECT COUNT(*) finished, COALESCE(SUM(status='delivered'),0) delivered FROM orders WHERE status IN ('delivered','cancelled') AND created_at >= ? AND created_at < ?").get(utc(a), utc(a + 7 * 864e5));
      return { from: utc(a), ...w };
    });
    res.json({ month, partial, cur: metrics(start, end), prev: metrics(monthStart(y, m - 1), prevEnd), months, districts, weeks });
  });

  r.get('/crm/tasks', staff, (req, res) => {
    const tasks = db.prepare(`SELECT t.id, t.contact_id, t.title, t.due_at, COALESCE(u.name, c.name) name, COALESCE(u.phone, c.phone) phone, COALESCE(u.shop_name, c.shop_name) shop_name
      FROM crm_tasks t JOIN crm_contacts c ON c.id = t.contact_id LEFT JOIN users u ON u.id = c.user_id WHERE t.done_at IS NULL ORDER BY t.due_at, t.id`).all();
    const now = localNow();
    res.json({ tasks, now, due: tasks.filter((t) => t.due_at <= now).length });
  });
  r.post('/crm/tasks/:id/done', staff, (req, res) => {
    const t = db.prepare('SELECT * FROM crm_tasks WHERE id = ?').get(req.params.id);
    if (!t) fail(404, 'Тапсырма табылмады');
    if (!t.done_at) tx(() => {
      db.prepare("UPDATE crm_tasks SET done_at = datetime('now') WHERE id = ?").run(t.id);
      log(t.contact_id, 'system', `Тапсырма орындалды: ${t.title}`, req.user.id);
    });
    res.json({ ok: true });
  });

  r.post('/crm/contacts', staff, (req, res) => {
    const b = req.body || {};
    const phone = String(b.phone || '').trim() ? normPhone(b.phone) : null;
    const instagram = handle(b.instagram, 'Instagram');
    const tiktok = handle(b.tiktok, 'TikTok');
    if (!phone && !instagram && !tiktok) fail(400, 'Телефон, Instagram немесе TikTok көрсетіңіз');
    freePhone(phone);
    const name = str(b.name, 'Аты', 100);
    const shop = opt(b.shop_name, 'Дүкен');
    const source = checkSource(b.source);
    const note = opt(b.note, 'Жазба', 2000);
    const id = tx(() => {
      const cid = db.prepare('INSERT INTO crm_contacts (name,phone,shop_name,instagram,tiktok,source) VALUES (?,?,?,?,?,?)').run(name, phone, shop, instagram, tiktok, source).lastInsertRowid;
      log(cid, 'system', 'Клиент қосылды', req.user.id);
      if (note) log(cid, 'note', note, req.user.id);
      return cid;
    });
    res.status(201).json({ contact: present(getContact(id)) });
  });

  r.get('/crm/contacts/:id', staff, (req, res) => {
    const c = getContact(req.params.id);
    const events = db.prepare('SELECT e.kind, e.body, e.created_at, u.name actor FROM crm_events e LEFT JOIN users u ON u.id = e.actor_id WHERE e.contact_id = ? ORDER BY e.id DESC').all(c.id);
    const tasks = db.prepare('SELECT id, title, due_at FROM crm_tasks WHERE contact_id = ? AND done_at IS NULL ORDER BY due_at').all(c.id);
    const orders = c.user_id ? db.prepare('SELECT code, status, address, created_at FROM orders WHERE seller_id = ? ORDER BY id DESC LIMIT 10').all(c.user_id).map((o) => ({ ...o, status_text: cfg.STATUSES[o.status] })) : [];
    res.json({ contact: present(c), events, tasks, orders, now: localNow() });
  });

  r.patch('/crm/contacts/:id', staff, (req, res) => {
    const b = req.body || {};
    const c = getContact(req.params.id);
    const has = (k) => b[k] !== undefined;
    const next = {
      // Имя, телефон и магазин зарегистрированного продавца берутся из его кабинета
      name: !c.user_id && has('name') ? str(b.name, 'Аты', 100) : c.name,
      phone: !c.user_id && has('phone') ? (String(b.phone).trim() ? normPhone(b.phone) : null) : c.phone,
      shop_name: !c.user_id && has('shop_name') ? opt(b.shop_name, 'Дүкен') : c.shop_name,
      instagram: has('instagram') ? handle(b.instagram, 'Instagram') : c.instagram,
      tiktok: has('tiktok') ? handle(b.tiktok, 'TikTok') : c.tiktok,
      source: has('source') ? checkSource(b.source) : c.source,
    };
    if (!next.phone && !next.instagram && !next.tiktok) fail(400, 'Телефон, Instagram немесе TikTok көрсетіңіз');
    freePhone(next.phone, c.id);
    let reason = null;
    if (has('stage')) {
      if (!Object.hasOwn(cfg.CRM_STAGES, b.stage)) fail(400, 'Белгісіз кезең');
      if (b.stage === 'lost' && c.stage !== 'lost') reason = str(b.lost_reason, 'Бас тарту себебі', 200);
    }
    tx(() => {
      db.prepare("UPDATE crm_contacts SET name=?, phone=?, shop_name=?, instagram=?, tiktok=?, source=?, updated_at=datetime('now') WHERE id=?")
        .run(next.name, next.phone, next.shop_name, next.instagram, next.tiktok, next.source, c.id);
      if (has('stage') && b.stage !== c.stage) moveStage(c, b.stage, `Кезең: ${cfg.CRM_STAGES[c.stage]} → ${cfg.CRM_STAGES[b.stage]}${reason ? `. Себебі: ${reason}` : ''}`, req.user.id, reason);
    });
    res.json({ contact: present(getContact(c.id)) });
  });

  r.delete('/crm/contacts/:id', auth('admin'), (req, res) => {
    const c = getContact(req.params.id);
    if (c.user_id) fail(400, 'Клиенттің кабинеті бар — оны «Бас тартты» кезеңіне ауыстырыңыз');
    db.prepare('DELETE FROM crm_contacts WHERE id = ?').run(c.id);
    res.json({ ok: true });
  });
  r.post('/crm/contacts/:id/notes', staff, (req, res) => {
    const c = getContact(req.params.id);
    const kind = ['note', 'call', 'chat'].includes(req.body?.kind) ? req.body.kind : 'note';
    log(c.id, kind, str(req.body?.body, 'Жазба', 2000), req.user.id);
    res.status(201).json({ ok: true });
  });
  r.post('/crm/contacts/:id/tasks', staff, (req, res) => {
    addTask(getContact(req.params.id).id, req.body?.title, req.body?.due_at);
    res.status(201).json({ ok: true });
  });

  return { router: r, linkSeller, sellerPaid };
};
