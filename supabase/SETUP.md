# Supabase set-up (Abhi, about 15 minutes)

A **new, separate** free project, not the Study IELTS one.

1. **Create the project.** supabase.com → New project → name `bife`, region **West EU (Ireland)** (or Central EU (Frankfurt)), a strong database password (keep it in your password manager; the site never needs it).
2. **Turn off email confirmation.** Authentication → Sign In / Providers → Email → switch **off** "Confirm email" → Save. (Free Supabase email only reaches the project team; your approval replaces it.)
3. **Run the SQL**, in order, in SQL Editor → New query → paste → Run:
   1. `supabase/migrations/0001_init.sql`
   2. `supabase/migrations/0002_grants.sql`
   3. `supabase/migrations/0003_paper_submit.sql` (lets learners submit a practice exam; added 11 Dec 2026)
   4. Add your staff email to the allow-list (lower case):
      ```sql
      insert into public.admin_emails (email) values ('your.staff.email@example.ie') on conflict do nothing;
      ```
      (Skip this if your staff email already ends in `@wicklowvec.ie`.)
4. **Check the security** (optional but recommended): run `supabase/tests/rls_test.sql`. It should end with **ALL RLS TESTS PASSED** and leaves no data behind.
5. **Give Claude the two public values:** Project Settings → API (or Data API) → **Project URL** and the **anon / publishable key**. Both are safe to share: row-level security protects the data. Claude stores them as GitHub Actions variables and in a git-ignored `.env.local`.
6. **Make yourself admin.** Open the site → `#/signup?staff=1` → sign up with your staff email. Then run `supabase/make-admin.sql` with your email filled in. Sign out and in again: you'll see **Admin** in the top bar.

## Over Christmas
Free projects pause after a week with no activity. In January: supabase.com → your project → **Restore**. Nothing is lost.

## End of the academic year
Delete all learner accounts (Authentication → Users → select all learners → Delete), or remove them one by one from the site's Admin page. Deleting a user deletes all their data.

## Already set up before 11 Dec 2026?
Run `supabase/migrations/0003_paper_submit.sql` once in SQL Editor (New query → paste → Run). It fixes a rule that stopped learners submitting a practice exam. Until it is run the site still works: it saves a submitted copy of the paper instead.
