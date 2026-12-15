// Validates src/content/*.json. Fails CI on any error; unapproved hint lists are a warning.
// Run: npm run check
import { existsSync, readFileSync } from 'node:fs'
import { leakedWords } from './lib/hints.mjs'
import { spokenText, textHash } from './lib/audio.mjs'

const errors = []
const warnings = []
const ID = { csh: /^csh\.[1-6]\.(A\d+|S\d+|B\d+[a-f])$/, ita: /^ita\.[1-6]\.(A\d+|B\d+[a-f])$/, ni: /^ni\.[1-6]\.(A\d+|B\d+[a-f])$/ }
// Paper format per module. CSH: the booklet's two mocks, no shared questions. IT Admin: the 2025 and January 2026
// papers, which repeat most questions (as the real exams do), so sharing is allowed. NI: Section A 12 × 2 marks,
// Section B answer any 2 of 3 (8 marks each, a 4 + b 4); the past paper and two mocks share no questions.
const FORMAT = {
  csh: { aCount: 10, aMarks: 1, total: 30, shared: false, b: { count: 2, answer: 2, marks: 10 } },
  ita: { aCount: 10, aMarks: 2, total: 40, shared: true, b: { count: 2, answer: 2, marks: 10, parts: '4,3,3' } },
  ni: { aCount: 12, aMarks: 2, total: 40, shared: false, b: { count: 3, answer: 2, marks: 8 } },
}

// Learning outcomes the theory exam assesses (each module descriptor, section 11c). The rest are skills demos.
const EXAM_LOS = { csh: [1, 2, 4, 5, 6], ita: [1, 3, 4, 5, 13, 14], ni: [1, 2, 3, 4, 5, 6, 7, 11, 12] }
const los = (q) => (String(q?.lo).match(/\d+/g) ?? []).map(Number)

