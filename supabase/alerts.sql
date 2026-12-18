-- Trade Desk alerts: run this once in Supabase → SQL Editor → New query → Run.
-- Safe to run again. Run supabase/schema.sql first if you haven't.

-- Your alerts. Each person can only see and change their own.
create table if not exists public.alerts (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_id text not null check (product_id ~ '^[A-Z0-9]{1,15}-USD$'),
  kind text not null check (kind in ('above', 'below', 'up', 'down')),
  value numeric not null check (value > 0 and value < 1000000000000),
  qty numeric check (qty is null or (qty > 0 and qty < 1000000000000000)),   -- "I'm up/down $X": how much you held when you set it
  cost numeric check (cost is null or (cost >= 0 and cost < 1000000000000)), -- ...and what it cost you
  fee numeric check (fee is null or (fee >= 0 and fee < 0.1)),              -- Coinbase's estimated fee rate then
  note text check (char_length(note) <= 80),
  active boolean not null default true,
  fired_at timestamptz,
  fired_price numeric,
  created_at timestamptz not null default now(),
  check (kind in ('above', 'below') or (qty is not null and cost is not null))
);
create index if not exists alerts_active on public.alerts (active) where active;
create index if not exists alerts_user on public.alerts (user_id);

-- At most 50 alerts each.
create or replace function public.alerts_limit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.alerts where user_id = new.user_id) >= 50 then
    raise exception 'You can have up to 50 alerts. Delete some first.';
  end if;
  return new;
end $$;
drop trigger if exists alerts_limit on public.alerts;
create trigger alerts_limit before insert on public.alerts for each row execute function public.alerts_limit();

alter table public.alerts enable row level security;
drop policy if exists "alerts: read own" on public.alerts;
drop policy if exists "alerts: add own" on public.alerts;
drop policy if exists "alerts: change own" on public.alerts;
drop policy if exists "alerts: delete own" on public.alerts;
create policy "alerts: read own" on public.alerts for select to authenticated using ((select auth.uid()) = user_id);
create policy "alerts: add own" on public.alerts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "alerts: change own" on public.alerts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "alerts: delete own" on public.alerts for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.alerts from anon;
grant select, insert, update, delete on public.alerts to authenticated;

-- Devices that get notifications. Only the alerts function reads or writes these (no access from the site).
create table if not exists public.push_subs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) < 1000),
  p256dh text not null check (char_length(p256dh) < 200),
  auth text not null check (char_length(auth) < 100),
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon, authenticated;

-- The alerts function's own settings (its notification signing key, made automatically). No access from the site.
create table if not exists public.app_secrets (
  name text primary key,
  value text not null
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

-- Check alerts once a minute.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule(jobid) from cron.job where jobname = 'trade-desk-alerts';
select cron.schedule(
  'trade-desk-alerts',
  '* * * * *',
  $$ select net.http_post(
       url := 'https://bbpsribfbuxfppyoxhnh.supabase.co/functions/v1/alerts',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{"action": "check"}'::jsonb
     ) $$
);
