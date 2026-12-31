import { useMemo, useState, type ReactNode } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router'
import { act, isDone, rpc, supabase, type City, type Courier, type OrderRow, type ParcelType, type Profile, type Status, type Tariff } from '../../lib/api'
import { dateTime, money, useI18n } from '../../lib/i18n'
import { useLive } from '../../lib/live'
import { useSession } from '../../lib/session'
import { MapView } from '../../components/map'
import type { Marker } from '../../components/map/types'
import { Button, Field, Loading, StatusTag, useToast } from '../../components/ui'

// Панель администратора — только на русском: это внутренний инструмент.
const all = async <T,>(q: PromiseLike<{ data: unknown; error: unknown }>) => { const { data, error } = await q; if (error) throw error; return data as T }
const Title = ({ children, side }: { children: ReactNode; side?: ReactNode }) => <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h1 className="title">{children}</h1>{side}</div>
function Table<R>({ rows, cols, empty, id }: { rows?: R[]; empty: string; id: (r: R) => string | number; cols: [string, (r: R) => ReactNode][] }) {
  if (!rows) return <Loading />
  if (!rows.length) return <p className="text-soft">{empty}</p>
  return <div className="overflow-x-auto rounded-2xl border border-line bg-white"><table className="w-full text-left text-[15px]"><thead className="bg-field text-sm text-soft"><tr>{cols.map(([h]) => <th key={h} className="whitespace-nowrap px-4 py-3 font-medium">{h}</th>)}</tr></thead>
    <tbody className="divide-y divide-line">{rows.map((r) => <tr key={id(r)}>{cols.map(([h, f]) => <td key={h} className="num px-4 py-3 align-top">{f(r)}</td>)}</tr>)}</tbody></table></div>
}
const Filter = <V extends string>({ value, options, onChange }: { value: V; options: [V, string][]; onChange: (v: V) => void }) => <div className="flex flex-wrap gap-1 rounded-3xl bg-white p-1">{options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={`min-h-10 rounded-full px-4 text-[15px] font-medium ${v === value ? 'bg-brand text-white' : 'hover:bg-field'}`}>{l}</button>)}</div>

type Stats = Record<'orders_total' | 'orders_today' | 'orders_active' | 'orders_searching' | 'orders_completed' | 'orders_cancelled' | 'orders_no_courier' | 'turnover' | 'platform_income' | 'couriers_online' | 'couriers_approved' | 'couriers_pending' | 'complaints_open', number> & { avg_assign_s: number | null; days: { day: string; orders: number; completed: number }[] }
function Overview() {
  const { data: s } = useLive(() => rpc<Stats>('admin_stats'), [], 10000)
  if (!s) return <Loading />
  const top = Math.max(1, ...s.days.map((d) => d.orders))
  const kpi = (v: ReactNode, l: string, to?: string) => { const c = 'block rounded-2xl border border-line bg-white p-4', body = <><div className="num text-[26px] font-bold leading-tight">{v}</div><div className="mt-1 text-[15px] text-soft">{l}</div></>
    return to ? <Link to={to} className={c + ' hover:border-brand'}>{body}</Link> : <div className={c}>{body}</div> }
  return <><Title>Обзор</Title>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{kpi(s.orders_active + s.orders_searching, 'заказов сейчас в работе', '/admin/live')}{kpi(s.couriers_online, 'курьеров на линии', '/admin/live')}{kpi(s.couriers_pending, 'курьеров ждут проверки', '/admin/couriers')}{kpi(s.complaints_open, 'открытых жалоб', '/admin/complaints')}
      {kpi(money(s.turnover), 'оборот')}{kpi(money(s.platform_income), 'доход платформы')}{kpi(s.orders_today, 'заказов сегодня', '/admin/orders')}{kpi(s.avg_assign_s === null ? 'нет данных' : `${s.avg_assign_s} с`, 'в среднем до назначения курьера')}</div>
    <section className="mt-3 rounded-2xl border border-line bg-white p-5"><h2 className="mb-4 text-lg font-semibold">Заказы за 14 дней</h2>
      <ol className="flex h-44 max-w-3xl items-stretch gap-1.5">{s.days.map((d) => <li key={d.day} title={`${new Date(d.day).toLocaleDateString('ru-RU')}: создано ${d.orders}, доставлено ${d.completed}`} className="num flex min-w-0 flex-1 flex-col items-center justify-end text-[13px]"><span className="font-medium">{d.orders || ''}</span><i className={`block w-full max-w-11 shrink-0 rounded-t ${d.orders ? 'bg-brand' : 'bg-line'}`} style={{ height: d.orders ? Math.max(3, (d.orders / top) * 124) : 1 }} /><span className="mt-1 text-soft">{new Date(d.day).getDate()}</span></li>)}</ol></section>
    <section className="mt-3 rounded-2xl border border-line bg-white p-5"><h2 className="mb-3 text-lg font-semibold">За всё время</h2><ul className="flex flex-wrap gap-2 text-[15px]">{([['Заказов', s.orders_total], ['Доставлено', s.orders_completed], ['Отменено', s.orders_cancelled], ['Курьер не найден', s.orders_no_courier], ['Проверенных курьеров', s.couriers_approved]] as const).map(([l, v]) => <li key={l} className="num rounded-full bg-field px-3.5 py-1.5">{l}: <b>{v}</b></li>)}</ul></section></>
}

