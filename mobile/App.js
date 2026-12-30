import React from 'react';
import { ActivityIndicator, BackHandler, Pressable, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, loadToken, saveToken } from './src/api';
import { Nav } from './src/nav';
import { useFonts } from 'expo-font';
import { Onest_400Regular } from '@expo-google-fonts/onest/400Regular';
import { Onest_600SemiBold } from '@expo-google-fonts/onest/600SemiBold';
import { FiraSansExtraCondensed_900Black_Italic } from '@expo-google-fonts/fira-sans-extra-condensed/900Black_Italic';
import { Icon } from './src/icons';
import { Button, D, FONT, Logo, T, useTheme } from './src/ui';
import Auth from './src/screens/Auth';
import Profile from './src/screens/Profile';
import { NewOrder, SellerOrders, Shared } from './src/screens/Seller';
import { ClientOrders } from './src/screens/Client';
import { Available, Deliver, Done, Mine } from './src/screens/Courier';
import { Assign, Couriers, Dashboard, Orders, Users } from './src/screens/Admin';
import { TicketChat, Tickets } from './src/screens/Support';

// Вкладки для каждой роли: [ключ, иконка, подпись, экран]
const TABS = {
  seller: [['new', 'plus', 'Тапсырыс', NewOrder], ['orders', 'orders', 'Тапсырыстарым', SellerOrders], ['support', 'chat', 'Қолдау', Tickets], ['profile', 'user', 'Профиль', Profile]],
  client: [['orders', 'orders', 'Сәлемдеме', ClientOrders], ['support', 'chat', 'Қолдау', Tickets], ['profile', 'user', 'Профиль', Profile]],
  courier: [['available', 'box', 'Бос', Available], ['mine', 'couriers', 'Менде', Mine], ['done', 'clock', 'Тарих', Done], ['support', 'chat', 'Көмек', Tickets], ['profile', 'user', 'Профиль', Profile]],
  admin: [['dash', 'dash', 'Шолу', Dashboard], ['orders', 'orders', 'Тапсырыстар', Orders], ['couriers', 'couriers', 'Курьерлер', Couriers], ['users', 'users', 'Адамдар', Users], ['tickets', 'chat', 'Сұрақтар', Tickets]],
  support: [['tickets', 'chat', 'Сұрақтар', Tickets], ['orders', 'orders', 'Тапсырыстар', Orders], ['profile', 'user', 'Профиль', Profile]],
};
const round = { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' };
// Полные заголовки экранов там, где подпись вкладки сокращена
const TITLES = { new: 'Жаңа тапсырыс', available: 'Бос тапсырыстар', mine: 'Жеткізулерім', users: 'Пайдаланушылар' };
const STACK = { ticket: TicketChat, shared: Shared, deliver: Deliver, assign: Assign, profile: Profile };

function Main() {
  const th = useTheme();
  const [boot, setBoot] = React.useState(true);
  const [bootErr, setBootErr] = React.useState('');
  const [cfg, setCfg] = React.useState(null);
  const [user, setUser] = React.useState(null);
  const [tab, setTab] = React.useState(null);
  const [stack, setStack] = React.useState([]);

  const start = React.useCallback(async () => {
    setBoot(true); setBootErr('');
    try {
      setCfg(await api('GET', '/config'));
      if (await loadToken()) {
        try { setUser((await api('GET', '/me')).user); }
        catch (e) {
          // Выходим из аккаунта, только если сервер отклонил вход, а не при обрыве связи
          if (![401, 403].includes(e.status)) throw e;
          await saveToken(null);
        }
      }
    } catch (e) { setBootErr(e.message); }
    setBoot(false);
  }, []);
  React.useEffect(() => { start(); }, [start]);
  React.useEffect(() => { if (user) setTab((t) => (TABS[user.role].some((x) => x[0] === t) ? t : TABS[user.role][0][0])); }, [user]);
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) { setStack((s) => s.slice(0, -1)); return true; }
      return false;
    });
    return () => sub.remove();
  }, [stack.length]);

  const nav = React.useMemo(() => ({
    user, cfg, setUser,
    push: (name, params = {}) => setStack((s) => [...s, { name, params }]),
    pop: () => setStack((s) => s.slice(0, -1)),
    logout: async () => { try { await api('POST', '/auth/logout'); } catch {} await saveToken(null); setUser(null); setStack([]); },
  }), [user, cfg]);

  if (boot) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color={th.brand} /></View>;
  if (bootErr) return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
      <T bold size={18}>{bootErr}</T><T muted>Интернетті тексеріп, қайталап көріңіз</T><Button title="Қайталау" onPress={start} />
    </View>
  );
  if (!user) return <Nav.Provider value={nav}><Auth cfg={cfg} onLogin={setUser} /></Nav.Provider>;

  const tabs = TABS[user.role];
  const top = stack[stack.length - 1];
  const current = tabs.find((t) => t[0] === tab) || tabs[0];
  const Screen = top ? STACK[top.name] : current[3];
  const title = top ? top.params.title || '' : TITLES[current[0]] || current[2];

  return (
    <Nav.Provider value={nav}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 60, backgroundColor: th.card, gap: 12 }}>
        {top ? <>
          <Pressable onPress={nav.pop} hitSlop={8} accessibilityRole="button" accessibilityLabel="Артқа" style={[round, { borderWidth: 1, borderColor: th.line }]}><Icon name="back" color={th.text} /></Pressable>
          <D size={26} numberOfLines={1} style={{ flex: 1 }}>{title}</D>
        </> : <>
          <View style={{ flex: 1 }}><Logo /></View>
          <Pressable onPress={() => (tabs.some((x) => x[0] === 'profile') ? setTab('profile') : nav.push('profile', { title: 'Профиль' }))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Профиль" style={[round, { backgroundColor: th.tint }]}>
            <T bold color={th.link}>{(user.name || '?').trim().slice(0, 1).toUpperCase()}</T>
          </Pressable>
        </>}
      </View>
      <View style={{ flex: 1, backgroundColor: th.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden' }}>
        {!top ? <D size={36} accessibilityRole="header" style={{ paddingHorizontal: 16, paddingTop: 14 }}>{title}</D> : null}
        <View style={{ flex: 1 }}>
          <Screen key={top ? stack.length + top.name : current[0]} {...(top?.params || {})} />
        </View>
      </View>
      {!top ? (
        <View style={{ flexDirection: 'row', backgroundColor: th.card, borderTopWidth: 1, borderColor: th.line, paddingTop: 8, paddingBottom: 6 }}>
          {tabs.map(([k, icon, label]) => {
            const on = k === current[0];
            return (
              <Pressable key={k} onPress={() => setTab(k)} style={{ flex: 1, alignItems: 'center', gap: 3 }} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }}>
                <View style={[round, on && { backgroundColor: th.brand }]}><Icon name={icon} color={on ? '#fff' : th.text} /></View>
                <T size={11} bold={on} color={on ? th.link : th.muted} numberOfLines={1}>{label}</T>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </Nav.Provider>
  );
}

export default function App() {
  const th = useTheme();
  // Если шрифт не загрузился, приложение откроется с системным
  const [fonts, fontError] = useFonts({ [FONT.regular]: Onest_400Regular, [FONT.bold]: Onest_600SemiBold, [FONT.display]: FiraSansExtraCondensed_900Black_Italic });
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: th.card }} edges={['top', 'bottom']}>
        <StatusBar style="auto" />
        {fonts || fontError ? <Main /> : null}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
