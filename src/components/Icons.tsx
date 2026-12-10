// Simple line icons (drawn for this site; no third-party icon set needed).
import type { ModuleId } from '../content/types'

type P = { className?: string }

/** A microchip: the CSH module and the site logo. */
export function ChipIcon({ className = 'h-6 w-6' }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={className} aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="0.5" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </svg>
  )
}

/** Connected nodes: Network Infrastructure. */
export function NetworkIcon({ className = 'h-6 w-6' }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={className} aria-hidden="true">
      <rect x="9" y="2.5" width="6" height="5" rx="1" />
      <rect x="2.5" y="16.5" width="6" height="5" rx="1" />
      <rect x="15.5" y="16.5" width="6" height="5" rx="1" />
      <path d="M12 7.5V12M5.5 16.5V12h13v4.5" />
    </svg>
  )
}

/** A server rack: IT Administration. */
export function ServerIcon({ className = 'h-6 w-6' }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={className} aria-hidden="true">
      <rect x="3" y="3" width="18" height="7" rx="1.5" />
      <rect x="3" y="14" width="18" height="7" rx="1.5" />
      <path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6" />
    </svg>
  )
}

export function ModuleIcon({ id, className }: P & { id: ModuleId }) {
  if (id === 'ni') return <NetworkIcon className={className} />
  if (id === 'ita') return <ServerIcon className={className} />
  return <ChipIcon className={className} />
}

export function TerminalIcon({ className = 'h-6 w-6' }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2.5" y="4" width="19" height="16" rx="2" />
      <path d="m7 9 3 3-3 3M12.5 15H17" />
    </svg>
  )
}

export function CheckListIcon({ className = 'h-6 w-6' }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m4 7 2 2 3-3M4 15l2 2 3-3M12 8h8M12 16h8" />
    </svg>
  )
}

export function KeyIcon({ className = 'h-6 w-6' }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 9-9M17 6l3 3M14 9l2 2" />
    </svg>
  )
}
