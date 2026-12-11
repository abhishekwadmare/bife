// Drafts hints for any question that has none yet, and writes a review table for Abhi.
// Run: npm run hints   (never overwrites a hint that is already in src/content/hints_<module>.json)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { draftHint, leakedWords } from './lib/hints.mjs'

for (const mod of ['csh', 'ita', 'ni']) {
  const data = JSON.parse(readFileSync(`src/content/${mod}.json`, 'utf8'))
  const file = `src/content/hints_${mod}.json`
  const hints = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { module: mod, approved: false, approvedBy: null, approvedOn: null, hints: {} }
  let added = 0
  const lessonTitle = Object.fromEntries(data.lessons.map((l) => [l.n, l.title]))
  for (const q of data.questions) {
    if (hints.hints[q.id]) continue
    const h = draftHint(q, lessonTitle[q.lesson])
    // A drafted nudge that leaks answer words falls back to the safe general one.
    const fallbacks = [
      'Picture the slide or clip where you saw this. What was it next to?',
      'Think back to the lesson. Which slide or clip covered this?',
      `Think back to “${lessonTitle[q.lesson]}”. Where did this come up?`,
      'Read the question again slowly. What exactly is it asking for?',
    ]
    for (const f of fallbacks) if (leakedWords(h.nudge, q).length) h.nudge = f
    hints.hints[q.id] = h
    added++
  }
  writeFileSync(file, JSON.stringify(hints, null, 1) + '\n')

  // Review table: docs/hints-review/<module>.md
  const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, '<br>')
  const rows = data.questions.map((q) => {
    const h = hints.hints[q.id]
    const ladder = h.firstLetters ? `First letters: ${h.firstLetters}` : (h.keywords ?? []).map((k, i) => `${i + 1}. ${k}`).join('<br>')
    return `| ${q.pastPaper ? '★ ' : ''}${q.id} | ${esc(q.q)} | ${esc(q.points.map((p) => `${p.text} (${p.marks})`).join('\n'))} | ${esc(h.nudge)} | ${esc(ladder)} |`
  })
  mkdirSync('docs/hints-review', { recursive: true })
  writeFileSync(
    `docs/hints-review/${mod}.md`,
    `# ${data.title} (${data.code}): hints for approval\n\n` +
      `Status: **${hints.approved ? `approved by ${hints.approvedBy} on ${hints.approvedOn}` : 'DRAFT, waiting for Abhi'}**. ` +
      `${data.questions.length} questions; ★ = matches the 2025-26 paper.\n\n` +
      `To change a hint, edit \`src/content/hints_${mod}.json\` (or tell Claude). To approve, set \`approved\` to true with your name and the date.\n\n` +
      `| ID | Question | Marking points | Nudge | Keywords / first letters |\n|---|---|---|---|---|\n` +
      rows.join('\n') +
      '\n',
  )
  console.log(`${mod}: ${added} hints drafted, ${Object.keys(hints.hints).length} in total -> ${file}, docs/hints-review/${mod}.md`)
}
