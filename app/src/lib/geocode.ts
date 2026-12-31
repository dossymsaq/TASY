import type { LatLng } from './api'
import { googleKey, loadGoogle } from '../components/map/google'

// Без ключа Google используется публичный Nominatim: он годится для разработки, но не для нагрузки.
const osm = async (path: string) => {
  const r = await fetch('https://nominatim.openstreetmap.org/' + path + '&format=jsonv2&addressdetails=1&accept-language=ru')
  if (!r.ok) throw new Error('network')
  return r.json()
}
const short = (a: Record<string, string> = {}) => [a.road ?? a.neighbourhood ?? a.suburb, a.house_number].filter(Boolean).join(', ')

export async function reverse(p: LatLng): Promise<string> {
  if (googleKey) {
    await loadGoogle()
    const { results } = await new google.maps.Geocoder().geocode({ location: p, language: 'ru' })
    return results[0]?.formatted_address.split(',').slice(0, 2).join(',').trim() ?? ''
  }
  return short((await osm(`reverse?lat=${p.lat}&lon=${p.lng}`)).address)
}
export async function search(text: string, city: { name_ru: string; lat: number; lng: number }): Promise<LatLng | null> {
  const d = 0.35
  if (googleKey) {
    await loadGoogle()
    try {
      const { results } = await new google.maps.Geocoder().geocode({ address: `${text}, ${city.name_ru}`, componentRestrictions: { country: 'KZ' },
        bounds: { south: city.lat - d, north: city.lat + d, west: city.lng - d, east: city.lng + d } })
      return results[0]?.geometry.location.toJSON() ?? null
    } catch { return null }
  }
  const r = await osm(`search?q=${encodeURIComponent(text + ', ' + city.name_ru)}&countrycodes=kz&limit=1&viewbox=${city.lng - d},${city.lat + d},${city.lng + d},${city.lat - d}&bounded=1`)
  return r[0] ? { lat: Number(r[0].lat), lng: Number(r[0].lon) } : null
}
