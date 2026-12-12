import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { demoMode, supabase, supabaseConfigured } from './supabase'
import type { GroupCode, ModuleId } from '../content/types'

export type Profile = {
  id: string
  email: string
  first_name: string
  last_name: string
  group_code: GroupCode | null
  is_admin: boolean
  created_at: string
}

export type Enrolment = {
  user_id: string
  module: ModuleId
  status: 'pending' | 'approved' | 'rejected'
  requested_at: string
  decided_at: string | null
}

type AuthState = {
  loading: boolean
  signedIn: boolean
  profile: Profile | null
  /** The account could not be loaded: no connection ('offline'), or it was removed ('gone'). */
  problem: 'offline' | 'gone' | null
  enrolments: Enrolment[]
  refresh: () => Promise<void>
  requestModule: (m: ModuleId) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

const DEMO_PROFILE: Profile = {
  id: 'demo',
  email: 'demo.learner@wicklowvec.ie',
  first_name: 'Demo',
  last_name: 'Learner',
  group_code: 'NB',
  is_admin: false,
  created_at: new Date().toISOString(),
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(supabaseConfigured)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(demoMode ? DEMO_PROFILE : null)
  const [enrolments, setEnrolments] = useState<Enrolment[]>(
    demoMode ? [{ user_id: 'demo', module: 'csh', status: 'approved', requested_at: '', decided_at: null }] : [],
  )

  const [problem, setProblem] = useState<AuthState['problem']>(null)

  const load = useCallback(async (s: Session | null) => {
    if (!s) {
      setProblem(null)
      setProfile(null)
      setEnrolments([])
      return
    }
    const [p, e] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle(),
      supabase.from('enrolments').select('*').eq('user_id', s.user.id),
    ])
    // This also runs when the sign-in is renewed (about every hour). If the connection drops just then, keep what we
    // have: clearing it would replace the page a learner is working on (even a timed paper) with a spinner.
    if (p.error || e.error) return setProblem('offline')
    setProblem(p.data ? null : 'gone')
    // Keep the same objects when nothing changed: this re-runs every 30 s while a request is pending, and a new
    // object would make open pages reload (a practice screen would skip past the answer the learner is reading).
    const same = <T,>(next: T) => (prev: T) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next)
    setProfile(same<Profile | null>((p.data as Profile) ?? null))
    setEnrolments(same((e.data as Enrolment[]) ?? []))
  }, [])

  useEffect(() => {
    if (!supabaseConfigured) return
    let active = true
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return
        setSession(data.session)
        await load(data.session)
      })
      .catch(() => setProblem('offline'))
      .finally(() => active && setLoading(false))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      // Supabase recommends not awaiting inside this callback.
      setTimeout(() => void load(s), 0)
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [load])

  const refresh = useCallback(() => load(session), [load, session])

  // A learner waiting for approval sees it open as soon as they come back to the tab (no reload needed).
  const waiting = enrolments.some((e) => e.status === 'pending')
  useEffect(() => {
    if (!waiting || !session) return
    const again = () => document.visibilityState === 'visible' && void load(session)
    window.addEventListener('focus', again)
    document.addEventListener('visibilitychange', again)
    const t = setInterval(again, 30_000)
    return () => {
      window.removeEventListener('focus', again)
      document.removeEventListener('visibilitychange', again)
      clearInterval(t)
    }
  }, [waiting, session, load])

  const requestModule = async (m: ModuleId) => {
    if (demoMode || !session) return
    const { error } = await supabase.from('enrolments').insert({ user_id: session.user.id, module: m })
    if (error) throw error
    await load(session)
  }

  const signOut = async () => {
    if (demoMode) return
    await supabase.auth.signOut()
    setProfile(null)
    setEnrolments([])
  }

  return (
    <AuthContext.Provider value={{ loading, signedIn: demoMode || !!session, profile, problem, enrolments, refresh, requestModule, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

export const fullName = (p: Pick<Profile, 'first_name' | 'last_name' | 'email'>) => `${p.first_name} ${p.last_name}`.trim() || p.email
