// Sums for the admin page, with no database access (so they can be unit-tested).
import type { Attempt } from './store'

type LearnerAttempt = Attempt & { user_id: string }

/** First answer per question per round counts (same rule as the learner's own summary). */
export function firstPerRound<T extends Attempt>(xs: T[]): T[] {
  const seen = new Set<string>()
  return xs.filter((a) => {
    const k = `${a.part}:${a.lesson}:${a.round}:${a.question_id}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** Only the latest round of each part (a reset starts a new round). */
export function latestRounds<T extends Attempt>(xs: T[]): T[] {
  const key = (a: Attempt) => (a.part === 'M' ? 'M' : `${a.lesson}${a.part}`)
  const latest = new Map<string, number>()
  for (const a of xs) latest.set(key(a), Math.max(latest.get(key(a)) ?? 0, a.round))
  return xs.filter((a) => a.round === latest.get(key(a)))
}

export type Missed = { question_id: string; learners: number; pct: number; shown: number; notFull: number }

/** The questions learners do worst on, hardest first. Each learner counts once per question: their latest answer. */
export function mostMissed(xs: LearnerAttempt[]): Missed[] {
  const last = new Map<string, LearnerAttempt>()
  for (const a of xs) {
    const k = `${a.user_id}:${a.question_id}`
    const b = last.get(k)
    if (!b || a.created_at >= b.created_at) last.set(k, a)
  }
  const by = new Map<string, LearnerAttempt[]>()
  for (const a of last.values()) by.set(a.question_id, [...(by.get(a.question_id) ?? []), a])
  return [...by.entries()]
    .map(([question_id, as]) => {
      const t = totals(as)
      return { question_id, learners: as.length, pct: t.pct ?? 0, shown: t.shown, notFull: as.length - t.full }
    })
    .filter((m) => m.notFull > 0)
    .sort((a, b) => a.pct - b.pct || b.learners - a.learners || a.question_id.localeCompare(b.question_id, undefined, { numeric: true }))
}

/** CSV text for Excel: quoted cells, and no cell that Excel would run as a formula (names are typed by learners). */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    const s = String(v)
    return `"${(typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
  }
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')
}

/** Totals over a set of attempts. */
export function totals(xs: Attempt[]) {
  const score = xs.reduce((s, a) => s + a.score, 0)
  const max = xs.reduce((s, a) => s + a.max_score, 0)
  return {
    answered: xs.length,
    score,
    max,
    pct: max ? Math.round((score / max) * 100) : null,
    hints: xs.reduce((s, a) => s + a.hints_used, 0),
    shown: xs.filter((a) => a.shown_answer).length,
    full: xs.filter((a) => !a.shown_answer && a.score >= a.max_score).length,
  }
}
