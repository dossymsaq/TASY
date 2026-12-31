// Развёртывание TASY на supabase.com. Всё идёт по HTTPS через Management API: Docker и пароль базы не нужны.
//   npm run deploy -- --check          только показать, что изменится
//   npm run deploy                     база, функция уведомлений, ключи, вход, проверка
//   npm run deploy -- --admin почта    назначить администратора
//   npm run deploy -- --sql файл       без токена: вся база одним файлом для SQL Editor (нужен только APP_URL)
// Повторный запуск безопасен: применяются только новые миграции.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { parseArgs } from 'node:util'

process.chdir(new URL('..', import.meta.url).pathname)
const { values: arg } = parseArgs({ options: { check: { type: 'boolean' }, admin: { type: 'string' }, sql: { type: 'string' } } })
const file = process.env.DEPLOY_ENV ?? '.env.deploy'
const fromFile = existsSync(file) ? Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])) : {}
const env = (k) => process.env[k] || fromFile[k] || ''
class Stop extends Error {}
const ok = (t) => console.log('✔ ' + t), warn = (t) => console.log('! ' + t), plan = (t) => console.log('→ ' + t)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const lit = (v) => `'${String(v).replaceAll("'", "''")}'`

const ref = env('SUPABASE_PROJECT_REF'), api = env('SUPABASE_API_URL') || 'https://api.supabase.com'
const site = env('SUPABASE_PROJECT_URL') || `https://${ref}.supabase.co`

