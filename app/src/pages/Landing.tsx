import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useErrorText, useI18n } from '../lib/i18n'
import { useCity, useSession } from '../lib/session'
import { Rider, View } from '../components/scene'
import { Field } from '../components/ui'
import { register } from './Auth'
import handImg from '../assets/hand.webp'
import './landing.css'

const I = ({ d }: { d: string }) => <svg className="i" viewBox="0 0 24 24" aria-hidden><path d={d} /></svg>
const PIN = 'M12 21c4.500-4.500 7-8 7-11a7 7 0 0 0-14 0c0 3 2.500 6.500 7 11zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', SHIELD = 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4', CARD = 'M5.500 5.500h13A2.500 2.500 0 0 1 21 8v8a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 16V8a2.500 2.500 0 0 1 2.500-2.500zM3 10h18M7 15h3',
  BOLT = 'M13 3 5 13.500h6L10 21l8-10.500h-6z', BOX = 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', CLOCK = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2'
const WAY = 'M142 46c4 24-50 16-52 44-1 16-24 14-30 34'

/** Блоки выезжают с боков при прокрутке в обе стороны. При «уменьшить движение» всё просто на месте. */
function useSlides(ready: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ready) return
    const root = ref.current!, poster = root.querySelector('.poster')!, map = root.querySelector<SVGSVGElement>('.map')!
    const calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 860px)')
    const groups = ['h1 > span', '.lead, .cta', '.perks li', '.band h2, .band form', '.route li', '.fact', '.join > *'].map((q) => [...root.querySelectorAll<HTMLElement>(q)])
    root.querySelectorAll<HTMLElement>('.wrap > section > h2').forEach((h) => groups.push([h]))
    const items = groups.flat()
    const place = () => groups.forEach((g) => g.forEach((el, i) => {
      const alternate = narrow.matches || g.length < 4
      el.style.setProperty('--from', String((alternate ? i % 2 === 0 : i < g.length / 2) ? -1 : 1))
      el.style.setProperty('--wait', (narrow.matches ? i % 2 : i) * 80 + 'ms')
    }))
    const look = () => {
      const h = innerHeight, on = poster.getBoundingClientRect().bottom > 0
      // Сдвиг идёт только вбок, поэтому верх и низ блока считаются верно и до его появления.
      const seen = items.map((el) => { const r = el.getBoundingClientRect(); return el.contains(document.activeElement) || (r.top < h * 0.93 && r.bottom > h * 0.04) })
      items.forEach((el, i) => el.classList.toggle('in', seen[i]))
      poster.classList.toggle('off', !on)
      if (on && !calm.matches) map.unpauseAnimations(); else map.pauseAnimations()
    }
    const mode = () => { root.classList.toggle('anim', !calm.matches); if (calm.matches) map.setCurrentTime(3); place(); look() }
    let due = 0
    const queue = () => { due ||= requestAnimationFrame(() => { due = 0; look() }) }
    items.forEach((el) => el.classList.add('slide'))
    mode()
    addEventListener('scroll', queue, { passive: true }); addEventListener('resize', queue); root.addEventListener('focusin', queue)
    narrow.addEventListener('change', place); calm.addEventListener('change', mode)
    return () => { cancelAnimationFrame(due); removeEventListener('scroll', queue); removeEventListener('resize', queue); root.removeEventListener('focusin', queue); narrow.removeEventListener('change', place); calm.removeEventListener('change', mode) }
  }, [ready])
  return ref
}

function Join() {
  const { t, lang } = useI18n(), err = useErrorText()
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' }), [error, setError] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false)
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }), required: true })
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true)
    try { if (!(await register(f, lang))) setSent(true) } catch (x) { setError(err(x)) } finally { setBusy(false) }
  }
  if (sent) return <p role="status" className="text-lg">{t('checkEmail')}</p>
  return (
    <form onSubmit={submit}>
      <div className="fields">
        <Field label={t('fullName')} {...bind('name')} minLength={2} maxLength={120} autoComplete="name" />
        <Field label={t('phone')} {...bind('phone')} type="tel" placeholder="+7 701 123 45 67" autoComplete="tel" />
        <Field label={t('email')} {...bind('email')} type="email" autoComplete="email" />
        <Field label={t('password')} {...bind('password')} type="password" minLength={8} hint={t('passwordHint')} autoComplete="new-password" />
      </div>
      {error && <p role="alert" className="err">{error}</p>}
      <div className="foot"><button className="btn" disabled={busy}>{t('signUp')}</button><Link to="/login">{t('haveAccount')}</Link></div>
    </form>
  )
}

