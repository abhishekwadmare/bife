import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Enrolment, Profile } from '../lib/auth'
import { MODULE_IDS, MODULES, loadModule, type ModuleData } from '../lib/modules'
import { ago, firstPerRound, lastActive, latestRounds, loadModuleProgress, mostMissed, toCsv, totals, type AdminAttempt, type AdminPaper } from '../lib/adminData'
import { band } from '../lib/practice'
import type { ModuleId } from '../content/types'
import { Alert, Button, Spinner, cx } from '../components/ui'
import { Bar } from './AdminLearner'

type SortKey = 'name' | 'done' | 'score' | 'shown' | 'active'

/** Admin: every approved learner in one module, one row each, with a link to their detail page. */
export function ProgressTable({ learners, enrolments }: { learners: Profile[]; enrolments: Enrolment[] }) {
  const modules = MODULE_IDS.filter((m) => MODULES[m] && loadModule(m))
  const [module, setModule] = useState<ModuleId>(modules[0])
  const [group, setGroup] = useState<'all' | 'NA' | 'NB' | 'NC'>('all')
  const [sort, setSort] = useState<SortKey>('name')
  const [content, setContent] = useState<ModuleData | null>(null)
  const [data, setData] = useState<{ attempts: AdminAttempt[]; papers: AdminPaper[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!module) return
    setData(null)
    setError(null)
    void loadModule(module)?.then(setContent)
    loadModuleProgress(module)
      .then(setData)
      .catch((e: Error) => setError(e.message))
  }, [module])

  const practiced = useMemo(() => new Set(content?.content.lessons.flatMap((l) => [...l.A, ...l.B]) ?? []), [content])
  const rows = useMemo(() => {
    if (!data || !content) return []
    const approved = new Set(enrolments.filter((e) => e.module === module && e.status === 'approved').map((e) => e.user_id))
    return learners
      .filter((p) => approved.has(p.id) && (group === 'all' || p.group_code === group))
      .map((p) => {
        const mine = firstPerRound(data.attempts.filter((a) => a.user_id === p.id))
        const papers = data.papers.filter((x) => x.user_id === p.id)
        const lessons = content.content.lessons.map((l) => {
          const part = (k: 'A' | 'B') => {
            const inPart = new Set(k === 'A' ? l.A : l.B)
            const xs = mine.filter((a) => a.part === k && a.lesson === l.n && inPart.has(a.question_id))
            const latest = xs.length ? Math.max(...xs.map((a) => a.round)) : 0
            return { done: xs.filter((a) => a.round === latest).length, of: (k === 'A' ? l.A : l.B).length }
          }
          return { n: l.n, A: part('A'), B: part('B') }
        })
        const pct = (x: AdminPaper) => (x.score ?? 0) / (x.max_score || 1)
        const best = papers.filter((x) => x.submitted_at).reduce<AdminPaper | null>((b, x) => (!b || pct(x) > pct(b) ? x : b), null)
        const t = totals(latestRounds(mine))
        return { p, t, lessons, distinct: new Set(mine.map((a) => a.question_id).filter((id) => practiced.has(id))).size, best, papers: papers.length, active: lastActive([...mine, ...papers]) }
      })
      .sort((x, y) => {
        if (sort === 'done') return y.distinct - x.distinct
        if (sort === 'score') return (y.t.pct ?? -1) - (x.t.pct ?? -1)
        if (sort === 'shown') return y.t.shown - x.t.shown
        if (sort === 'active') return (y.active ?? '').localeCompare(x.active ?? '')
        return `${x.p.last_name} ${x.p.first_name}`.localeCompare(`${y.p.last_name} ${y.p.first_name}`)
      })
  }, [data, content, learners, enrolments, module, group, sort, practiced])

  if (!module) return null
  // Lesson-practice questions (CSH uses a core set; the rest are in Revision only).
  const total = practiced.size
  const exportCsv = () => {
    const ls = content!.content.lessons
    const head = ['Last name', 'First name', 'Group', 'Email', `Questions tried (of ${total})`, ...ls.flatMap((l) => [`L${l.n} A done (of ${l.A.length})`, `L${l.n} B done (of ${l.B.length})`]), 'Score %', 'Hints', 'Shown answers', 'Best paper', 'Best paper max', 'Band', 'Papers started', 'Last active']
    const body = rows.map((r) => [
      r.p.last_name, r.p.first_name, r.p.group_code ?? '', r.p.email, r.distinct, ...r.lessons.flatMap((l) => [l.A.done, l.B.done]), r.t.pct ?? '', r.t.hints, r.t.shown,
      r.best?.score ?? '', r.best?.max_score ?? '', r.best ? band(r.best.score ?? 0, r.best.max_score ?? 0).name : '', r.papers, r.active ? new Date(r.active).toLocaleString('en-IE') : '',
    ])
    const url = URL.createObjectURL(new Blob([toCsv([head, ...body])], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `bife-${module}-progress-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const sel = 'mt-1 block min-h-12 rounded-xl bg-surface px-3 ring-1 ring-line/25'

  return (
    <section aria-labelledby="progress">
      <h2 id="progress" className="text-2xl font-bold">Progress</h2>
      <p className="text-sm text-ink-soft">Approved learners, latest round of each part. Click a name for every answer, round and practice paper.</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="text-sm font-semibold">
          Module
          <select className={sel} value={module} onChange={(e) => setModule(e.target.value as ModuleId)}>
            {modules.map((m) => (
              <option key={m} value={m}>{MODULES[m].title}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Group
          <select className={sel} value={group} onChange={(e) => setGroup(e.target.value as typeof group)}>
            <option value="all">All groups</option>
            {(['NA', 'NB', 'NC'] as const).map((g) => <option key={g}>{g}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Sort by
          <select className={sel} value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="name">Surname</option>
            <option value="done">Most questions done</option>
            <option value="score">Highest score</option>
            <option value="shown">Most shown answers</option>
            <option value="active">Last active</option>
          </select>
        </label>
        {rows.length > 0 && (
          <Button variant="secondary" onClick={exportCsv}>
            ⬇ Export CSV
          </Button>
        )}
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {!data || !content ? (
        <div className="grid h-24 place-items-center"><Spinner /></div>
      ) : rows.length === 0 ? (
        <p className="mt-4 text-ink-soft">No approved learners{group !== 'all' ? ' in this group' : ''} yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl bg-surface ring-1 ring-line/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-page">
              <tr>
                <th className="p-3">Learner</th>
                <th className="p-3">Tried</th>
                {content.content.lessons.map((l) => (
                  <th key={l.n} className="p-3 text-center" title={l.title}>L{l.n}<span className="block text-xs font-normal">A · B</span></th>
                ))}
                <th className="p-3">Score</th>
                <th className="p-3">Hints</th>
                <th className="p-3">Shown</th>
                <th className="p-3">Best paper</th>
                <th className="p-3">Last active</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.p.id} className="border-t border-line/10">
                  <td className="p-3">
                    <Link to={`/admin/learner/${r.p.id}`} className="font-semibold text-signal-ink underline-offset-4 hover:underline">
                      {r.p.last_name}, {r.p.first_name}
                    </Link>
                    <span className="block text-xs text-ink-soft">{r.p.group_code ?? '–'}</span>
                  </td>
                  <td className="p-3 whitespace-nowrap"><Bar n={r.distinct} of={total} /></td>
                  {r.lessons.map((l) => (
                    <td key={l.n} className="p-3 text-center whitespace-nowrap">
                      <Dot {...l.A} /> <Dot {...l.B} />
                    </td>
                  ))}
                  <td className="p-3 whitespace-nowrap">{r.t.pct === null ? '–' : `${r.t.pct}%`}</td>
                  <td className="p-3">{r.t.hints}</td>
                  <td className={cx('p-3', r.t.shown > 0 && 'font-semibold text-amber-800')}>{r.t.shown}</td>
                  <td className="p-3 whitespace-nowrap">{r.best ? `${r.best.score}/${r.best.max_score} · ${band(r.best.score ?? 0, r.best.max_score ?? 0).name}` : r.papers ? 'in progress' : '–'}</td>
                  <td className="p-3 whitespace-nowrap text-ink-soft">{ago(r.active)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-line/10 p-3 text-xs text-ink-soft">
            <Dot done={1} of={1} /> finished · <Dot done={1} of={2} /> started · <Dot done={0} of={1} /> not started
          </p>
        </div>
      )}
      {data && content && rows.length > 0 && <MostMissed data={content} attempts={data.attempts.filter((a) => rows.some((r) => r.p.id === a.user_id))} />}
    </section>
  )
}

/** The questions to go over in class: lowest scores and most "shown answers", for one lesson or all. */
function MostMissed({ data, attempts }: { data: ModuleData; attempts: AdminAttempt[] }) {
  const [lesson, setLesson] = useState(0)
  const byId = useMemo(() => new Map(data.content.questions.map((q) => [q.id, q])), [data])
  const list = useMemo(
    () => mostMissed(firstPerRound(attempts).filter((a) => byId.has(a.question_id) && (lesson === 0 || a.lesson === lesson))).slice(0, 10),
    [attempts, byId, lesson],
  )
  return (
    <section aria-labelledby="missed" className="mt-8">
      <h3 id="missed" className="text-xl font-bold">Most-missed questions</h3>
      <p className="text-sm text-ink-soft">
        For the module and group chosen above: the 10 questions with the lowest marks, to go over in class. Each learner’s latest answer counts; a shown answer is 0.
      </p>
      <label className="mt-3 inline-block max-w-full text-sm font-semibold">
        Lesson
        <select className="mt-1 block min-h-12 max-w-full rounded-xl bg-surface px-3 ring-1 ring-line/25" value={lesson} onChange={(e) => setLesson(Number(e.target.value))}>
          <option value={0}>All lessons</option>
          {data.content.lessons.map((l) => (
            <option key={l.n} value={l.n}>
              Lesson {l.n} · {l.title}
            </option>
          ))}
        </select>
      </label>
      {list.length === 0 ? (
        <p className="mt-3 text-ink-soft">No missed questions here yet.</p>
      ) : (
        <ol className="mt-3 space-y-2">
          {list.map((x) => {
            const q = byId.get(x.question_id)!
            return (
              <li key={q.id}>
                <details className="rounded-xl bg-surface ring-1 ring-line/10">
                  <summary className="flex min-h-12 cursor-pointer items-start justify-between gap-3 p-3">
                    <span>
                      <span className="block text-xs font-semibold text-ink-soft">
                        Lesson {q.lesson} · Part {q.part} · {q.marks} mark{q.marks === 1 ? '' : 's'}
                        {q.pastPaper && ' · ★ past paper'}
                      </span>
                      <span className="font-semibold">{q.q}</span>
                    </span>
                    <span className="shrink-0 text-right text-sm">
                      <strong>{x.pct}%</strong> average
                      <span className="block text-ink-soft">
                        {x.learners} learner{x.learners === 1 ? '' : 's'}
                        {x.shown > 0 && ` · ${x.shown} shown`}
                      </span>
                    </span>
                  </summary>
                  <div className="border-t border-line/10 p-3">
                    <p className="text-sm font-semibold text-ink-soft">Model answer</p>
                    <p className="whitespace-pre-wrap">{q.answer}</p>
                  </div>
                </details>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

/** One part's status: full, partly done or not started (with the count, so it isn't colour only). */
function Dot({ done, of }: { done: number; of: number }) {
  const full = done >= of && of > 0
  return (
    <span
      title={`${done}/${of}`}
      className={cx(
        'inline-grid h-7 min-w-7 place-items-center rounded-full px-1 text-xs font-bold',
        full ? 'bg-emerald-600 text-white' : done ? 'bg-amber-200 text-amber-900' : 'bg-page text-ink-soft ring-1 ring-line/15',
      )}
    >
      {full ? '✓' : done ? done : '–'}
    </span>
  )
}
