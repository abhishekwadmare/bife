import type { AudioFile, GroupCode, HintFile, ModuleContent, ModuleId } from '../content/types'

export type ModuleInfo = {
  id: ModuleId
  code: string
  title: string
  short: string
  level: string
  group: GroupCode
  exam: string
  /** Lesson practice is ready on the site. */
  ready: boolean
  colors: { dark: string; accent: string; tint: string }
}

export const MODULES: Record<ModuleId, ModuleInfo> = {
  csh: {
    id: 'csh',
    code: '5N0548',
    title: 'Computer Systems Hardware',
    short: 'CSH',
    level: 'QQI Level 5',
    group: 'NB',
    exam: 'Thu 17 Dec, 11:00–13:00, room E3-07',
    ready: true,
    colors: { dark: '#0b3d2e', accent: '#d9702a', tint: '#e6f0ea' },
  },
  ni: {
    id: 'ni',
    code: '6N0733',
    title: 'Network Infrastructure',
    short: 'NI',
    level: 'QQI Level 6',
    group: 'NC',
    exam: 'Fri 18 Dec, 09:00–11:00, room E3-10',
    ready: true,
    colors: { dark: '#17456e', accent: '#e07a1f', tint: '#e4ecf4' },
  },
  ita: {
    id: 'ita',
    code: '6N0735',
    title: 'IT Administration',
    short: 'IT Admin',
    level: 'QQI Level 6',
    group: 'NC',
    exam: 'Tue 22 Dec, 09:00–11:00, room E3-10',
    ready: true,
    colors: { dark: '#14284b', accent: '#e8664d', tint: '#e2f2f1' },
  },
}

export const MODULE_IDS = Object.keys(MODULES) as ModuleId[]

export const GROUPS: { id: GroupCode; label: string; modules: ModuleId[] }[] = [
  { id: 'NB', label: 'NB: Level 5 Computer Science', modules: ['csh'] },
  { id: 'NC', label: 'NC: Level 6 Computer Networks', modules: ['ni', 'ita'] },
  { id: 'NA', label: 'NA: Level 5 Computer Software Development', modules: [] },
]

/** Modules a group usually takes (used to pre-tick sign-up and to flag unusual requests). */
export const usualModules = (g: GroupCode | null | undefined): ModuleId[] => GROUPS.find((x) => x.id === g)?.modules ?? []

export type ModuleData = { content: ModuleContent; hints: HintFile; audio?: AudioFile }

/** URL of a question's audio answer clip (in public/audio), or undefined if it has none. */
export function audioUrl(d: ModuleData, id: string): string | undefined {
  const hash = d.audio?.clips[id]
  return hash ? `${import.meta.env.BASE_URL}audio/${d.audio!.module}/${id}.mp3?v=${hash}` : undefined
}

const loaders: Partial<Record<ModuleId, () => Promise<ModuleData>>> = {
  csh: async () => {
    const [c, h, a] = await Promise.all([
      import('../content/csh.json'),
      import('../content/hints_csh.json'),
      import('../content/audio_csh.json'),
    ])
    return { content: c.default as unknown as ModuleContent, hints: h.default as unknown as HintFile, audio: a.default as unknown as AudioFile }
  },
  ni: async () => {
    const [c, h, a] = await Promise.all([
      import('../content/ni.json'),
      import('../content/hints_ni.json'),
      import('../content/audio_ni.json'),
    ])
    return { content: c.default as unknown as ModuleContent, hints: h.default as unknown as HintFile, audio: a.default as unknown as AudioFile }
  },
  ita: async () => {
    const [c, h, a] = await Promise.all([
      import('../content/ita.json'),
      import('../content/hints_ita.json'),
      import('../content/audio_ita.json'),
    ])
    return { content: c.default as unknown as ModuleContent, hints: h.default as unknown as HintFile, audio: a.default as unknown as AudioFile }
  },
}

const cache = new Map<ModuleId, Promise<ModuleData>>()
export function loadModule(id: ModuleId) {
  const load = loaders[id]
  if (!load) return null
  if (!cache.has(id)) cache.set(id, load())
  return cache.get(id)!
}
