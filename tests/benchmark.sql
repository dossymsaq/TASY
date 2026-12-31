-- Скорость поиска: 20 000 курьеров на линии в Алматы и 200 открытых заказов. Всё откатывается.
-- psql "$DB_URL" -f tests/benchmark.sql
\set ON_ERROR_STOP on
\timing off
begin;
set local search_path = public, extensions;
alter table outbox disable trigger outbox_kick;
create temp table ids as select gen_random_uuid() id, i from generate_series(1, 20001) i;
insert into auth.users (id, email, raw_user_meta_data) select id, id || '@bench', '{"full_name":"Bench","phone":"+77010000000"}' from ids;
insert into couriers (user_id, city_id, status, transport, max_weight_kg, max_size, is_online, online_since)
  select ids.id, c.id, 'approved', 'moto', 20, 'm', true, now() from ids, cities c where c.slug = 'almaty' and i <= 20000;
insert into courier_locations (courier_id, lat, lng, recorded_at)
  select id, 43.238949 + (random() - .5) * .25, 76.889709 + (random() - .5) * .35, now() from ids where i <= 20000;
insert into orders (idempotency_key, client_id, city_id, tariff_id, status, pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng,
  recipient_name, recipient_phone, parcel_type, weight_kg, size, sender_price, recipient_price, platform_fee, search_started_at)
  select gen_random_uuid(), ids.id, c.id, t.id, 'searching', 'Абая', 43.238949 + (random() - .5) * .2, 76.889709 + (random() - .5) * .3, 'Достык', 43.24, 76.95,
  'Имя', '+77010000000', 'box', 3, 'm', 750, 750, 0, now() - interval '130 s'
  from ids, cities c join tariffs t on t.city_id = c.id, generate_series(1, 200) where c.slug = 'almaty' and i = 20001;
analyze;
\timing on
\echo '── dispatch: один заказ, радиус 5 км'
select private.dispatch_order(id) as notified from orders where status = 'searching' and client_id = (select id from ids where i = 20001) limit 1;
select e.n as in_2km from (select id from orders where status='searching' order by id limit 1) o, lateral (select count(*) n from private.eligible_couriers(o.id, 2000)) e;
\echo '── одна GPS-точка курьера при 200 открытых заказах'
select private.offer_orders_to_courier(id) as new_offers from ids where i = 10;
select private.offer_orders_to_courier(id) as repeat from ids where i = 10;
rollback;
