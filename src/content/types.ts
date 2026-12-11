export type ModuleId = 'csh' | 'ni' | 'ita'
export type GroupCode = 'NA' | 'NB' | 'NC'
export type PartId = 'A' | 'B'

export type Point = { text: string; marks: number }

export type Question = {
  id: string
  module: ModuleId
  lesson: number
  part: PartId
  lo: string
  type: 'term' | 'short' | 'structured'
  marks: number
  q: string
  points: Point[]
  accept: string[]
  answer: string
  pastPaper: boolean
  scenario?: string
  group?: string
  partLabel?: string
}

export type Lesson = {
  n: number
  title: string
  lo: string
  intro: string
  theme: { dark: string; accent: string; tint: string } | null
  A: string[]
  B: string[]
}

/** A fixed practice exam: Section A question IDs, Section B questions as their parts (a, b, c). */
export type Paper = {
  /** Section B part labels as printed on the paper (e.g. "b(i)"), when the parts are Part A questions. */
  bLabels?: string[][]
  /** How many Section B questions the learner answers ("any 2 of 3"); only the best ones count. Default: all. */
  bAnswer?: number
  /** Something to know before starting, shown on its own line. */
  note?: string
  id: string
  title: string
  /** Where it comes from, read after the title, e.g. "from your question bank booklet (Part 3)". */
  source?: string
  minutes: number
  A: string[]
  B: string[][]
  max: number
  /** Marks per Section A question (1 in CSH, 2 in IT Admin). */
  aMarks?: number
}

export type ModuleContent = {
  module: ModuleId
  code: string
  title: string
  level: string
  lessons: Lesson[]
  questions: Question[]
  papers?: Paper[]
}

export type Hint = { nudge: string; keywords?: string[]; firstLetters?: string }
/** Audio clips of each model answer (scripts/build-audio.mjs): question id -> hash of the spoken text. */
export type AudioFile = { module: ModuleId; voice: string; rate: string; clips: Record<string, string> }
export type HintFile = { module: ModuleId; approved: boolean; approvedBy: string | null; approvedOn: string | null; hints: Record<string, Hint> }
