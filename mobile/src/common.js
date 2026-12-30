import React from 'react';
import { AppState, Linking, Modal, Platform, RefreshControl, ScrollView, Share, View } from 'react-native';
import { phone, date } from './api';
import { Badge, Button, Card, D, Empty, Input, Line, Steps, T, s, useTheme } from './ui';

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
  // Пока приложение на экране, данные тихо обновляются сами
  React.useEffect(() => {
    let live = true;
    const quiet = () => { if (AppState.currentState !== 'background') fn().then((d) => { if (live) { setData(d); setError(''); } }, () => {}); };
    const timer = setInterval(quiet, 4000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') quiet(); });
    return () => { live = false; clearInterval(timer); sub.remove(); };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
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
// Одно окно на все вопросы и сообщения: Alert в веб-версии не работает
let show = null;
const open = (d) => new Promise((resolve) => (show ? show({ ...d, resolve }) : resolve(null)));
export const notice = (title, message) => open({ title, message, yes: 'Түсінікті' });
export const alertError = (e) => notice('Қате', e.message);
export const confirm = async (title, message) => !!(await open({ title, message, yes: 'Иә', no: 'Жоқ' }));
export const prompt = async (title, placeholder) => open({ title, placeholder, input: true, yes: 'Растау', no: 'Болдырмау' });
export function DialogHost() {
  const t = useTheme();
  const [d, setD] = React.useState(null);
  const [text, setText] = React.useState('');
  React.useEffect(() => { show = (x) => { setText(''); setD(x); }; return () => { show = null; }; }, []);
  const close = (ok) => { setD(null); d.resolve(ok ? (d.input ? text.trim() : true) : null); };
  return (
    <Modal transparent visible={!!d} animationType="fade" onRequestClose={() => close(false)}>
      {d ? <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.5)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 20, gap: 12, width: '100%', maxWidth: 400 }}>
          <D size={26}>{d.title}</D>
          {d.message ? <T>{d.message}</T> : null}
          {d.input ? <Input placeholder={d.placeholder} value={text} onChangeText={setText} maxLength={200} autoFocus /> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            {d.no ? <Button kind="ghost" title={d.no} onPress={() => close(false)} style={{ flex: 1 }} /> : null}
            <Button title={d.yes} onPress={() => close(true)} style={{ flex: 1 }} />
          </View>
        </View>
      </View> : null}
    </Modal>
  );
}
// Звонок, WhatsApp, карта. В демо номера выдуманы, поэтому наружу ничего не открываем
export async function openLink(url) {
  if (globalThis.TASY_DEMO) return notice('Бұл — демо', 'Нөмірлер мен мекенжайлар ойдан алынған, сондықтан қоңырау, хабарлама және карта өшірулі.');
  try { await Linking.openURL(url); } catch { notice('Ашылмады', url.replace(/^tel:/, '')); }
}
export async function shareText(message) {
  if (Platform.OS !== 'web' || globalThis.navigator.share) { try { await Share.share({ message }); return; } catch (e) { if (Platform.OS !== 'web' || e?.name === 'AbortError') return; } }
  try { await globalThis.navigator.clipboard.writeText(message); notice('Көшірілді', 'Хабарламаны сатып алушыға жіберіңіз.'); } catch { notice('Сатып алушыға жіберіңіз', message); }
}

export function OrderCard({ o, children, showConfirm }) {
  const t = useTheme();
  const [open, setOpen] = React.useState(false);
  const Paid = ({ ok }) => <T color={ok ? t.ok : t.warn} bold size={14}>{ok ? 'төленді' : 'төленбеді'}</T>;
  return (
    <Card>
      <View style={s.between}><T bold style={{ fontFamily: 'monospace', letterSpacing: 0.5 }}>{o.code}</T><Badge status={o.status} text={o.status_text} /></View>
      <T bold>{o.buyer_name} · <T color={t.link} onPress={() => openLink('tel:+' + o.buyer_phone)}>{phone(o.buyer_phone)}</T></T>
      <Line icon="box">{o.item_desc} · {o.weight_kg} кг</Line>
      <Line icon="store">{o.pickup_address}{o.seller ? ` (${o.seller.shop_name || o.seller.name})` : ''}</Line>
      <Line icon="pin">{o.address}, {o.district} ауданы</Line>
      {!['delivered', 'cancelled'].includes(o.status) ? <Line icon="clock">{o.deliver_by}</Line> : null}
      {o.comment ? <Line icon="chat" muted>{o.comment}</Line> : null}
      <View style={[s.row, { columnGap: 14, rowGap: 2 }]}><T size={14}>Сатушы: <Paid ok={o.seller_paid} /></T><T size={14}>Сатып алушы: <Paid ok={o.buyer_paid} /></T></View>
      {o.courier ? <Line icon="couriers">{o.courier.name} · {phone(o.courier.phone)}</Line> : null}
      {showConfirm && !['delivered', 'cancelled'].includes(o.status) ? (
        <View style={{ backgroundColor: t.tint, borderRadius: 12, padding: 10, alignItems: 'center' }}>
          <T size={13} color={t.link}>Алу коды — курьерге айтыңыз</T>
          <T bold size={34} style={{ letterSpacing: 8 }}>{o.confirm_code}</T>
        </View>
      ) : null}
      {o.status !== 'cancelled' ? <Steps status={o.status} /> : null}
      <T size={14} color={t.link} onPress={() => setOpen(!open)}>{open ? '▾ Тарихты жасыру' : '▸ Тарих'}</T>
      {open ? o.events.map((e, i) => <T key={i} size={13} muted>{date(e.created_at)} — {e.note || e.status}</T>) : null}
      {children ? <View style={[s.row, { marginTop: 6 }]}>{children}</View> : null}
    </Card>
  );
}
export { Empty };
