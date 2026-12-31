import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { money, useErrorText, useI18n } from '../lib/i18n'
import type { CourierCard, PayInfo, Status } from '../lib/api'

const kinds = {
  main: 'bg-leaf text-white hover:bg-leaf-dark', dark: 'bg-pine text-white hover:bg-[#052e1f]', soft: 'bg-mint text-pine hover:bg-[#d3eedc]',
  plain: 'bg-field text-ink hover:bg-[#e6ede8]', bad: 'bg-bad-bg text-bad hover:bg-[#fadcda]', link: 'text-leaf underline-offset-4 hover:underline !min-h-11 !px-1',
}
export function Button({ kind = 'main', small, className = '', onClick, children, ...p }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { kind?: keyof typeof kinds; small?: boolean; onClick?: () => unknown }) {
  const [busy, setBusy] = useState(false)
  const alive = useRef(true); useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const toast = useToast(), err = useErrorText()
  // Кнопка сама ждёт завершения действия: двойное нажатие невозможно, ошибка всегда видна.
  const run = async () => { if (busy || !onClick) return; setBusy(true); try { await onClick() } catch (e) { toast(err(e), true) } finally { if (alive.current) setBusy(false) } }
  return (
    <button type="button" {...p} onClick={onClick ? run : undefined} disabled={p.disabled || busy} aria-busy={busy}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-colors disabled:opacity-50 ${small ? 'min-h-11 px-4 text-[15px]' : 'min-h-14 px-6 text-[17px]'} ${kinds[kind]} ${className}`}>
      {children}
    </button>
  )
}
export function Field({ label, hint, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[15px] font-medium">{label}</span>
      <input {...p} className="h-13 w-full rounded-xl border border-transparent bg-field px-4 text-[17px] placeholder:text-soft focus:border-leaf focus:bg-white focus:outline-none" />
      {hint && <span className="mt-1 block text-sm text-soft">{hint}</span>}
    </label>
  )
}
export function Choice<V extends string | number>({ label, value, options, onChange, cols = 'grid-cols-3' }: { label: string; value: V | null; options: { value: V; label: string; hint?: string }[]; onChange: (v: V) => void; cols?: string }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[15px] font-medium">{label}</legend>
      <div className={`grid gap-2 ${cols}`}>
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
            className={`min-h-12 rounded-xl border-2 px-2 py-2 text-[15px] font-medium leading-tight ${o.value === value ? 'border-leaf bg-mint text-pine' : 'border-transparent bg-field'}`}>
            {o.label}{o.hint && <span className="block text-[13px] font-normal text-soft">{o.hint}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
export const Select = ({ label, children, ...p }: { label: string; children: ReactNode } & React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <label className="block"><span className="mb-1.5 block text-[15px] font-medium">{label}</span>
    <select {...p} className="h-13 w-full rounded-xl bg-field px-3 text-[17px]">{children}</select></label>
)

type Toast = { id: number; text: string; bad?: boolean }
const ToastCtx = createContext<(text: string, bad?: boolean) => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function Toasts({ children }: { children: ReactNode }) {
  const [list, set] = useState<Toast[]>([])
  const add = useCallback((text: string, bad?: boolean) => {
    const id = Math.random(); set((l) => [...l.filter((x) => x.text !== text).slice(-2), { id, text, bad }]); setTimeout(() => set((l) => l.filter((x) => x.id !== id)), 5000)
  }, [])
  return <ToastCtx value={add}>{children}
    <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-[2000] flex flex-col items-center gap-2 px-4">
      {list.map((x) => <div key={x.id} className={`max-w-md rounded-2xl px-5 py-3 text-[15px] font-medium text-white shadow-lg ${x.bad ? 'bg-bad' : 'bg-pine'}`}>{x.text}</div>)}
    </div></ToastCtx>
}

export const Logo = ({ className = 'text-pine' }: { className?: string }) => (
  <span className={`inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight ${className}`}>
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><g fill="none" stroke="currentColor" strokeWidth="2"><circle cx="13" cy="13" r="11.500" opacity=".35" /><circle cx="13" cy="13" r="7.500" opacity=".7" /></g><circle cx="13" cy="13" r="3.500" fill="currentColor" /></svg>TASY</span>
)
/** Карта и панель: на телефоне панель снизу, на широком экране — слева. */
export function MapScreen({ map, children, top }: { map: ReactNode; children: ReactNode; top?: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col md:flex-row-reverse">
      <div className="relative min-h-[34dvh] flex-1">{map}{top && <div className="pointer-events-none absolute inset-x-0 top-0 z-[1001] flex items-start justify-between p-3 md:hidden [&>*]:pointer-events-auto">{top}</div>}</div>
      <section className="relative z-[1002] -mt-5 max-h-[66dvh] overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:mt-0 md:h-full md:max-h-none md:w-[430px] md:shrink-0 md:rounded-none md:border-r md:border-line md:p-7">
        {top && <div className="mb-6 hidden items-center justify-between md:flex">{top}</div>}{children}
      </section>
    </div>
  )
}
export const RoundLink = ({ to, label, children }: { to: string; label: string; children: ReactNode }) => (
  <Link to={to} aria-label={label} title={label} className="grid size-12 place-items-center rounded-full bg-white text-pine shadow-md md:bg-field md:shadow-none">{children}</Link>
)
const path = (d: string) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
export const icons = { user: path('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6'), back: path('M15 5l-7 7 7 7'), clock: path('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2'), target: path('M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 2v3M12 19v3M2 12h3M19 12h3') }
export const Page = ({ title, back, children }: { title: string; back: string; children: ReactNode }) => {
  const { t } = useI18n()
  return <main className="mx-auto min-h-dvh max-w-xl p-5"><header className="mb-6 flex items-center gap-3"><Link to={back} aria-label={t('back')} className="grid size-11 place-items-center rounded-full bg-field">{icons.back}</Link><h1 className="text-2xl font-bold">{title}</h1></header>{children}</main>
}
export const Loading = () => { const { t } = useI18n(); return <div className="grid min-h-40 place-items-center p-8 text-soft">{t('loading')}</div> }

const tone = (s: Status) => s === 'completed' ? 'bg-mint text-pine' : s === 'cancelled' ? 'bg-field text-soft' : s === 'no_courier' ? 'bg-warn-bg text-warn' : 'bg-leaf text-white'
export const StatusTag = ({ status }: { status: Status }) => { const { t } = useI18n(); return <span className={`inline-block rounded-lg px-2.5 py-1 text-sm font-medium ${tone(status)}`}>{t('s_' + status)}</span> }

/** Чек, разорванный пополам: главное про цену TASY видно без слов. */
export function SplitReceipt({ sender, recipient, senderInfo, recipientInfo, asCourier }: { sender: number; recipient: number; senderInfo?: PayInfo; recipientInfo?: PayInfo; asCourier?: boolean }) {
  const { t } = useI18n()
  const half = (label: string, n: number, info?: PayInfo) => (
    <div className="flex-1 px-4 py-4"><div className="text-sm text-[#c5e6d2]">{label}</div><div className="num mt-1 font-display text-2xl font-semibold">{money(n)}</div>
      {info && <div className={`mt-1 text-sm ${info.status === 'paid' ? 'text-[#7fe3ad]' : 'text-[#ffd898]'}`}>{t('pay_' + info.status)}</div>}</div>)
  return (
    <div className="rounded-2xl bg-pine text-white">
      <div className="relative flex">{half(asCourier ? t('sender') : t('youPay'), sender, senderInfo)}
        <div className="relative w-0 border-l-2 border-dashed border-white/40"><i className="absolute -left-[11px] -top-2.5 size-5 rounded-full bg-white" /></div>{half(asCourier ? t('recipient') : t('theyPay'), recipient, recipientInfo)}</div>
      <div className="flex justify-between border-t border-white/15 px-4 py-3 text-[15px]"><span>{t('total')}</span><b className="num">{money(sender + recipient)}</b></div>
    </div>
  )
}
export function CodeCard({ title, hint, code }: { title: string; hint: string; code: string }) {
  return <div className="flex items-center justify-between gap-4 rounded-2xl bg-mint p-4"><div><div className="font-semibold text-pine">{title}</div><div className="text-sm text-soft">{hint}</div></div>
    <div className="num font-display text-3xl font-bold tracking-wider text-pine" data-testid="code">{code}</div></div>
}
export function CourierInfo({ c }: { c: CourierCard }) {
  const { t } = useI18n()
  return (
    <div className="flex items-center gap-4">
      {c.photo_url ? <img src={c.photo_url} alt="" className="size-16 rounded-2xl object-cover" /> : <div className="grid size-16 place-items-center rounded-2xl bg-mint font-display text-2xl font-bold text-pine">{c.name.trim()[0]}</div>}
      <div className="min-w-0 flex-1"><div className="truncate text-lg font-semibold">{c.name}</div>
        <div className="text-[15px] text-soft">{t(c.transport)}</div>
        <div className="text-[15px]">{c.rating ? <><b className="num">★ {Number(c.rating).toFixed(1)}</b> <span className="text-soft">({c.reviews_count})</span></> : <span className="text-soft">{t('newCourier')}</span>}</div></div>
      {c.phone && <a href={'tel:' + c.phone} className="inline-flex min-h-12 items-center rounded-2xl bg-mint px-4 font-semibold text-pine">{t('call')}</a>}
    </div>
  )
}
export function Points({ from, to }: { from: string; to: string }) {
  const { t } = useI18n()
  return (
    <ul className="relative space-y-3 before:absolute before:bottom-6 before:left-[8px] before:top-6 before:w-0.5 before:bg-line">
      <li className="relative flex gap-3"><i className="relative mt-1 size-[18px] shrink-0 rounded-full border-[5px] border-leaf bg-white" /><div><div className="text-sm text-soft">{t('whereFrom')}</div><div className="font-medium">{from}</div></div></li>
      <li className="relative flex gap-3"><i className="relative mt-1 size-[18px] shrink-0 rounded-[5px] bg-pine" /><div><div className="text-sm text-soft">{t('whereTo')}</div><div className="font-medium">{to}</div></div></li>
    </ul>
  )
}
