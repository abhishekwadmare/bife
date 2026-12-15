// Practice results: saved to Supabase (or to this browser in the local demo).
import { demoMode, supabase } from './supabase'
import type { ModuleId } from '../content/types'

export type PartKey = 'A' | 'B' | 'M'

export type Attempt = {
  question_id: string
  lesson: number
  part: PartKey
  round: number
  answer: string
  ticks: number[]
  score: number
  max_score: number
  hints_used: number
  shown_answer: boolean
  created_at: string
}

const demoKey = (m: ModuleId) => `bife-demo-attempts:${m}`

/** The admin previewing a module they are not enrolled in: results stay in this browser. */
let localOnly = false
export const setLocalOnly = (v: boolean) => {
  localOnly = v
}
const local = () => demoMode || localOnly

export async function loadAttempts(userId: string, module: ModuleId): Promise<Attempt[]> {
  if (local()) return JSON.parse(localStorage.getItem(demoKey(module)) ?? '[]')
  // Supabase returns at most 1000 rows per request: read page by page, or a keen learner's newest answers go missing.
  const PAGE = 1000
  const out: Attempt[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('attempts')
      .select('question_id,lesson,part,round,answer,ticks,score,max_score,hints_used,shown_answer,created_at')
      .eq('user_id', userId)
      .eq('module', module)
      .order('created_at')
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) throw error
    out.push(...(data as Attempt[]))
    if (data.length < PAGE) return out
  }
}

export async function saveAttempt(userId: string, module: ModuleId, a: Omit<Attempt, 'created_at'>): Promise<Attempt> {
  const row = { ...a, created_at: new Date().toISOString() }
  if (local()) {
    const all = JSON.parse(localStorage.getItem(demoKey(module)) ?? '[]')
    all.push(row)
    localStorage.setItem(demoKey(module), JSON.stringify(all))
    return row
  }
  const { error } = await supabase.from('attempts').insert({ ...a, user_id: userId, module })
  if (error) throw error
  return row
}

// ---- Rounds -------------------------------------------------------------------------------
// "Reset this part" starts a new round. Earlier rounds are kept; the card shows the best one.
// The new round number is remembered in this browser until its first answer is saved.

export const partKey = (lesson: number, part: PartKey) => (part === 'M' ? 'M' : `${lesson}${part}`)
const roundKey = (userId: string, m: ModuleId, key: string) => `bife-round:${userId}:${m}:${key}`
const inPart = (a: Attempt, lesson: number, part: PartKey) => a.part === part && (part === 'M' || a.lesson === lesson)

export function currentRound(attempts: Attempt[], userId: string, m: ModuleId, lesson: number, part: PartKey) {
  const saved = attempts.filter((a) => inPart(a, lesson, part)).reduce((r, a) => Math.max(r, a.round), 1)
  const local = Number(localStorage.getItem(roundKey(userId, m, partKey(lesson, part))) ?? 0)
  return Math.max(saved, local)
}

export function startNewRound(attempts: Attempt[], userId: string, m: ModuleId, lesson: number, part: PartKey) {
  const next = currentRound(attempts, userId, m, lesson, part) + 1
  localStorage.setItem(roundKey(userId, m, partKey(lesson, part)), String(next))
  return next
}

export type RoundSummary = { round: number; score: number; max: number; hints: number; shown: number; answered: number; complete: boolean }

/** Every round of one part, oldest first. */
/** `ids`: the questions in this part now. Answers to questions taken out of lesson practice since are not counted. */
export function roundsFor(attempts: Attempt[], lesson: number, part: PartKey, ids: string[]): RoundSummary[] {
  const total = ids.length
  const inIds = new Set(ids)
  const by = new Map<number, Attempt[]>()
  for (const a of attempts) if (inPart(a, lesson, part) && inIds.has(a.question_id)) by.set(a.round, [...(by.get(a.round) ?? []), a])
  return [...by.entries()]
    .sort(([x], [y]) => x - y)
    .map(([round, xs]) => {
      // One answer per question per round (the first one counts).
      const seen = new Map<string, Attempt>()
      for (const a of xs) if (!seen.has(a.question_id)) seen.set(a.question_id, a)
      const list = [...seen.values()]
      return {
        round,
        score: list.reduce((s, a) => s + a.score, 0),
        max: list.reduce((s, a) => s + a.max_score, 0),
        hints: list.reduce((s, a) => s + a.hints_used, 0),
        shown: list.filter((a) => a.shown_answer).length,
        answered: list.length,
        complete: list.length >= total,
      }
    })
}

// ---- Resume a question after closing the tab -----------------------------------------------
const draftKey = (userId: string, qid: string, round: number) => `bife-draft:${userId}:${qid}:${round}`
export const loadDraft = <T,>(userId: string, qid: string, round: number): T | null => {
  try {
    return JSON.parse(localStorage.getItem(draftKey(userId, qid, round)) ?? 'null')
  } catch {
    return null
  }
}
export const saveDraft = (userId: string, qid: string, round: number, d: unknown) => localStorage.setItem(draftKey(userId, qid, round), JSON.stringify(d))
export const clearDraft = (userId: string, qid: string, round: number) => localStorage.removeItem(draftKey(userId, qid, round))

export const prefs = {
  get timer() {
    return localStorage.getItem('bife-timer') === 'on'
  },
  set timer(v: boolean) {
    localStorage.setItem('bife-timer', v ? 'on' : 'off')
  },
}

// ---- Practice exams --------------------------------------------------------------------------
// One row in `papers` per sitting. answers = { paper, text, finishedAt }: which paper, the typed answers,
// and when the learner stopped writing (then they self-mark). Submitting saves ticks + score and locks the row.