type Loc = { courier_id: string; lat: number; lng: number; updated_at: string; couriers: Courier & { users: Profile } }
function Live() {
  const { cities } = useSession(), [sel, setSel] = useState<string>()
  const { data } = useLive(async () => { const [locs, orders] = await Promise.all([all<Loc[]>(supabase.from('courier_locations').select('*, couriers!inner(*, users(*))').eq('couriers.is_online', true)), all<OrderRow[]>(supabase.from('orders').select('*').not('status', 'in', '(completed,cancelled,no_courier)').order('created_at'))]); return { locs, orders } },
    [{ table: 'courier_locations' }, { table: 'orders' }], 10000)
  const markers: Marker[] = [...(data?.locs ?? []).map((l) => ({ id: l.courier_id, kind: (data!.orders.some((o) => o.courier_id === l.courier_id) ? 'courier' : 'idle') as Marker['kind'], lat: l.lat, lng: l.lng, title: l.couriers.users.full_name })), ...(data?.orders ?? []).map((o) => ({ id: o.id, kind: 'pickup' as const, lat: o.pickup_lat, lng: o.pickup_lng, title: '№' + o.number }))]
  const l = data?.locs.find((x) => x.courier_id === sel), ord = data?.orders.find((x) => x.id === sel)
  const search = ord?.status === 'searching' && ord.search_radius_m ? { lat: ord.pickup_lat, lng: ord.pickup_lng, radius: ord.search_radius_m } : null
  return <><Title>Карта и текущие доставки</Title><div className="h-[52dvh] overflow-hidden rounded-2xl">{cities[0] && <MapView center={cities[0]} zoom={12} markers={markers} ring={search} onMarker={setSel} fitKey={data && markers.length ? 'x' : ''} />}</div>
    <p className="my-3 min-h-6 text-[15px]">{l ? <><b>{l.couriers.users.full_name}</b>, {l.couriers.users.phone}. Точка обновлена {dateTime(l.updated_at)}</> : ord ? <><b>№{ord.number}</b>, {ord.pickup_address} — {ord.dropoff_address}</> : <span className="text-soft">Оранжевые точки: свободные курьеры, значок мопеда: курьеры с заказом. Нажмите на метку, чтобы узнать больше.</span>}</p>
    <OrdersTable rows={data?.orders} empty="Сейчас нет активных доставок." /></>
}
const useNames = (ids: (string | null)[]) => { const key = [...new Set(ids.filter(Boolean))].sort().join(); const { data } = useLive(async () => key ? Object.fromEntries((await all<Profile[]>(supabase.from('users').select('*').in('id', key.split(',')))).map((u) => [u.id, u])) : {}, [], 600000); return data ?? {} }
function OrdersTable({ rows, empty, onChange }: { rows?: OrderRow[]; empty: string; onChange?: () => void }) {
  return rows ? <OrdersInner key={rows.map((r) => r.courier_id).join()} rows={rows} empty={empty} onChange={onChange} /> : <Loading />
}
function OrdersInner({ rows, empty, onChange }: { rows: OrderRow[]; empty: string; onChange?: () => void }) {
  const names = useNames(rows.flatMap((r) => [r.client_id, r.courier_id]))
  const who = (id: string | null) => id ? <>{names[id]?.full_name ?? '…'}<div className="text-sm text-soft">{names[id]?.phone}</div></> : <span className="text-soft">нет</span>
  return <Table rows={rows} empty={empty} id={(o) => o.id} cols={[['№', (o) => o.number], ['Создан', (o) => <span className="whitespace-nowrap">{dateTime(o.created_at)}</span>], ['Статус', (o) => <><StatusTag status={o.status} />{o.cancel_reason && <div className="mt-1 text-sm text-soft">{o.cancel_reason}</div>}</>], ['Откуда и куда', (o) => <>{o.pickup_address}<div className="text-soft">{o.dropoff_address}</div></>],
    ['Отправитель', (o) => who(o.client_id)], ['Курьер', (o) => who(o.courier_id)], ['Сумма', (o) => <span className="whitespace-nowrap">{money(o.total_price)}</span>],
    ['', (o) => !isDone(o.status) && <Button small kind="bad" onClick={async () => { const r = prompt(`Причина отмены заказа №${o.number}:`); if (r) { await act('admin_cancel_order', { p_order: o.id, p_reason: r }); onChange?.() } }}>Отменить</Button>]]} />
}
function Orders() {
  const { t } = useI18n(), [st, setSt] = useState<'all' | Status>('all'), [q, setQ] = useState('')
  const { data, refresh } = useLive(() => { let x = supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(200); if (st !== 'all') x = x.eq('status', st); if (/^\d+$/.test(q)) x = x.eq('number', q); return all<OrderRow[]>(x) }, [{ table: 'orders' }], 20000)
  return <><Title side={<input value={q} onChange={(e) => { setQ(e.target.value.replace(/\D/g, '')); setTimeout(refresh) }} placeholder="Номер заказа" aria-label="Номер заказа" className="h-11 rounded-full bg-white px-5" />}>Заказы</Title>
    <div className="mb-4"><Filter value={st} onChange={(v) => { setSt(v); setTimeout(refresh) }} options={[['all', 'Все'], ...(['searching', 'completed', 'cancelled', 'no_courier'] as Status[]).map((s) => [s, t('s_' + s)] as [Status, string])]} /></div><OrdersTable rows={data} empty="Заказов с такими условиями нет." onChange={refresh} /></>
}

