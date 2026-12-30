import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { api, saveToken } from '../api';
import { APP, DEMO_LOGIN, KEY, appFor } from '../variant';
import { Button, Card, Chips, Err, H, Input, Poster, T, s, useTheme } from '../ui';

// В каждое приложение входит только своя роль
export function checkRole(user) {
  if (APP.roles.includes(user.role)) return;
  throw Object.assign(new Error(`Бұл аккаунт басқа қосымшаға арналған. «${appFor(user.role).name}» қосымшасы арқылы кіріңіз.`), { status: 403 });
}
const canRegister = KEY === 'seller' || KEY === 'client';

export default function Auth({ cfg, onLogin, compact }) {
  const th = useTheme();
  const demo = cfg?.demo ? DEMO_LOGIN : ['', ''];
  const [mode, setMode] = React.useState('login');
  const login = mode === 'login';
  const [f, setF] = React.useState({ phone: demo[0], password: demo[1], name: '', shop_name: '', pickup_address: '' });
  const [err, setErr] = React.useState('');
  const set = (k) => (v) => setF({ ...f, [k]: v });

  const submit = async () => {
    setErr('');
    try {
      const r = login
        ? await api('POST', '/auth/login', { phone: f.phone, password: f.password })
        : await api('POST', '/auth/register', { ...f, role: KEY });
      await saveToken(r.token);
      try { checkRole(r.user); }
      catch (e) { await api('POST', '/auth/logout').catch(() => {}); await saveToken(null); throw e; }
      onLogin(r.user);
    } catch (e) { setErr(e.message); }
  };
  const change = (m) => { setMode(m); setErr(''); setF({ ...f, phone: m === 'login' ? demo[0] : '', password: m === 'login' ? demo[1] : '' }); };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={{ backgroundColor: th.bg }} keyboardShouldPersistTaps="handled">
        {compact ? null : <Poster />}
        <View style={[s.list, { backgroundColor: th.bg }, !compact && { marginTop: -22, borderTopLeftRadius: 22, borderTopRightRadius: 22 }]}>
          {compact ? <T>Телефоныңызбен кірсеңіз, сізге келе жатқан барлық сәлемдеме бір жерде тұрады.</T> : null}
          {canRegister ? <Chips value={mode} onChange={change} options={[['login', 'Кіру'], ['new', 'Тіркелу']]} /> : null}
          <Card style={{ gap: 12 }}>
            {compact ? null : <H>{login ? APP.name : 'Жаңа аккаунт'}</H>}
            {!login ? <Input label="Атыңыз" value={f.name} onChangeText={set('name')} /> : null}
            <Input label="Телефон" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="+7 7XX XXX XX XX" autoComplete="tel" />
            {!login && KEY === 'seller' ? <>
              <Input label="Дүкен атауы" value={f.shop_name} onChangeText={set('shop_name')} />
              <Input label="Тауарды қайдан алып кетеміз" value={f.pickup_address} onChangeText={set('pickup_address')} />
            </> : null}
            <Input label="Құпиясөз" placeholder={login ? '' : 'Кемінде 6 таңба'} value={f.password} onChangeText={set('password')} secureTextEntry onSubmitEditing={submit} />
            <Err>{err}</Err>
            <Button title={login ? 'Кіру' : 'Тіркелу'} onPress={submit} />
            {login && cfg?.demo ? <T muted size={13}>Демо аккаунт толтырылып тұр, «Кіру» түймесін басыңыз.</T> : null}
            {!canRegister && !cfg?.demo ? <T muted size={13}>Аккаунтты TASY әкімшісі ашады.</T> : null}
          </Card>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
