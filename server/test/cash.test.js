// Режим по умолчанию: онлайн-оплаты нет, обе оплаты берёт курьер наличными
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DEMO = '1';
delete process.env.PAYMENT_MODE;
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tasy-cash-')), 'test.sqlite');
const app = require('../index');

test('обе оплаты наличными курьеру', async (t) => {
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  t.after(() => server.close());
  const call = async (method, url, body, token) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json() };
  };
  const login = async (phone, password) => (await call('POST', '/auth/login', { phone, password })).data.token;
  const seller = await login('77000000004', 'seller123');
  const courier = await login('77000000003', 'courier123');
  const admin = await login('77000000001', 'admin123');
  const stats = async () => (await call('GET', '/admin/stats', null, admin)).data;
  const create = async () => (await call('POST', '/seller/orders', { buyer_name: 'Ержан', buyer_phone: '77011112233', address: 'Сығанақ көшесі, 10', district: 'Медеу', item_desc: 'Кітап', weight_kg: 0.5, pay_now: true }, seller)).data.order;

  assert.equal((await call('GET', '/config')).data.online_pay, false);
  const o = await create();
  assert.equal(o.status, 'ready', 'курьеры видят заказ сразу');
  assert.equal(o.seller_paid, false);
  assert.equal((await call('POST', `/track/${o.code}/pay`)).status, 400, 'онлайн оплатить нельзя');
  assert.equal((await call('POST', `/seller/orders/${o.id}/pay`, null, seller)).status, 400);
  assert.equal((await stats()).revenue, 0);

  await call('POST', `/courier/orders/${o.id}/take`, null, courier);
  assert.equal((await call('POST', `/courier/orders/${o.id}/pickup`, null, courier)).status, 400, 'без денег продавца забрать нельзя');
  assert.equal((await call('POST', `/courier/orders/${o.id}/pickup`, { cash_received: true }, courier)).status, 200);
  assert.equal((await stats()).cash, 750);
  const code = (await call('GET', `/track/${o.code}`)).data.order.confirm_code;
  assert.equal((await call('POST', `/courier/orders/${o.id}/deliver`, { confirm_code: code }, courier)).status, 400);
  assert.equal((await call('POST', `/courier/orders/${o.id}/deliver`, { confirm_code: code, cash_received: true }, courier)).status, 200);
  assert.equal((await stats()).cash, 1500);

  const b = await create();
  await call('POST', `/courier/orders/${b.id}/take`, null, courier);
  await call('POST', `/courier/orders/${b.id}/pickup`, { cash_received: true }, courier);
  await call('POST', `/admin/orders/${b.id}/cancel`, {}, admin);
  const events = (await call('GET', `/track/${b.code}`)).data.order.events;
  assert.match(events.at(-1).note, /қолма-қол алынған 750 ₸ қайтарылуы керек/);
  assert.equal((await stats()).cash, 1500);
});
