import { useEffect, useRef, useState } from 'react'
import { rpc, type LatLng } from './api'

export type Fix = LatLng & { accuracy: number; heading: number | null; at: number }
const toFix = (p: GeolocationPosition): Fix => ({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, heading: p.coords.heading, at: p.timestamp })

export const locate = (timeout = 10000, maximumAge = 5000) => new Promise<Fix>((ok, fail) => {
  if (!navigator.geolocation) return fail(new Error('geo_denied'))
  navigator.geolocation.getCurrentPosition((p) => ok(toFix(p)), (e) => fail(new Error(e.code === 1 ? 'geo_denied' : 'stale_location')), { enableHighAccuracy: true, timeout, maximumAge })
})

let offset: number | null = null       // на сколько часы сервера впереди часов телефона
async function syncClock() {
  if (offset !== null) return
  const t0 = Date.now(), server = await rpc<string>('server_time')
  offset = new Date(server).getTime() - (t0 + Date.now()) / 2
}
export const locationArgs = async (f: Fix) => {
  await syncClock()
  return { p_lat: f.lat, p_lng: f.lng, p_accuracy: f.accuracy, p_recorded_at: new Date(f.at + (offset ?? 0)).toISOString() }
}

export const metres = (a: LatLng, b: LatLng) => {
  const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r
  return Math.hypot(x, y) * 6371000
}

/** Пока курьер на линии: шлём точку при движении (не чаще раза в 4 с) и раз в 20 с стоя на месте. */
export function useCourierGps(online: boolean, onChange: () => void) {
  const [fix, setFix] = useState<Fix>()
  const [lost, setLost] = useState(false)
  const changed = useRef(onChange); changed.current = onChange
  useEffect(() => {
    if (!online) return
    let sent: Fix | undefined, sentAt = 0, busy = false, okAt = Date.now(), stop = false
    const push = async (f: Fix) => {
      setFix(f)
      const since = Date.now() - sentAt
      if (busy || since < 4000 || (sent && since < 20000 && metres(sent, f) < 10)) return
      busy = true
      try {
        const r = await rpc<{ ok: boolean }>('courier_update_location', { ...(await locationArgs(f)), p_heading: f.heading })
        if (stop) return
        sent = f; sentAt = okAt = Date.now(); setLost(false)
        if (!r.ok) changed.current()             // сервер снял с линии: обновить экран
      } catch { /* следующая точка уйдёт через несколько секунд */ } finally { busy = false }
    }
    const id = navigator.geolocation.watchPosition((p) => void push(toFix(p)), () => {}, { enableHighAccuracy: true, maximumAge: 2000 })
    const beat = setInterval(() => {
      if (Date.now() - okAt > 60000) setLost(true)
      if (Date.now() - sentAt > 18000) locate(8000, 3000).then(push, () => {})
    }, 5000)
    let lock: WakeLockSentinel | undefined      // экран не гаснет, иначе браузер остановит GPS
    const wake = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then((l) => { if (stop) void l.release(); else lock = l }, () => {}) }
    wake(); document.addEventListener('visibilitychange', wake)
    return () => { stop = true; navigator.geolocation.clearWatch(id); clearInterval(beat); document.removeEventListener('visibilitychange', wake); void lock?.release() }
  }, [online])
  return { fix, setFix, lost }
}
