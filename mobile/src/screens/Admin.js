import React from 'react';
import { Pressable, View } from 'react-native';
import { api, date, money, phone } from '../api';
import { Empty, OrderCard, Scroll, alertError, confirm, useLoad } from '../common';
import { Icon } from '../icons';
import { useNav } from '../nav';
import { Button, Card, Chips, Err, H, Input, Stat, T, s, useTheme } from '../ui';

const ROLES = { seller: 'Сатушы', client: 'Сатып алушы', courier: 'Курьер', admin: 'Әкімші', support: 'Қолдау' };

export function Dashboard() {
  const th = useTheme();
  const { data: d, error, refreshing, load } = useLoad(() => api('GET', '/admin/stats'));
  const max = d ? Math.max(1, ...d.daily.map((x) => x.revenue)) : 1;
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      {d ? <>
        <View style={[s.row, { alignItems: 'stretch' }]}>
          <Stat v={money(d.revenue)} l="жалпы түсім" />
          <Stat v={money(d.revenueToday)} l="бүгінгі түсім" />
          <Stat v={d.ordersToday} l="бүгінгі тапсырыс" />
          <Stat v={d.deliveredToday} l="бүгін жеткізілді" />
          <Stat v={(d.byStatus.ready || 0) + (d.byStatus.assigned || 0) + (d.byStatus.picked_up || 0)} l="орындалуда" />
          <Stat v={d.byStatus.new || 0} l="сатушы төлемін күтуде" />
          <Stat v={d.openTickets} l="ашық сұрақ" />
          <Stat v={money(d.cash)} l="курьерлердегі қолма-қол ақша" />
        </View>
        <Card>
          <H>14 күндегі түсім</H>
          {d.daily.length ? <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 120 }}>
            {d.daily.map((x) => (
              <View key={x.day} style={{ flex: 1, maxWidth: 40, alignItems: 'center' }}>
                <View style={{ width: '100%', height: Math.max(2, (x.revenue / max) * 100), backgroundColor: th.brand, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                <T muted size={11}>{x.day.slice(8)}</T>
              </View>
            ))}
          </View> : <T muted>Әзірге төлем жоқ</T>}
        </Card>
        <Card><H>Пайдаланушылар</H>{Object.entries(ROLES).map(([k, v]) => <T key={k}>{v}: {d.users[k] || 0}</T>)}</Card>
      </> : null}
    </Scroll>
  );
}

export function Orders() {
  const th = useTheme();
  const { user, cfg, push } = useNav();
  const [q, setQ] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [query, setQuery] = React.useState({ q: '', status: '' });
  const { data, error, refreshing, load } = useLoad(() => {
    const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();
    return api('GET', '/admin/orders?' + qs);
  }, [query.q, query.status]);
  const isAdmin = user.role === 'admin';
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      <Input placeholder="Код, телефон, аты немесе мекенжай" value={q} onChangeText={setQ} onSubmitEditing={() => setQuery({ q, status })} returnKeyType="search" style={{ backgroundColor: th.card }} />
      <Chips value={status} onChange={(v) => { setStatus(v); setQuery({ q, status: v }); }} options={[['', 'Барлығы'], ...Object.entries(cfg.statuses)]} />
      {data && !data.orders.length ? <Empty>Ештеңе табылмады</Empty> : null}
      {data?.orders.map((o) => (
        <OrderCard key={o.id} o={o}>
          {isAdmin && ['ready', 'assigned'].includes(o.status) ? <Button small title={o.courier ? 'Курьерді ауыстыру' : 'Курьер тағайындау'} onPress={() => push('assign', { order: o, title: o.code + ' курьері', onDone: load })} /> : null}
          {isAdmin && !['delivered', 'cancelled'].includes(o.status) ? <Button small kind="ghost" title="Бас тарту" onPress={async () => {
            if (!(await confirm('Тапсырыстан бас тартасыз ба?', 'Төлемдер қайтарылады'))) return;
            try { await api('POST', `/admin/orders/${o.id}/cancel`, {}); load(); } catch (e) { alertError(e); }
          }} /> : null}
        </OrderCard>
      ))}
    </Scroll>
  );
}

