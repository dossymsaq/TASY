const { test, before, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.BANK_DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sandyq-')), 'test.sqlite');
process.env.BANK_ADMIN_PASSWORD = 'admin-secret';
process.env.BANK_OPEN_REGISTRATION = '1'; // приглашения проверяет invites.test.js
const { app, seed } = require('../index');
const { db } = require('../db');
const { reconcile } = require('../ledger');

let server, base;
before(async () => { await seed(); await new Promise((r) => { server = app.listen(0, r); }); base = `http://127.0.0.1:${server.address().port}/api`; });
after(() => server.close());

const key = () => crypto.randomUUID();
function session() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const raw = await res.text();
    return { status: res.status, headers: res.headers, data: raw.startsWith('{') ? JSON.parse(raw) : raw };
  };
}
let n = 0;
async function newClient(first = 'Айдос', last = 'Тестов') {
  const call = session(); const phone = `7702000${String(++n).padStart(4, '0')}`;
  const r = await call('POST', '/auth/register', { first_name: first, last_name: last, phone, password: 'password1' });
  assert.equal(r.status, 201);
  const info = async () => (await call('GET', '/me')).data;
  return { call, phone, info, kzt: (await info()).accounts[0].id, bal: async (cur = 'KZT') => (await info()).accounts.find((a) => a.currency === cur && a.kind === 'main').balance };
}

test('регистрация даёт счёт, карту и бонус; телефон уникален', async () => {
  const a = await newClient();
  const me = await a.info();
  assert.equal(me.total_kzt, 100_000_00);
  assert.match(me.card.number, /^9900\d{12}$/);
  assert.equal(me.user.password_hash, undefined);
  assert.equal((await session()('POST', '/auth/register', { first_name: 'X', last_name: 'Y', phone: a.phone, password: 'password1' })).status, 409);
});

test('перевод по телефону и карте, повтор не списывает дважды', async () => {
  const a = await newClient('Асель', 'Каримова'); const b = await newClient('Ерлан', 'Садыков');
  assert.equal((await a.call('POST', '/recipient', { to: b.phone })).data.name, 'Ерлан С.');
  const body = { from: a.kzt, to: b.phone, amount: '1500,50', key: key() };
  const r1 = await a.call('POST', '/transfer', body); const r2 = await a.call('POST', '/transfer', body);
  assert.equal(r1.status, 200); assert.equal(r1.data.id, r2.data.id);
  assert.equal(await a.bal(), 98_499_50); assert.equal(await b.bal(), 101_500_50);
  assert.equal((await a.call('POST', '/transfer', { ...body, amount: '1' })).status, 409);
  const card = (await b.info()).card.number;
  assert.equal((await a.call('POST', '/transfer', { from: a.kzt, to: card, amount: '100', key: key() })).status, 200);
  assert.equal((await b.call('GET', '/history')).data.items[0].title, 'Асель К.');
});

test('нельзя уйти в минус, взять чужой счёт или прислать кривую сумму', async () => {
  const a = await newClient(); const b = await newClient();
  const go = (x) => a.call('POST', '/transfer', { from: a.kzt, to: b.phone, amount: '10', key: key(), ...x });
  assert.equal((await go({ amount: '100000,01' })).status, 400);
  assert.equal((await go({ from: b.kzt })).status, 404);
  assert.equal((await go({ to: a.phone })).status, 400);
  for (const amount of ['-5', '0', '1.999', 'abc', '1e5', '', null]) assert.equal((await go({ amount })).status, 400, String(amount));
  assert.equal(await a.bal(), 100_000_00); assert.equal(await b.bal(), 100_000_00);
});

test('параллельные переводы не тратят одни деньги дважды', async () => {
  const a = await newClient(); const b = await newClient();
  const rs = await Promise.all(Array.from({ length: 5 }, () => a.call('POST', '/transfer', { from: a.kzt, to: b.phone, amount: '60000', key: key() })));
  assert.equal(rs.filter((r) => r.status === 200).length, 1);
  assert.equal(await a.bal(), 40_000_00);
});

