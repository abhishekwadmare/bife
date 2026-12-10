import type { Hint, ModuleContent, Question } from '../content/types'

/** Mixed practice: Part A questions from every lesson, taken in turn (1, 2, 3 … 6, 1, 2 …). */
export function mixedIds(c: ModuleContent): string[] {
  const lists = c.lessons.map((l) => [...l.A])
  const out: string[] = []
  while (lists.some((l) => l.length)) for (const l of lists) if (l.length) out.push(l.shift()!)
  return out
}

/** The hint ladder for one question: nudge, then one keyword per marking point (or first letters for 1-mark terms). */
export type HintStep = { label: string; text: string; audio?: string }

/** Nudge, then first letters or keywords, then (last) the model answer read aloud, if there is a clip. */
export function ladder(h: Hint | undefined, audio?: string): HintStep[] {
  const steps: HintStep[] = []
  if (h) {
    steps.push({ label: 'Nudge', text: h.nudge })
    if (h.firstLetters) steps.push({ label: 'First letters', text: h.firstLetters })
    for (const [i, k] of (h.keywords ?? []).entries()) steps.push({ label: `Keyword ${i + 1}`, text: k })
  }
  if (audio) steps.push({ label: 'Listen to the answer', text: '', audio })
  return steps
}

/** About a minute per mark; 60 seconds for 1-mark terms. */
export const timerSeconds = (q: Question) => Math.max(60, q.marks * 60)

export function resultText(score: number, max: number, hints: number, shown: boolean) {
  if (shown) return 'Shown answer'
  const h = hints === 0 ? ', no hints' : ` with ${hints} hint${hints === 1 ? '' : 's'}`
  return `${score} / ${max}${h}`
}

export const marksLabel = (q: Question) =>
  q.marks === 1 ? '1 mark' : `${q.marks} marks = ${q.marks} clear points`

export function questionLabel(q: Question) {
  if (q.type === 'structured' && q.group) return `Question ${q.group.replace(/^.*B/, '')} (${q.partLabel})`
  return null
}

/** QQI result bands (CSH descriptor and theory paper): Distinction 80%+, Merit 65–79%, Pass 50–64%. */
export function band(score: number, max: number): { pct: number; name: 'Distinction' | 'Merit' | 'Pass' | 'Not yet a pass' } {
  const pct = max ? Math.round((score / max) * 100) : 0
  const name = pct >= 80 ? 'Distinction' : pct >= 65 ? 'Merit' : pct >= 50 ? 'Pass' : 'Not yet a pass'
  return { pct, name }
}

/** True when the model answer only repeats the marking points (most 1-mark terms): no need to show it twice. */
export function answerIsPoints(q: Question) {
  const n = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  return n(q.answer) === n(q.points.map((p) => p.text).join(' '))
}
