import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { supabase } from '../lib/supabase'
import { fullName, type Enrolment, type Profile } from '../lib/auth'
import { MODULES, loadModule, type ModuleData } from '../lib/modules'
import { ago, firstPerRound, lastActive, loadLearnerProgress, saveAdminComment, totals, type AdminAttempt, type AdminPaper } from '../lib/adminData'
import { band } from '../lib/practice'
import type { ModuleId, Paper, Question } from '../content/types'
import { Alert, Button, Card, Spinner, cx } from '../components/ui'

/** Admin: one learner's progress in detail (lessons, rounds, every answer, practice papers). */
export default function AdminLearner() {
  const { id } = useParams()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [enrolments, setEnrolments] = useState<Enrolment[]>([])
  const [data, setData] = useState<{ attempts: AdminAttempt[]; papers: AdminPaper[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    Promise.all([
      supabase.from('profiles').select('*').eq('id', id).single(),
      supabase.from('enrolments').select('*').eq('user_id', id),
      loadLearnerProgress(id),
    ])
      .then(([p, e, d]) => {
        if (p.error) throw new Error(p.error.message)
        setProfile(p.data as Profile)
        setEnrolments((e.data as Enrolment[]) ?? [])
        setData(d)
      })
      .catch((e: Error) => setError(e.message))
  }, [id])

  if (error) return <div className="mx-auto max-w-5xl p-6"><Alert kind="error">{error}</Alert></div>
  if (!profile || !data) return <div className="grid h-64 place-items-center text-brand"><Spinner /></div>

  const modules = enrolments.map((e) => e.module).filter((m) => MODULES[m])
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <Link to="/admin#learners" className="inline-flex min-h-12 items-center font-semibold text-brand underline-offset-4 hover:underline">
        ← Admin
      </Link>
      <div>
        <h1 className="text-3xl font-extrabold">{fullName(profile)}</h1>
        <p className="text-ink-soft">
          {profile.group_code ?? '–'} · {profile.email} · joined {new Date(profile.created_at).toLocaleDateString('en-IE')} · last active{' '}
          {ago(lastActive([...data.attempts, ...data.papers]))}
        </p>
        <ul className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
          {enrolments.map((e) => (
            <li key={e.module} className="rounded-full bg-page px-3 py-1 ring-1 ring-line/15">
              {MODULES[e.module]?.short}: {e.status}
            </li>
          ))}
        </ul>
      </div>
      {modules.length === 0 && <p className="text-ink-soft">No modules yet.</p>}
      {modules.map((m) => (
        <ModuleDetail
          key={m}
          module={m}
          attempts={data.attempts.filter((a) => a.module === m)}
          papers={data.papers.filter((p) => p.module === m)}
          onPaper={(p) => setData((d) => d && { ...d, papers: d.papers.map((x) => (x.id === p.id ? p : x)) })}
        />
      ))}
    </div>
  )
}

