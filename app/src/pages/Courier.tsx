import { useEffect, useRef, useState } from 'react'
import { act, rpc, supabase, type Courier as CourierRow, type Offer, type OrderDetails, type OrderRow, type Status, type Transport } from '../lib/api'
import { locate, locationArgs, useCourierGps } from '../lib/gps'
import { distance, money, useI18n } from '../lib/i18n'
import { useLive } from '../lib/live'
import { enablePush, needsHomeScreen, pushConfigured } from '../lib/push'
import { useCity, useSession } from '../lib/session'
import { MapView } from '../components/map'
import { Ride } from '../components/scene'
import type { Marker } from '../components/map/types'
import { Button, Choice, Loading, Logo, MapScreen, Page, Points, RoundLink, Select, SplitReceipt, icons, useToast } from '../components/ui'

type Stats = { today: number; week: number; total: number; today_count: number; week_count: number; count: number }
type State = { courier: CourierRow | null; order: OrderDetails | null; offers: Offer[]; stats: Stats }

function ring() {
  navigator.vibrate?.([200, 100, 200])
  try {
    const a = new AudioContext()
    for (const [i, f] of [660, 880].entries()) { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.25, a.currentTime + i * 0.18); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + i * 0.18 + 0.3); o.connect(g).connect(a.destination); o.start(a.currentTime + i * 0.18); o.stop(a.currentTime + i * 0.18 + 0.3) }
    setTimeout(() => void a.close(), 1000)
  } catch { /* звук — дополнение, карточка заказа уже на экране */ }
}

function Apply({ again, onDone }: { again?: string | null; onDone: () => Promise<void> }) {
  const { t, lang } = useI18n(), { cities, userId, reload } = useSession(), city = useCity()
  const [transport, setTransport] = useState<Transport>('moto'), [cityId, setCityId] = useState(city?.id)
  const [files, setFiles] = useState<Record<string, File>>({})
  const docs = ['id_card', 'selfie', ...(transport === 'car' || transport === 'moto' ? ['driver_license'] : [])]
  const submit = async () => {
    const paths = await Promise.all(docs.map(async (kind) => {
      const path = `${userId}/${kind}-${Date.now()}.${files[kind].name.split('.').pop()!.toLowerCase().replace(/[^a-z0-9]/g, '')}`
      const { error } = await supabase.storage.from('courier-documents').upload(path, files[kind])
      if (error) throw error
      return [kind, path]
    }))
    // Это же фото увидит заказчик, когда курьер примет заказ.
    const face = `${userId}/${Date.now()}.${files.selfie.type.split('/')[1]}`
    const { error } = await supabase.storage.from('avatars').upload(face, files.selfie)
    if (error) throw error
    await rpc('set_photo', { p_url: supabase.storage.from('avatars').getPublicUrl(face).data.publicUrl })
    await rpc('apply_courier', { p_transport: transport, p_city: cityId })
    for (const [p_kind, p_path] of paths) await rpc('submit_document', { p_kind, p_path })
    await reload(); await onDone()
  }
  return (
    <Page title={t('applyT')} back="/client"><div className="space-y-6">
      {again !== undefined ? <p className="rounded-2xl bg-warn-bg p-4 text-warn"><b>{t('rejectedT')}.</b> {again}</p> : <p className="text-lg text-soft">{t('applyB')}</p>}
      <Choice label={t('transport')} value={transport} onChange={setTransport} cols="grid-cols-2" options={([['foot', 7], ['bicycle', 12], ['moto', 20], ['car', 50]] as const).map(([v, n]) => ({ value: v, label: t(v), hint: t('carries', { n }) }))} />
      <Select label={t('city')} value={cityId} onChange={(e) => setCityId(e.target.value)}>{cities.map((c) => <option key={c.id} value={c.id}>{lang === 'kk' ? c.name_kk : c.name_ru}</option>)}</Select>
      <ul className="space-y-2">{docs.map((k) => <li key={k}><label className={`flex min-h-16 cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 focus-within:outline-3 focus-within:outline-brand ${files[k] ? 'bg-ok-bg' : 'bg-field'}`}><span className="font-medium">{t('doc_' + k)}</span><span className={`text-[15px] font-semibold ${files[k] ? 'text-ok' : 'text-brand-dark'}`}>{files[k] ? t('uploaded') : t('choose')}</span>
        <input type="file" data-doc={k} accept={'image/jpeg,image/png,image/webp' + (k === 'selfie' ? '' : ',application/pdf')} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setFiles((x) => ({ ...x, [k]: f })) }} /></label></li>)}</ul>
      <Button className="w-full" disabled={docs.some((k) => !files[k])} onClick={submit}>{t(again !== undefined ? 'applyAgain' : 'apply')}</Button>
      {docs.some((k) => !files[k]) && <p className="text-center text-[15px] text-soft">{t('needDocs')}</p>}
    </div></Page>
  )
}