export type PaperAnswers = {
  paper: string
  text: Record<string, string>
  finishedAt?: string | null
  /** A draft replaced by a submitted copy (only before migration 0003 is run), or one the learner stopped. Hidden everywhere. */
  closed?: boolean
  /** Why the learner stopped it: left without marking, or started again. */
  stopped?: 'left' | 'restarted'
  /** Minutes added after the time ran out (practice only; the result says so). */
  extraMinutes?: number
  /** With extra time, when the paper now ends. */
  extendedTo?: string
}
export type PaperRow = {
  id: number
  answers: PaperAnswers
  ticks: Record<string, number[]>
  score: number | null
  max_score: number | null
  started_at: string
  submitted_at: string | null
  admin_comment?: string
}

const paperKey = (m: ModuleId) => `bife-demo-papers:${m}`
const localPapers = (m: ModuleId): PaperRow[] => JSON.parse(localStorage.getItem(paperKey(m)) ?? '[]')
const putLocalPaper = (m: ModuleId, row: PaperRow) =>
  localStorage.setItem(paperKey(m), JSON.stringify([...localPapers(m).filter((r) => r.id !== row.id), row]))
const PAPER_COLS = 'id,answers,ticks,score,max_score,started_at,submitted_at,admin_comment'

export async function loadPapers(userId: string, module: ModuleId): Promise<PaperRow[]> {
  if (local()) return localPapers(module).filter((r) => !r.answers?.closed)
  const { data, error } = await supabase.from('papers').select(PAPER_COLS).eq('user_id', userId).eq('module', module).order('started_at')
  if (error) throw error
  return (data as PaperRow[]).filter((r) => !r.answers?.closed)
}

export async function startPaper(userId: string, module: ModuleId, paper: string): Promise<PaperRow> {
  const answers: PaperAnswers = { paper, text: {}, finishedAt: null }
  if (local()) {
    const row: PaperRow = { id: Date.now(), answers, ticks: {}, score: null, max_score: null, started_at: new Date().toISOString(), submitted_at: null }
    putLocalPaper(module, row)
    return row
  }
  const { data, error } = await supabase.from('papers').insert({ user_id: userId, module, kind: 'full', answers }).select(PAPER_COLS).single()
  if (error) throw error
  return data as PaperRow
}

// Saves for one paper run one after another, in the order they were asked for, so a late autosave can't land
// after (and undo) a stop. Once a paper is stopped, later saves for it are dropped.
const queue = new Map<number, Promise<unknown>>()
const stoppedIds = new Set<number>()
function inOrder<T>(id: number, job: () => Promise<T>): Promise<T> {
  const run = (queue.get(id) ?? Promise.resolve()).catch(() => undefined).then(job)
  queue.set(id, run)
  return run
}

/** Saves typed answers (and finishedAt) while the paper is open. */
export function savePaperAnswers(module: ModuleId, row: PaperRow): Promise<void> {
  return inOrder(row.id, async () => {
    if (stoppedIds.has(row.id) && !row.answers.closed) return
    if (local()) return putLocalPaper(module, row)
    const { error } = await supabase.from('papers').update({ answers: row.answers }).eq('id', row.id)
    if (error) throw error
  })
}

/**
 * The learner stops an unsubmitted paper (leave without marking, or start again). The row is closed, not deleted
 * (learners can't delete rows): it is hidden from the learner's results and the admin's lists.
 */
export async function stopPaper(module: ModuleId, row: PaperRow, why: 'left' | 'restarted'): Promise<void> {
  stoppedIds.add(row.id)
  try {
    await savePaperAnswers(module, { ...row, answers: { ...row.answers, closed: true, stopped: why, finishedAt: row.answers.finishedAt ?? new Date().toISOString() } })
  } catch (e) {
    stoppedIds.delete(row.id) // not saved: the paper is still open, so its autosaves must go on
    throw e
  }
}

/** Adds minutes after the time has run out; the paper's text is saved with it. */
export async function extendPaper(module: ModuleId, row: PaperRow, minutes: number): Promise<PaperRow> {
  const r: PaperRow = { ...row, answers: { ...row.answers, extraMinutes: (row.answers.extraMinutes ?? 0) + minutes } }
  await savePaperAnswers(module, r)
  return r
}

/** Saves the learner's ticks and score; the row is locked after this. */
export async function submitPaper(module: ModuleId, row: PaperRow, ticks: Record<string, number[]>, score: number, max: number): Promise<PaperRow> {
  const done: PaperRow = { ...row, ticks, score, max_score: max, submitted_at: new Date().toISOString() }
  if (local()) {
    putLocalPaper(module, done)
    return done
  }
  const { data, error } = await supabase
    .from('papers')
    .update({ answers: row.answers, ticks, score, max_score: max, submitted_at: done.submitted_at })
    .eq('id', row.id)
    .select('id')
  if (!error && data?.length) return done
  // Before migration 0003 the database refuses this update (42501). Save a complete, submitted copy
  // instead (learners may add their own rows), then close the draft so it no longer shows as open.
  if (error && error.code !== '42501') throw error
  const { data: copy, error: e2 } = await supabase
    .from('papers')
    .insert({ user_id: (await supabase.auth.getUser()).data.user?.id, module, kind: 'full', answers: row.answers, ticks, score, max_score: max, started_at: row.started_at, submitted_at: done.submitted_at })
    .select(PAPER_COLS)
    .single()
  if (e2) throw e2
  await supabase.from('papers').update({ answers: { ...row.answers, closed: true } }).eq('id', row.id)
  return copy as PaperRow
}
