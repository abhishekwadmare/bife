// Validates src/content/*.json. Fails CI on any error; unapproved hint lists are a warning.
// Run: npm run check
import { existsSync, readFileSync } from 'node:fs'
import { leakedWords } from './lib/hints.mjs'
import { spokenText, textHash } from './lib/audio.mjs'

const errors = []
const warnings = []
const ID = { csh: /^csh\.[1-6]\.(A\d+|S\d+|B\d+[a-f])$/, ita: /^ita\.[1-6]\.(A\d+|B\d+[a-f])$/ }
// Paper format per module. CSH: the booklet's two mocks, no shared questions. IT Admin: the 2025 and January 2026
// papers, which repeat most questions (as the real exams do), so sharing is allowed.
const FORMAT = { csh: { aMarks: 1, total: 30, shared: false }, ita: { aMarks: 2, total: 40, shared: true } }

for (const mod of ['csh', 'ita']) {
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
  }
  for (const l of data.lessons)
    for (const id of [...l.A, ...l.B]) if (!seen.has(id)) errors.push(`${mod} lesson ${l.n}: lists unknown question ${id}`)

  // Practice exams: real format (Section A 10 × 1 mark, Section B 2 × 10 marks), 30 marks, no question in two papers.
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
    if (p.A.length !== 10 || p.A.some((id) => byId.get(id)?.marks !== FORMAT[mod].aMarks)) errors.push(`${at}: Section A needs 10 questions of ${FORMAT[mod].aMarks} mark(s)`)
    if (p.aMarks !== FORMAT[mod].aMarks) errors.push(`${at}: aMarks should be ${FORMAT[mod].aMarks}`)
    if (p.max !== FORMAT[mod].total) errors.push(`${at}: the paper should total ${FORMAT[mod].total} marks`)
    const parts = p.B.map((g) => g.map((id) => byId.get(id)?.marks).join(','))
    if (mod === 'ita' && parts.some((x) => x !== '4,3,3')) errors.push(`${at}: Section B parts should be 4, 3, 3 marks`)
    if (p.B.length !== 2 || p.B.some((g) => g.reduce((s, id) => s + (byId.get(id)?.marks ?? 0), 0) !== 10)) errors.push(`${at}: Section B needs 2 ten-mark questions`)
    const max = ids.reduce((s, id) => s + (byId.get(id)?.marks ?? 0), 0)
    if (max !== p.max) errors.push(`${at}: max ${p.max} but questions add up to ${max}`)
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
