const { test } = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sandyq-srv-'));
const cwd = path.join(__dirname, '..');
const env = { PATH: process.env.PATH, NODE_ENV: 'production', PORT: '0', BANK_DB_FILE: path.join(dir, 'b.sqlite'), BANK_BACKUP_DIR: path.join(dir, 'copies') };
const node = (args, extra) => spawnSync(process.execPath, args, { cwd, env: { ...env, ...extra }, encoding: 'utf8', timeout: 10000 });

test('на сервере нельзя запуститься в демо или со слабым паролем', () => {
  const demo = node(['index.js'], { BANK_DEMO: '1', BANK_ADMIN_PASSWORD: 'long-enough-secret' });
  assert.equal(demo.status, 1); assert.match(demo.stderr, /Демо-режим/);
  const weak = node(['index.js'], { BANK_ADMIN_PASSWORD: 'short' });
  assert.equal(weak.status, 1); assert.match(weak.stderr, /BANK_ADMIN_PASSWORD/);
});

test('запуск, копия на ходу, смена пароля, чистая остановка', async () => {
  const child = spawn(process.execPath, ['index.js'], { cwd, env: { ...env, BANK_ADMIN_PASSWORD: 'long-enough-secret' } });
  let out = ''; child.stdout.on('data', (d) => { out += d; });
  try {
    for (let i = 0; i < 100 && !out.includes('порт'); i++) await new Promise((r) => setTimeout(r, 50));
    assert.match(out, /порт/); assert.doesNotMatch(out, /long-enough-secret/, 'пароль не попадает в журнал');
    fs.mkdirSync(env.BANK_BACKUP_DIR);
    for (let i = 10; i < 26; i++) fs.writeFileSync(path.join(env.BANK_BACKUP_DIR, `bank-2020-01-${i}T00-00-00-000Z.sqlite`), '');
    assert.equal(node(['backup.js']).status, 0);
    const files = fs.readdirSync(env.BANK_BACKUP_DIR).sort();
    assert.equal(files.length, 14);
    const copy = new DatabaseSync(path.join(env.BANK_BACKUP_DIR, files.at(-1)), { readOnly: true });
    const hash = (d) => d.prepare("SELECT password_hash FROM users WHERE role = 'admin'").get().password_hash;
    const before = hash(copy); copy.close();
    assert.equal(node(['set-password.js', '77000000001']).status, 0);
    assert.equal(node(['set-password.js', '7']).status, 1);
    const live = new DatabaseSync(env.BANK_DB_FILE); assert.notEqual(hash(live), before); live.close();
  } finally {
    const code = new Promise((r) => { child.on('exit', r); });
    child.kill('SIGTERM');
    assert.equal(await code, 0);
  }
});
