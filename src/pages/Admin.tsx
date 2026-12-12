import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { fullName, type Enrolment, type Profile } from '../lib/auth'
import { allRows } from '../lib/adminData'
import { MODULE_IDS, MODULES, usualModules } from '../lib/modules'
import type { GroupCode, ModuleId } from '../content/types'
import { Link } from 'react-router'
import { Alert, Button, Card, Spinner, cx } from '../components/ui'
import { ProgressTable } from './AdminProgress'

type ResetRequest = { id: number; user_id: string; email: string; created_at: string }

const STATUS_STYLE = {
  pending: 'bg-amber-100 text-amber-900',
  approved: 'bg-emerald-100 text-emerald-900',
  rejected: 'bg-rose-100 text-rose-900',
}
const STATUS_ICON = { pending: '⏳', approved: '✓', rejected: '✗' }

export default function Admin() {
  const [profiles, setProfiles] = useState<Profile[] | null>(null)
  const [enrolments, setEnrolments] = useState<Enrolment[]>([])
  const [resets, setResets] = useState<ResetRequest[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  // The new password to pass on: kept here because its request leaves the list once it's done.
  const [passOn, setPassOn] = useState<string | null>(null)
  const [modFilter, setModFilter] = useState<ModuleId | 'all'>('all')
  const [groupFilter, setGroupFilter] = useState<GroupCode | 'all'>('all')

  // Two quick actions refresh the page twice: only the newest refresh may show, or an older, slower one puts old data back.
  const newest = useRef(0)
  const load = useCallback(async () => {
    const mine = ++newest.current
    const people = Promise.all([
      allRows<Profile>((a, b) => supabase.from('profiles').select('*').order('last_name').order('id').range(a, b)),
      allRows<Enrolment>((a, b) => supabase.from('enrolments').select('*').order('requested_at').order('user_id').order('module').range(a, b)),
    ]).catch((e: Error) => e)
    const [pe, r] = await Promise.all([
      people,
      supabase.from('password_reset_requests').select('id,user_id,email,created_at').eq('status', 'pending').order('created_at'),
    ])
    if (mine !== newest.current) return
    if (pe instanceof Error) return setError(pe.message)
    setProfiles(pe[0])
    setEnrolments(pe[1])
    if (r.error) setError(`Could not load the password requests: ${r.error.message}`)
    setResets((r.data as ResetRequest[]) ?? [])
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const byId = useMemo(() => new Map((profiles ?? []).map((p) => [p.id, p])), [profiles])
  const pending = enrolments.filter(
    (e) => e.status === 'pending' && (modFilter === 'all' || e.module === modFilter) && (groupFilter === 'all' || byId.get(e.user_id)?.group_code === groupFilter),
  )

  const decide = async (rows: Enrolment[], status: Enrolment['status']) => {
    setBusy(rows.length === 1 ? `${rows[0].user_id}:${rows[0].module}` : 'all')
    setError(null)
    for (const r of rows) {
      const { error } = await supabase.from('enrolments').update({ status }).eq('user_id', r.user_id).eq('module', r.module)
      if (error) {
        setError(error.message)
        break
      }
    }
    await load()
    setBusy(null)
  }

  if (!profiles)
    return (
      <div className="grid h-64 place-items-center text-brand">
        {error ? <Alert kind="error">{error}</Alert> : <Spinner />}
      </div>
    )

  const learners = profiles.filter((p) => !p.is_admin)

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-6">
      <div>
        <h1 className="text-3xl font-extrabold">Admin</h1>
        <p className="text-ink-soft">Approve module requests, reset passwords and manage learners.</p>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {passOn && (
        <div className="sticky top-2 z-10 rounded-xl bg-emerald-50 p-4 text-emerald-900 shadow ring-1 ring-emerald-300" role="status">
          <p>✓ {passOn}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => setPassOn(null)}>
            I’ve noted it
          </Button>
        </div>
      )}

      {/* ---------- Module requests ---------- */}
      <section aria-labelledby="req">
        <h2 id="req" className="text-2xl font-bold">
          Module requests <span className="text-ink-soft">({enrolments.filter((e) => e.status === 'pending').length} waiting)</span>
        </h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-sm font-semibold">
            Module
            <select
              className="mt-1 block min-h-12 rounded-xl bg-surface px-3 ring-1 ring-line/25"
              value={modFilter}
              onChange={(e) => setModFilter(e.target.value as ModuleId | 'all')}
            >
              <option value="all">All modules</option>
              {MODULE_IDS.map((id) => (
                <option key={id} value={id}>
                  {MODULES[id].title}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Group
            <select
              className="mt-1 block min-h-12 rounded-xl bg-surface px-3 ring-1 ring-line/25"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value as GroupCode | 'all')}
            >
              <option value="all">All groups</option>
              {(['NA', 'NB', 'NC'] as const).map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          {pending.length > 1 && (
            <Button
              variant="success"
              loading={busy === 'all'}
              onClick={() => {
                const unusual = pending.filter((e) => !usualModules(byId.get(e.user_id)?.group_code).includes(e.module))
                const msg = `Approve all ${pending.length} requests shown?` + (unusual.length ? `\n\n${unusual.length} of them are flagged ⚠ (group doesn't usually take that module).` : '')
                if (confirm(msg)) void decide(pending, 'approved')
              }}
            >
              ✓ Approve all {pending.length} shown
            </Button>
          )}
        </div>

        {pending.length === 0 ? (
          <p className="mt-4 text-ink-soft">No requests waiting{modFilter !== 'all' || groupFilter !== 'all' ? ' for this filter' : ''}.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl bg-surface ring-1 ring-line/10">
            <table className="w-full text-left text-sm">
              <thead className="bg-page">
                <tr>
                  <th className="p-2 md:p-3">Name</th>
                  <th className="hidden p-3 md:table-cell">Group</th>
                  <th className="hidden p-3 md:table-cell">Email</th>
                  <th className="p-2 md:p-3">Module</th>
                  <th className="hidden p-3 md:table-cell">Asked</th>
                  <th className="p-2 md:p-3">Decision</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((e) => {
                  const p = byId.get(e.user_id)
                  const unusual = !usualModules(p?.group_code).includes(e.module)
                  const key = `${e.user_id}:${e.module}`
                  return (
                    <tr key={key} className={cx('border-t border-line/10', unusual && 'bg-amber-50')}>
                      <td className="p-2 md:p-3 font-semibold">
                        {p ? `${p.last_name}, ${p.first_name}` : '?'}
                        {/* On a phone these three columns sit under the name, so Approve is on screen without scrolling. */}
                        <span className="block text-xs font-normal break-all text-ink-soft md:hidden">
                          {p?.group_code ?? '–'} · {p?.email} · {new Date(e.requested_at).toLocaleDateString('en-IE')}
                        </span>
                      </td>
                      <td className="hidden p-3 md:table-cell">{p?.group_code ?? '–'}</td>
                      <td className="hidden p-3 md:table-cell">{p?.email}</td>
                      <td className="p-2 md:p-3">
                        {MODULES[e.module].title}
                        {unusual && (
                          <span className="mt-1 block text-xs font-semibold text-amber-900">
                            ⚠ {p?.group_code ?? 'This group'} doesn’t usually take this module: check
                          </span>
                        )}
                      </td>
                      <td className="hidden p-3 whitespace-nowrap md:table-cell">{new Date(e.requested_at).toLocaleDateString('en-IE')}</td>
                      <td className="p-2 md:p-3">
                        <div className="flex flex-col gap-2 whitespace-nowrap md:flex-row">
                          <Button size="sm" variant="success" loading={busy === key} onClick={() => decide([e], 'approved')}>
                            ✓ Approve
                          </Button>
                          <Button size="sm" variant="secondary" disabled={busy === key} onClick={() => decide([e], 'rejected')}>
                            ✗ Reject
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ---------- Password requests ---------- */}
      {resets.length > 0 && (
        <section aria-labelledby="pw" className="rounded-2xl bg-amber-50 p-5 ring-1 ring-amber-200">
          <h2 id="pw" className="text-2xl font-bold">
            🔑 Password requests ({resets.length})
          </h2>
          <p className="text-sm text-ink-soft">Set a new password, then tell the learner in class or on Teams.</p>
          <ul className="mt-3 space-y-3">
            {resets.map((r) => {
              const who = byId.get(r.user_id)
              return (
                <li key={r.id} className="rounded-xl bg-surface p-4 ring-1 ring-line/10">
                  <p className="font-semibold">
                    {who ? fullName(who) : r.email} <span className="font-normal text-ink-soft">· {who?.group_code} · {r.email}</span>
                  </p>
                  <p className="text-xs text-ink-soft">Asked {new Date(r.created_at).toLocaleString('en-IE')}</p>
                  <PasswordForm
                    userId={r.user_id}
                    name={who ? who.first_name : r.email}
                    onDone={(text) => {
                      setPassOn(text)
                      void load()
                    }}
                    onDismiss={async () => {
                      await supabase.from('password_reset_requests').update({ status: 'dismissed', resolved_at: new Date().toISOString() }).eq('id', r.id)
                      await load()
                    }}
                  />
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* ---------- Progress ---------- */}
      <ProgressTable learners={learners} enrolments={enrolments} />

      {/* ---------- Learners ---------- */}
      <section aria-labelledby="learners">
        <h2 id="learners" className="text-2xl font-bold">
          Learners <span className="text-ink-soft">({learners.length})</span>
        </h2>
        <p className="text-sm text-ink-soft">Accounts, module access and passwords. Open a learner for their progress in detail.</p>
        <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {learners.map((p) => (
            <li key={p.id}>
              <LearnerCard learner={p} enrolments={enrolments.filter((e) => e.user_id === p.id)} onChanged={load} onDecide={decide} onPassOn={setPassOn} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function LearnerCard({
  learner,
  enrolments,
  onChanged,
  onDecide,
  onPassOn,
}: {
  learner: Profile
  enrolments: Enrolment[]
  onChanged: () => Promise<void>
  onDecide: (rows: Enrolment[], status: Enrolment['status']) => Promise<void>
  onPassOn: (text: string) => void
}) {
  const [open, setOpen] = useState<'password' | null>(null)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = async () => {
    const typed = prompt(
      `Remove ${fullName(learner)} and delete ALL their data (account, module requests, practice results)? This cannot be undone.\n\nType their last name to confirm:`,
    )
    if (typed === null) return
    if (typed.trim().toLowerCase() !== learner.last_name.trim().toLowerCase()) return setError('The name did not match, so nothing was deleted.')
    setRemoving(true)
    const { error } = await supabase.rpc('admin_delete_learner', { p_user: learner.id })
    setRemoving(false)
    if (error) setError(error.message)
    else await onChanged()
  }

  return (
    <Card>
      <p className="font-bold">
        {learner.last_name}, {learner.first_name} <span className="font-normal text-ink-soft">· {learner.group_code ?? '–'}</span>
      </p>
      <p className="truncate text-sm text-ink-soft">{learner.email}</p>
      <Link to={`/admin/learner/${learner.id}`} className="mt-1 inline-flex min-h-10 items-center text-sm font-semibold text-signal-ink underline-offset-4 hover:underline">
        📊 See progress in detail →
      </Link>
      <ul className="mt-2 flex flex-wrap gap-2">
        {enrolments.map((e) => (
          <li key={e.module} className={cx('rounded-full px-3 py-1 text-xs font-semibold', STATUS_STYLE[e.status])}>
            {STATUS_ICON[e.status]} {MODULES[e.module].short}: {e.status}
            {e.status === 'approved' && (
              <button className="ml-2 cursor-pointer underline" onClick={() => confirm(`Remove ${learner.first_name}'s access to ${MODULES[e.module].title}? Their results are kept.`) && onDecide([e], 'rejected')}>
                remove access
              </button>
            )}
            {e.status === 'rejected' && (
              <button className="ml-2 cursor-pointer underline" onClick={() => onDecide([e], 'approved')}>
                approve
              </button>
            )}
          </li>
        ))}
        {enrolments.length === 0 && <li className="text-xs text-ink-soft">No modules requested</li>}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-line/10 pt-3">
        <Button size="sm" variant="ghost" onClick={() => setOpen(open ? null : 'password')} aria-expanded={open === 'password'}>
          🔑 Reset password
        </Button>
        <Button size="sm" variant="ghost" loading={removing} onClick={remove} className="text-rose-800">
          Remove learner
        </Button>
      </div>
      {open === 'password' && <PasswordForm userId={learner.id} name={learner.first_name} onDone={(text) => { onPassOn(text); void onChanged() }} />}
      {error && <Alert kind="error">{error}</Alert>}
    </Card>
  )
}

/** Admin types a new password for a learner (copied from Study IELTS). */
function PasswordForm({ userId, name, onDone, onDismiss }: { userId: string; name: string; onDone: (text: string) => void; onDismiss?: () => void }) {
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setFailed(null)
    const { error } = await supabase.rpc('admin_set_password', { p_user: userId, p_password: pw })
    setBusy(false)
    if (error) return setFailed(error.message)
    setPw('')
    onDone(`Done. Tell ${name} their new password: ${pw}`)
  }
  return (
    <form onSubmit={submit} className="mt-3">
      <label className="block text-sm font-semibold" htmlFor={`pw-${userId}`}>
        New password for {name}
      </label>
      <div className="mt-1 flex flex-wrap gap-2">
        <input
          id={`pw-${userId}`}
          type="text"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          minLength={8}
          required
          autoComplete="off"
          placeholder="At least 8 characters"
          className="min-h-11 min-w-0 flex-1 rounded-lg bg-surface px-3 ring-1 ring-line/25"
        />
        <Button type="submit" size="sm" loading={busy} disabled={pw.length < 8}>
          Set password
        </Button>
        {onDismiss && (
          <Button type="button" size="sm" variant="secondary" onClick={onDismiss}>
            Dismiss
          </Button>
        )}
      </div>
      {failed && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{failed}</p>}
    </form>
  )
}
