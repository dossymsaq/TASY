import React from 'react';
import { api, money } from '../api';
import { Empty, OrderCard, Scroll, alertError, useLoad } from '../common';
import { useNav } from '../nav';
import { Button } from '../ui';

export function ClientOrders() {
  const { cfg } = useNav();
  const { data, error, refreshing, load } = useLoad(() => api('GET', '/client/orders'));
  const pay = (o) => async () => { try { await api('POST', `/track/${o.code}/pay`); load(); } catch (e) { alertError(e); } };
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      {data && !data.orders.length ? <Empty>Нөміріңізге әзірге сәлемдеме жоқ. Сатушы жеткізуді рәсімдегенде, ол осы жерде көрінеді.</Empty> : null}
      {data?.orders.map((o) => (
        <OrderCard key={o.id} o={o} showConfirm>
          {cfg.online_pay && !o.buyer_paid && o.status !== 'cancelled' ? <Button small title={`Жеткізуге ${money(cfg.price_buyer)} төлеу`} onPress={pay(o)} /> : null}
        </OrderCard>
      ))}
    </Scroll>
  );
}
