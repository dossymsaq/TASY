import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { rpc, type LatLng, type ParcelType, type Size } from '../lib/api'
import { reverse, search } from '../lib/geocode'
import { locate } from '../lib/gps'
import { useI18n } from '../lib/i18n'
import { useCity, useSession } from '../lib/session'
import { MapView } from '../components/map'
import { Button, Choice, Field, Loading, MapScreen, Page, Points, SplitReceipt, icons, useToast } from '../components/ui'

type Place = LatLng & { address: string }

function PickPlace({ title, value, center, onDone, onBack }: { title: string; value: Place | null; center: LatLng; onDone: (p: Place) => void; onBack: () => void }) {
  const { t } = useI18n(), toast = useToast(), city = useCity()
  const [pos, setPos] = useState<LatLng>(value ?? center)
  const [address, setAddress] = useState(value?.address ?? '')
  const [target, setTarget] = useState<LatLng & { key: number }>()
  const [touched, setTouched] = useState(!!value)
  const typed = useRef(!!value)          // адрес введён руками — карта его не перезаписывает
  const seq = useRef(0), first = useRef(true)

  const moved = (p: LatLng) => {
    if (first.current) { first.current = false; if (Math.abs(p.lat - pos.lat) + Math.abs(p.lng - pos.lng) < 1e-5) return }
    setPos(p); setTouched(true)
  }
  useEffect(() => {
    if (!touched || typed.current) return
    const n = ++seq.current
    const timer = setTimeout(() => reverse(pos).then((a) => { if (n === seq.current && !typed.current) setAddress(a) }, () => {}), 700)
    return () => clearTimeout(timer)
  }, [pos, touched])

  const find = async () => {
    const p = await search(address, city)
    if (!p) { toast(t('notFound'), true); return }
    typed.current = true; setTouched(true); setPos(p); setTarget({ ...p, key: Date.now() })
  }
  const mine = async () => { const p = await locate(); typed.current = false; setTouched(true); setPos(p); setTarget({ ...p, key: Date.now() }) }
  return (
    <MapScreen map={<MapView center={pos} zoom={15} pinned onMoved={moved} target={target} />}
      top={<><button type="button" onClick={onBack} aria-label={t('back')} className="grid size-12 place-items-center rounded-full bg-white text-coal shadow-md md:bg-field md:shadow-none">{icons.back}</button>
        <button type="button" onClick={() => void mine().catch(() => toast(t('e_geo_denied'), true))} aria-label={t('myPlace')} title={t('myPlace')} className="grid size-12 place-items-center rounded-full bg-white text-coal shadow-md md:bg-field md:shadow-none">{icons.target}</button></>}>
      <h1 className="title">{title}</h1><p className="mb-4 mt-1 text-[15px] text-soft">{t('moveMap')}</p>
      <form onSubmit={(e) => { e.preventDefault(); if (touched && address.trim().length >= 3) onDone({ ...pos, address: address.trim() }) }} className="space-y-3">
        <Field label={t('address')} placeholder={t('addressPh')} value={address} maxLength={300} onChange={(e) => { typed.current = e.target.value !== ''; setAddress(e.target.value) }} />
        <div className="flex gap-2"><Button kind="soft" className="flex-1 !px-3" disabled={address.trim().length < 3} onClick={find}>{t('find')}</Button>
          <Button type="submit" className="flex-1" disabled={!touched || address.trim().length < 3}>{t('next')}</Button></div>
      </form>
    </MapScreen>
  )
}