export default function Landing() {
  const { t, lang, setLang } = useI18n(), nav = useNavigate(), city = useCity(), { tariffs } = useSession()
  const [link, setLink] = useState('')
  const tariff = tariffs.find((x) => x.city_id === city?.id && x.kind === 'standard')
  const ref = useSlides(!!(city && tariff))
  const n = tariff?.sender_price ?? 0, m = tariff?.recipient_price ?? 0
  if (!city || !tariff) return <main className="mx-auto max-w-md p-8 text-lg"><p role="alert">{t('e_network')}</p><Link className="mt-4 inline-block font-semibold text-brand-dark underline" to="/login">{t('signIn')}</Link></main>
  const name = lang === 'kk' ? city.name_kk : city.name_ru, km = city.radius_steps_m.map((x) => (x / 1000).toLocaleString('ru-RU')).join(', ')
  const toJoin = () => document.getElementById('join')!.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  const track = (e: FormEvent) => { e.preventDefault(); const code = link.trim().replace(/[?#].*$/, '').split('/').filter(Boolean).pop(); if (code) nav('/t/' + encodeURIComponent(code)) }
  const step = (k: number, p = {}) => <li key={k}><span className="n" aria-hidden>{k}</span><h3>{t('l_step' + k)}</h3><p className="muted">{t('l_step' + k + 'b', p)}</p></li>
  const fact = (icon: string, title: string, text: string) => <li className="fact"><I d={icon} /><h3>{title}</h3><p className="muted">{text}</p></li>
  return (
    <div className="lp" ref={ref}>
      <header className="bar"><div className="wrap"><span className="name"><b>TASY</b><span>{t('l_word')}</span></span>
        <button type="button" className="lang" onClick={() => setLang(lang === 'ru' ? 'kk' : 'ru')}>{lang === 'ru' ? 'Қазақша' : 'Русский'}</button><Link className="btn ghost sm" to="/login">{t('signIn')}</Link></div></header>
      <main>
        <div className="poster"><View /><div className="wrap stage">
          <div className="pitch">
            <h1><span>{t('l_h1')}</span> <span className="or">{t('l_h2')}</span> <span>{t('l_h3', { n })}</span></h1>
            <p className="lead"><I d={CLOCK} /><span>{t('l_lead')}<br /><b>{t('l_split', { n, m })}</b></span></p>
            <div className="cta"><button type="button" className="btn" onClick={toJoin}>{t('l_send')}</button><Link className="btn ghost" to="/login?up&next=courier">{t('becomeCourier')}</Link></div>
          </div>
          <div className="scene" aria-hidden>
            <div className="phone"><img src={handImg} width="720" height="1153" alt="" />
              <div className="screen"><p className="s1">{t('l_phone1')}</p><p className="s2">{t('l_phone2')}</p>
                <svg className="map" viewBox="0 0 200 170" preserveAspectRatio="xMidYMid slice">
                  <rect width="200" height="170" fill="#f3f1ee" /><path d="M118 118h34v30h-34zM22 26h30v24H22z" fill="#dcebc9" />
                  <path d="M-5 60 205 30M-5 112 205 84M-5 158 205 134M36-5 58 175M92-5 112 175M150-5 172 175" stroke="#fff" strokeWidth="7" />
                  <path d={WAY} fill="none" stroke="#b9b4ae" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 8" />
                  <path d={WAY} fill="none" stroke="#e8590c" strokeWidth="4.5" strokeLinecap="round" pathLength={100} strokeDasharray="100" strokeDashoffset="50"><animate attributeName="stroke-dashoffset" dur="7s" repeatCount="indefinite" keyTimes="0;.08;.82;1" values="100;100;0;0" /></path>
                  <path d="M142 50c-10-11-16-17-16-25a16 16 0 0 1 32 0c0 8-6 14-16 25z" fill="#1b1b1b" /><path d="M134 21l8-4 8 4v8l-8 4-8-4zM134 21l8 4 8-4M142 25v8" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
                  <circle cx="60" cy="134" r="15" fill="#e8590c" /><path d="M51 134l9-8 9 8M54 132v9h12v-9" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  <g transform="translate(90 88)"><animateMotion dur="7s" repeatCount="indefinite" calcMode="linear" keyTimes="0;.08;.82;1" keyPoints="0;0;1;1" path="M52-42c4 24-50 16-52 44-1 16-24 14-30 34" />
                    <circle r="14" fill="#1b1b1b" stroke="#fff" strokeWidth="2.5" /><g fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" transform="scale(-.85 .85)"><circle cx="-7" cy="5" r="3" /><circle cx="7" cy="5" r="3" /><path d="M-4 5h8l3-11H3M-10-1h9l3 4" /></g></g>
                </svg>
                <div className="s3"><span>{t('l_phone3')}</span><b>{m} ₸</b><i>{t('codeDrop')}: 4821</i></div></div></div>
            <Rider />
          </div>
        </div></div>
        <div className="perks"><ul className="wrap"><li><I d={BOLT} />{t('l_perk1')}</li><li><I d={PIN} />{t('l_perk2')}</li><li><I d={SHIELD} />{t('l_perk3')}</li><li><I d={CARD} />{t('l_perk4')}</li></ul></div>
        <div className="band"><div className="wrap"><h2>{t('l_track')}</h2>
          <form onSubmit={track}><input value={link} onChange={(e) => setLink(e.target.value)} aria-label={t('trackShare')} placeholder={t('l_trackPh')} autoComplete="off" /><button className="btn">{t('l_trackGo')}</button></form></div></div>
        <div className="wrap">
          <section><h2>{t('l_how')}</h2><ol className="four route">{step(1)}{step(2, { km })}{step(3)}{step(4)}</ol></section>
          <section><h2>{t('l_terms')}</h2><ul className="four">
            {fact(BOX, t('l_weight', { n: tariff.max_weight_kg }), city.parcel_types.filter((x) => x !== 'other').map((x, i) => i ? t(x).toLowerCase() : t(x)).join(', ') + '.')}
            {fact(PIN, t('l_city', { city: name }), t('l_cityB', { km: Math.round(city.service_radius_m / 1000) }))}
            {fact(CARD, t('payment'), t('l_payB', { n, m }))}
            {fact(SHIELD, t('l_safe'), t('l_safeB'))}</ul></section>
          <section id="join"><div className="join"><h2>{t('l_join')}</h2><p className="muted">{t('l_joinB')}</p><Join /></div></section>
        </div>
      </main>
      <footer><div className="wrap">© TASY, {name}</div></footer>
    </div>
  )
}