type CourierFull = Courier & { users: Profile; courier_documents: { id: string; kind: string; path: string; status: string }[] }
const DOC: Record<string, string> = { id_card: 'Удостоверение', selfie: 'Фото', driver_license: 'Права' }, CST = { pending: 'На проверке', approved: 'Проверен', rejected: 'Отклонён', suspended: 'Приостановлен' }, DST: Record<string, string> = { pending: 'не проверен', approved: 'одобрен', rejected: 'отклонён' }
function Couriers() {
  const { t } = useI18n(), toast = useToast(), [st, setSt] = useState<'all' | Courier['status']>('all')
  const { data, refresh } = useLive(() => { let x = supabase.from('couriers').select('*, users(*), courier_documents(*)').order('created_at', { ascending: false }).limit(500); if (st !== 'all') x = x.eq('status', st); return all<CourierFull[]>(x) }, [], 20000)
  const open = async (path: string) => { const w = window.open('', '_blank'); const { data, error } = await supabase.storage.from('courier-documents').createSignedUrl(path, 120); if (error || !data) { w?.close(); toast('Файл не открылся', true) } else if (w) w.location.href = data.signedUrl }
  const doc = async (id: string, status: string) => { await all(supabase.from('courier_documents').update({ status }).eq('id', id)); await refresh() }
  const set = (c: CourierFull, status: Courier['status'], ask?: string) => async () => { const r = ask ? prompt(ask) : null; if (ask && !r) return; await act('admin_set_courier_status', { p_courier: c.user_id, p_status: status, p_reason: r }); await refresh() }
  return <><Title side={<Filter value={st} onChange={(v) => { setSt(v); setTimeout(refresh) }} options={[['all', 'Все'], ['pending', 'На проверке'], ['approved', 'Проверены'], ['suspended', 'Приостановлены']]} />}>Курьеры</Title>
    <Table rows={data} empty="Курьеров пока нет. Они подают заявку в приложении: Профиль, «Стать курьером»." id={(c) => c.user_id} cols={[['Курьер', (c) => <><b>{c.users.full_name}</b><div className="text-soft">{c.users.phone}</div></>], ['Транспорт', (c) => <>{t(c.transport)}<div className="text-sm text-soft">до {Number(c.max_weight_kg)} кг</div></>], ['Рейтинг', (c) => c.rating ? `★ ${Number(c.rating).toFixed(1)} (${c.reviews_count})` : 'нет отзывов'],
      ['Статус', (c) => <>{CST[c.status]}<div className="text-sm text-soft">{c.is_online ? 'на линии' : 'не на линии'}{c.users.is_blocked && ', заблокирован'}</div></>],
      ['Документы', (c) => <ul className="space-y-2">{c.courier_documents.map((d) => <li key={d.id} className="flex items-center gap-x-3 whitespace-nowrap"><button type="button" className="font-semibold text-brand-dark underline" onClick={() => void open(d.path)}>{DOC[d.kind]}</button><span className="text-sm text-soft">{DST[d.status]}</span>{d.status === 'pending' && <><button type="button" aria-label={`Одобрить: ${DOC[d.kind]}`} className="min-h-9 text-sm font-semibold text-brand-dark" onClick={() => void doc(d.id, 'approved')}>Одобрить</button><button type="button" aria-label={`Отклонить: ${DOC[d.kind]}`} className="min-h-9 text-sm font-semibold text-bad" onClick={() => void doc(d.id, 'rejected')}>Отклонить</button></>}</li>)}</ul>],
      ['', (c) => <div className="flex flex-wrap gap-2">{c.status !== 'approved' && <Button small onClick={set(c, 'approved')}>Допустить к заказам</Button>}{c.status === 'pending' && <Button small kind="bad" onClick={set(c, 'rejected', 'Почему отклоняем? Курьер увидит этот текст:')}>Отклонить заявку</Button>}{c.status === 'approved' && <Button small kind="bad" onClick={set(c, 'suspended', 'Почему приостанавливаем? Курьер увидит этот текст:')}>Приостановить</Button>}</div>]]} /></>
}
function Users() {
  const { userId } = useSession(), [q, setQ] = useState('')
  const { data, refresh } = useLive(() => { let x = supabase.from('users').select('*').order('created_at', { ascending: false }).limit(100); const s = q.replace(/[^\p{L}\d +]/gu, '').trim(); if (s) x = /^[+\d ]+$/.test(s) ? x.ilike('phone', `%${s.replace(/\D/g, '')}%`) : x.ilike('full_name', `%${s}%`); return all<Profile[]>(x) }, [], 60000)
  return <><Title side={<input value={q} onChange={(e) => { setQ(e.target.value); setTimeout(refresh) }} placeholder="Имя или телефон" aria-label="Имя или телефон" className="h-11 rounded-full bg-white px-5" />}>Пользователи</Title>
    <Table rows={data} empty="Никого не нашли." id={(u) => u.id} cols={[['Имя', (u) => u.full_name], ['Телефон', (u) => u.phone], ['Роль', (u) => ({ client: 'Заказчик', courier: 'Курьер', admin: 'Администратор' })[u.role]], ['Доступ', (u) => u.is_blocked ? <span className="text-bad">Заблокирован</span> : 'Активен'],
      ['', (u) => u.id !== userId && <Button small kind={u.is_blocked ? 'soft' : 'bad'} onClick={async () => { if (u.is_blocked || confirm(`Заблокировать: ${u.full_name}?`)) { await rpc('admin_set_blocked', { p_user: u.id, p_blocked: !u.is_blocked }); await refresh() } }}>{u.is_blocked ? 'Разблокировать' : 'Заблокировать'}</Button>]]} /></>
}
type Complaint = { id: string; text: string; status: 'open' | 'in_progress' | 'resolved'; resolution: string | null; created_at: string; users: Profile; orders: OrderRow }
function Complaints() {
  const { data, refresh } = useLive(() => all<Complaint[]>(supabase.from('complaints').select('*, users(*), orders(*)').order('created_at', { ascending: false }).limit(200)), [], 30000)
  const upd = async (id: string, v: object) => { await all(supabase.from('complaints').update(v).eq('id', id)); await refresh() }
  return <><Title>Жалобы</Title><Table rows={data} empty="Жалоб нет." id={(c) => c.id} cols={[['Когда', (c) => dateTime(c.created_at)], ['Заказ', (c) => '№' + c.orders.number], ['Кто', (c) => <>{c.users.full_name}<div className="text-sm text-soft">{c.users.phone}</div></>], ['Жалоба', (c) => <div className="max-w-md">{c.text}{c.resolution && <div className="mt-1 text-soft">Решение: {c.resolution}</div>}</div>], ['Статус', (c) => ({ open: 'Новая', in_progress: 'В работе', resolved: 'Решена' })[c.status]],
    ['', (c) => <div className="flex gap-2">{c.status === 'open' && <Button small kind="soft" onClick={() => upd(c.id, { status: 'in_progress' })}>Взять в работу</Button>}{c.status !== 'resolved' && <Button small onClick={async () => { const r = prompt('Как решили?'); if (r) await upd(c.id, { status: 'resolved', resolution: r }) }}>Закрыть</Button>}</div>]]} /></>
}
type Payment = { id: string; party: 'sender' | 'recipient'; amount: number; status: string; provider: string | null; paid_at: string | null; created_at: string; orders: OrderRow }
function Payments() {
  const { t } = useI18n(), [st, setSt] = useState<'all' | 'paid' | 'pending' | 'refunded'>('all')
  const { data, refresh } = useLive(() => { let x = supabase.from('payments').select('*, orders(*)').order('created_at', { ascending: false }).limit(200); if (st !== 'all') x = x.eq('status', st); return all<Payment[]>(x) }, [], 20000)
  return <><Title side={<Filter value={st} onChange={(v) => { setSt(v); setTimeout(refresh) }} options={[['all', 'Все'], ['paid', 'Оплачены'], ['pending', 'Ждут оплаты'], ['refunded', 'Возвраты']]} />}>Платежи</Title><Table rows={data} empty="Платежей нет." id={(p) => p.id} cols={[['Заказ', (p) => '№' + p.orders.number], ['Кто платит', (p) => p.party === 'sender' ? 'Отправитель' : 'Получатель'], ['Сумма', (p) => money(p.amount)], ['Статус', (p) => t('pay_' + p.status)], ['Способ', (p) => p.provider ? ({ test: 'Тест (деньги не списаны)', cash: 'Наличные курьеру' } as Record<string, string>)[p.provider] ?? p.provider : ''], ['Когда', (p) => p.paid_at ? dateTime(p.paid_at) : '']]} /></>
}

