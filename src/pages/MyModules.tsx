import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { useAuth } from '../lib/auth'
import { MODULE_IDS, MODULES } from '../lib/modules'
import type { ModuleId } from '../content/types'
import { Alert, Button, Card, cx } from '../components/ui'
import { ModuleIcon } from '../components/Icons'

export function MyModules() {
  const { profile, enrolments, requestModule } = useAuth()
  const [params] = useSearchParams()
  const [joining, setJoining] = useState(false)
  const [busy, setBusy] = useState<ModuleId | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Approval is re-checked by AuthProvider (on return to the tab and every 30 s) while a request is pending.

  if (!profile) return null
  const approved = enrolments.filter((e) => e.status === 'approved')
  // A learner with one module goes straight to it after signing in.
  if (params.has('first') && !profile.is_admin && approved.length === 1 && MODULES[approved[0].module].ready)
    return <Navigate to={`/${approved[0].module}`} replace />

  const order = { approved: 0, pending: 1, rejected: 2 }
  const mine = [...enrolments].sort((a, b) => order[a.status] - order[b.status])
  const notJoined = MODULE_IDS.filter((id) => !enrolments.some((e) => e.module === id))

  const join = async (id: ModuleId) => {
    setBusy(id)
    setError(null)
    try {
      await requestModule(id)
    } catch {
      setError('Could not send the request. Please try again.')
    }
    setBusy(null)
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
      <h1 className="text-3xl font-extrabold">My modules</h1>
      <p className="mt-1 text-ink-soft">
        Hi {profile.first_name || 'there'}.{' '}
        {mine.some((e) => e.status === 'approved' && MODULES[e.module].ready)
          ? 'Choose a module to practise.'
          : mine.some((e) => e.status === 'pending')
            ? 'Your lecturer approves each module request, usually before your next class. This page updates by itself when they do.'
            : 'Join a module below to start.'}
      </p>

      {profile.is_admin && (
        <Alert kind="info">
          You are the admin. <Link to="/admin" className="font-semibold underline">Open the admin page</Link> to approve requests. You can preview
          any module below; your preview answers stay in this browser.
        </Alert>
      )}

      <ul className="mt-6 grid gap-4">
        {mine.map((e) => {
          const m = MODULES[e.module]
          const open = e.status === 'approved' && m.ready
          const body = (
            <Card className={cx('flex gap-4 transition', open ? 'hover:shadow-md hover:ring-line/25' : 'opacity-70')}>
              <span className="circuit grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl text-white" style={{ backgroundColor: m.colors.dark, ['--trace' as string]: m.colors.accent }}>
                <ModuleIcon id={e.module} className="h-8 w-8" />
              </span>
              <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink-soft">
                <span className="font-mono">{m.code}</span> · {m.level}
              </p>
              <h2 className="text-xl font-bold">{m.title}</h2>
              <p className="mt-1 text-sm text-ink-soft">Theory exam: {m.exam}</p>
              <p className="mt-2 font-semibold">
                {e.status === 'pending' && '⏳ Waiting for approval'}
                {e.status === 'rejected' && '✗ Not approved. Ask your lecturer.'}
                {e.status === 'approved' && (m.ready ? <span className="text-signal-ink">Open →</span> : 'Practice opens soon')}
              </p>
              </div>
            </Card>
          )
          return <li key={e.module}>{open ? <Link to={`/${e.module}`} className="block rounded-2xl">{body}</Link> : body}</li>
        })}
        {profile.is_admin &&
          MODULE_IDS.filter((id) => MODULES[id].ready && !enrolments.some((e) => e.module === id)).map((id) => (
            <li key={id}>
              <Link to={`/${id}`} className="block rounded-2xl">
                <Card className="border-l-8" style={{ borderLeftColor: MODULES[id].colors.dark }}>
                  <h2 className="text-xl font-bold">{MODULES[id].title}</h2>
                  <p className="mt-2 font-semibold text-signal-ink">Preview as admin →</p>
                </Card>
              </Link>
            </li>
          ))}
      </ul>

      {mine.length === 0 && !profile.is_admin && <p className="mt-4">You have not joined any modules yet.</p>}

      {notJoined.length > 0 && (
        <div className="mt-8">
          {!joining ? (
            <Button variant="secondary" onClick={() => setJoining(true)}>
              + Join another module
            </Button>
          ) : (
            <Card className="fade-up">
              <h2 className="text-lg font-bold">Join another module</h2>
              <p className="text-sm text-ink-soft">Your lecturer approves each request.</p>
              <ul className="mt-3 grid gap-2">
                {notJoined.map((id) => (
                  <li key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-page px-4 py-2">
                    <span>
                      {MODULES[id].title} <span className="text-sm text-ink-soft">({MODULES[id].code})</span>
                    </span>
                    <Button size="sm" loading={busy === id} onClick={() => join(id)}>
                      Ask to join
                    </Button>
                  </li>
                ))}
              </ul>
              {error && <Alert kind="error">{error}</Alert>}
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
