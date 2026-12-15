import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../lib/auth'
import { ACCESS_TEXT, useModuleAccess, useModuleContent } from '../lib/access'
import { MODULES } from '../lib/modules'
import { loadAttempts, loadPapers, type PaperRow, roundsFor, startNewRound, currentRound, type Attempt, type PartKey } from '../lib/store'
import type { Lesson, ModuleId, Paper } from '../content/types'
import { band } from '../lib/practice'
import { Alert, Button, ButtonLink, Card, FullPageSpinner, ModuleTheme } from '../components/ui'
import { ModuleIcon } from '../components/Icons'

export default function ModulePage() {
  const params = useParams()
  const { access, module } = useModuleAccess(params.module)
  const data = useModuleContent(access === 'open' || access === 'preview' ? module : null)
  const { profile, refresh } = useAuth()
  const [checking, setChecking] = useState(false)
  const [attempts, setAttempts] = useState<Attempt[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Depends on the learner's id, not the profile object, so a background refresh doesn't reload the page's data.
  const userId = profile?.id
  const canOpen = access === 'open' || access === 'preview'
  useEffect(() => {
    if (!module || !userId || !canOpen) return
    loadAttempts(userId, module)
      .then(setAttempts)
      .catch(() => setError('Could not load your progress. Check your connection and reload the page.'))
  }, [module, userId, canOpen])

  if (access !== 'open' && access !== 'preview')
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        {module && <h1 className="text-2xl font-extrabold">{MODULES[module].title}</h1>}
        <div className="mt-4">
          <Alert kind="info">{ACCESS_TEXT[access]}</Alert>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          {access === 'pending' && (
            <Button
              loading={checking}
              onClick={async () => {
                setChecking(true)
                await refresh()
                setChecking(false)
              }}
            >
              Check again
            </Button>
          )}
          <ButtonLink to="/modules" variant="secondary">
            ← My modules
          </ButtonLink>
        </div>
      </div>
    )
  if (!data || !module || !profile) return error ? <div className="p-6"><Alert kind="error">{error}</Alert></div> : <FullPageSpinner />
  const m = MODULES[module]

  return (
    <ModuleTheme m={m}>
      <div className="circuit bg-mod text-white">
        <div className="mx-auto max-w-5xl px-4 py-6">
          <Link to="/modules" className="inline-flex min-h-12 items-center text-white/85 underline-offset-4 hover:underline">
            ← My modules
          </Link>
          <div className="mt-1 flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-black/25 text-mod-accent ring-1 ring-white/15">
              <ModuleIcon id={module} className="h-7 w-7" />
            </span>
            <h1 className="text-3xl font-extrabold">{m.title}</h1>
          </div>
          <p className="mt-2 text-white/85">
            <span className="font-mono">{m.code}</span> · {m.level} · Theory exam {m.exam}
          </p>
        </div>
      </div>
      <div className="mx-auto max-w-5xl px-4 py-6">
        {access === 'preview' && <Alert kind="info">Admin preview: your answers here stay in this browser and are not saved to the database.</Alert>}
        {error && <Alert kind="error">{error}</Alert>}
        <p className="mt-2 text-ink-soft">
          After each lesson: <strong>Part A</strong> in class (about 20–25 minutes), <strong>Part B</strong> at home. ★ = asked in a past paper.
        </p>

        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {data.content.lessons.map((l) => (
            <li key={l.n}>
              <LessonCard module={module} lesson={l} attempts={attempts} userId={profile.id} onReset={setAttempts} questions={data.content.questions} />
            </li>
          ))}
        </ul>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <RevisionCard module={module} total={data.content.questions.length} />
          <PapersCard module={module} papers={data.content.papers ?? []} userId={profile.id} />
        </div>
      </div>
    </ModuleTheme>
  )
}

