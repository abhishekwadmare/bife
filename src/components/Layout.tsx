import { Link, Outlet } from 'react-router'
import { useAuth } from '../lib/auth'
import { demoMode } from '../lib/supabase'
import { Logo } from './ui'

export function Layout() {
  const { signedIn, profile, signOut } = useAuth()
  return (
    <div className="bg-grid flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">
        Skip to content
      </a>
      <header className="border-b border-signal/20 bg-brand text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-2">
          <Link to="/" className="flex min-h-12 items-center" aria-label="BIFE Exam Practice home">
            <Logo light />
          </Link>
          {signedIn && profile && (
            <nav className="flex items-center gap-1 text-sm" aria-label="Account">
              <span className="hidden px-2 font-mono text-white/70 sm:inline">
                <span className="text-signal">●</span> {profile.first_name || profile.email}
              </span>
              {profile.is_admin && (
                <Link to="/admin" className="flex min-h-12 items-center rounded-lg px-3 font-semibold hover:bg-white/10">
                  Admin
                </Link>
              )}
              {!demoMode && (
                <button onClick={signOut} className="min-h-12 cursor-pointer rounded-lg px-3 font-semibold hover:bg-white/10">
                  Sign out
                </button>
              )}
            </nav>
          )}
        </div>
      </header>
      {demoMode && (
        <p className="bg-amber-100 px-4 py-1 text-center text-sm text-amber-900">
          Local preview: no Supabase settings, so you are a pretend NB learner and results stay in this browser.
        </p>
      )}
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-line/10 bg-surface/80 px-4 py-4 text-center text-sm text-ink-soft">
        Bray Institute of Further Education · <Link to="/privacy" className="underline">Privacy notice</Link>
      </footer>
    </div>
  )
}
