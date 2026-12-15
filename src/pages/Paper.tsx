// A practice exam in real exam conditions: one timer, no hints, answers autosave. Then the learner
// self-marks in the same two steps as lesson practice (tick the points, then check with the model answers).
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../lib/auth'
import { useModuleAccess, useModuleContent } from '../lib/access'
import { MODULES } from '../lib/modules'
import { extendPaper, loadPapers, savePaperAnswers, startPaper, stopPaper, submitPaper, type PaperRow } from '../lib/store'
import { answerIsPoints, band } from '../lib/practice'
import { highlight, spotted } from '../lib/marking'
import type { ModuleId, Paper, Question } from '../content/types'
import { Alert, Button, ButtonLink, Card, FullPageSpinner, ModuleTheme, cx } from '../components/ui'

/** `group`: the Section B question a part belongs to (0, 1, 2), so "answer any 2 of 3" can count the best ones. */
type Item = { q: Question; no: string; section: 'A' | 'B'; group?: number; first?: boolean }

/** The paper's questions in exam order, numbered as on the real paper (A1–A10, B1(a) …). */
function itemsOf(p: Paper, byId: Map<string, Question>): Item[] {
  // As printed on the paper: B1(a), B2(b)(i), B3(a)(i)–(iii).
  const label = (i: number, j: number, id: string) => p.bLabels?.[i]?.[j] ?? byId.get(id)!.partLabel ?? 'abcdef'[j]
  return [
    ...p.A.map((id, i) => ({ q: byId.get(id)!, no: `${i + 1}`, section: 'A' as const })),
    ...p.B.flatMap((g, i) => g.map((id, j) => ({ q: byId.get(id)!, no: `${i + 1}${label(i, j, id).replace(/^([a-f])/, '($1)')}`, section: 'B' as const, group: i, first: j === 0 }))),
  ]
}

const bAnswer = (p: Paper) => p.bAnswer ?? p.B.length
const groupMarks = (items: Item[], g: number) => items.filter((it) => it.group === g).reduce((t, it) => t + it.q.marks, 0)
/** Marks for one Section B question (the most any of them is worth). */
const bEach = (items: Item[], p: Paper) => Math.max(...p.B.map((_, g) => groupMarks(items, g)))

/**
 * The Section B questions that count: all of them, or with "answer any 2 of 3" the best two by score (on a tie, the one
 * the learner wrote more in). As in the real exam, answering all three can't lose marks.
 */
function countedGroups(p: Paper, items: Item[], scoreOf: (it: Item) => number, text: Record<string, string>): Set<number> {
  const g = p.B.map((_, i) => {
    const parts = items.filter((it) => it.group === i)
    return { i, score: parts.reduce((t, it) => t + scoreOf(it), 0), written: parts.filter((it) => text[it.q.id]?.trim()).length }
  })
  g.sort((a, b) => b.score - a.score || b.written - a.written || a.i - b.i)
  return new Set(g.slice(0, bAnswer(p)).map((x) => x.i))
}

/** The paper's end: start + its minutes, or later if the learner took extra time after it ran out. */
const deadline = (row: PaperRow, minutes: number) =>
  Math.max(Date.parse(row.started_at) + minutes * 60_000, row.answers.extendedTo ? Date.parse(row.answers.extendedTo) : 0)
