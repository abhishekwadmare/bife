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
  const { data, error } = await supabase
    .from('attempts')
    .select('question_id,lesson,part,round,answer,ticks,score,max_score,hints_used,shown_answer,created_at')
    .eq('user_id', userId)
    .eq('module', module)
    .order('created_at')
  if (error) throw error
  return data as Attempt[]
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
export function roundsFor(attempts: Attempt[], lesson: number, part: PartKey, total: number): RoundSummary[] {
  const by = new Map<number, Attempt[]>()
  for (const a of attempts) if (inPart(a, lesson, part)) by.set(a.round, [...(by.get(a.round) ?? []), a])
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
