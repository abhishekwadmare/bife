import { test } from 'node:test'
import assert from 'node:assert/strict'
import { latestRounds, mostMissed, toCsv } from './progress.ts'

const base = {
  user_id: 'u1', question_id: 'q1', lesson: 1, part: 'A' as 'A' | 'B' | 'M', round: 1, answer: 'x', ticks: [] as number[], score: 0, max_score: 1,
  hints_used: 0, shown_answer: false, created_at: '2026-12-10T10:00:00Z',
}
const at = (o: Partial<typeof base>) => ({ ...base, ...o })

test('latestRounds keeps only the newest round of each part', () => {
  const xs = [at({ round: 1 }), at({ round: 2 }), at({ part: 'B', round: 1 })]
  assert.deepEqual(latestRounds(xs).map((a) => `${a.part}${a.round}`), ['A2', 'B1'])
})

test('mostMissed counts each learner once (their latest answer), hardest first, without full-mark questions', () => {
  const xs = [
    at({}), at({ score: 1, round: 2, created_at: '2026-12-11T10:00:00Z' }), // full marks the second time
    at({ question_id: 'q2' }), at({ question_id: 'q2', user_id: 'u2', score: 1 }),
    at({ question_id: 'q3', shown_answer: true }),
  ]
  assert.deepEqual(mostMissed(xs), [
    { question_id: 'q3', learners: 1, pct: 0, shown: 1, notFull: 1 },
    { question_id: 'q2', learners: 2, pct: 50, shown: 0, notFull: 1 },
  ])
})

test('toCsv quotes cells and never lets a name run as an Excel formula', () => {
  assert.equal(toCsv([['O"Brien, A', 3, '=HYPERLINK("x")']]), '\ufeff"O""Brien, A","3","\'=HYPERLINK(""x"")"')
})