function OfferCard({ o, onAccept, onSkip }: { o: Offer; onAccept: () => Promise<void>; onSkip: () => Promise<void> }) {
  const { t } = useI18n()
  return (
    <article className="space-y-4 rounded-2xl border-2 border-brand p-4" data-testid="offer">
      <div><h2 className="font-semibold text-brand-dark">{t('offerT')}</h2><div className="flex items-end justify-between gap-3"><div className="num whitespace-nowrap font-display text-[52px] leading-none text-brand">{money(o.total_price)}</div></div><div className="num text-right text-[15px] leading-snug"><b className="block">{t('toYou', { d: distance(o.distance_m, t) })}</b><span className="text-soft">{t('route', { d: distance(o.route_m, t) })}</span></div></div>
      <Points from={o.pickup_address} to={o.dropoff_address} />
      <p className="text-[15px]">{t(o.parcel_type)}, {t('upTo')} {Number(o.weight_kg)} {t('kg')}, {t('size_' + o.size).toLowerCase()}{o.comment && <span className="block text-soft">{o.comment}</span>}</p>
      <div className="flex gap-2"><Button className="flex-[2] !px-3" onClick={onAccept}>{t('accept')}</Button><Button kind="plain" className="flex-1 !px-3" onClick={onSkip}>{t('skip')}</Button></div>
    </article>
  )
}

const NEXT: Partial<Record<Status, Status>> = { assigned: 'to_pickup', to_pickup: 'at_pickup', picked_up: 'to_dropoff', to_dropoff: 'at_dropoff' }
function ActiveOrder({ o, transport, refresh }: { o: OrderDetails; transport: Transport; refresh: () => Promise<void> }) {
  const { t } = useI18n(), [code, setCode] = useState('')
  const pickup = ['assigned', 'to_pickup', 'at_pickup'].includes(o.status), next = NEXT[o.status], here = o.status === 'at_pickup' || o.status === 'at_dropoff'
  const pay = pickup ? o.payments.sender : o.payments.recipient, person = pickup ? o.client : { name: o.recipient_name, phone: o.recipient_phone }
  const dest = pickup ? { lat: o.pickup_lat, lng: o.pickup_lng, address: o.pickup_address } : { lat: o.dropoff_lat, lng: o.dropoff_lng, address: o.dropoff_address }
  const does = (fn: string, args = {}) => async () => { try { await act(fn, { p_order: o.id, ...args }) } finally { await refresh() } }
  useEffect(() => setCode(''), [o.status])
  return (
    <div className="space-y-5">
      <div><p className="num text-soft">№{o.number}, {t('s_' + o.status).toLowerCase()}</p><h1 className="mt-1 text-2xl font-bold">{dest.address}</h1></div>
      <div className="flex items-center justify-between gap-3"><div><div className="text-sm text-soft">{t(pickup ? 'sender' : 'recipient')}</div><div className="text-lg font-medium">{person.name}</div></div><a href={'tel:' + person.phone} className="inline-flex min-h-12 items-center rounded-full bg-tint px-4 font-semibold text-coal">{t('call')}</a></div>
      {next && <div className="grid gap-2"><Button className="!min-h-16 !text-lg" onClick={does('courier_advance', { p_to: next })}>{t('a_' + next)}</Button>
        <a className="inline-flex min-h-14 items-center justify-center rounded-full bg-tint font-semibold text-coal" target="_blank" rel="noreferrer" href={`https://2gis.ru/routeSearch/rsType/${transport === 'foot' || transport === 'bicycle' ? 'pedestrian' : 'car'}/to/${dest.lng},${dest.lat}`}>{t('navigate')}</a></div>}
      {here && pay.status === 'pending' && <div className="space-y-3 rounded-2xl bg-warn-bg p-4"><p className="text-warn">{t('cashFirst', { n: pay.amount })}</p><Button kind="dark" className="w-full" onClick={does('courier_confirm_cash')}>{t('cashGot', { n: pay.amount })}</Button></div>}
      {here && pay.status === 'paid' && <form className="space-y-3" onSubmit={(e) => e.preventDefault()}><label className="block"><span className="mb-1.5 block font-medium">{t(pickup ? 'askPickup' : 'askDrop')}</span>
        <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="off" name="code" className="num h-18 w-full rounded-2xl bg-field text-center font-display text-5xl tracking-[.3em] focus:outline-3 focus:outline-brand" /></label>
        <Button className="w-full !min-h-16 !text-lg" disabled={code.length < 4} onClick={async () => { try { await does('courier_confirm_code', { p_code: code })() } catch (e) { setCode(''); throw e } }}>{t(pickup ? 'confirmPickup' : 'confirmDrop')}</Button></form>}
      <p className="text-[15px]">{t(o.parcel_type)}, {t('upTo')} {Number(o.weight_kg)} {t('kg')}, {t('size_' + o.size).toLowerCase()}{o.comment && <span className="block text-soft">{o.comment}</span>}</p>
      <SplitReceipt asCourier sender={o.sender_price} recipient={o.recipient_price} senderInfo={o.payments.sender} recipientInfo={o.payments.recipient} />
      {pickup && <Button kind="link" className="!text-bad" onClick={async () => { if (confirm(t('releaseSure'))) await does('courier_release_order')() }}>{t('release')}</Button>}
    </div>
  )
}

