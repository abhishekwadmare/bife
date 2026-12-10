import { createHash } from 'node:crypto'

/** The model answer as it should be read aloud: abbreviations spelled out, each line a sentence. */
export function spokenText(answer) {
  return answer
    .split(/\n+/)
    .map((line) =>
      line
        .trim()
        .replace(/\be\.g\.,?/gi, 'for example,')
        .replace(/\bi\.e\.,?/gi, 'that is,')
        .replace(/\betc\./gi, 'and so on')
        .replace(/\bvs\.?\b/gi, 'versus')
        .replace(/\bI\/O\b/g, 'I O')
        .replace(/\b(bytes|[KMGT]B|[KMGT]b)\s*\/\s*s\b/g, '$1 per second')
        .replace(/\b1s and 0s\b/g, 'ones and zeros')
        .replace(/\s*\/\s*/g, ' or ')
        .replace(/&/g, ' and ')
        .replace(/\s*->\s*|\s*→\s*/g, ', then ')
        .replace(/\s+/g, ' ')
        .replace(/[,;:]$/, ''),
    )
    .filter(Boolean)
    .map((line) => (/[.!?)]$/.test(line) ? line : line + '.'))
    .join(' ')
}

export const textHash = (text, voice, rate) => createHash('sha1').update(`${voice}|${rate}|${text}`).digest('hex').slice(0, 10)
