import { useState } from 'react'
import { Link } from 'react-router'
import { supabase, type OrderRow } from '../lib/api'
import { dateTime, money, useI18n } from '../lib/i18n'
import { useLive } from '../lib/live'
import { useSession } from '../lib/session'
import { Button, Loading, Page, StatusTag } from '../components/ui'

export default function History({ side }: { side: 'client' | 'courier' }) {
  const { t } = useI18n(), { userId } = useSession(), [n, setN] = useState(30)
  const { data, refresh } = useLive(async () => {
    const { data, error } = await supabase.from('orders').select('*').eq(side + '_id', userId!).in('status', ['completed', 'cancelled']).order('created_at', { ascending: false }).limit(n)
    if (error) throw error
    return data as OrderRow[]
  }, [], 60000)
  return (
    <Page title={t(side === 'client' ? 'history' : 'myOrders')} back={'/' + side}>
      {!data ? <Loading /> : !data.length ? <p className="text-soft">{t('noHistory')}</p> : <ul className="divide-y divide-line">{data.map((o) => {
        const body = <><div className="mb-1.5 flex items-center justify-between"><StatusTag status={o.status} /><span className="num text-[15px] text-soft">№{o.number}, {dateTime(o.created_at)}</span></div>
          <div className="truncate text-soft">{o.pickup_address}</div><div className="flex justify-between gap-3 font-medium"><span className="truncate">{o.dropoff_address}</span><span className="num shrink-0">{money(side === 'client' ? o.sender_price : o.total_price - o.platform_fee)}</span></div></>
        return <li key={o.id}>{side === 'client' ? <Link to={'/client/orders/' + o.id} className="block py-4">{body}</Link> : <div className="py-4">{body}</div>}</li>
      })}</ul>}
      {data?.length === n && <Button kind="plain" className="mt-4 w-full" onClick={() => { setN(n + 30); setTimeout(refresh) }}>↓ 30</Button>}
    </Page>
  )
}
