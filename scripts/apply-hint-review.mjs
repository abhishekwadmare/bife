// Merges a hand review (scripts/reviews/<module>-hints-review.json) into src/content/hints_<module>.json.
// Run: node scripts/apply-hint-review.mjs csh
import { readFileSync, writeFileSync } from 'node:fs'

const mod = process.argv[2] ?? 'csh'
const file = `src/content/hints_${mod}.json`
const hints = JSON.parse(readFileSync(file, 'utf8'))
const review = JSON.parse(readFileSync(`scripts/reviews/${mod}-hints-review.json`, 'utf8'))
let changed = 0
for (const [id, patch] of Object.entries(review)) {
  if (id.startsWith('_')) continue
  if (!hints.hints[id]) throw new Error(`review lists unknown question ${id}`)
  hints.hints[id] = { ...hints.hints[id], ...patch }
  changed++
}
writeFileSync(file, JSON.stringify(hints, null, 1) + '\n')
console.log(`${mod}: ${changed} hints updated from the review`)
