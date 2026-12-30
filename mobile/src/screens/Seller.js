import React from 'react';
import { View } from 'react-native';
import { api, money, trackLink } from '../api';
import { Empty, OrderCard, Scroll, alertError, confirm, openLink, shareText as share, useLoad } from '../common';
import { useNav } from '../nav';
import { Banner, Button, Card, Chips, Err, H, Input, Stat, T, s } from '../ui';

const shareText = (o, user, cfg) => `Сәлеметсіз бе! «${user.shop_name}» дүкенінен тапсырысыңызды TASY курьері жеткізеді. Жеткізу ақысы — ${money(cfg.price_buyer)}${cfg.online_pay ? '. Төлеу және бақылау' : ', курьерге қолма-қол төлейсіз. Бақылау'}: ${trackLink(o)}`;
export const shareOrder = (o, user, cfg) => share(shareText(o, user, cfg));
const whatsapp = (o, user, cfg) => openLink(`https://wa.me/${o.buyer_phone}?text=${encodeURIComponent(shareText(o, user, cfg))}`);

export function NewOrder() {
  const { cfg, user, push } = useNav();
  const empty = { buyer_name: '', buyer_phone: '', address: '', district: '', weight_kg: '', item_desc: '', comment: '', pickup_address: user.pickup_address || '' };
  const [f, setF] = React.useState(empty);
  const [err, setErr] = React.useState('');
  const set = (k) => (v) => setF({ ...f, [k]: v });
  const submit = async () => {
    setErr('');
    try {
      const { order } = await api('POST', '/seller/orders', { ...f, weight_kg: Number(String(f.weight_kg).replace(',', '.')), pay_now: true });
      setF(empty);
      push('shared', { order, title: 'Тапсырыс жасалды' });
    } catch (e) { setErr(e.message); }
  };
  return (
    <Scroll>
      <Banner>Қала ішінде жеткізу {cfg.price_seller} теңге</Banner>
      <Card style={{ gap: 12 }}>
        <T muted size={14}>Қала ішінде жеткізу — {money(cfg.price_seller)}{cfg.online_pay ? '' : ', курьерге қолма-қол төлейсіз'}. Салмағы {cfg.max_weight_kg} кг-ға дейін, тек {cfg.city} ішінде.{'\n'}{cfg.cutoff}-ге дейін берсеңіз, сол күні {cfg.deliver_until}-ге дейін жетеді, кейінгісі ертең жетеді.{'\n'}Сатып алушы да {money(cfg.price_buyer)} төлейді.</T>
        <Input label="Сатып алушының аты" value={f.buyer_name} onChangeText={set('buyer_name')} />
        <Input label="Сатып алушының телефоны" value={f.buyer_phone} onChangeText={set('buyer_phone')} keyboardType="phone-pad" placeholder="+7 7XX XXX XX XX" />
        <Input label="Жеткізу мекенжайы" value={f.address} onChangeText={set('address')} placeholder="Көше, үй, кіреберіс, пәтер" />
        <T bold size={14}>Аудан</T>
        <Chips value={f.district} onChange={set('district')} options={cfg.districts.map((d) => [d, d])} />
        <Input label={`Салмағы, кг (${cfg.max_weight_kg} кг-ға дейін)`} value={f.weight_kg} onChangeText={set('weight_kg')} keyboardType="decimal-pad" />
        <Input label="Не жеткіземіз" value={f.item_desc} onChangeText={set('item_desc')} />
        <Input label="Алып кететін мекенжай" value={f.pickup_address} onChangeText={set('pickup_address')} />
        <Input label="Курьерге түсініктеме" value={f.comment} onChangeText={set('comment')} multiline />
        <Err>{err}</Err>
        <Button title={`Тапсырыс беру — ${money(cfg.price_seller)}`} onPress={submit} />
      </Card>
    </Scroll>
  );
}

export function Shared({ order }) {
  const { user, cfg } = useNav();
  return (
    <Scroll>
      <Card style={{ gap: 10 }}>
        <H>Сілтемені сатып алушыға жіберіңіз</H>
        <T muted>{cfg.online_pay
          ? `Сатып алушы осы сілтеме арқылы жеткізу ақысын (${money(cfg.price_buyer)}) төлейді, тапсырыс күйі мен алу кодын көреді.`
          : `Сатып алушы осы сілтемеден тапсырыс күйі мен алу кодын көреді. Жеткізу ақысын (${money(cfg.price_buyer)}) курьерге қолма-қол төлейді.`}</T>
        <T selectable bold>{trackLink(order)}</T>
        <Button title="WhatsApp" onPress={() => whatsapp(order, user, cfg)} />
        <Button kind="ghost" title="Бөлісу…" onPress={() => shareOrder(order, user, cfg)} />
      </Card>
      <OrderCard o={order} />
    </Scroll>
  );
}

export function SellerOrders() {
  const { user, cfg } = useNav();
  const { data, error, refreshing, load } = useLoad(async () => {
    const [o, st] = await Promise.all([api('GET', '/seller/orders'), api('GET', '/seller/stats')]);
    return { ...o, st };
  });
  const [only, setOnly] = React.useState('active');
  const list = data?.orders.filter((o) => ['delivered', 'cancelled'].includes(o.status) === (only === 'done'));
  const act = (fn) => async () => { try { await fn(); load(); } catch (e) { alertError(e); } };
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      {data ? <View style={[s.row, { alignItems: 'stretch' }]}>
        {[[data.st.total || 0, 'барлығы'], [data.st.active || 0, 'орындалуда'], [data.st.delivered || 0, 'жеткізілді'], [money(data.st.spent), 'төленді']].map(([v, l]) =>
          <Stat key={l} v={v} l={l} />)}
      </View> : null}
      <Chips value={only} onChange={setOnly} options={[['active', 'Орындалуда'], ['done', 'Аяқталған']]} />
      {list && !list.length ? <Empty>{only === 'done' ? 'Аяқталған тапсырыс жоқ' : 'Қазір орындалып жатқан тапсырыс жоқ'}</Empty> : null}
      {list?.map((o) => (
        <OrderCard key={o.id} o={o}>
          {cfg.online_pay && !o.seller_paid && o.status === 'new' ? <Button small title={`${money(cfg.price_seller)} төлеу`} onPress={act(() => api('POST', `/seller/orders/${o.id}/pay`))} /> : null}
          {o.status !== 'cancelled' ? <Button small kind="ghost" title="Сатып алушыға сілтеме" onPress={() => shareOrder(o, user, cfg)} /> : null}
          {['new', 'ready'].includes(o.status) ? <Button small kind="ghost" title="Бас тарту" onPress={act(async () => {
            if (await confirm('Тапсырыстан бас тартасыз ба?', o.seller_paid ? 'Төлем қайтарылады' : '')) await api('POST', `/seller/orders/${o.id}/cancel`);
          })} /> : null}
        </OrderCard>
      ))}
    </Scroll>
  );
}
