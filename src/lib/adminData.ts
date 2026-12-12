import { supabase } from './supabase'
import type { Attempt, PaperRow } from './store'
import type { ModuleId } from '../content/types'

/** Admin-only reads (RLS lets the admin read every learner's attempts and papers). */
export type AdminAttempt = Attempt & { user_id: string; module: ModuleId }
export type AdminPaper = PaperRow & { user_id: string; module: ModuleId; kind: string }

const ATTEMPT_COLS = 'user_id,module,question_id,lesson,part,round,answer,ticks,score,max_score,hints_used,shown_answer,created_at'
const PAPER_COLS = 'id,user_id,module,kind,answers,ticks,score,max_score,started_at,submitted_at,admin_comment'
const PAGE = 1000 // Supabase returns at most 1000 rows per request

/** Reads every row, page by page. The query must have a fixed order, or rows could repeat or go missing between pages. */
export async function allRows<T>(query: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    const rows = (data as T[]) ?? []
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

/** Every learner's attempts and papers for one module (for the progress table). */
export async function loadModuleProgress(module: ModuleId) {
  const [attempts, papers] = await Promise.all([
    allRows<AdminAttempt>((a, b) => supabase.from('attempts').select(ATTEMPT_COLS).eq('module', module).order('created_at').order('id').range(a, b)),
    allRows<AdminPaper>((a, b) => supabase.from('papers').select(PAPER_COLS).eq('module', module).order('started_at').order('id').range(a, b)),
  ])
  return { attempts, papers: papers.filter((p) => !p.answers?.closed) }
}

/** One learner's attempts and papers, every module. */
export async function loadLearnerProgress(userId: string) {
  const [attempts, papers] = await Promise.all([
    allRows<AdminAttempt>((a, b) => supabase.from('attempts').select(ATTEMPT_COLS).eq('user_id', userId).order('created_at').order('id').range(a, b)),
    allRows<AdminPaper>((a, b) => supabase.from('papers').select(PAPER_COLS).eq('user_id', userId).order('started_at').order('id').range(a, b)),
  ])
  return { attempts, papers: papers.filter((p) => !p.answers?.closed) }
}

export async function saveAdminComment(paperId: number, comment: string) {
  const { error } = await supabase.from('papers').update({ admin_comment: comment }).eq('id', paperId)
  if (error) throw new Error(error.message)
}

export { firstPerRound, latestRounds, mostMissed, toCsv, totals } from './progress'

export const lastActive = (xs: { created_at?: string; started_at?: string; submitted_at?: string | null }[]) =>
  xs.reduce<string | null>((m, x) => {
    const t = x.submitted_at ?? x.created_at ?? x.started_at ?? null
    return t && (!m || t > m) ? t : m
  }, null)

export const ago = (iso: string | null) => {
  if (!iso) return 'never'
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 2) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const h = Math.round(mins / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'yesterday' : `${d} days ago`
}
