import { Link, useNavigate } from 'react-router'
import { supabase, type OrderRow } from '../lib/api'
import { money, useI18n } from '../lib/i18n'
import { useLive } from '../lib/live'
import { useCity, useSession } from '../lib/session'
import { MapView } from '../components/map'
import { Ride } from '../components/scene'
import { Button, Loading, Logo, MapScreen, RoundLink, StatusTag, icons } from '../components/ui'

export default function ClientHome() {
  const { t } = useI18n(), nav = useNavigate(), city = useCity(), { userId, tariffs } = useSession()
  const { data } = useLive(async () => {
    const { data, error } = await supabase.from('orders').select('*').eq('client_id', userId!).not('status', 'in', '(completed,cancelled)').order('created_at', { ascending: false })
    if (error) throw error
    return data as OrderRow[]
  }, [{ table: 'orders', filter: `client_id=eq.${userId}` }], 20000)
  if (!city) return <Loading />
  const price = tariffs.find((x) => x.city_id === city.id && x.kind === 'standard')
  const markers = (data ?? []).flatMap((o) => [{ id: o.id + 'a', kind: 'pickup' as const, lat: o.pickup_lat, lng: o.pickup_lng, title: o.pickup_address }, { id: o.id + 'b', kind: 'dropoff' as const, lat: o.dropoff_lat, lng: o.dropoff_lng, title: o.dropoff_address }])
  return (
    <MapScreen map={<MapView key={city.id} center={city} markers={markers} fitKey={markers.map((m) => m.id).join()} />}
      top={<><span className="rounded-full bg-white px-4 py-2.5 shadow-md md:p-0 md:shadow-none"><Logo /></span><span className="flex gap-2"><RoundLink to="/client/history" label={t('history')}>{icons.clock}</RoundLink><RoundLink to="/profile" label={t('profile')}>{icons.user}</RoundLink></span></>}>
      {data?.length === 0 && price && <><Ride /><h1 className="title mb-1.5 mt-5">{t('homeT', { n: price.sender_price })}</h1><p className="mb-4 text-[15px] text-soft">{t('homeHint', { total: price.total_price.toLocaleString('ru-RU') })}</p></>}
      <Button className="w-full !min-h-16 !text-lg" onClick={() => nav('/client/new')}>{t('order')}</Button>
      {!!data?.length && <section className="mt-6"><h2 className="title mb-2">{t('active')}</h2>
        <ul className="divide-y divide-line">{data.map((o) => <li key={o.id}><Link to={'/client/orders/' + o.id} className="block py-3.5">
          <div className="mb-1.5 flex items-center justify-between"><StatusTag status={o.status} /><span className="num text-soft">№{o.number}</span></div>
          <div className="truncate font-medium">{o.dropoff_address}</div><div className="truncate text-[15px] text-soft">{o.recipient_name}, {money(o.total_price)}</div></Link></li>)}</ul></section>}
    </MapScreen>
  )
}
