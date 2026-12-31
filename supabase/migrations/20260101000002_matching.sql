-- TASY GEO MATCHING
-- Порядок блокировок во всех функциях: курьер → заказ. Диспетчер берёт заказ через
-- SKIP LOCKED, поэтому никогда не ждёт и не создаёт взаимных блокировок.
set search_path = public, extensions;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.users where id = auth.uid() and role = 'admin' and not is_blocked)
$$;

create function private.is_active_status(s public.order_status) returns boolean
language sql immutable as $$
  select s in ('assigned','to_pickup','at_pickup','picked_up','to_dropoff','at_dropoff','delivered')
$$;

-- Радиус зависит только от времени с начала поиска, а не от того, как часто работает таймер.
create function private.search_radius(started timestamptz, steps int[], step_seconds int) returns int
language sql stable as $$
  select steps[least(cardinality(steps),
    1 + floor(greatest(0, extract(epoch from now() - started)) / step_seconds)::int)]
$$;

-- Единственное место, где описано, кому можно показать заказ.
-- Без SET search_path и с полными именами: так PostgreSQL встраивает функцию в запрос
-- и для одного курьера проверяет одну строку, а не всех курьеров в радиусе.
create function private.eligible_couriers(p_order uuid, p_radius int)
returns table (courier_id uuid, distance_m int)
language sql stable as $$
  select c.user_id, round(extensions.st_distance(l.location, o.pickup_location))::int
  from public.orders o
  join public.cities ct           on ct.id = o.city_id
  join public.courier_locations l on extensions.st_dwithin(l.location, o.pickup_location, p_radius)
  join public.couriers c          on c.user_id = l.courier_id
  join public.users u             on u.id = c.user_id
  where o.id = p_order
    and c.city_id = o.city_id
    and c.status = 'approved'
    and c.is_online
    and not u.is_blocked
    and c.user_id <> o.client_id
    and l.updated_at > now() - make_interval(secs => ct.location_ttl_s)
    and c.max_weight_kg >= o.weight_kg
    and c.max_size >= o.size
    and not exists (select 1 from public.orders a
                    where a.courier_id = c.user_id
                      and a.status in ('assigned','to_pickup','at_pickup','picked_up','to_dropoff','at_dropoff','delivered'))
    and not exists (select 1 from public.courier_notifications n
                    where n.order_id = o.id and n.courier_id = c.user_id
                      and n.status in ('declined', 'released'))
$$;

-- Push курьеру ставится в очередь ровно вместе с предложением.
create function private.queue_offer_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into outbox (channel, kind, user_id, order_id, title, body)
  select 'push', 'offer', n.courier_id, n.order_id,
         case u.lang when 'kk' then 'Жаңа тапсырыс, ' else 'Новый заказ, ' end || o.total_price || ' ₸',
         case u.lang when 'kk' then 'Жөнелтушіге дейін ' else 'До отправителя ' end
           || case when n.distance_m < 1000 then n.distance_m || ' м'
                   else replace(round(n.distance_m / 1000.0, 1)::text, '.', ',') || ' км' end
           || '. ' || o.pickup_address
  from inserted n join orders o on o.id = n.order_id join users u on u.id = n.courier_id;
  return null;
end $$;
create trigger courier_notifications_push after insert on courier_notifications
  referencing new table as inserted for each statement execute function private.queue_offer_push();

create function private.queue_client_push(p_order uuid, p_kind text, ru text, kk text) returns void
language sql security definer set search_path = public as $$
  insert into outbox (channel, kind, user_id, order_id, title, body)
  select 'push', p_kind, o.client_id, o.id, 'TASY №' || o.number, case u.lang when 'kk' then kk else ru end
  from orders o join users u on u.id = o.client_id where o.id = p_order
$$;

-- Один шаг поиска для заказа. Идемпотентна: можно вызывать сколько угодно раз.
create function private.dispatch_order(p_order uuid) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare o orders; ct cities; r int; n int;
begin
  select * into o from orders where id = p_order and status = 'searching' for update skip locked;
  if not found then return 0; end if;
  select * into ct from cities where id = o.city_id;

  if now() >= o.search_started_at + make_interval(secs => ct.search_timeout_s) then
    update courier_notifications set status = 'expired' where order_id = o.id and status = 'sent';
    update orders set status = 'no_courier' where id = o.id;
    perform private.queue_client_push(o.id, 'no_courier',
      'Свободных курьеров рядом нет. Запустите поиск ещё раз.',
      'Жақын жерде бос курьер жоқ. Іздеуді қайта бастаңыз.');
    return 0;
  end if;

  r := private.search_radius(o.search_started_at, ct.radius_steps_m, ct.step_seconds);
  if r is distinct from o.search_radius_m then
    update orders set search_radius_m = r where id = o.id;
  end if;

  insert into courier_notifications (order_id, courier_id, round, radius_m, distance_m)
  select o.id, e.courier_id, o.search_round, r, e.distance_m
  from private.eligible_couriers(o.id, r) e
  order by e.distance_m
  on conflict (order_id, courier_id, round) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Курьер появился или переместился: сразу предложить открытые заказы, не дожидаясь таймера.
