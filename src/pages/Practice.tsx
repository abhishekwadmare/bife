import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useAuth } from '../lib/auth'
import { useModuleAccess, useModuleContent } from '../lib/access'
import { MODULES, audioUrl } from '../lib/modules'
import {
  clearDraft,
  currentRound,
  loadAttempts,
  loadDraft,
  prefs,
  roundsFor,
  saveAttempt,
  saveDraft,
  startNewRound,
  type Attempt,
  type PartKey,
} from '../lib/store'
import { answerIsPoints, ladder, marksLabel, mixedIds, questionLabel, resultText, timerSeconds } from '../lib/practice'
import { highlight, spotted } from '../lib/marking'
import type { Hint, ModuleId, Question } from '../content/types'
import { Alert, Button, ButtonLink, Card, FullPageSpinner, ModuleTheme, cx } from '../components/ui'

export default function Practice({ mixed }: { mixed?: boolean }) {
  const params = useParams()
  const { access, module } = useModuleAccess(params.module)
  const data = useModuleContent(access === 'open' || access === 'preview' ? module : null)
  const { profile } = useAuth()
  const [attempts, setAttempts] = useState<Attempt[] | null>(null)
  const [roundBump, setRoundBump] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const part: PartKey = mixed ? 'M' : params.part === 'B' ? 'B' : 'A'
  const lessonN = mixed ? 0 : Number(params.lesson)

  // Depends on the learner's id, not the profile object, so a background refresh doesn't reload the page's data.
  const userId = profile?.id
  const canOpen = access === 'open' || access === 'preview'
  useEffect(() => {
    if (!module || !userId || !canOpen) return
    loadAttempts(userId, module)
      .then(setAttempts)
      .catch(() => setError('Could not load your progress. Check your connection and reload the page.'))
  }, [module, userId, canOpen])

  const ids = useMemo(() => {
    if (!data) return []
    if (mixed) return mixedIds(data.content)
    const l = data.content.lessons.find((x) => x.n === lessonN)
    return l ? (part === 'B' ? l.B : l.A) : []
  }, [data, mixed, lessonN, part])

  if (access !== 'open' && access !== 'preview') return <Navigate to={module ? `/${module}` : '/modules'} replace />
  if (error) return <div className="p-6"><Alert kind="error">{error}</Alert></div>
  if (!data || !attempts || !profile || !module) return <FullPageSpinner />
  if (!ids.length) return <Navigate to={`/${module}`} replace />

  const m = MODULES[module]
  void roundBump
  const round = currentRound(attempts, profile.id, module, lessonN, part)
  const inThisPart = (a: Attempt) => a.part === part && (part === 'M' || a.lesson === lessonN) && a.round === round
  const done = attempts.filter(inThisPart)
  const answered = new Set(done.map((a) => a.question_id))
  const next = ids.find((id) => !answered.has(id))
  const byId = new Map(data.content.questions.map((q) => [q.id, q]))
  const showHints = data.hints.approved || profile.is_admin || access === 'preview' || import.meta.env.DEV
  const draftHints = !data.hints.approved
  const lessonTitle = mixed ? 'Mixed: all lessons' : `Lesson ${lessonN} · Part ${part}`

  return (
    <ModuleTheme m={m}>
      <div className="flex min-h-screen flex-col">
        <header className="circuit bg-mod text-white">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 px-4 py-1">
            <Link to={`/${module}`} className="flex min-h-12 items-center font-semibold underline-offset-4 hover:underline">
              ← Lessons
            </Link>
            <span className="font-mono text-sm text-white/80">
              {m.short} · {lessonTitle}
            </span>
            <span className="font-semibold tabular-nums" aria-live="polite">
              {next ? `Question ${answered.size + 1} of ${ids.length}` : 'Finished'}
            </span>
          </div>
          <div className="h-1.5 bg-white/20" aria-hidden="true">
            <div className="h-full bg-mod-accent transition-all" style={{ width: `${(answered.size / ids.length) * 100}%` }} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5">
          {next ? (
            <QuestionScreen
              key={`${next}:${round}`}
              q={byId.get(next)!}
              hint={showHints ? data.hints.hints[next] : undefined}
              audio={audioUrl(data, next)}
              draftHints={draftHints}
              userId={profile.id}
              module={module}
              part={part}
              round={round}
              lessonTitle={data.content.lessons.find((l) => l.n === byId.get(next)!.lesson)?.title}
              onSaved={(a) => setAttempts((xs) => [...(xs ?? []), a])}
            />
          ) : (
            <Summary
              module={module}
              attempts={attempts}
              done={done}
              total={ids.length}
              lesson={lessonN}
              part={part}
              byId={byId}
              onReset={() => {
                startNewRound(attempts, profile.id, module, lessonN, part)
                setRoundBump((n) => n + 1)
              }}
            />
          )}
        </main>
      </div>
    </ModuleTheme>
  )
}

