import { useRef, useState } from 'react'
import { useParams } from 'react-router'
import { act, canCancel, FLOW, isCarrying, rpc, type OrderDetails } from '../lib/api'
import { dateTime, distance, money, useI18n } from '../lib/i18n'
import { useLive, useNow } from '../lib/live'
import { MapView } from '../components/map'
import { Ride } from '../components/scene'
import type { Marker } from '../components/map/types'
import { Button, CodeCard, CourierInfo, Loading, Logo, MapScreen, Points, RoundLink, SplitReceipt, icons, useToast } from '../components/ui'

const km = (m: number) => (m / 1000).toLocaleString('ru-RU')

function Search({ o }: { o: OrderDetails }) {
  const { t } = useI18n(), now = useNow()
  // Считаем от часов сервера, чтобы обратный отсчёт совпадал с реальным расширением.
  const skew = useRef({ at: '', ms: 0 })
  if (skew.current.at !== o.server_time) skew.current = { at: o.server_time, ms: new Date(o.server_time).getTime() - Date.now() }
  const passed = Math.max(0, (now + skew.current.ms - new Date(o.search_started_at!).getTime()) / 1000)
  const { radius_steps_m: steps, step_seconds: sec } = o.search
  const i = Math.max(0, steps.indexOf(o.search_radius_m ?? steps[0])), left = Math.max(0, Math.ceil((i + 1) * sec - passed))
  return (
    <div className="space-y-4">
      <Ride /><div><h1 className="title">{t('searching')}</h1><p className="mt-1 text-soft">{t('notified', { n: o.notified })}</p></div>
      <ol className="grid grid-flow-col gap-2">{steps.map((s, n) => (
        <li key={s} aria-current={n === i ? 'step' : undefined} className={`rounded-full px-3 py-2 text-center ${n === i ? 'bg-brand text-white' : n < i ? 'bg-tint text-coal' : 'bg-field text-soft'}`}><span className="num font-display text-2xl leading-none">{km(s)} {t('km')}</span></li>))}</ol>
      <p className="num text-[15px] text-soft">{i < steps.length - 1 ? t('widen', { s: left, r: km(steps[i + 1]) }) : t('widest')}</p>
    </div>
  )
}

