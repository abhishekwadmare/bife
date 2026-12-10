// Drafting rules for the hint ladder (nudge -> keyword per marking point, or first letters for 1-mark terms).
// Drafts only: Abhi approves each module's list before learners see it.
import { contentWords, firstLetters, STOP } from './text.mjs'

/** A nudge points to the right area without answer words. Chosen from the question's wording. */
export function draftNudge(q, lessonTitle) {
  const s = q.q
  if (/stand for|what is meant by the term [A-Z]\.|refer to\??$/i.test(s) && /[A-Z]\.[A-Z]|[A-Z]{3,}/.test(s))
    return 'Each letter stands for one word. Picture the label on the slide where you first met it.'
  if (/^convert|how many|calculate|work out/i.test(s)) return 'Write your working out one step at a time, starting from the place values.'
  if (/give one example|give an example/i.test(s)) return 'Think of a real job you would do, or a real part you could hold, in the computer lab.'
  if (/difference|compare|versus| vs /i.test(s)) return 'Think about how the two are different: how they work, how fast they are, or what they cost.'
  if (/advantage/i.test(s)) return 'Think about what the newer option lets you do that the older one could not.'
  if (/^why|why is it/i.test(s)) return 'Think about what would go wrong if this did not happen.'
  if (/^(name|list|identify)/i.test(s)) return 'There is more than one thing to name. Picture the diagram from the lesson and go round it.'
  if (/describe what happens|stages|steps|cycle|sequence/i.test(s)) return 'Go in order: what happens first, then next, then last?'
  if (/following|each of/i.test(s)) return 'Take the terms one at a time. For each one, say what it is and what it does.'
  if (/function|what does .* do|job/i.test(s)) return 'Say what it does, and why the computer needs it.'
  if (/^(what is|explain|describe)/i.test(s)) return 'Start with what it is, then say what it does or where you find it.'
  return `Picture the slide or clip in “${lessonTitle}” where this came up.`
}

/** 2–4 words for one marking point: the label before a colon if it is new, else the first content words. */
export function draftKeyword(pointText, questionText) {
  const qWords = new Set(contentWords(questionText))
  const clean = pointText.replace(/^any (one|two|three)[^:]*:\s*/i, '').replace(/\(also accept[^)]*\)/i, '')
  const [label, rest] = clean.includes(':') ? [clean.split(':')[0], clean.split(':').slice(1).join(':')] : ['', clean]
  const labelWords = label.trim().split(/\s+/).filter(Boolean)
  if (labelWords.length && labelWords.length <= 4 && !contentWords(label).every((w) => qWords.has(w))) return label.trim()
  const pick = rest
    .replace(/e\.g\./gi, '')
    .split(/[\s,;()/]+/)
    .filter((w) => w && !STOP.has(w.toLowerCase().replace(/[^a-z0-9]/g, '')) && !qWords.has(w.toLowerCase().replace(/[^a-z0-9]/g, '')))
    .slice(0, 3)
  return pick.length ? pick.join(' ').replace(/[.:]$/, '') : labelWords.slice(0, 3).join(' ')
}

export function draftHint(q, lessonTitle) {
  const nudge = draftNudge(q, lessonTitle)
  if (q.type === 'term') return { nudge, firstLetters: firstLetters(q.answer) }
  return { nudge, keywords: q.points.map((p) => draftKeyword(p.text, q.q)) }
}

/** Answer key terms the nudge must not contain: words in the marking points that are not already in the question. */
export function leakedWords(nudge, q) {
  const qWords = new Set(contentWords(q.q))
  const key = new Set(q.points.flatMap((p) => contentWords(p.text)).filter((w) => w.length >= 4 && !qWords.has(w)))
  return [...new Set(contentWords(nudge).filter((w) => key.has(w)))]
}