type Phase = 'answer' | 'tick' | 'model' | 'result'
type Draft = { phase: Phase; text: string; hints: number; ticks: boolean[]; shown: boolean }

function QuestionScreen({
  q,
  hint,
  audio,
  draftHints,
  userId,
  module,
  part,
  round,
  lessonTitle,
  onSaved,
}: {
  q: Question
  lessonTitle?: string
  hint: Hint | undefined
  audio?: string
  draftHints: boolean
  userId: string
  module: ModuleId
  part: PartKey
  round: number
  onSaved: (a: Attempt) => void
}) {
  // Closing the tab resumes at the same question, in the same step.
  const [d, setD] = useState<Draft>(
    () => {
      const saved = loadDraft<Draft>(userId, q.id, round)
      // One tick per marking point, even if the question's points changed since the draft was saved.
      return { phase: 'answer', text: '', hints: 0, shown: false, ...saved, ticks: q.points.map((_, i) => !!saved?.ticks?.[i]) }
    },
  )
  const [pausing, setPausing] = useState(false)
  const [pauseLeft, setPauseLeft] = useState(0) // seconds until the hint appears (shown as a countdown)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<Attempt | null>(null)
  // After help (a shown answer or a miss): the learner writes it in their own words before moving on.
  const [ownWords, setOwnWords] = useState('')
  const [covered, setCovered] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (d.phase !== 'result') saveDraft(userId, q.id, round, d)
  }, [d, userId, q.id, round])
  useEffect(() => {
    heading.current?.focus()
  }, [d.phase])

  const steps = ladder(hint, audio)
  const score = d.shown ? 0 : q.points.reduce((s, p, i) => s + (d.ticks[i] ? p.marks : 0), 0)
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }))

  const askHint = () => {
    if (pausing || d.hints >= steps.length) return
    setPausing(true)
    setPauseLeft(5)
    const tick = setInterval(() => setPauseLeft((s) => Math.max(1, s - 1)), 1000)
    setTimeout(() => {
      clearInterval(tick)
      setPausing(false)
      // Pressed "I'm done" during the wait? Then the hint was never seen, so it doesn't count.
      setD((x) => (x.phase === 'answer' ? { ...x, hints: Math.min(x.hints + 1, steps.length) } : x))
    }, 5000)
  }

  const savingRef = useRef(false)
  // `over` is the last change, saved with it: "I'm stuck" saves in one tap (there is nothing to mark).
  const save = async (over: Partial<Draft> = {}) => {
    if (savingRef.current) return // a double tap must not save twice
    const x = { ...d, ...over }
    const xScore = x.shown ? 0 : q.points.reduce((s, p, i) => s + (x.ticks[i] ? p.marks : 0), 0)
    savingRef.current = true
    setSaving(true)
    setError(null)
    try {
      const a = await saveAttempt(userId, module, {
        question_id: q.id,
        lesson: q.lesson,
        part,
        round,
        answer: x.text,
        ticks: x.shown ? [] : x.ticks.flatMap((t, i) => (t ? [i] : [])),
        score: xScore,
        max_score: q.marks,
        hints_used: x.hints,
        shown_answer: x.shown,
      })
      clearDraft(userId, q.id, round)
      setSaved(a)
      set({ ...over, phase: 'result' })
    } catch {
      setError('Could not save. Check your connection and press the button again.')
    }
    savingRef.current = false
    setSaving(false)
  }

  const label = questionLabel(q)
  // When the model answer is just the marking point(s) (most 1-mark terms), step 2 would repeat step 1: mark in one step.
  const oneStep = !d.shown && answerIsPoints(q)
  const canSave = d.phase === 'model' || (d.phase === 'tick' && oneStep)
  const pauseBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (pausing) pauseBox.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [pausing])

  return (
    <div className="fade-up space-y-5">
      <div>
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-soft">
          {q.pastPaper && <span className="rounded-md bg-amber-100 px-2 py-0.5 text-amber-900 ring-1 ring-amber-300">★ Past paper</span>}
          {label && <span>{label}</span>}
          <span className="rounded-md bg-line/5 px-2 py-0.5 font-mono text-xs ring-1 ring-line/10">{marksLabel(q)}</span>
          {lessonTitle && <span className="font-normal">{lessonTitle}</span>}
        </p>
        {/* The scenario comes first, as on the paper: the question refers back to it ("the firm"). */}
        {q.scenario && (
          <p className="mt-2 rounded-xl bg-mod-tint p-3">
            <span className="block text-xs font-bold uppercase tracking-wide text-ink-soft">Scenario</span>
            {q.scenario}
          </p>
        )}
        <h1 ref={heading} tabIndex={-1} className="mt-2 text-xl font-bold leading-snug outline-none sm:text-2xl">
          {q.q}
        </h1>
      </div>

      {d.phase === 'answer' && (
        <>
          {/* Hints sit right under the question, where the learner is looking while they type. */}
          {(pausing || d.hints > 0) && (
            <div className="space-y-2" aria-live="polite">
              {steps.slice(0, d.hints).map((s, i) => (
                <div key={i} className="fade-up rounded-xl bg-surface p-3 ring-1 ring-mod-accent/50">
                  <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">
                    💡 Hint {i + 1} of {steps.length}
                  </p>
                  {s.audio ? (
                    <>
                      <p className="mt-0.5 font-semibold">🔊 Listen to the model answer</p>
                      <audio controls preload="auto" src={s.audio} className="mt-2 w-full">
                        <a href={s.audio}>Play the answer</a>
                      </audio>
                      <p className="mt-1 text-sm text-ink-soft">Listen, then write the answer in your own words. It counts as one hint.</p>
                    </>
                  ) : (
                  <p className="mt-0.5">
                    <span className="text-sm font-semibold text-ink-soft">{s.label}: </span>
                    <span className={s.label === 'First letters' ? 'font-mono tracking-wider' : 'font-semibold'}>{s.text}</span>
                  </p>
                  )}
                  {s.label === 'First letters' && <p className="mt-1 text-sm text-ink-soft">Each _ is one missing letter.</p>}
                  {s.label.startsWith('Keyword') && <p className="mt-1 text-sm text-ink-soft">One of the points your answer needs. Say it in your own words.</p>}
                </div>
              ))}
              {pausing && (
                <div ref={pauseBox} className="rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200" role="status">
                  <p className="flex items-center justify-between gap-3 font-bold text-amber-900">
                    <span>{steps[d.hints]?.audio ? '🔊 The answer clip' : `💡 Hint ${d.hints + 1} of ${steps.length}`} is coming…</span>
                    <span className="font-mono tabular-nums" aria-hidden="true">{pauseLeft}s</span>
                  </p>
                  <p className="mt-1">Picture the slide or clip where you saw this.</p>
                  <p className="mt-1 text-sm text-ink-soft">This short wait helps you remember it yourself. You can keep typing.</p>
                  <div className="mt-2 h-2 overflow-hidden rounded bg-white ring-1 ring-amber-200">
                    <div className="pause-bar h-full bg-amber-500" />
                  </div>
                </div>
              )}
            </div>
          )}
          <label className="block">
            <span className="sr-only">Your answer</span>
            <textarea
              value={d.text}
              onChange={(e) => set({ text: e.target.value })}
              rows={q.marks <= 1 ? 3 : Math.min(10, 2 + q.marks * 2)}
              maxLength={5000}
              placeholder={q.marks <= 1 ? 'Type your answer here' : `Type your answer here: aim for ${q.marks} separate points`}
              className="w-full rounded-xl bg-surface p-4 shadow-inner outline-none ring-1 ring-line/25 focus:ring-2 focus:ring-mod-accent"
              autoFocus
            />
          </label>
          <Button size="lg" className="w-full sm:w-auto" disabled={!d.text.trim()} onClick={() => set({ phase: 'tick' })}>
            I’m done
          </Button>
          {!d.text.trim() && <p className="-mt-3 text-sm text-ink-soft">Type something first, even a guess. Guessing helps you remember.</p>}

          <div className="space-y-3 border-t border-line/10 pt-4">
            {steps.length > 0 && (
              <div>
                <Button variant="secondary" size="sm" onClick={askHint} disabled={pausing || d.hints >= steps.length}>
                  {pausing
                    ? `Hint coming in ${pauseLeft}s…`
                    : d.hints >= steps.length
                      ? 'No more hints'
                      : steps[d.hints]?.audio
                        ? `🔊 Hear the answer (hint ${d.hints + 1} of ${steps.length})`
                        : `Show a hint (${d.hints + 1} of ${steps.length})`}
                </Button>
                <p className="mt-1 text-sm text-ink-soft">Try first. Hints are fine in practice; your result will show you used one.</p>
                {draftHints && <p className="mt-1 text-xs font-semibold text-amber-800">Draft hints: only you see these until they are approved.</p>}
              </div>
            )}
            <Button variant="ghost" size="sm" loading={saving} onClick={() => save({ shown: true })}>
              I’m stuck, show me
            </Button>
            {error && <Alert kind="error">{error}</Alert>}
            <Timer seconds={timerSeconds(q)} />
          </div>
        </>
      )}

      {d.phase !== 'answer' && !(d.shown && !d.text.trim()) && (
        <Card className="bg-page">
          <p className="text-sm font-semibold text-ink-soft">Your answer {d.shown && '(you chose “I’m stuck”)'}</p>
          <p className="mt-1 whitespace-pre-wrap">
            {d.text.trim()
              ? highlight(d.text, d.phase === 'result' ? [] : q.points.map((p) => p.text)).map((t, i) =>
                  t.hit ? <mark key={i} className="spot">{t.text}</mark> : <span key={i}>{t.text}</span>,
                )
              : <em className="text-ink-soft">No answer typed</em>}
          </p>
        </Card>
      )}

      {(d.phase === 'tick' || d.phase === 'model') && (
        <section>
          <h2 className="text-lg font-bold">
            {d.shown
              ? 'The marking points'
              : oneStep
                ? q.points.length === 1
                  ? 'Mark it: tick the point if you made it'
                  : 'Mark it: tick each point you made'
                : d.phase === 'tick'
                  ? 'Step 1: tick each point you made'
                  : 'Step 2: check with the model answer'}
          </h2>
          {!d.shown && (
            <ul className="mt-1 space-y-0.5 text-sm text-ink-soft">
              <li>✓ Tick it if your answer gives the same idea, even in different words.</li>
              <li>✗ Don’t tick it for a matching word on its own, or an answer that is too vague.</li>
              <li>Words from your answer are <mark className="spot">highlighted</mark> to help you look. You decide.</li>
            </ul>
          )}
          <ul className="mt-3 space-y-2">
            {q.points.map((p, i) => {
              const spots = spotted(p.text, d.text)
              return (
                <li key={i}>
                  <label
                    className={cx(
                      'flex min-h-12 items-start gap-3 rounded-xl p-3 ring-1',
                      d.ticks[i] && !d.shown ? 'bg-emerald-50 ring-emerald-300' : 'bg-surface ring-line/15',
                      !d.shown && 'cursor-pointer',
                    )}
                  >
                    {!d.shown && (
                      <input
                        type="checkbox"
                        className="mt-1 h-6 w-6 shrink-0 accent-emerald-700"
                        checked={d.ticks[i]}
                        onChange={(e) => set({ ticks: d.ticks.map((t, j) => (j === i ? e.target.checked : t)) })}
                      />
                    )}
                    <span className="flex-1">
                      <span className="block">
                        {d.shown
                          ? p.text
                          : highlight(p.text, [d.text]).map((t, k) => (t.hit ? <mark key={k} className="spot">{t.text}</mark> : <span key={k}>{t.text}</span>))}
                      </span>
                      <span className="text-sm text-ink-soft">
                        {p.marks} mark{p.marks === 1 ? '' : 's'}
                        {!d.shown && (spots.length > 0 ? <> · we spotted: <em>{spots.join(', ')}</em></> : ' · no matching words: check the idea carefully')}
                      </span>
                    </span>
                    {!d.shown && <span aria-hidden="true" className="text-xl">{d.ticks[i] ? '✓' : ''}</span>}
                  </label>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {(d.phase === 'model' || (canSave && q.accept.length > 0)) && (
        <Card className="fade-up border-l-8 border-mod">
          {!oneStep && (
            <>
              <h2 className="text-lg font-bold">Model answer</h2>
              <p className="mt-1 whitespace-pre-wrap">{q.answer}</p>
            </>
          )}
          {q.accept.length > 0 && (
            <>
              <h3 className={cx('font-semibold', !oneStep && 'mt-3')}>Also accept</h3>
              <ul className="list-disc pl-6">
                {q.accept.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </>
          )}
          {!d.shown && !oneStep && <p className="mt-3 text-sm text-ink-soft">You can change your ticks now, once, before saving.</p>}
        </Card>
      )}

      {d.phase === 'tick' && !oneStep && (
        <Button size="lg" className="w-full sm:w-auto" onClick={() => set({ phase: 'model' })}>
          Next: see the model answer
        </Button>
      )}
      {canSave && (
        <>
          {!d.shown && (
            <p className="text-lg font-bold">
              Your mark: {score} / {q.marks}
            </p>
          )}
          {error && <Alert kind="error">{error}</Alert>}
          <Button size="lg" className="w-full sm:w-auto" loading={saving} onClick={() => save()}>
            Save my result
          </Button>
        </>
      )}

      {d.phase === 'result' && (
        <div className="fade-up space-y-4">
          <p
            className={cx(
              'rounded-xl p-4 text-xl font-bold ring-1',
              d.shown
                ? 'bg-amber-50 text-amber-900 ring-amber-200'
                : score === q.marks
                  ? 'bg-emerald-50 text-emerald-900 ring-emerald-200'
                  : 'bg-surface text-ink ring-line/15',
            )}
            role="status"
          >
            {d.shown ? '📖 Here’s the answer' : <>{score === q.marks ? '✓ ' : ''}{resultText(saved?.score ?? score, q.marks, d.hints, d.shown)}</>}
            {d.shown && (
              <span className="mt-1 block text-base font-normal">Getting stuck is part of learning. Read it now and you’ll know it next time.</span>
            )}
          </p>
          {/* The model answer stays on screen: the moment after a miss is the best time to learn it. */}
          {score < q.marks || d.shown ? (
            <>
              {covered ? (
                <Card className="border-l-8 border-mod bg-page">
                  <p className="font-semibold">Model answer covered. Write it from memory.</p>
                  <Button variant="ghost" size="sm" onClick={() => setCovered(false)}>
                    Show the model answer
                  </Button>
                </Card>
              ) : (
                <Card className="border-l-8 border-mod">
                  {d.shown && q.points.length > 1 && (
                    <>
                      <h2 className="text-lg font-bold">The points that earn marks</h2>
                      <ul className="mt-1 mb-3 list-disc space-y-0.5 pl-6">
                        {q.points.map((p, i) => (
                          <li key={i}>
                            {p.text} <span className="text-sm text-ink-soft">({p.marks} mark{p.marks === 1 ? '' : 's'})</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  <h2 className="text-lg font-bold">Model answer</h2>
                  <p className="mt-1 whitespace-pre-wrap">{q.answer}</p>
                  {d.shown && q.accept.length > 0 && (
                    <>
                      <h3 className="mt-3 font-semibold">Also accept</h3>
                      <ul className="list-disc pl-6">
                        {q.accept.map((a) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </Card>
              )}
              <section className="space-y-2">
                <label htmlFor={`own-${q.id}`} className="block">
                  <span className="block text-lg font-bold">
                    {d.shown ? 'Your turn: try it in your own words' : 'Want it to stick? Write it in your own words'}{' '}
                    <span className="text-base font-normal text-ink-soft">(optional)</span>
                  </span>
                  <span className="block text-sm text-ink-soft">
                    Not marked. Cover the answer and write it your way: it’s the quickest way to remember it. Or go straight on.
                  </span>
                </label>
                <textarea
                  id={`own-${q.id}`}
                  value={ownWords}
                  onChange={(e) => setOwnWords(e.target.value)}
                  rows={q.marks <= 1 ? 2 : Math.min(8, 2 + q.marks)}
                  maxLength={5000}
                  placeholder="Write the answer in your own words"
                  className="w-full rounded-xl bg-surface p-4 shadow-inner outline-none ring-1 ring-line/25 focus:ring-2 focus:ring-mod-accent"
                />
                {!covered && (
                  <Button variant="secondary" size="sm" onClick={() => setCovered(true)}>
                    Cover the model answer
                  </Button>
                )}
                {ownWords.trim() && (
                  <p className="text-sm font-semibold text-emerald-800" role="status">
                    ✓ Well done. {covered ? 'Show the model answer to check it, or go on.' : 'Press Next question when you’re ready.'}
                  </p>
                )}
              </section>
            </>
          ) : (
            <details className="rounded-xl bg-surface p-3 ring-1 ring-line/10">
              <summary className="cursor-pointer font-semibold">See the model answer</summary>
              <p className="mt-2 whitespace-pre-wrap">{q.answer}</p>
            </details>
          )}
          <Button size="lg" className="w-full sm:w-auto" onClick={() => saved && onSaved(saved)} autoFocus={score === q.marks && !d.shown}>
            Next question
          </Button>
        </div>
      )}
    </div>
  )
}

function Timer({ seconds }: { seconds: number }) {
  const [on, setOn] = useState(prefs.timer)
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    if (!on) return
    setLeft(seconds)
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [on, seconds])
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex min-h-12 cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          className="h-5 w-5 accent-brand"
          checked={on}
          onChange={(e) => {
            prefs.timer = e.target.checked
            setOn(e.target.checked)
          }}
        />
        Timer (about 1 minute per mark)
      </label>
      {on && (
        <span className={cx('font-mono text-base font-bold', left === 0 && 'text-rose-700')} aria-live={left === 0 ? 'polite' : 'off'}>
          {left === 0 ? 'Time’s up: finish your sentence, then press I’m done.' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
        </span>
      )}
    </div>
  )
}

function Summary({
  module,
  attempts,
  done,
  total,
  lesson,
  part,
  byId,
  onReset,
}: {
  module: ModuleId
  attempts: Attempt[]
  done: Attempt[]
  total: number
  lesson: number
  part: PartKey
  byId: Map<string, Question>
  onReset: () => void
}) {
  const r =roundsFor(done, lesson, part, total)[0]
  const all = roundsFor(attempts, lesson, part, total).filter((x) => x.complete)
  const best = all.reduce((b, x) => Math.max(b, x.score), 0)
  const shown = done.filter((a) => a.shown_answer)
  const withHints = done.filter((a) => a.hints_used > 0 && !a.shown_answer)
  // Everything that lost marks, worst first: these are the ones to go over before the exam.
  const review = done
    .filter((a) => a.shown_answer || a.score < a.max_score)
    .sort((x, y) => Number(y.shown_answer) - Number(x.shown_answer) || x.score / x.max_score - y.score / y.max_score)
  const right = done.filter((a) => !a.shown_answer && a.score >= a.max_score)
  return (
    <div className="fade-up space-y-5">
      <h1 className="text-3xl font-extrabold">Part finished</h1>
      <Card>
        <p className="text-4xl font-extrabold text-mod">
          {r?.score ?? 0} / {r?.max ?? 0}
        </p>
        <p className="mt-1 text-ink-soft">
          {r?.hints ? `${r.hints} hint${r.hints === 1 ? '' : 's'} used` : 'No hints used'}
          {shown.length > 0 && ` · ${shown.length} shown answer${shown.length === 1 ? '' : 's'}`}
          {all.length > 1 && ` · Best so far: ${best}/${r?.max ?? 0}`}
        </p>
      </Card>
      {review.length > 0 ? (
        <section>
          <h2 className="text-lg font-bold">Go over these ({review.length})</h2>
          <p className="text-sm text-ink-soft">Questions where you lost marks or chose “I’m stuck”. Tap one to see your answer and the model answer.</p>
          <ul className="mt-2 space-y-2">
            {review.map((a) => (
              <li key={a.question_id}>
                <AnswerCard a={a} q={byId.get(a.question_id)} />
              </li>
            ))}
          </ul>
        </section>
      ) : (
        r?.complete && <Alert kind="ok">Full marks on every question. Try the next lesson, or the flash cards in Revision.</Alert>
      )}
      {right.length > 0 && review.length > 0 && (
        <details className="rounded-xl bg-surface p-3 ring-1 ring-line/10">
          <summary className="flex min-h-10 cursor-pointer items-center font-semibold">Questions you got right ({right.length})</summary>
          <ul className="mt-2 space-y-2">
            {right.map((a) => (
              <li key={a.question_id}>
                <AnswerCard a={a} q={byId.get(a.question_id)} />
              </li>
            ))}
          </ul>
        </details>
      )}
      {withHints.length > 0 && (
        <p className="text-ink-soft">
          You used hints on {withHints.length} question{withHints.length === 1 ? '' : 's'}. Try those again without hints next time.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <ButtonLink to={`/${module}`} size="lg">
          Back to lessons
        </ButtonLink>
        <Button size="lg" variant="secondary" onClick={onReset}>
          Reset and try again
        </Button>
      </div>
    </div>
  )
}

/** One question on the end-of-part list: tap to open your answer and the model answer, right here. */
function AnswerCard({ a, q }: { a: Attempt; q: Question | undefined }) {
  if (!q) return null
  return (
    <details className="group rounded-xl bg-surface ring-1 ring-line/15 open:ring-mod-accent">
      <summary className="flex min-h-12 cursor-pointer list-none items-start justify-between gap-3 p-3 hover:bg-mod-tint">
        <span>{q.q}</span>
        <span className="shrink-0 text-right text-sm font-semibold text-mod">
          {a.shown_answer ? 'Shown answer' : `${a.score} / ${a.max_score}`}
          <span className="block font-normal">
            <span className="group-open:hidden">Model answer ▾</span>
            <span className="hidden group-open:inline">Hide ▴</span>
          </span>
        </span>
      </summary>
      <div className="space-y-3 border-t border-line/10 p-3">
        <div>
          <p className="text-sm font-semibold text-ink-soft">Your answer</p>
          <p className="whitespace-pre-wrap">{a.answer?.trim() ? a.answer : <em className="text-ink-soft">No answer typed</em>}</p>
        </div>
        <div className="rounded-lg border-l-4 border-mod bg-page p-3">
          <p className="text-sm font-semibold text-ink-soft">Model answer</p>
          <p className="whitespace-pre-wrap">{q.answer}</p>
        </div>
      </div>
    </details>
  )
}