function EditTariff({ v, city, onSave }: { v: Tariff; city: string; onSave: () => void }) {
  const [f, setF] = useState(v), toast = useToast(), n = (k: 'sender_price' | 'recipient_price' | 'platform_fee' | 'max_weight_kg') => ({ type: 'number', min: 0, value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: Number(e.target.value) }) })
  return <section className="rounded-2xl border border-line bg-white p-5"><h2 className="mb-4 text-lg font-bold">{city}. {v.name}</h2><div className="grid gap-4 sm:grid-cols-4"><Field label="Отправитель, ₸" {...n('sender_price')} /><Field label="Получатель, ₸" {...n('recipient_price')} /><Field label="Комиссия TASY, ₸" {...n('platform_fee')} /><Field label="Вес до, кг" {...n('max_weight_kg')} /></div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="num text-soft">Итого {money(f.sender_price + f.recipient_price)}, курьер получает {money(f.sender_price + f.recipient_price - f.platform_fee)}. Уже созданные заказы не изменятся.</p><Button small onClick={async () => { await all(supabase.from('tariffs').update({ sender_price: f.sender_price, recipient_price: f.recipient_price, platform_fee: f.platform_fee, max_weight_kg: f.max_weight_kg }).eq('id', v.id)); onSave(); toast('Тариф сохранён') }}>Сохранить тариф</Button></div></section>
}
function Tariffs() {
  const { reload } = useSession(), { data } = useLive(async () => { const [t, c] = await Promise.all([all<Tariff[]>(supabase.from('tariffs').select('*').order('created_at')), all<City[]>(supabase.from('cities').select('*'))]); return t.map((x) => ({ t: x, city: c.find((y) => y.id === x.city_id)!.name_ru })) }, [], 600000)
  return <><Title>Тарифы</Title>{!data ? <Loading /> : <div className="space-y-4">{data.map(({ t, city }) => <EditTariff key={t.id} v={t} city={city} onSave={reload} />)}<p className="text-soft">Крупногабаритный и междугородний тарифы предусмотрены в базе (`kind`: oversized, intercity), но заказы по ним пока не принимаются.</p></div>}</>
}
const TYPES: ParcelType[] = ['documents', 'package', 'box', 'clothes', 'food', 'other']
function EditCity({ v, onSave }: { v: City; onSave: () => Promise<void> }) {
  const { t } = useI18n(), toast = useToast(), [f, setF] = useState(v), [steps, setSteps] = useState(v.radius_steps_m.map((x) => x / 1000).join(', '))
  const n = (k: 'step_seconds' | 'search_timeout_s' | 'location_ttl_s' | 'service_radius_m') => ({ type: 'number', min: 1, value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: Number(e.target.value) }) })
  const radii = steps.split(/[,;\s]+/).filter(Boolean).map((x) => Math.round(Number(x) * 1000)), ok = radii.length > 0 && radii.every((x, i) => x >= 100 && x <= 100000 && (!i || x > radii[i - 1])) && f.search_timeout_s >= f.step_seconds * (radii.length - 1) && f.step_seconds >= 5 && f.parcel_types.length > 0
  const save = async () => { await all(supabase.from('cities').update({ is_active: f.is_active, radius_steps_m: radii, step_seconds: f.step_seconds, search_timeout_s: f.search_timeout_s, location_ttl_s: f.location_ttl_s, service_radius_m: f.service_radius_m, max_online_couriers: f.max_online_couriers || null, parcel_types: f.parcel_types }).eq('id', v.id)); await onSave(); toast('Настройки города сохранены') }
  return <section className="rounded-2xl border border-line bg-white p-5"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">{v.name_ru}</h2><label className="flex min-h-11 items-center gap-2 font-medium"><input type="checkbox" className="size-5 accent-brand" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} />Принимаем заказы</label></div>
    <div className="grid gap-4 sm:grid-cols-3"><Field label="Радиусы поиска, км" value={steps} onChange={(e) => setSteps(e.target.value)} hint="По возрастанию, через запятую: 2, 3, 5" /><Field label="Расширять каждые, с" {...n('step_seconds')} /><Field label="Прекратить поиск через, с" {...n('search_timeout_s')} />
      <Field label="GPS курьера годен, с" hint="Старше — заказ не предлагаем" {...n('location_ttl_s')} /><Field label="Зона города, м от центра" {...n('service_radius_m')} /><Field label="Курьеров на линии, не больше" hint="Пусто — без ограничения" type="number" min={1} value={f.max_online_couriers ?? ''} onChange={(e) => setF({ ...f, max_online_couriers: e.target.value ? Number(e.target.value) : null })} /></div>
    <fieldset className="mt-4"><legend className="mb-1.5 text-[15px] font-medium">Что возим</legend><div className="flex flex-wrap gap-x-5">{TYPES.map((x) => <label key={x} className="flex min-h-10 items-center gap-2"><input type="checkbox" className="size-5 accent-brand" checked={f.parcel_types.includes(x)} onChange={(e) => setF({ ...f, parcel_types: TYPES.filter((y) => y === x ? e.target.checked : f.parcel_types.includes(y)) })} />{t(x)}</label>)}</div></fieldset>
    <div className="mt-4 flex items-center justify-end gap-4">{!ok && <p className="text-bad">Проверьте радиусы и время: поиск должен длиться дольше всех расширений.</p>}<Button small disabled={!ok} onClick={save}>Сохранить город</Button></div></section>
}
function AddCity({ onSave }: { onSave: () => Promise<void> }) {
  const empty = { slug: '', name_ru: '', name_kk: '', lat: '', lng: '' }, [f, setF] = useState(empty), toast = useToast(), s = (k: keyof typeof empty) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) })
  const ok = /^[a-z-]{2,}$/.test(f.slug) && f.name_ru && f.name_kk && Number(f.lat) && Number(f.lng)
  return <section className="rounded-2xl border border-line bg-white p-5"><h2 className="mb-4 text-lg font-bold">Новый город</h2><div className="grid gap-4 sm:grid-cols-5"><Field label="Название (рус.)" {...s('name_ru')} /><Field label="Название (каз.)" {...s('name_kk')} /><Field label="Код латиницей" {...s('slug')} /><Field label="Широта центра" {...s('lat')} /><Field label="Долгота центра" {...s('lng')} /></div>
    <Button small className="mt-4" disabled={!ok} onClick={async () => { const c = await all<City>(supabase.from('cities').insert({ ...f, lat: Number(f.lat), lng: Number(f.lng) }).select().single()); await all(supabase.from('tariffs').insert({ city_id: c.id, name: 'Стандартная доставка', sender_price: 750, recipient_price: 750, is_active: true })); setF(empty); await onSave(); toast('Город добавлен. Включите его, когда будут курьеры') }}>Добавить город</Button></section>
}
function Cities() {
  const { reload } = useSession(), { data, refresh } = useLive(() => all<City[]>(supabase.from('cities').select('*').order('is_active', { ascending: false }).order('created_at')), [], 600000)
  const save = async () => { await Promise.all([reload(), refresh()]) }
  return <><Title>Города и поиск курьеров</Title>{!data ? <Loading /> : <div className="space-y-4">{data.map((c) => <EditCity key={c.id} v={c} onSave={save} />)}<AddCity onSave={save} /></div>}</>
}
type Settings = { payments_test_mode: boolean; public_url: string }
type Log = { id: number; actor_id: string | null; action: string; entity: string; old_data: object | null; new_data: object | null; created_at: string }
function System() {
  const toast = useToast(), { data: s, refresh } = useLive(() => all<Settings>(supabase.from('app_settings').select('*').single()), [], 600000), [url, setUrl] = useState<string>()
  const { data: log } = useLive(() => all<Log[]>(supabase.from('audit_log').select('*').order('id', { ascending: false }).limit(100)), [], 30000)
  const { data: queue } = useLive(() => all<{ channel: string; status: string }[]>(supabase.from('outbox').select('channel,status').in('status', ['pending', 'failed']).limit(1000)), [], 30000)
  const count = useMemo(() => (ch: string, st: string) => queue?.filter((q) => q.channel === ch && q.status === st).length ?? 0, [queue])
  const save = async (v: Partial<Settings>) => { await all(supabase.from('app_settings').update(v).eq('id', true)); await refresh(); toast('Сохранено') }
  if (!s) return <Loading />
  return <><Title>Система</Title><div className="mb-8 space-y-6 rounded-2xl border border-line bg-white p-5"><label className="flex items-center gap-3"><input type="checkbox" className="size-5 accent-brand" checked={s.payments_test_mode} onChange={(e) => void save({ payments_test_mode: e.target.checked })} /><span><b>Тестовая оплата.</b> Выключите перед пилотом с реальными деньгами: останутся наличные и подключённые провайдеры.</span></label>
    <div className="flex max-w-xl items-end gap-2"><Field className="flex-1" label="Адрес приложения для ссылок в SMS" value={url ?? s.public_url} onChange={(e) => setUrl(e.target.value)} /><Button small className="mb-0.5 !min-h-12" onClick={() => save({ public_url: (url ?? s.public_url).replace(/\/+$/, '') })}>Сохранить</Button></div>
    <p>Очередь уведомлений: push ждут {count('push', 'pending')}, не доставлены {count('push', 'failed')}; SMS ждут {count('sms', 'pending')}, не доставлены {count('sms', 'failed')}.</p></div>
    <h2 className="mb-3 text-lg font-bold">Журнал операций</h2><Table rows={log} empty="Записей нет." id={(l) => l.id} cols={[['Когда', (l) => <span className="whitespace-nowrap">{dateTime(l.created_at)}</span>], ['Что', (l) => `${l.entity}, ${l.action}`], ['Кто', (l) => l.actor_id?.slice(0, 8) ?? 'система'], ['Было', (l) => <code className="break-all text-sm">{JSON.stringify(l.old_data)}</code>], ['Стало', (l) => <code className="break-all text-sm">{JSON.stringify(l.new_data)}</code>]]} /></>
}

