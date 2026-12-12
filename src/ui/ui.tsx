import { ChevronDown, X } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { moneyEditable, parseMoney } from '../domain/format'
import type { Bucket } from '../domain/ledger'

export const cx = (...c: (string | false | null | undefined | 0)[]) => c.filter(Boolean).join(' ')

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

export function Button({
  variant = 'secondary',
  icon,
  className,
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: ReactNode }) {
  return (
    <button
      {...p}
      className={cx(
        'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed',
        variant === 'primary' && 'bg-brand-800 hover:bg-brand-900 disabled:bg-line disabled:text-muted text-white',
        variant === 'secondary' && 'border-line text-ink hover:bg-wash border bg-white disabled:opacity-50',
        variant === 'ghost' && 'text-muted hover:bg-wash hover:text-ink disabled:opacity-50',
        variant === 'danger' && 'bg-bad disabled:bg-line disabled:text-muted text-white hover:bg-red-800',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cx('shadow-card rounded-2xl bg-white', className)}>{children}</section>
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-6 pt-5 pb-2">
      <h2 className="text-base font-semibold">{children}</h2>
      {action}
    </div>
  )
}

type Tone = 'neutral' | 'brand' | 'ok' | 'warn' | 'bad' | 'severe'

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        tone === 'neutral' && 'bg-wash text-muted',
        tone === 'brand' && 'bg-brand-50 text-brand-800',
        tone === 'ok' && 'text-good bg-emerald-50',
        tone === 'warn' && 'bg-amber-50 text-amber-800',
        tone === 'bad' && 'bg-orange-50 text-orange-800',
        tone === 'severe' && 'text-bad bg-red-50',
        className,
      )}
    >
      {children}
    </span>
  )
}

export function OverdueBadge({ days }: { days: number }) {
  if (days <= 0) return <Badge tone="ok">Al día</Badge>
  const tone: Tone = days <= 30 ? 'warn' : days <= 60 ? 'bad' : 'severe'
  return (
    <Badge tone={tone}>
      {days} {days === 1 ? 'día' : 'días'} vencida
    </Badge>
  )
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: ReactNode
  hint?: ReactNode
  error?: string
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cx('flex flex-col gap-1.5', className)}>
      <span className="text-muted text-[13px] font-medium">{label}</span>
      {children}
      {error ? <span className="text-bad text-xs">{error}</span> : hint ? <span className="text-muted text-xs">{hint}</span> : null}
    </label>
  )
}

const inputStyle =
  'min-h-10 w-full rounded-lg border border-line bg-white px-3 text-[15px] text-ink placeholder:text-slate-400 focus:border-brand-700 focus:outline-none disabled:bg-wash'

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputStyle, className)} />
}

export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cx('relative block', className)}>
      <select {...p} className={cx(inputStyle, 'cursor-pointer appearance-none pr-10 text-ellipsis')}>
        {children}
      </select>
      <ChevronDown size={16} className="text-muted pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2" />
    </span>
  )
}

export function MoneyInput({
  value,
  onValueChange,
  className,
  ...p
}: { value: number; onValueChange: (cents: number) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(value ? moneyEditable(value) : '')
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) setText(value ? moneyEditable(value) : '')
  }, [value, focused])
  return (
    <div className="relative">
      <span className="text-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2">$</span>
      <input
        {...p}
        inputMode="decimal"
        className={cx(inputStyle, 'num pl-7 text-right', className)}
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false)
          const c = parseMoney(text)
          onValueChange(Number.isNaN(c) ? 0 : c)
        }}
        onChange={(e) => {
          setText(e.target.value)
          const c = parseMoney(e.target.value)
          if (!Number.isNaN(c)) onValueChange(c)
        }}
      />
    </div>
  )
}

export function Modal({
  onClose,
  title,
  subtitle,
  width = 'max-w-2xl',
  footer,
  children,
}: {
  onClose: () => void
  title: ReactNode
  subtitle?: ReactNode
  width?: string
  footer?: ReactNode
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    ref.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [onClose])
  return (
    <div
      className="bg-ink/40 fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        tabIndex={-1}
        aria-modal
        aria-labelledby={titleId}
        className={cx('flex max-h-[94vh] w-full flex-col rounded-t-2xl bg-white shadow-2xl outline-none sm:rounded-2xl', width)}
      >
        <header className="border-rule flex items-start justify-between gap-4 border-b px-6 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            {subtitle && <p className="text-muted mt-0.5 truncate text-sm">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="text-muted hover:bg-wash -mr-2 rounded-lg p-2" aria-label="Cerrar">
            <X size={18} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="border-rule flex flex-wrap items-center justify-end gap-2 border-t px-6 py-3.5">{footer}</footer>}
      </div>
    </div>
  )
}

export function Tabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { id: T; label: ReactNode }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="border-rule flex [scrollbar-width:none] gap-1 overflow-x-auto overflow-y-hidden border-b px-3" role="tablist">
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={cx(
            '-mb-px min-h-11 border-b-2 px-3 text-sm font-medium whitespace-nowrap',
            value === o.id ? 'border-brand-800 text-brand-800' : 'text-muted hover:text-ink border-transparent',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="text-muted max-w-sm text-sm">{children}</div>}
    </div>
  )
}

type Toast = { id: number; content: ReactNode; tone: 'ok' | 'error' | 'info' }
const ToastContext = createContext<(content: ReactNode, tone?: Toast['tone']) => void>(() => {})
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const show = useCallback((content: ReactNode, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, content, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500)
  }, [])
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="no-print pointer-events-none fixed right-4 bottom-4 left-4 z-[60] flex flex-col items-end gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cx(
              'pointer-events-auto max-w-md rounded-xl px-4 py-3 text-sm shadow-lg',
              t.tone === 'ok' && 'bg-ink text-white',
              t.tone === 'error' && 'bg-bad text-white',
              t.tone === 'info' && 'bg-ink text-white',
            )}
          >
            {t.content}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const BUCKET_COLOR: Record<Bucket, string> = {
  current: 'bg-brand-700',
  d1_30: 'bg-late-1',
  d31_60: 'bg-late-2',
  d61_90: 'bg-late-3',
  d90: 'bg-late-4',
}

export function BucketBar({ values, height = 'h-3', className }: { values: Record<Bucket, number>; height?: string; className?: string }) {
  const total = Object.values(values).reduce((s, v) => s + Math.max(0, v), 0)
  if (total <= 0) return <div className={cx('bg-wash w-full rounded-full', height, className)} />
  return (
    <div className={cx('bg-wash flex w-full overflow-hidden rounded-full', height, className)}>
      {(Object.keys(BUCKET_COLOR) as Bucket[]).map((k) =>
        values[k] > 0 ? <div key={k} className={BUCKET_COLOR[k]} style={{ width: `${(values[k] / total) * 100}%` }} /> : null,
      )}
    </div>
  )
}
