import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './api'

type Watch = { table: string; filter?: string }
/**
 * Данные, которые обновляются сами: Realtime даёт мгновенную реакцию, редкий опрос страхует
 * от потерянного соединения, возврат на вкладку обновляет сразу.
 */
export function useLive<T>(load: () => Promise<T>, watch: Watch[], pollMs = 10000) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<unknown>()
  const loadRef = useRef(load); loadRef.current = load
  const seq = useRef(0)
  const refresh = useCallback(async () => {
    const n = ++seq.current
    try { const d = await loadRef.current(); if (n === seq.current) { setData(d); setError(undefined) } }
    catch (e) { if (n === seq.current) setError(e) }
  }, [])
  const key = JSON.stringify(watch)
  useEffect(() => {
    void refresh()
    let timer: ReturnType<typeof setTimeout> | undefined
    const soon = () => { clearTimeout(timer); timer = setTimeout(refresh, 80) }
    const list = JSON.parse(key) as Watch[]
    const ch = supabase.channel('live-' + crypto.randomUUID())
    for (const w of list) ch.on('postgres_changes', { event: '*', schema: 'public', ...w }, soon)
    if (list.length) ch.subscribe((s) => { if (s === 'SUBSCRIBED') soon() })
    const poll = setInterval(() => { if (!document.hidden) void refresh() }, pollMs)
    const wake = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake)
    return () => { clearTimeout(timer); clearInterval(poll); void supabase.removeChannel(ch); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake) }
  }, [key, pollMs, refresh])
  return { data, error, refresh }
}

export function useNow(ms = 1000) {
  const [now, set] = useState(Date.now())
  useEffect(() => { const i = setInterval(() => set(Date.now()), ms); return () => clearInterval(i) }, [ms])
  return now
}