const NAV: [path: string, name: string, page: () => ReactNode, icon: string][] = [
  ['', 'Обзор', Overview, 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'], ['live', 'Карта', Live, 'M12 21c4.500-4.500 7-8 7-11a7 7 0 0 0-14 0c0 3 2.500 6.500 7 11zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z'],
  ['orders', 'Заказы', Orders, 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9'], ['couriers', 'Курьеры', Couriers, 'M6 20a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM18 20a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8.500 17.500h7l-2-9H10M15 5h2.500l1.500 9.500M3 11h5.500'],
  ['users', 'Люди', Users, 'M9 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2.200.8 3.500 2.900 3.500 5.500'], ['complaints', 'Жалобы', Complaints, 'M4 5h16v11.500H11L6.500 20v-3.500H4zM8.500 11h.01M12 11h.01M15.500 11h.01'],
  ['payments', 'Платежи', Payments, 'M3 6h18v12H3zM3 10h18M7 15h3'], ['tariffs', 'Тарифы', Tariffs, 'M12 3h8v8l-9 9-8-8zM16 8h.01'], ['cities', 'Города', Cities, 'M4 21V9l6-3v15M10 21V4l10 4v13M3 21h18M14 11h2M14 15h2'], ['system', 'Система', System, 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M5.600 18.400l2.200-2.200M16.200 7.800l2.200-2.200']]
export default function Admin() {
  const { profile: p } = useSession()
  return <div className="min-h-dvh bg-white md:flex">
    <aside className="flex items-center gap-3 overflow-x-auto px-3 pt-3 md:sticky md:top-0 md:h-dvh md:w-[92px] md:shrink-0 md:flex-col md:overflow-y-auto md:px-0 md:pb-3"><Link to="/admin" aria-label="TASY, обзор" className="shrink-0 rounded-xl bg-brand px-2.5 py-2 font-display text-[22px] leading-none text-white">TASY</Link>
      <nav className="flex gap-0.5 rounded-3xl bg-field p-1 md:flex-col">{NAV.map(([to, l, , d]) => <NavLink key={to} to={'/admin/' + to} end={!to} className={({ isActive }) => `flex h-[54px] w-[70px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[11.5px] font-medium ${isActive ? 'bg-brand text-white' : 'hover:bg-tint'}`}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>{l}</NavLink>)}</nav></aside>
    <div className="min-w-0 flex-1"><header className="flex h-16 items-center justify-end px-4 md:px-6"><Link to="/profile" className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-full bg-tint text-sm font-semibold text-brand-dark" aria-hidden>{p!.full_name[0]}</span><span className="leading-tight"><b className="block text-[15px] font-medium">{p!.full_name}</b><span className="text-sm text-soft">Администратор</span></span></Link></header>
      <main className="min-h-[calc(100dvh-4rem)] rounded-t-[20px] bg-field p-4 md:rounded-tr-none md:p-6"><Routes>{NAV.map(([to, , C]) => <Route key={to} path={to} element={<C />} />)}</Routes></main></div></div>
}
