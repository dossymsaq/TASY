-- Администрирование, журнал, RLS, права, хранилище, Realtime, расписание
set search_path = public, extensions;

-- ───────────── Журнал важных операций ─────────────
create function private.audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
        n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  insert into audit_log (actor_id, action, entity, entity_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), tg_table_name, coalesce(n, o) ->> coalesce(tg_argv[0], 'id'),
    case when tg_op = 'UPDATE' then (select jsonb_object_agg(key, value) from jsonb_each(o) where n -> key is distinct from value) else o end,
    case when tg_op = 'UPDATE' then (select jsonb_object_agg(key, value) from jsonb_each(n) where o -> key is distinct from value) else n end);
  return null;
end $$;
create trigger audit_cities   after insert or update or delete on cities   for each row execute function private.audit();
create trigger audit_tariffs  after insert or update or delete on tariffs  for each row execute function private.audit();
create trigger audit_settings after update on app_settings for each row execute function private.audit();
create trigger audit_payments after update on payments     for each row execute function private.audit();
create trigger audit_users    after update on users        for each row
  when (old.role <> new.role or old.is_blocked <> new.is_blocked) execute function private.audit();
create trigger audit_couriers after update on couriers     for each row
  when (old.status <> new.status or old.max_weight_kg <> new.max_weight_kg) execute function private.audit('user_id');
create trigger audit_complaints after update on complaints for each row execute function private.audit();
create trigger audit_documents  after update on courier_documents for each row execute function private.audit();

-- ───────────── API администратора ─────────────
create function private.require_admin() returns void language plpgsql stable security definer set search_path = public as $$
begin if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if; end $$;

create function public.admin_stats(p_city uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare day0 timestamptz := date_trunc('day', now(), 'Asia/Almaty');
begin
  perform private.require_admin();
  return (select jsonb_build_object(
      'orders_total',     count(*),
      'orders_today',     count(*) filter (where created_at >= day0),
      'orders_active',    count(*) filter (where private.is_active_status(status)),
      'orders_searching', count(*) filter (where status = 'searching'),
      'orders_completed', count(*) filter (where status = 'completed'),
      'orders_cancelled', count(*) filter (where status = 'cancelled'),
      'orders_no_courier',count(*) filter (where status = 'no_courier'),
      'turnover',         coalesce(sum(total_price)  filter (where status = 'completed'), 0),
      'platform_income',  coalesce(sum(platform_fee) filter (where status = 'completed'), 0),
      'avg_assign_s',     round(avg(extract(epoch from assigned_at - created_at)) filter (where assigned_at is not null)))
    from orders where p_city is null or city_id = p_city)
  || (select jsonb_build_object(
      'couriers_online',  count(*) filter (where is_online),
      'couriers_approved',count(*) filter (where status = 'approved'),
      'couriers_pending', count(*) filter (where status = 'pending'))
    from couriers where p_city is null or city_id = p_city)
  || jsonb_build_object('complaints_open', (select count(*) from complaints where status <> 'resolved'),
      'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'orders', c, 'completed', done) order by d) from (
        select d, count(o.id) as c, count(o.id) filter (where o.status = 'completed') as done
        from generate_series((now() at time zone 'Asia/Almaty')::date - 13, (now() at time zone 'Asia/Almaty')::date, interval '1 day') d
        left join orders o on (o.created_at at time zone 'Asia/Almaty')::date = d::date and (p_city is null or o.city_id = p_city)
        group by d) x));
end $$;

