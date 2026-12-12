// Revision: every question with its model answer, as a list or as flash cards. One lesson or all of them, in order
// or shuffled. Nothing is marked or saved to the account; the learner's choices and place are kept in this browser.
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { useModuleAccess, useModuleContent } from '../lib/access'
import { MODULES, audioUrl, type ModuleData } from '../lib/modules'
import { marksLabel } from '../lib/practice'
import type { ModuleId, Question } from '../content/types'
import { Button, Card, FullPageSpinner, ModuleTheme, cx } from '../components/ui'

type Mode = 'list' | 'cards'
type Settings = { mode: Mode; lesson: number; shuffled: boolean; seed: number; at: number; hide: boolean }
const DEFAULTS: Settings = { mode: 'cards', lesson: 0, shuffled: false, seed: 1, at: 0, hide: false }

const key = (m: ModuleId) => `bife-revision:${m}`
function load(m: ModuleId): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(key(m)) ?? '{}') }
  } catch {
    return DEFAULTS
  }
}

/** The same shuffle for the same seed (so the place survives a reload), a new one on "Shuffle again". */
function shuffle<T>(xs: T[], seed: number): T[] {
  const a = [...xs]
  let s = seed >>> 0 || 1
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export default function Revision() {
  const params = useParams()
  const { access, module } = useModuleAccess(params.module)
  const data = useModuleContent(access === 'open' || access === 'preview' ? module : null)
  // ?mode=cards or ?mode=list: the button the learner tapped on the module page wins over the saved choice.
  const [search] = useSearchParams()
  const [s, setS] = useState<Settings>(() => {
    const saved = module ? load(module) : DEFAULTS
    const mode = search.get('mode')
    return mode === 'cards' || mode === 'list' ? { ...saved, mode } : saved
  })
  useEffect(() => {
    if (module) localStorage.setItem(key(module), JSON.stringify(s))
  }, [s, module])

  const qs = useMemo(() => {
    if (!data) return []
    const list = data.content.questions.filter((q) => s.lesson === 0 || q.lesson === s.lesson)
    return s.shuffled ? shuffle(list, s.seed) : list
  }, [data, s.lesson, s.shuffled, s.seed])

  if (access !== 'open' && access !== 'preview') return <Navigate to={module ? `/${module}` : '/modules'} replace />
  if (!data || !module) return <FullPageSpinner />
  const m = MODULES[module]
  const set = (patch: Partial<Settings>) => setS((x) => ({ ...x, ...patch }))
  const at = Math.min(s.at, Math.max(0, qs.length - 1))

  return (
    <ModuleTheme m={m}>
      <div className="flex min-h-screen flex-col">
        <header className="circuit bg-mod text-white">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 px-4 py-1">
            <Link to={`/${module}`} className="flex min-h-12 items-center font-semibold underline-offset-4 hover:underline">
              ← Lessons
            </Link>
            <span className="font-mono text-sm text-white/80">{m.short} · Revision</span>
            <span className="font-semibold tabular-nums" aria-live="polite">
              {s.mode === 'cards' ? `Card ${at + 1} of ${qs.length}` : `${qs.length} questions`}
            </span>
          </div>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 space-y-5 px-4 py-5">
          <h1 className="sr-only">Revision</h1>
          <Card className="space-y-3 p-4">
            <Choice
              label="Show"
              value={s.mode}
              options={[
                ['cards', 'Flash cards'],
                ['list', 'Answer list'],
              ]}
              onChange={(mode) => set({ mode })}
            />
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-ink-soft">Lessons</span>
              <select
                value={s.lesson}
                onChange={(e) => set({ lesson: Number(e.target.value), at: 0 })}
                className="min-h-12 w-full rounded-xl bg-surface px-3 ring-1 ring-line/25 focus:ring-2 focus:ring-mod-accent"
              >
                <option value={0}>All lessons</option>
                {data.content.lessons.map((l) => (
                  <option key={l.n} value={l.n}>
                    Lesson {l.n} · {l.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-2">
              <Choice
                label="Order"
                value={s.shuffled ? 'shuffled' : 'order'}
                options={[
                  ['order', 'In order'],
                  ['shuffled', 'Shuffled'],
                ]}
                onChange={(v) => set({ shuffled: v === 'shuffled', seed: v === 'shuffled' && !s.shuffled ? Date.now() : s.seed, at: 0 })}
              />
              {s.shuffled && (
                <Button variant="ghost" size="sm" onClick={() => set({ seed: Date.now(), at: 0 })}>
                  ⇄ Shuffle again
                </Button>
              )}
            </div>
          </Card>

          {s.mode === 'cards' ? (
            <FlashCard key={`${qs[at]?.id}:${s.lesson}:${s.seed}:${s.shuffled}`} q={qs[at]} data={data} at={at} total={qs.length} onGo={(i) => set({ at: i })} />
          ) : (
            <AnswerList qs={qs} data={data} hide={s.hide} onHide={(hide) => set({ hide })} showLesson={s.lesson === 0} />
          )}
        </main>
      </div>
    </ModuleTheme>
  )
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold text-ink-soft">{label}</legend>
      <div className="grid grid-cols-2 rounded-xl bg-page p-1 ring-1 ring-line/15">
        {options.map(([v, text]) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={cx('min-h-11 rounded-lg px-4 font-semibold', value === v ? 'bg-mod text-white shadow' : 'text-ink hover:bg-mod-tint')}
          >
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Meta({ q, data, showLesson = true }: { q: Question; data: ModuleData; showLesson?: boolean }) {
  const lesson = data.content.lessons.find((l) => l.n === q.lesson)
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-soft">
      {q.pastPaper && <span className="rounded-md bg-amber-100 px-2 py-0.5 text-amber-900 ring-1 ring-amber-300">★ Past paper</span>}
      <span className="rounded-md bg-line/5 px-2 py-0.5 font-mono text-xs ring-1 ring-line/10">{marksLabel(q)}</span>
      {showLesson && lesson && (
        <span className="font-normal">
          Lesson {lesson.n} · {lesson.title}
        </span>
      )}
      {q.part === 'B' && <span className="font-normal">· Part B ({q.partLabel})</span>}
    </p>
  )
}

function Answer({ q, data }: { q: Question; data: ModuleData }) {
  const audio = audioUrl(data, q.id)
  return (
    <div className="space-y-3">
      <div>
        <h3 className="font-bold">Model answer</h3>
        <p className="whitespace-pre-wrap">{q.answer}</p>
      </div>
      {q.points.length > 1 && (
        <div>
          <h3 className="font-bold">The points that earn marks</h3>
          <ul className="list-disc space-y-0.5 pl-6">
            {q.points.map((p, i) => (
              <li key={i}>
                {p.text} <span className="text-sm text-ink-soft">({p.marks} mark{p.marks === 1 ? '' : 's'})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {q.accept.length > 0 && <p className="text-sm text-ink-soft">Also accept: {q.accept.join('; ')}</p>}
      {audio && (
        <audio controls preload="none" src={audio} className="w-full">
          <a href={audio}>Play the answer</a>
        </audio>
      )}
    </div>
  )
}

function FlashCard({ q, data, at, total, onGo }: { q: Question | undefined; data: ModuleData; at: number; total: number; onGo: (i: number) => void }) {
  const [flipped, setFlipped] = useState(false)
  // Keys: ← → move between cards, space or Enter turns the card over (not while typing anywhere).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (['INPUT', 'TEXTAREA', 'SELECT', 'AUDIO'].includes(t.tagName)) return
      // On a button or link, space and Enter press it; the arrows still change card.
      if (['BUTTON', 'A'].includes(t.tagName) && !e.key.startsWith('Arrow')) return
      if (e.key === 'ArrowRight' && at < total - 1) onGo(at + 1)
      else if (e.key === 'ArrowLeft' && at > 0) onGo(at - 1)
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setFlipped((f) => !f)
      } else return
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [at, total, onGo])
  if (!q) return <p className="text-ink-soft">No questions here.</p>
  return (
    <section aria-label="Flash card" className="space-y-4">
      <Card className={cx('min-h-64 space-y-3 border-l-8', flipped ? 'border-mod' : 'border-mod-accent')}>
        <Meta q={q} data={data} />
        {q.scenario && (
          <p className="rounded-xl bg-mod-tint p-3">
            <span className="block text-xs font-bold uppercase tracking-wide text-ink-soft">Scenario</span>
            {q.scenario}
          </p>
        )}
        <h2 className="text-xl font-bold leading-snug sm:text-2xl">{q.q}</h2>
        {flipped ? (
          <div className="fade-up border-t border-line/10 pt-3">
            <Answer q={q} data={data} />
          </div>
        ) : (
          <p className="text-ink-soft">Say or write your answer first, then turn the card over.</p>
        )}
      </Card>
      <Button size="lg" className="w-full" variant={flipped ? 'secondary' : 'primary'} onClick={() => setFlipped((f) => !f)} aria-expanded={flipped}>
        {flipped ? 'Hide the answer' : 'Show the answer'}
      </Button>
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1" disabled={at === 0} onClick={() => onGo(at - 1)}>
          ← Previous
        </Button>
        <Button className="flex-1" disabled={at >= total - 1} onClick={() => onGo(at + 1)}>
          Next card →
        </Button>
      </div>
      {at >= total - 1 && (
        <p className="text-center text-ink-soft" role="status">
          That’s the last card.{' '}
          <button type="button" className="font-semibold text-mod underline" onClick={() => onGo(0)}>
            Back to the first
          </button>
        </p>
      )}
    </section>
  )
}

function AnswerList({ qs, data, hide, onHide, showLesson }: { qs: Question[]; data: ModuleData; hide: boolean; onHide: (h: boolean) => void; showLesson: boolean }) {
  return (
    <section className="space-y-3">
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-surface p-3 ring-1 ring-line/15">
        <input type="checkbox" className="h-6 w-6 accent-emerald-700" checked={hide} onChange={(e) => onHide(e.target.checked)} />
        <span>
          <span className="font-semibold">Hide the answers</span>
          <span className="block text-sm text-ink-soft">Test yourself: tap a question to see its answer.</span>
        </span>
      </label>
      <ol className="space-y-3">
        {qs.map((q, i) => (
          <li key={q.id}>
            <Card className="space-y-2">
              <Meta q={q} data={data} showLesson={showLesson} />
              {q.scenario && (q.partLabel === 'a' || !qs[i - 1] || qs[i - 1].group !== q.group) && (
                <p className="rounded-xl bg-mod-tint p-3 text-sm">
                  <span className="block text-xs font-bold uppercase tracking-wide text-ink-soft">Scenario</span>
                  {q.scenario}
                </p>
              )}
              {hide ? (
                <details>
                  <summary className="cursor-pointer text-lg font-bold leading-snug">{q.q}</summary>
                  <div className="mt-2 border-t border-line/10 pt-2">
                    <Answer q={q} data={data} />
                  </div>
                </details>
              ) : (
                <>
                  <h2 className="text-lg font-bold leading-snug">{q.q}</h2>
                  <Answer q={q} data={data} />
                </>
              )}
            </Card>
          </li>
        ))}
      </ol>
    </section>
  )
}
