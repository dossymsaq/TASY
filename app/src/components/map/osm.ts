import L from 'leaflet'
import { pin, ringPoints, type DriverOptions, type MapDriver, type Ring } from './types'

export function createOsm(el: HTMLElement, o: DriverOptions): MapDriver {
  const map = L.map(el, { zoomControl: false }).setView(o.center, o.zoom)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map)
  if (matchMedia('(min-width: 768px)').matches) L.control.zoom({ position: 'topright' }).addTo(map)
  if (o.onMoved) map.on('moveend', () => { const c = map.getCenter(); o.onMoved!({ lat: c.lat, lng: c.lng }) })
  const ro = new ResizeObserver(() => map.invalidateSize({ pan: false })); ro.observe(el)
  const markers = new Map<string, L.Marker>()
  const circle = (style: L.PathOptions) => {
    let c: L.Circle | null = null
    return (r: Ring | null) => {
      if (!r) { c?.remove(); c = null; return }
      if (!c) c = L.circle(r, { radius: r.radius, interactive: false, ...style }).addTo(map)
      c.setLatLng(r); c.setRadius(r.radius)
    }
  }
  return {
    setMarkers(list, onClick) {
      for (const [id, m] of markers) if (!list.some((x) => x.id === id)) { m.remove(); markers.delete(id) }
      for (const x of list) {
        const p = pin(x.kind), icon = L.divIcon({ html: p.svg, className: 'tasy-pin', iconSize: [p.size, p.size] })
        let m = markers.get(x.id)
        if (!m) { m = L.marker(x, { icon, title: x.title, alt: x.title ?? x.kind }).addTo(map); markers.set(x.id, m) }
        m.setLatLng(x).setIcon(icon); m.off('click'); if (onClick) m.on('click', () => onClick(x.id))
      }
    },
    setRing: circle({ color: '#e8590c', weight: 2, fillColor: '#e8590c', fillOpacity: 0.08 }),
    setPulse: circle({ color: '#e8590c', weight: 1.5, opacity: 0.45, fill: false }),
    moveTo: (p, zoom) => { map.setView(p, zoom ?? map.getZoom()) },
    fit: (pts, ring) => {
      const all = ring ? [...pts, ...ringPoints(ring)] : pts
      if (all.length === 1) map.setView(all[0], 15); else if (all.length) map.fitBounds(L.latLngBounds(all), { paddingTopLeft: [36, 100], paddingBottomRight: [36, 48], maxZoom: 16 })
    },
    destroy: () => { ro.disconnect(); map.remove() },
  }
}