for (const mod of ['csh', 'ita', 'ni']) {
  const data = JSON.parse(readFileSync(`src/content/${mod}.json`, 'utf8'))
  const seen = new Set()
  for (const q of data.questions) {
    const at = `${mod} ${q.id}`
    if (seen.has(q.id)) errors.push(`${at}: duplicate ID`)
    seen.add(q.id)
    if (!ID[mod].test(q.id)) errors.push(`${at}: ID does not follow the scheme`)
    if (!q.q?.trim()) errors.push(`${at}: no question text`)
    if (!q.answer?.trim()) errors.push(`${at}: no answer`)
    if (!q.points?.length) errors.push(`${at}: no marking points`)
    const sum = (q.points ?? []).reduce((s, p) => s + p.marks, 0)
    if (sum !== q.marks) errors.push(`${at}: marking points add up to ${sum}, question is worth ${q.marks}`)
    if ('teacher_note' in q) errors.push(`${at}: teacher_note must never be published`)
    if (!['A', 'B'].includes(q.part)) errors.push(`${at}: part must be A or B`)
    if (!los(q).length || los(q).some((n) => !EXAM_LOS[mod].includes(n))) errors.push(`${at}: ${q.lo} is not a theory-exam learning outcome`)
  }
  const covered = new Set(data.questions.flatMap(los))
  // Lesson practice (CSH: a core set) must still cover every exam outcome and keep every ★ and practice-paper question.
  const inPractice = new Set(data.lessons.flatMap((l) => [...l.A, ...l.B]))
  const practiceLos = new Set(data.questions.filter((q) => inPractice.has(q.id)).flatMap(los))
  for (const n of EXAM_LOS[mod]) if (!practiceLos.has(n)) errors.push(`${mod}: lesson practice has no question for LO${n}`)
  for (const q of data.questions) if (q.pastPaper && !inPractice.has(q.id)) errors.push(`${q.id}: ★ past-paper question left out of lesson practice`)
  for (const p of data.papers ?? []) for (const id of [...p.A, ...p.B.flat()]) if (!inPractice.has(id)) errors.push(`${p.id}: ${id} is not in lesson practice`)
  for (const n of EXAM_LOS[mod]) if (!covered.has(n)) errors.push(`${mod}: no question for LO${n}`)
  for (const l of data.lessons)
    for (const id of [...l.A, ...l.B]) if (!seen.has(id)) errors.push(`${mod} lesson ${l.n}: lists unknown question ${id}`)

  // Practice exams in each module's real format (FORMAT above).
  const byId = new Map(data.questions.map((q) => [q.id, q]))
  const inPapers = new Set()
  for (const p of data.papers ?? []) {
    const at = `${mod} ${p.id}`
    const ids = [...p.A, ...p.B.flat()]
    for (const id of ids) {
      if (!byId.has(id)) errors.push(`${at}: unknown question ${id}`)
      if (inPapers.has(id) && !FORMAT[mod].shared) errors.push(`${at}: ${id} is in more than one paper`)
      inPapers.add(id)
    }
    const F = FORMAT[mod]
    // NI descriptor 11c: "All learning outcomes must be covered in Section A". The CSH mocks cover theirs too.
    if (mod !== 'ita') {
      const inA = new Set(p.A.flatMap((id) => los(byId.get(id))))
      const missing = EXAM_LOS[mod].filter((n) => !inA.has(n))
      if (missing.length) errors.push(`${at}: Section A misses ${missing.map((n) => `LO${n}`).join(', ')}`)
    }
    if (p.A.length !== F.aCount || p.A.some((id) => byId.get(id)?.marks !== F.aMarks)) errors.push(`${at}: Section A needs ${F.aCount} questions of ${F.aMarks} mark(s)`)
    if (p.aMarks !== FORMAT[mod].aMarks) errors.push(`${at}: aMarks should be ${FORMAT[mod].aMarks}`)
    if (p.max !== FORMAT[mod].total) errors.push(`${at}: the paper should total ${FORMAT[mod].total} marks`)
    const gm = (g) => g.reduce((s, id) => s + (byId.get(id)?.marks ?? 0), 0)
    const parts = p.B.map((g) => g.map((id) => byId.get(id)?.marks).join(','))
    if (F.b.parts && parts.some((x) => x !== F.b.parts)) errors.push(`${at}: Section B parts should be ${F.b.parts} marks`)
    if (p.B.length !== F.b.count) errors.push(`${at}: Section B needs ${F.b.count} questions`)
    if ((p.bAnswer ?? p.B.length) !== F.b.answer) errors.push(`${at}: learners answer ${F.b.answer} Section B questions`)
    // NI past paper B3 is out of 5 (its LO8 part isn't in the bank): allow a shorter question, never a longer one.
    if (p.B.some((g) => gm(g) > F.b.marks)) errors.push(`${at}: a Section B question is worth more than ${F.b.marks}`)
    if (p.bLabels && (p.bLabels.length !== p.B.length || p.bLabels.some((l, i) => l.length !== p.B[i].length))) errors.push(`${at}: bLabels don't match Section B`)
    const best = p.B.map(gm).sort((a, b) => b - a).slice(0, p.bAnswer ?? p.B.length)
    const max = p.A.reduce((s, id) => s + (byId.get(id)?.marks ?? 0), 0) + best.reduce((s, m) => s + m, 0)
    if (max !== p.max) errors.push(`${at}: max ${p.max} but the questions add up to ${max}`)
  }

  const hintFile = `src/content/hints_${mod}.json`
  if (!existsSync(hintFile)) {
    errors.push(`${mod}: no ${hintFile} (run npm run hints)`)
    continue
  }
  const hints = JSON.parse(readFileSync(hintFile, 'utf8'))
  for (const q of data.questions) {
    const h = hints.hints[q.id]
    const at = `${mod} ${q.id}`
    if (!h) {
      errors.push(`${at}: no hint`)
      continue
    }
    if (!h.nudge?.trim()) errors.push(`${at}: no nudge`)
    const leaked = leakedWords(h.nudge ?? '', q)
    if (leaked.length) errors.push(`${at}: nudge gives away answer words: ${leaked.join(', ')}`)
    if (q.type === 'term' && !h.firstLetters) errors.push(`${at}: 1-mark term needs a first-letters clue`)
    if (q.type !== 'term' && !h.keywords?.length) errors.push(`${at}: needs keywords`)
    if ((h.keywords?.length ?? 0) > q.points.length) errors.push(`${at}: more keywords (${h.keywords.length}) than marking points (${q.points.length})`)
    for (const k of h.keywords ?? []) if (k.split(/\s+/).length > 4) warnings.push(`${at}: keyword longer than 4 words: "${k}"`)
  }
  for (const id of Object.keys(hints.hints)) if (!seen.has(id)) errors.push(`${mod}: hint for unknown question ${id}`)
  // Audio answer clips (the last hint): one per question, made from the current model answer.
  const audioFile = `src/content/audio_${mod}.json`
  if (!existsSync(audioFile)) errors.push(`${mod}: no audio clips; run npm run audio`)
  else {
    const audio = JSON.parse(readFileSync(audioFile, 'utf8'))
    for (const q of data.questions) {
      const hash = audio.clips[q.id]
      if (!hash) errors.push(`${mod} ${q.id}: no audio clip; run npm run audio`)
      else if (hash !== textHash(spokenText(q.answer), audio.voice, audio.rate)) errors.push(`${mod} ${q.id}: audio clip is out of date (the model answer changed); run npm run audio`)
      else if (!existsSync(`public/audio/${mod}/${q.id}.mp3`)) errors.push(`${mod} ${q.id}: audio file missing; run npm run audio`)
    }
    for (const id of Object.keys(audio.clips)) if (!seen.has(id)) errors.push(`${mod}: audio clip for unknown question ${id}`)
  }
  if (!hints.approved) warnings.push(`${mod}: hint list not approved yet: learners won't see hints until Abhi approves (docs/hints-review/${mod}.md)`)
  console.log(`${mod}: ${data.questions.length} questions, ${Object.keys(hints.hints).length} hints${hints.approved ? ' (approved)' : ' (draft)'}`)
}

for (const w of warnings) console.warn(`warning: ${w}`)
for (const e of errors) console.error(`ERROR: ${e}`)
if (errors.length) {
  console.error(`${errors.length} error(s)`)
  process.exit(1)
}
console.log('content check passed')
