// Модуль карты 2GIS с настоящей библиотекой MapGL. Нужен интернет.
// С ключом VITE_2GIS_KEY проверяет и саму карту, без него — геометрию и переход на запасную карту.
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
const { chromium } = createRequire(import.meta.url)('playwright')
const key = process.env.VITE_2GIS_KEY ?? '', shots = process.env.SHOTS
const vite = spawn('npx', ['vite', '--port', '4191', '--strictPort'], { cwd: 'app', detached: true, stdio: 'ignore', env: { ...process.env, VITE_2GIS_KEY: key || 'invalid-key' } })
const proxy = process.env.HTTPS_PROXY && { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' }
let browser
try {
  for (let i = 0; i < 50 && !(await fetch('http://localhost:4191').then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 200))
  browser = await chromium.launch({ proxy: proxy || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const run = async (cutTiles) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 500 }, deviceScaleFactor: 2 }), hosts = {}
    page.on('response', (r) => { const h = new URL(r.url()).host; if (h.includes('2gis')) (hosts[h] ??= new Set()).add(r.status()) })
    await page.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<div id="m" style="position:relative;width:390px;height:500px"></div>' }))
    if (cutTiles) await page.route(/tile\d-sdk\.maps\.2gis\.com/, (r) => r.fulfill({ status: 204 }))
    await page.goto('http://localhost:4191/blank')
    const out = await page.evaluate(async () => {
      const { createDgis } = await import('/src/components/map/dgis.ts')
      const P = { lat: 43.2389, lng: 76.9455 }, rejected = [], moved = [], clicked = [], el = document.getElementById('m'), wait = (ms) => new Promise((r) => setTimeout(r, ms))
      const d = await createDgis(el, { center: P, zoom: 13, onMoved: (p) => moved.push(p) }, (r) => rejected.push(r))
      const c = () => { const b = el.querySelector('circle[fill-opacity]').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 } }
      const north = { lat: P.lat + 2000 / 111320, lng: P.lng }          // точка ровно на границе 2 км
      d.setMarkers([{ ...P, id: 'a', kind: 'pickup', title: 'Забор' }, { ...north, id: 'n', kind: 'idle' }], (id) => clicked.push(id))
      const ring = { ...P, radius: 2000 }; d.setRing(ring); d.setPulse({ ...P, radius: 900 }); d.fit([P], ring); await wait(3500)
      const mid = (e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
      const pins = [...el.querySelectorAll('svg[viewBox="0 0 40 40"]')]
      const res = { circle: c(), a: mid(pins[0]), n: mid(pins[1]), moved: moved.length }
      pins[0].parentElement.click(); res.clicked = clicked
      d.setRing({ ...P, radius: 3000 }); res.grown = c().r / res.circle.r
      d.setMarkers([{ ...P, id: 'a', kind: 'courier' }]); await wait(300); res.left = el.querySelectorAll('svg[viewBox="0 0 40 40"]').length
      d.setRing(ring); d.moveTo({ lat: 43.25, lng: 76.93 }, 16); await wait(1500); res.last = moved.at(-1); res.rejected = [...rejected]
      d.fit([P], ring); await wait(3000); window.done = () => d.destroy(); return res
    })
    if (shots) await page.screenshot({ path: `${shots}/2gis-${cutTiles ? 'geometry' : 'map'}.png` })
    await page.evaluate(() => window.done()); await page.close()
    return { ...out, hosts: Object.fromEntries(Object.entries(hosts).map(([h, s]) => [h, [...s]])) }
  }
  const [g, live] = await Promise.all([run(true), run(false)])
  const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} и ${b}`)
  near(g.circle.x, g.a.x, 2, 'центр круга на точке забора (x)'); near(g.circle.y, g.a.y, 2, 'центр круга (y)')
  near(g.a.y - g.n.y, g.circle.r, 3, 'точка в 2 км лежит на границе круга')
  assert.ok(g.circle.r > 80 && g.circle.r * 2 < 390 && g.circle.y - g.circle.r > 60, 'круг целиком на экране: ' + JSON.stringify(g.circle)); near(g.grown, 1.5, 0.02, '2 → 3 км')
  assert.deepEqual(g.clicked, ['a']); assert.equal(g.left, 1); near(g.last.lat, 43.25, 1e-4, 'переезд'); near(g.last.lng, 76.93, 1e-4, 'переезд')
  console.log('✔ метки, круг 2 → 3 км, нажатия и перемещение'); console.log('  серверы 2GIS:', JSON.stringify(live.hosts))
  if (key) { assert.deepEqual(live.rejected, []); console.log('✔ карта с вашим ключом загрузилась') }
  else { assert.ok(live.rejected.includes('invalidtilekey'), JSON.stringify(live.rejected)); console.log('✔ неверный ключ распознан, включится запасная карта') }
} catch (e) { console.error(e); process.exitCode = 1 } finally { await browser?.close(); try { process.kill(-vite.pid) } catch {} }
