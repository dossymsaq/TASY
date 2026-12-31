// Сквозной сценарий в браузере. Нужны: локальный Supabase и `npm run build` в app/ (см. README).
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { sql, service, makeUser, makeCourier, rpc, S, randomUUID, db, until } from './helpers.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

const APP = 'http://localhost:4173', shots = process.env.SHOTS ?? 'tests/screenshots'
mkdirSync(shots, { recursive: true })
const [city] = await sql(`select * from cities where slug='almaty'`)
// После npm run deploy сборка смотрит на рабочую базу: сценарий там запускать нельзя.
if (!readdirSync('app/dist/assets').some((f) => readFileSync('app/dist/assets/' + f).includes(S.API_URL))) throw new Error('app/dist собран не для локальной базы. Уберите app/.env.production.local и выполните npm run build в app')
const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { cwd: 'app', detached: true, stdio: 'ignore' })
const problems = [], P = { lat: 43.2389, lng: 76.9455 }
const north = (m) => ({ latitude: P.lat + m / 111320, longitude: P.lng })
let browser
const stop = async () => {
  await sql(`update cities set step_seconds=$1, search_timeout_s=$2 where id=$3`, [city.step_seconds, city.search_timeout_s, city.id])
  await browser?.close(); try { process.kill(-server.pid) } catch {} ; await db.end()
}
try {
  await sql(`update cities set step_seconds=6, search_timeout_s=60 where id=$1`, [city.id])      // чтобы увидеть расширение радиуса
  await sql(`update couriers set is_online=false where city_id=$1`, [city.id])
  await until(() => fetch(APP).then((r) => r.ok, () => false))
  browser = await chromium.launch()
  const tile = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e9efea"/><path d="M0 70h256M0 190h256M60 0v256M185 0v256" stroke="#fff" stroke-width="9"/><path d="M0 130h256M120 0v256" stroke="#fff" stroke-width="4"/></svg>')
  // Поиск адресов: 2GIS (формат ответа — из документации Geocoder API) и запасной Nominatim.
  const asked = { dgis: 0, osm: 0 }
  let place = { lat: 43.2567, lng: 76.9286 }, dgisCode = 200
  const geocoders = async (ctx) => {
    await ctx.route('https://catalog.api.2gis.com/**', (r) => {
      asked.dgis++
      const q = new URL(r.request().url()).searchParams
      assert.equal(q.get('locale'), 'ru_KZ'); assert.ok(q.get('key') && q.get('lat') && q.get('lon'))
      const items = [{ type: 'street', name: 'Далёкая улица', address_name: 'Далёкая улица', point: { lat: 43.3, lon: 77 } },
        { type: 'building', name: 'улица Абая, 10', address_name: 'улица Абая, 10', point: { lat: place.lat, lon: place.lng } }]
      return r.fulfill({ json: dgisCode === 200 ? { meta: { code: 200 }, result: { items: q.get('q') ? items.slice(1) : items, total: 1 } } : { meta: { code: dgisCode, error: { message: 'limit' } } } })
    })
    await ctx.route('https://nominatim.openstreetmap.org/**', (r) => { asked.osm++; return r.fulfill({ json: r.request().url().includes('/reverse') ? { address: { road: 'улица Кабанбай батыра', house_number: '83' } } : [{ lat: String(place.lat), lon: String(place.lng) }] }) })
  }
  const open = async (name, { geo, user, desktop } = {}) => {
    const ctx = await browser.newContext({ viewport: desktop ? { width: 1360, height: 860 } : { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: geo ? ['geolocation'] : [], geolocation: geo, locale: 'ru-RU' })
    await ctx.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: tile }))
    await geocoders(ctx)
    await ctx.route('https://mapgl.2gis.com/**', (r) => r.abort())      // настоящую карту 2GIS проверяет tests/map-2gis.mjs
    const page = await ctx.newPage(); page.setDefaultTimeout(15000)
    page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`))
    page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`))
    page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Проверка' : undefined))
    await page.goto(APP + '/login')
    if (user) { await page.getByLabel('Эл. почта').fill(user.email); await page.getByLabel('Пароль').fill(user.password); await page.getByRole('button', { name: 'Войти', exact: true }).click(); await page.waitForURL(/client|courier|admin/) }
    return page
  }
  const shot = (p, n) => p.screenshot({ path: `${shots}/${n}.png` })
  const step = (s) => console.log('✔', s)
  const btn = (p, name) => p.getByRole('button', { name })

  // Регистрация заказчика и заявка курьера — через интерфейс; админ и второй курьер готовы заранее.
  const adminUser = await makeUser('Администратор'); await sql(`select private.make_admin($1)`, [adminUser.email])
  const c2User = await makeCourier(city); await sql(`update users set full_name='Данияр Ахметов' where id=$1`, [c2User.id])
  const signUp = async (p, name, phone) => {
    await btn(p, 'Нет аккаунта? Создать').click()
    await p.getByLabel('Имя и фамилия').fill(name); await p.getByLabel('Телефон').fill(phone); await p.getByLabel('Эл. почта').fill(`${randomUUID()}@test.local`); await p.getByLabel('Пароль').fill('password-123')
    await btn(p, 'Создать аккаунт').click(); await p.waitForURL(/client/)
  }
  const [client, c1, c2, admin] = await Promise.all([open('client'), open('c1', { geo: north(800) }), open('c2', { geo: north(2600), user: c2User }), open('admin', { user: adminUser, desktop: true })])
  await shot(client, '01-auth')
  // Главная страница: оба языка, поиск по ссылке, регистрация прямо из формы внизу.
  await Promise.all([[true, 'desktop'], [false, 'phone']].map(async ([desktop, n]) => {
    const p = await open('landing-' + n, { desktop }); await p.goto(APP); await p.getByRole('heading', { level: 1 }).waitFor(); await p.waitForTimeout(2500); await shot(p, '00-landing-' + n)
    assert.match(await p.getByRole('heading', { level: 1 }).innerText(), /750/)
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'главная страница шире экрана: ' + n)
    await btn(p, 'Отправить посылку').click(); await p.getByRole('heading', { name: 'Отправьте первую посылку' }).waitFor(); await p.waitForTimeout(1800); await shot(p, '00-landing-join-' + n)
    if (desktop) {
      await p.getByLabel('Имя и фамилия').fill('Гость Сайта'); await p.getByLabel('Телефон').fill('123'); await p.getByLabel('Эл. почта').fill(`${randomUUID()}@test.local`); await p.getByLabel('Пароль').fill('password-123')
      await btn(p, 'Создать аккаунт').click(); await p.getByText('Введите казахстанский номер').waitFor()
      await p.getByLabel('Телефон').fill('87010000001'); await btn(p, 'Создать аккаунт').click(); await p.waitForURL('**/client'); await p.waitForTimeout(1800); await shot(p, '16-client-desktop')
    } else {
      await p.getByLabel('Ссылка для получателя').fill(APP + '/t/net-takoi?x=1'); await btn(p, 'Найти').click(); await p.waitForURL('**/t/net-takoi'); await p.getByText('Доставка не найдена').waitFor()
      await p.goto(APP); await btn(p, 'Қазақша').click(); await p.getByRole('heading', { name: 'Шарттар' }).waitFor({ state: 'attached' }); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(2300); await shot(p, '00-landing-kk')
      await p.getByRole('link', { name: 'Курьер болу' }).click(); await p.getByRole('heading', { name: 'Аккаунт ашу' }).waitFor()
    }
    await p.context().close()
  }))
  step('главная страница')
  await Promise.all([signUp(client, 'Алия Серикова', '87011112233'), signUp(c1, 'Ерлан Касымов', '+7 702 333 44 55')])
  step('регистрация')

  await c1.goto(APP + '/courier')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  for (const k of ['id_card', 'selfie', 'driver_license']) await c1.locator(`[data-doc=${k}]`).setInputFiles({ name: k + '.png', mimeType: 'image/png', buffer: png })
  await shot(c1, '02-courier-apply')
  await btn(c1, 'Отправить заявку').click(); await c1.getByText('Проверяем документы').waitFor()
  await admin.goto(APP + '/admin/couriers')
  const row = admin.getByRole('row', { name: /Ерлан Касымов/ }).first()   // новые заявки сверху
  await row.getByRole('button', { name: 'Одобрить: Удостоверение' }).click(); await row.getByText('одобрен').waitFor()
  await btn(row, 'Допустить к заказам').click(); await btn(row, 'Приостановить').waitFor()
  await shot(admin, '03-admin-couriers')
  step('заявка курьера проверена администратором')

  await Promise.all([c1, c2].map(async (p) => { await btn(p, 'Выйти на линию').click({ timeout: 20000 }); await p.getByText('Вы на линии').waitFor() }))
  await shot(c1, '04-courier-online'); step('оба курьера на линии')

  await btn(client, 'Заказать доставку').click()
  const pick = async (label) => { await client.getByRole('heading', { name: label }).waitFor(); await client.getByLabel('Адрес', { exact: true }).fill('Абая 10'); await btn(client, 'Найти на карте').click() }
  place = P; await pick('Откуда забрать')
  await client.waitForTimeout(500); await shot(client, '05-pickup')
  await btn(client, 'Дальше').click()
  place = { lat: 43.2567, lng: 76.9286 }; dgisCode = 403          // лимит 2GIS исчерпан: второй адрес должен найти запасной сервис
  await client.getByRole('heading', { name: 'Куда доставить' }).waitFor()
  await client.getByLabel('Адрес', { exact: true }).fill('проспект Райымбека, 212'); await btn(client, 'Найти на карте').click(); await client.waitForTimeout(500); await btn(client, 'Дальше').click()
  await client.getByLabel('Имя получателя').fill('Мадина'); await client.getByLabel('Телефон получателя').fill('87015554433')
  if (process.env.E2E_2GIS) { assert.ok(asked.dgis >= 2 && asked.osm >= 1, JSON.stringify(asked)); step('адреса: 2GIS, при отказе — запасной сервис') }
  await btn(client, 'Коробка').click(); await btn(client, '≤ 3 кг').click(); await shot(client, '06-parcel'); await btn(client, 'Дальше').click()
  await client.getByText('1 500 ₸').first().waitFor(); await shot(client, '07-confirm')
  await btn(client, 'Найти курьера').click(); await client.getByRole('heading', { name: 'Ищем курьера' }).waitFor()
  await client.waitForTimeout(900); await shot(client, '08-search-2km')
  const id = client.url().split('/').pop()
  await c1.getByTestId('offer').waitFor(); await shot(c1, '09-offer')
  assert.equal(await c2.getByTestId('offer').count(), 0, 'курьер в 2,6 км пока не видит заказ')
  await c2.getByTestId('offer').waitFor({ timeout: 20000 })
  await client.locator('[aria-current=step]', { hasText: '3 км' }).waitFor(); await client.waitForTimeout(800); await shot(client, '10-search-3km')
  step('поиск: 2 км — первый курьер, 3 км — второй')

  await Promise.all([btn(c1, 'Принять заказ').click(), btn(c2, 'Принять заказ').click()])
  const o = await until(async () => { const [x] = await sql(`select status, courier_id from orders where id=$1`, [id]); return x.courier_id && x })
  const win = o.courier_id === c2User.id ? c2 : c1, lose = win === c1 ? c2 : c1
  await btn(win, 'Еду к отправителю').waitFor(); await lose.getByText(/уже принял другой курьер/).first().waitFor()
  assert.equal(await lose.getByTestId('offer').count(), 0); await shot(lose, '11-taken')
  step('оба нажали «Принять»: заказ у одного, второй предупреждён')

  await client.getByRole('heading', { name: 'Курьер назначен' }).waitFor()
  await btn(win, 'Еду к отправителю').click(); await win.context().setGeolocation(north(300))
  await until(async () => /3\d0 м до отправителя|300 м до отправителя/.test(await client.locator('body').innerText()), 20000)
  await shot(client, '12-courier-coming'); step('заказчик видит движение курьера')
  await btn(win, 'Я у отправителя').click()
  await btn(client, 'Оплатить 750 ₸ (тест)').click(); await win.getByLabel('Спросите код у отправителя').waitFor()
  const code = await client.getByTestId('code').innerText()
  await win.getByLabel('Спросите код у отправителя').fill(code === '1234' ? '4321' : '1234'); await btn(win, 'Посылка у меня').click(); await win.getByText('Код не подходит').waitFor()
  await win.getByLabel('Спросите код у отправителя').fill(code); await shot(win, '13-courier-code'); await btn(win, 'Посылка у меня').click()
  await btn(win, 'Еду к получателю').click()

  const href = await client.getByRole('link', { name: 'Отправить в WhatsApp' }).getAttribute('href')
  const rec = await open('recipient'); await rec.goto(decodeURIComponent(href).match(/http:\/\/localhost\S+\/t\/\w+/)[0])
  await rec.getByRole('heading', { name: 'Курьер едет к вам' }).waitFor(); await shot(rec, '14-recipient')
  await btn(win, 'Я у получателя').click(); await btn(win, 'Получил 750 ₸ наличными').click()
  await win.getByLabel('Попросите получателя ввести код').fill(await rec.getByTestId('code').innerText()); await btn(win, 'Завершить доставку').click()
  await win.getByText('Вы на линии').waitFor(); await rec.getByRole('heading', { name: 'Доставка завершена' }).waitFor()
  await btn(client, '5 из 5').click(); await client.getByText('Спасибо за оценку').waitFor(); await shot(client, '15-done')
  step('передача по кодам, оплата, завершение, оценка')

  for (const [path, title] of [['', 'Обзор'], ['live', 'Карта и текущие доставки'], ['orders', 'Заказы'], ['users', 'Пользователи'], ['complaints', 'Жалобы'], ['payments', 'Платежи'], ['tariffs', 'Тарифы'], ['cities', 'Города и поиск курьеров'], ['system', 'Система']]) {
    await admin.goto(`${APP}/admin/${path}`); await admin.getByRole('heading', { name: title, exact: true }).waitFor(); await admin.waitForTimeout(500); await shot(admin, '20-admin-' + (path || 'overview'))
  }
  await admin.goto(APP + '/admin/tariffs'); await admin.getByLabel('Комиссия TASY, ₸').first().fill('200'); await btn(admin, 'Сохранить тариф').first().click(); await admin.getByText('Тариф сохранён').waitFor()
  await sql(`update tariffs set platform_fee=0`)
  step('все разделы администратора открываются, тариф сохраняется')

  await client.goto(APP + '/profile'); await btn(client, 'Қазақша').click(); await btn(client, 'Сохранить').click(); await client.getByRole('heading', { name: 'Профиль' }).waitFor()
  await client.goto(APP + '/client'); await btn(client, 'Жеткізуге тапсырыс беру').waitFor(); await shot(client, '16-kk')
  await win.setViewportSize({ width: 1360, height: 860 }); await shot(win, '17-courier-desktop')
  const wide = await win.evaluate(() => document.documentElement.scrollWidth > innerWidth); assert.equal(wide, false)
  step('казахский язык, широкий экран')
  if (S.MAILPIT_URL) {
    const p = await open('forgot'), email = `forgot${Date.now()}@test.kz`
    await service.auth.admin.createUser({ email, password: 'old-password', email_confirm: true, user_metadata: { full_name: 'Дана', phone: '+7 701 000 11 22', lang: 'ru' } })
    await btn(p, 'Забыли пароль?').click(); await p.getByLabel('Эл. почта').fill(email); await btn(p, 'Получить ссылку').click(); await p.getByText('мы отправили на неё ссылку').waitFor()
    const mail = await until(async () => (await (await fetch(`${S.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent('to:' + email)}`)).json()).messages[0])
    const link = (await (await fetch(`${S.MAILPIT_URL}/api/v1/message/${mail.ID}`)).json()).HTML.match(/href="([^"]+verify[^"]+)"/)[1].replaceAll('&amp;', '&')
    await p.goto(link); await p.getByLabel('Новый пароль').fill('new-password'); await shot(p, '21-new-password'); await btn(p, 'Сохранить пароль').click(); await p.waitForURL('**/client')
    const again = await open('forgot2'); await again.goto(link); await again.getByText('Ссылка устарела').waitFor()
    await again.getByLabel('Эл. почта').fill(email); await again.getByLabel('Пароль', { exact: true }).fill('new-password'); await btn(again, 'Войти').click(); await again.waitForURL('**/client')
    step('забытый пароль меняется по ссылке из письма')
  }
  assert.deepEqual(problems.filter((p) => !/ERR_ABORTED|ERR_FAILED|2GIS недоступен/.test(p)), [], 'ошибки в консоли браузера')
  console.log('Сквозной сценарий пройден')
} catch (e) {
  console.error(e); console.error('Консоль браузера:', problems); process.exitCode = 1
  for (const [i, c] of (browser?.contexts() ?? []).entries()) await c.pages()[0]?.screenshot({ path: `${shots}/fail-${i}.png` }).catch(() => {})
} finally { await stop() }