export default function Courier() {
  const { t } = useI18n(), toast = useToast(), { userId } = useSession(), city = useCity()
  const { data: s, error, refresh } = useLive<State>(async () => {
    const [c, active, offers, stats] = await Promise.all([supabase.from('couriers').select('*').eq('user_id', userId!).maybeSingle(),
      supabase.from('orders').select('id').eq('courier_id', userId!).in('status', ['assigned', 'to_pickup', 'at_pickup', 'picked_up', 'to_dropoff', 'at_dropoff', 'delivered']).maybeSingle(),
      rpc<Offer[]>('courier_offers'), rpc<Stats>('courier_stats')])
    if (c.error || active.error) throw c.error ?? active.error
    return { courier: c.data as CourierRow | null, order: active.data ? await rpc<OrderDetails>('order_details', { p_order: (active.data as OrderRow).id }) : null, offers, stats }
  }, [{ table: 'courier_notifications', filter: `courier_id=eq.${userId}` }, { table: 'orders', filter: `courier_id=eq.${userId}` }, { table: 'payments' }], 6000)
  const online = !!s?.courier?.is_online
  const { fix, setFix, lost } = useCourierGps(online, () => void refresh())

  // Новое предложение — звук; пропавшее не по своей воле — объяснить, что случилось.
  const seen = useRef(new Map<string, number>()), mine = useRef(new Set<string>())
  useEffect(() => {
    if (!s) return
    const now = new Map(s.offers.map((o) => [o.order_id, o.number]))
    if ([...now.keys()].some((id) => !seen.current.has(id))) ring()
    if (!s.order) for (const [id, number] of seen.current) if (!now.has(id) && !mine.current.has(id)) {
      void supabase.from('courier_notifications').select('status').eq('order_id', id).eq('courier_id', userId!).order('round', { ascending: false }).limit(1).then(({ data }) => {
        const st = data?.[0]?.status; if (st === 'taken') toast(t('takenNote', { n: number })); else if (st === 'cancelled') toast(t('goneNote', { n: number })) })
    }
    seen.current = now
  }, [s])

  if (!s) return error ? <p className="p-8 text-bad">{t('e_network')}</p> : <Loading />
  const c = s.courier
  if (!c) return <Apply onDone={refresh} />
  if (c.status === 'rejected') return <Apply again={c.status_reason} onDone={refresh} />
  if (c.status !== 'approved') return <Page title={t(c.status === 'pending' ? 'pendingT' : 'suspendedT')} back="/profile"><Ride /><p className="mt-5 text-lg text-soft">{c.status === 'pending' ? t('pendingB') : c.status_reason}</p></Page>

  const goOnline = async () => {
    // Вопрос задаём сразу по нажатию (позже Safari и Firefox его не покажут), но ответа не ждём:
    // браузер может спрятать вопрос, а выход на линию от уведомлений зависеть не должен.
    if (pushConfigured && Notification.permission === 'default') void enablePush().catch(() => {})
    const f = await locate(); setFix(f)
    await act('courier_go_online', await locationArgs(f)); await refresh()
  }
  const accept = (o: Offer) => async () => {
    mine.current.add(o.order_id)
    // Свежая точка перед принятием; если GPS молчит, решает последняя известная серверу.
    await locate(1500, 10000).then(async (f) => rpc('courier_update_location', await locationArgs(f))).catch(() => {})
    try { await act('accept_order', { p_order: o.order_id }) } finally { await refresh() }
  }
  const skip = (o: Offer) => async () => { mine.current.add(o.order_id); await rpc('decline_order', { p_order: o.order_id }); await refresh() }

  const o = s.order, first = s.offers[0], shown = o ?? first
  const markers: Marker[] = [...(shown ? [{ id: 'a', kind: 'pickup' as const, lat: shown.pickup_lat, lng: shown.pickup_lng }, { id: 'b', kind: 'dropoff' as const, lat: shown.dropoff_lat, lng: shown.dropoff_lng }] : []), ...(fix ? [{ id: 'me', kind: 'courier' as const, lat: fix.lat, lng: fix.lng }] : [])]
  const stat = (label: string, sum: number, n: number) => <div><div className="text-sm text-soft">{label}</div><div className="num font-display text-[28px] leading-tight">{money(sum)}</div><div className="num text-sm text-soft">{t('trips', { n })}</div></div>
  return (
    <MapScreen map={<MapView center={fix ?? city} zoom={14} markers={markers} fitKey={shown ? (o ? o.id : first.order_id) + !!fix : fix ? 'me' : ''} />}
      top={<><span className="rounded-full bg-white px-4 py-2.5 shadow-md md:p-0 md:shadow-none"><Logo /></span><span className="flex gap-2"><RoundLink to="/courier/history" label={t('myOrders')}>{icons.clock}</RoundLink><RoundLink to="/profile" label={t('profile')}>{icons.user}</RoundLink></span></>}>
      {online && lost && <p role="alert" className="mb-4 rounded-2xl bg-bad-bg p-4 text-bad">{t('gpsLost')}</p>}
      {o ? <ActiveOrder o={o} transport={c.transport} refresh={refresh} /> : <div className="space-y-5">
        {online && s.offers.map((x) => <OfferCard key={x.order_id} o={x} onAccept={accept(x)} onSkip={skip(x)} />)}
        {!s.offers.length && <div>{!online && <div className="mb-5"><Ride /></div>}<h1 className="title flex items-center gap-2.5"><i className={`size-3.5 rounded-full ${online ? 'bg-[#1d9a57]' : 'bg-line'}`} />{t(online ? 'onlineT' : 'offlineT')}</h1><p className="mt-1 text-soft">{t(online ? 'onlineB' : 'offlineB')}</p>{needsHomeScreen && <p className="mt-3 rounded-2xl bg-tint p-4 text-[15px]">{t('iosPush')}</p>}</div>}
        {online ? <Button kind="plain" className="w-full" onClick={async () => { await act('courier_go_offline'); await refresh() }}>{t('goOffline')}</Button> : <Button className="w-full !min-h-16 !text-lg" onClick={goOnline}>{t('goOnline')}</Button>}
        <section className="border-t border-line pt-4"><h2 className="mb-2 font-semibold">{t('earnings')}</h2><div className="grid grid-cols-3 gap-3">{stat(t('today'), s.stats.today, s.stats.today_count)}{stat(t('week'), s.stats.week, s.stats.week_count)}{stat(t('allTime'), s.stats.total, s.stats.count)}</div></section>
      </div>}
    </MapScreen>
  )
}
