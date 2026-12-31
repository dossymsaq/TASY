import { useEffect, useRef, useState } from 'react'
import type { LatLng } from '../../lib/api'
import { createDgis, dgisKey } from './dgis'
import { createGoogle, googleKey, keyRejected } from './google'
import { createOsm } from './osm'
import type { MapDriver, Marker, Ring } from './types'

type Props = { center: LatLng; zoom?: number; markers?: Marker[]; ring?: Ring | null; pulse?: boolean
  /** Когда меняется — карта вписывает все метки и круг. */ fitKey?: string
  /** Когда меняется — карта переезжает в точку. */ target?: LatLng & { key: number }
  onMoved?: (p: LatLng) => void; onMarker?: (id: string) => void; pinned?: boolean }

export function MapView({ center, zoom = 13, markers = [], ring = null, pulse, fitKey, target, onMoved, onMarker, pinned }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const [driver, setDriver] = useState<MapDriver>()
  const cb = useRef({ onMoved, onMarker }); cb.current = { onMoved, onMarker }
  const shown = useRef(0)

  useEffect(() => {
    let d: MapDriver | undefined, dead = false
    const o = { center, zoom, onMoved: (p: LatLng) => cb.current.onMoved?.(p) }
    const use = (x: MapDriver) => { if (dead) x.destroy(); else { d?.destroy(); shown.current = 0; d = x; setDriver(x) } }
    // 2GIS — основная карта, Google — запасная, OpenStreetMap — последний вариант и разработка без ключей.
    const osm = () => { if (!dead) use(createOsm(el.current!, o)) }
    const google = async () => {
      if (!googleKey) return osm()
      void keyRejected.then(() => { if (!dead) { d?.destroy(); d = undefined; osm() } })
      await createGoogle(el.current!, o).then(use, (e) => { console.error('Google Maps не загрузились', e); osm() })
    }
    let left = false
    const leaveDgis = (e: unknown) => {
      if (left || dead) return
      left = true; console.error('2GIS недоступен, включаем запасную карту:', e)
      d?.destroy(); d = undefined; el.current?.replaceChildren(); void google()
    }
    if (dgisKey) createDgis(el.current!, o, leaveDgis).then((x) => { if (left) x.destroy(); else use(x) }, leaveDgis)
    else void google()
    return () => { dead = true; d?.destroy(); setDriver(undefined); shown.current = 0 }
    // Карта создаётся один раз; дальнейшие перемещения — через target и fitKey.
  }, [])

  const mk = JSON.stringify(markers)
  useEffect(() => { driver?.setMarkers(JSON.parse(mk), (id) => cb.current.onMarker?.(id)) }, [driver, mk])

  // Кольцо поиска плавно растёт до нового радиуса: видно, что поиск расширился.
  const { lat, lng, radius } = ring ?? { lat: 0, lng: 0, radius: 0 }
  useEffect(() => {
    if (!driver) return
    if (!radius) { driver.setRing(null); driver.setPulse(null); shown.current = 0; return }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const from = shown.current || radius, t0 = performance.now(); let raf = 0
    const frame = (t: number) => {
      const k = calm ? 1 : Math.min(1, (t - t0) / 700), r = from + (radius - from) * (1 - (1 - k) ** 3)
      if (k < 1 || shown.current !== radius) { shown.current = r; driver.setRing({ lat, lng, radius: r }) }
      if (pulse && !calm) driver.setPulse({ lat, lng, radius: Math.max(1, (((t - t0) % 2600) / 2600) * r) })
      if (k < 1 || (pulse && !calm)) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); driver.setPulse(null) }
  }, [driver, lat, lng, radius, pulse])

  // Панель рядом меняет высоту чуть позже карты: пока экран устанавливается, вписываем метки заново.
  useEffect(() => {
    if (!driver || !fitKey) return
    const until = performance.now() + 1200, ro = new ResizeObserver(() => { if (performance.now() < until) driver.fit(markers, ring); else ro.disconnect() })
    driver.fit(markers, ring); ro.observe(el.current!)
    return () => ro.disconnect()
  }, [driver, fitKey])
  useEffect(() => { if (driver && target) driver.moveTo(target, 16) }, [driver, target?.key])

  return (
    <div className="relative isolate h-full w-full">
      <div ref={el} className="absolute inset-0" />
      {pinned && (
        <svg className="pointer-events-none absolute left-1/2 top-1/2 z-[1000] -translate-x-1/2 -translate-y-full" width="44" height="56" viewBox="0 0 44 56" aria-hidden>
          <ellipse cx="22" cy="53" rx="7" ry="2.500" fill="#1b1b1b" opacity=".25" />
          <path d="M22 52C16 41 5 34 5 20a17 17 0 0 1 34 0c0 14-11 21-17 32z" fill="#e8590c" stroke="#fff" strokeWidth="3" /><circle cx="22" cy="20" r="6.500" fill="#fff" />
        </svg>
      )}
    </div>
  )
}
