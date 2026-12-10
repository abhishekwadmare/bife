// Practice exams built from the bank in the real CSH format (2025-26 theory paper):
//   Section A: 10 questions × 1 mark. Section B: 2 questions × 10 marks (a 4, b 3, c 3). 90 minutes, 30 marks.
// Papers are fixed (the same questions for everyone), never share a question, cover every lesson,
// and take ★ past-paper questions first. Near-duplicate questions are kept out of the same paper.
import { contentWords } from './text.mjs'

const similar = (a, b) => {
  const x = new Set(contentWords(a))
  const y = new Set(contentWords(b))
  if (!x.size || !y.size) return false
  let same = 0
  for (const w of x) if (y.has(w)) same++
  return same / Math.min(x.size, y.size) >= 0.6
}

/**
 * @param {{ id: string, lesson: number, part: string, marks: number, q: string, pastPaper: boolean, group?: string }[]} questions
 * @param {{ n: number, A: string[], B: string[] }[]} lessons
 */
export function buildPapers(questions, lessons, count = 2, sizeA = 10) {
  const byId = new Map(questions.map((q) => [q.id, q]))
  const papers = Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, title: `Practice exam ${i + 1}`, minutes: 90, A: [], B: [] }))

  // Section B: whole 10-mark questions, ★ first; each paper takes them from two different lessons.
  const groups = [...new Set(questions.filter((q) => q.part === 'B').map((q) => q.group))].map((g) => {
    const parts = questions.filter((q) => q.group === g)
    return { g, lesson: parts[0].lesson, parts: parts.map((p) => p.id), stars: parts.filter((p) => p.pastPaper).length, marks: parts.reduce((s, p) => s + p.marks, 0) }
  })
  groups.sort((x, y) => y.stars - x.stars || x.lesson - y.lesson || x.g.localeCompare(y.g))
  const usedLessonsB = new Set()
  for (let round = 0; round < 2; round++)
    for (const p of papers) {
      const pick = groups.find((x) => x.marks === 10 && !usedLessonsB.has(x.lesson))
      if (!pick) throw new Error('not enough 10-mark Part B questions for the practice exams')
      usedLessonsB.add(pick.lesson)
      p.B.push(pick.parts)
    }

  // Section A: 1-mark questions, one from every lesson first, then extra from the lessons with most ★.
  const pool = new Map(lessons.map((l) => [l.n, l.A.filter((id) => byId.get(id).marks === 1)])) // lesson order is ★ first
  const used = new Set()
  const fits = (p, id) => {
    const q = byId.get(id).q
    const inPaper = [...p.A, ...p.B.flat()].map((x) => byId.get(x).q)
    return !used.has(id) && !inPaper.some((t) => similar(t, q))
  }
  const take = (p, n) => {
    const id = pool.get(n).find((x) => fits(p, x))
    if (!id) return false
    used.add(id)
    p.A.push(id)
    return true
  }
  const starCount = (l) => l.A.filter((id) => byId.get(id).pastPaper && byId.get(id).marks === 1).length
  const extraOrder = [...lessons].sort((x, y) => starCount(y) - starCount(x) || x.n - y.n).map((l) => l.n)
  for (const l of lessons) for (const p of papers) take(p, l.n)
  for (let guard = 0; papers.some((p) => p.A.length < sizeA) && guard < 20; guard++)
    for (const n of extraOrder) for (const p of papers) if (p.A.length < sizeA) take(p, n)
  // Exam order: by lesson, as in a real paper.
  for (const p of papers) p.A.sort((x, y) => byId.get(x).lesson - byId.get(y).lesson || x.localeCompare(y, 'en', { numeric: true }))
  return papers.map((p) => ({ ...p, max: p.A.length + p.B.flat().reduce((s, id) => s + byId.get(id).marks, 0) }))
}
