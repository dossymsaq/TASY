const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
process.env.BANK_DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sandyq-inv-')), 'test.sqlite');
process.env.BANK_ADMIN_PASSWORD = 'admin-secret';
delete process.env.BANK_OPEN_REGISTRATION;
const { app, seed } = require('../index');
const { db } = require('../db');

let server, base, cookie;
async function call(method, url, body, auth) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(auth && { cookie: auth }) }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
let n = 0;
const register = (invite, phone = `7703000${String(++n).padStart(4, '0')}`) => call('POST', '/auth/register', { first_name: 'А', last_name: 'Б', phone, password: 'password1', invite });
const invite = async (note) => (await call('POST', '/admin/invites', { note }, cookie)).data.code;
before(async () => {
  await seed(); await new Promise((r) => { server = app.listen(0, r); }); base = `http://127.0.0.1:${server.address().port}/api`;
  cookie = (await call('POST', '/auth/login', { phone: '77000000001', password: 'admin-secret' })).cookie;
});
after(() => server.close());

test('приглашение: одно на один счёт, в том числе при одновременных запросах', async () => {
  assert.equal((await call('GET', '/auth/options')).data.invite_required, true);
  assert.equal((await register()).status, 403);
  const code = await invite('Дана');
  const rs = await Promise.all([register(code), register(code), register(code)]);
  assert.deepEqual(rs.map((r) => r.status).sort(), [201, 403, 403]);
  const admin = (await call('GET', '/admin', null, cookie)).data;
  assert.equal(admin.clients.length, 1); assert.equal(admin.invites.length, 0);
  assert.equal(admin.log[0].action, 'Регистрация по приглашению');
  assert.equal((await call('POST', '/admin/invites', {}, rs.find((r) => r.cookie).cookie)).status, 403, 'клиент не может приглашать');
});
test('без кода не узнать, чей телефон в банке; занятый телефон не сжигает код', async () => {
  const phone = db.prepare("SELECT phone FROM users WHERE role = 'client'").get().phone;
  assert.equal((await register('WRONG', phone)).status, 403);
  const code = await invite();
  assert.equal((await register(code, phone)).status, 409);
  assert.equal((await register(` ${code.slice(0, 5).toLowerCase()}-${code.slice(5)} `)).status, 201);
});
test('отозванный и просроченный коды не работают', async () => {
  const a = await invite(); const b = await invite();
  const id = db.prepare('SELECT id FROM invites WHERE code = ?').get(a).id;
  assert.equal((await call('POST', `/admin/invites/${id}/revoke`, {}, cookie)).status, 200);
  assert.equal((await call('POST', `/admin/invites/${id}/revoke`, {}, cookie)).status, 404);
  db.prepare('UPDATE invites SET expires_at = 1 WHERE code = ?').run(b);
  assert.equal((await register(a)).status, 403); assert.equal((await register(b)).status, 403);
});
