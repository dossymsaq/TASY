const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DEMO = '1';
process.env.PAYMENT_MODE = 'mock';
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tasy-crm-')), 'test.sqlite');
const app = require('../index');
const { db } = require('../db');

let server, base, admin, support;
async function call(method, url, body, token = admin) {
  const res = await fetch(base + url, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}
const login = async (phone, password) => (await call('POST', '/auth/login', { phone, password }, null)).data.token;
before(async () => {
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
  admin = await login('77000000001', 'admin123');
  support = await login('77000000002', 'support123');
});
after(() => server.close());
const find = async (qs) => (await call('GET', '/crm?' + new URLSearchParams(qs))).data.contacts;

test('заявка с сайта проходит путь до активного клиента', async () => {
  const lead = { name: 'Мадина', phone: '8 701 555 11 22', shop_name: 'Madina Store', comment: 'Одежда', source: 'instagram' };
  assert.equal((await call('POST', '/leads', lead, null)).status, 201);
  assert.equal((await call('POST', '/leads', lead, null)).status, 201);
  assert.equal((await call('POST', '/leads', { ...lead, phone: '77015550000', website: 'spam' }, null)).status, 201);
  assert.equal((await find({ q: '77015550000' })).length, 0, 'бот не создаёт лид');

  let [c, ...rest] = await find({ q: 'мадина' });
  assert.equal(rest.length, 0, 'повторная заявка не создаёт дубль');
  assert.equal(c.stage, 'new');
  assert.equal(c.source, 'instagram');
  assert.equal((await call('GET', '/crm/contacts/' + c.id)).data.tasks.length, 1, 'задача ответить одна');
  assert.ok((await call('GET', '/crm/tasks')).data.due >= 1);

  const reg = await call('POST', '/auth/register', { role: 'seller', name: 'Мадина', phone: '+77015551122', password: 'secret1', shop_name: 'Madina Store', pickup_address: 'ул. Достык, 5' }, null);
  assert.equal(reg.status, 201);
  [c] = await find({ q: '8 701 555' });
  assert.equal(c.stage, 'connected');
  assert.equal(c.source, 'instagram', 'источник лида сохраняется');

  const order = { buyer_name: 'Асель', buyer_phone: '77000000005', address: 'ул. Кенесары, 40', district: 'Бостандық', item_desc: 'Платье', weight_kg: 1, pay_now: true };
  assert.equal((await call('POST', '/seller/orders', order, reg.data.token)).status, 201);
  [c] = await find({ q: 'madina' });
  assert.deepEqual([c.stage, c.orders, c.revenue, c.sleeping], ['active', 1, 750, false]);

  const o = (await call('GET', '/crm/overview')).data;
  assert.deepEqual([o.cur.active, o.cur.fresh, o.cur.conversion, o.cur.revenue], [1, 2, 50, 750]);
  assert.equal(o.districts.find((d) => d.name === 'Бостандық').orders, 1);
  assert.equal(o.months.at(-1).revenue, 750);
  assert.equal((await call('GET', '/crm/overview?month=2020-01')).data.cur.total, 0);
  assert.equal((await call('GET', '/crm/overview?month=2020-13')).status, 400);

  db.prepare("UPDATE orders SET created_at = datetime('now','-20 days') WHERE seller_id = ?").run(c.user_id);
  assert.deepEqual((await find({ sleeping: '1' })).map((x) => x.id), [c.id]);
  assert.equal((await call('DELETE', '/crm/contacts/' + c.id)).status, 400, 'клиента с кабинетом удалить нельзя');
});

test('ручной лид: проверки, этапы, заметки, задачи', async () => {
  assert.equal((await call('POST', '/crm/contacts', { name: 'Без контактов', source: 'call' })).status, 400);
  assert.equal((await call('POST', '/crm/contacts', { name: 'Х', instagram: '"><script>', source: 'instagram' })).status, 400);
  let r = await call('POST', '/crm/contacts', { name: 'Тимур', instagram: 'https://www.instagram.com/timur.shop/?hl=ru', source: 'instagram' }, support);
  assert.equal(r.status, 201);
  const url = '/crm/contacts/' + r.data.contact.id;
  assert.equal(r.data.contact.instagram, 'timur.shop');
  assert.equal((await call('PATCH', url, { phone: '77000000004' })).status, 409, 'телефон занят продавцом');
  assert.equal((await call('PATCH', url, { stage: 'lost' })).status, 400, 'для отказа нужна причина');
  assert.equal((await call('PATCH', url, { stage: 'constructor' })).status, 400);
  r = await call('PATCH', url, { stage: 'lost', lost_reason: 'Дорого' });
  assert.equal(r.data.contact.lost_reason, 'Дорого');
  r = await call('PATCH', url, { stage: 'talks' });
  assert.deepEqual([r.data.contact.stage, r.data.contact.lost_reason], ['talks', null]);

  await call('POST', url + '/notes', { kind: 'call', body: 'Перезвонить в среду' }, support);
  assert.equal((await call('POST', url + '/tasks', { title: 'Звонок', due_at: 'завтра' })).status, 400);
  await call('POST', url + '/tasks', { title: 'Звонок', due_at: '2099-01-01T10:00' });
  let d = (await call('GET', url)).data;
  assert.equal(d.events[0].actor, 'Айгерім (қолдау)');
  await call('POST', `/crm/tasks/${d.tasks[0].id}/done`);
  d = (await call('GET', url)).data;
  assert.equal(d.tasks.length, 0);
  assert.equal((await call('DELETE', url, null, support)).status, 403);
  assert.equal((await call('DELETE', url)).status, 200);
  assert.equal((await call('GET', url)).status, 404);
});

test('CRM закрыта для продавцов, курьеров и гостей', async () => {
  const seller = await login('77000000004', 'seller123');
  const courier = await login('77000000003', 'courier123');
  for (const t of [seller, courier]) assert.equal((await call('GET', '/crm', null, t)).status, 403);
  assert.equal((await call('GET', '/crm', null, null)).status, 401);
});
