import { useState, type ReactNode } from 'react'
import { emailLink, supabase } from '../lib/api'
import { useErrorText, useI18n } from '../lib/i18n'
import { useSession } from '../lib/session'
import { Button, Field, Logo } from '../components/ui'

const codes: Record<string, string> = { invalid_credentials: 'bad_login', user_already_exists: 'email_taken', email_exists: 'email_taken', email_not_confirmed: 'not_confirmed', weak_password: 'weak_password', same_password: 'same_password',
  over_email_send_rate_limit: 'email_limit', email_address_not_authorized: 'email_limit' }
const fail = (e: { code?: string; name: string }) => new Error(codes[e.code ?? ''] ?? (e.name === 'AuthRetryableFetchError' ? 'network' : 'unknown'), { cause: e })

/** Пришли по ссылке из письма: сессия уже есть, остаётся задать новый пароль. */
export function NewPassword() {
  const { t } = useI18n(), err = useErrorText(), { endRecovery } = useSession()
  const [password, setPassword] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false); if (error) setError(err(fail(error))); else endRecovery()
  }
  return <Frame onSubmit={submit}><h2 className="text-2xl font-bold">{t('newPassword')}</h2>
    <Field label={t('newPassword')} value={password} onChange={(e) => setPassword(e.target.value)} required type="password" minLength={8} hint={t('passwordHint')} autoComplete="new-password" />
    {error && <p role="alert" className="rounded-xl bg-bad-bg px-4 py-3 text-bad">{error}</p>}
    <Button type="submit" disabled={busy}>{t('savePassword')}</Button></Frame>
}

function Frame({ onSubmit, children }: { onSubmit: (e: React.FormEvent) => void; children: ReactNode }) {
  const { t, lang, setLang } = useI18n()
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <div className="relative flex flex-col justify-between gap-10 overflow-hidden bg-pine p-6 text-white md:w-1/2 md:p-12">
        {/* Радиусы поиска 2, 3 и 5 км — то, как TASY находит курьера */}
        <svg className="absolute -bottom-72 -right-72 size-[520px] md:-bottom-24 md:-right-24 md:size-[640px]" viewBox="0 0 400 400" aria-hidden>
          <g fill="none" stroke="#35c47c"><circle cx="200" cy="200" r="190" opacity=".25" /><circle cx="200" cy="200" r="114" opacity=".5" /><circle cx="200" cy="200" r="76" strokeWidth="2" /></g>
          <circle cx="200" cy="200" r="76" fill="#35c47c" opacity=".12" /><circle cx="200" cy="200" r="9" fill="#fff" className="hidden md:block" />
          <g fill="#35c47c" className="hidden md:block"><circle cx="160" cy="165" r="6" /><circle cx="236" cy="238" r="6" /><circle cx="118" cy="240" r="5" opacity=".6" /><circle cx="250" cy="50" r="5" opacity=".4" /></g>
        </svg>
        <div className="relative flex items-center justify-between"><Logo className="text-white" />
          <button type="button" className="min-h-11 rounded-xl px-3 font-medium hover:bg-white/10" onClick={() => setLang(lang === 'ru' ? 'kk' : 'ru')}>{lang === 'ru' ? 'Қазақша' : 'Русский'}</button></div>
        <h1 className="relative max-w-[13ch] font-display text-[clamp(1.75rem,4.500vw,3.25rem)] font-semibold leading-[1.15]">{t('slogan')}</h1>
      </div>
      <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6 md:p-12">{children}</form>
    </div>
  )
}

export default function Auth() {
  const { t, lang } = useI18n(), err = useErrorText()
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in')
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' })
  const [error, setError] = useState(() => emailLink.expired ? err(new Error('link_expired')) : ''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true)
    try {
      if (mode === 'up' && !/^(7|8)?\d{10}$/.test(f.phone.replace(/\D/g, ''))) throw new Error('bad_phone')
      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(f.email.trim(), { redirectTo: location.origin + '/' })
        if (error) throw fail(error)
        return setSent(true)
      }
      const { data, error } = mode === 'in'
        ? await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password })
        : await supabase.auth.signUp({ email: f.email.trim(), password: f.password, options: { data: { full_name: f.name.trim(), phone: f.phone, lang } } })
      if (error) throw fail(error)
      if (mode === 'up' && !data.session) setSent(true)
    } catch (x) { setError(err(x)) } finally { setBusy(false) }
  }
  const go = (m: typeof mode) => { setMode(m); setError('') }
  const title = mode === 'in' ? 'signIn' : mode === 'up' ? 'signUp' : 'sendLink'
  return <Frame onSubmit={submit}>{sent ? <p className="rounded-2xl bg-mint p-5 text-lg">{t(mode === 'forgot' ? 'checkReset' : 'checkEmail')}</p> : <>
          <h2 className="text-2xl font-bold">{t(mode === 'forgot' ? 'forgot' : title)}</h2>
          {mode === 'up' && <><Field label={t('fullName')} value={f.name} onChange={set('name')} required minLength={2} maxLength={120} autoComplete="name" />
            <Field label={t('phone')} value={f.phone} onChange={set('phone')} required type="tel" placeholder="+7 701 123 45 67" autoComplete="tel" /></>}
          <Field label={t('email')} value={f.email} onChange={set('email')} required type="email" autoComplete="email" />
          {mode !== 'forgot' && <Field label={t('password')} value={f.password} onChange={set('password')} required type="password" minLength={mode === 'up' ? 8 : 1} hint={mode === 'up' ? t('passwordHint') : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} />}
          {error && <p role="alert" className="rounded-xl bg-bad-bg px-4 py-3 text-bad">{error}</p>}
          <Button type="submit" disabled={busy}>{t(title)}</Button>
          {mode === 'in' && <Button kind="link" onClick={() => go('forgot')}>{t('forgot')}</Button>}
          <Button kind="link" onClick={() => go(mode === 'in' ? 'up' : 'in')}>{t(mode === 'in' ? 'noAccount' : mode === 'up' ? 'haveAccount' : 'backToSignIn')}</Button></>}</Frame>
}
