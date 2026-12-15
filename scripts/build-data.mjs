// Reads the module question banks (read-only, on Abhi's PC) and writes src/content/<module>.json.
// Run: npm run data
// In CI the bank folders are not there: the script then only confirms the committed JSON exists.
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { buildPapers, buildItaPapers, buildNiPapers } from './lib/papers.mjs'
import { join } from 'node:path'
import { overlap } from './lib/text.mjs'

const CSH_DIR = process.env.CSH_DIR ?? 'D:/Projects/csh'
const ITA_DIR = process.env.ITA_DIR ?? 'D:/Projects/it admin'
const NI_DIR = process.env.NI_DIR ?? 'D:/Projects/Net infra'
const OUT = 'src/content'

// CSH lesson practice: a core set of 100 (scripts/reviews/core-csh.json). The rest stay in the content for Revision.
const NOT_IN_PRACTICE = new Set(Object.keys(JSON.parse(readFileSync('scripts/reviews/core-csh.json', 'utf8')).notInLessonPractice))

// Corrections the site makes to the banks, which are read-only here. `points` are one mark each.
const CORRECTIONS = JSON.parse(readFileSync('scripts/reviews/corrections.json', 'utf8'))
const usedCorrections = new Set(['_about'])
function corrected(q) {
  const c = CORRECTIONS[q.id]
  if (!c) return q
  usedCorrections.add(q.id)
  const { answer = q.answer, accept = q.accept, lo = q.lo, pastPaper = q.pastPaper, points } = c
  return { ...q, answer, accept, lo, pastPaper, points: points ? points.map((text) => ({ text, marks: 1 })) : q.points }
}
/** Every correction for a module must match a question in its bank. */
function checkCorrections(mod) {
  const unused = Object.keys(CORRECTIONS).filter((id) => id.startsWith(`${mod}.`) && !usedCorrections.has(id))
  if (unused.length) throw new Error(`corrections.json: not in the ${mod} bank: ${unused.join(', ')}`)
}

