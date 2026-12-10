-- BIFE Exam Practice: table access (adapted from Study IELTS 0002_grants.sql).
-- Newer Supabase projects don't grant the Data API roles access to new tables automatically.
-- Row-level security (0001_init.sql) still decides which ROWS each user can see or change;
-- these grants only let logged-in users reach the tables at all. Anonymous visitors get nothing.
-- Run once in Supabase Dashboard -> SQL Editor, after 0001. Safe to re-run.

grant usage on schema public to authenticated, anon;

grant select, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.enrolments to authenticated;
grant select, insert, delete on public.attempts to authenticated;
grant select, insert, update, delete on public.papers to authenticated;
grant select, update on public.password_reset_requests to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Anonymous visitors cannot read or write any app table.
revoke all on public.profiles, public.enrolments, public.attempts, public.papers,
              public.password_reset_requests, public.admin_emails from anon;
-- Nobody reads the staff allow-list through the API.
revoke all on public.admin_emails from authenticated;

-- Functions: revoke the default public access, then grant only what each role needs.
revoke all on function public.is_admin() from public;
revoke all on function public.is_enrolled(text) from public;
revoke all on function public.request_password_reset(text) from public;
revoke all on function public.admin_set_password(uuid, text) from public;
revoke all on function public.admin_delete_learner(uuid) from public;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_enrolled(text) to authenticated;
grant execute on function public.request_password_reset(text) to anon, authenticated;
grant execute on function public.admin_set_password(uuid, text) to authenticated;   -- checks is_admin() inside
grant execute on function public.admin_delete_learner(uuid) to authenticated;       -- checks is_admin() inside
