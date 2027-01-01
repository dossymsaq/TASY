import { useState } from 'react'
import { Link } from 'react-router'
import { rpc, supabase } from '../lib/api'
import { useI18n, type Lang } from '../lib/i18n'
import { disablePush, enablePush, needsHomeScreen, pushConfigured } from '../lib/push'
import { useSession } from '../lib/session'
import { Button, Choice, Field, Page, Select, useToast } from '../components/ui'

export default function Profile() {
  const { t, setLang } = useI18n(), { profile: p, cities, reload } = useSession(), toast = useToast()
  const [f, setF] = useState({ name: p!.full_name, phone: p!.phone ?? '', lang: p!.lang as Lang, city: p!.city_id ?? cities[0]?.id })
  const [push, setPush] = useState(pushConfigured && Notification.permission === 'granted')
  const upload = async (file?: File) => {
    if (!file) return
    const path = `${p!.id}/${Date.now()}.${file.type.split('/')[1]}`
    const { error } = await supabase.storage.from('avatars').upload(path, file)
    if (error) throw error
    await rpc('set_photo', { p_url: supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl }); await reload()
  }
  const go = 'flex min-h-14 items-center justify-between rounded-2xl bg-field px-5 font-semibold'
  return (
    <Page title={t('profile')} back={p!.role === 'courier' ? '/courier' : '/client'}><div className="space-y-5">
      <label className="flex cursor-pointer items-center gap-4">{p!.photo_url ? <img src={p!.photo_url} alt="" className="size-20 rounded-3xl object-cover" /> : <span className="grid size-20 place-items-center rounded-3xl bg-tint font-display text-3xl font-bold text-coal">{p!.full_name[0]}</span>}
        <span className="font-semibold text-brand-dark">{t('photo')}</span><input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void upload(e.target.files?.[0]).catch(() => toast(t('e_unknown'), true))} /></label>
      <Field label={t('fullName')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <Field label={t('phone')} type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      <Select label={t('city')} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}>{cities.map((c) => <option key={c.id} value={c.id}>{f.lang === 'kk' ? c.name_kk : c.name_ru}</option>)}</Select>
      <Choice label={t('lang')} value={f.lang} onChange={(lang) => setF({ ...f, lang })} cols="grid-cols-2" options={[{ value: 'ru', label: 'Русский' }, { value: 'kk', label: 'Қазақша' }]} />
      <Button className="w-full" onClick={async () => { await rpc('update_profile', { p_full_name: f.name, p_phone: f.phone, p_lang: f.lang, p_city: f.city }); setLang(f.lang); await reload(); toast(t('saved')) }}>{t('save')}</Button>
      <nav className="space-y-2 border-t border-line pt-5">
        {needsHomeScreen && <p className="rounded-2xl bg-tint p-4 text-[15px]">{t('iosPush')}</p>}
        {pushConfigured && (push ? <p className="px-1 text-soft">{t('pushOn')}</p> : <Button kind="soft" className="w-full" onClick={async () => { if (await enablePush()) setPush(true); else toast(t('pushDenied'), true) }}>{t('enablePush')}</Button>)}
        {p!.role === 'admin' && <Link className={go} to="/admin">{t('toAdmin')}</Link>}
        {p!.role === 'client' && <Link className={go} to="/courier">{t('becomeCourier')}</Link>}
        {p!.role === 'courier' && <><Link className={go} to="/courier">{t('toCourier')}</Link><Link className={go} to="/client">{t('toClient')}</Link></>}
        <Button kind="plain" className="w-full !justify-start !px-5" onClick={async () => { await disablePush(); await supabase.auth.signOut() }}>{t('signOut')}</Button></nav>
    </div></Page>
  )
}
