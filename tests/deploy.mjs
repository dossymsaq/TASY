// Проверка scripts/deploy.mjs на втором, пустом Supabase в Docker (порты 553xx).
// Подменён только Management API: SQL выполняется в настоящей базе, функция запускается в настоящем Edge Runtime.
import http from 'node:http'
import { spawn, execFileSync, execFile } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import pg from 'pg'

const dir = mkdtempSync(tmpdir() + '/tasy-deploy-'), cli = process.cwd() + '/node_modules/.bin/supabase'
mkdirSync(dir + '/supabase/functions/notify', { recursive: true })
writeFileSync(dir + '/supabase/config.jsonc', readFileSync('supabase/config.jsonc', 'utf8').replace('"project_id": "tasy"', '"project_id": "tasy-deploy"').replaceAll(/"(port|shadow_port)": 543/g, '"$1": 553').replace('"inspector_port": 8083', '"inspector_port": 8183'))
cpSync('supabase/functions/notify', dir + '/supabase/functions/notify', { recursive: true })
const supa = (...a) => execFileSync(cli, a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
const until = async (f) => { for (let i = 0; i < 30; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 1000)) } throw new Error('не дождались') }
const ref = 'abcdefghijklmnopqrst', token = 'sbp_test', calls = []
let S, fn, log = '', smtpHost = null, authBody
const query = async (text) => { const c = new pg.Client(S.DB_URL); await c.connect(); try { const r = await c.query(text); return (Array.isArray(r) ? r.at(-1) : r).rows ?? [] } finally { await c.end() } }

