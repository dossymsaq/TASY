import { test, after, describe } from 'node:test'
import assert from 'node:assert/strict'
import { makeCity, makeUser, makeCourier, goOnline, makeOrder, offersOf, orderRow, backdate, until, rpc, sql, pointAt, cleanup } from './helpers.mjs'
after(cleanup)
const ids = (rows) => rows.map((r) => r.courier_id).sort()

describe('GEO MATCHING', { concurrency: true }, () => {
  test('радиус 2 → 3 → 5 км, без повторных уведомлений, таймер работает сам', async () => {
    const city = await makeCity()
    const [client, a, b, c, d, e, f] = await Promise.all([makeUser(), ...Array.from({ length: 6 }, () => makeCourier(city))])
    const dist = [500, 1990, 2010, 2990, 4990, 5010]
    await Promise.all([a, b, c, d, e, f].map((u, i) => goOnline(u, city, dist[i], i * 60)))
    const id = await makeOrder(client, city)

    let o = await offersOf(id)
    assert.deepEqual(ids(o), ids([{ courier_id: a.id }, { courier_id: b.id }]), 'сразу — только курьеры ближе 2 км')
    assert.ok(Math.abs(o[0].distance_m - 500) <= 1 && Math.abs(o[1].distance_m - 1990) <= 1)
    assert.equal((await orderRow(id)).status, 'searching')

    await backdate(id, 55)
    await rpc(c, 'courier_update_location', await pointAt(city, 2010, 120).then((p) => ({ p_lat: p.lat, p_lng: p.lng })))
    // 55-я секунда плюс секунды теста: до 60-й расширяться рано
    if ((await sql(`select now() < search_started_at + interval '60 s' as early from orders where id=$1`, [id]))[0].early)
      assert.equal((await offersOf(id)).length, 2)

    await backdate(id, 6)                                      // дальше только ждём таймер pg_cron
    o = await until(async () => { const x = await offersOf(id); return x.length === 4 && x })
    assert.deepEqual(ids(o), ids([a, b, c, d].map((u) => ({ courier_id: u.id }))))
    assert.equal((await orderRow(id)).search_radius_m, 3000)

    await backdate(id, 60)
    o = await until(async () => { const x = await offersOf(id); return x.length === 5 && x })
    assert.ok(!ids(o).includes(f.id), 'за 5 км уведомление не уходит никогда')
    assert.equal((await orderRow(id)).search_radius_m, 5000)
    assert.equal(new Set(ids(o)).size, o.length, 'повторов нет')
    const [{ n }] = await sql(`select count(*)::int n from outbox where order_id=$1 and kind='offer'`, [id])
    assert.equal(n, 5, 'в очередь push поставлено ровно по одному сообщению на курьера')
  })

  test('неподходящим курьерам заказ не показывается', async () => {
    const city = await makeCity(), other = await makeCity()
    const [client, ok, offline, stale, pending, blocked, foot, busy, foreign] = await Promise.all([
      makeUser(), makeCourier(city), makeCourier(city), makeCourier(city), makeCourier(city), makeCourier(city),
      makeCourier(city, { transport: 'foot' }), makeCourier(city), makeCourier(other)])
    await goOnline(busy, city, 100)
    const first = await makeOrder(client, city)
    assert.equal((await rpc(busy, 'accept_order', { p_order: first })).ok, true)

    await Promise.all([ok, offline, stale, pending, blocked, foot].map((u, i) => goOnline(u, city, 200 + i * 50)))
    await goOnline(foreign, city, 300)
    await rpc(offline, 'courier_go_offline')
    await sql(`update courier_locations set updated_at = now() - interval '6 minutes' where courier_id=$1`, [stale.id])
    await sql(`update couriers set status='suspended' where user_id=$1`, [pending.id])
    await sql(`update users set is_blocked=true where id=$1`, [blocked.id])

    const id = await makeOrder(client, city, { p_weight_kg: 15 })     // пешему — тяжело
    assert.deepEqual(ids(await offersOf(id)), [ok.id])
    for (const u of [offline, stale, pending, blocked, foot, busy, foreign]) {
      assert.deepEqual((await rpc(u, 'courier_offers')).map((x) => x.order_id).filter((x) => x === id), [])
      assert.equal((await rpc(u, 'accept_order', { p_order: id })).ok, false, 'и принять его напрямую тоже нельзя')
    }
    assert.equal((await rpc(ok, 'courier_offers'))[0].order_id, id)
  })

  test('курьер, вышедший на линию во время поиска, получает заказ сразу', async () => {
    const city = await makeCity()
    const [client, late, mover] = await Promise.all([makeUser(), makeCourier(city), makeCourier(city)])
    await goOnline(mover, city, 8000)
    const id = await makeOrder(client, city)
    assert.equal((await offersOf(id)).length, 0)
    await goOnline(late, city, 700)
    assert.deepEqual(ids(await offersOf(id)), [late.id])
    const p = await pointAt(city, 1500)
    await rpc(mover, 'courier_update_location', { p_lat: p.lat, p_lng: p.lng })
    assert.equal((await offersOf(id)).length, 2, 'въехавший в радиус — тоже')
  })

  test('отказ, истечение времени и повторный поиск', async () => {
    const city = await makeCity()
    const [client, a, b] = await Promise.all([makeUser(), makeCourier(city), makeCourier(city)])
    await Promise.all([goOnline(a, city, 300), goOnline(b, city, 600)])
    const id = await makeOrder(client, city)
    await rpc(a, 'decline_order', { p_order: id })
    assert.deepEqual(await rpc(a, 'courier_offers'), [])
    assert.equal((await rpc(a, 'accept_order', { p_order: id })).reason, 'not_offered')

    await backdate(id, 600)
    assert.equal((await rpc(b, 'accept_order', { p_order: id })).ok, false)
    await until(async () => (await orderRow(id)).status === 'no_courier')
    assert.deepEqual(await rpc(b, 'courier_offers'), [])

    assert.equal((await rpc(client, 'retry_search', { p_order: id })).ok, true)
    const second = (await offersOf(id)).filter((x) => x.round === 2)
    assert.deepEqual(ids(second), [b.id], 'отказавшемуся не предлагаем и во втором поиске')
    assert.equal(second[0].radius_m, 2000, 'новый поиск снова начинается с 2 км')
  })

  test('курьер отказался после принятия: заказ получает другой', async () => {
    const city = await makeCity()
    const [client, a, b] = await Promise.all([makeUser(), makeCourier(city), makeCourier(city)])
    await Promise.all([goOnline(a, city, 300), goOnline(b, city, 600)])
    const id = await makeOrder(client, city)
    assert.ok((await rpc(a, 'accept_order', { p_order: id })).ok)
    assert.equal((await rpc(b, 'accept_order', { p_order: id })).reason, 'taken')
    assert.ok((await rpc(a, 'courier_release_order', { p_order: id })).ok)
    assert.deepEqual(await rpc(a, 'courier_offers'), [])
    assert.equal((await rpc(b, 'courier_offers'))[0].order_id, id)
    assert.ok((await rpc(b, 'accept_order', { p_order: id })).ok)
    assert.equal((await orderRow(id)).courier_id, b.id)
  })

  test('лимит курьеров на линии в городе', async () => {
    const city = await makeCity({ max_online_couriers: 2 })
    const cs = await Promise.all(Array.from({ length: 6 }, () => makeCourier(city)))
    const res = await Promise.all(cs.map((c) => goOnline(c, city, 500)))
    assert.equal(res.filter((r) => r.ok).length, 2)
    assert.ok(res.filter((r) => !r.ok).every((r) => r.reason === 'city_full'))
  })

  test('в реальном времени: свои шаги города, без вмешательства в часы', async () => {
    const city = await makeCity({ step_seconds: 8, search_timeout_s: 24 })
    const [client, a, b, c] = await Promise.all([makeUser(), makeCourier(city), makeCourier(city), makeCourier(city)])
    await Promise.all([goOnline(a, city, 1000), goOnline(b, city, 2500), goOnline(c, city, 4500)])
    const id = await makeOrder(client, city)
    await until(async () => (await orderRow(id)).status === 'no_courier', 40000)
    const rows = await sql(`select n.courier_id, n.radius_m, extract(epoch from n.created_at - o.search_started_at)::float s
      from courier_notifications n join orders o on o.id=n.order_id where order_id=$1 order by 3`, [id])
    assert.deepEqual(rows.map((r) => [r.courier_id, r.radius_m]), [[a.id, 2000], [b.id, 3000], [c.id, 5000]])
    assert.ok(rows[0].s < 0.5)
    assert.ok(rows[1].s >= 8 && rows[1].s < 15, `второй шаг через ${rows[1].s} с`)
    assert.ok(rows[2].s >= 16 && rows[2].s < 23, `третий шаг через ${rows[2].s} с`)
  })
})