function ModuleDetail({ module, attempts, papers, onPaper }: { module: ModuleId; attempts: AdminAttempt[]; papers: AdminPaper[]; onPaper: (p: AdminPaper) => void }) {
  const [content, setContent] = useState<ModuleData | null>(null)
  useEffect(() => {
    void loadModule(module)?.then(setContent)
  }, [module])
  const counted = useMemo(() => firstPerRound(attempts), [attempts])
  if (!content) return <Card><Spinner /></Card>
  const c = content.content
  const byId = new Map(c.questions.map((q) => [q.id, q]))
  const t = totals(counted)
  // Lesson-practice questions only (CSH uses a core set; the rest are in Revision only).
  const practiced = new Set(c.lessons.flatMap((l) => [...l.A, ...l.B]))
  const distinct = new Set(counted.map((a) => a.question_id).filter((id) => practiced.has(id))).size
  const submitted = papers.filter((p) => p.submitted_at)
  const bestPaper = submitted.reduce<AdminPaper | null>((b, p) => (!b || (p.score ?? 0) / (p.max_score || 1) > (b.score ?? 0) / (b.max_score || 1) ? p : b), null)

  return (
    <section className="space-y-4" aria-label={MODULES[module].title}>
      <h2 className="text-2xl font-bold">{MODULES[module].title}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Questions tried" value={`${distinct} / ${practiced.size}`} />
        <Tile label="Self-marked score" value={t.pct === null ? '–' : `${t.pct}%`} sub={`${t.score} / ${t.max} marks`} />
        <Tile label="Full marks" value={String(t.full)} sub={`of ${t.answered} answers`} />
        <Tile label="Hints used" value={String(t.hints)} />
        <Tile label="Shown answers" value={String(t.shown)} warn={t.shown > 0} />
        <Tile label="Practice papers" value={`${submitted.length} done`} sub={bestPaper ? `best ${bestPaper.score}/${bestPaper.max_score} · ${band(bestPaper.score ?? 0, bestPaper.max_score ?? 0).name}` : papers.length ? 'in progress' : 'not started'} />
      </div>

      <Card>
        <h3 className="text-lg font-bold">Lessons</h3>
        <p className="text-sm text-ink-soft">Latest round of each part. “Rounds” counts resets; best is the best complete round.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-page">
              <tr>
                <th className="p-2">Lesson</th>
                <th className="p-2">Part</th>
                <th className="p-2">Done</th>
                <th className="p-2">Score</th>
                <th className="p-2">Hints</th>
                <th className="p-2">Shown</th>
                <th className="p-2">Rounds · best</th>
                <th className="p-2">Last</th>
              </tr>
            </thead>
            <tbody>
              {c.lessons.flatMap((l) =>
                (['A', 'B'] as const).map((part) => {
                  const ids = part === 'A' ? l.A : l.B
                  const xs = counted.filter((a) => a.part === part && a.lesson === l.n && ids.includes(a.question_id))
                  const rounds = [...new Set(xs.map((a) => a.round))].sort((a, b) => a - b)
                  const latest = rounds.length ? xs.filter((a) => a.round === rounds[rounds.length - 1]) : []
                  const lt = totals(latest)
                  const complete = rounds.map((r) => xs.filter((a) => a.round === r)).filter((r) => r.length >= ids.length).map(totals)
                  const best = complete.reduce<ReturnType<typeof totals> | null>((b, x) => (!b || x.score > b.score ? x : b), null)
                  return (
                    <tr key={`${l.n}${part}`} className={cx('border-t border-line/10', part === 'A' && 'border-line/25')}>
                      <td className="p-2">{part === 'A' ? <span className="font-semibold">{l.n}. {l.title}</span> : ''}</td>
                      <td className="p-2">{part}</td>
                      <td className="p-2 whitespace-nowrap">
                        <Bar n={lt.answered} of={ids.length} />
                      </td>
                      <td className="p-2 whitespace-nowrap">{lt.answered ? `${lt.score}/${lt.max}` : '–'}</td>
                      <td className="p-2">{lt.answered ? lt.hints : '–'}</td>
                      <td className={cx('p-2', lt.shown > 0 && 'font-semibold text-amber-800')}>{lt.answered ? lt.shown : '–'}</td>
                      <td className="p-2 whitespace-nowrap">{rounds.length ? `${rounds.length}${best ? ` · ${best.score}/${best.max}` : ''}` : '–'}</td>
                      <td className="p-2 whitespace-nowrap text-ink-soft">{ago(lastActive(xs))}</td>
                    </tr>
                  )
                }),
              )}
              {(() => {
                const xs = counted.filter((a) => a.part === 'M')
                const mt = totals(xs)
                return (
                  <tr className="border-t border-line/25">
                    <td className="p-2 font-semibold">Mixed: all lessons</td>
                    <td className="p-2">A</td>
                    <td className="p-2">{mt.answered} answered</td>
                    <td className="p-2">{mt.answered ? `${mt.score}/${mt.max}` : '–'}</td>
                    <td className="p-2">{mt.answered ? mt.hints : '–'}</td>
                    <td className="p-2">{mt.answered ? mt.shown : '–'}</td>
                    <td className="p-2">–</td>
                    <td className="p-2 text-ink-soft">{ago(lastActive(xs))}</td>
                  </tr>
                )
              })()}
            </tbody>
          </table>
        </div>
      </Card>

      <Papers module={module} papers={papers} byId={byId} defs={c.papers ?? []} onPaper={onPaper} />
      <Answers attempts={attempts} byId={byId} lessons={c.lessons.map((l) => ({ n: l.n, title: l.title }))} />
    </section>
  )
}

function Tile({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className={cx('rounded-xl bg-surface p-3 ring-1 ring-line/10', warn && 'bg-amber-50 ring-amber-200')}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</p>
      <p className="text-2xl font-extrabold">{value}</p>
      {sub && <p className="text-xs text-ink-soft">{sub}</p>}
    </div>
  )
}

