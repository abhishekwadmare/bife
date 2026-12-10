-- 0003 (11 Dec 2026): learners can submit their own practice paper.
-- In 0001 the update policy had no WITH CHECK, so Postgres re-used its USING clause on the new row:
-- "submitted_at is null" then blocked the very update that submits the paper. Now:
--   USING: a learner may only change their own paper while it is not submitted (unchanged);
--   WITH CHECK: the changed row must still be theirs, in an approved module (it may now be submitted).
-- Safe to run more than once. Until it is run, the site saves a submitted copy instead (see src/lib/store.ts).
drop policy if exists "papers: update own unsubmitted or admin" on public.papers;
create policy "papers: update own unsubmitted or admin" on public.papers
  for update to authenticated
  using ((user_id = auth.uid() and public.is_enrolled(module) and submitted_at is null) or public.is_admin())
  with check ((user_id = auth.uid() and public.is_enrolled(module)) or public.is_admin());
