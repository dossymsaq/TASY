import { useParams } from 'react-router'
import { act, rpc, type CourierCard, type PayInfo, type Status } from '../lib/api'
import { distance, money, useI18n } from '../lib/i18n'
import { useLive } from '../lib/live'
import { MapView } from '../components/map'
import { Button, CodeCard, CourierInfo, Loading, Logo, MapScreen } from '../components/ui'

type Tracked = { number: number; status: Status; sender_name: string; dropoff_address: string; dropoff_lat: number; dropoff_lng: number; amount: number; payment_status: PayInfo['status']; payments_test_mode: boolean; delivery_code: string | null; courier: CourierCard | null }

export default function Track() {
  const { token } = useParams(), { t, lang, setLang } = useI18n()
  const { data: o, error, refresh } = useLive(() => rpc<Tracked | null>('track_order', { p_token: token }), [], 5000)
  if (o === undefined) return error ? <p className="p-8 text-bad">{t('e_network')}</p> : <Loading />
  if (o === null) return <main className="mx-auto max-w-md space-y-4 p-8"><Logo /><p className="text-lg">{t('trackBad')}</p></main>
  const c = o.courier, over = ['delivered', 'completed', 'cancelled'].includes(o.status)
  return (
    <MapScreen map={<MapView center={{ lat: o.dropoff_lat, lng: o.dropoff_lng }} fitKey={String(!!c?.lat)} markers={[{ id: 'b', kind: 'dropoff', lat: o.dropoff_lat, lng: o.dropoff_lng }, ...(c?.lat && c.lng ? [{ id: 'c', kind: 'courier' as const, lat: c.lat, lng: c.lng, title: c.name }] : [])]} />}
      top={<><span className="rounded-full bg-white px-4 py-2.5 shadow-md md:p-0 md:shadow-none"><Logo /></span><button type="button" onClick={() => setLang(lang === 'ru' ? 'kk' : 'ru')} className="min-h-11 rounded-full bg-white px-4 font-medium shadow-md md:shadow-none">{lang === 'ru' ? 'Қазақша' : 'Русский'}</button></>}>
      <div className="space-y-5">
        <div><p className="text-soft">{t('trackT', { name: o.sender_name })}</p><h1 className="title mt-1">{t((['picked_up', 'to_dropoff', 'at_dropoff'].includes(o.status) ? 'r_' : 's_') + o.status)}</h1>
          {c?.eta_min && o.status !== 'at_dropoff' && <p className="num mt-1 text-lg">{t('etaMe', { n: c.eta_min })}, {distance(c.distance_m!, t)}</p>}</div>
        {c && !over && <CourierInfo c={c} />}
        {!over && (o.delivery_code ? <CodeCard title={t('codeDrop')} hint={t('codeDropB')} code={o.delivery_code} /> : <p className="rounded-2xl bg-field p-4 text-[15px] text-soft">{t('codeLater')}</p>)}
        {o.status !== 'cancelled' && <div className="space-y-3"><div className="flex items-center justify-between rounded-2xl bg-coal px-5 py-4 text-white"><div><div className="num font-display text-[40px] leading-none text-[#ff7a33]">{money(o.amount)}</div></div><span className={o.payment_status === 'paid' ? 'text-[#7fe3ad]' : 'text-[#ffd898]'}>{t('pay_' + o.payment_status)}</span></div>
          {o.payment_status === 'pending' && (o.payments_test_mode ? <><Button className="w-full" onClick={async () => { await act('pay_test_recipient', { p_token: token }); await refresh() }}>{t('payTest', { n: o.amount })}</Button><p className="text-sm text-soft">{t('testNote', { n: o.amount })}</p></> : <p className="text-soft">{t('cashNote', { n: o.amount })}</p>)}</div>}
        <div className="border-t border-line pt-4"><div className="text-sm text-soft">{t('deliverTo')}</div><div className="font-medium">{o.dropoff_address}</div><div className="num mt-1 text-sm text-soft">№{o.number}</div></div>
      </div>
    </MapScreen>
  )
}