async function call(method, path, body, okStatus = []) {
  const form = body instanceof FormData
  const r = await fetch(`${api}/v1/projects/${ref}${path}`, { method, body: form ? body : body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}`, ...(body && !form && { 'Content-Type': 'application/json' }) } })
  const text = await r.text()
  if (r.ok || okStatus.includes(r.status)) return text ? JSON.parse(text) : null
  if (r.status === 401) throw new Stop('Supabase не принял SUPABASE_ACCESS_TOKEN.')
  if (r.status === 403 || r.status === 404) throw new Stop(`Нет доступа к проекту ${ref}: проверьте SUPABASE_PROJECT_REF и права токена. ${text.slice(0, 200)}`)
  let message = text; try { message = JSON.parse(text).message ?? text } catch {}
  throw new Stop(`${method} ${path} → ${r.status}: ${String(message).slice(0, 600)}`)
}
const sql = (query) => call('POST', '/database/query', { query })
async function until(what, fn, ms = 40000) {
  for (const end = Date.now() + ms; ; await sleep(1500)) {
    const r = await fn().catch((e) => { if (e instanceof Stop) throw e; return null })
    if (r) return r
    if (Date.now() > end) throw new Stop('Не дождались: ' + what)
  }
}

function settings() {
  const missing = [...(arg.sql ? [] : ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF']), ...(arg.admin ? [] : ['APP_URL'])].filter((k) => !env(k))
  if (missing.length) throw new Stop(`Заполните в ${file}: ${missing.join(', ')}. Образец — .env.deploy.example`)
  if (!arg.sql && !/^[a-z]{20}$/.test(ref)) throw new Stop('SUPABASE_PROJECT_REF — это 20 латинских букв из адреса проекта.')
  if (arg.admin) return {}
  const u = URL.canParse(env('APP_URL')) && new URL(env('APP_URL'))
  if (!u || u.protocol !== 'https:') throw new Stop('APP_URL должен начинаться с https://, иначе браузер не даст курьерам GPS.')
  const smtp = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'].filter((k) => env(k)).length
  if (smtp && smtp < 4) throw new Stop('SMTP заполнен не полностью: нужны SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM.')
  for (const k of ['FIREBASE_SERVICE_ACCOUNT', 'VITE_FIREBASE_CONFIG']) if (env(k)) try { JSON.parse(env(k)) } catch { throw new Stop(`${k}: это не JSON одной строкой.`) }
  return { url: u.origin, smtp: smtp === 4 }
}

const files = () => readdirSync('supabase/migrations').filter((f) => /^\d+_.+\.sql$/.test(f)).sort()
/** Миграция и запись о ней. Журнал в формате Supabase CLI: `supabase db push` продолжит с этого места. */
function withJournal(f) {
  const [, version, name] = f.match(/^(\d+)_(.+)\.sql$/), body = readFileSync('supabase/migrations/' + f, 'utf8')
  return `create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text not null primary key, statements text[], name text);
${body}
;insert into supabase_migrations.schema_migrations (version, name, statements) values (${lit(version)}, ${lit(name)}, array[${lit(body)}]);`
}
function sqlFile({ url }) {
  writeFileSync(arg.sql, `-- TASY: база целиком. Supabase → SQL Editor → вставить всё → Run. Только для пустого проекта.
begin;
do $$ begin
  if exists (select 1 from pg_tables where schemaname = 'public') then raise exception 'В проекте уже есть таблицы. Ничего не изменено.'; end if;
end $$;
${files().map(withJournal).join('\n')}
update public.app_settings set public_url = ${lit(url)};
commit;
select 'База TASY готова' as "Результат", (select count(*) from pg_tables where schemaname = 'public') as "Таблиц", (select count(*) from cron.job where jobname like 'tasy-%') as "Фоновых задач";
`)
  ok('файл для SQL Editor: ' + arg.sql)
}

async function migrate() {
  const local = files()
  const [state] = await sql(`select to_regclass('supabase_migrations.schema_migrations') is not null as history, exists (select 1 from pg_tables where schemaname = 'public') as tables`)
  const done = new Set(state.history ? (await sql('select version from supabase_migrations.schema_migrations')).map((r) => r.version) : [])
  const versions = local.map((f) => f.split('_')[0])
  const alien = [...done].filter((v) => !versions.includes(v))
  if (alien.length) throw new Stop(`В базе есть миграции, которых нет в этом коде (${alien.join(', ')}). Это другой проект или более новая версия.`)
  if (!done.size && state.tables) throw new Stop('В схеме public уже есть чужие таблицы. Возьмите пустой проект Supabase: чужие данные я не трогаю.')
  const todo = local.filter((f) => !done.has(f.split('_')[0]))
  if (!todo.length) return ok('база: все миграции уже применены')
  if (arg.check) return plan(`база: будут применены ${todo.join(', ')}`)
  for (const f of todo) {
    await sql(`begin;\n${withJournal(f)}\ncommit;`)       // одна транзакция
    ok('база: ' + f)
  }
}

async function notifications(url) {
  const channels = [env('FIREBASE_SERVICE_ACCOUNT') && 'push', env('MOBIZON_API_KEY') && 'SMS'].filter(Boolean)
  if (arg.check) return plan('уведомления: функция notify, ' + (channels.join(' и ') || 'без push и SMS'))
  const [old] = await sql(`select decrypted_secret as s from vault.decrypted_secrets where name = 'notify_secret'`)
  const secret = old?.s ?? randomBytes(32).toString('hex')
  const optional = ['FIREBASE_SERVICE_ACCOUNT', 'MOBIZON_API_KEY'].filter((k) => env(k)).map((name) => ({ name, value: env(name) }))
  await call('POST', '/secrets', [{ name: 'NOTIFY_SECRET', value: secret }, { name: 'PUBLIC_URL', value: url }, ...optional])
  const form = new FormData()
  form.append('metadata', JSON.stringify({ name: 'notify', entrypoint_path: 'index.ts', verify_jwt: false }))   // доступ закрыт NOTIFY_SECRET
  form.append('file', new Blob([readFileSync('supabase/functions/notify/index.ts')], { type: 'application/typescript' }), 'index.ts')
  await call('POST', '/functions/deploy?slug=notify', form)
  const fn = env('SUPABASE_NOTIFY_URL') || site + '/functions/v1/notify'
  await sql(`do $$ declare v record; i uuid; begin
  for v in select * from (values ('notify_url', ${lit(fn)}), ('notify_secret', ${lit(secret)})) x(n, s) loop
    select id into i from vault.secrets where name = v.n;
    if i is null then perform vault.create_secret(v.s, v.n); else perform vault.update_secret(i, v.s); end if;
  end loop; end $$`)
  const post = (h) => fetch(site + '/functions/v1/notify', { method: 'POST', headers: h })
  await until('функция notify отвечает', async () => (await post({ 'x-notify-secret': secret })).status === 200)
  if ((await post({})).status !== 403) throw new Stop('Функция notify отвечает без ключа. Не запускайте пилот, это нужно исправить.')
  ok('уведомления: функция работает, без ключа не пускает. Подключено: ' + (channels.join(' и ') || 'ничего'))
}

async function signIn(cfg) {
  const { url } = cfg
  // SMTP могли настроить в кабинете: тогда не трогаем ни его, ни подтверждение почты.
  const inCabinet = !cfg.smtp && Boolean((await call('GET', '/config/auth')).smtp_host)
  const smtp = cfg.smtp, confirmed = smtp || inCabinet; cfg.mail = confirmed
  if (arg.check) return plan(`вход: адрес ${url}, ${smtp ? 'письма через ' + env('SMTP_HOST') : inCabinet ? 'почта — как настроено в кабинете' : 'без подтверждения почты (SMTP не задан)'}`)
  await call('PATCH', '/config/auth', { site_url: url, uri_allow_list: url + '/**', password_min_length: 8, disable_signup: false, ...(!inCabinet && { mailer_autoconfirm: !smtp }),
    ...(smtp && { smtp_host: env('SMTP_HOST'), smtp_port: env('SMTP_PORT') || '587', smtp_user: env('SMTP_USER'), smtp_pass: env('SMTP_PASS'), smtp_admin_email: env('SMTP_FROM'), smtp_sender_name: 'TASY', rate_limit_email_sent: 100 }) })
  await sql(`update public.app_settings set public_url = ${lit(url)} where public_url is distinct from ${lit(url)}`)
  ok(`вход: адрес ${url}, ${smtp ? 'почта подтверждается письмом' : inCabinet ? 'почта — как настроено в кабинете' : 'почта не проверяется'}`)
}

let hosting = ''
async function appEnv() {
  if (arg.check) return
  const keys = (await call('GET', '/api-keys?reveal=true')).filter((k) => k.api_key)
  let key = (keys.find((k) => k.type === 'publishable') ?? {}).api_key
  key ??= (await call('POST', '/api-keys', { type: 'publishable', name: 'tasy_app' })).api_key
  const vars = { VITE_SUPABASE_URL: site, VITE_SUPABASE_ANON_KEY: key }
  for (const k of ['VITE_2GIS_KEY', 'VITE_GOOGLE_MAPS_KEY', 'VITE_FIREBASE_CONFIG', 'VITE_FIREBASE_VAPID_KEY']) vars[k] = env(k)
  const out = env('DEPLOY_APP_ENV') || 'app/.env.production.local'
  writeFileSync(out, Object.entries(vars).map(([k, v]) => `${k}=${v}\n`).join(''))
  ok(`приложение: ключи записаны в ${out}`)
  // Все VITE_* публичные: они попадают в код страницы.
  hosting = Object.entries(vars).filter(([, v]) => v).map(([k, v]) => `  ${k}=${v}`).join('\n')
  return key
}

/** Проверяем работающий проект, а не то, что команды прошли без ошибок. */
async function verify(key) {
  if (arg.check) return
  const rest = (p, o) => fetch(site + p, { ...o, headers: { apikey: key, 'Content-Type': 'application/json' } })
  await until('приложение видит города и тариф', async () => { const r = await rest('/rest/v1/tariffs?select=sender_price,recipient_price'); return r.ok && (await r.json()).length })
  for (const t of ['users', 'orders', 'couriers', 'courier_locations', 'courier_documents', 'payments', 'outbox', 'device_tokens', 'order_secrets', 'app_settings']) {
    const r = await rest(`/rest/v1/${t}?select=*&limit=1`), body = await r.json()
    if (r.ok ? body.length : ![401, 403, 404].includes(r.status)) throw new Stop(`Таблица ${t}: посторонний получил ответ ${r.status}. Не запускайте пилот, это нужно исправить.`)
  }
  if ((await rest('/rest/v1/rpc/claim_outbox', { method: 'POST', body: '{}' })).ok) throw new Stop('Очередь уведомлений доступна посторонним. Не запускайте пилот.')
  ok('доступ: посторонний видит только города и тарифы')
  const since = new Date().toISOString()
  await until('подбор курьеров запускается каждые 5 секунд', async () => {
    const rows = await sql(`select d.status, d.return_message from cron.job_run_details d join cron.job j using (jobid) where j.jobname = 'tasy-matching' and d.start_time > ${lit(since)} and d.status in ('succeeded', 'failed') order by d.start_time desc limit 2`)
    const bad = rows.find((r) => r.status === 'failed'); if (bad) throw new Stop('Подбор курьеров падает: ' + bad.return_message)
    return rows.length === 2
  })
  const [s] = await sql(`select (select count(*) from cron.job where active and jobname like 'tasy-%')::int as jobs, (select count(*) from pg_publication_tables where pubname = 'supabase_realtime')::int as live, (select count(*) from storage.buckets where id = 'courier-documents' and not public)::int as docs`)
  if (s.jobs < 4 || s.live < 4 || s.docs !== 1) throw new Stop('Развёрнуто не полностью: ' + JSON.stringify(s))
  ok('подбор курьеров работает, обновления в реальном времени включены, документы курьеров закрыты')
}

try {
  const cfg = settings()
  if (arg.sql) { sqlFile(cfg); process.exit() }
  const project = await call('GET', '')
  if (project.status !== 'ACTIVE_HEALTHY') throw new Stop(`Проект «${project.name}» сейчас ${project.status}. Дождитесь запуска или снимите с паузы.`)
  ok(`проект «${project.name}», регион ${project.region}`)
  if (arg.admin) { await sql(`select private.make_admin(${lit(arg.admin)})`); ok(`${arg.admin} — администратор`) }
  else {
    await migrate(); await notifications(cfg.url); await signIn(cfg); await verify(await appEnv())
    if (!cfg.mail) warn('SMTP не задан: зарегистрироваться можно с любой почтой, а сменить забытый пароль нельзя.')
    if (!env('VITE_2GIS_KEY')) warn('Нет ключа 2GIS: включится запасная карта.')
    if (!env('FIREBASE_SERVICE_ACCOUNT')) warn('Нет Firebase: курьер узнает о заказе, только пока приложение открыто.')
    console.log(arg.check ? '\nНичего не изменено. Запуск: npm run deploy' : `\nПеременные для хостинга (Cloudflare Pages → Settings → Variables and Secrets, Production):\n${hosting}\n\nДобавьте их и пересоберите сайт. Затем зарегистрируйтесь в приложении и выполните npm run deploy -- --admin ваша@почта`)
  }
} catch (e) { console.error('✘ ' + (e instanceof Stop ? e.message : e.stack + (e.cause ? '\n' + e.cause : ''))); process.exitCode = 1 }