const api = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c)
  const raw = Buffer.concat(chunks), path = req.url.replace(`/v1/projects/${ref}`, ''), json = () => JSON.parse(raw)
  const send = (code, v) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v ?? null)) }
  if (req.headers.authorization !== `Bearer ${token}`) return send(401, { message: 'Unauthorized' })
  calls.push(req.method + ' ' + path)
  try {
    if (path === '') return send(200, { ref, name: 'TASY', region: 'eu-central-1', status: 'ACTIVE_HEALTHY' })
    if (path === '/database/query') return send(201, await query(json().query))
    if (path === '/secrets') { writeFileSync(dir + '/env', json().map((x) => `${x.name}='${x.value}'\n`).join('')); return send(201) }
    if (path === '/functions/deploy?slug=notify') {
      const form = await new Response(raw, { headers: { 'content-type': req.headers['content-type'] } }).formData(), meta = JSON.parse(form.get('metadata'))
      assert.equal(meta.verify_jwt, false); assert.equal(form.get('file').name, meta.entrypoint_path)
      writeFileSync(dir + '/supabase/functions/notify/index.ts', await form.get('file').text())
      if (!fn) { fn = spawn(cli, ['functions', 'serve', '--env-file', dir + '/env'], { cwd: dir, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }); for (const s of [fn.stdout, fn.stderr]) s.on('data', (d) => { log += d }) }
      return send(201, { slug: 'notify' })
    }
    if (path === '/config/auth') { if (req.method === 'PATCH') { authBody = json(); smtpHost = authBody.smtp_host ?? smtpHost } return send(200, { smtp_host: smtpHost }) }
    if (path === '/api-keys?reveal=true') return send(200, [{ name: 'anon', type: 'legacy', api_key: S.ANON_KEY }, { name: 'default', type: 'publishable', api_key: S.PUBLISHABLE_KEY }])
    send(404, { message: 'нет такого пути: ' + path })
  } catch (e) { send(400, { message: e.message }) }
}).listen(0, '127.0.0.1')
await new Promise((r) => api.once('listening', r))
const base = { ...process.env, DEPLOY_ENV: '/dev/null', DEPLOY_APP_ENV: dir + '/app.env', SUPABASE_API_URL: `http://127.0.0.1:${api.address().port}`, SUPABASE_ACCESS_TOKEN: token, SUPABASE_PROJECT_REF: ref, APP_URL: 'https://tasy.example' }
const deploy = (args = [], over = {}) => new Promise((done) => execFile('node', ['scripts/deploy.mjs', ...args], { env: { ...base, SUPABASE_PROJECT_URL: S?.API_URL, SUPABASE_NOTIFY_URL: 'http://supabase_kong_tasy-deploy:8000/functions/v1/notify', ...over }, timeout: 100000 }, (e, out, err) => done({ code: e ? e.code ?? 1 : 0, out: out + err })))
const good = async (...a) => { const r = await deploy(...a); assert.equal(r.code, 0, r.out + log.slice(-1500)); return r.out }
const bad = async (re, ...a) => { const r = await deploy(...a); assert.equal(r.code, 1, r.out); assert.match(r.out, re) }
try {
  supa('start', '-x', 'studio,imgproxy,logflare,vector,supavisor,postgres-meta,mailpit')
  const st = supa('status', '-o', 'json'); S = JSON.parse(st.slice(st.indexOf('{')))
  await Promise.all([bad(/https/, [], { APP_URL: 'http://tasy.example' }), bad(/не принял/, [], { SUPABASE_ACCESS_TOKEN: 'x' }), bad(/20 латинских/, [], { SUPABASE_PROJECT_REF: 'abc' }), bad(/не полностью/, [], { SMTP_HOST: 'smtp.x' })])
  await query('create table public.foreign_data (id int)'); await bad(/чужие таблицы/); await query('drop table public.foreign_data'); console.log('✔ неверные настройки и чужая база останавливают запуск')

  calls.length = 0; assert.match(await good(['--check']), /20260101000005/)
  assert.equal((await query(`select count(*)::int n from pg_tables where schemaname = 'public'`))[0].n, 0); assert.ok(!calls.some((c) => /secrets|deploy|PATCH/.test(c))); console.log('✔ --check ничего не меняет')

  const t0 = Date.now(), first = await good(); console.log(first.trim().replaceAll(/^/gm, '    ')); console.log(`✔ развёртывание с нуля за ${Math.round((Date.now() - t0) / 1000)} с`)
  assert.equal(authBody.mailer_autoconfirm, true); assert.equal(authBody.site_url, 'https://tasy.example')
  assert.match(readFileSync(dir + '/app.env', 'utf8'), /VITE_SUPABASE_ANON_KEY=sb_publishable_/)
  assert.match(first, /VITE_SUPABASE_URL=http.*\n\s+VITE_SUPABASE_ANON_KEY=sb_publishable_/); assert.doesNotMatch(first, /sb_secret_|eyJ|sbp_/)
  const secret = () => query(`select decrypted_secret s from vault.decrypted_secrets where name = 'notify_secret'`), was = await secret()
  assert.ok(!first.includes(was[0].s), 'секрет не печатается')

  assert.match(await good([], { SMTP_HOST: 'smtp.x', SMTP_USER: 'u', SMTP_PASS: 'p', SMTP_FROM: 'a@tasy.example' }), /все миграции уже применены/)
  assert.equal(authBody.mailer_autoconfirm, false); assert.deepEqual(await secret(), was)
  await good(); assert.ok(!('mailer_autoconfirm' in authBody)); console.log('✔ повторный запуск безопасен, настроенная почта не сбрасывается')

  const email = `boss${Date.now()}@test.kz`
  const r = await fetch(S.API_URL + '/auth/v1/signup', { method: 'POST', headers: { apikey: S.PUBLISHABLE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'password-1', data: { full_name: 'Айгерим', phone: '+7 701 555 44 33', lang: 'ru' } }) }); assert.equal(r.status, 200, await r.text())
  await good(['--admin', email]); assert.equal((await query(`select role from public.users where role = 'admin'`)).length, 1); await bad(/не найден/, ['--admin', 'nobody@test.kz']); console.log('✔ администратор назначается')
  assert.match(execFileSync(cli, ['migration', 'list', '--db-url', S.DB_URL], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), /20260101000005/); console.log('✔ журнал миграций читает и Supabase CLI')

  // Второй путь, без токена: тот же результат из одного файла в SQL Editor.
  const setup = dir + '/setup.sql'; supa('db', 'reset')
  const made = await deploy(['--sql', setup], { SUPABASE_ACCESS_TOKEN: '', SUPABASE_PROJECT_REF: '' }); assert.equal(made.code, 0, made.out)
  const text = readFileSync(setup, 'utf8'), [row] = await query(text); assert.equal(row['Результат'], 'База TASY готова'); assert.equal(Number(row['Фоновых задач']), 4)
  await assert.rejects(query(text), /уже есть таблицы/)
  await until(async () => (await query(`select 1 from cron.job_run_details d join cron.job j using (jobid) where j.jobname = 'tasy-matching' and d.status = 'succeeded'`)).length)
  assert.equal((await query(`select public_url u from public.app_settings`))[0].u, 'https://tasy.example')
  assert.match(await good(['--check']), /все миграции уже применены/); console.log(`✔ база из одного файла для SQL Editor (${row['Таблиц']} таблиц), npm run deploy продолжает с того же места`)
} catch (e) { console.error(e); process.exitCode = 1 } finally {
  if (fn) try { process.kill(-fn.pid, 'SIGINT') } catch {}
  api.close(); try { supa('stop', '--no-backup') } catch {}
}
