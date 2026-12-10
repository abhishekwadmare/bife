// Test values for the LOCAL Supabase only (npx supabase start). Never used on the live project.
import { execSync } from 'node:child_process'

export const LOCAL_API = 'http://127.0.0.1:54321'
export const DB_CONTAINER = 'supabase_db_bife'

export const ADMIN = { email: 'admin.e2e@wicklowvec.ie', password: 'e2e-admin-Local-only-1' }
export const LEARNER_PASSWORD = 'e2e-learner-Local-only-1'

/** A fresh learner email for each test, so tests never share state. */
export const learnerEmail = (tag: string) => `e2e.${tag}.${Date.now()}${Math.floor(Math.random() * 1000)}@wicklowvec.ie`

let anonKey: string | null = null
/** The local project's public key, read from `supabase status`. */
export function localAnonKey(): string {
  if (anonKey) return anonKey
  const env = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  const m = /^(?:ANON_KEY|PUBLISHABLE_KEY)="?([^"\r\n]+)"?/m.exec(env)
  if (!m) throw new Error('Local Supabase is not running: run `npx supabase start`')
  anonKey = m[1]
  return anonKey
}

/** Runs SQL as the database owner inside the local container. */
export function sql(query: string): string {
  return execSync(`docker exec -i ${DB_CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -tA`, {
    input: query,
    encoding: 'utf8',
  }).trim()
}

/** Signs up through the public API, the same call the sign-up form makes. */
export async function apiSignUp(email: string, password: string, data: Record<string, unknown>) {
  const res = await fetch(`${LOCAL_API}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: localAnonKey(), 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, data }),
  })
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> }
}

export const approve = (email: string, module = 'csh') =>
  sql(`update public.enrolments set status = 'approved' where module = '${module}' and user_id = (select id from public.profiles where email = '${email}');`)
