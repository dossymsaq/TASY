import React from 'react';
import { Switch, View } from 'react-native';
import { api, money } from '../api';
import { Empty, OrderCard, Scroll, alertError, confirm, openLink, useLoad } from '../common';
import { useNav } from '../nav';
import { Button, Card, Err, H, Input, Stat, T, s, useTheme } from '../ui';

function useCourier() { return useLoad(() => api('GET', '/courier/orders')); }

export function Available() {
  const { data, error, refreshing, load } = useCourier();
  const take = (o) => async () => { try { await api('POST', `/courier/orders/${o.id}/take`); load(); } catch (e) { alertError(e); load(); } };
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      {data && !data.available.length ? <Empty>Бос тапсырыс жоқ. Жаңасы түскенде осы жерде өзі шығады.</Empty> : null}
      {data?.available.map((o) => <OrderCard key={o.id} o={o}><Button small title="Тапсырысты алу" onPress={take(o)} /></OrderCard>)}
    </Scroll>
  );
}

export function Mine() {
  const { push, cfg } = useNav();
  const { data, error, refreshing, load } = useCourier();
  const pickup = (o) => async () => {
    const cash = !o.seller_paid;
    if (cash && !(await confirm(`Сатушыдан ${money(cfg.price_seller)} қолма-қол алдыңыз ба?`, ''))) return;
    try { await api('POST', `/courier/orders/${o.id}/pickup`, { cash_received: cash }); load(); } catch (e) { alertError(e); }
  };
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      {data && !data.mine.length ? <Empty>Орындалып жатқан жеткізу жоқ</Empty> : null}
      {data?.mine.map((o) => (
        <OrderCard key={o.id} o={o}>
          {o.status === 'assigned' ? <>
            <Button small kind="ghost" title="Сатушыға қоңырау шалу" onPress={() => openLink('tel:+' + o.seller_phone)} />
            <Button small title="Сатушыдан алдым" onPress={pickup(o)} />
          </> : null}
          {o.status === 'picked_up' ? <Button small title="Тапсыру" onPress={() => push('deliver', { order: o, title: 'Тапсыру', onDone: load })} /> : null}
          {o.status === 'picked_up' ? <Button small kind="ghost" title="Сатып алушыға қоңырау" onPress={() => openLink('tel:+' + o.buyer_phone)} /> : null}
          <Button small kind="ghost" title="2ГИС бағыты" onPress={() => openLink(`https://2gis.kz/astana/search/${encodeURIComponent(o.status === 'assigned' ? o.pickup_address : o.address)}`)} />
        </OrderCard>
      ))}
    </Scroll>
  );
}

export function Deliver({ order, onDone }) {
  const th = useTheme();
  const { cfg, pop } = useNav();
  const [code, setCode] = React.useState('');
  const [cash, setCash] = React.useState(false);
  const [err, setErr] = React.useState('');
  // В демо покупателя рядом нет, поэтому код подсказываем
  const [hint, setHint] = React.useState('');
  React.useEffect(() => { if (globalThis.TASY_DEMO) api('GET', '/track/' + order.code).then((d) => setHint(d.order.confirm_code), () => {}); }, [order.code]);
  const submit = async () => {
    setErr('');
    try { await api('POST', `/courier/orders/${order.id}/deliver`, { confirm_code: code, cash_received: cash }); onDone?.(); pop(); }
    catch (e) { setErr(e.message); }
  };
  return (
    <Scroll>
      <Card style={{ gap: 12 }}>
        <H>Тапсырыс {order.code}</H>
        <T>{order.buyer_name} · {order.address}</T>
        <Input label="Сатып алушының алу коды" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={4} autoFocus style={{ fontSize: 28, letterSpacing: 8, textAlign: 'center' }} />
        {hint ? <T muted size={14}>Демо: сатып алушының коды {hint}</T> : null}
        {order.buyer_paid ? <T bold color={th.ok}>Сатып алушы онлайн төледі</T> : (
          <View style={s.between}><T style={{ flex: 1 }}>{money(cfg.price_buyer)} қолма-қол алдым</T><Switch trackColor={{ true: th.brand, false: '#a3a3a3' }} value={cash} onValueChange={setCash} /></View>
        )}
        <Err>{err}</Err>
        <Button title="Тапсырғанымды растау" onPress={submit} />
      </Card>
    </Scroll>
  );
}

export function Done() {
  const { data, error, refreshing, load } = useCourier();
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      {data ? <View style={s.row}><Stat v={data.done.length} l="соңғы жеткізу" /></View> : null}
      {data?.done.map((o) => <OrderCard key={o.id} o={o} />)}
    </Scroll>
  );
}
