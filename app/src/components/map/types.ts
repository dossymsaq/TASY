import type { LatLng } from '../../lib/api'
export type Marker = LatLng & { id: string; kind: 'pickup' | 'dropoff' | 'courier' | 'idle'; title?: string }
export type Ring = LatLng & { radius: number }
/** Общий интерфейс карты: Google Maps и OpenStreetMap взаимозаменяемы. */
export interface MapDriver {
  setMarkers(m: Marker[], onClick?: (id: string) => void): void
  setRing(r: Ring | null): void
  setPulse(r: Ring | null): void
  moveTo(p: LatLng, zoom?: number): void
  fit(points: LatLng[], ring: Ring | null): void
  destroy(): void
}
export type DriverOptions = { center: LatLng; zoom: number; onMoved?: (p: LatLng) => void }

const size = { pickup: 36, dropoff: 36, courier: 44, idle: 26 }
export function pin(kind: Marker['kind']) {
  const s = size[kind]
  const body = {
    pickup: '<circle cx="20" cy="20" r="17" fill="#1b1b1b" stroke="#fff" stroke-width="3"/><path d="M12.500 16l7.500-4 7.500 4v8.500l-7.500 4-7.500-4zM12.500 16l7.500 4 7.500-4M20 20v8.500" stroke="#fff" stroke-width="2.200" stroke-linejoin="round" fill="none"/>',
    dropoff: '<circle cx="20" cy="20" r="17" fill="#e8590c" stroke="#fff" stroke-width="3"/><path d="M11 20.500l9-8 9 8M14 18.500V28h12v-9.500" stroke="#fff" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    courier: '<circle cx="20" cy="20" r="17" fill="#1b1b1b" stroke="#fff" stroke-width="3"/><g fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" transform="translate(20 20) scale(-1 1)"><circle cx="-7" cy="5" r="3"/><circle cx="7" cy="5" r="3"/><path d="M-4 5h8l3-11H3M-10-1h9l3 4"/></g>',
    idle: '<circle cx="20" cy="20" r="14" fill="#fff"/><circle cx="20" cy="20" r="10" fill="#e8590c"/>',
  }[kind]
  return { size: s, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 40 40">${body}</svg>` }
}
export const ringPoints = (r: Ring): LatLng[] => {
  const dy = r.radius / 111320, dx = dy / Math.cos((r.lat * Math.PI) / 180)
  return [{ lat: r.lat + dy, lng: r.lng }, { lat: r.lat - dy, lng: r.lng }, { lat: r.lat, lng: r.lng + dx }, { lat: r.lat, lng: r.lng - dx }]
}
