-- Заказы: создание, статусы, коды, оплата, отслеживание
set search_path = public, extensions;

create function private.random_code() returns text
language sql volatile set search_path = extensions, public as $$
  select lpad((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint % 10000)::text, 4, '0')
$$;

create function private.normalize_phone(p text) returns text
language sql immutable as $$
  select case when d ~ '^[78]\d{10}$' then '+7' || substr(d, 2)
              when d ~ '^7\d{9}$'     then '+7' || d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) s
$$;

-- Оценка по прямой с поправкой на дорогу. Точное время даст Google Routes, когда появится ключ.
create function private.eta_minutes(p_distance_m float8, t transport_type) returns int
language sql immutable set search_path = public as $$
  select greatest(1, ceil(p_distance_m * 1.35 / 1000 /
    case t when 'foot' then 5 when 'bicycle' then 14 when 'moto' then 25 else 22 end * 60))::int
$$;

-- ───────────── Профиль при регистрации ─────────────
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into users (id, full_name, phone, lang, city_id) values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    private.normalize_phone(new.raw_user_meta_data ->> 'phone'),
    case when new.raw_user_meta_data ->> 'lang' = 'kk' then 'kk' else 'ru' end,
    (select id from cities where is_active order by created_at, slug limit 1));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function public.update_profile(p_full_name text, p_phone text, p_lang text, p_city uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ph text := private.normalize_phone(p_phone);
begin
  if ph is null then raise exception 'bad_phone'; end if;
  if length(trim(p_full_name)) < 2 then raise exception 'bad_name'; end if;
  if not exists (select 1 from cities where id = p_city and is_active) then raise exception 'bad_city'; end if;
  update users set full_name = trim(p_full_name), phone = ph, lang = p_lang, city_id = p_city where id = auth.uid();
end $$;

create function public.set_photo(p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- Только собственный файл из хранилища, а не произвольная ссылка.
  if p_url !~ ('/storage/v1/object/public/avatars/' || auth.uid() || '/[A-Za-z0-9._-]+$') then
    raise exception 'bad_photo';
  end if;
  update users set photo_url = p_url where id = auth.uid();
end $$;

create function public.register_device(p_token text) returns void
language sql security definer set search_path = public as $$
  insert into device_tokens (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now()
$$;

create function public.unregister_device(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from device_tokens where token = p_token and user_id = auth.uid()
$$;

create function public.apply_courier(p_transport transport_type, p_city uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u users;
begin
  select * into u from users where id = auth.uid() for update;
  if u.is_blocked then raise exception 'blocked'; end if;
  if u.role = 'admin' then raise exception 'admin_cannot_be_courier'; end if;
  if u.phone is null or u.full_name = '' then raise exception 'profile_incomplete'; end if;
  if not exists (select 1 from cities where id = p_city and is_active) then raise exception 'bad_city'; end if;
  insert into couriers (user_id, city_id, transport, max_weight_kg, max_size)
  values (u.id, p_city, p_transport,
          case p_transport when 'foot' then 7 when 'bicycle' then 12 when 'moto' then 20 else 50 end,
          case p_transport when 'foot' then 'm' when 'bicycle' then 'm' when 'moto' then 'm' else 'l' end::parcel_size)
  on conflict (user_id) do update
    set city_id = excluded.city_id, transport = excluded.transport, max_weight_kg = excluded.max_weight_kg,
        max_size = excluded.max_size, status = 'pending', status_reason = null
    where couriers.status in ('pending', 'rejected');
  if not found then raise exception 'already_courier'; end if;
  update users set role = 'courier' where id = u.id;
end $$;

-- ───────────── Журнал статусов ─────────────
create function private.log_order_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.status = old.status then return new; end if;
  end if;
  insert into order_status_history (order_id, from_status, status, actor_id, courier_lat, courier_lng)
  select new.id, case when tg_op = 'UPDATE' then old.status end, new.status, auth.uid(), l.lat, l.lng
  from (select 1) one left join courier_locations l on l.courier_id = new.courier_id;
  return new;
end $$;
create trigger orders_log_status after insert or update of status on orders
  for each row execute function private.log_order_status();

create function private.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger orders_touch before update on orders for each row execute function private.touch_updated_at();
create trigger complaints_touch before update on complaints for each row execute function private.touch_updated_at();

-- Уведомления заказчику и SMS получателю.
create function private.notify_order_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = old.status then return new; end if;
  case new.status
    when 'assigned' then
      perform private.queue_client_push(new.id, 'status', 'Курьер найден', 'Курьер табылды');
      if not exists (select 1 from outbox where order_id = new.id and channel = 'sms') then
        insert into outbox (channel, kind, phone, order_id, body)
        select 'sms', 'tracking', new.recipient_phone, new.id,
               'TASY: вам везут посылку. Отследить и оплатить ' || new.recipient_price || ' тг: '
               || a.public_url || '/t/' || s.tracking_token
        from order_secrets s, app_settings a where s.order_id = new.id;
      end if;
    when 'at_pickup'  then perform private.queue_client_push(new.id, 'status', 'Курьер на месте. Передайте посылку и назовите код', 'Курьер келді. Сәлемдемені беріп, кодты айтыңыз');
    when 'picked_up'  then perform private.queue_client_push(new.id, 'status', 'Курьер забрал посылку', 'Курьер сәлемдемені алды');
    when 'at_dropoff' then perform private.queue_client_push(new.id, 'status', 'Курьер у получателя', 'Курьер алушының жанында');
    when 'completed'  then perform private.queue_client_push(new.id, 'status', 'Посылка доставлена. Оцените курьера', 'Сәлемдеме жеткізілді. Курьерді бағалаңыз');
    else null;
  end case;
  return new;
end $$;
create trigger orders_notify_status after update of status on orders
  for each row execute function private.notify_order_status();

-- ───────────── API заказчика ─────────────
create function public.create_order(
  p_idempotency_key uuid, p_city uuid,
  p_pickup_address text, p_pickup_lat float8, p_pickup_lng float8,
  p_dropoff_address text, p_dropoff_lat float8, p_dropoff_lng float8,
  p_recipient_name text, p_recipient_phone text,
  p_parcel_type parcel_type, p_weight_kg numeric, p_size parcel_size, p_comment text default '')
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := auth.uid(); u users; ct cities; t tariffs; ph text; v_id uuid;
begin
  select * into u from users where id = uid for no key update;   -- параллельные повторы идут по очереди
  if not found then raise exception 'not_authenticated'; end if;
  select id into v_id from orders where client_id = uid and idempotency_key = p_idempotency_key;
  if found then return v_id; end if;

  if u.is_blocked then raise exception 'blocked'; end if;
  if u.phone is null then raise exception 'profile_incomplete'; end if;
  select * into ct from cities where id = p_city and is_active;
  if not found then raise exception 'bad_city'; end if;
  select * into t from tariffs where city_id = ct.id and kind = 'standard' and is_active;
  if not found then raise exception 'no_tariff'; end if;
  if not st_dwithin(ct.center, st_setsrid(st_makepoint(p_pickup_lng, p_pickup_lat), 4326)::geography, ct.service_radius_m)
     or not st_dwithin(ct.center, st_setsrid(st_makepoint(p_dropoff_lng, p_dropoff_lat), 4326)::geography, ct.service_radius_m)
  then raise exception 'out_of_city'; end if;
  if not p_parcel_type = any (ct.parcel_types) then raise exception 'parcel_type_unavailable'; end if;
  if p_weight_kg > t.max_weight_kg or p_size > t.max_size then raise exception 'too_big'; end if;
  ph := private.normalize_phone(p_recipient_phone);
  if ph is null then raise exception 'bad_phone'; end if;

  insert into orders (idempotency_key, client_id, city_id, tariff_id,
    pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng,
    recipient_name, recipient_phone, parcel_type, weight_kg, size, comment,
    sender_price, recipient_price, platform_fee)
  values (p_idempotency_key, uid, ct.id, t.id,
    trim(p_pickup_address), p_pickup_lat, p_pickup_lng, trim(p_dropoff_address), p_dropoff_lat, p_dropoff_lng,
    trim(p_recipient_name), ph, p_parcel_type, p_weight_kg, p_size, coalesce(trim(p_comment), ''),
    t.sender_price, t.recipient_price, t.platform_fee)
  returning id into v_id;
  insert into order_secrets (order_id, pickup_code, delivery_code) values (v_id, private.random_code(), private.random_code());
  insert into payments (order_id, party, amount) values (v_id, 'sender', t.sender_price), (v_id, 'recipient', t.recipient_price);

  update orders set status = 'searching', search_started_at = now() where id = v_id;
  perform private.dispatch_order(v_id);
  return v_id;
end $$;

create function private.close_order(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update orders set status = 'cancelled', cancelled_at = now(), cancel_reason = left(p_reason, 300) where id = p_order;
  update courier_notifications set status = 'cancelled', responded_at = now() where order_id = p_order and status = 'sent';
  -- Возврат реальных платежей выполняет провайдер; здесь меняется учёт.
  update payments set status = case status when 'paid' then 'refunded' else 'cancelled' end::payment_status
   where order_id = p_order and status in ('paid', 'pending');
end $$;

create function public.cancel_order(p_order uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order and client_id = auth.uid() for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if o.status not in ('new', 'searching', 'no_courier', 'assigned', 'to_pickup', 'at_pickup') then
    return jsonb_build_object('ok', false, 'reason', 'too_late');
  end if;
  perform private.close_order(o.id, p_reason);
  if o.courier_id is not null then
    insert into outbox (channel, kind, user_id, order_id, title, body)
    select 'push', 'cancelled', o.courier_id, o.id, 'TASY №' || o.number,
           case lang when 'kk' then 'Жөнелтуші тапсырыстан бас тартты' else 'Отправитель отменил заказ' end
    from users where id = o.courier_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create function private.restart_search(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update courier_notifications set status = 'expired' where order_id = p_order and status = 'sent';
  update orders set status = 'searching', courier_id = null, assigned_at = null,
         search_round = search_round + 1, search_started_at = now(), search_radius_m = null
   where id = p_order;
  perform private.dispatch_order(p_order);
end $$;

create function public.retry_search(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from orders where id = p_order and client_id = auth.uid() and status = 'no_courier' for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  perform private.restart_search(p_order);
  return jsonb_build_object('ok', true);
end $$;

-- ───────────── Доставка: действия курьера ─────────────
create function public.courier_advance(p_order uuid, p_to order_status) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order and courier_id = auth.uid() for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if o.status = p_to then return jsonb_build_object('ok', true); end if;
  if (o.status, p_to) not in (('assigned', 'to_pickup'), ('to_pickup', 'at_pickup'),
                              ('picked_up', 'to_dropoff'), ('to_dropoff', 'at_dropoff')) then
    return jsonb_build_object('ok', false, 'reason', 'bad_transition');
  end if;
  update orders set status = p_to where id = o.id;
  return jsonb_build_object('ok', true);
end $$;

-- Одноразовые коды. Ответ возвращается значением, а не исключением:
-- исключение откатило бы счётчик неверных попыток.
create function public.courier_confirm_code(p_order uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; s order_secrets; at_pickup boolean; expected text;
begin
  select * into o from orders where id = p_order and courier_id = auth.uid() for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if o.status not in ('at_pickup', 'at_dropoff') then
    return jsonb_build_object('ok', false, 'reason', 'bad_transition');
  end if;
  at_pickup := o.status = 'at_pickup';
  if not exists (select 1 from payments where order_id = o.id and status = 'paid'
                 and party = case when at_pickup then 'sender' else 'recipient' end::payment_party) then
    return jsonb_build_object('ok', false, 'reason', 'not_paid');
  end if;
  select * into s from order_secrets where order_id = o.id for update;
  if s.locked_until > now() then return jsonb_build_object('ok', false, 'reason', 'locked'); end if;
  expected := case when at_pickup then s.pickup_code else s.delivery_code end;
  if p_code is distinct from expected then
    update order_secrets set
      failed_attempts = case when failed_attempts >= 4 then 0 else failed_attempts + 1 end,
      locked_until    = case when failed_attempts >= 4 then now() + interval '10 minutes' end
    where order_id = o.id;
    return jsonb_build_object('ok', false, 'reason', case when s.failed_attempts >= 4 then 'locked' else 'wrong_code' end);
  end if;
  update order_secrets set failed_attempts = 0, locked_until = null where order_id = o.id;
  if at_pickup then
    update orders set status = 'picked_up', picked_up_at = now() where id = o.id;
  else
    update orders set status = 'delivered' where id = o.id;
    update orders set status = 'completed', completed_at = now() where id = o.id;
    perform private.offer_orders_to_courier(o.courier_id);   -- снова свободен
  end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.courier_confirm_cash(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order and courier_id = auth.uid() for update;
  if not found or o.status not in ('at_pickup', 'at_dropoff') then
    return jsonb_build_object('ok', false, 'reason', 'bad_transition');
  end if;
  update payments set status = 'paid', provider = 'cash', paid_at = now()
   where order_id = o.id and status = 'pending'
     and party = case o.status when 'at_pickup' then 'sender' else 'recipient' end::payment_party;
  return jsonb_build_object('ok', true);
end $$;

-- Курьер не может выполнить заказ: до получения посылки поиск начинается заново.
create function public.courier_release_order(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  perform 1 from couriers where user_id = auth.uid() for no key update;
  select * into o from orders where id = p_order and courier_id = auth.uid() for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if o.status not in ('assigned', 'to_pickup', 'at_pickup') then
    return jsonb_build_object('ok', false, 'reason', 'too_late');
  end if;
  update courier_notifications set status = 'released', responded_at = now()
   where order_id = o.id and courier_id = o.courier_id and round = o.search_round;
  -- Наличные, взятые этим курьером, он возвращает: следующий примет оплату заново.
  update payments set status = 'pending', provider = null, paid_at = null
   where order_id = o.id and provider = 'cash' and status = 'paid';
  perform private.restart_search(o.id);
  perform private.queue_client_push(o.id, 'status', 'Курьер отказался, ищем другого', 'Курьер бас тартты, басқасын іздеп жатырмыз');
  return jsonb_build_object('ok', true);
end $$;

-- ───────────── Оплата ─────────────
-- Единая точка для вебхуков Kaspi и других провайдеров. Доступна только service_role.
create function public.confirm_provider_payment(p_order uuid, p_party payment_party, p_provider text, p_ref text, p_amount int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p payments;
begin
  if p_provider not in ('kaspi', 'halyk', 'freedom') or coalesce(p_ref, '') = '' then raise exception 'bad_provider'; end if;
  select * into p from payments where order_id = p_order and party = p_party for update;
  if not found then raise exception 'not_found'; end if;
  if p.status = 'paid' and p.provider = p_provider and p.provider_ref = p_ref then
    return jsonb_build_object('ok', true);                       -- повторный вебхук
  end if;
  if p.status <> 'pending' then return jsonb_build_object('ok', false, 'reason', 'not_pending'); end if;
  if p.amount <> p_amount then return jsonb_build_object('ok', false, 'reason', 'amount_mismatch'); end if;
  update payments set status = 'paid', provider = p_provider, provider_ref = p_ref, paid_at = now() where id = p.id;
  return jsonb_build_object('ok', true);
end $$;

create function private.pay_test(p_order uuid, p_party payment_party) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not (select payments_test_mode from app_settings) then
    return jsonb_build_object('ok', false, 'reason', 'test_mode_off');
  end if;
  update payments set status = 'paid', provider = 'test', paid_at = now()
   where order_id = p_order and party = p_party and status = 'pending';
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_pending'); end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.pay_test_sender(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from orders where id = p_order and client_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  return private.pay_test(p_order, 'sender');
end $$;

create function public.pay_test_recipient(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select order_id into v_id from order_secrets where tracking_token = p_token;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  return private.pay_test(v_id, 'recipient');
end $$;

-- ───────────── Чтение ─────────────
create function private.courier_card(p_order uuid) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'name', u.full_name, 'photo_url', u.photo_url, 'transport', c.transport,
    'rating', c.rating, 'reviews_count', c.reviews_count)
    || case when o.status in ('assigned','to_pickup','at_pickup','picked_up','to_dropoff','at_dropoff') and l.lat is not null then
      jsonb_build_object('lat', l.lat, 'lng', l.lng, 'location_at', l.updated_at,
        'distance_m', round(st_distance(l.location, g.target))::int,
        'eta_min', private.eta_minutes(st_distance(l.location, g.target), c.transport))
      else '{}' end
  from orders o join couriers c on c.user_id = o.courier_id join users u on u.id = c.user_id
  left join courier_locations l on l.courier_id = c.user_id
  cross join lateral (select case when o.status in ('assigned','to_pickup','at_pickup')
                      then o.pickup_location else o.dropoff_location end as target) g
  where o.id = p_order
$$;

create function public.order_details(p_order uuid) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare uid uuid := auth.uid(); o orders; is_client boolean; is_staff boolean;
begin
  select * into o from orders where id = p_order;
  is_client := o.client_id = uid;
  is_staff  := private.is_admin();
  if o.id is null or uid is null or not (is_client or is_staff or o.courier_id is not distinct from uid) then return null; end if;
  return (to_jsonb(o) - 'pickup_location' - 'dropoff_location' - 'idempotency_key')
    || jsonb_build_object(
      'route_m', round(st_distance(o.pickup_location, o.dropoff_location) * 1.35)::int,
      'server_time', now(),
      'search', (select jsonb_build_object('radius_steps_m', radius_steps_m, 'step_seconds', step_seconds, 'timeout_s', search_timeout_s) from cities where id = o.city_id),
      'notified', (select count(*) from courier_notifications where order_id = o.id and round = o.search_round),
      'courier', private.courier_card(o.id) || (select jsonb_build_object('phone', phone) from users where id = o.courier_id),
      'client', (select jsonb_build_object('name', full_name, 'phone', phone) from users where id = o.client_id),
      'payments', (select jsonb_object_agg(party, jsonb_build_object('amount', amount, 'status', status, 'provider', provider)) from payments where order_id = o.id),
      'payments_test_mode', (select payments_test_mode from app_settings),
      'history', (select jsonb_agg(jsonb_build_object('status', status, 'at', created_at) order by id) from order_status_history where order_id = o.id),
      'review', (select jsonb_build_object('rating', rating, 'comment', comment) from reviews where order_id = o.id))
    || case when is_client then (select jsonb_build_object('pickup_code', pickup_code, 'tracking_token', tracking_token)
                                 from order_secrets where order_id = o.id) else '{}' end;
end $$;

-- Страница получателя: доступ по секретной ссылке, без регистрации.
create function public.track_order(p_token text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'number', o.number, 'status', o.status, 'parcel_type', o.parcel_type,
    'recipient_name', o.recipient_name, 'dropoff_address', o.dropoff_address,
    'dropoff_lat', o.dropoff_lat, 'dropoff_lng', o.dropoff_lng,
    'sender_name', cu.full_name,
    'amount', p.amount, 'payment_status', p.status, 'payment_provider', p.provider,
    'payments_test_mode', (select payments_test_mode from app_settings),
    -- Код появляется, когда посылка уже у курьера.
    'delivery_code', case when o.status in ('picked_up','to_dropoff','at_dropoff') then s.delivery_code end,
    'courier', case when o.status in ('picked_up','to_dropoff','at_dropoff') then private.courier_card(o.id)
                    else private.courier_card(o.id) - 'lat' - 'lng' - 'distance_m' - 'eta_min' - 'location_at' end)
  from order_secrets s join orders o on o.id = s.order_id join users cu on cu.id = o.client_id
  join payments p on p.order_id = o.id and p.party = 'recipient'
  where s.tracking_token = p_token
    and o.created_at > now() - interval '30 days'
$$;

create function public.courier_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'today',  coalesce(sum(total_price - platform_fee) filter (where completed_at >= date_trunc('day', now(), 'Asia/Almaty')), 0),
    'week',   coalesce(sum(total_price - platform_fee) filter (where completed_at >= now() - interval '7 days'), 0),
    'total',  coalesce(sum(total_price - platform_fee), 0),
    'today_count', count(*) filter (where completed_at >= date_trunc('day', now(), 'Asia/Almaty')),
    'week_count', count(*) filter (where completed_at >= now() - interval '7 days'),
    'count',  count(*))
  from orders where courier_id = auth.uid() and status = 'completed'
$$;

-- ───────────── Отзывы и жалобы ─────────────
create function public.leave_review(p_order uuid, p_rating int, p_comment text default '') returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order and client_id = auth.uid() and status = 'completed';
  if not found then raise exception 'not_found'; end if;
  perform 1 from couriers where user_id = o.courier_id for no key update;
  insert into reviews (order_id, author_id, courier_id, rating, comment)
  values (o.id, auth.uid(), o.courier_id, p_rating, coalesce(p_comment, ''));
  update couriers set (rating, reviews_count) = (select round(avg(rating), 2), count(*) from reviews where courier_id = o.courier_id)
  where user_id = o.courier_id;
end $$;

create function public.file_complaint(p_order uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from orders where id = p_order and auth.uid() in (client_id, courier_id)) then
    raise exception 'not_found';
  end if;
  insert into complaints (order_id, author_id, text) values (p_order, auth.uid(), trim(p_text));
end $$;
