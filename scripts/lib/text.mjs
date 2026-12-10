// Small text helpers shared by the content scripts (plain JS so CI can run them without a build).

export const STOP = new Set(
  `a an and are as at be been being but by can could did do does each either for from had has have how i if in into is it its
  of on one or so such than that the their them then there these they this those to two three four was were what when where which
  while who why will with would you your e.g eg etc any also accept explain describe name give state list term terms meant mean
  following function functions relation example examples briefly difference differences between used use uses using about more
  most other some very what's it's does not no yes only just each both all much many make made like well way part parts`.split(/\s+/),
)

export const words = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[’']/g, '')
    .split(/[^a-z0-9.]+/)
    .map((w) => w.replace(/^\.+|\.+$/g, '').replace(/\./g, ''))
    .filter(Boolean)

/** Content words: not stop words, at least 3 characters (numbers always count). */
export const contentWords = (s) => words(s).filter((w) => !STOP.has(w) && (w.length >= 3 || /\d/.test(w)))

/** "Power Supply Unit." -> "P____ S_____ U___" (first 4 words of the main part of the answer). */
export function firstLetters(answer) {
  let main = String(answer).split(/[:;(]| e\.g\.| - | – /)[0]
  main = main.replace(/\.$/, '').trim()
  const ws = main.split(/\s+/).filter(Boolean)
  const shown = ws.slice(0, 4).map((w) => {
    const letters = [...w]
    let first = true
    return letters
      .map((ch) => {
        if (!/[A-Za-z0-9]/.test(ch)) return ch
        if (first) {
          first = false
          return ch
        }
        return '_'
      })
      .join('')
  })
  return shown.join(' ') + (ws.length > 4 ? ' …' : '')
}

// Words too common in this subject to show that two questions are the same.
const GENERIC = new Set(['computer', 'system', 'systems', 'stand', 'advantages', 'disadvantages', 'refer', 'marks', 'mark', 'motherboard'])
const matchWords = (s) => [...new Set(contentWords(s).filter((w) => !GENERIC.has(w)))]

/** How closely a bank question matches one past-paper question (0–1). */
export function overlap(q, chunk) {
  const a = matchWords(q)
  const b = matchWords(chunk)
  if (a.length === 0) return 0
  // One-word questions ("What does P.S.U. stand for?") only match a short paper question about that word.
  if (a.length === 1) return b.length <= 4 && b.includes(a[0]) ? 1 : 0
  const bs = new Set(b)
  return a.filter((w) => bs.has(w)).length / a.length
}
