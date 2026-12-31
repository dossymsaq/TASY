import { test, after, describe } from 'node:test'
import assert from 'node:assert/strict'
import { makeCity, makeUser, makeCourier, goOnline, makeOrder, orderRow, rpc, sql, anon, service, until, pointAt, subscribe, cleanup } from './helpers.mjs'
after(cleanup)

async function assigned(over) {
  const city = await makeCity()
  const [client, courier] = await Promise.all([makeUser('Отправитель'), makeCourier(city)])
  await goOnline(courier, city, 800)
  const id = await makeOrder(client, city, over)
  assert.ok((await rpc(courier, 'accept_order', { p_order: id })).ok)
  return { city, client, courier, id }
}
const go = (c, id, to) => rpc(c, 'courier_advance', { p_order: id, p_to: to })

describe('Доставка', { concurrency: true }, () => {
  test('полный путь: 10 статусов, коды, раздельная оплата', async () => {
    const { client, courier, id } = await assigned()
    assert.equal((await go(courier, id, 'to_dropoff')).reason, 'bad_transition', 'перепрыгнуть статус нельзя')
    assert.equal((await go(client, id, 'to_pickup')).reason, 'not_found', 'заказчик статусы не двигает')
    assert.ok((await go(courier, id, 'to_pickup')).ok)
    assert.ok((await go(courier, id, 'at_pickup')).ok)
    const mine = await rpc(client, 'order_details', { p_order: id })
    const his = await rpc(courier, 'order_details', { p_order: id })
    assert.match(mine.pickup_code, /^\d{4}$/)
    assert.equal(his.pickup_code, undefined, 'курьер не видит код')
    assert.equal(his.tracking_token, undefined, 'и ссылку получателя')
    assert.equal((await rpc(courier, 'courier_confirm_code', { p_order: id, p_code: mine.pickup_code })).reason, 'not_paid')
    assert.ok((await rpc(client, 'pay_test_sender', { p_order: id })).ok)
    assert.equal((await rpc(client, 'pay_test_sender', { p_order: id })).ok, false, 'второй раз не списывается')
    assert.ok((await rpc(courier, 'courier_confirm_code', { p_order: id, p_code: mine.pickup_code })).ok)
    assert.equal((await rpc(client, 'cancel_order', { p_order: id })).reason, 'too_late')

    const track = async () => (await anon.rpc('track_order', { p_token: mine.tracking_token })).data
    let t = await track()
    assert.equal(t.amount, 750); assert.equal(t.payment_status, 'pending')
    assert.ok(t.courier.lat && t.courier.eta_min >= 1); assert.match(t.delivery_code, /^\d{4}$/)
    assert.ok((await go(courier, id, 'to_dropoff')).ok)
    assert.ok((await go(courier, id, 'at_dropoff')).ok)
    assert.equal((await rpc(courier, 'courier_confirm_code', { p_order: id, p_code: t.delivery_code })).reason, 'not_paid')
    assert.ok((await anon.rpc('pay_test_recipient', { p_token: mine.tracking_token })).data.ok)
    assert.ok((await rpc(courier, 'courier_confirm_code', { p_order: id, p_code: t.delivery_code })).ok)

    const d = await rpc(client, 'order_details', { p_order: id })
    assert.deepEqual(d.history.map((h) => h.status), ['new', 'searching', 'assigned', 'to_pickup', 'at_pickup', 'picked_up', 'to_dropoff', 'at_dropoff', 'delivered', 'completed'])
    assert.equal(d.courier.lat, undefined, 'после доставки координаты скрыты')
    assert.deepEqual([d.payments.sender.status, d.payments.recipient.status, d.total_price], ['paid', 'paid', 1500])
    t = await track(); assert.equal(t.delivery_code, null)
    assert.equal((await rpc(courier, 'courier_stats')).today, 1500)
    await rpc(client, 'leave_review', { p_order: id, p_rating: 4 })
    await assert.rejects(rpc(client, 'leave_review', { p_order: id, p_rating: 1 }))
    assert.equal(Number((await sql(`select rating from couriers where user_id=$1`, [courier.id]))[0].rating), 4)
    const sms = await sql(`select phone, body from outbox where order_id=$1 and channel='sms'`, [id])
    assert.equal(sms.length, 1); assert.equal(sms[0].phone, '+77015554433'); assert.ok(sms[0].body.includes(mine.tracking_token))
  })

  test('наличные и защита кода от перебора', async () => {
    const { client, courier, id } = await assigned()
    await go(courier, id, 'to_pickup'); await go(courier, id, 'at_pickup')
    assert.ok((await rpc(courier, 'courier_confirm_cash', { p_order: id })).ok)
    const { pickup_code } = await rpc(client, 'order_details', { p_order: id })
    const wrong = pickup_code === '0000' ? '1111' : '0000'
    const r = []
    for (let i = 0; i < 6; i++) r.push((await rpc(courier, 'courier_confirm_code', { p_order: id, p_code: wrong })).reason)
    assert.deepEqual(r, ['wrong_code', 'wrong_code', 'wrong_code', 'wrong_code', 'locked', 'locked'])
    assert.equal((await rpc(courier, 'courier_confirm_code', { p_order: id, p_code: pickup_code })).reason, 'locked')
    await sql(`update order_secrets set locked_until = now() where order_id=$1`, [id])
    assert.ok((await rpc(courier, 'courier_confirm_code', { p_order: id, p_code: pickup_code })).ok)
  })

  test('GPS: обновление, защита от запоздавших точек, Realtime у заказчика', async () => {
    const { city, client, courier, id } = await assigned()
    const seen = []
    await subscribe(client, 'courier_locations', courier.id, (x) => seen.push(x.lat))
    const p = await pointAt(city, 400), now = Date.now()
    // Подписка на стороне сервера включается чуть позже ответа — повторяем, как реальный курьер.
    await until(async () => {
      await rpc(courier, 'courier_update_location', { p_lat: p.lat, p_lng: p.lng, p_recorded_at: new Date().toISOString() })
      return seen.some((lat) => Math.abs(lat - p.lat) < 1e-9)     // раньше может прийти точка выхода на линию
    }, 15000)
    const old = await rpc(courier, 'courier_update_location', { p_lat: 1, p_lng: 1, p_recorded_at: new Date(now - 30000).toISOString() })
    assert.equal(old.saved, false)
    const d = await rpc(client, 'order_details', { p_order: id })
    assert.ok(Math.abs(d.courier.distance_m - 400) <= 1)
    await client.api.removeAllChannels()
  })

  test('Realtime: курьер мгновенно узнаёт о заказе и о том, что его забрали', async () => {
    const city = await makeCity()
    const [client, a, b] = await Promise.all([makeUser(), makeCourier(city), makeCourier(city)])
    await Promise.all([goOnline(a, city, 300), goOnline(b, city, 400)])
    const events = []
    await subscribe(b, 'courier_notifications', b.id, (x) => events.push(x))
    let id
    await until(async () => { id = await makeOrder(client, city); try { await until(() => events.some((e) => e.order_id === id), 1500); return true } catch { return false } }, 20000)
    assert.ok((await rpc(a, 'accept_order', { p_order: id })).ok)
    await until(() => events.some((e) => e.order_id === id && e.status === 'taken'))
    assert.ok(events.every((e) => e.courier_id === b.id), 'чужие уведомления не приходят')
    await b.api.removeAllChannels()
  })

  test('права доступа (RLS)', async () => {
    const { client, courier, id } = await assigned()
    const stranger = await makeUser()
    const rows = async (u, t) => (await u.api.from(t).select('*')).data ?? []
    for (const t of ['orders', 'courier_locations', 'payments', 'order_status_history', 'courier_notifications', 'couriers', 'audit_log', 'outbox', 'app_settings'])
      assert.equal((await rows(stranger, t)).length, 0, t)
    assert.equal(await rpc(stranger, 'order_details', { p_order: id }), null)
    assert.deepEqual((await rows(client, 'courier_locations')).map((r) => r.courier_id), [courier.id])
    assert.equal((await rows(stranger, 'users')).length, 1)
    for (const t of ['order_secrets', 'device_tokens'])
      assert.ok((await courier.api.from(t).select('*')).error, t)
    for (const [t, v] of [['orders', { sender_price: 1 }], ['users', { role: 'admin' }], ['couriers', { status: 'approved' }], ['payments', { status: 'paid' }], ['orders', { status: 'completed' }]])
      assert.ok((await client.api.from(t).update(v).not('created_at', 'is', null)).error, `${t} менять нельзя`)
    for (const [fn, a] of [['admin_stats', {}], ['admin_set_blocked', { p_user: courier.id, p_blocked: true }], ['confirm_provider_payment', { p_order: id, p_party: 'sender', p_provider: 'kaspi', p_ref: 'x', p_amount: 750 }], ['claim_outbox', {}]])
      await assert.rejects(rpc(client, fn, a), undefined, fn)
    assert.equal((await stranger.api.from('cities').update({ step_seconds: 5 }).eq('slug', 'almaty').select()).data?.length ?? 0, 0)
    for (const t of ['orders', 'users', 'courier_locations']) assert.ok((await anon.from(t).select('*')).error, 'anon ' + t)
    assert.ok((await anon.rpc('create_order', {})).error)
    assert.equal((await anon.rpc('track_order', { p_token: 'нет' })).data, null)
  })

  test('цена фиксирована, адрес вне города и неверный телефон отклоняются', async () => {
    const city = await makeCity(), client = await makeUser()
    const id = await makeOrder(client, city)
    await sql(`update tariffs set sender_price=900 where city_id=$1`, [city.id])
    assert.equal((await orderRow(id)).total_price, 1500)
    await assert.rejects(makeOrder(client, city, { p_dropoff_lat: 10 }), /out_of_city/)
    await assert.rejects(makeOrder(client, city, { p_recipient_phone: '123' }), /bad_phone/)
    await assert.rejects(makeOrder(client, city, { p_weight_kg: 21 }), /too_big/)
    await assert.rejects(makeOrder(client, city, { p_weight_kg: -1 }))
  })

  test('администратор: проверка документов, блокировка, отмена, вебхук оплаты, журнал', async () => {
    const { client, courier, id } = await assigned()
    const admin = await makeUser('Админ'), city = await makeCity()
    await sql(`select private.make_admin($1)`, [admin.email])
    const fresh = await makeCourier(city, { approved: false })
    assert.equal((await goOnline(fresh, city, 100)).reason, 'not_approved')
    assert.equal((await rpc(admin, 'admin_set_courier_status', { p_courier: fresh.id, p_status: 'approved' })).reason, 'documents_not_checked')
    await rpc(fresh, 'submit_document', { p_kind: 'id_card', p_path: fresh.id + '/id.jpg' })
    await assert.rejects(rpc(fresh, 'submit_document', { p_kind: 'selfie', p_path: courier.id + '/id.jpg' }), /bad_path/)
    const { error, data } = await admin.api.from('courier_documents').update({ status: 'approved' }).eq('courier_id', fresh.id).select('id,status')
    assert.equal(error, null); assert.equal(data.length, 1)
    assert.ok((await rpc(admin, 'admin_set_courier_status', { p_courier: fresh.id, p_status: 'approved' })).ok)
    assert.ok((await goOnline(fresh, city, 100)).ok)
    await rpc(admin, 'admin_set_blocked', { p_user: fresh.id, p_blocked: true })
    assert.equal((await goOnline(fresh, city, 100)).reason, 'not_approved')

    const pay = { p_order: id, p_party: 'sender', p_provider: 'kaspi', p_ref: 'ref-' + id, p_amount: 750 }
    assert.equal((await service.rpc('confirm_provider_payment', { ...pay, p_amount: 1 })).data.reason, 'amount_mismatch')
    assert.ok((await service.rpc('confirm_provider_payment', pay)).data.ok)
    assert.ok((await service.rpc('confirm_provider_payment', pay)).data.ok, 'повторный вебхук безопасен')
    await rpc(client, 'file_complaint', { p_order: id, p_text: 'Курьер опоздал' })
    assert.ok((await rpc(admin, 'admin_cancel_order', { p_order: id, p_reason: 'тест' })).ok)
    assert.deepEqual((await sql(`select party, status from payments where order_id=$1 order by party`, [id])), [{ party: 'sender', status: 'refunded' }, { party: 'recipient', status: 'cancelled' }])
    const stats = await rpc(admin, 'admin_stats', {})
    assert.ok(stats.orders_total > 0 && stats.days.length === 14)
    const log = await sql(`select entity from audit_log where actor_id=$1`, [admin.id])
    for (const e of ['couriers', 'users', 'courier_documents', 'payments']) assert.ok(log.some((l) => l.entity === e), e)
  })

  test('очередь уведомлений: неактуальные предложения не отправляются', async () => {
    const city = await makeCity()
    const [client, a, b] = await Promise.all([makeUser(), makeCourier(city), makeCourier(city)])
    await rpc(a, 'register_device', { p_token: 'tok-' + a.id })
    await Promise.all([goOnline(a, city, 300), goOnline(b, city, 400)])
    const id = await makeOrder(client, city)
    const old = await makeOrder(client, city)
    await sql(`update outbox set created_at = now() - interval '61 minutes' where order_id=$1`, [old])
    // Очередь общая для всех заказов: разбираем её до конца, как это делает функция notify.
    const drain = async () => { const all = []; for (;;) { const { data, error } = await service.rpc('claim_outbox', { p_limit: 500 }); if (error) throw error; all.push(...data); if (!data.length) return all } }
    const all = await drain(), mine = all.filter((x) => x.order_id === id)
    assert.equal(mine.length, 2); assert.deepEqual(mine.flatMap((x) => x.tokens), ['tok-' + a.id])
    assert.equal(all.filter((x) => x.order_id === old).length, 0, 'старое сообщение не отправляется')
    assert.equal((await drain()).filter((x) => x.order_id === id).length, 0, 'сообщение выдаётся один раз')
    const second = await makeOrder(client, city)
    await rpc(client, 'cancel_order', { p_order: second })
    await drain()
    const st = await sql(`select distinct status from outbox where order_id=$1 and kind='offer'`, [second])
    assert.deepEqual(st, [{ status: 'skipped' }])
  })
})
