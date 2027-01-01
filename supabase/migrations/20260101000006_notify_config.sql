-- Функция notify сама берёт пароль и адрес сайта из базы: в кабинете остаётся один секрет, ключ Firebase.
create or replace function public.notify_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_secret'),
    'url', (select public_url from public.app_settings))
$$;
revoke execute on function public.notify_config() from public, anon, authenticated;
grant execute on function public.notify_config() to service_role;
