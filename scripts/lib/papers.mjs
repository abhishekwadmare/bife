// Practice exams = the two mock papers in Part 3 of Abhi's booklet
// D:\Projects\csh\source\question_bank\5N0548_Exam_Question_Bank_with_Answers.docx (Abhi chose these, 10 Dec 2026).
// Same questions, same order, so the site matches the booklet learners hold. Real 2025-26 format:
//   Section A: 10 questions × 1 mark. Section B: 2 questions × 10 marks (a 4, b 3, c 3). 90 minutes, 30 marks.
// The mocks focus on topics NOT asked in 2025-26 (booklet Part 1, "strong candidates for this year").

const MOCKS = [
  {
    id: 'mock1',
    title: 'Mock paper 1',
    A: ['1.A9', '2.A2', '2.A5', '3.A6', '4.A6', '4.A14', '5.A3', '5.A6', '6.A2', '1.A12'],
    B: ['2.B2', '4.B1'],
  },
  {
    id: 'mock2',
    title: 'Mock paper 2',
    A: ['1.A3', '2.A11', '3.A3', '3.A13', '4.A2', '4.A5', '5.A11', '5.A10', '6.A1', '6.A6'],
    B: ['3.B1', '5.B2'],
  },
]

/** @param {{ id: string, marks: number, group?: string }[]} questions */
export function buildPapers(questions) {
  const byId = new Map(questions.map((q) => [q.id, q]))
  return MOCKS.map((m) => {
    const A = m.A.map((n) => {
      const id = `csh.${n}`
      if (!byId.has(id)) throw new Error(`${m.title}: question ${id} is not in the bank`)
      return id
    })
    const B = m.B.map((n) => {
      const parts = questions.filter((q) => q.group === `csh.${n}`).map((q) => q.id)
      if (!parts.length) throw new Error(`${m.title}: Section B question csh.${n} is not in the bank`)
      return parts
    })
    const max = [...A, ...B.flat()].reduce((s, id) => s + byId.get(id).marks, 0)
    return { id: m.id, title: m.title, source: 'from your question bank booklet (Part 3)', minutes: 90, A, B, max, aMarks: 1 }
  })
}

// IT Administration: the 2025 and January 2026 papers, rebuilt from bank IDs in "Past papers" at the back of
// D:\Projects\it admin\bank\output\6N0735_Theory_Questions_and_Expected_Answers.docx. The booklet tells learners to
// sit them as mock exams in the last week. Format: Section A 10 × 2 marks; Section B 2 × 10 (a 4, b 3, c 3); 2 hours.
// Past-paper Section B parts are stored as Section A-style items in their own lessons (bank brief), so B lists A IDs.
const ITA_PAPERS = [
  {
    id: 'past2025',
    title: 'Past paper 1 · 2025',
    source: '(the 2025 exam) from the back of your question bank booklet',
    A: ['5.A1', '4.A1', '3.A1', '3.A3', '3.A4', '3.A5', '4.A4', '1.A1', '4.A5', '1.A2'],
    B: [['5.A2', '1.A3', '6.A2'], ['2.A1', '4.A6', '5.A3']],
  },
  {
    id: 'past2026',
    title: 'Past paper 2 · January 2026',
    source: '(the January 2026 exam) from the back of your question bank booklet',
    A: ['5.A1', '4.A2', '3.A2', '4.A3', '3.A4', '3.A5', '4.A4', '1.A1', '4.A5', '1.A2'],
    B: [['6.A1', '1.A3', '6.A2'], ['2.A1', '4.A6', '5.A4']],
  },
]

/** @param {{ id: string, marks: number }[]} questions */
export function buildItaPapers(questions) {
  const byId = new Map(questions.map((q) => [q.id, q]))
  const need = (title, n) => {
    const id = `ita.${n}`
    if (!byId.has(id)) throw new Error(`${title}: question ${id} is not in the bank`)
    return id
  }
  return ITA_PAPERS.map((p) => {
    const A = p.A.map((n) => need(p.title, n))
    const B = p.B.map((g) => g.map((n) => need(p.title, n)))
    const max = [...A, ...B.flat()].reduce((s, id) => s + byId.get(id).marks, 0)
    return { id: p.id, title: p.title, source: p.source, minutes: 120, A, B, max, aMarks: 2 }
  })
}