// Редкие разделы, чтобы нижняя панель не была тесной
export function More() {
  const th = useTheme();
  const { push } = useNav();
  return (
    <Scroll>
      {[['couriers', 'couriers', 'Курьерлер', 'Кім жұмыста, қанша жеткізді'], ['users', 'users', 'Пайдаланушылар', 'Қызметкер қосу, бұғаттау'], ['profile', 'user', 'Профиль', 'Атыңыз, шығу']].map(([name, icon, title, text]) => (
        <Pressable key={name} accessibilityRole="button" onPress={() => push(name, { title })}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: th.tint, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={24} color={th.link} /></View>
            <View style={{ flex: 1 }}><T bold size={17}>{title}</T><T muted size={14}>{text}</T></View>
          </Card>
        </Pressable>
      ))}
    </Scroll>
  );
}

export function Assign({ order, onDone }) {
  const th = useTheme();
  const { pop } = useNav();
  const { data, error } = useLoad(() => api('GET', '/admin/couriers'));
  const pick = (c) => async () => {
    try { await api('POST', `/admin/orders/${order.id}/assign`, { courier_id: c.id }); onDone?.(); pop(); } catch (e) { alertError(e); }
  };
  return (
    <Scroll error={error}>
      {data?.couriers.filter((c) => c.active).map((c) => (
        <Pressable key={c.id} onPress={pick(c)}>
          <Card style={order.courier_id === c.id ? { borderColor: th.brand, borderWidth: 2 } : null}>
            <T bold>{c.name}</T><T muted size={14}>{phone(c.phone)} · орындауда: {c.active_orders} · жеткізілді: {c.delivered}</T>
          </Card>
        </Pressable>
      ))}
    </Scroll>
  );
}

export function Couriers() {
  const th = useTheme();
  const { data, error, refreshing, load } = useLoad(() => api('GET', '/admin/couriers'));
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      {data?.couriers.map((c) => (
        <Card key={c.id}>
          <View style={s.between}><T bold>{c.name}</T><T color={c.active ? th.ok : th.warn} bold size={13}>{c.active ? 'белсенді' : 'бұғатталған'}</T></View>
          <T muted size={14}>{phone(c.phone)} · орындауда: {c.active_orders} · жеткізілді: {c.delivered}</T>
        </Card>
      ))}
    </Scroll>
  );
}

export function Users() {
  const { user } = useNav();
  const { data, error, refreshing, load } = useLoad(() => api('GET', '/admin/users'));
  const [f, setF] = React.useState({ role: 'courier', name: '', phone: '', password: '' });
  const [err, setErr] = React.useState('');
  const add = async () => {
    setErr('');
    try { await api('POST', '/admin/users', f); setF({ ...f, name: '', phone: '', password: '' }); load(); } catch (e) { setErr(e.message); }
  };
  const toggle = (u) => async () => { try { await api('PATCH', `/admin/users/${u.id}`, { active: !u.active }); load(); } catch (e) { alertError(e); } };
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      <Card style={{ gap: 10 }}>
        <H>Қызметкер қосу</H>
        <Chips value={f.role} onChange={(v) => setF({ ...f, role: v })} options={[['courier', 'Курьер'], ['support', 'Қолдау'], ['admin', 'Әкімші']]} />
        <Input placeholder="Аты" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />
        <Input placeholder="Телефон" keyboardType="phone-pad" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} />
        <Input placeholder="Құпиясөз (кемінде 6 таңба)" value={f.password} onChangeText={(v) => setF({ ...f, password: v })} />
        <Err>{err}</Err>
        <Button title="Қосу" onPress={add} />
      </Card>
      {data?.users.map((u) => (
        <Card key={u.id}>
          <View style={s.between}><T bold style={{ flex: 1 }}>{u.name}</T><T muted size={13}>{ROLES[u.role]}</T></View>
          <T muted size={14}>{phone(u.phone)}{u.shop_name ? ' · ' + u.shop_name : ''} · {date(u.created_at)}</T>
          {u.id !== user.id ? <Button small kind={u.active ? 'ghost' : 'brand'} title={u.active ? 'Бұғаттау' : 'Бұғаттан шығару'} onPress={toggle(u)} style={{ alignSelf: 'flex-start', marginTop: 4 }} /> : null}
        </Card>
      ))}
    </Scroll>
  );
}
