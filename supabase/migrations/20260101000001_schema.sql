-- TASY: схема данных
create extension if not exists postgis  with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron;
create extension if not exists pg_net   with schema extensions;

-- Внутренние функции: схема не публикуется через API.
create schema if not exists private;
revoke all on schema private from public;

set search_path = public, extensions;

create type user_role       as enum ('client', 'courier', 'admin');
create type courier_status  as enum ('pending', 'approved', 'rejected', 'suspended');
create type transport_type  as enum ('foot', 'bicycle', 'moto', 'car');
create type parcel_type     as enum ('documents', 'package', 'box', 'clothes', 'food', 'other');
create type parcel_size     as enum ('s', 'm', 'l');               -- порядок важен: s < m < l
create type tariff_kind     as enum ('standard', 'oversized', 'intercity');
create type order_status    as enum (
  'new', 'searching', 'assigned', 'to_pickup', 'at_pickup', 'picked_up',
  'to_dropoff', 'at_dropoff', 'delivered', 'completed',
  'cancelled', 'no_courier');
create type offer_status    as enum ('sent', 'accepted', 'declined', 'taken', 'released', 'expired', 'cancelled');
create type payment_party   as enum ('sender', 'recipient');
create type payment_status  as enum ('pending', 'paid', 'refunded', 'cancelled');
create type document_status as enum ('pending', 'approved', 'rejected');
create type complaint_status as enum ('open', 'in_progress', 'resolved');

-- ───────────── Города и тарифы ─────────────
create table cities (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null unique,
  name_ru               text not null,
  name_kk               text not null,
  lat                   double precision not null,
  lng                   double precision not null,
  center                geography(Point, 4326) generated always as
                          (st_setsrid(st_makepoint(lng, lat), 4326)::geography) stored,
  service_radius_m      int  not null default 35000 check (service_radius_m between 1000 and 200000),
  is_active             boolean not null default false,
  -- GEO MATCHING: независимые настройки каждого города
  radius_steps_m        int[] not null default '{2000,3000,5000}',
  step_seconds          int  not null default 60  check (step_seconds between 5 and 3600),
  search_timeout_s      int  not null default 600 check (search_timeout_s between 10 and 86400),
  location_ttl_s        int  not null default 300 check (location_ttl_s between 15 and 3600),
  max_online_couriers   int  check (max_online_couriers > 0),        -- null = без ограничения
  parcel_types          parcel_type[] not null default enum_range(null::parcel_type),
  created_at            timestamptz not null default now(),
  constraint radius_steps_valid check (
    cardinality(radius_steps_m) between 1 and 10 and 100 <= all (radius_steps_m) and 100000 >= all (radius_steps_m)),
  constraint timeout_covers_steps check (search_timeout_s >= step_seconds * (cardinality(radius_steps_m) - 1))
);

create table tariffs (
  id               uuid primary key default gen_random_uuid(),
  city_id          uuid not null references cities on delete cascade,
  kind             tariff_kind not null default 'standard',
  name             text not null,
  sender_price     int not null check (sender_price >= 0),
  recipient_price  int not null check (recipient_price >= 0),
  total_price      int generated always as (sender_price + recipient_price) stored,
  platform_fee     int not null default 0 check (platform_fee >= 0),
  max_weight_kg    numeric(6,2) not null default 20 check (max_weight_kg > 0),
  max_size         parcel_size not null default 'l',
  is_active        boolean not null default false,
  created_at       timestamptz not null default now(),
  constraint fee_not_above_total check (platform_fee <= sender_price + recipient_price)
);
create unique index tariffs_one_active on tariffs (city_id, kind) where is_active;

-- ───────────── Пользователи и курьеры ─────────────
create table users (
  id          uuid primary key references auth.users on delete cascade,
  role        user_role not null default 'client',
  full_name   text not null default '' check (length(full_name) <= 120),
  phone       text check (phone ~ '^\+7\d{10}$'),
  photo_url   text,
  lang        text not null default 'ru' check (lang in ('ru', 'kk')),
  city_id     uuid references cities,
  is_blocked  boolean not null default false,
  created_at  timestamptz not null default now()
);

