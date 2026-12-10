-- BIFE Exam Practice: initial schema (adapted from Study IELTS 0001 + 0003).
-- Run once in Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to re-run: every object is created with "if not exists" / "or replace".

create extension if not exists pgcrypto with schema extensions;

------------------------------------------------------------------------------
-- Staff emails that may sign up without a @wicklowvec.ie address or a group.
-- Abhi adds his staff email here (see supabase/SETUP.md, step 3).
------------------------------------------------------------------------------
create table if not exists public.admin_emails (
  email text primary key check (email = lower(trim(email)))
);
alter table public.admin_emails enable row level security; -- no policies: nobody reads it through the API

------------------------------------------------------------------------------
-- Profiles: one row per learner, created from the sign-up form.
------------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  first_name  text not null default '',
  last_name   text not null default '',
  group_code  text check (group_code in ('NA', 'NB', 'NC')),
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- College email only, enforced in the database (not just the form).
-- Runs on auth.users so it also covers a later change of email.
create or replace function public.check_college_email()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_email text := lower(trim(new.email));
begin
  if v_email like '%@wicklowvec.ie' then return new; end if;
  if exists (select 1 from public.admin_emails where email = v_email) then return new; end if;
  raise exception 'COLLEGE_EMAIL_ONLY: use your college email ending in @wicklowvec.ie';
end $$;

drop trigger if exists check_college_email on auth.users;
create trigger check_college_email
  before insert or update of email on auth.users
  for each row execute function public.check_college_email();

-- Creates the profile and the module requests from the sign-up form's metadata.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(new.email));
  v_staff boolean := exists (select 1 from public.admin_emails where email = v_email);
  v_first text := trim(coalesce(new.raw_user_meta_data ->> 'first_name', ''));
  v_last  text := trim(coalesce(new.raw_user_meta_data ->> 'last_name', ''));
  v_group text := upper(trim(coalesce(new.raw_user_meta_data ->> 'group_code', '')));
  v_mod   text;
begin
  if not v_staff then
    if v_first = '' or v_last = '' then raise exception 'NAME_REQUIRED: enter your first and last name'; end if;
    if v_group not in ('NA', 'NB', 'NC') then raise exception 'GROUP_REQUIRED: choose your group'; end if;
  end if;
  insert into public.profiles (id, email, first_name, last_name, group_code)
  values (new.id, v_email, left(v_first, 60), left(v_last, 60), nullif(v_group, ''))
  on conflict (id) do nothing;
  -- Module requests ticked on the form start as pending.
  if jsonb_typeof(new.raw_user_meta_data -> 'modules') = 'array' then
    for v_mod in select jsonb_array_elements_text(new.raw_user_meta_data -> 'modules') loop
      if v_mod in ('csh', 'ni', 'ita') then
        insert into public.enrolments (user_id, module) values (new.id, v_mod) on conflict do nothing;
      end if;
    end loop;
  end if;
  return new;
end $$;

-- Helpers used by policies. security definer so they can read without recursion.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- Learners may correct their own name and group, never their email or admin flag.
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.is_admin is distinct from old.is_admin
       or new.email is distinct from old.email
       or new.id is distinct from old.id
       or new.created_at is distinct from old.created_at then
      raise exception 'Only the admin can change that';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

alter table public.profiles enable row level security;

drop policy if exists "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles: update own or admin" on public.profiles;
create policy "profiles: update own or admin" on public.profiles
  for update to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles: admin delete" on public.profiles;
create policy "profiles: admin delete" on public.profiles
  for delete to authenticated using (public.is_admin());

------------------------------------------------------------------------------
-- Enrolments: a learner asks to join a module; Abhi approves or rejects.
------------------------------------------------------------------------------
create table if not exists public.enrolments (
  user_id      uuid not null references public.profiles (id) on delete cascade,
  module       text not null check (module in ('csh', 'ni', 'ita')),
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  decided_at   timestamptz,
  primary key (user_id, module)
);

-- Created after enrolments exists (handle_new_user inserts into it).
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_enrolled(p_module text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.enrolments where user_id = auth.uid() and module = p_module and status = 'approved')
$$;

-- Learners only ever create their own pending request; only the admin decides.
create or replace function public.protect_enrolment()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.status := 'pending';
      new.decided_at := null;
      new.requested_at := now();
    else
      raise exception 'Only the admin can approve or reject a module request';
    end if;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.decided_at := case when new.status = 'pending' then null else now() end;
  end if;
  return new;
end $$;

drop trigger if exists protect_enrolment on public.enrolments;
create trigger protect_enrolment
  before insert or update on public.enrolments
  for each row execute function public.protect_enrolment();

alter table public.enrolments enable row level security;

drop policy if exists "enrolments: read own or admin" on public.enrolments;
create policy "enrolments: read own or admin" on public.enrolments
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "enrolments: request own" on public.enrolments;
create policy "enrolments: request own" on public.enrolments
  for insert to authenticated with check (user_id = auth.uid() or public.is_admin());
drop policy if exists "enrolments: admin decides" on public.enrolments;
create policy "enrolments: admin decides" on public.enrolments
  for update to authenticated using (public.is_admin());
