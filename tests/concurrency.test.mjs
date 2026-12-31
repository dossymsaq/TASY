import { test, after, describe } from 'node:test'
import assert from 'node:assert/strict'
import { makeCity, makeUser, makeCourier, goOnline, makeOrder, orderRow, rpc, sql, db, randomUUID, cleanup } from './helpers.mjs'
after(cleanup)
const N = 20

describe('Параллельность', { concurrency: true }, () => {
  test(`${N} курьеров одновременно нажимают «Принять» — заказ у одного (10 заказов подряд)`, async () => {
    const city = await makeCity()
    const [client, ...cs] = await Promise.all([makeUser(), ...Array.from({ length: N }, () => makeCourier(city))])
    await Promise.all(cs.map((c, i) => goOnline(c, city, 100 + i * 50, i * 17)))
    for (let i = 0; i < 10; i++) {
      const id = await makeOrder(client, city)
      const res = await Promise.all(cs.map((c) => rpc(c, 'accept_order', { p_order: id })))
      const winners = res.filter((r) => r.ok)
      assert.equal(winners.length, 1)
      assert.ok(res.filter((r) => !r.ok).every((r) => r.reason === 'taken'), JSON.stringify(res))
      const o = await orderRow(id)
      assert.equal(o.courier_id, cs[res.findIndex((r) => r.ok)].id)
      const st = await sql(`select status, count(*)::int n from courier_notifications where order_id=$1 group by 1 order by 1`, [id])
      assert.deepEqual(st, [{ status: 'accepted', n: 1 }, { status: 'taken', n: N - 1 }])
      const [{ n }] = await sql(`select count(*)::int n from order_status_history where order_id=$1 and status='assigned'`, [id])
      assert.equal(n, 1)
      await rpc(client, 'cancel_order', { p_order: id })
    }
  })

  test('один курьер не может взять два заказа сразу', async () => {
    const city = await makeCity()
    const [client, c] = await Promise.all([makeUser(), makeCourier(city)])
    await goOnline(c, city, 300)
    const orders = await Promise.all(Array.from({ length: 6 }, () => makeOrder(client, city)))
    const res = await Promise.all(orders.map((id) => rpc(c, 'accept_order', { p_order: id })))
    assert.equal(res.filter((r) => r.ok).length, 1)
    assert.ok(res.filter((r) => !r.ok).every((r) => r.reason === 'busy'))
    const won = orders[res.findIndex((r) => r.ok)]
    assert.deepEqual(await rpc(c, 'accept_order', { p_order: won }), { ok: true, order_id: won }, 'повтор запроса безопасен')
    // даже в обход функции база не допустит второй активный заказ
    const free = orders.find((x) => x !== won)
    await assert.rejects(sql(`update orders set status='assigned', courier_id=$2 where id=$1`, [free, c.id]), /orders_one_active_per_courier/)
  })

  test('«Принять» против «Отменить»: побеждает кто-то один', async () => {
    const city = await makeCity()
    const [client, c] = await Promise.all([makeUser(), makeCourier(city)])
    await goOnline(c, city, 300)
    for (let i = 0; i < 12; i++) {
      const id = await makeOrder(client, city)
      const [acc, can] = await Promise.all([rpc(c, 'accept_order', { p_order: id }), rpc(client, 'cancel_order', { p_order: id })])
      assert.ok(can.ok)                                     // до получения посылки отмена возможна всегда
      if (!acc.ok) assert.equal(acc.reason, 'cancelled')
      assert.equal((await orderRow(id)).status, 'cancelled')
    }
  })

  test('двойное нажатие «Найти курьера» создаёт один заказ', async () => {
    const city = await makeCity(), client = await makeUser(), key = randomUUID()
    const got = await Promise.all(Array.from({ length: 8 }, () => makeOrder(client, city, { p_idempotency_key: key })))
    assert.equal(new Set(got).size, 1)
  })

  test('нагрузка: принятие, GPS, диспетчер и отмены вместе — без взаимных блокировок', async () => {
    const city = await makeCity()
    const [client, ...cs] = await Promise.all([makeUser(), ...Array.from({ length: 12 }, () => makeCourier(city))])
    await Promise.all(cs.map((c, i) => goOnline(c, city, 100 + i * 80)))
    const orders = await Promise.all(Array.from({ length: 24 }, () => makeOrder(client, city)))
    let stop = false; const errors = []
    const guard = async (f) => { while (!stop) { try { await f() } catch (e) { errors.push(e.message) } } }
    const pick = (a) => a[Math.floor(Math.random() * a.length)]
    const work = [
      ...cs.map((c) => guard(async () => {
        await rpc(c, 'courier_update_location', { p_lat: city.lat + Math.random() * 0.01, p_lng: city.lng + Math.random() * 0.01 })
        const id = pick(orders); const r = await rpc(c, 'accept_order', { p_order: id })
        if (r.ok && Math.random() < 0.7) await rpc(c, 'courier_release_order', { p_order: id })
      })),
      guard(() => db.query('call private.matching_tick()')),
      guard(async () => { const id = pick(orders); await sql('select private.dispatch_order($1)', [id]) }),
    ]
    setTimeout(() => { stop = true }, 8000)
    await Promise.all(work)
    assert.deepEqual([...new Set(errors)], [])
    const dup = await sql(`select courier_id from orders where city_id=$1 and private.is_active_status(status) group by 1 having count(*)>1`, [city.id])
    assert.deepEqual(dup, [])
    const twice = await sql(`select order_id, round from courier_notifications n join orders o on o.id=n.order_id where o.city_id=$1 and n.status='accepted' group by 1,2 having count(*)>1`, [city.id])
    assert.deepEqual(twice, [])
  })
})
