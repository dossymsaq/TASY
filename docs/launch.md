# TASY: запуск пилота

## 0. Прежде чем пускать настоящих людей

Закон РК «О персональных данных и их защите», [статья 12, пункт 2](https://adilet.zan.kz/rus/docs/Z1300000094): персональные данные хранятся в базе, которая находится на территории Казахстана. У supabase.com [нет региона в Казахстане](https://supabase.com/docs/guides/platform/regions), а TASY хранит имена, телефоны, адреса, координаты и удостоверения курьеров.

- **supabase.com** подходит для закрытой проверки на вымышленных данных.
- **Пилот с настоящими людьми**: согласуйте схему с юристом или разверните Supabase на сервере в Казахстане. Он открытый, миграции и приложение те же, но сервер и резервные копии придётся вести самим. `npm run deploy` работает только с supabase.com.

## 1. Запуск на supabase.com

Порядок: сначала сайт, чтобы узнать его адрес, потом база, потом ключи базы в сайт.

### Сайт на Cloudflare Pages

1. Войдите на [dash.cloudflare.com](https://dash.cloudflare.com), откройте **Workers & Pages → Create application → Pages → Connect to Git**. Нужен именно Pages: у Workers другие настройки.
2. Подключите GitHub и дайте доступ только к репозиторию `TASY`.
3. Заполните форму:

   | Поле | Значение |
   |---|---|
   | Project name | `tasy` (если занято — другое; станет адресом `имя.pages.dev`) |
   | Production branch | `claude/vigilant-fermi-eb1jq4` (после слияния — `main`) |
   | Framework preset | None |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory (advanced) | `app` |

4. **Save and Deploy**. Откройте выданный адрес: там будет «Не задан адрес базы». Так и должно быть, сайт работает, базы ещё нет.

Если сборка жалуется на версию Node, добавьте переменную `NODE_VERSION` = `22`.

### База на Supabase

1. Создайте **пустой** проект на [supabase.com](https://supabase.com/dashboard). Регион — Frankfurt или Mumbai: сравните задержку с телефона в Алматы.
2. Создайте [токен доступа](https://supabase.com/dashboard/account/tokens). Он открывает весь аккаунт: никому не пересылайте и отзовите после запуска.
3. `cp .env.deploy.example .env.deploy`, заполните три обязательные строки. `APP_URL` — основной адрес сайта `https://имя.pages.dev`, а не адрес отдельной сборки вида `https://a1b2c3.имя.pages.dev`.
4. `npm ci`, затем `npm run deploy -- --check` (ничего не меняет) и `npm run deploy`. В конце команда напечатает переменные для сайта.

**Без токена и командной строки.** `APP_URL=https://имя.pages.dev npm run deploy -- --sql tasy.sql` собирает всю базу в один файл: вставьте его в SQL Editor пустого проекта и нажмите Run. Затем в кабинете: Authentication → Sign In / Providers → Email → выключить Confirm email (пока нет SMTP); Authentication → URL Configuration → Site URL. Ключ для сайта — Settings → API Keys → Publishable. Push и SMS этот путь не включает, их добавит обычный `npm run deploy`: он продолжит с того же места.

### Соединить

1. Cloudflare: проект → **Settings → Variables and Secrets**, окружение **Production**. Добавьте напечатанные переменные `VITE_…`. Они публичные; токен Supabase сюда вставлять нельзя.
2. **Deployments** → последняя сборка → **Retry deployment**. Без пересборки переменные не подействуют.
3. Откройте сайт с телефона, зарегистрируйтесь, обновите страницу внутри приложения: она должна открыться, а не дать 404.
4. `npm run deploy -- --admin ваша@почта`.

Дальше каждый push в рабочую ветку сам обновляет сайт. Новые миграции базы применяет `npm run deploy`.

Команда применяет миграции, ставит функцию уведомлений, создаёт общий ключ базы и функции, задаёт адрес приложения и правила входа. Потом проверяет живой проект: посторонний не видит чужих данных, подбор курьеров выполняется каждые 5 секунд. Повторный запуск применяет только новое.

**Тариф.** По [ценам Supabase](https://supabase.com/pricing) бесплатный проект засыпает после недели без активности и не имеет резервных копий; одновременных подключений Realtime — [до 200](https://supabase.com/docs/guides/realtime/limits). Для пилота берите Pro, от $25 в месяц: копии за 7 дней.

**Почта.** Встроенная почта Supabase пишет [только участникам команды, 2 письма в час](https://supabase.com/docs/guides/auth/auth-smtp). Поэтому без своего SMTP регистрация идёт без проверки почты, а «Забыли пароль?» не работает.

## 2. Ключи

| Что | Куда | Без ключа |
|---|---|---|
| **2GIS**: сервисы MapGL JS API и Geocoder API, ключ в [Platform Manager](https://platform.2gis.ru) | `VITE_2GIS_KEY` | Включается запасная карта |
| Google Maps, запасная карта (Maps JavaScript API, Geocoding API), ограничить доменом | `VITE_GOOGLE_MAPS_KEY` | Карта OpenStreetMap и поиск адресов Nominatim. Их правила не допускают рабочую нагрузку |
| Firebase: веб-конфигурация и VAPID-ключ | `VITE_FIREBASE_CONFIG`, `VITE_FIREBASE_VAPID_KEY` | Уведомления только в открытом приложении |
| Firebase: сервисный аккаунт (JSON) | `FIREBASE_SERVICE_ACCOUNT` | То же |
| SMS: Mobizon | `MOBIZON_API_KEY` | Отправитель сам пересылает ссылку в WhatsApp |

Порядок карт: 2GIS → Google → OpenStreetMap. Если 2GIS не принял ключ, не загрузился или исчерпан лимит поиска адресов, приложение само переходит к следующему сервису. Ключ карты виден в браузере, поэтому задайте в кабинете ограничения, если они доступны на вашем тарифе. 2GIS берёт плату за успешные запросы поиска: один заказ — это примерно 2–6 запросов.

Все ключи вписываются в `.env.deploy`. Затем снова `npm run deploy`, напечатанные `VITE_…` — в переменные сайта, и пересборка.

**Push без токена, через кабинет Supabase.**

1. SQL Editor → выполните запрос ниже (вместо `ПРОЕКТ` — код проекта из адреса). Он вернёт `NOTIFY_SECRET`; повторный запуск вернёт тот же.
2. Edge Functions → Secrets: `NOTIFY_SECRET` из запроса, `PUBLIC_URL` — адрес сайта, `FIREBASE_SERVICE_ACCOUNT` — содержимое JSON из Firebase → Service accounts → Generate new private key. Это секрет: не в чат, не в Cloudflare, не в git.
3. Edge Functions → Deploy a new function → Via Editor: имя `notify`, код из `supabase/functions/notify/index.ts`. Выключите **Verify JWT**: функцию защищает `NOTIFY_SECRET`.

```sql
do $$ declare v record; i uuid; begin
  for v in select * from (values
    ('notify_url', 'https://ПРОЕКТ.supabase.co/functions/v1/notify'),
    ('notify_secret', coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'notify_secret'), encode(extensions.gen_random_bytes(32), 'hex')))) x(n, s)
  loop
    select id into i from vault.secrets where name = v.n;
    if i is null then perform vault.create_secret(v.s, v.n); else perform vault.update_secret(i, v.s); end if;
  end loop;
end $$;
select decrypted_secret as "NOTIFY_SECRET" from vault.decrypted_secrets where name = 'notify_secret';
```

Перед включением SMS сверьте формат запроса в `supabase/functions/notify/index.ts` с документацией Mobizon: на настоящем ключе он не проверялся.

## 3. Оплата

Сейчас включён тестовый режим: кнопка «Оплатить (тест)» отмечает платёж, деньги не списываются. Наличные курьеру учитываются по-настоящему.

Для Kaspi и других нужны договор, API и описание их вебхука. На стороне базы всё готово: вебхук проверяет подпись провайдера и вызывает `confirm_provider_payment(заказ, сторона, провайдер, номер платежа, сумма)`. Функция сверяет сумму и безопасна при повторах. Когда провайдер подключён, выключите тестовый режим в разделе «Система».

Отмена оплаченного заказа меняет только учёт (`refunded`). Возврат денег нужно добавить вместе с провайдером.

## 4. Решить до пилота

- **Комиссия.** По умолчанию 0 ₸: курьер получает все 1 500 ₸. Меняется в разделе «Тарифы».
- **Расчёты с курьерами.** Наличные остаются у курьера, онлайн-оплата — у платформы. Взаиморасчёты пока не автоматизированы.
- **Посылка не вручена** (получателя нет, отказ). Сейчас такой заказ отменяет администратор, отдельного сценария возврата нет.
- **Документы:** оферта, согласие на обработку персональных данных (в базе лежат удостоверения личности), фискальные чеки.

## 5. Ограничение веб-версии для курьеров

Браузер останавливает GPS, когда телефон заблокирован или приложение свёрнуто. TASY не даёт экрану гаснуть, но свёрнутое приложение через 5 минут перестаёт получать заказы. Для пилота курьер держит TASY открытым на держателе; полностью вопрос решает приложение для Android и iOS с фоновой геолокацией. База и API для него уже готовы.
