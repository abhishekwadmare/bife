import { Component, type ReactNode } from 'react'

/**
 * Pages load as separate files whose names change with each deploy. A tab left open from before a
 * deploy asks for an old file that no longer exists; without this, the whole app goes blank
 * (no buttons, no navigation). Instead: reload once onto the new version, or show a clear Reload button.
 */
const RELOAD_KEY = 'bife-reloaded-for-update'

export function reloadForUpdate(): boolean {
  if (sessionStorage.getItem(RELOAD_KEY)) return false
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  window.location.reload()
  return true
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    const msg = String((error as Error)?.message ?? error)
    if (/dynamically imported module|Importing a module script failed|Failed to fetch|Loading chunk/i.test(msg)) reloadForUpdate()
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div className="max-w-md">
          <h1 className="text-2xl font-extrabold">This page needs a reload</h1>
          <p className="mt-2 text-ink-soft">
            The site was updated while you had it open, or the connection dropped. Your saved answers are safe.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-12 rounded-xl bg-brand px-5 font-semibold text-white"
            >
              Reload the page
            </button>
            <a href="#/modules" onClick={() => setTimeout(() => window.location.reload(), 0)} className="flex min-h-12 items-center rounded-xl px-5 font-semibold ring-1 ring-line/25">
              My modules
            </a>
          </div>
        </div>
      </div>
    )
  }
}
