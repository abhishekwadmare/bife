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
    return { id: m.id, title: m.title, source: 'Booklet Part 3', minutes: 90, A, B, max }
  })
}
