# BIFE Exam Practice

Typed exam practice from each module's question bank for BIFE QQI learners. Live: https://abhishekwadmare.github.io/bife/

The brief (`CLAUDE.md`) is the source of truth. Built like Study IELTS: React + TypeScript + Vite, Tailwind, Supabase, GitHub Actions → Pages.

## Run locally
```
npm install
npm run dev        # http://localhost:5173/bife/
```
Without `.env.local` the dev server runs a **local preview**: a pretend NB learner, results kept in the browser. Copy `.env.example` to `.env.local` with the Supabase values to use the real database.

## Content
- `npm run data`: reads the banks on Abhi's PC (read-only) and writes `src/content/<module>.json`. In CI it only confirms the committed JSON is there.
- `npm run hints`: drafts hints for new questions and writes `docs/hints-review/<module>.md` for Abhi. Never overwrites existing hints.
- `npm run check`: validates IDs, marks, answers and hints (fails if a nudge gives away answer words).
- `npm test`: unit tests for the marking and hint helpers.

Learners only see hints once `approved` is `true` in `src/content/hints_<module>.json`; the admin sees drafts.

## Supabase
See `supabase/SETUP.md`. Migrations in `supabase/migrations`, RLS tests in `supabase/tests/rls_test.sql`.

## End-to-end tests (local Supabase, never the live project)
Needs Docker Desktop running.
```
npm run db:start                 # local Supabase on 127.0.0.1:54321 with supabase/migrations applied
npm run e2e                      # Playwright at 390 px and 1366 px (brief section 10)
docker exec -i supabase_db_bife psql -U postgres -d postgres < supabase/tests/rls_test.sql   # RLS tests
npm run db:stop
```
Test accounts are made up (`e2e/fixtures.ts`) and only ever exist in the local database. Every test fails if the page contacts `supabase.co`.

## Deploy
Push to `main` → GitHub Actions builds and deploys to Pages. Settings come from the repo's Actions variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
