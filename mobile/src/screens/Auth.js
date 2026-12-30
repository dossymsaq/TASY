import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { api, saveToken } from '../api';
import { Button, Card, Chips, Err, H, Input, Logo, T, s } from '../ui';

export default function Auth({ cfg, onLogin }) {
  const [mode, setMode] = React.useState('login');
  const [f, setF] = React.useState({ phone: '', password: '', name: '', shop_name: '', pickup_address: '' });
  const [err, setErr] = React.useState('');
  const set = (k) => (v) => setF({ ...f, [k]: v });

  const submit = async () => {
    setErr('');
    try {
      const r = mode === 'login'
        ? await api('POST', '/auth/login', { phone: f.phone, password: f.password })
        : await api('POST', '/auth/register', { ...f, role: mode });
      await saveToken(r.token);
      onLogin(r.user);
    } catch (e) { setErr(e.message); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.list, { paddingTop: 32 }]} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 8 }}>
          <Logo size={34} align="center" />
          <T muted style={{ textAlign: 'center', marginTop: 10 }}>Қала ішінде жеткізу{'\n'}750 теңге</T>
        </View>
        <Chips value={mode} onChange={(m) => { setMode(m); setErr(''); }} options={[['login', 'Кіру'], ['seller', 'Сатушымын'], ['client', 'Сатып алушымын']]} />
        <Card style={{ gap: 12 }}>
          <H>{mode === 'login' ? 'Кіру' : mode === 'seller' ? 'Сатушыны тіркеу' : 'Сатып алушыны тіркеу'}</H>
          {mode !== 'login' ? <Input label="Атыңыз" value={f.name} onChangeText={set('name')} /> : null}
          <Input label="Телефон" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="+7 7XX XXX XX XX" autoComplete="tel" />
          {mode === 'seller' ? <>
            <Input label="Дүкен атауы" value={f.shop_name} onChangeText={set('shop_name')} />
            <Input label="Тауарды қайдан алып кетеміз" value={f.pickup_address} onChangeText={set('pickup_address')} />
          </> : null}
          <Input label="Құпиясөз" value={f.password} onChangeText={set('password')} secureTextEntry />
          <Err>{err}</Err>
          <Button title={mode === 'login' ? 'Кіру' : 'Тіркелу'} onPress={submit} />
          {mode === 'login' && cfg?.demo ? <T muted size={12}>Демо: сатушы 77000000004/seller123 · сатып алушы 77000000005/client123 · курьер 77000000003/courier123 · әкімші 77000000001/admin123 · қолдау 77000000002/support123</T> : null}
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
