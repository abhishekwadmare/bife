// "We spotted" helper: which words from a marking point also appear in the learner's answer.
// It only highlights; the learner decides every tick.

const STOP = new Set(
  `a an and are as at be been but by can for from has have how if in into is it its of on or so than that the their them then
  there these they this those to was were what when where which while who why will with would you your e.g eg etc any each one
  also accept both all more most very used use uses using such like only not no does do did same other`.split(/\s+/),
)

// Number words match digits ("four cores" = "4 cores"). "one" stays a stop word: it is usually "one example".
const NUMBERS: Record<string, string> = {
  two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12', sixteen: '16',
}
const norm = (w: string) => {
  const x = w.toLowerCase().replace(/[’']/g, '').replace(/\./g, '')
  return NUMBERS[x] ?? x
}

/** Words worth looking for in a marking point: numbers, acronyms and content words of 3+ letters. */
export function keyWords(point: string): string[] {
  const out: string[] = []
  for (const raw of point.split(/[^A-Za-z0-9.’'+-]+/)) {
    const w = norm(raw).replace(/^[-+]+|[-+]+$/g, '')
    if (!w || STOP.has(w)) continue
    // Short words only count when they are numbers or acronyms (AC, DC, OS).
    if (w.length < 3 && !/\d/.test(w) && raw.replace(/\./g, '') !== raw.replace(/\./g, '').toUpperCase()) continue
    if (!out.includes(w)) out.push(w)
  }
  return out
}

const stem = (w: string) => (w.length > 5 ? w.slice(0, 5) : w)

/** Same word or word form: exact for numbers and short words, else the first 5 letters ("cable" finds "cables"). */
const sameWord = (k: string, a: string) => {
  if (/\d/.test(k) || k.length <= 3 || a.length <= 3) return a === k
  return a.startsWith(stem(k)) || k.startsWith(stem(a))
}

/** Words from the point that the answer contains. */
export function spotted(point: string, answer: string): string[] {
  const ans = answer.split(/[^A-Za-z0-9.’'+-]+/).map(norm).filter(Boolean)
  return keyWords(point).filter((k) => ans.some((a) => sameWord(k, a)))
}

/** Splits the answer into pieces, marking the words that match any marking point. */
export function highlight(answer: string, points: string[]): { text: string; hit: boolean }[] {
  const keys = points.flatMap(keyWords)
  return answer.split(/(\s+)/).map((tok) => {
    const w = norm(tok.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ''))
    return { text: tok, hit: w.length >= 2 && keys.some((k) => sameWord(k, w)) }
  })
}