create function public.admin_set_courier_status(p_courier uuid, p_status courier_status, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform private.require_admin();
  perform 1 from couriers where user_id = p_courier for no key update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if p_status = 'approved' and not exists (
      select 1 from courier_documents where courier_id = p_courier and kind = 'id_card' and status = 'approved') then
    return jsonb_build_object('ok', false, 'reason', 'documents_not_checked');
  end if;
  update couriers set status = p_status, status_reason = p_reason,
         is_online = is_online and p_status = 'approved',
         online_since = case when p_status = 'approved' then online_since end
   where user_id = p_courier;
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_set_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform private.require_admin();
  if p_user = auth.uid() then raise exception 'cannot_block_self'; end if;
  perform 1 from couriers where user_id = p_user for no key update;
  update users set is_blocked = p_blocked where id = p_user;
  if p_blocked then update couriers set is_online = false, online_since = null where user_id = p_user; end if;
end $$;

create function public.admin_cancel_order(p_order uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  perform private.require_admin();
  select * into o from orders where id = p_order for update;
  if o.id is null or o.status in ('completed', 'cancelled') then
    return jsonb_build_object('ok', false, 'reason', 'bad_transition');
  end if;
  perform private.close_order(o.id, coalesce(nullif(trim(p_reason), ''), 'Отменено администратором'));
  return jsonb_build_object('ok', true);
end $$;

-- Первого администратора назначают из SQL Editor: select private.make_admin('почта');
create function private.make_admin(p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update users set role = 'admin' where id = (select id from auth.users where lower(email) = lower(p_email));
  if not found then raise exception 'Пользователь % не найден', p_email; end if;
end $$;

-- ───────────── Очередь push/SMS ─────────────
create function public.claim_outbox(p_limit int default 100, p_channels text[] default '{push,sms}')
returns table (id bigint, channel text, kind text, phone text, order_id uuid, title text, body text, tokens text[])
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  -- Предложение уже неактуально: не будить курьера зря.
  update outbox x set status = 'skipped'
   where x.status = 'pending' and x.kind = 'offer'
     and not exists (select 1 from orders o join courier_notifications n on n.order_id = o.id and n.round = o.search_round
                     where o.id = x.order_id and o.status = 'searching' and n.courier_id = x.user_id and n.status = 'sent');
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

create function public.finish_outbox(p_id bigint, p_status text, p_error text default null, p_dead_tokens text[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
begin
  update outbox set last_error = left(p_error, 500),
    status = case when p_status = 'failed' and attempts < 5 then 'pending' else p_status end
  where id = p_id;
  delete from device_tokens where token = any (p_dead_tokens);
end $$;

-- Вызов Edge Function. Адрес и ключ хранятся в Vault; пока их нет, сообщения просто ждут в очереди.
create function private.kick_notify() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare u text; k text;
begin
  select decrypted_secret into u from vault.decrypted_secrets where name = 'notify_url';
  select decrypted_secret into k from vault.decrypted_secrets where name = 'notify_secret';
  if u is null or k is null then return; end if;
  if not exists (select 1 from outbox where status in ('pending', 'sending') and attempts < 5) then return; end if;
  perform net.http_post(url := u, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', k));
end $$;
create function private.outbox_kick() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Сбой доставки уведомлений не должен откатывать заказ.
  begin perform private.kick_notify(); exception when others then raise warning 'kick_notify: %', sqlerrm; end;
  return null;
end $$;
create trigger outbox_kick after insert on outbox for each statement execute function private.outbox_kick();

-- ───────────── RLS ─────────────
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

grant select on cities, tariffs to anon, authenticated;
grant select on users, couriers, courier_documents, courier_locations, orders, order_status_history,
  courier_notifications, payments, reviews, complaints, app_settings, audit_log, outbox to authenticated;
grant insert, update on cities, tariffs to authenticated;
grant update on app_settings, complaints to authenticated;
grant update (status) on courier_documents to authenticated;
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;

create policy read_active  on cities  for select using (is_active or (select private.is_admin()));
create policy admin_insert on cities  for insert to authenticated with check ((select private.is_admin()));
create policy admin_update on cities  for update to authenticated using ((select private.is_admin()));
create policy read_active  on tariffs for select using (is_active or (select private.is_admin()));
create policy admin_insert on tariffs for insert to authenticated with check ((select private.is_admin()));
create policy admin_update on tariffs for update to authenticated using ((select private.is_admin()));

create policy own_or_admin on users    for select to authenticated using (id = (select auth.uid()) or (select private.is_admin()));
create policy own_or_admin on couriers for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy own_or_admin on courier_documents for select to authenticated using (courier_id = (select auth.uid()) or (select private.is_admin()));
create policy admin_update on courier_documents for update to authenticated using ((select private.is_admin()));

-- Координаты видят: сам курьер, администратор и заказчик — только пока идёт его доставка.
create policy location_read on courier_locations for select to authenticated using (
  courier_id = (select auth.uid()) or (select private.is_admin())
  or exists (select 1 from orders o where o.courier_id = courier_locations.courier_id and o.client_id = (select auth.uid())
             and o.status in ('assigned','to_pickup','at_pickup','picked_up','to_dropoff','at_dropoff')));

create policy participant on orders for select to authenticated using (
  client_id = (select auth.uid()) or courier_id = (select auth.uid()) or (select private.is_admin()));
create policy participant on order_status_history for select to authenticated using (
  (select private.is_admin()) or exists (select 1 from orders o where o.id = order_id and (select auth.uid()) in (o.client_id, o.courier_id)));
create policy participant on payments for select to authenticated using (
  (select private.is_admin()) or exists (select 1 from orders o where o.id = order_id and (select auth.uid()) in (o.client_id, o.courier_id)));
create policy own_or_admin on courier_notifications for select to authenticated using (courier_id = (select auth.uid()) or (select private.is_admin()));
create policy participant  on reviews    for select to authenticated using ((select auth.uid()) in (author_id, courier_id) or (select private.is_admin()));
create policy own_or_admin on complaints for select to authenticated using (author_id = (select auth.uid()) or (select private.is_admin()));
create policy admin_update on complaints for update to authenticated using ((select private.is_admin()));
create policy admin_read   on audit_log  for select to authenticated using ((select private.is_admin()));
create policy admin_read   on outbox     for select to authenticated using ((select private.is_admin()));
create policy admin_read   on app_settings for select to authenticated using ((select private.is_admin()));
create policy admin_update on app_settings for update to authenticated using ((select private.is_admin()));
-- order_secrets и device_tokens: политик нет, прямой доступ закрыт всем.

-- Свой документ можно перезалить, пока он не проверен: статус при этом сбрасывается.
create function public.submit_document(p_kind text, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_path not like auth.uid()::text || '/%' then raise exception 'bad_path'; end if;
  insert into courier_documents (courier_id, kind, path) values (auth.uid(), p_kind, p_path)
  on conflict (courier_id, kind) do update set path = excluded.path, status = 'pending';
end $$;

-- ───────────── Права на функции: закрыто всё, открыто перечисленное ─────────────
revoke execute on all functions  in schema public, private from public, anon, authenticated;
revoke execute on all procedures in schema public, private from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public;

grant usage on schema private to anon, authenticated, service_role;
grant execute on function private.is_admin() to anon, authenticated;

do $$ declare f text; begin
  foreach f in array array[
    'update_profile','set_photo','register_device','unregister_device','apply_courier','submit_document',
    'courier_go_online','courier_go_offline','courier_update_location','accept_order','decline_order','courier_offers',
    'create_order','cancel_order','retry_search','courier_advance','courier_confirm_code','courier_confirm_cash',
    'courier_release_order','pay_test_sender','order_details','courier_stats','leave_review','file_complaint',
    'admin_stats','admin_set_courier_status','admin_set_blocked','admin_cancel_order'] loop
    execute (select format('grant execute on function %s to authenticated', p.oid::regprocedure)
             from pg_proc p where p.proname = f and p.pronamespace = 'public'::regnamespace);
  end loop;
  foreach f in array array['track_order','pay_test_recipient'] loop
    execute (select format('grant execute on function %s to anon, authenticated', p.oid::regprocedure)
             from pg_proc p where p.proname = f and p.pronamespace = 'public'::regnamespace);
  end loop;
  foreach f in array array['confirm_provider_payment','claim_outbox','finish_outbox'] loop
    execute (select format('grant execute on function %s to service_role', p.oid::regprocedure)
             from pg_proc p where p.proname = f and p.pronamespace = 'public'::regnamespace);
  end loop;
end $$;

-- ───────────── Хранилище ─────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('courier-documents', 'courier-documents', false, 10485760, '{image/jpeg,image/png,image/webp,application/pdf}'),
  ('avatars', 'avatars', true, 10485760, '{image/jpeg,image/png,image/webp}');
create policy tasy_upload_own on storage.objects for insert to authenticated with check (
  bucket_id in ('courier-documents', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy tasy_read_own_or_admin on storage.objects for select to authenticated using (
  bucket_id in ('courier-documents', 'avatars')
  and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin())));

-- ───────────── Realtime ─────────────
alter publication supabase_realtime add table orders, courier_notifications, courier_locations, payments;

-- ───────────── Расписание ─────────────
select cron.schedule('tasy-matching', '5 seconds', 'call private.matching_tick()');
select cron.schedule('tasy-notify',   '10 seconds', 'select private.kick_notify()');
select cron.schedule('tasy-offline',  '*/5 * * * *', 'select private.offline_stale_couriers()');
select cron.schedule('tasy-cron-log', '17 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '2 days'$$);

-- Часы телефона могут спешить или отставать: приложение сверяет их с сервером.
create function public.server_time() returns timestamptz language sql stable set search_path = '' as $$ select now() $$;
revoke execute on function public.server_time() from public, anon;
grant execute on function public.server_time() to authenticated;
