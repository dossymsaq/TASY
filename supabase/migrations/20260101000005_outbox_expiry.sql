-- Уведомления старше часа не отправляются
set search_path = public, extensions;

create or replace function public.claim_outbox(p_limit int default 100, p_channels text[] default '{push,sms}')
returns table (id bigint, channel text, kind text, phone text, order_id uuid, title text, body text, tokens text[])
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  -- Предложение уже неактуально: не будить курьера зря.
  update outbox x set status = 'skipped'
   where x.status = 'pending' and x.kind = 'offer'
     and not exists (select 1 from orders o join courier_notifications n on n.order_id = o.id and n.round = o.search_round
                     where o.id = x.order_id and o.status = 'searching' and n.courier_id = x.user_id and n.status = 'sent');
  -- Устарело: например, ключ Firebase или SMS подключили позже, чем накопилась очередь.
  update outbox x set status = 'skipped', last_error = 'устарело'
   where x.status = 'pending' and x.created_at < now() - interval '1 hour';
  return query
  with c as (
    select x.id from outbox x
    where x.channel = any (p_channels) and x.attempts < 5
      and (x.status = 'pending' or (x.status = 'sending' and x.claimed_at < now() - interval '1 minute'))
    order by x.id limit p_limit for update skip locked
  ), u as (
    update outbox x set status = 'sending', attempts = x.attempts + 1, claimed_at = now()
    from c where x.id = c.id returning x.*
  )
  select u.id, u.channel, u.kind, u.phone, u.order_id, u.title, u.body,
         coalesce((select array_agg(d.token) from device_tokens d where d.user_id = u.user_id), '{}')
  from u;
end $$;
