import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import type { ModuleInfo } from '../lib/modules'

export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ')

type Variant = 'primary' | 'secondary' | 'ghost' | 'success' | 'danger'
type Size = 'md' | 'lg' | 'sm'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-mod text-white hover:brightness-110 shadow-sm',
  secondary: 'bg-surface text-ink ring-1 ring-line/20 hover:bg-mod-tint',
  ghost: 'text-ink-soft hover:bg-line/5 underline-offset-4 hover:underline',
  success: 'bg-emerald-700 text-white hover:bg-emerald-800',
  danger: 'bg-rose-700 text-white hover:bg-rose-800',
}
const SIZE: Record<Size, string> = {
  sm: 'min-h-11 px-3 text-sm',
  md: 'min-h-12 px-5',
  lg: 'min-h-14 px-6 text-lg',
}
const base =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button {...props} disabled={props.disabled || loading} className={cx(base, VARIANT[variant], SIZE[size], className)}>
      {loading && <Spinner className="h-5 w-5" />}
      {children}
    </button>
  )
}

export function ButtonLink({ variant = 'primary', size = 'md', className, ...props }: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link {...props} className={cx(base, VARIANT[variant], SIZE[size], className)} />
}

export function Spinner({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg className={cx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

export function FullPageSpinner() {
  return (
    <div className="grid min-h-[60vh] place-items-center text-brand" role="status" aria-label="Loading">
      <Spinner />
    </div>
  )
}

export function Card({ className, children, style }: { className?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <div className={cx('rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-line/10', className)} style={style}>
      {children}
    </div>
  )
}

export function Alert({ kind, children }: { kind: 'error' | 'ok' | 'info'; children: ReactNode }) {
  const style = {
    error: 'bg-rose-50 text-rose-800 ring-rose-200',
    ok: 'bg-emerald-50 text-emerald-900 ring-emerald-200',
    info: 'bg-amber-50 text-amber-900 ring-amber-200',
  }[kind]
  return (
    <p role={kind === 'error' ? 'alert' : 'status'} className={cx('fade-up rounded-xl px-4 py-3 ring-1', style)}>
      {kind === 'error' ? '✗ ' : kind === 'ok' ? '✓ ' : ''}
      {children}
    </p>
  )
}

export function Field({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block font-semibold">{label}</span>
      <input
        {...props}
        className="min-h-12 w-full rounded-xl bg-surface px-4 py-2 outline-none ring-1 ring-line/25 transition focus:ring-2 focus:ring-brand-accent"
      />
      {hint && <span className="mt-1 block text-sm text-ink-soft">{hint}</span>}
    </label>
  )
}

/** Sets the module colours for everything inside it. */
export function ModuleTheme({ m, children }: { m: Pick<ModuleInfo, 'colors'>; children: ReactNode }) {
  const style = { '--mod-dark': m.colors.dark, '--mod-accent': m.colors.accent, '--mod-tint': m.colors.tint } as CSSProperties
  return <div style={style}>{children}</div>
}

export function Logo({ light }: { light?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-2 font-extrabold tracking-tight', light ? 'text-white' : 'text-brand')}>
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-xs text-white ring-2 ring-white/30">BIFE</span>
      <span className="text-lg">Exam Practice</span>
    </span>
  )
}
