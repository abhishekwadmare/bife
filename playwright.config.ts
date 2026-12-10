import { defineConfig } from '@playwright/test'
import { LOCAL_API, localAnonKey } from './e2e/fixtures'

// End-to-end tests against the LOCAL Supabase (npx supabase start), never the live project.
// Run: npm run e2e
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 60_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  // Screenshot runs only when asked for: npx playwright test --grep @visual
  grepInvert: process.argv.some((a) => a.includes('@visual')) ? undefined : /@visual/,
  use: {
    baseURL: 'http://localhost:5181/bife/',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'phone-390', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'pc-1366', use: { viewport: { width: 1366, height: 768 } } },
  ],
  webServer: {
    command: 'npx vite --port 5181 --strictPort --bypass-lock',
    url: 'http://localhost:5181/bife/',
    reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: LOCAL_API, VITE_SUPABASE_ANON_KEY: localAnonKey() },
  },
})
