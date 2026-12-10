import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { GROUPS, MODULE_IDS, MODULES, usualModules } from '../lib/modules'
import type { GroupCode, ModuleId } from '../content/types'
import { Alert, Button, Field, FullPageSpinner, cx } from '../components/ui'

export const COLLEGE_DOMAIN = '@wicklowvec.ie'
export const isCollegeEmail = (e: string) => e.trim().toLowerCase().endsWith(COLLEGE_DOMAIN)

function Shell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
      <h1 className="text-3xl font-extrabold">{title}</h1>
      {subtitle && <p className="mt-2 text-ink-soft">{subtitle}</p>}
      <div className="mt-6">{children}</div>
    </div>
  )
}

function friendly(msg: string) {
  if (/invalid login/i.test(msg)) return 'That email and password don’t match. Try again, or use “Forgot password?”.'
  if (/already registered|already been registered/i.test(msg)) return 'There is already an account with this email. Try signing in.'
  if (/rate limit/i.test(msg)) return 'Too many tries. Please wait a few minutes and try again.'
  // The database refuses the sign-up (college email, name or group missing); Supabase hides the reason.
  if (/database error|COLLEGE_EMAIL_ONLY/i.test(msg)) return `Use your college email (ending in ${COLLEGE_DOMAIN}), and fill in your name and group.`
  if (/email not confirmed/i.test(msg)) return 'This account is not active yet. Ask your lecturer.'
  return msg
}

export function Login() {
  const { loading: authLoading, signedIn } = useAuth()
  const nav = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  if (authLoading) return <FullPageSpinner />
  if (signedIn) return <Navigate to={from ?? '/modules?first=1'} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    setLoading(false)
    if (error) setError(friendly(error.message))
    else nav(from ?? '/modules?first=1', { replace: true })
  }

  return (
    <Shell title="Sign in">
      <form onSubmit={submit} className="space-y-4">
        <Field label="College email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <Alert kind="error">{error}</Alert>}
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Sign in
        </Button>
        <p className="flex flex-wrap justify-between gap-2">
          <Link to="/signup" className="font-semibold text-signal-ink underline">
            Create an account
          </Link>
          <Link to="/forgot" className="font-semibold text-signal-ink underline">
            Forgot password?
          </Link>
        </p>
      </form>
    </Shell>
  )
}

export function Signup() {
  const { loading: authLoading, signedIn } = useAuth()
  const nav = useNavigate()
  // Staff sign up at #/signup?staff=1 (their email must be on the admin_emails list in the database).
  const staff = useSearchParams()[0].has('staff')
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [group, setGroup] = useState<GroupCode | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [modules, setModules] = useState<ModuleId[]>([])
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)

  if (authLoading) return <FullPageSpinner />
  if (signedIn && !done) return <Navigate to="/modules" replace />

  const chooseGroup = (g: GroupCode) => {
    setGroup(g)
    setModules(usualModules(g))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    // Show every problem at once, so the learner can fix them in one go.
    const problems = [
      !staff && (!first.trim() || !last.trim()) && 'Enter your first name and last name.',
      !staff && !group && 'Choose your group (NA, NB or NC).',
      !staff && !isCollegeEmail(email) && `Use your college email: it ends in ${COLLEGE_DOMAIN}.`,
      password.length < 8 && 'Use at least 8 characters for your password.',
    ].filter(Boolean)
    if (problems.length) return setError(problems.join(' '))
    setLoading(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { first_name: first.trim(), last_name: last.trim(), group_code: group, modules } },
    })
    setLoading(false)
    if (error) return setError(friendly(error.message))
    if (data.session) nav('/modules', { replace: true })
    else setDone(true)
  }

  if (done)
    return (
      <Shell title="Account created">
        <Alert kind="ok">Your account was created. Sign in to see your modules.</Alert>
        <Link to="/login" className="mt-4 inline-block font-semibold text-signal-ink underline">
          Go to sign in
        </Link>
      </Shell>
    )

  return (
    <Shell
      title={staff ? 'Staff sign-up' : 'Create your account'}
      subtitle={staff ? 'For lecturers whose email is on the staff list.' : 'Your lecturer approves each module before it opens.'}
    >
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" autoComplete="given-name" required={!staff} value={first} onChange={(e) => setFirst(e.target.value)} maxLength={60} />
          <Field label="Last name" autoComplete="family-name" required={!staff} value={last} onChange={(e) => setLast(e.target.value)} maxLength={60} />
        </div>

        {!staff && (
          <fieldset>
            <legend className="mb-1 font-semibold">Your group</legend>
            <div className="grid gap-2" role="radiogroup">
              {GROUPS.map((g) => (
                <label
                  key={g.id}
                  className={cx(
                    'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-4 py-2 ring-1 transition',
                    group === g.id ? 'bg-emerald-50 ring-2 ring-brand' : 'bg-surface ring-line/20 hover:bg-line/5',
                  )}
                >
                  <input type="radio" name="group" className="h-5 w-5 accent-brand" checked={group === g.id} onChange={() => chooseGroup(g.id)} />
                  <span>{g.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <Field
          label={staff ? 'Staff email' : 'College email'}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          hint={staff ? undefined : `It ends in ${COLLEGE_DOMAIN}`}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="At least 8 characters"
        />

        {!staff && group && (
          <fieldset className="fade-up">
            <legend className="mb-1 font-semibold">Modules to join</legend>
            <p className="mb-2 text-sm text-ink-soft">
              {modules.length ? 'We ticked the modules your group takes. Change them if you need to.' : 'Tick any module you take.'}
            </p>
            <div className="grid gap-2">
              {MODULE_IDS.map((id) => (
                <label key={id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-surface px-4 py-2 ring-1 ring-line/20">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-brand"
                    checked={modules.includes(id)}
                    onChange={(e) => setModules((ms) => (e.target.checked ? [...ms, id] : ms.filter((x) => x !== id)))}
                  />
                  <span>
                    {MODULES[id].title} <span className="text-sm text-ink-soft">({MODULES[id].code})</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {error && <Alert kind="error">{error}</Alert>}
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Create account
        </Button>
        <p className="text-sm text-ink-soft">
          We keep only your name, group, college email and your practice results.{' '}
          <Link to="/privacy" className="font-semibold text-signal-ink underline">
            Read the privacy notice
          </Link>
          .
        </p>
        <p>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-signal-ink underline">
            Sign in
          </Link>
        </p>
      </form>
    </Shell>
  )
}

export function Forgot() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const { error } = await supabase.rpc('request_password_reset', { p_email: email.trim() })
    setLoading(false)
    if (error) setError('Something went wrong. Please try again in a minute.')
    else setSent(true)
  }

  return (
    <Shell title="Forgot your password?" subtitle="Send a request to your lecturer. They will set a new password and tell you what it is.">
      {sent ? (
        <Alert kind="ok">Request sent. Your lecturer will set a new password for {email} and tell you in class or on Teams.</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="College email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <Alert kind="error">{error}</Alert>}
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Send request
          </Button>
        </form>
      )}
      <p className="mt-6">
        <Link to="/login" className="font-semibold text-signal-ink underline">
          Back to sign in
        </Link>
      </p>
    </Shell>
  )
}