export default function OrderPage() {
  const { id } = useParams(), { t } = useI18n(), toast = useToast()
  const [courierId, setCourierId] = useState<string | null>(null)
  const { data: o, error, refresh } = useLive(async () => { const d = await rpc<OrderDetails | null>('order_details', { p_order: id }); setCourierId(d?.courier_id ?? null); return d },
    [{ table: 'orders', filter: `id=eq.${id}` }, { table: 'payments', filter: `order_id=eq.${id}` }, ...(courierId ? [{ table: 'courier_locations', filter: `courier_id=eq.${courierId}` }] : [])], 8000)
  const [complaint, setComplaint] = useState<string | null>(null)
  if (o === undefined) return error ? <p className="p-8 text-bad">{t('e_network')}</p> : <Loading />
  if (o === null) return <p className="p-8">{t('e_not_found')}</p>

  const searching = o.status === 'searching' || o.status === 'new', c = o.courier
  const toSender = ['assigned', 'to_pickup', 'at_pickup'].includes(o.status)
  const markers: Marker[] = [{ id: 'a', kind: 'pickup', lat: o.pickup_lat, lng: o.pickup_lng }, ...(searching ? [] : [{ id: 'b', kind: 'dropoff' as const, lat: o.dropoff_lat, lng: o.dropoff_lng }]),
    ...(c?.lat && c.lng ? [{ id: 'c', kind: 'courier' as const, lat: c.lat, lng: c.lng, title: c.name }] : [])]
  const ring = searching ? { lat: o.pickup_lat, lng: o.pickup_lng, radius: o.search_radius_m ?? o.search.radius_steps_m[0] } : null
  const link = `${location.origin}/t/${o.tracking_token}`
  const does = (fn: string, args = {}) => async () => { await act(fn, { p_order: o.id, ...args }); await refresh() }
  const cancel = async () => { if (confirm(t('cancelSure', { n: o.number }))) await does('cancel_order')() }
  const flow = o.history.filter((h) => h.status !== 'new')

  return (
    <MapScreen map={<MapView center={{ lat: o.pickup_lat, lng: o.pickup_lng }} markers={markers} ring={ring} pulse={searching} fitKey={searching ? 'r' + ring!.radius : o.status + !!c?.lat} />}
      top={<><RoundLink to="/client" label={t('back')}>{icons.back}</RoundLink><span className="hidden md:block"><Logo /></span></>}>
      <div className="space-y-5">
        {searching ? <><Search o={o} /><Button kind="plain" className="w-full" onClick={cancel}>{t('cancel')}</Button></> : o.status === 'no_courier'
          ? <div><h1 className="title">{t('noCourierT')}</h1><p className="mb-4 mt-1 text-soft">{t('noCourierB', { m: Math.round(o.search.timeout_s / 60) })}</p><Button className="w-full" onClick={does('retry_search')}>{t('retry')}</Button></div>
          : <div><h1 className="title">{t('s_' + o.status)}</h1>
            {c?.eta_min && !o.status.startsWith('at_') && <p className="num mt-1 text-lg">{t(toSender ? 'etaPickup' : 'etaDrop', { n: c.eta_min })} <span className="block text-[15px] text-soft">{t(toSender ? 'away' : 'awayDrop', { d: distance(c.distance_m!, t) })}. {t('approx')}</span></p>}</div>}

        {c && isCarrying(o.status) && <CourierInfo c={c} />}
        {toSender && o.pickup_code && <CodeCard title={t('codePickup')} hint={t('codePickupB')} code={o.pickup_code} />}

        {o.status === 'completed' && (o.review ? <p className="rounded-2xl bg-ok-bg p-4 font-medium text-ok">{t('thanks')}: {'★'.repeat(o.review.rating)}</p>
          : <div><h2 className="mb-2 text-lg font-bold">{t('rate')}</h2><div className="flex gap-2">{[1, 2, 3, 4, 5].map((n) => <Button key={n} kind="soft" aria-label={`${n} из 5`} className="flex-1 !px-0" onClick={async () => { await rpc('leave_review', { p_order: o.id, p_rating: n }); await refresh() }}>{n} ★</Button>)}</div></div>)}

        {o.status !== 'cancelled' && <div className="space-y-3">
          <SplitReceipt sender={o.sender_price} recipient={o.recipient_price} senderInfo={o.payments.sender} recipientInfo={o.payments.recipient} />
          {o.payments.sender.status === 'pending' && (o.payments_test_mode
            ? <><Button kind="dark" className="w-full" onClick={does('pay_test_sender')}>{t('payTest', { n: o.sender_price })}</Button><p className="text-sm text-soft">{t('testNote', { n: o.sender_price })}</p></>
            : <p className="text-[15px] text-soft">{t('cashNote', { n: o.sender_price })}</p>)}</div>}

        {isCarrying(o.status) && o.tracking_token && <div className="rounded-2xl border border-line p-4"><h2 className="font-semibold">{t('trackShare')}</h2><p className="mb-3 text-sm text-soft">{t('trackShareB')}</p>
          <div className="flex flex-wrap gap-2"><a className="inline-flex min-h-11 items-center rounded-full bg-tint px-4 text-[15px] font-semibold text-coal" target="_blank" rel="noreferrer"
            href={`https://wa.me/${o.recipient_phone.slice(1)}?text=${encodeURIComponent(t('shareText', { name: o.recipient_name, n: o.recipient_price, url: link }))}`}>{t('whatsapp')}</a>
            <Button small kind="plain" onClick={async () => { await navigator.clipboard.writeText(link); toast(t('copied')) }}>{t('copy')}</Button></div></div>}

        <Points from={o.pickup_address} to={o.dropoff_address} />
        <div className="text-[15px] text-soft">№{o.number}, {t(o.parcel_type).toLowerCase()}, {t('upTo')} {Number(o.weight_kg)} {t('kg')}. {o.recipient_name}, {o.recipient_phone}. {money(o.total_price)}</div>
        <ol className="space-y-1.5 border-t border-line pt-4 text-[15px]">{flow.map((h, i) => <li key={i} className="flex justify-between gap-3"><span>{t('s_' + h.status)}</span><time className="num shrink-0 text-soft">{dateTime(h.at)}</time></li>)}
          {isCarrying(o.status) && FLOW.slice(FLOW.indexOf(o.status) + 1).map((s) => <li key={s} className="text-soft/70">{t('s_' + s)}</li>)}</ol>
        {o.cancel_reason && <p className="text-soft">{o.cancel_reason}</p>}

        <div className="flex flex-wrap gap-x-5">
          {canCancel(o.status) && !searching && <Button kind="link" className="!text-bad" onClick={cancel}>{t('cancel')}</Button>}
          {o.courier_id && complaint === null && <Button kind="link" onClick={() => setComplaint('')}>{t('complain')}</Button>}</div>
        {complaint !== null && <div className="space-y-2"><textarea className="min-h-28 w-full rounded-xl bg-field p-4" placeholder={t('complainPh')} aria-label={t('complainPh')} value={complaint} maxLength={2000} onChange={(e) => setComplaint(e.target.value)} />
          <Button small disabled={complaint.trim().length < 5} onClick={async () => { await rpc('file_complaint', { p_order: o.id, p_text: complaint }); setComplaint(null); toast(t('complainSent')) }}>{t('complainSend')}</Button></div>}
      </div>
    </MapScreen>
  )
}
