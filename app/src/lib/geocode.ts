import type { LatLng } from './api'
import { metres } from './gps'
import { dgisKey } from '../components/map/dgis'
import { googleKey, loadGoogle } from '../components/map/google'

type DgisItem = { address_name?: string; name?: string; type?: string; point?: { lat: number; lon: number } }
const at = (x: DgisItem): LatLng => ({ lat: x.point!.lat, lng: x.point!.lon })
/** HTTP-код у 2GIS всегда 200, настоящий результат — в `meta.code`. */
async function dgis(params: Record<string, string | number>): Promise<DgisItem[]> {
  const locale = localStorage.getItem('tasy.lang') === 'kk' ? 'kk_KZ' : 'ru_KZ'
  const q = new URLSearchParams({ ...params, locale, fields: 'items.point', key: dgisKey! } as Record<string, string>)
  const j = await (await fetch('https://catalog.api.2gis.com/3.0/items/geocode?' + q)).json()
  if (j.meta?.code === 404) return []            // ничего не найдено
  if (j.meta?.code !== 200) throw new Error('network', { cause: j.meta })
  return (j.result?.items ?? []).filter((x: DgisItem) => x.point)
}
/** Сбой или исчерпанный лимит 2GIS не должен останавливать заказ: дальше спрашиваем запасной сервис. */
async function viaDgis<R>(ask: () => Promise<R>): Promise<{ value: R } | null> {
  if (!dgisKey) return null
  try { return { value: await ask() } } catch (e) { console.warn('Поиск адресов 2GIS не ответил, используем запасной', (e as Error).cause ?? e); return null }
}

// Без ключей используется публичный Nominatim: он годится для разработки, но не для нагрузки.
const osm = async (path: string) => {
  const r = await fetch('https://nominatim.openstreetmap.org/' + path + '&format=jsonv2&addressdetails=1&accept-language=ru')
  if (!r.ok) throw new Error('network')
  return r.json()
}
const short = (a: Record<string, string> = {}) => [a.road ?? a.neighbourhood ?? a.suburb, a.house_number].filter(Boolean).join(', ')

export async function reverse(p: LatLng): Promise<string> {
  const found = await viaDgis(async () => {
    const items = (await dgis({ lat: p.lat, lon: p.lng, radius: 150, type: 'building,street' })).sort((a, b) => metres(p, at(a)) - metres(p, at(b)))
    const near = items.find((x) => x.type === 'building' && x.address_name) ?? items[0]
    return near?.address_name ?? near?.name ?? ''
  })
  if (found) return found.value
  if (googleKey) {
    await loadGoogle()
    const { results } = await new google.maps.Geocoder().geocode({ location: p, language: 'ru' })
    return results[0]?.formatted_address.split(',').slice(0, 2).join(',').trim() ?? ''
  }
  return short((await osm(`reverse?lat=${p.lat}&lon=${p.lng}`)).address)
}
export async function search(text: string, city: { name_ru: string; lat: number; lng: number; service_radius_m: number }): Promise<LatLng | null> {
  const found = await viaDgis(async () => {
    const [best] = await dgis({ q: `${city.name_ru}, ${text}`, lat: city.lat, lon: city.lng, radius: Math.min(city.service_radius_m, 50000) })
    return best && metres(city, at(best)) <= city.service_radius_m ? at(best) : null
  })
  if (found) return found.value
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