create table couriers (
  user_id        uuid primary key references users on delete cascade,
  city_id        uuid not null references cities,
  status         courier_status not null default 'pending',
  status_reason  text,
  transport      transport_type not null,
  max_weight_kg  numeric(6,2) not null,
  max_size       parcel_size not null,
  is_online      boolean not null default false,
  online_since   timestamptz,
  rating         numeric(3,2),          -- null, пока нет отзывов
  reviews_count  int not null default 0,
  created_at     timestamptz not null default now()
);
create index couriers_available on couriers (city_id) where is_online and status = 'approved';

create table courier_documents (
  id          uuid primary key default gen_random_uuid(),
  courier_id  uuid not null references couriers on delete cascade,
  kind        text not null check (kind in ('id_card', 'selfie', 'driver_license')),
  path        text not null,
  status      document_status not null default 'pending',
  created_at  timestamptz not null default now(),
  unique (courier_id, kind)
);

-- Только последняя точка каждого курьера.
create table courier_locations (
  courier_id   uuid primary key references couriers on delete cascade,
  lat          double precision not null check (lat between -90 and 90),
  lng          double precision not null check (lng between -180 and 180),
  location     geography(Point, 4326) generated always as
                 (st_setsrid(st_makepoint(lng, lat), 4326)::geography) stored,
  accuracy_m   real,
  heading      real,
  recorded_at  timestamptz not null,                 -- когда измерено устройством
  updated_at   timestamptz not null default now()    -- когда получено сервером
);
create index courier_locations_gix on courier_locations using gist (location);

-- ───────────── Заказы ─────────────
create table orders (
  id                 uuid primary key default gen_random_uuid(),
  number             bigint generated always as identity (start 1001) unique,
  idempotency_key    uuid not null,
  client_id          uuid not null references users,
  courier_id         uuid references couriers,
  city_id            uuid not null references cities,
  tariff_id          uuid not null references tariffs,
  status             order_status not null default 'new',

  pickup_address     text not null check (length(pickup_address) between 3 and 300),
  pickup_lat         double precision not null,
  pickup_lng         double precision not null,
  pickup_location    geography(Point, 4326) generated always as
                       (st_setsrid(st_makepoint(pickup_lng, pickup_lat), 4326)::geography) stored,
  dropoff_address    text not null check (length(dropoff_address) between 3 and 300),
  dropoff_lat        double precision not null,
  dropoff_lng        double precision not null,
  dropoff_location   geography(Point, 4326) generated always as
                       (st_setsrid(st_makepoint(dropoff_lng, dropoff_lat), 4326)::geography) stored,

  recipient_name     text not null check (length(recipient_name) between 2 and 120),
  recipient_phone    text not null check (recipient_phone ~ '^\+7\d{10}$'),
  parcel_type        parcel_type not null,
  weight_kg          numeric(6,2) not null check (weight_kg > 0),
  size               parcel_size not null,
  comment            text not null default '' check (length(comment) <= 500),

  -- Цена фиксируется в момент создания и больше не меняется.
  sender_price       int not null,
  recipient_price    int not null,
  total_price        int generated always as (sender_price + recipient_price) stored,
  platform_fee       int not null,

  search_round       int not null default 1,
  search_started_at  timestamptz,
  search_radius_m    int,

  created_at         timestamptz not null default now(),
  assigned_at        timestamptz,
  picked_up_at       timestamptz,
  completed_at       timestamptz,
  cancelled_at       timestamptz,
  cancel_reason      text,
  updated_at         timestamptz not null default now(),

  unique (client_id, idempotency_key),
  constraint courier_matches_status check (
    case when status in ('new', 'searching', 'no_courier') then courier_id is null
         when status = 'cancelled' then true
         else courier_id is not null end)
);
create index orders_client  on orders (client_id, created_at desc);
create index orders_courier on orders (courier_id, created_at desc);
create index orders_created on orders (created_at desc);
create index orders_searching on orders (city_id, search_started_at) where status = 'searching';
-- Гарантия уровня БД: у курьера не больше одного активного заказа.
create unique index orders_one_active_per_courier on orders (courier_id)
  where status in ('assigned', 'to_pickup', 'at_pickup', 'picked_up', 'to_dropoff', 'at_dropoff', 'delivered');

