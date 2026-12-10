import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { reloadForUpdate } from './components/ErrorBoundary'

// A page file from an older deploy is gone: reload once onto the new version instead of going blank.
window.addEventListener('vite:preloadError', (e) => {
  if (reloadForUpdate()) e.preventDefault()
})
// After a good load, allow another update reload later.
setTimeout(() => sessionStorage.removeItem('bife-reloaded-for-update'), 10000)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
