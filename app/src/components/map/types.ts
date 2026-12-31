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

const size = { pickup: 34, dropoff: 34, courier: 42, idle: 26 }
export function pin(kind: Marker['kind']) {
  const s = size[kind]
  const body = {
    pickup: '<circle cx="20" cy="20" r="14" fill="#fff"/><circle cx="20" cy="20" r="11" fill="#07853f"/><circle cx="20" cy="20" r="4" fill="#fff"/>',
    dropoff: '<rect x="6" y="6" width="28" height="28" rx="6" fill="#fff"/><rect x="9" y="9" width="22" height="22" rx="4" fill="#07402b"/><path d="M15 20.5l3.5 3.5 7-8" stroke="#fff" stroke-width="3" fill="none"/>',
    courier: '<circle cx="20" cy="20" r="17" fill="#07853f"/><circle cx="20" cy="20" r="17" fill="none" stroke="#fff" stroke-width="3"/><path d="M12 15.5l8-4 8 4v9l-8 4-8-4z" fill="#fff"/><path d="M12 15.5l8 4 8-4M20 19.500v9" stroke="#07853f" stroke-width="2" fill="none"/>',
    idle: '<circle cx="20" cy="20" r="14" fill="#fff"/><circle cx="20" cy="20" r="10" fill="#35c47c"/>',
  }[kind]
  return { size: s, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 40 40">${body}</svg>` }
}
export const ringPoints = (r: Ring): LatLng[] => {
  const dy = r.radius / 111320, dx = dy / Math.cos((r.lat * Math.PI) / 180)
  return [{ lat: r.lat + dy, lng: r.lng }, { lat: r.lat - dy, lng: r.lng }, { lat: r.lat, lng: r.lng + dx }, { lat: r.lat, lng: r.lng - dx }]
}
