// Рабочий режим: без демо-аккаунтов, с командой администратора и копиями базы
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tasy-prod-'));
process.env.DB_FILE = path.join(dir, 'prod.sqlite');
delete process.env.DEMO;
const demoEnv = { ...process.env, DEMO: '1' };

test('рабочий режим', async (t) => {
  execFileSync(process.execPath, ['-e', "require('./db')"], { cwd: root, env: demoEnv }); // база с демо-аккаунтами
  const app = require('../index');
  const { db } = require('../db');
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const login = async (phone, password, ip) => (await fetch(base + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: JSON.stringify({ phone, password }),
  }));

  assert.equal((await login('77000000001', 'admin123', '1.1.1.1')).status, 403, 'демо-администратор заблокирован');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users WHERE active = 1').get().n, 0);
  assert.equal((await (await fetch(base + '/config')).json()).demo, false);

  // Четыре приложения раздаёт тот же сервер
  const site = base.replace('/api', '');
  for (const key of Object.keys(require('../../mobile/apps.json'))) {
    const r = await fetch(`${site}/apps/${key}`);
    assert.equal(r.status, 200);
    assert.match(await r.text(), new RegExp(`TASY_APP = '${key}'`));
    assert.equal((await fetch(`${site}/apps/${key}.webmanifest`)).status, 200);
    assert.equal((await fetch(`${site}/apps/media/${key}.png`)).status, 200);
  }
  assert.equal((await fetch(site + '/apps/app.js')).status, 200);

  const admin = (...a) => spawnSync(process.execPath, ['admin.js', ...a], { cwd: root, env: process.env, encoding: 'utf8' });
  const pass = (r) => r.stdout.match(/Құпиясөз:\s+(\S+)/)[1];
  assert.equal(admin('123', 'Аты').status, 1);
  assert.equal(admin('77000000004', 'Аты').status, 1, 'чужую роль не меняем');
  const p1 = pass(admin('8 701 123 45 67', 'Асқар'));
  assert.equal((await login('77011234567', p1, '1.1.1.1')).status, 200);
  const p2 = pass(admin('+77011234567'));
  assert.equal((await login('77011234567', p1, '1.1.1.1')).status, 401, 'старый пароль не работает');
  assert.equal((await login('77011234567', p2, '1.1.1.1')).status, 200);

  for (let i = 0; i < 10; i++) assert.equal((await login('77011234567', 'qate', '2.2.2.2')).status, 401);
  assert.equal((await login('77011234567', p2, '2.2.2.2')).status, 429, 'подбор остановлен');
  assert.equal((await login('77011234567', p2, '3.3.3.3')).status, 200, 'с другого адреса вход работает');

  const { backup } = require('../backup');
  const { DatabaseSync } = require('node:sqlite');
  const copies = path.join(dir, 'backups');
  fs.mkdirSync(copies);
  for (let d = 10; d < 30; d++) fs.writeFileSync(path.join(copies, `tasy-2020-01-${d}.sqlite`), '');
  const copy = new DatabaseSync(backup(db), { readOnly: true });
  assert.equal(copy.prepare("SELECT COUNT(*) n FROM users WHERE phone = '77011234567'").get().n, 1);
  copy.close();
  assert.equal(fs.readdirSync(copies).length, 14);
});
