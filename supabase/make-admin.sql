-- Run AFTER you have signed up on the site once with your staff email (SETUP.md step 5).
-- Replace the email below, then run in Supabase SQL Editor. Matching ignores capitals and spaces.
update public.profiles
set is_admin = true
where lower(trim(email)) = lower(trim('YOUR-STAFF-EMAIL@example.ie'));

-- Check: your row should show is_admin = true.
select email, first_name, last_name, group_code, is_admin from public.profiles order by created_at;