const WEIGHTS = [1, 3, 5, 10, 20]
export default function NewOrder() {
  const { t } = useI18n(), nav = useNavigate(), city = useCity(), { tariffs, profile } = useSession()
  const [step, setStep] = useState(0)
  const [from, setFrom] = useState<Place | null>(null), [to, setTo] = useState<Place | null>(null)
  const [name, setName] = useState(''), [phone, setPhone] = useState('')
  const [type, setType] = useState<ParcelType | null>(null), [weight, setWeight] = useState<number>(1), [size, setSize] = useState<Size>('s'), [comment, setComment] = useState('')
  const key = useRef(crypto.randomUUID())      // повторная отправка того же заказа не создаёт второй
  const tariff = tariffs.find((x) => x.city_id === city?.id && x.kind === 'standard')
  if (!city || !tariff) return <Loading />

  if (step === 0) return <PickPlace key="from" title={t('whereFrom')} value={from} center={city} onBack={() => nav('/client')} onDone={(p) => { setFrom(p); setStep(1) }} />
  if (step === 1) return <PickPlace key="to" title={t('whereTo')} value={to} center={from!} onBack={() => setStep(0)} onDone={(p) => { setTo(p); setStep(2) }} />

  const sizes = (['s', 'm', 'l'] as Size[]).filter((s) => 'sml'.indexOf(s) <= 'sml'.indexOf(tariff.max_size))
  const head = <button type="button" onClick={() => setStep(step - 1)} aria-label={t('back')} className="grid size-11 shrink-0 place-items-center rounded-full bg-white">{icons.back}</button>
  if (step === 2) return (
    <main className="mx-auto max-w-xl p-5"><header className="mb-6 flex items-center gap-3">{head}<h1 className="title">{t('parcel')}</h1></header>
      <form className="space-y-5 rounded-3xl bg-white p-5 md:p-7" onSubmit={(e) => { e.preventDefault(); if (type) setStep(3) }}>
        <Field label={t('recipientName')} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} />
        <Field label={t('recipientPhone')} value={phone} onChange={(e) => setPhone(e.target.value)} required type="tel" placeholder="+7 701 123 45 67" pattern="[^0-9]*[78]?([^0-9]*[0-9]){10}[^0-9]*" title={t('e_bad_phone')} />
        <Choice label={t('parcel')} value={type} onChange={setType} options={city.parcel_types.map((v) => ({ value: v, label: t(v) }))} />
        <Choice label={t('weight')} value={weight} onChange={setWeight} cols="grid-cols-5 [&>button]:!px-0" options={WEIGHTS.filter((w) => w <= tariff.max_weight_kg).map((w) => ({ value: w, label: `≤\u00a0${w}\u00a0${t('kg')}` }))} />
        <Choice label={t('size')} value={size} onChange={setSize} options={sizes.map((s) => ({ value: s, label: t('size_' + s) }))} />
        <Field label={t('comment')} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('commentPh')} maxLength={500} />
        <Button type="submit" className="w-full" disabled={!type}>{t('next')}</Button>
      </form></main>
  )
  const create = async () => {
    const id = await rpc<string>('create_order', { p_idempotency_key: key.current, p_city: city.id, p_pickup_address: from!.address, p_pickup_lat: from!.lat, p_pickup_lng: from!.lng,
      p_dropoff_address: to!.address, p_dropoff_lat: to!.lat, p_dropoff_lng: to!.lng, p_recipient_name: name, p_recipient_phone: phone, p_parcel_type: type, p_weight_kg: weight, p_size: size, p_comment: comment })
    nav('/client/orders/' + id, { replace: true })
  }
  return (
    <Page title={t('confirm')} back="/client"><div className="space-y-6">
      <Points from={from!.address} to={to!.address} />
      <div className="flex items-start justify-between gap-4 rounded-2xl bg-field p-4 text-[15px]"><div><b>{name}</b>, {phone}<br />{t(type!)}, {t('upTo')} {weight} {t('kg')}, {t('size_' + size).toLowerCase()}{comment && <><br /><span className="text-soft">{comment}</span></>}</div>
        <button type="button" className="min-h-11 shrink-0 font-semibold text-brand-dark" onClick={() => setStep(2)}>{t('edit')}</button></div>
      <SplitReceipt sender={tariff.sender_price} recipient={tariff.recipient_price} />
      {!profile?.phone && <p className="text-bad">{t('e_profile_incomplete')}</p>}
      <Button className="w-full !min-h-16 !text-lg" onClick={create}>{t('findCourier')}</Button>
    </div></Page>
  )
}