const timeLeft = (row: PaperRow, minutes: number, now: number) => Math.max(0, Math.round((deadline(row, minutes) - now) / 1000))
const extraText = (row: PaperRow) => (row.answers.extraMinutes ? `+${row.answers.extraMinutes} min extra time` : '')
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function PaperPage() {
  const params = useParams()
  const { access, module } = useModuleAccess(params.module)
  const data = useModuleContent(access === 'open' || access === 'preview' ? module : null)
  const { profile } = useAuth()
  const [rows, setRows] = useState<PaperRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  // ?result=<id>: a marked paper. In the address, so Back from a model answer returns to it, and old results open again.
  const [search, setSearch] = useSearchParams()
  const navigate = useNavigate()

  // Depends on the learner's id, not the profile object, so a background refresh doesn't reload the page's data.
  const userId = profile?.id
  const canOpen = access === 'open' || access === 'preview'
  useEffect(() => {
    if (!module || !userId || !canOpen) return
    loadPapers(userId, module)
      .then(setRows)
      .catch(() => setError('Could not load your papers. Check your connection and reload the page.'))
  }, [module, userId, canOpen])

  if (access !== 'open' && access !== 'preview') return <Navigate to={module ? `/${module}` : '/modules'} replace />
  if (error) return <div className="p-6"><Alert kind="error">{error}</Alert></div>
  if (!data || !rows || !profile || !module) return <FullPageSpinner />
  const paper = data.content.papers?.find((p) => p.id === params.paperId)
  if (!paper) return <Navigate to={`/${module}`} replace />

  const byId = new Map(data.content.questions.map((q) => [q.id, q]))
  const mine = rows.filter((r) => r.answers?.paper === paper.id)
  const open = mine.find((r) => !r.submitted_at) ?? null
  const result = mine.find((r) => r.submitted_at && String(r.id) === search.get('result')) ?? null
  const update = (row: PaperRow) => setRows((xs) => [...(xs ?? []).filter((r) => r.id !== row.id), row])
  // Stop the open paper: leave without marking, or start a fresh copy. Throws if it couldn't be saved.
  const stop = async (row: PaperRow, why: 'left' | 'restarted') => {
    await stopPaper(module, row, why)
    localStorage.removeItem(`bife-paper-draft:${row.id}`)
    localStorage.removeItem(`bife-paper-ticks:${row.id}`)
    sessionStorage.removeItem('bife-paper-timeup')
    const without = (xs: PaperRow[] | null) => (xs ?? []).filter((r) => r.id !== row.id)
    if (why === 'restarted') {
      // If the fresh copy can't be made (connection lost), show the start page: the old paper is closed and no longer saves.
      const fresh = await startPaper(profile.id, module, paper.id).catch(() => null)
      setRows((xs) => (fresh ? [...without(xs), fresh] : without(xs)))
    } else {
      setRows(without)
      navigate(`/${module}`)
    }
  }

  return (
    <ModuleTheme m={MODULES[module]}>
      {result ? (
        <Result module={module} paper={paper} items={itemsOf(paper, byId)} row={result} />
      ) : (
      <Sitting
        key={open?.id ?? 'intro'}
        module={module}
        paper={paper}
        items={itemsOf(paper, byId)}
        open={open}
        done={mine.filter((r) => r.submitted_at)}
        userId={profile.id}
        onChange={update}
        onStop={(why) => stop(open!, why)}
        onSubmitted={(r) => {
          setSearch({ result: String(r.id) }, { replace: true })
          // The submitted row may be a new copy (before migration 0003): drop the old draft too.
          setRows((xs) => [...(xs ?? []).filter((x) => x.id !== open?.id && x.id !== r.id), r])
        }}
      />
      )}
    </ModuleTheme>
  )
}