export function Bar({ n, of }: { n: number; of: number }) {
  const pct = of ? Math.min(100, Math.round((n / of) * 100)) : 0
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-block h-2 w-16 overflow-hidden rounded bg-page ring-1 ring-line/15" aria-hidden="true">
        <span className={cx('block h-full', pct === 100 ? 'bg-emerald-600' : 'bg-signal-ink')} style={{ width: `${pct}%` }} />
      </span>
      {n}/{of}
    </span>
  )
}

function Papers({ papers, byId, defs, onPaper }: { module: ModuleId; papers: AdminPaper[]; byId: Map<string, Question>; defs: Paper[]; onPaper: (p: AdminPaper) => void }) {
  return (
    <Card>
      <h3 className="text-lg font-bold">Practice papers</h3>
      {papers.length === 0 ? (
        <p className="text-ink-soft">No practice papers started.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {[...papers].reverse().map((p) => {
            const def = defs.find((d) => d.id === p.answers?.paper)
            const ids = def ? [...def.A, ...def.B.flat()] : Object.keys(p.answers?.text ?? {})
            // As printed on the paper: A3, B2(b)(i).
            const labels = def && [
              ...def.A.map((_, i) => `A${i + 1}`),
              ...def.B.flatMap((g, i) => g.map((id, j) => `B${i + 1}${(def.bLabels?.[i]?.[j] ?? byId.get(id)?.partLabel ?? 'abcdef'[j]).replace(/^([a-f])/, '($1)')}`)),
            ]
            const b = p.submitted_at ? band(p.score ?? 0, p.max_score ?? 0) : null
            return (
              <li key={p.id}>
                <details className="rounded-xl bg-page ring-1 ring-line/10">
                  <summary className="flex min-h-12 cursor-pointer flex-wrap items-center justify-between gap-2 p-3">
                    <span className="font-semibold">{def?.title ?? p.answers?.paper ?? 'Paper'}</span>
                    <span className="text-sm">
                      {b ? `${p.score}/${p.max_score} · ${b.pct}% · ${b.name}` : 'In progress'} · started {new Date(p.started_at).toLocaleString('en-IE')}
                      {p.answers?.extraMinutes ? ` · +${p.answers.extraMinutes} min extra time` : ''}
                      {p.admin_comment ? ' · 💬' : ''}
                    </span>
                  </summary>
                  <div className="space-y-3 border-t border-line/10 p-3">
                    <ol className="space-y-2">
                      {ids.map((qid, i) => {
                        const q = byId.get(qid)
                        const ticks = p.ticks?.[qid] ?? []
                        const ans = p.answers?.text?.[qid] ?? ''
                        return (
                          <li key={qid} className="rounded-lg bg-surface p-3 ring-1 ring-line/10">
                            <p className="text-sm font-semibold text-ink-soft">
                              {labels?.[i] ?? `Question ${i + 1}`} · {q?.marks ?? '?'} mark{q?.marks === 1 ? '' : 's'}
                              {p.submitted_at && ` · ticked ${q ? ticks.reduce((s, t) => s + (q.points[t]?.marks ?? 0), 0) : ticks.length}`}
                            </p>
                            <p className="font-semibold">{q?.q ?? qid}</p>
                            <p className="mt-1 whitespace-pre-wrap">{ans.trim() ? ans : <em className="text-ink-soft">blank</em>}</p>
                            {q && p.submitted_at && (
                              <ul className="mt-1 text-sm">
                                {q.points.map((pt, j) => (
                                  <li key={j} className={ticks.includes(j) ? 'text-emerald-800' : 'text-ink-soft'}>
                                    {ticks.includes(j) ? '✓' : '✗'} {pt.text}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        )
                      })}
                    </ol>
                    {p.submitted_at && <Comment paper={p} onSaved={onPaper} />}
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function Comment({ paper, onSaved }: { paper: AdminPaper; onSaved: (p: AdminPaper) => void }) {
  const [text, setText] = useState(paper.admin_comment ?? '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | string>('idle')
  return (
    <div>
      <label className="block text-sm font-semibold" htmlFor={`c-${paper.id}`}>
        Comment for the learner (they see it with their result)
      </label>
      <textarea id={`c-${paper.id}`} value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={1000} className="mt-1 w-full rounded-xl bg-surface p-3 ring-1 ring-line/25" />
      <div className="mt-1 flex items-center gap-3">
        <Button
          size="sm"
          loading={state === 'saving'}
          onClick={async () => {
            setState('saving')
            try {
              await saveAdminComment(paper.id, text.trim())
              onSaved({ ...paper, admin_comment: text.trim() })
              setState('saved')
            } catch (e) {
              setState((e as Error).message)
            }
          }}
        >
          Save comment
        </Button>
        {state === 'saved' && <span className="text-sm font-semibold text-emerald-800">✓ Saved</span>}
        {state !== 'idle' && state !== 'saving' && state !== 'saved' && <span className="text-sm text-rose-800">{state}</span>}
      </div>
    </div>
  )
}

function Answers({ attempts, byId, lessons }: { attempts: AdminAttempt[]; byId: Map<string, Question>; lessons: { n: number; title: string }[] }) {
  const [lesson, setLesson] = useState<string>('all')
  const [only, setOnly] = useState<'all' | 'lost' | 'shown' | 'hints'>('all')
  const list = [...attempts]
    .reverse()
    .filter((a) => lesson === 'all' || (lesson === 'M' ? a.part === 'M' : a.part !== 'M' && `${a.lesson}${a.part}` === lesson))
    .filter((a) => only === 'all' || (only === 'lost' ? a.shown_answer || a.score < a.max_score : only === 'shown' ? a.shown_answer : a.hints_used > 0))
  const shownList = list.slice(0, 200)
  return (
    <Card>
      <h3 className="text-lg font-bold">Every answer ({attempts.length})</h3>
      <div className="mt-2 flex flex-wrap gap-3">
        <label className="text-sm font-semibold">
          Part
          <select className="mt-1 block min-h-12 rounded-xl bg-surface px-3 ring-1 ring-line/25" value={lesson} onChange={(e) => setLesson(e.target.value)}>
            <option value="all">All</option>
            {lessons.flatMap((l) => [
              <option key={`${l.n}A`} value={`${l.n}A`}>Lesson {l.n} · Part A</option>,
              <option key={`${l.n}B`} value={`${l.n}B`}>Lesson {l.n} · Part B</option>,
            ])}
            <option value="M">Mixed</option>
          </select>
        </label>
        <label className="text-sm font-semibold">
          Show
          <select className="mt-1 block min-h-12 rounded-xl bg-surface px-3 ring-1 ring-line/25" value={only} onChange={(e) => setOnly(e.target.value as typeof only)}>
            <option value="all">All answers</option>
            <option value="lost">Lost marks or shown</option>
            <option value="shown">Shown answer only</option>
            <option value="hints">Used hints</option>
          </select>
        </label>
      </div>
      {list.length === 0 ? (
        <p className="mt-3 text-ink-soft">No answers here yet.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {shownList.map((a, i) => {
            const q = byId.get(a.question_id)
            return (
              <li key={`${a.question_id}:${a.round}:${a.created_at}:${i}`}>
                <details className="rounded-xl bg-page ring-1 ring-line/10">
                  <summary className="flex min-h-12 cursor-pointer items-start justify-between gap-3 p-3">
                    <span>
                      <span className="block text-xs font-semibold text-ink-soft">
                        {a.part === 'M' ? 'Mixed' : `L${a.lesson} ${a.part}`} · round {a.round} · {new Date(a.created_at).toLocaleString('en-IE')}
                      </span>
                      {q?.q ?? a.question_id}
                    </span>
                    <span className={cx('shrink-0 text-right text-sm font-semibold', a.shown_answer ? 'text-amber-800' : a.score >= a.max_score ? 'text-emerald-800' : 'text-ink')}>
                      {a.shown_answer ? 'Shown answer' : `${a.score}/${a.max_score}`}
                      <span className="block font-normal text-ink-soft">{a.hints_used ? `${a.hints_used} hint${a.hints_used === 1 ? '' : 's'}` : 'no hints'}</span>
                    </span>
                  </summary>
                  <div className="space-y-2 border-t border-line/10 p-3 text-sm">
                    <div>
                      <p className="font-semibold text-ink-soft">Their answer</p>
                      <p className="whitespace-pre-wrap text-base">{a.answer?.trim() ? a.answer : <em className="text-ink-soft">No answer typed</em>}</p>
                    </div>
                    {q && (
                      <ul>
                        {q.points.map((pt, j) => (
                          <li key={j} className={a.ticks?.includes(j) ? 'text-emerald-800' : 'text-ink-soft'}>
                            {a.ticks?.includes(j) ? '✓' : '✗'} {pt.text} ({pt.marks})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </details>
              </li>
            )
          })}
          {list.length > shownList.length && <li className="text-sm text-ink-soft">Showing the latest 200 of {list.length}. Use the filters to narrow down.</li>}
        </ul>
      )}
    </Card>
  )
}
