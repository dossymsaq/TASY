// Общие помощники: тесты ходят в локальный Supabase так же, как приложение, — через HTTP API.
import { createClient } from '@supabase/supabase-js'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

const env = process.env.SUPABASE_STATUS_JSON
  ?? execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
export const S = JSON.parse(env.slice(env.indexOf('{')))
if (!/127\.0\.0\.1|localhost/.test(S.API_URL)) throw new Error('Тесты запускаются только на локальной базе')

const opts = { auth: { persistSession: false, autoRefreshToken: false } }
export const service = createClient(S.API_URL, S.SERVICE_ROLE_KEY, opts)
export const anon = createClient(S.API_URL, S.ANON_KEY, opts)
export const db = new pg.Pool({ connectionString: S.DB_URL, max: 10 })
export const sql = async (text, params) => (await db.query(text, params)).rows
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export { randomUUID }

export async function rpc(user, fn, args) {
  const { data, error } = await user.api.rpc(fn, args)
  if (error) throw Object.assign(new Error(error.message), { code: error.code })
  return data
}

// Отдельный город на каждый тест: параллельные тесты не видят друг друга.
let n = Math.floor(Math.random() * 5000)
export async function makeCity(over = {}) {
  n += 1
  const lat = 44 + (n % 60) * 0.1, lng = 55 + Math.floor(n / 60) * 0.2
  const c = { step_seconds: 60, search_timeout_s: 600, location_ttl_s: 300, radius_steps_m: [2000, 3000, 5000], max_online_couriers: null, ...over }
  const [city] = await sql(
    `insert into cities (slug, name_ru, name_kk, lat, lng, is_active, step_seconds, search_timeout_s, location_ttl_s, radius_steps_m, max_online_couriers)
     values ($1,'Тест','Тест',$2,$3,true,$4,$5,$6,$7,$8) returning *`,
    ['test-' + randomUUID(), lat, lng, c.step_seconds, c.search_timeout_s, c.location_ttl_s, c.radius_steps_m, c.max_online_couriers])
  await sql(`insert into tariffs (city_id, name, sender_price, recipient_price, platform_fee, is_active) values ($1,'Т',750,750,0,true)`, [city.id])
  return city
}

export async function makeUser(name = 'Тест Клиент') {
  const email = `${randomUUID()}@test.local`, password = 'password-123'
  const { data, error } = await service.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: name, phone: '+7701' + String(Math.floor(Math.random() * 1e7)).padStart(7, '0') },
  })
  if (error) throw error
  const api = createClient(S.API_URL, S.ANON_KEY, opts)
  const { error: e2 } = await api.auth.signInWithPassword({ email, password })
  if (e2) throw e2
  return { id: data.user.id, api, email, password }
}

export async function makeCourier(city, { transport = 'moto', approved = true } = {}) {
  const u = await makeUser('Тест Курьер')
  await rpc(u, 'apply_courier', { p_transport: transport, p_city: city.id })
  if (approved) await sql(`update couriers set status='approved' where user_id=$1`, [u.id])
  return u
}

// Точка ровно в `m` метрах к северу от центра города — считает сама PostGIS.
export async function pointAt(city, m, azimuthDeg = 0) {
  const [p] = await sql(
    `select extensions.st_y(g::extensions.geometry) lat, extensions.st_x(g::extensions.geometry) lng
     from (select extensions.st_project(center, $2, radians($3)) g from cities where id=$1) x`, [city.id, m, azimuthDeg])
  return p
}

export async function goOnline(courier, city, m, azimuth = 0) {
  const p = await pointAt(city, m, azimuth)
  return rpc(courier, 'courier_go_online', { p_lat: p.lat, p_lng: p.lng })
}

export async function makeOrder(client, city, over = {}) {
  const d = await pointAt(city, 4000, 90)
  return rpc(client, 'create_order', {
    p_idempotency_key: randomUUID(), p_city: city.id,
    p_pickup_address: 'Абая 10', p_pickup_lat: city.lat, p_pickup_lng: city.lng,
    p_dropoff_address: 'Достык 97', p_dropoff_lat: d.lat, p_dropoff_lng: d.lng,
    p_recipient_name: 'Айгерим', p_recipient_phone: '8 (701) 555-44-33',
    p_parcel_type: 'box', p_weight_kg: 3, p_size: 'm', p_comment: '', ...over,
  })
}

export const offersOf = async (orderId) =>
  (await sql(`select courier_id, round, radius_m, distance_m, status from courier_notifications where order_id=$1 order by round, distance_m`, [orderId]))
export const orderRow = async (id) => (await sql(`select * from orders where id=$1`, [id]))[0]
export const backdate = (id, seconds) =>
  sql(`update orders set search_started_at = search_started_at - make_interval(secs => $2) where id=$1`, [id, seconds])

export async function until(fn, ms = 12000) {
  const t = Date.now()
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() - t > ms) throw new Error('Не дождались условия за ' + ms + ' мс')
    await sleep(150)
  }
}

// Realtime поднимается дольше остальных сервисов: подписываемся с повторами.
export async function subscribe(user, table, courierId, cb) {
  await user.api.realtime.setAuth((await user.api.auth.getSession()).data.session.access_token)
  for (let i = 0; i < 15; i++) {
    const ch = user.api.channel('t' + randomUUID()).on('postgres_changes',
      { event: '*', schema: 'public', table, filter: `courier_id=eq.${courierId}` }, (p) => cb(p.new))
    const ok = await new Promise((r) => { setTimeout(() => r(false), 5000); ch.subscribe((s) => { if (s === 'SUBSCRIBED') r(true); if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') r(false) }) })
    if (ok) return
    await user.api.removeChannel(ch); await sleep(500)
  }
  throw new Error('Realtime недоступен')
}

export async function cleanup() {
  await sql(`update cities set is_active=false where slug like 'test-%' and created_at < now() - interval '1 hour'`)
  await db.end()
}
