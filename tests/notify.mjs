// Проверка цепочки уведомлений: база → pg_net → Edge Function → (поддельные) Google OAuth, FCM и Mobizon.
import http from 'node:http'
import { spawn, execFileSync } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { makeCity, makeUser, makeCourier, goOnline, makeOrder, rpc, sql, db, until } from './helpers.mjs'

const gateway = execFileSync('docker', ['network', 'inspect', 'supabase_network_tasy', '-f', '{{(index .IPAM.Config 0).Gateway}}'], { encoding: 'utf8' }).trim()
const got = { push: [], sms: [], oauth: 0 }
const fake = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c
  res.setHeader('Content-Type', 'application/json')
  if (req.url === '/token') { got.oauth++; assert.match(body, /assertion=ey/); return res.end('{"access_token":"at","expires_in":3600}') }
  if (req.url.includes('/messages:send')) {
    const m = JSON.parse(body).message; got.push.push(m)
    if (m.token.startsWith('dead')) { res.statusCode = 404; return res.end('{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}') }
    if (m.token.startsWith('flaky') && got.push.filter((x) => x.token === m.token).length === 1) { res.statusCode = 503; return res.end('{}') }
    return res.end('{"name":"ok"}')
  }
  got.sms.push(Object.fromEntries(new URLSearchParams(body))); res.end('{"code":0}')
}).listen(0, '0.0.0.0')
await new Promise((r) => fake.once('listening', r))
const base = `http://${gateway}:${fake.address().port}`
const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' })
const envFile = mkdtempSync(tmpdir() + '/tasy-') + '/env'
writeFileSync(envFile, `MOBIZON_API_KEY=k\nMOBIZON_BASE_URL=${base}\nFCM_BASE_URL=${base}\nFIREBASE_SERVICE_ACCOUNT='${JSON.stringify({ project_id: 'p', client_email: 'a@b', private_key: pem, token_uri: base + '/token' })}'\n`)
const fn = spawn('npx', ['supabase', 'functions', 'serve', '--env-file', envFile], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
let log = ''; fn.stdout.on('data', (d) => { log += d }); fn.stderr.on('data', (d) => { log += d })
try {
  await sql(`delete from vault.secrets where name in ('notify_url','notify_secret')`)
  await sql(`update outbox set status='skipped' where status='pending'`)
  await sql(`select vault.create_secret('http://supabase_kong_tasy:8000/functions/v1/notify','notify_url'), vault.create_secret('local-secret','notify_secret')`)
  const url = 'http://127.0.0.1:54321/functions/v1/notify'
  await assert.rejects(rpc(await makeUser(), 'notify_config'), 'пароль функции виден пользователю')
  await until(() => { if (/boot error/.test(log)) throw new Error('функция не запустилась'); return fetch(url, { method: 'POST' }).then((r) => r.status === 403, () => false) }, 40000)    // без ключа — отказ
  const city = await makeCity(), [client, a] = await Promise.all([makeUser(), makeCourier(city)])
  for (const t of ['ok-', 'dead-']) await rpc(a, 'register_device', { p_token: t + a.id })
  await rpc(client, 'register_device', { p_token: 'flaky-' + client.id })
  await goOnline(a, city, 850)
  const t0 = Date.now(), id = await makeOrder(client, city)
  const offer = await until(() => got.push.find((m) => m.token === 'ok-' + a.id))
  console.log(`✔ push курьеру через ${Date.now() - t0} мс: ${offer.notification.title} | ${offer.notification.body}`)
  assert.equal(offer.data.order_id, id); assert.match(offer.notification.body, /850 м/)
  await until(async () => !(await sql(`select 1 from device_tokens where token=$1`, ['dead-' + a.id])).length); console.log('✔ отключённое устройство удалено')
  await rpc(a, 'accept_order', { p_order: id })
  const sms = await until(() => got.sms[0]); assert.equal(sms.recipient, '77015554433'); assert.match(sms.text, /\/t\/[0-9a-f]{32}$/); console.log('✔ SMS получателю:', sms.text.replace(/[0-9a-f]{32}/, '…'))
  await until(() => got.push.filter((m) => m.token === 'flaky-' + client.id).length === 2, 25000); console.log('✔ после сбоя FCM отправка повторилась')
  await until(async () => (await sql(`select count(*)::int n from outbox where order_id=$1 and status<>'sent'`, [id]))[0].n === 0)
  assert.equal((await fetch(url, { method: 'POST', headers: { 'x-notify-secret': 'wrong' } })).status, 403)
  assert.equal(got.oauth, 1); assert.equal(got.push.filter((m) => m.token === 'ok-' + a.id).length, 1)
  console.log('✔ всё доставлено по одному разу')
} catch (e) { console.error(e, log.slice(-3000)); process.exitCode = 1 } finally {
  await sql(`delete from vault.secrets where name in ('notify_url','notify_secret')`); try { process.kill(-fn.pid, 'SIGINT') } catch {} ; fake.close(); await db.end(); setTimeout(() => process.exit(), 1500)
}