create function private.offer_orders_to_courier(p_courier uuid) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  with open_orders as (
    select o.id, o.search_round,
           private.search_radius(o.search_started_at, ct.radius_steps_m, ct.step_seconds) as r
    from courier_locations l
    join couriers c on c.user_id = l.courier_id and c.is_online and c.status = 'approved'
    join cities ct  on ct.id = c.city_id
    join orders o   on o.city_id = c.city_id and o.status = 'searching'
                   and st_dwithin(o.pickup_location, l.location,
                         private.search_radius(o.search_started_at, ct.radius_steps_m, ct.step_seconds))
    where l.courier_id = p_courier
      and now() < o.search_started_at + make_interval(secs => ct.search_timeout_s)
      and not exists (select 1 from courier_notifications x
                      where x.order_id = o.id and x.courier_id = p_courier and x.round = o.search_round)
    for share of o skip locked
  )
  insert into courier_notifications (order_id, courier_id, round, radius_m, distance_m)
  select oo.id, e.courier_id, oo.search_round, oo.r, e.distance_m
  from open_orders oo
  cross join lateral private.eligible_couriers(oo.id, oo.r) e
  where e.courier_id = p_courier
  on conflict (order_id, courier_id, round) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Таймер поиска. Процедура фиксирует каждый заказ отдельно, чтобы не держать блокировки
-- на остальных и чтобы ошибка в одном заказе не остановила поиск по другим.
create procedure private.matching_tick() language plpgsql as $$
declare v_id uuid; ids uuid[];
begin
  if not pg_try_advisory_lock(750750) then return; end if;
  select coalesce(array_agg(id order by search_started_at), '{}') into ids
    from public.orders where status = 'searching';
  foreach v_id in array ids loop
    begin
      perform private.dispatch_order(v_id);
    exception when others then
      raise warning 'matching_tick: заказ %: %', v_id, sqlerrm;
    end;
    commit;
  end loop;
  perform pg_advisory_unlock(750750);
end $$;

-- Курьер закрыл приложение и забыл уйти с линии.
create function private.offline_stale_couriers() returns void
language sql security definer set search_path = public as $$
  update couriers c set is_online = false, online_since = null
  where c.is_online
    and not exists (select 1 from courier_locations l
                    where l.courier_id = c.user_id and l.updated_at > now() - interval '30 minutes')
    and coalesce(c.online_since, '-infinity') < now() - interval '30 minutes'
    and not exists (select 1 from orders o where o.courier_id = c.user_id and private.is_active_status(o.status))
$$;

-- ───────────── API курьера ─────────────
create function private.save_location(p_uid uuid, p_lat float8, p_lng float8, p_accuracy real, p_heading real, p_recorded_at timestamptz)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare ts timestamptz := least(coalesce(p_recorded_at, now()), now());
begin
  if p_lat is null or p_lng is null or not (p_lat between -90 and 90 and p_lng between -180 and 180) then
    raise exception 'bad_location';
  end if;
  -- Устройство прислало кэшированную точку, снятую давно: она не говорит, где курьер сейчас.
  if ts < now() - interval '2 minutes' then return false; end if;
  insert into courier_locations as l (courier_id, lat, lng, accuracy_m, heading, recorded_at)
  values (p_uid, p_lat, p_lng, p_accuracy, p_heading, ts)
  on conflict (courier_id) do update
    set lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m,
        heading = excluded.heading, recorded_at = excluded.recorded_at, updated_at = now()
    where excluded.recorded_at >= l.recorded_at;     -- запоздавший пакет не откатывает позицию
  return found;
end $$;