function progressText(attempts: Attempt[] | null, lesson: number, part: PartKey, ids: string[]) {
  const total = ids.length
  if (!attempts) return '…'
  const rounds = roundsFor(attempts, lesson, part, ids)
  if (!rounds.length) return `${total} questions`
  const last = rounds[rounds.length - 1]
  const complete = rounds.filter((r) => r.complete)
  const best = complete.reduce<(typeof rounds)[number] | null>((b, r) => (!b || r.score > b.score ? r : b), null)
  const hints = (r: { hints: number }) => (r.hints ? `, ${r.hints} hint${r.hints === 1 ? '' : 's'}` : '')
  const lastText = last.complete ? `Last: ${last.score}/${last.max}${hints(last)}` : `${last.answered} of ${total} done`
  return best ? `Best: ${best.score}/${best.max} · ${lastText}` : lastText
}

function LessonCard({
  module,
  lesson,
  attempts,
  userId,
  onReset,
  questions,
}: {
  module: ModuleId
  lesson: Lesson
  attempts: Attempt[] | null
  userId: string
  onReset: (a: Attempt[]) => void
  questions: { id: string; pastPaper: boolean }[]
}) {
  const nav = useNavigate()
  const color = lesson.theme?.dark ?? 'var(--mod-dark)'
  const stars = (ids: string[]) => questions.filter((q) => ids.includes(q.id) && q.pastPaper).length
  const parts: { id: 'A' | 'B'; label: string; ids: string[] }[] = [
    { id: 'A', label: 'Part A · Short questions', ids: lesson.A },
    { id: 'B', label: 'Part B · Structured questions', ids: lesson.B },
  ]
  return (
    <Card className="h-full border-t-4" style={{ borderTopColor: color }}>
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl font-mono text-sm font-bold text-white" style={{ backgroundColor: color }} aria-hidden="true">
          L{String(lesson.n).padStart(2, '0')}
        </span>
        <div>
          <p className="text-sm font-semibold text-ink-soft">
            Lesson {lesson.n} · <span className="font-mono">{lesson.lo}</span>
          </p>
          <h2 className="text-xl font-bold leading-snug">{lesson.title}</h2>
        </div>
      </div>
      <div className="mt-3 grid gap-3">
        {parts.map((p) => {
          const rounds = attempts ? roundsFor(attempts, lesson.n, p.id, p.ids) : []
          const round = attempts ? currentRound(attempts, userId, module, lesson.n, p.id) : 1
          const started = rounds.some((r) => r.round === round && r.answered > 0)
          return (
            <div key={p.id} className="rounded-xl bg-page p-3 ring-1 ring-line/5">
              <Link
                to={`/${module}/lesson/${lesson.n}/${p.id}`}
                className="flex min-h-12 items-center justify-between gap-2 rounded-lg px-1 font-semibold text-mod underline-offset-4 hover:underline"
              >
                <span className="flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-md bg-mod font-mono text-sm text-white" aria-hidden="true">{p.id}</span>
                  {p.label}
                </span>
                <span aria-hidden="true" className="font-mono">→</span>
              </Link>
              <p className="px-1 text-sm text-ink-soft">
                {progressText(attempts, lesson.n, p.id, p.ids)}
                {stars(p.ids) > 0 && ` · ★ ${stars(p.ids)}`}
              </p>
              {started && attempts && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (!confirm(`Start ${p.label} of Lesson ${lesson.n} again? Your earlier results are kept.`)) return
                    startNewRound(attempts, userId, module, lesson.n, p.id)
                    onReset([...attempts])
                    nav(`/${module}/lesson/${lesson.n}/${p.id}`)
                  }}
                >
                  Reset this part
                </Button>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

/** Revision: every question with its answer, as a list or flash cards (Abhi, 11 Dec: replaces "Mixed: all lessons"). */
// Two clear buttons, not a whole-card link: a plain card didn't look clickable (Abhi, 11 Dec).
function RevisionCard({ module, total }: { module: ModuleId; total: number }) {
  return (
    <Card className="h-full border-t-4 border-mod-accent">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-mod text-xl" aria-hidden="true">
          📖
        </span>
        <div>
          <h2 className="text-xl font-bold leading-snug">Revision</h2>
          <p className="text-sm font-semibold text-ink-soft">{total} questions with their model answers · not marked</p>
        </div>
      </div>
      <p className="mt-3 text-ink-soft">Go over everything before the exam: one lesson or all of them, in order or shuffled.</p>
      <div className="mt-4 grid gap-3">
        {/* Both the same style; Flash cards carries a label (recall beats re-reading), not a different look. */}
        <div className="relative pt-2">
          <ButtonLink to={`/${module}/revise?mode=cards`} size="lg" className="w-full justify-between">
            <span>
              <span aria-hidden="true">🃏 </span>Flash cards
              <span className="sr-only"> (recommended)</span>
            </span>
            <span aria-hidden="true">→</span>
          </ButtonLink>
          {/* A tag on the button's top edge, so the button text never wraps on a phone. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-0.5 right-4 rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-950 shadow-sm ring-2 ring-surface"
          >
            ★ Recommended
          </span>
        </div>
        <ButtonLink to={`/${module}/revise?mode=list`} size="lg" className="w-full justify-between">
          <span>
            <span aria-hidden="true">📋 </span>Answer list
          </span>
          <span aria-hidden="true">→</span>
        </ButtonLink>
      </div>
      <p className="mt-2 text-sm text-ink-soft">
        <strong>Flash cards</strong> are recommended: thinking of the answer before you turn the card over is what makes it stick. <strong>Answer list</strong>:
        read them all, or hide the answers to test yourself.
      </p>
    </Card>
  )
}

/** The practice exams, with each one's status: not started, in progress, or the best result so far. */
const PAPER_CARD: Record<ModuleId, { title: string; text: string }> = {
  csh: { title: 'Mock papers', text: 'The two mock papers from your booklet, timed like the real exam, with no hints. Best done after all six lessons.' },
  ita: { title: 'Past papers', text: 'The 2025 and January 2026 exams, timed like the real one (2 hours), with no hints. Most of their questions come up again.' },
  ni: {
    title: 'Past paper and mocks',
    text: 'The January 2026 exam (2025 asked the same questions) and two mocks of new questions from your bank. Timed like the real one (2 hours), with no hints.',
  },
}

function PapersCard({ module, papers, userId }: { module: ModuleId; papers: Paper[]; userId: string }) {
  const [rows, setRows] = useState<PaperRow[] | null>(null)
  useEffect(() => {
    loadPapers(userId, module)
      .then(setRows)
      .catch(() => setRows([]))
  }, [userId, module])
  if (!papers.length) return null
  const status = (p: Paper) => {
    if (!rows) return '…'
    const mine = rows.filter((r) => r.answers?.paper === p.id)
    if (mine.some((r) => !r.submitted_at)) return 'In progress: open it to carry on'
    const best = mine.filter((r) => r.submitted_at).reduce<PaperRow | null>((b, r) => (!b || (r.score ?? 0) > (b.score ?? 0) ? r : b), null)
    if (!best) return `Not started · ${p.minutes} min · ${p.max} marks`
    const b = band(best.score ?? 0, best.max_score ?? p.max)
    return `Best: ${best.score}/${best.max_score} · ${b.pct}% · ${b.name}`
  }
  return (
    <Card className="h-full">
      <h2 className="text-lg font-bold">
        <span className="mr-2 font-mono text-mod" aria-hidden="true">⏱</span>{PAPER_CARD[module].title}
      </h2>
      <p className="text-ink-soft">{PAPER_CARD[module].text}</p>
      <ul className="mt-3 grid gap-2">
        {papers.map((p) => (
          <li key={p.id}>
            <Link
              to={`/${module}/paper/${p.id}`}
              className="flex min-h-12 items-center justify-between gap-2 rounded-xl bg-page px-3 py-2 ring-1 ring-line/5 hover:ring-mod/30"
            >
              <span>
                <span className="block font-semibold text-mod">{p.title}</span>
                <span className="block text-sm text-ink-soft">{status(p)}</span>
              </span>
              <span aria-hidden="true" className="font-mono">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