drop policy if exists "enrolments: admin delete" on public.enrolments;
create policy "enrolments: admin delete" on public.enrolments
  for delete to authenticated using (public.is_admin());

------------------------------------------------------------------------------
-- Practice results. Learners read/write their own rows, only for approved modules.
------------------------------------------------------------------------------
create table if not exists public.attempts (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  module       text not null check (module in ('csh', 'ni', 'ita')),
  question_id  text not null,
  lesson       int not null,
  part         text not null check (part in ('A', 'B', 'M')), -- M = Mixed: all lessons
  round        int not null default 1 check (round >= 1),
  answer       text not null default '' check (length(answer) <= 5000),
  ticks        jsonb not null default '[]'::jsonb,
  score        int not null check (score >= 0),
  max_score    int not null check (max_score >= 0),
  hints_used   int not null default 0 check (hints_used >= 0),
  shown_answer boolean not null default false,
  created_at   timestamptz not null default now(),
  check (score <= max_score)
);
create index if not exists attempts_user_module on public.attempts (user_id, module, lesson, part, round);
create index if not exists attempts_module_question on public.attempts (module, question_id);

create table if not exists public.papers (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  module        text not null check (module in ('csh', 'ni', 'ita')),
  kind          text not null check (kind in ('full', 'half')),
  answers       jsonb not null default '{}'::jsonb,
  ticks         jsonb not null default '{}'::jsonb,
  score         int,
  max_score     int,
  started_at    timestamptz not null default now(),
  submitted_at  timestamptz,
  admin_comment text not null default ''
);
create index if not exists papers_user_module on public.papers (user_id, module);

-- Learners can't write the admin's comment.
create or replace function public.protect_paper_comment()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if (tg_op = 'INSERT' and new.admin_comment <> '')
       or (tg_op = 'UPDATE' and new.admin_comment is distinct from old.admin_comment) then
      raise exception 'Only the admin can comment on a paper';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists protect_paper_comment on public.papers;
create trigger protect_paper_comment
  before insert or update on public.papers
  for each row execute function public.protect_paper_comment();

do $$
declare t text;
begin
  foreach t in array array['attempts', 'papers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s: read own or admin" on public.%I', t, t);
    execute format('create policy "%s: read own or admin" on public.%I for select to authenticated using ((user_id = auth.uid() and public.is_enrolled(module)) or public.is_admin())', t, t);
    execute format('drop policy if exists "%s: insert own" on public.%I', t, t);
    execute format('create policy "%s: insert own" on public.%I for insert to authenticated with check (user_id = auth.uid() and public.is_enrolled(module))', t, t);
    execute format('drop policy if exists "%s: admin delete" on public.%I', t, t);
    execute format('create policy "%s: admin delete" on public.%I for delete to authenticated using (public.is_admin())', t, t);
  end loop;
end $$;

-- Attempts are never edited after saving (one answer per question per round).
-- Papers: the learner edits their own until submitted; the admin can add a comment.
drop policy if exists "papers: update own unsubmitted or admin" on public.papers;
create policy "papers: update own unsubmitted or admin" on public.papers
  for update to authenticated using ((user_id = auth.uid() and public.is_enrolled(module) and submitted_at is null) or public.is_admin());

------------------------------------------------------------------------------
-- Password resets (copied from Study IELTS 0003): a learner asks, the admin sets a new password.
------------------------------------------------------------------------------
create table if not exists public.password_reset_requests (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  email       text not null,
  status      text not null default 'pending' check (status in ('pending', 'done', 'dismissed')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists password_reset_requests_pending on public.password_reset_requests (status, created_at);

alter table public.password_reset_requests enable row level security;
drop policy if exists "reset requests: admin read" on public.password_reset_requests;
create policy "reset requests: admin read" on public.password_reset_requests for select to authenticated using (public.is_admin());
drop policy if exists "reset requests: admin update" on public.password_reset_requests;
create policy "reset requests: admin update" on public.password_reset_requests for update to authenticated using (public.is_admin());

-- Called from "Forgot password?" (logged out). Never reveals whether the email exists.
create or replace function public.request_password_reset(p_email text)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_email text;
begin
  select id, email into v_id, v_email from public.profiles where lower(email) = lower(trim(p_email)) limit 1;
  if v_id is null then return; end if;
  if exists (select 1 from public.password_reset_requests where user_id = v_id and status = 'pending') then return; end if;
  insert into public.password_reset_requests (user_id, email) values (v_id, v_email);
end $$;

-- Admin only: set a learner's password directly and close their pending request.
create or replace function public.admin_set_password(p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'Only the admin can reset passwords'; end if;
  if p_password is null or length(p_password) < 8 then raise exception 'The password must be at least 8 characters'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now()
   where id = p_user;
  if not found then raise exception 'User not found'; end if;
  update public.password_reset_requests set status = 'done', resolved_at = now()
   where user_id = p_user and status = 'pending';
end $$;

-- Admin only: remove a learner and all their data (cascades from auth.users).
create or replace function public.admin_delete_learner(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only the admin can remove learners'; end if;
  if p_user = auth.uid() then raise exception 'You cannot remove your own account here'; end if;
  delete from auth.users where id = p_user;
end $$;