create function public.courier_go_online(p_lat float8, p_lng float8, p_accuracy real default null, p_recorded_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare c couriers; cap int; online int;
begin
  select * into c from couriers where user_id = auth.uid() for no key update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_courier'); end if;
  if c.status <> 'approved' or exists (select 1 from users where id = c.user_id and is_blocked) then
    return jsonb_build_object('ok', false, 'reason', 'not_approved');
  end if;
  if not c.is_online then
    select max_online_couriers into cap from cities where id = c.city_id for no key update;
    if cap is not null then
      select count(*) into online from couriers where city_id = c.city_id and is_online;
      if online >= cap then return jsonb_build_object('ok', false, 'reason', 'city_full'); end if;
    end if;
  end if;
  if not private.save_location(c.user_id, p_lat, p_lng, p_accuracy, null, p_recorded_at) then
    return jsonb_build_object('ok', false, 'reason', 'stale_location');
  end if;
  update couriers set is_online = true, online_since = coalesce(online_since, now()) where user_id = c.user_id;
  perform private.offer_orders_to_courier(c.user_id);
  return jsonb_build_object('ok', true);
end $$;

create function public.courier_go_offline() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from couriers where user_id = auth.uid() for no key update;
  if exists (select 1 from orders where courier_id = auth.uid() and private.is_active_status(status)) then
    return jsonb_build_object('ok', false, 'reason', 'has_active_order');
  end if;
  update couriers set is_online = false, online_since = null where user_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

create function public.courier_update_location(p_lat float8, p_lng float8, p_accuracy real default null, p_heading real default null, p_recorded_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c couriers; saved boolean;
begin
  select * into c from couriers where user_id = auth.uid();
  if not found then raise exception 'not_courier'; end if;
  if not c.is_online then return jsonb_build_object('ok', false, 'reason', 'offline'); end if;
  saved := private.save_location(c.user_id, p_lat, p_lng, p_accuracy, p_heading, p_recorded_at);
  if saved then perform private.offer_orders_to_courier(c.user_id); end if;
  return jsonb_build_object('ok', true, 'saved', saved);
end $$;

-- Атомарное принятие: заказ получает ровно один курьер.
create function public.accept_order(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := auth.uid(); c couriers; o orders; ct cities;
begin
  -- Блокировка строки курьера: два его параллельных «Принять» выполняются по очереди.
  select * into c from couriers where user_id = uid for no key update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_courier'); end if;

  -- Блокировка строки заказа: из нескольких курьеров дальше проходит первый, остальные ждут
  -- и видят уже изменённый статус.
  select * into o from orders where id = p_order for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;

  -- Повтор запроса после обрыва связи не должен выглядеть как проигрыш.
  if o.courier_id = uid and private.is_active_status(o.status) then
    return jsonb_build_object('ok', true, 'order_id', o.id);
  end if;
  if o.status <> 'searching' then
    return jsonb_build_object('ok', false, 'reason', case
      when o.status = 'cancelled' then 'cancelled'
      when o.status = 'no_courier' then 'expired'
      else 'taken' end);
  end if;
  if exists (select 1 from orders a where a.courier_id = uid and private.is_active_status(a.status)) then
    return jsonb_build_object('ok', false, 'reason', 'busy');
  end if;
  if not exists (select 1 from courier_notifications n
                 where n.order_id = o.id and n.courier_id = uid and n.round = o.search_round and n.status = 'sent') then
    return jsonb_build_object('ok', false, 'reason', 'not_offered');
  end if;
  select * into ct from cities where id = o.city_id;
  if now() >= o.search_started_at + make_interval(secs => ct.search_timeout_s) then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;
  if not exists (select 1 from private.eligible_couriers(o.id,
                   private.search_radius(o.search_started_at, ct.radius_steps_m, ct.step_seconds)) e
                 where e.courier_id = uid) then
    return jsonb_build_object('ok', false, 'reason', 'not_eligible');
  end if;

  update orders set status = 'assigned', courier_id = uid, assigned_at = now() where id = o.id;
  update courier_notifications
     set status = case when courier_id = uid then 'accepted' else 'taken' end::offer_status, responded_at = now()
   where order_id = o.id and round = o.search_round and status = 'sent';
  return jsonb_build_object('ok', true, 'order_id', o.id);
end $$;

create function public.decline_order(p_order uuid) returns void
language sql security definer set search_path = public as $$
  update courier_notifications set status = 'declined', responded_at = now()
  where order_id = p_order and courier_id = auth.uid() and status = 'sent'
$$;

-- Предложения, которые курьер может принять прямо сейчас. Имя и телефон получателя не раскрываются.
create function public.courier_offers() returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(x order by x.distance_m), '[]') from (
    select o.id as order_id, o.number, o.pickup_address, o.pickup_lat, o.pickup_lng,
           o.dropoff_address, o.dropoff_lat, o.dropoff_lng, o.parcel_type, o.weight_kg, o.size, o.comment,
           o.total_price, o.total_price - o.platform_fee as earning, n.created_at,
           e.distance_m,
           round(st_distance(o.pickup_location, o.dropoff_location) * 1.35)::int as route_m
    from courier_notifications n
    join orders o  on o.id = n.order_id and o.status = 'searching' and o.search_round = n.round
    join cities ct on ct.id = o.city_id and now() < o.search_started_at + make_interval(secs => ct.search_timeout_s)
    cross join lateral private.eligible_couriers(o.id,
        private.search_radius(o.search_started_at, ct.radius_steps_m, ct.step_seconds)) e
    where n.courier_id = auth.uid() and n.status = 'sent' and e.courier_id = n.courier_id
  ) x
$$;
