import { lazy, Suspense, useState, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { AuthProvider, useAuth } from './lib/auth'
import { demoMode, supabaseConfigured } from './lib/supabase'
import { Alert, Button, FullPageSpinner } from './components/ui'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Layout } from './components/Layout'
import { Landing } from './pages/Landing'
import { Login, Signup, Forgot } from './pages/Auth'
import { Privacy } from './pages/Privacy'
import { MyModules } from './pages/MyModules'

const ModulePage = lazy(() => import('./pages/ModulePage'))
const Practice = lazy(() => import('./pages/Practice'))
const Revision = lazy(() => import('./pages/Revision'))
const Review = lazy(() => import('./pages/Review'))
const PaperPage = lazy(() => import('./pages/Paper'))
const Admin = lazy(() => import('./pages/Admin'))
const AdminLearner = lazy(() => import('./pages/AdminLearner'))

function RequireSignIn({ children }: { children: ReactNode }) {
  const { loading, signedIn, profile, problem } = useAuth()
  const loc = useLocation()
  if (loading) return <FullPageSpinner />
  if (!signedIn) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (!profile) return problem ? <AccountProblem kind={problem} /> : <FullPageSpinner />
  return <>{children}</>
}

/** Signed in, but the account didn't load: say why, with a way forward (not an endless spinner). */
function AccountProblem({ kind }: { kind: 'offline' | 'gone' }) {
  const { refresh, signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-12">
      <h1 className="text-2xl font-extrabold">{kind === 'offline' ? 'We couldn’t load your account' : 'This account was removed'}</h1>
      <Alert kind="info">
        {kind === 'offline' ? 'Check your internet connection, then try again.' : 'Your lecturer removed this account. If you still need it, ask them, or sign out and create a new one.'}
      </Alert>
      <div className="flex flex-wrap gap-3">
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true)
            await refresh()
            setBusy(false)
          }}
        >
          Try again
        </Button>
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </div>
  )
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  return profile?.is_admin ? <>{children}</> : <Navigate to="/modules" replace />
}

/** Signed-out visitors see the home page; learners go to My modules (or straight to their only module). */
function Home() {
  const { loading, signedIn } = useAuth()
  if (loading) return <FullPageSpinner />
  return signedIn ? <Navigate to="/modules?first=1" replace /> : <Landing />
}

function SetupNeeded() {
  return (
    <div className="grid min-h-screen place-items-center p-6 text-center">
      <div>
        <h1 className="text-2xl font-extrabold">The site is being set up</h1>
        <p className="mt-2 text-ink-soft">Please check back soon. (Supabase settings are missing from this build.)</p>
      </div>
    </div>
  )
}

export default function App() {
  if (!supabaseConfigured && !demoMode) return <SetupNeeded />
  return (
    <AuthProvider>
      <HashRouter>
        <ErrorBoundary>
        <Suspense fallback={<FullPageSpinner />}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/forgot" element={<Forgot />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/modules" element={<RequireSignIn><MyModules /></RequireSignIn>} />
              <Route path="/admin" element={<RequireSignIn><RequireAdmin><Admin /></RequireAdmin></RequireSignIn>} />
              <Route path="/admin/learner/:id" element={<RequireSignIn><RequireAdmin><AdminLearner /></RequireAdmin></RequireSignIn>} />
              <Route path="/:module" element={<RequireSignIn><ModulePage /></RequireSignIn>} />
              <Route path="/:module/review/:qid" element={<RequireSignIn><Review /></RequireSignIn>} />
            </Route>
            {/* Practice screens have their own slim header: question count, module name, back to lessons. */}
            <Route path="/:module/lesson/:lesson/:part" element={<RequireSignIn><Practice /></RequireSignIn>} />
            {/* Mixed practice is no longer on the module page (Revision replaced it); the link still works. */}
            <Route path="/:module/mixed" element={<RequireSignIn><Practice mixed /></RequireSignIn>} />
            <Route path="/:module/revise" element={<RequireSignIn><Revision /></RequireSignIn>} />
            <Route path="/:module/paper/:paperId" element={<RequireSignIn><PaperPage /></RequireSignIn>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </HashRouter>
    </AuthProvider>
  )
}