function buildCsh() {
  const bankFile = join(CSH_DIR, 'source/question_bank/data_aligned.json')
  if (!existsSync(bankFile)) {
    if (!existsSync(join(OUT, 'csh.json'))) throw new Error(`CSH bank not found at ${bankFile} and no src/content/csh.json`)
    console.log('csh: bank folder not here (CI?); keeping the committed src/content/csh.json')
    return
  }
  const bank = JSON.parse(readFileSync(bankFile, 'utf8'))

  // Past paper chunks: the text between answer boxes in the 2025-26 paper.
  const paperFile = join(CSH_DIR, 'source/module/Computer_System_Hardware_1_-_Theory_Exam_2025-26.txt')
  const chunks = existsSync(paperFile)
    ? readFileSync(paperFile, 'utf8')
        .split(/Section A/)
        .slice(1)
        .join(' ')
        .split(/Click or tap here to enter text\./)
        .map((c) =>
          c
            .replace(/Section B[^\n]*/g, ' ')
            .replace(/\(\d+ Marks?\)/gi, ' ')
            .replace(/^\s*(\d+\.|\([a-z]\))/gm, ' ')
            .replace(/\s+/g, ' ')
            .trim(),
        )
        .filter((c) => c.length > 10)
    : []
  const PAST = 0.6
  const isPast = (q) => chunks.some((c) => overlap(q, c) >= PAST)

  // Lesson colours and the quiz ID scheme come from quizzes/specs/quizN.yaml.
  const specDir = join(CSH_DIR, 'quizzes/specs')
  const themes = {}
  if (existsSync(specDir))
    for (const f of readdirSync(specDir)) {
      const m = /quiz(\d+)\.yaml$/.exec(f)
      if (!m) continue
      const t = /theme:\s*\{dark:\s*"(\w+)",\s*accent:\s*"(\w+)",\s*tint:\s*"(\w+)"/.exec(readFileSync(join(specDir, f), 'utf8'))
      if (t) themes[m[1]] = { dark: `#${t[1]}`, accent: `#${t[2]}`, tint: `#${t[3]}` }
    }

  const questions = []
  const lessons = bank.map((s, i) => {
    const n = i + 1
    const A = s.A.map(([q, answer, lo], j) => corrected({
      id: `csh.${n}.A${j + 1}`,
      module: 'csh',
      lesson: n,
      part: 'A',
      lo,
      type: 'term',
      marks: 1,
      q,
      points: [{ text: answer, marks: 1 }],
      accept: [],
      answer,
      pastPaper: isPast(q),
    }))
    const S = s.S.map((x, j) => corrected({
      id: `csh.${n}.S${j + 1}`,
      module: 'csh',
      lesson: n,
      part: 'A',
      lo: x.lo,
      type: 'short',
      marks: x.m,
      q: x.q,
      points: x.a.map(([text, marks]) => ({ text, marks })),
      accept: [],
      answer: x.a.map(([t]) => t).join('\n'),
      pastPaper: isPast(x.q),
    }))
    const B = s.B.flatMap((b, j) =>
      b.parts.map((p, k) => corrected({
        id: `csh.${n}.B${j + 1}${'abcdef'[k]}`,
        module: 'csh',
        lesson: n,
        part: 'B',
        lo: p.lo,
        type: 'structured',
        marks: p.m,
        q: p.q,
        group: `csh.${n}.B${j + 1}`,
        partLabel: 'abcdef'[k],
        points: p.a.map(([text, marks]) => ({ text, marks })),
        accept: [],
        answer: p.a.map(([t]) => t).join('\n'),
        pastPaper: isPast(p.q),
      })),
    )
    // ★ past-paper questions first (stable within each group); Part B keeps each question's parts together.
    const starFirst = (xs) => [...xs.filter((x) => x.pastPaper), ...xs.filter((x) => !x.pastPaper)]
    const groups = [...new Set(B.map((x) => x.group))]
    const groupPast = (g) => B.some((x) => x.group === g && x.pastPaper)
    const orderedB = [...groups.filter(groupPast), ...groups.filter((g) => !groupPast(g))].flatMap((g) => B.filter((x) => x.group === g))
    const partA = starFirst([...A, ...S])
    questions.push(...partA, ...orderedB)
    return {
      n,
      title: s.title,
      lo: s.lo,
      intro: s.intro,
      theme: themes[n] ?? null,
      A: partA.map((x) => x.id).filter((id) => !NOT_IN_PRACTICE.has(id)),
      B: orderedB.map((x) => x.id).filter((id) => !NOT_IN_PRACTICE.has(id.replace(/[a-c]$/, ''))),
    }
  })

  checkCorrections('csh')
  const out = {
    module: 'csh',
    code: '5N0548',
    title: 'Computer Systems Hardware',
    level: 'Level 5',
    group: 'NB',
    exam: { date: '2026-12-17', time: '11:00–13:00', room: 'E3-07' },
    source: 'D:/Projects/csh/source/question_bank/data_aligned.json',
    lessons,
    questions,
    // The booklet's two mock papers (Part 3), in the 2025-26 paper format (scripts/lib/papers.mjs).
    papers: buildPapers(questions),
  }
  writeFileSync(join(OUT, 'csh.json'), JSON.stringify(out, null, 1) + '\n')
  const past = questions.filter((q) => q.pastPaper)
  console.log(`csh: ${lessons.length} lessons, ${questions.length} questions (${past.length} ★ past paper)`)
  for (const q of past) console.log(`  ★ ${q.id}  ${q.q}`)
  for (const p of out.papers) console.log(`${p.title}: A ${p.A.join(' ')} | B ${p.B.map((g) => g[0].replace(/a$/, '')).join(' ')} | ${p.max} marks`)
}


/** A light tint of a lesson colour (the bank gives only dark + accent). */
function tint(hex, keep = 0.12) {
  const n = parseInt(hex.replace('#', ''), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(255 - (255 - v) * keep))
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('')
}

// IT Administration (6N0735) and Network Infrastructure (6N0733): bank/data_aligned.json, the same shape in both.
// IDs are frozen in the bank; teacher_note is dropped.
function buildBank({ mod, dir, code, title, exam, buildPapers }) {
  const bankFile = join(dir, 'bank/data_aligned.json')
  if (!existsSync(bankFile)) {
    if (!existsSync(join(OUT, `${mod}.json`))) throw new Error(`${title} bank not found at ${bankFile} and no src/content/${mod}.json`)
    console.log(`${mod}: bank folder not here (CI?); keeping the committed src/content/${mod}.json`)
    return
  }
  const bank = JSON.parse(readFileSync(bankFile, 'utf8'))
  const pts = (p) => p.map(([text, marks]) => ({ text, marks }))
  const questions = []
  const lessons = bank.map((s) => {
    const n = s.section
    const A = s.A.map((q) => corrected({
      id: `${mod}.${q.id}`,
      module: mod,
      lesson: n,
      part: 'A',
      lo: q.lo,
      type: 'short',
      marks: q.marks,
      q: q.q,
      points: pts(q.points),
      accept: q.accept ?? [],
      answer: q.answer,
      pastPaper: (q.exam ?? []).length > 0,
    }))
    // Skip the past-paper rebuilds (parts_from): their parts are Part A questions already, and they are the past papers.
    const B = s.B.filter((b) => !b.parts_from && b.parts.every((p) => p.points)).flatMap((b) =>
      b.parts.map((p) => corrected({
        id: `${mod}.${b.id}${p.label}`,
        module: mod,
        lesson: n,
        part: 'B',
        lo: p.lo ?? b.lo, // a part can have its own (NI 6.B1: LO11 and LO12)
        type: 'structured',
        marks: p.marks,
        q: p.q,
        scenario: b.scenario,
        group: `${mod}.${b.id}`,
        partLabel: p.label,
        points: pts(p.points),
        accept: p.accept ?? [],
        answer: p.answer,
        pastPaper: (b.exam ?? []).length > 0,
      })),
    )
    // The bank already puts ★ past-paper questions first in each section.
    questions.push(...A, ...B)
    return {
      n,
      title: s.title,
      lo: (s.lo ?? []).join(', '),
      intro: s.intro,
      theme: s.theme ? { dark: `#${s.theme.dark}`, accent: `#${s.theme.accent}`, tint: tint(`#${s.theme.dark}`) } : null,
      A: A.map((x) => x.id),
      B: B.map((x) => x.id),
    }
  })
  checkCorrections(mod)
  const out = {
    module: mod,
    code,
    title,
    level: 'Level 6',
    group: 'NC',
    exam,
    source: bankFile.replace(/\\/g, '/'),
    lessons,
    questions,
    papers: buildPapers(questions),
  }
  writeFileSync(join(OUT, `${mod}.json`), JSON.stringify(out, null, 1) + '\n')
  const past = questions.filter((q) => q.pastPaper)
  console.log(`${mod}: ${lessons.length} lessons, ${questions.length} questions (${past.length} ★ past paper)`)
  for (const p of out.papers) console.log(`${p.title}: A ${p.A.join(' ')} | B ${p.B.map((g) => g.join('+')).join(' ')} | ${p.max} marks`)
}

const buildIta = () =>
  buildBank({ mod: 'ita', dir: ITA_DIR, code: '6N0735', title: 'IT Administration', exam: { date: '2026-12-22', time: '09:00–11:00', room: 'E3-10' }, buildPapers: buildItaPapers })
const buildNi = () =>
  buildBank({ mod: 'ni', dir: NI_DIR, code: '6N0733', title: 'Network Infrastructure', exam: { date: '2026-12-18', time: '09:00–11:00', room: 'E3-10' }, buildPapers: buildNiPapers })

buildCsh()
buildIta()
buildNi()