function Sitting({
  module,
  paper,
  items,
  open,
  done,
  userId,
  onChange,
  onSubmitted,
  onStop,
}: {
  module: ModuleId
  paper: Paper
  items: Item[]
  open: PaperRow | null
  done: PaperRow[]
  userId: string
  onChange: (r: PaperRow) => void
  onSubmitted: (r: PaperRow) => void
  onStop: (why: 'left' | 'restarted') => Promise<void>
}) {
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (open) {
    // When the time has run out, Writing asks: mark it now, or take extra time.
    return !open.answers.finishedAt ? (
      <Writing module={module} paper={paper} items={items} row={open} onChange={onChange} onStop={onStop} />
    ) : (
      <Marking module={module} paper={paper} items={items} row={open} onDone={onSubmitted} onStop={onStop} />
    )
  }

  const start = async () => {
    setStarting(true)
    setError(null)
    try {
      onChange(await startPaper(userId, module, paper.id))
    } catch {
      setError('Could not start the paper. Check your connection and try again.')
      setStarting(false)
    }
  }
  const latest = [...done].sort((a, b) => Date.parse(b.submitted_at!) - Date.parse(a.submitted_at!))
  const m = MODULES[module]

  return (
    <div className="bg-grid min-h-screen">
      <header className="circuit bg-mod text-white">
        <div className="mx-auto max-w-3xl px-4 py-6">
          <Link to={`/${module}`} className="inline-flex min-h-12 items-center text-white/85 underline-offset-4 hover:underline">
            ← {m.title}
          </Link>
          <h1 className="text-3xl font-extrabold">{paper.title}</h1>
          <p className="font-mono text-white/80">
            {m.code} · {paper.minutes} minutes · {paper.max} marks
          </p>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        <Card>
          <h2 className="text-lg font-bold">Just like the real theory exam</h2>
          {paper.source && (
            <p className="mt-1 text-ink-soft">
              This is {paper.title} {paper.source}, with a timer and marking on screen.
            </p>
          )}
          {paper.note && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm ring-1 ring-amber-200">{paper.note}</p>}
          <ul className="mt-2 space-y-1">
            <li>
              <strong>Section A:</strong> {paper.A.length} short questions, {marksEach(paper.aMarks ?? 1)}.
            </li>
            <li>
              <strong>Section B:</strong> {paper.B.length} longer questions, {bEach(items, paper)} marks each
              {bAnswer(paper) < paper.B.length ? (
                <>
                  . <strong>Answer any {bAnswer(paper)}</strong>: if you answer all {paper.B.length}, your best {bAnswer(paper)} count.
                </>
              ) : (
                <> (parts {partsText(paper)}).</>
              )}
            </li>
            <li>
              <strong>{paper.minutes} minutes.</strong> The timer keeps running if you close the page, so start when you have time.
            </li>
            <li>
              <strong>No hints.</strong> Your answers save as you type.
            </li>
            <li>At the end you mark your own paper point by point, then see your band.</li>
          </ul>
        </Card>
        {error && <Alert kind="error">{error}</Alert>}
        <Button size="lg" className="w-full sm:w-auto" loading={starting} onClick={start}>
          {latest.length ? 'Start this paper again' : 'Start the paper'}
        </Button>
        {latest.length > 0 && (
          <section>
            <h2 className="text-lg font-bold">Your results</h2>
            <ul className="mt-2 space-y-2">
              {latest.map((r) => {
                const b = band(r.score ?? 0, r.max_score ?? paper.max)
                return (
                  <li key={r.id} className="rounded-xl bg-surface ring-1 ring-line/10">
                    <Link to={`?result=${r.id}`} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl p-3 hover:bg-mod-tint">
                    <span>
                      <strong>
                        {r.score} / {r.max_score}
                      </strong>{' '}
                      · {b.pct}% · <BandChip name={b.name} />
                      {extraText(r) && <span className="ml-1 text-sm text-ink-soft">· {extraText(r)}</span>}
                    </span>
                    <span className="text-sm text-ink-soft">
                      {new Date(r.submitted_at!).toLocaleDateString('en-IE', { day: 'numeric', month: 'short' })} · <span className="font-semibold text-mod">Open →</span>
                    </span>
                    </Link>
                    {r.admin_comment && <p className="mx-3 mb-3 rounded-lg bg-mod-tint p-2 text-sm">Your lecturer: {r.admin_comment}</p>}
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  )
}

function BandChip({ name }: { name: string }) {
  const style =
    name === 'Distinction'
      ? 'bg-emerald-100 text-emerald-900 ring-emerald-300'
      : name === 'Merit'
        ? 'bg-sky-100 text-sky-900 ring-sky-300'
        : name === 'Pass'
          ? 'bg-amber-100 text-amber-900 ring-amber-300'
          : 'bg-line/5 text-ink ring-line/20'
  return <span className={cx('rounded-md px-2 py-0.5 text-sm font-bold ring-1', style)}>{name}</span>
}

const marksEach = (m: number) => (m === 1 ? '1 mark each' : `${m} marks each`)
const partsText = (p: Paper) => {
  const n = p.B[0]?.length ?? 0
  const xs = 'abcdef'.slice(0, n).split('')
  return xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs.join('')
}

function SectionHeading({ s, paper, items }: { s: 'A' | 'B'; paper: Paper; items: Item[] }) {
  const which =
    bAnswer(paper) < paper.B.length ? `Answer any ${bAnswer(paper)} of ${paper.B.length}` : paper.B.length === 2 ? 'Answer both questions' : 'Answer all questions'
  return (
    <h2 className="mt-2 border-b-2 border-mod pb-1 text-xl font-extrabold">
      {s === 'A' ? `Section A · Answer all questions · ${marksEach(paper.aMarks ?? 1)}` : `Section B · ${which} · ${marksEach(bEach(items, paper))}`}
      <span className="sr-only"> ({s === 'A' ? paper.A.length : paper.B.length} questions)</span>
    </h2>
  )
}

/** "Question 2 · 8 marks" above each Section B question; while marking, its score and whether it counts. */
function GroupHeading({ paper, items, g, score, counted }: { paper: Paper; items: Item[]; g: number; score?: number; counted?: boolean }) {
  const marks = groupMarks(items, g)
  const choose = bAnswer(paper) < paper.B.length
  return (
    <h3 className="flex flex-wrap items-baseline justify-between gap-2 pt-2 text-lg font-bold">
      <span>
        Question {g + 1} <span className="font-mono text-sm font-normal text-ink-soft">· {marks} marks</span>
      </span>
      {score !== undefined && (
        <span className="font-mono text-sm">
          {score}/{marks}
          {choose && <span className={cx('ml-2 rounded px-1.5 py-0.5 font-sans text-xs font-bold', counted ? 'bg-emerald-100 text-emerald-900' : 'bg-line/10 text-ink-soft')}>{counted ? 'counts' : 'not counted'}</span>}
        </span>
      )}
    </h3>
  )
}

/** A modal popup (native <dialog>: focus stays inside, Esc closes it unless `locked`). */
function Popup({ open, onClose, locked, labelledBy, children }: { open: boolean; onClose?: () => void; locked?: boolean; labelledBy: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) onClose?.()
      }}
      className="m-auto w-[min(34rem,calc(100%-2rem))] rounded-2xl bg-surface p-5 text-ink shadow-xl backdrop:bg-black/50"
    >
      {children}
    </dialog>
  )
}

/** "Stop or start again": leave without marking, or a fresh copy of the paper. Explains what happens first. */
function StopPaper({ minutes, phase, onStop }: { minutes: number; phase: 'writing' | 'marking'; onStop: (why: 'left' | 'restarted') => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<'left' | 'restarted' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const run = async (why: 'left' | 'restarted') => {
    setBusy(why)
    setError(null)
    try {
      await onStop(why)
    } catch {
      setError('That didn’t work. Check your connection and try again.')
      setBusy(null)
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 rounded-lg px-3 text-sm font-semibold text-white ring-1 ring-white/50 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
      >
        Stop or start again
      </button>
      <Popup open={open} onClose={() => !busy && setOpen(false)} labelledBy="stop-title">
        <h2 id="stop-title" className="text-xl font-extrabold">
          Stop this paper?
        </h2>
        <p className="mt-2">
          If you stop, your answers{phase === 'marking' ? ' and ticks' : ''} so far are <strong>not marked and not kept</strong> in your results. You
          can’t get them back.
        </p>
        <ul className="mt-4 space-y-3">
          <li className="rounded-xl bg-page p-3 ring-1 ring-line/10">
            <Button className="w-full sm:w-auto" loading={busy === 'restarted'} disabled={!!busy} onClick={() => void run('restarted')}>
              Start again
            </Button>
            <p className="mt-1 text-sm text-ink-soft">A fresh copy of this paper, with blank answers and the full {minutes} minutes.</p>
          </li>
          <li className="rounded-xl bg-page p-3 ring-1 ring-line/10">
            <Button variant="secondary" className="w-full sm:w-auto" loading={busy === 'left'} disabled={!!busy} onClick={() => void run('left')}>
              Leave without marking
            </Button>
            <p className="mt-1 text-sm text-ink-soft">Back to the module page. You can start this paper again any time.</p>
          </li>
        </ul>
        {error && (
          <div className="mt-3">
            <Alert kind="error">{error}</Alert>
          </div>
        )}
        <Button variant="ghost" className="mt-3 w-full sm:w-auto" disabled={!!busy} onClick={() => setOpen(false)} autoFocus>
          No, keep going
        </Button>
      </Popup>
    </>
  )
}

/** Shown when the timer reaches 0: mark the paper now, or (it's practice) take extra time. */
function TimeUp({ extraMinutes, busy, error, onMark, onExtend }: { extraMinutes: number; busy: boolean; error: string | null; onMark: () => void; onExtend: (m: number) => void }) {
  return (
    <Popup open locked labelledBy="timeup-title">
      <h2 id="timeup-title" className="text-xl font-extrabold">
        ⏱ Time’s up
      </h2>
      <p className="mt-2">Your answers are saved. In the real exam you would stop writing now.</p>
      <p className="mt-2 text-ink-soft">
        This is practice, so you can take extra time to finish. Your result will show how much extra time you took
        {extraMinutes ? ` (so far: ${extraMinutes} minutes)` : ''}.
      </p>
      {error && (
        <div className="mt-3">
          <Alert kind="error">{error}</Alert>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <Button onClick={onMark} disabled={busy} autoFocus>
          Mark my paper now
        </Button>
        <Button variant="secondary" loading={busy} onClick={() => onExtend(10)}>
          10 more minutes
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => onExtend(30)}>
          30 more minutes
        </Button>
      </div>
    </Popup>
  )
}

// ---- Writing ---------------------------------------------------------------------------------

function Writing({
  module,
  paper,
  items,
  row,
  onChange,
  onStop,
}: {
  module: ModuleId
  paper: Paper
  items: Item[]
  row: PaperRow
  onChange: (r: PaperRow) => void
  onStop: (why: 'left' | 'restarted') => Promise<void>
}) {
  // Words typed just before the page closed may only be in this browser's copy: keep them.
  const [text, setText] = useState<Record<string, string>>(() => {
    try {
      return { ...(row.answers.text ?? {}), ...JSON.parse(localStorage.getItem(`bife-paper-draft:${row.id}`) ?? '{}') }
    } catch {
      return row.answers.text ?? {}
    }
  })
  const [left, setLeft] = useState(() => timeLeft(row, paper.minutes, Date.now()))
  const [status, setStatus] = useState<'saved' | 'saving' | 'offline'>('saved')
  const [confirming, setConfirming] = useState(false)
  const latest = useRef(text)
  latest.current = text

  // With "answer any 2 of 3", the parts of the Section B questions the learner is not doing don't count as blank.
  const chosen = countedGroups(paper, items, (it) => text[it.q.id]?.trim().length ?? 0, text)
  const needed = items.filter((it) => it.section === 'A' || chosen.has(it.group!))
  const answered = needed.filter((it) => text[it.q.id]?.trim()).length
  const finish = async (why: 'button' | 'time') => {
    const r: PaperRow = { ...row, answers: { ...row.answers, text: latest.current, finishedAt: new Date().toISOString() } }
    try {
      await savePaperAnswers(module, r)
    } catch {
      /* the answers are also kept in this browser; marking still works */
    }
    if (why === 'time') sessionStorage.setItem('bife-paper-timeup', '1')
    onChange(r)
  }

  // Timer. At 0 the learner chooses: mark the paper now, or take extra time (it's practice; the result says so).
  const rowRef = useRef(row)
  rowRef.current = row
  useEffect(() => {
    const t = setInterval(() => setLeft(timeLeft(rowRef.current, paper.minutes, Date.now())), 1000)
    return () => clearInterval(t)
  }, [paper.minutes])
  const timeUp = left === 0
  const [extending, setExtending] = useState(false)
  const [extendError, setExtendError] = useState<string | null>(null)
  const extend = async (minutes: number) => {
    setExtending(true)
    setExtendError(null)
    try {
      const r = await extendPaper(module, { ...row, answers: { ...row.answers, text: latest.current, extendedTo: new Date(Date.now() + minutes * 60_000).toISOString() } }, minutes)
      onChange(r)
      setLeft(timeLeft(r, paper.minutes, Date.now()))
    } catch {
      setExtendError('Could not add the time. Check your connection and try again.')
    }
    setExtending(false)
  }

  // Autosave a second after typing stops (and keep a copy in this browser in case the connection drops).
  useEffect(() => {
    localStorage.setItem(`bife-paper-draft:${row.id}`, JSON.stringify(text))
    if (text === row.answers.text) return setStatus('saved')
    setStatus('saving')
    let t: ReturnType<typeof setTimeout>
    let old = false // the learner typed more: a newer save has taken over
    const save = () =>
      savePaperAnswers(module, { ...row, answers: { ...row.answers, text } })
        .then(() => !old && setStatus('saved'))
        .catch(() => {
          if (old) return
          setStatus('offline')
          t = setTimeout(save, 10_000) // the connection dropped: try again by itself
        })
    t = setTimeout(save, 1000)
    return () => {
      old = true
      clearTimeout(t)
    }
  }, [text, row, module])

  const low = left <= 5 * 60
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 bg-mod text-white shadow-md">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
          <span className="font-semibold">{paper.title}</span>
          <span className={cx('rounded-lg px-2 py-1 font-mono text-lg font-bold tabular-nums', low ? 'bg-rose-600' : 'bg-black/25')} role="timer" aria-label={`Time left ${clock(left)}`}>
            ⏱ {clock(left)}
            {row.answers.extraMinutes ? <span className="ml-1 font-sans text-xs font-normal">(+{row.answers.extraMinutes} min)</span> : null}
          </span>
          <StopPaper minutes={paper.minutes} phase="writing" onStop={onStop} />
          <span className="text-sm text-white/85" aria-live="polite">
            {answered} of {needed.length} answered ·{' '}
            {status === 'saved' ? '✓ Saved' : status === 'saving' ? 'Saving…' : '⚠ Not saved yet: check your connection'}
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        {low && left > 0 && <Alert kind="info">Less than 5 minutes left. Finish your sentences: short points still earn marks.</Alert>}
        {timeUp && (
          <TimeUp
            extraMinutes={row.answers.extraMinutes ?? 0}
            busy={extending}
            error={extendError}
            onMark={() => void finish('time')}
            onExtend={(m) => void extend(m)}
          />
        )}
        {(['A', 'B'] as const).map((s) => (
          <section key={s} className="space-y-4">
            <SectionHeading s={s} paper={paper} items={items} />
            {items
              .filter((it) => it.section === s)
              .map((it) => (
                <div key={it.q.id} className="space-y-3">
                {it.first && <GroupHeading paper={paper} items={items} g={it.group!} />}
                <div className="rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line/10">
                  <label htmlFor={`a-${it.q.id}`} className="block">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold leading-snug">
                        <span className="mr-2 font-mono text-mod">{s === 'A' ? `A${it.no}` : `B${it.no}`}</span>
                        {it.q.q}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-ink-soft">
                        {it.q.marks} mark{it.q.marks === 1 ? '' : 's'}
                      </span>
                    </span>
                  </label>
                  <textarea
                    id={`a-${it.q.id}`}
                    value={text[it.q.id] ?? ''}
                    onChange={(e) => setText((x) => ({ ...x, [it.q.id]: e.target.value }))}
                    readOnly={timeUp}
                    rows={it.q.marks <= 1 ? 2 : it.q.marks + 2}
                    maxLength={5000}
                    className="mt-2 w-full rounded-xl bg-page p-3 outline-none ring-1 ring-line/20 focus:ring-2 focus:ring-mod-accent"
                  />
                </div>
                </div>
              ))}
          </section>
        ))}
        {!confirming ? (
          <Button size="lg" className="w-full sm:w-auto" onClick={() => (answered < needed.length ? setConfirming(true) : void finish('button'))}>
            I’ve finished: mark my paper
          </Button>
        ) : (
          <div ref={(el) => void el?.scrollIntoView({ block: 'center', behavior: 'smooth' })}>
          <Card className="fade-up ring-2 ring-amber-300">
            <p className="font-semibold">
              {needed.length - answered} question{needed.length - answered === 1 ? ' is' : 's are'} still blank. In the exam, a guess can still earn a mark.
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                Keep writing
              </Button>
              <Button onClick={() => void finish('button')}>Finish and mark</Button>
            </div>
          </Card>
          </div>
        )}
      </main>
    </div>
  )
}

// ---- Marking ---------------------------------------------------------------------------------

function Marking({
  module,
  paper,
  items,
  row,
  onDone,
  onStop,
}: {
  module: ModuleId
  paper: Paper
  items: Item[]
  row: PaperRow
  onDone: (r: PaperRow) => void
  onStop: (why: 'left' | 'restarted') => Promise<void>
}) {
  const draftKey = `bife-paper-ticks:${row.id}`
  // Answers typed in this browser after the last save still count.
  const text = useMemo<Record<string, string>>(() => {
    try {
      return { ...row.answers.text, ...JSON.parse(localStorage.getItem(`bife-paper-draft:${row.id}`) ?? '{}') }
    } catch {
      return row.answers.text
    }
  }, [row])
  const [state, setState] = useState<{ step: 1 | 2; ticks: Record<string, boolean[]> }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey) ?? 'null')
      if (saved) return saved
    } catch {
      /* start fresh */
    }
    return { step: 1, ticks: Object.fromEntries(items.map((it) => [it.q.id, it.q.points.map(() => false)])) }
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timeUp = useMemo(() => sessionStorage.getItem('bife-paper-timeup') === '1', [])
  useEffect(() => {
    localStorage.setItem(draftKey, JSON.stringify(state))
  }, [state, draftKey])
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [state.step])

  // Step 2 only helps when some model answer says more than its marking points (not so for CSH).
  const needStep2 = items.some((it) => !answerIsPoints(it.q) || it.q.accept.length > 0)
  const scoreOf = (it: Item) => it.q.points.reduce((s, p, i) => s + (state.ticks[it.q.id]?.[i] ? p.marks : 0), 0)
  const counted = countedGroups(paper, items, scoreOf, text)
  const counts = (it: Item) => it.section === 'A' || counted.has(it.group!)
  const sectionScore = (s: 'A' | 'B') => items.filter((it) => it.section === s && counts(it)).reduce((t, it) => t + scoreOf(it), 0)
  const total = sectionScore('A') + sectionScore('B')
  const sectionMax = (s: 'A' | 'B'): number =>
    s === 'A' ? items.filter((it) => it.section === 'A').reduce((t, it) => t + it.q.marks, 0) : paper.max - sectionMax('A')

  const save = async () => {
    if (saving) return
    setSaving(true)
    setError(null)
    const ticks = Object.fromEntries(items.map((it) => [it.q.id, (state.ticks[it.q.id] ?? []).flatMap((t, i) => (t ? [i] : []))]))
    try {
      const r = await submitPaper(module, { ...row, answers: { ...row.answers, text } }, ticks, total, paper.max)
      localStorage.removeItem(draftKey)
      localStorage.removeItem(`bife-paper-draft:${row.id}`)
      sessionStorage.removeItem('bife-paper-timeup')
      onDone(r)
    } catch {
      setError('Could not save your marks. Check your connection and press the button again.')
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 bg-mod text-white shadow-md">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 px-4 py-2">
          <span className="font-semibold">
            {paper.title} · {needStep2 ? `Step ${state.step} of 2` : 'Marking'}
          </span>
          <span className="font-mono text-lg font-bold tabular-nums" aria-live="polite">
            {total} / {paper.max}
          </span>
          <StopPaper minutes={paper.minutes} phase="marking" onStop={onStop} />
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        {timeUp && state.step === 1 && (
          <Alert kind="info">
            Time’s up. Your answers were saved. Now mark your paper.{row.answers.extraMinutes ? ` (You took ${row.answers.extraMinutes} extra minutes.)` : ''}
          </Alert>
        )}
        <div>
          <h1 className="text-2xl font-extrabold">
            {!needStep2 ? 'Mark your paper: tick each point you made' : state.step === 1 ? 'Step 1: tick each point you made' : 'Step 2: check with the model answers'}
          </h1>
          <ul className="mt-1 space-y-0.5 text-sm text-ink-soft">
            <li>✓ Tick a point if your answer gives the same idea, even in different words.</li>
            <li>✗ Don’t tick it for a matching word on its own, or an answer that is too vague.</li>
            {state.step === 2 && <li>Change any tick if the model answer shows you made (or missed) a point.</li>}
          </ul>
        </div>
        {(['A', 'B'] as const).map((s) => (
          <section key={s} className="space-y-4">
            <SectionHeading s={s} paper={paper} items={items} />
            {items
              .filter((it) => it.section === s)
              .map((it) => {
                const answer = text[it.q.id] ?? ''
                return (
                  <div key={it.q.id} className="space-y-3">
                  {it.first && (
                    <GroupHeading paper={paper} items={items} g={it.group!} score={items.filter((x) => x.group === it.group).reduce((t, x) => t + scoreOf(x), 0)} counted={counted.has(it.group!)} />
                  )}
                  <div className="space-y-2 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line/10">
                    <p className="flex items-baseline justify-between gap-3 font-semibold leading-snug">
                      <span>
                        <span className="mr-2 font-mono text-mod">{s === 'A' ? `A${it.no}` : `B${it.no}`}</span>
                        {it.q.q}
                      </span>
                      <span className="shrink-0 font-mono text-sm">
                        {scoreOf(it)}/{it.q.marks}
                      </span>
                    </p>
                    <p className="whitespace-pre-wrap rounded-xl bg-page p-3">
                      {answer.trim() ? (
                        highlight(answer, it.q.points.map((p) => p.text)).map((t, i) => (t.hit ? <mark key={i} className="spot">{t.text}</mark> : <span key={i}>{t.text}</span>))
                      ) : (
                        <em className="text-ink-soft">No answer</em>
                      )}
                    </p>
                    <ul className="space-y-2">
                      {it.q.points.map((p, i) => {
                        const on = !!state.ticks[it.q.id]?.[i]
                        const spots = spotted(p.text, answer)
                        return (
                          <li key={i}>
                            <label className={cx('flex min-h-12 cursor-pointer items-start gap-3 rounded-xl p-3 ring-1', on ? 'bg-emerald-50 ring-emerald-300' : 'bg-surface ring-line/15')}>
                              <input
                                type="checkbox"
                                className="mt-1 h-6 w-6 shrink-0 accent-emerald-700"
                                checked={on}
                                disabled={!answer.trim()}
                                onChange={(e) =>
                                  setState((x) => ({
                                    ...x,
                                    ticks: { ...x.ticks, [it.q.id]: it.q.points.map((_, j) => (j === i ? e.target.checked : !!x.ticks[it.q.id]?.[j])) },
                                  }))
                                }
                              />
                              <span className="flex-1">
                                <span className="block">
                                  {highlight(p.text, [answer]).map((t, k) => (t.hit ? <mark key={k} className="spot">{t.text}</mark> : <span key={k}>{t.text}</span>))}
                                </span>
                                <span className="text-sm text-ink-soft">
                                  {p.marks} mark{p.marks === 1 ? '' : 's'}
                                  {spots.length > 0 && (
                                    <>
                                      {' '}· we spotted: <em>{spots.join(', ')}</em>
                                    </>
                                  )}
                                </span>
                              </span>
                              <span aria-hidden="true" className="text-xl">{on ? '✓' : ''}</span>
                            </label>
                          </li>
                        )
                      })}
                    </ul>
                    {state.step === 2 && (!answerIsPoints(it.q) || it.q.accept.length > 0) && (
                      <div className="fade-up rounded-xl border-l-4 border-mod bg-mod-tint/60 p-3">
                        {!answerIsPoints(it.q) && (
                          <>
                            <p className="text-sm font-semibold">Model answer</p>
                            <p className="whitespace-pre-wrap">{it.q.answer}</p>
                          </>
                        )}
                        {it.q.accept.length > 0 && <p className="mt-1 text-sm">Also accept: {it.q.accept.join('; ')}</p>}
                      </div>
                    )}
                  </div>
                  </div>
                )
              })}
            <p className="text-right font-semibold">
              Section {s}: {sectionScore(s)} / {sectionMax(s)}
              {s === 'B' && bAnswer(paper) < paper.B.length && (
                <span className="block text-sm font-normal text-ink-soft">Your best {bAnswer(paper)} questions count.</span>
              )}
            </p>
          </section>
        ))}
        {error && <Alert kind="error">{error}</Alert>}
        {state.step === 1 && needStep2 ? (
          <Button size="lg" className="w-full sm:w-auto" onClick={() => setState((x) => ({ ...x, step: 2 }))}>
            Next: see the model answers
          </Button>
        ) : (
          <Button size="lg" className="w-full sm:w-auto" loading={saving} onClick={save}>
            Save my marks: {total} / {paper.max}
          </Button>
        )}
      </main>
    </div>
  )
}

// ---- Result ----------------------------------------------------------------------------------

function Result({ module, paper, items, row }: { module: ModuleId; paper: Paper; items: Item[]; row: PaperRow }) {
  const b = band(row.score ?? 0, row.max_score ?? paper.max)
  const scoreOf = (it: Item) => (row.ticks[it.q.id] ?? []).reduce((s, i) => s + (it.q.points[i]?.marks ?? 0), 0)
  const text = row.answers?.text ?? {}
  const counted = countedGroups(paper, items, scoreOf, text)
  // A Section B question the learner chose not to answer isn't a question to go over.
  const skipped = (it: Item) => it.section === 'B' && !counted.has(it.group!) && items.filter((x) => x.group === it.group).every((x) => !text[x.q.id]?.trim())
  // `it.q.id in row.ticks`: a paper whose questions were changed after this sitting only lists what the learner was asked.
  const lost = items.filter((it) => it.q.id in row.ticks && scoreOf(it) < it.q.marks && !skipped(it))
  const sec = (s: 'A' | 'B') => {
    const xs = items.filter((it) => it.section === s && (s === 'A' || counted.has(it.group!)))
    const aMax = items.filter((it) => it.section === 'A').reduce((t, it) => t + it.q.marks, 0)
    return `${xs.reduce((t, it) => t + scoreOf(it), 0)} / ${s === 'A' ? aMax : (row.max_score ?? paper.max) - aMax}`
  }
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [])
  const next = b.name === 'Distinction' ? 'Excellent. Keep it fresh with the flash cards in Revision.' : 'Go over the questions below, then try another paper.'
  return (
    <div className="bg-grid min-h-screen">
      <main className="fade-up mx-auto max-w-3xl space-y-5 px-4 py-8">
        <h1 className="text-3xl font-extrabold">{paper.title}: your result</h1>
        <Card className="text-center">
          <p className="text-5xl font-extrabold text-mod" role="status">
            {row.score} / {row.max_score}
          </p>
          <p className="mt-2 text-lg">
            {b.pct}% · <BandChip name={b.name} />
          </p>
          <p className="mt-2 text-ink-soft">
            Section A: {sec('A')} · Section B: {sec('B')}
          </p>
          {row.answers.extraMinutes ? (
            <p className="mt-1 text-sm text-ink-soft">
              You took {row.answers.extraMinutes} extra minutes. In the real exam you’d have {paper.minutes} minutes in all.
            </p>
          ) : null}
          {row.admin_comment && <p className="mt-3 rounded-lg bg-mod-tint p-3 text-left">Your lecturer: {row.admin_comment}</p>}
          <p className="mt-3">{next}</p>
          <p className="mt-1 text-xs text-ink-soft">Bands: Distinction 80%+, Merit 65–79%, Pass 50–64%.</p>
        </Card>
        {lost.length > 0 && (
          <section>
            <h2 className="text-lg font-bold">Go over these ({lost.length})</h2>
            <p className="text-sm text-ink-soft">Questions where you lost marks. Tap one to see your answer, the points you missed (✗) and the model answer.</p>
            <ul className="mt-2 space-y-2">
              {lost.map((it) => (
                <li key={it.q.id}>
                  {/* Opens here, with what the learner wrote and ticked: the review page showed only the model answer. */}
                  <details className="group rounded-xl bg-surface ring-1 ring-line/15 open:ring-mod-accent">
                    <summary className="flex min-h-12 cursor-pointer list-none items-start justify-between gap-3 p-3 hover:bg-mod-tint">
                      <span>
                        <span className="mr-2 font-mono text-mod">{it.section === 'A' ? `A${it.no}` : `B${it.no}`}</span>
                        {it.q.q}
                      </span>
                      <span className="shrink-0 text-right text-sm font-semibold text-mod">
                        {scoreOf(it)} / {it.q.marks}
                        <span className="block font-normal">
                          <span className="group-open:hidden">Model answer ▾</span>
                          <span className="hidden group-open:inline">Hide ▴</span>
                        </span>
                      </span>
                    </summary>
                    <div className="space-y-3 border-t border-line/10 p-3">
                      <div>
                        <p className="text-sm font-semibold text-ink-soft">Your answer</p>
                        <p className="whitespace-pre-wrap">{text[it.q.id]?.trim() ? text[it.q.id] : <em className="text-ink-soft">No answer</em>}</p>
                      </div>
                      <ul className="space-y-1">
                        {it.q.points.map((p, i) => {
                          const got = (row.ticks[it.q.id] ?? []).includes(i)
                          return (
                            <li key={i} className="flex items-start gap-2">
                              <span aria-hidden="true" className={cx('w-5 shrink-0 text-center font-bold', got ? 'text-emerald-700' : 'text-rose-700')}>
                                {got ? '✓' : '✗'}
                              </span>
                              <span className={cx(!got && 'font-semibold')}>
                                <span className="sr-only">{got ? 'You made this point: ' : 'To learn: '}</span>
                                {p.text} <span className="text-sm font-normal text-ink-soft">({p.marks})</span>
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                      {!answerIsPoints(it.q) && (
                        <div className="rounded-lg border-l-4 border-mod bg-page p-3">
                          <p className="text-sm font-semibold text-ink-soft">Model answer</p>
                          <p className="whitespace-pre-wrap">{it.q.answer}</p>
                        </div>
                      )}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="flex flex-wrap gap-3">
          <ButtonLink to={`/${module}`} size="lg">
            Back to the module
          </ButtonLink>
        </div>
      </main>
    </div>
  )
}