// Network Infrastructure (6N0733): Section A 12 × 2 marks; Section B 3 questions of 8 marks (a 4, b 4), answer any 2;
// 2 hours, 40 marks. Past paper: the January 2026 paper as rebuilt at the back of the bank booklet (2025 asked the same
// questions). Its B3(b) asks about N.A.T. and routing protocols; routing protocols are a skills topic (LO8, not in the
// theory bank), so only the N.A.T. part is here and B3 is out of 5. The two mocks use bank questions that are not on
// the past paper. The descriptor (11c) says Section A must cover all nine exam learning outcomes, so each mock's Section A
// is chosen by hand to do that (checked in scripts/check-content.mjs), without repeating its own Section B topics.
const NI_PAST = {
  id: 'past2026',
  title: 'Past paper · January 2026',
  source: '(the January 2026 exam; the 2025 exam asked the same questions) from the back of your question bank booklet',
  note: 'Question 3(b) also asked about routing protocols, a skills topic that isn’t in the theory bank. Only its N.A.T. part is here, so Question 3 is out of 5. Questions 1 and 2 are worth the full 8 marks each.',
  A: ['1.A1', '1.A2', '3.A1', '3.A2', '4.A1', '5.A1', '4.A2', '6.A1', '6.A2', '5.A2', '5.A3', '2.A1'],
  B: [['5.A4', '5.A5'], ['2.A2', '5.A6', '6.A3'], ['2.A3', '5.A7', '4.A3']],
  bLabels: [['a', 'b'], ['a', 'b(i)', 'b(ii)–(iv)'], ['a(i)–(iii)', 'a(iv)', 'b']],
}

// LO1 LO2 | LO1 | LO3 LO4 | LO5 LO5 | LO6 LO6 | LO7 LO11 LO12, in lesson order.
const NI_MOCK_A = {
  2: ['1.A3', '1.A11', '2.A4', '3.A3', '3.A6', '4.A4', '4.A5', '5.A8', '5.A9', '6.A4', '6.A11', '6.A13'],
  3: ['1.A5', '1.A10', '2.A6', '3.A5', '3.A9', '4.A7', '4.A12', '5.A11', '5.A15', '6.A5', '6.A8', '6.A14'],
}

/** @param {{ id: string, marks: number, lesson: number, part: string, pastPaper: boolean, group?: string, partLabel?: string }[]} questions */
export function buildNiPapers(questions) {
  const byId = new Map(questions.map((q) => [q.id, q]))
  const need = (title, n) => {
    const id = `ni.${n}`
    if (!byId.has(id)) throw new Error(`${title}: question ${id} is not in the bank`)
    return id
  }
  const marks = (ids) => ids.reduce((s, id) => s + byId.get(id).marks, 0)
  const paper = (p, A, B, bLabels) => {
    const groups = B.map(marks).sort((a, b) => b - a)
    return { id: p.id, title: p.title, source: p.source, ...(p.note && { note: p.note }), minutes: 120, A, B, bLabels, bAnswer: 2, max: marks(A) + groups[0] + groups[1], aMarks: 2 }
  }
  const past = paper(NI_PAST, NI_PAST.A.map((n) => need(NI_PAST.title, n)), NI_PAST.B.map((g) => g.map((n) => need(NI_PAST.title, n))), NI_PAST.bLabels)

  const groupOf = (lesson) => [...new Set(questions.filter((q) => q.lesson === lesson && q.part === 'B').map((q) => q.group))]
  const parts = (g) => questions.filter((q) => q.group === g).map((q) => q.id)
  const mock = (n, A, bLessons) =>
    paper(
      { id: `mock${n}`, title: `Mock paper ${n} · new questions`, source: '(questions from your bank that weren’t on the past paper)' },
      A.map((id) => need(`Mock paper ${n}`, id)),
      bLessons.map((l) => parts(groupOf(l)[0])),
      undefined,
    )
  return [past, mock(2, NI_MOCK_A[2], [1, 3, 6]), mock(3, NI_MOCK_A[3], [2, 4, 5])]
}
