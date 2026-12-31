import { useState } from 'react'
import { supabase } from '../lib/api'
import { useErrorText, useI18n } from '../lib/i18n'
import { Button, Field, Logo } from '../components/ui'

const codes: Record<string, string> = { invalid_credentials: 'bad_login', user_already_exists: 'email_taken', email_exists: 'email_taken', email_not_confirmed: 'not_confirmed', weak_password: 'weak_password' }

export default function Auth() {
  const { t, lang, setLang } = useI18n(), err = useErrorText()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' })
  const [error, setError] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true)
    try {
      if (mode === 'up' && !/^(7|8)?\d{10}$/.test(f.phone.replace(/\D/g, ''))) throw new Error('bad_phone')
      const { data, error } = mode === 'in'
        ? await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password })
        : await supabase.auth.signUp({ email: f.email.trim(), password: f.password, options: { data: { full_name: f.name.trim(), phone: f.phone, lang } } })
      if (error) throw new Error(codes[error.code ?? ''] ?? (error.name === 'AuthRetryableFetchError' ? 'network' : 'unknown'), { cause: error })
      if (mode === 'up' && !data.session) setSent(true)
    } catch (x) { setError(err(x)) } finally { setBusy(false) }
  }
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
      <form onSubmit={submit} className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6 md:p-12">
        {sent ? <p className="rounded-2xl bg-mint p-5 text-lg">{t('checkEmail')}</p> : <>
          <h2 className="text-2xl font-bold">{t(mode === 'in' ? 'signIn' : 'signUp')}</h2>
          {mode === 'up' && <><Field label={t('fullName')} value={f.name} onChange={set('name')} required minLength={2} maxLength={120} autoComplete="name" />
            <Field label={t('phone')} value={f.phone} onChange={set('phone')} required type="tel" placeholder="+7 701 123 45 67" autoComplete="tel" /></>}
          <Field label={t('email')} value={f.email} onChange={set('email')} required type="email" autoComplete="email" />
          <Field label={t('password')} value={f.password} onChange={set('password')} required type="password" minLength={mode === 'up' ? 8 : 1} hint={mode === 'up' ? t('passwordHint') : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} />
          {error && <p role="alert" className="rounded-xl bg-bad-bg px-4 py-3 text-bad">{error}</p>}
          <Button type="submit" disabled={busy}>{t(mode === 'in' ? 'signIn' : 'signUp')}</Button>
          <Button kind="link" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError('') }}>{t(mode === 'in' ? 'noAccount' : 'haveAccount')}</Button></>}
      </form>
    </div>
  )
}
