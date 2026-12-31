import { load } from '@2gis/mapgl'
import type { LatLng } from '../../lib/api'
import { pin, ringPoints, type DriverOptions, type MapDriver, type Ring } from './types'

export const dgisKey = import.meta.env.VITE_2GIS_KEY as string | undefined
type Api = Awaited<ReturnType<typeof load>>
type HtmlMarker = InstanceType<Api['HtmlMarker']>
const xy = (p: LatLng) => [p.lng, p.lat]        // 2GIS: сначала долгота, потом широта

let loading: Promise<Api> | undefined
const api = () => (loading ??= load().catch((e) => { loading = undefined; throw e }))

/** `onRejected` — 2GIS не принял ключ или не отдал карту: вызывающий переключается на запасную. */
export async function createDgis(el: HTMLElement, o: DriverOptions, onRejected: (reason: string) => void): Promise<MapDriver> {
  const gl = await api()
  const map = new gl.Map(el, {
    key: dgisKey, center: xy(o.center), zoom: o.zoom, lang: 'ru', zoomControl: matchMedia('(min-width: 768px)').matches ? 'topRight' : false,
    // Карта всегда смотрит строго сверху на север: иначе круг поиска перестал бы быть кругом.
    disableRotationByUserInteraction: true, disablePitchByUserInteraction: true,
  })
  map.on('error', (e) => { if (e.type === 'invalidtilekey' || e.type === 'styleloaderror') onRejected(e.type) })
  if (o.onMoved) map.on('moveend', () => { const [lng, lat] = map.getCenter(); o.onMoved!({ lat, lng }) })
  const ro = new ResizeObserver(() => { map.invalidateSize(); draw() }); ro.observe(el)

  // Круг 2GIS нельзя изменить после создания, а радиус у нас анимируется каждый кадр.
  // Поэтому кольца — свой SVG-слой, привязанный к координатам карты.
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden')
  el.append(svg)
  const layer = (style: Record<string, string>) => {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    for (const [k, v] of Object.entries(style)) c.setAttribute(k, v)
    c.setAttribute('r', '0'); svg.append(c)
    let ring: Ring | null = null
    const place = () => {
      if (!ring) { c.setAttribute('r', '0'); return }
      const [x, y] = map.project(xy(ring)), [ex, ey] = map.project(xy(ringPoints(ring)[2]))
      c.setAttribute('cx', String(x)); c.setAttribute('cy', String(y)); c.setAttribute('r', String(Math.hypot(ex - x, ey - y)))
    }
    return { place, set: (r: Ring | null) => { ring = r; place() } }
  }
  const area = layer({ fill: '#e8590c', 'fill-opacity': '.08', stroke: '#e8590c', 'stroke-width': '2' })
  const pulse = layer({ fill: 'none', stroke: '#e8590c', 'stroke-width': '1.5', 'stroke-opacity': '.45' })
  const draw = () => { area.place(); pulse.place() }
  map.on('move', draw)

  const markers = new Map<string, { m: HtmlMarker; node: HTMLElement; kind: string }>()
  return {
    setMarkers(list, onClick) {
      for (const [id, x] of markers) if (!list.some((n) => n.id === id && n.kind === x.kind)) { x.m.destroy(); markers.delete(id) }
      for (const x of list) {
        let k = markers.get(x.id)
        if (!k) {
          const p = pin(x.kind), node = document.createElement('div')
          node.innerHTML = p.svg
          k = { node, kind: x.kind, m: new gl.HtmlMarker(map, { coordinates: xy(x), html: node, anchor: [p.size / 2, p.size / 2] }) }
          markers.set(x.id, k)
        }
        k.m.setCoordinates(xy(x)); k.node.title = x.title ?? ''
        k.node.onclick = onClick ? () => onClick(x.id) : null; k.node.style.cursor = onClick ? 'pointer' : ''
      }
    },
    setRing: area.set,
    setPulse: pulse.set,
    moveTo: (p, zoom) => { map.setCenter(xy(p)); if (zoom) map.setZoom(zoom) },
    fit: (pts, ring) => {
      const all = ring ? [...pts, ...ringPoints(ring)] : pts
      if (all.length === 1) { map.setCenter(xy(all[0])); map.setZoom(15) }
      else if (all.length) {
        const lat = all.map((p) => p.lat), lng = all.map((p) => p.lng)
        map.fitBounds({ southWest: [Math.min(...lng), Math.min(...lat)], northEast: [Math.max(...lng), Math.max(...lat)] },
          { padding: { top: 100, bottom: 48, left: 36, right: 36 }, maxZoom: 16 })
      }
    },
    destroy: () => { ro.disconnect(); markers.forEach((x) => x.m.destroy()); svg.remove(); map.destroy() },
  }
}
