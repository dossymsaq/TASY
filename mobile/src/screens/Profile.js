import React from 'react';
import { API_URL, api, phone } from '../api';
import { APP } from '../variant';
import { Scroll } from '../common';
import { useNav } from '../nav';
import { Button, Card, Err, H, Input, T, useTheme } from '../ui';

const ROLES = { seller: 'Сатушы', client: 'Сатып алушы', courier: 'Курьер', admin: 'Әкімші', support: 'Қолдау' };

export default function Profile() {
  const th = useTheme();
  const { user, setUser, logout } = useNav();
  const [f, setF] = React.useState({ name: user.name, shop_name: user.shop_name || '', pickup_address: user.pickup_address || '' });
  const [err, setErr] = React.useState('');
  const [ok, setOk] = React.useState(false);
  const save = async () => {
    setErr(''); setOk(false);
    try { const r = await api('PATCH', '/me', f); setUser(r.user); setOk(true); } catch (e) { setErr(e.message); }
  };
  return (
    <Scroll>
      <Card style={{ gap: 12 }}>
        <H>{ROLES[user.role]}</H>
        <T muted>{phone(user.phone)}</T>
        <Input label="Аты" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />
        {user.role === 'seller' ? <>
          <Input label="Дүкен" value={f.shop_name} onChangeText={(v) => setF({ ...f, shop_name: v })} />
          <Input label="Әдеттегі алып кету мекенжайы" value={f.pickup_address} onChangeText={(v) => setF({ ...f, pickup_address: v })} />
        </> : null}
        <Err>{err}</Err>
        {ok ? <T color={th.ok}>Сақталды</T> : null}
        <Button title="Сақтау" onPress={save} />
        <Button kind="ghost" title="Шығу" onPress={logout} />
      </Card>
      <T muted size={12} style={{ textAlign: 'center' }}>{APP.name}{__DEV__ ? ' · ' + API_URL : ''}</T>
    </Scroll>
  );
}