test('обмен валюты, копилка и отсутствие заработка на круговом обмене', async () => {
  const a = await newClient();
  const usd = (await a.call('POST', '/accounts', { currency: 'USD' })).data.id;
  assert.equal((await a.call('POST', '/accounts', { currency: 'USD' })).status, 409);
  await a.call('POST', '/transfer/own', { from: a.kzt, to: usd, amount: '51500', key: key() });
  assert.equal(await a.bal('USD'), 100_00);
  await a.call('POST', '/transfer/own', { from: usd, to: a.kzt, amount: '100', key: key() });
  assert.equal(await a.bal(), 99_000_00);
  const goal = (await a.call('POST', '/accounts', { kind: 'goal', name: 'Отпуск', target: '50000' })).data.id;
  assert.equal((await a.call('POST', '/transfer/own', { from: a.kzt, to: goal, amount: '9000', key: key() })).status, 200);
  assert.equal(await a.bal(), 90_000_00);
});

test('платежи и заморозка карты', async () => {
  const a = await newClient(); const b = await newClient();
  const pay = (x) => a.call('POST', '/pay', { service: 'utilities', ref: '1234567', amount: '5000', key: key(), ...x });
  assert.equal((await pay()).status, 200);
  assert.equal((await pay({ ref: 'abc' })).status, 400);
  await a.call('POST', '/card/freeze', { frozen: true });
  assert.equal((await pay()).status, 400);
  assert.equal((await b.call('POST', '/transfer', { from: b.kzt, to: (await a.info()).card.number, amount: '10', key: key() })).status, 400);
  assert.equal(await a.bal(), 95_000_00);
  assert.deepEqual((await a.call('GET', '/spending')).data.items, [{ name: 'Коммунальные услуги', total: 5_000_00 }]);
});

test('администратор: пополнение, лимит, блокировка; клиенту туда нельзя', async () => {
  const a = await newClient(); const b = await newClient();
  assert.equal((await a.call('GET', '/admin')).status, 403);
  assert.equal((await session()('GET', '/me')).status, 401);
  const adm = session();
  assert.equal((await adm('POST', '/auth/login', { phone: '77000000001', password: 'admin-secret' })).status, 200);
  const id = (await a.info()).user.id;
  assert.equal((await adm('POST', `/admin/clients/${id}/topup`, { amount: '2000000', key: key() })).status, 200);
  const send = (amount) => a.call('POST', '/transfer', { from: a.kzt, to: b.phone, amount, key: key() });
  assert.equal((await send('900000')).status, 200);
  const over = await send('100001');
  assert.equal(over.status, 400); assert.match(over.data.error, /лимит/);
  await adm('POST', `/admin/clients/${id}/active`, { active: false });
  assert.equal((await a.call('GET', '/me')).status, 401);
  assert.equal((await adm('GET', '/admin')).data.reconcile.ok, true);
});

test('подбор пароля блокируется', async () => {
  const a = await newClient(); const thief = session();
  for (let i = 0; i < 5; i++) assert.equal((await thief('POST', '/auth/login', { phone: a.phone, password: 'wrong' + i })).status, 401);
  assert.equal((await thief('POST', '/auth/login', { phone: a.phone, password: 'password1' })).status, 429);
});

test('выписка не содержит исполняемых формул', async () => {
  const a = await newClient(); const b = await newClient();
  await a.call('POST', '/transfer', { from: a.kzt, to: b.phone, amount: '10', note: '=1+1', key: key() });
  const r = await b.call('GET', '/statement.csv');
  assert.match(r.data, /"'=1\+1"/);
  const kk = (await b.call('GET', '/statement.csv?lang=kk')).data;
  assert.match(kk, /Күні \(UTC\);Шот;/); assert.match(kk, /"Теңгедегі шот";"Қош келдіңіз бонусы"/);
});

test('книга сходится, проводки нельзя изменить', () => {
  assert.deepEqual(reconcile(), { ok: true, drift: [] });
  assert.throws(() => db.exec('UPDATE entries SET amount = 1'), /append-only/);
  assert.throws(() => db.exec('DELETE FROM entries'), /append-only/);
});