-- Секреты отдельно от orders: курьер читает заказ, но не должен видеть коды и ссылку получателя.
create table order_secrets (
  order_id        uuid primary key references orders on delete cascade,
  tracking_token  text not null unique default encode(gen_random_bytes(16), 'hex'),
  pickup_code     text not null,
  delivery_code   text not null,
  failed_attempts int not null default 0,
  locked_until    timestamptz
);

create table order_status_history (
  id           bigint generated always as identity primary key,
  order_id     uuid not null references orders on delete cascade,
  from_status  order_status,
  status       order_status not null,
  actor_id     uuid,                 -- null = система
  courier_lat  double precision,     -- где был курьер в момент смены статуса (для споров)
  courier_lng  double precision,
  created_at   timestamptz not null default clock_timestamp()
);
create index order_status_history_order on order_status_history (order_id, id);

create table courier_notifications (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references orders on delete cascade,
  courier_id    uuid not null references couriers on delete cascade,
  round         int not null,
  radius_m      int not null,
  distance_m    int not null,
  status        offer_status not null default 'sent',
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  -- Одному курьеру — не больше одного уведомления за один поиск.
  unique (order_id, courier_id, round)
);
create index courier_notifications_open on courier_notifications (courier_id) where status = 'sent';

create table payments (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references orders on delete cascade,
  party         payment_party not null,
  amount        int not null check (amount >= 0),
  status        payment_status not null default 'pending',
  provider      text check (provider in ('test', 'cash', 'kaspi', 'halyk', 'freedom')),
  provider_ref  text,
  paid_at       timestamptz,
  created_at    timestamptz not null default now(),
  unique (order_id, party),
  unique (provider, provider_ref)
);

create table reviews (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null unique references orders on delete cascade,
  author_id   uuid not null references users,
  courier_id  uuid not null references couriers,
  rating      int not null check (rating between 1 and 5),
  comment     text not null default '' check (length(comment) <= 500),
  created_at  timestamptz not null default now()
);

create table complaints (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders on delete cascade,
  author_id   uuid not null references users,
  text        text not null check (length(text) between 5 and 2000),
  status      complaint_status not null default 'open',
  resolution  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ───────────── Служебные таблицы ─────────────
create table device_tokens (
  token       text primary key,
  user_id     uuid not null references users on delete cascade,
  updated_at  timestamptz not null default now()
);
create index device_tokens_user on device_tokens (user_id);

-- Очередь внешних сообщений (push и SMS). Отправляет Edge Function `notify`.
create table outbox (
  id          bigint generated always as identity primary key,
  channel     text not null check (channel in ('push', 'sms')),
  kind        text not null,
  user_id     uuid references users on delete cascade,
  phone       text,
  order_id    uuid references orders on delete cascade,
  title       text not null default '',
  body        text not null,
  status      text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts    int not null default 0,
  last_error  text,
  created_at  timestamptz not null default now(),
  claimed_at  timestamptz
);
create index outbox_pending on outbox (id) where status in ('pending', 'sending');

create table app_settings (
  id                  boolean primary key default true check (id),
  payments_test_mode  boolean not null default true,
  public_url          text not null default 'http://localhost:5173'
);
insert into app_settings default values;

create table audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  entity      text not null,
  entity_id   text,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_log_created on audit_log (created_at desc);

-- ───────────── Справочник ─────────────
insert into cities (slug, name_ru, name_kk, lat, lng, is_active) values
  ('almaty',   'Алматы',  'Алматы',  43.238949, 76.889709, true),
  ('astana',   'Астана',  'Астана',  51.128207, 71.430411, false),
  ('shymkent', 'Шымкент', 'Шымкент', 42.341700, 69.590100, false);
insert into tariffs (city_id, kind, name, sender_price, recipient_price, is_active)
  select id, 'standard', 'Стандартная доставка', 750, 750, true from cities;
