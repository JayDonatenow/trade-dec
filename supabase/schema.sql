-- Trade Desk accounts: run this once in Supabase → SQL Editor → New query → Run.
-- Safe to run again: it only creates what is missing and resets the access rules.

-- One row per person: name and goal.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 40),
  goal numeric not null default 1000 check (goal > 0 and goal < 1000000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Saved progress: the practice account and School progress, one row each per person.
create table if not exists public.user_docs (
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (name in ('practice', 'school')),
  data jsonb not null check (pg_column_size(data) < 500000),
  updated_at timestamptz not null default now(),
  primary key (user_id, name)
);

-- Row level security: every person can only ever see and change their own rows.
alter table public.profiles enable row level security;
alter table public.user_docs enable row level security;

drop policy if exists "profiles: read own" on public.profiles;
drop policy if exists "profiles: add own" on public.profiles;
drop policy if exists "profiles: change own" on public.profiles;
drop policy if exists "profiles: delete own" on public.profiles;
create policy "profiles: read own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: add own" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles: change own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "profiles: delete own" on public.profiles for delete to authenticated using ((select auth.uid()) = id);

drop policy if exists "docs: read own" on public.user_docs;
drop policy if exists "docs: add own" on public.user_docs;
drop policy if exists "docs: change own" on public.user_docs;
drop policy if exists "docs: delete own" on public.user_docs;
create policy "docs: read own" on public.user_docs for select to authenticated using ((select auth.uid()) = user_id);
create policy "docs: add own" on public.user_docs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "docs: change own" on public.user_docs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "docs: delete own" on public.user_docs for delete to authenticated using ((select auth.uid()) = user_id);

-- Nobody signed out can read anything.
revoke all on public.profiles, public.user_docs from anon;
grant select, insert, update, delete on public.profiles, public.user_docs to authenticated;
