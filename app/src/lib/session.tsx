import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { emailLink, supabase, type City, type Profile, type Tariff } from './api'
import { useI18n } from './i18n'
import { refreshPush } from './push'

type Session = { userId: string | null; profile: Profile | null; cities: City[]; tariffs: Tariff[]; ready: boolean; reload: () => Promise<void>
  /** Человек пришёл по ссылке «сменить пароль» и ещё не задал новый. */ recovery: boolean; endRecovery: () => void }
const Ctx = createContext<Session>(null!)
export const useSession = () => useContext(Ctx)
export const useCity = () => { const { profile, cities } = useSession(); return cities.find((c) => c.id === profile?.city_id) ?? cities[0] }

export function SessionProvider({ children }: { children: ReactNode }) {
  const { setLang } = useI18n()
  const [userId, setUserId] = useState<string | null | undefined>()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [recovery, setRecovery] = useState(emailLink.recovery)
  const [ref, setRef] = useState<{ cities: City[]; tariffs: Tariff[] }>()

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUserId(s?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  const reload = useCallback(async () => {
    const [c, t] = await Promise.all([supabase.from('cities').select('*').eq('is_active', true).order('created_at'), supabase.from('tariffs').select('*').eq('is_active', true)])
    setRef({ cities: (c.data ?? []) as City[], tariffs: (t.data ?? []) as Tariff[] })
    if (!userId) { setProfile(null); return }
    const { data } = await supabase.from('users').select('*').eq('id', userId).maybeSingle()
    if (data) { setProfile(data as Profile); setLang((data as Profile).lang) }
  }, [userId, setLang])
  useEffect(() => { if (userId !== undefined) void reload() }, [userId, reload])

  useEffect(() => { if (profile?.id) refreshPush() }, [profile?.id])

  const ready = userId !== undefined && !!ref && (!userId || profile?.id === userId)
  return <Ctx value={{ userId: userId ?? null, profile, cities: ref?.cities ?? [], tariffs: ref?.tariffs ?? [], ready, reload, recovery, endRecovery: () => setRecovery(false) }}>{children}</Ctx>
}
