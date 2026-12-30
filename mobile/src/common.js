import React from 'react';
import { Alert, Linking, RefreshControl, ScrollView, View } from 'react-native';
import { phone, date } from './api';
import { Badge, Card, Empty, Line, T, s, useTheme } from './ui';

// Экран с прокруткой, «потяни для обновления» и загрузкой данных
export function useLoad(fn, deps = []) {
  const [data, setData] = React.useState(null);
  const [error, setError] = React.useState('');
  const [refreshing, setRefreshing] = React.useState(false);
  const load = React.useCallback(async () => {
    setRefreshing(true);
    try { setData(await fn()); setError(''); }
    catch (e) { setError(e.message); }
    finally { setRefreshing(false); }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { load(); }, [load]);
  return { data, error, refreshing, load };
}
export function Scroll({ children, refreshing, onRefresh, error }) {
  const t = useTheme();
  return (
    <ScrollView contentContainerStyle={s.list} keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.brand} colors={[t.brand]} /> : undefined}>
      {error ? <Card><T color={t.bad}>{error}</T></Card> : null}
      {children}
    </ScrollView>
  );
}
export const alertError = (e) => Alert.alert('Ошибка', e.message);
export function confirm(title, message) {
  return new Promise((resolve) => Alert.alert(title, message, [
    { text: 'Нет', style: 'cancel', onPress: () => resolve(false) },
    { text: 'Да', onPress: () => resolve(true) },
  ]));
}

export function OrderCard({ o, children, showConfirm }) {
  const t = useTheme();
  const [open, setOpen] = React.useState(false);
  const Paid = ({ ok }) => <T color={ok ? t.ok : t.warn} bold size={14}>{ok ? 'оплачено' : 'не оплачено'}</T>;
  return (
    <Card>
      <View style={s.between}><T bold style={{ fontFamily: 'monospace', letterSpacing: 0.5 }}>{o.code}</T><Badge status={o.status} text={o.status_text} /></View>
      <T bold>{o.buyer_name} · <T color={t.link} onPress={() => Linking.openURL('tel:+' + o.buyer_phone)}>{phone(o.buyer_phone)}</T></T>
      <Line icon="box">{o.item_desc} · {o.weight_kg} кг</Line>
      <Line icon="store">{o.pickup_address}{o.seller ? ` (${o.seller.shop_name || o.seller.name})` : ''}</Line>
      <Line icon="pin">{o.address}, р-н {o.district}</Line>
      {o.comment ? <Line icon="chat" muted>{o.comment}</Line> : null}
      <View style={[s.row, { columnGap: 14, rowGap: 2 }]}><T size={14}>Продавец: <Paid ok={o.seller_paid} /></T><T size={14}>Покупатель: <Paid ok={o.buyer_paid} /></T></View>
      {o.courier ? <Line icon="couriers">{o.courier.name} · {phone(o.courier.phone)}</Line> : null}
      {showConfirm && !['delivered', 'cancelled'].includes(o.status) ? (
        <View style={{ backgroundColor: t.tint, borderRadius: 12, padding: 10, alignItems: 'center' }}>
          <T size={13} color={t.link}>Код получения — назовите курьеру</T>
          <T bold size={30} style={{ letterSpacing: 6 }}>{o.confirm_code}</T>
        </View>
      ) : null}
      <T size={14} color={t.link} onPress={() => setOpen(!open)}>{open ? '▾ Скрыть историю' : '▸ История'}</T>
      {open ? o.events.map((e, i) => <T key={i} size={13} muted>{date(e.created_at)} — {e.note || e.status}</T>) : null}
      {children ? <View style={[s.row, { marginTop: 6 }]}>{children}</View> : null}
    </Card>
  );
}
export { Empty };
