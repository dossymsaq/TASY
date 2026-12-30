import React from 'react';
import { Animated, Easing, Platform, Pressable, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { api, date, loadCodes, money, phone, saveCodes } from '../api';
import { Scroll, openLink } from '../common';
import { Icon } from '../icons';
import { Badge, Button, Card, D, Err, Input, Line, Steps, T, s, useTheme } from '../ui';

// Точки кривой от магазина до дома: значок курьера идёт по ним
const P = [[272, 46], [276, 122], [168, 70], [150, 128], [138, 172], [92, 150], [56, 164]];
const bez = (a, b, c, d, t) => [0, 1].map((i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]);
const N = 24, WAY = Array.from({ length: N + 1 }, (_, i) => { const t = (i / N) * 2; return t <= 1 ? bez(P[0], P[1], P[2], P[3], t) : bez(P[3], P[4], P[5], P[6], t - 1); });
const line = (pts) => 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L');
const SPAN = { new: [0, 0], ready: [0, 0], assigned: [0, 0], picked_up: [0.12, 0.88], delivered: [1, 1] };

function RouteMap({ status }) {
  const [from, to] = SPAN[status] || [0, 0];
  const pos = React.useRef(new Animated.Value(from)).current;
  const [w, setW] = React.useState(0);
  React.useEffect(() => {
    pos.setValue(from);
    if (from === to) return undefined;
    const run = Animated.loop(Animated.timing(pos, { toValue: to, duration: 7000, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' }));
    run.start();
    return () => run.stop();
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = w / 328, at = WAY.map((_, i) => i / N);
  const go = (axis) => pos.interpolate({ inputRange: at, outputRange: WAY.map((p) => p[axis] * k - 20) });
  const Pin = ({ p, icon, color }) => <View style={{ position: 'absolute', left: p[0] * k - 18, top: p[1] * k - 18, width: 36, height: 36, borderRadius: 18, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} color="#fff" /></View>;
  return (
    <View accessible accessibilityLabel="Дүкеннен үйге дейінгі жол, шартты сызба" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ aspectRatio: 328 / 210, borderRadius: 14, overflow: 'hidden', backgroundColor: '#f3f1ee' }}>
      {w ? <>
        <Svg width="100%" height="100%" viewBox="0 0 328 210">
          <Path d="M190 140h56v44h-56zM34 34h50v38H34z" fill="#dcebc9" />
          <Path d="M-5 92 335 48M-5 142 335 104M-5 206 335 160M60-5 98 215M150-5 182 215M242-5 280 215" stroke="#fff" strokeWidth={10} />
          <Path d={line(WAY)} fill="none" stroke={status === 'delivered' ? '#e8590c' : '#b9b4ae'} strokeWidth={5} strokeLinecap="round" strokeDasharray={status === 'delivered' ? undefined : '1 10'} />
        </Svg>
        <Pin p={WAY[0]} icon="store" color="#1b1b1b" /><Pin p={WAY[N]} icon="home" color="#e8590c" />
        {['assigned', 'picked_up'].includes(status) ? <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: 40, height: 40, borderRadius: 20, borderWidth: 3, borderColor: '#fff', backgroundColor: '#1b1b1b', alignItems: 'center', justifyContent: 'center', transform: [{ translateX: go(0) }, { translateY: go(1) }] }}><Icon name="couriers" color="#fff" /></Animated.View> : null}
      </> : null}
    </View>
  );
}

const HEAD = { new: 'Тапсырыс қабылданды', ready: 'Курьер ізделуде', assigned: 'Курьер дүкенге барады', picked_up: 'Сәлемдемеңіз жолда!', delivered: 'Жеткізілді', cancelled: 'Тапсырыстан бас тартылды' };
const getCode = (v) => { const m = String(v).trim().toUpperCase().match(/(?:\/T\/|#|^)([A-Z0-9]{8})\/?$/); return m ? m[1] : ''; };

export default function Track() {
  const t = useTheme();
  const [text, setText] = React.useState('');
  const [codes, setCodes] = React.useState([]);
  const [data, setData] = React.useState(null);
  const [err, setErr] = React.useState('');
  const code = data?.order.code;

  const find = React.useCallback(async (value) => {
    const c = getCode(value);
    setErr('');
    if (!c) return setErr('Сатушы жіберген кодты немесе сілтемені толық жазыңыз');
    try {
      const d = await api('GET', '/track/' + c);
      setData(d); setText('');
      const next = [c, ...(await loadCodes()).filter((x) => x !== c)].slice(0, 5);
      setCodes(next); saveCodes(next);
    } catch (e) { setErr(e.message); }
    return undefined;
  }, []);
  React.useEffect(() => {
    loadCodes().then(setCodes);
    const h = getCode(globalThis.location?.hash || '');
    if (h) find(h);
  }, [find]);
  React.useEffect(() => {
    if (!code) return undefined;
    const timer = setInterval(() => api('GET', '/track/' + code).then(setData, () => {}), 4000);
    return () => clearInterval(timer);
  }, [code]);

  if (!data) return (
    <Scroll>
      <Card style={{ gap: 12, padding: 20, backgroundColor: '#e8590c', borderColor: '#e8590c' }}>
        <D size={34} color="#fff">Сәлемдемеңіз қайда?</D>
        <T color="#fff">Сатушы жіберген кодты немесе сілтемені қойыңыз. Тіркелудің қажеті жоқ.</T>
        <Input accessibilityLabel="Тапсырыс коды" placeholder="Мысалы: K7QX2M9A" value={text} onChangeText={setText} autoCapitalize="characters" autoCorrect={false} onSubmitEditing={() => find(text)} returnKeyType="search" style={{ backgroundColor: '#fff', color: '#1b1b1b', borderColor: '#fff', fontSize: 20, minHeight: 56 }} />
        {err ? <View style={{ backgroundColor: '#fff', borderRadius: 10, padding: 10 }}><T color="#b42318" size={14}>{err}</T></View> : null}
        <Button title="Іздеу" onPress={() => find(text)} style={{ backgroundColor: '#1b1b1b' }} />
      </Card>
      {codes.length ? <Card style={{ gap: 4 }}>
        <T bold>Соңғы іздегендеріңіз</T>
        {codes.map((c) => <Pressable key={c} accessibilityRole="button" onPress={() => find(c)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="clock" color={t.muted} /><T style={{ fontFamily: 'monospace', flex: 1 }}>{c}</T><T color={t.link} bold>Ашу</T></Pressable>)}
      </Card> : null}
    </Scroll>
  );

  const { order: o, price_buyer, online_pay } = data;
  const live = !['delivered', 'cancelled'].includes(o.status);
  return (
    <Scroll>
      <Card style={{ gap: 10 }}>
        <View style={s.between}><T bold style={{ fontFamily: 'monospace' }}>{o.code}</T><Badge status={o.status} text={o.status_text} /></View>
        <D size={32}>{HEAD[o.status]}</D>
        {o.status !== 'cancelled' ? <><RouteMap status={o.status} /><T muted size={12}>Жол шартты сызылған, курьердің нақты орны емес.</T><Steps status={o.status} /></> : null}
      </Card>
      {live ? <Card style={{ alignItems: 'center', backgroundColor: t.tint, borderColor: t.tint }}>
        <T color={t.link} bold>Алу коды</T>
        <T bold size={44} style={{ letterSpacing: 12, paddingLeft: 12 }}>{o.confirm_code}</T>
        <T size={14} style={{ textAlign: 'center' }}>Курьерге тек сәлемдемені алғанда айтыңыз.</T>
      </Card> : null}
      {o.status !== 'cancelled' ? <Card><View style={s.between}><T bold>Жеткізу ақысы</T><T bold color={o.buyer_paid ? t.ok : t.text}>{money(price_buyer)}</T></View>
        <T muted size={14}>{o.buyer_paid ? 'Төленді' : online_pay ? 'Сілтемедегі бетте немесе курьерге төлейсіз' : 'Сәлемдемені алғанда курьерге қолма-қол төлейсіз'}</T></Card> : null}
      <Card style={{ gap: 8 }}>
        <Line icon="store">{o.seller.shop_name || o.seller.name}</Line>
        <Line icon="box">{o.item_desc} · {o.weight_kg} кг</Line>
        <Line icon="pin">{o.address}, {o.district} ауданы</Line>
        {live ? <Line icon="clock">{o.deliver_by}</Line> : null}
        {o.courier ? <><Line icon="couriers">{o.courier.name} · {phone(o.courier.phone)}</Line>
          {live ? <Button kind="ghost" title="Курьерге қоңырау шалу" onPress={() => openLink('tel:+' + o.courier.phone)} /> : null}</> : null}
      </Card>
      <Card><T bold>Тарих</T>{o.events.map((e, i) => <T key={i} size={14} muted>{date(e.created_at)} — {e.note || e.status}</T>)}</Card>
      <Button kind="ghost" title="Басқа код іздеу" onPress={() => setData(null)} />
    </Scroll>
  );
}
