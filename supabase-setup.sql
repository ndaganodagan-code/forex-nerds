-- =====================================================================
-- FOREX NERDS BY NOTORIETY — MEMBER ACCOUNTS DATABASE
-- ---------------------------------------------------------------------
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- It is safe to run again (it won't duplicate anything).
--
-- Creates:
--   profiles          one row per member (name, plan, Pro expiry, admin flag)
--   academy_progress  which Academy modules each member has completed
-- Security:
--   Members can only see and edit their OWN name/country and progress.
--   Members can NEVER change their own plan or make themselves admin.
--   Only admins can list members and upgrade/downgrade plans.
-- =====================================================================

-- ---------- Tables ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text,
  country     text,
  plan        text not null default 'free' check (plan in ('free', 'pro')),
  pro_until   timestamptz,
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now(),
  last_seen   timestamptz
);

create table if not exists public.academy_progress (
  user_id      uuid not null references auth.users (id) on delete cascade,
  module_id    text not null check (char_length(module_id) <= 20),
  completed_at timestamptz not null default now(),
  primary key (user_id, module_id)
);

-- ---------- Helper: is the current user an admin? ----------
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- ---------- New sign-ups get a profile automatically ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, country)
  values (
    new.id,
    new.email,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80),
    left(coalesce(new.raw_user_meta_data ->> 'country', ''), 60)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Row level security ----------
alter table public.profiles enable row level security;
alter table public.academy_progress enable row level security;

drop policy if exists "read own profile or admin" on public.profiles;
create policy "read own profile or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- Members may only change these columns on their own row (never plan / admin)
revoke update on public.profiles from authenticated, anon;
grant update (full_name, country, last_seen) on public.profiles to authenticated;

drop policy if exists "read own progress or admin" on public.academy_progress;
create policy "read own progress or admin" on public.academy_progress
  for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists "add own progress" on public.academy_progress;
create policy "add own progress" on public.academy_progress
  for insert with check (user_id = auth.uid());

drop policy if exists "remove own progress" on public.academy_progress;
create policy "remove own progress" on public.academy_progress
  for delete using (user_id = auth.uid());

-- ---------- Admin: change a member's plan ----------
-- days = 7, 30, 90… (null = no expiry). plan 'free' clears the expiry.
create or replace function public.admin_set_plan(target uuid, new_plan text, days integer default 30)
returns public.profiles
language plpgsql security definer set search_path = public
as $$
declare result public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Only admins can change plans';
  end if;
  if new_plan not in ('free', 'pro') then
    raise exception 'Plan must be free or pro';
  end if;

  update public.profiles
     set plan = new_plan,
         pro_until = case
           when new_plan = 'free' then null
           when days is null then null
           -- extend from the current expiry if they're still Pro, otherwise from now
           else greatest(coalesce(pro_until, now()), now()) + make_interval(days => days)
         end
   where id = target
   returning * into result;

  return result;
end;
$$;

-- ---------- Admin: list members with their Academy progress ----------
create or replace function public.admin_members()
returns table (
  id uuid, email text, full_name text, country text, plan text,
  pro_until timestamptz, is_admin boolean, created_at timestamptz,
  last_seen timestamptz, modules_done integer, modules text[]
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can list members';
  end if;
  return query
    select p.id, p.email, p.full_name, p.country, p.plan, p.pro_until, p.is_admin,
           p.created_at, p.last_seen,
           count(a.module_id)::integer,
           coalesce(array_agg(a.module_id order by a.module_id) filter (where a.module_id is not null), '{}')
      from public.profiles p
      left join public.academy_progress a on a.user_id = p.id
     group by p.id
     order by p.created_at desc;
end;
$$;

revoke execute on function public.admin_set_plan(uuid, text, integer) from anon;
revoke execute on function public.admin_members() from anon;

-- =====================================================================
-- LAST STEP — make yourself the admin.
-- 1) Sign up on your website first (account.html).
-- 2) Put YOUR email below, remove the two dashes at the start of the
--    line, and run just that line.
-- =====================================================================
-- update public.profiles set is_admin = true where email = 'your@email.com';
