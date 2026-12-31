import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { emailLink, supabase } from '../lib/api'
import { useErrorText, useI18n, type Lang } from '../lib/i18n'
import { useSession } from '../lib/session'
import { Button, Field, Logo } from '../components/ui'
import riderImg from '../assets/rider.webp'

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
  return <Frame onSubmit={submit}><h1 className="title">{t('newPassword')}</h1>
    <Field label={t('newPassword')} value={password} onChange={(e) => setPassword(e.target.value)} required type="password" minLength={8} hint={t('passwordHint')} autoComplete="new-password" />
    {error && <p role="alert" className="rounded-xl bg-bad-bg px-4 py-3 text-bad">{error}</p>}
    <Button type="submit" disabled={busy}>{t('savePassword')}</Button></Frame>
}

function Frame({ onSubmit, children }: { onSubmit: (e: React.FormEvent) => void; children: ReactNode }) {
  const { t, lang, setLang } = useI18n()
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-[960px] items-center justify-between px-5 py-3"><Link to="/" aria-label="TASY"><Logo /></Link>
        <button type="button" className="min-h-11 px-3 font-medium" onClick={() => setLang(lang === 'ru' ? 'kk' : 'ru')}>{lang === 'ru' ? 'Қазақша' : 'Русский'}</button></header>
      <main className="mx-auto max-w-[960px] px-4 pb-8 md:pt-6"><div className="grid overflow-hidden rounded-3xl bg-white md:grid-cols-2">
        <div className="flex items-center justify-between gap-4 overflow-hidden bg-brand px-6 pt-5 text-white md:flex-col md:items-start md:pt-9">
          <p className="title pb-5 md:!text-[3.4rem]">{t('slogan')}</p><img src={riderImg} width="900" height="1011" alt="" className="-mb-2 w-32 shrink-0 self-end md:-mb-6 md:w-[92%] md:self-center" /></div>
        <form onSubmit={onSubmit} className="flex flex-col justify-center gap-4 p-6 md:p-9">{children}</form></div></main>
    </div>
  )
}

type NewUser = { name: string; phone: string; email: string; password: string }
/** true — вошли сразу, false — сначала нужно подтвердить почту. */
export async function register(f: NewUser, lang: Lang) {
  if (!/^(7|8)?\d{10}$/.test(f.phone.replace(/\D/g, ''))) throw new Error('bad_phone')
  const { data, error } = await supabase.auth.signUp({ email: f.email.trim(), password: f.password, options: { data: { full_name: f.name.trim(), phone: f.phone, lang } } })
  if (error) throw fail(error)
  return !!data.session
}

export default function Auth({ up }: { up?: boolean }) {
  const { t, lang } = useI18n(), err = useErrorText()
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>(() => up ? 'up' : 'in')
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' })
  const [error, setError] = useState(() => emailLink.expired ? err(new Error('link_expired')) : ''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true)
    try {
      if (mode === 'up') { if (!(await register(f, lang))) setSent(true); return }
      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(f.email.trim(), { redirectTo: location.origin + '/' })
        if (error) throw fail(error)
        return setSent(true)
      }
      const { error } = await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password })
      if (error) throw fail(error)
    } catch (x) { setError(err(x)) } finally { setBusy(false) }
  }
  const go = (m: typeof mode) => { setMode(m); setError('') }
  const title = mode === 'in' ? 'signIn' : mode === 'up' ? 'signUp' : 'sendLink'
  return <Frame onSubmit={submit}>{sent ? <p className="rounded-2xl bg-ok-bg p-5 text-lg text-ok">{t(mode === 'forgot' ? 'checkReset' : 'checkEmail')}</p> : <>
          <h1 className="title">{t(mode === 'forgot' ? 'forgot' : title)}</h1>
          {mode === 'up' && <><Field label={t('fullName')} value={f.name} onChange={set('name')} required minLength={2} maxLength={120} autoComplete="name" />
            <Field label={t('phone')} value={f.phone} onChange={set('phone')} required type="tel" placeholder="+7 701 123 45 67" autoComplete="tel" /></>}
          <Field label={t('email')} value={f.email} onChange={set('email')} required type="email" autoComplete="email" />
          {mode !== 'forgot' && <Field label={t('password')} value={f.password} onChange={set('password')} required type="password" minLength={mode === 'up' ? 8 : 1} hint={mode === 'up' ? t('passwordHint') : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} />}
          {error && <p role="alert" className="rounded-xl bg-bad-bg px-4 py-3 text-bad">{error}</p>}
          <Button type="submit" disabled={busy}>{t(title)}</Button>
          {mode === 'in' && <Button kind="link" onClick={() => go('forgot')}>{t('forgot')}</Button>}
          <Button kind="link" onClick={() => go(mode === 'in' ? 'up' : 'in')}>{t(mode === 'in' ? 'noAccount' : mode === 'up' ? 'haveAccount' : 'backToSignIn')}</Button></>}</Frame>
}
