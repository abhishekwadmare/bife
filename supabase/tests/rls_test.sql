-- RLS tests (brief section 10). Run in Supabase SQL Editor AFTER 0001, 0002 and 0003.
-- Everything runs inside a transaction that is rolled back, so no test data is left behind.
-- Expected result: one row "ALL RLS TESTS PASSED". Any failure stops with an error saying which test.
begin;

-- Two learners and one admin, created directly (the trigger makes their profiles and requests).
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('00000000-0000-0000-0000-00000000000a', 'test.a@wicklowvec.ie', '{"first_name":"Test","last_name":"A","group_code":"NB","modules":["csh"]}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'test.b@wicklowvec.ie', '{"first_name":"Test","last_name":"B","group_code":"NB","modules":["csh"]}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000ad', 'test.admin@wicklowvec.ie', '{"first_name":"Test","last_name":"Admin","group_code":"NB"}', 'authenticated', 'authenticated');
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-0000000000ad';

-- 1. Non-college email is rejected by the database.
do $$ begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (gen_random_uuid(), 'someone@gmail.com', '{"first_name":"X","last_name":"Y","group_code":"NB"}', 'authenticated', 'authenticated');
  raise exception 'TEST 1 FAILED: gmail address was accepted';
exception when others then
  if sqlerrm not like '%COLLEGE_EMAIL_ONLY%' then raise; end if;
end $$;

-- Act as learner A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

-- 2. A pending learner cannot save practice.
do $$ begin
  insert into public.attempts (user_id, module, question_id, lesson, part, score, max_score)
  values ('00000000-0000-0000-0000-00000000000a', 'csh', 'csh.1.A1', 1, 'A', 1, 1);
  raise exception 'TEST 2 FAILED: pending learner saved an attempt';
exception when insufficient_privilege then null; end $$;

-- 3. A learner cannot approve themselves.
do $$ begin
  update public.enrolments set status = 'approved' where user_id = auth.uid();
  if exists (select 1 from public.enrolments where user_id = auth.uid() and status = 'approved') then
    raise exception 'TEST 3 FAILED: learner approved themselves';
  end if;
exception when raise_exception then
  if sqlerrm like 'TEST 3%' then raise; end if;
end $$;

-- 4. A learner cannot make themselves admin.
do $$ begin
  update public.profiles set is_admin = true where id = auth.uid();
  raise exception 'TEST 4 FAILED: learner became admin';
exception when raise_exception then
  if sqlerrm like 'TEST 4%' then raise; end if;
end $$;

-- Admin approves A and B.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","role":"authenticated"}', true);
update public.enrolments set status = 'approved' where module = 'csh';

-- B saves an attempt.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
insert into public.attempts (user_id, module, question_id, lesson, part, score, max_score)
values ('00000000-0000-0000-0000-00000000000b', 'csh', 'csh.1.A1', 1, 'A', 1, 1);

-- 5. Learner A cannot read learner B's data.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
do $$ begin
  if exists (select 1 from public.attempts where user_id = '00000000-0000-0000-0000-00000000000b') then raise exception 'TEST 5 FAILED: A read B''s attempts'; end if;
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000b') then raise exception 'TEST 5 FAILED: A read B''s profile'; end if;
end $$;

-- 6. Once approved, A can save practice.
insert into public.attempts (user_id, module, question_id, lesson, part, score, max_score)
values ('00000000-0000-0000-0000-00000000000a', 'csh', 'csh.1.A1', 1, 'A', 1, 1);

-- 8. A can start a practice exam and submit it (needs 0003).
insert into public.papers (user_id, module, kind, answers)
values ('00000000-0000-0000-0000-00000000000a', 'csh', 'full', '{"paper":"p1","text":{}}');
update public.papers set score = 3, max_score = 30, submitted_at = now() where user_id = auth.uid();
do $$ begin
  if not exists (select 1 from public.papers where user_id = auth.uid() and submitted_at is not null) then
    raise exception 'TEST 8 FAILED: learner could not submit their paper';
  end if;
end $$;

-- 9. A submitted paper is locked: A cannot change the score afterwards, or write the lecturer's comment.
update public.papers set score = 30 where user_id = auth.uid();
do $$ begin
  if exists (select 1 from public.papers where user_id = auth.uid() and score = 30) then raise exception 'TEST 9 FAILED: learner changed a submitted paper'; end if;
end $$;
do $$ begin
  insert into public.papers (user_id, module, kind, admin_comment) values ('00000000-0000-0000-0000-00000000000a', 'csh', 'full', 'Great!');
  raise exception 'TEST 9 FAILED: learner wrote an admin comment';
exception when raise_exception then
  if sqlerrm like 'TEST 9%' then raise; end if;
end $$;

-- 10. A cannot submit a paper as learner B.
do $$ begin
  insert into public.papers (user_id, module, kind) values ('00000000-0000-0000-0000-00000000000b', 'csh', 'full');
  raise exception 'TEST 10 FAILED: A saved a paper as B';
exception when insufficient_privilege then null; end $$;

-- 7. Anonymous visitors get nothing.
reset role;
set local role anon;
do $$ begin
  perform 1 from public.profiles limit 1;
  raise exception 'TEST 7 FAILED: anon read profiles';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform 1 from public.attempts limit 1;
  raise exception 'TEST 7 FAILED: anon read attempts';
exception when insufficient_privilege then null; end $$;

reset role;
select 'ALL RLS TESTS PASSED' as result;
rollback;
