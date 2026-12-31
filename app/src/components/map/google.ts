import { importLibrary, setOptions } from '@googlemaps/js-api-loader'
import { pin, ringPoints, type DriverOptions, type MapDriver, type Ring } from './types'

export const googleKey = import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined
// Google сообщает о неверном ключе только через эту глобальную функцию, уже после загрузки.
export const keyRejected = new Promise<void>((r) => { (window as unknown as { gm_authFailure: () => void }).gm_authFailure = r })
let loading: Promise<unknown> | undefined
export function loadGoogle() {
  if (!loading) {
    setOptions({ key: googleKey!, v: 'weekly', language: 'ru', region: 'KZ' })
    loading = Promise.all([importLibrary('maps'), importLibrary('marker'), importLibrary('geocoding')]).catch((e) => { loading = undefined; throw e })
  }
  return loading
}

export async function createGoogle(el: HTMLElement, o: DriverOptions): Promise<MapDriver> {
  await loadGoogle()
  const map = new google.maps.Map(el, { center: o.center, zoom: o.zoom, disableDefaultUI: true, zoomControl: matchMedia('(min-width: 768px)').matches,
    clickableIcons: false, gestureHandling: 'greedy', styles: [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }] })
  if (o.onMoved) map.addListener('idle', () => { const c = map.getCenter(); if (c) o.onMoved!(c.toJSON()) })
  const markers = new Map<string, google.maps.Marker>()
  const circle = (style: google.maps.CircleOptions) => {
    const c = new google.maps.Circle({ clickable: false, ...style })
    return (r: Ring | null) => { if (!r) c.setMap(null); else { c.setOptions({ center: { lat: r.lat, lng: r.lng }, radius: r.radius }); if (!c.getMap()) c.setMap(map) } }
  }
  return {
    setMarkers(list, onClick) {
      for (const [id, m] of markers) if (!list.some((x) => x.id === id)) { m.setMap(null); markers.delete(id) }
      for (const x of list) {
        const p = pin(x.kind)
        let m = markers.get(x.id)
        if (!m) { m = new google.maps.Marker({ map }); markers.set(x.id, m) }
        m.setOptions({ position: { lat: x.lat, lng: x.lng }, title: x.title, icon: { url: 'data:image/svg+xml,' + encodeURIComponent(p.svg), anchor: new google.maps.Point(p.size / 2, p.size / 2) } })
        google.maps.event.clearListeners(m, 'click'); if (onClick) m.addListener('click', () => onClick(x.id))
      }
    },
    setRing: circle({ strokeColor: '#e8590c', strokeWeight: 2, fillColor: '#e8590c', fillOpacity: 0.08 }),
    setPulse: circle({ strokeColor: '#e8590c', strokeWeight: 1.5, strokeOpacity: 0.45, fillOpacity: 0 }),
    moveTo: (p, zoom) => { map.panTo(p); if (zoom) map.setZoom(zoom) },
    fit: (pts, ring) => {
      const all = ring ? [...pts, ...ringPoints(ring)] : pts
      if (all.length === 1) { map.setCenter(all[0]); map.setZoom(15) }
      else if (all.length) { const b = new google.maps.LatLngBounds(); all.forEach((p) => b.extend(p)); map.fitBounds(b, { top: 100, bottom: 48, left: 36, right: 36 }) }
    },
    destroy: () => { google.maps.event.clearInstanceListeners(map); el.replaceChildren() },
  }
}
