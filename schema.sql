-- SquadSense — Supabase schema
-- Run this in the Supabase dashboard: SQL Editor > New query > paste > Run.
-- It creates the two tables the app needs, plus row-level security so a user
-- can only ever read or change their own rows. No one can see anyone else's team.

-- Profiles: one row per account. Created when someone signs up.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  mailing_list_opt_in boolean not null default false,
  data_sharing_opt_in boolean not null default false,
  created_at timestamptz not null default now()
);

-- My teams: one saved team per user (user_id is unique).
-- squad is 15 player ids: starters first (11), then the bench (4).
create table if not exists public.my_teams (
  user_id uuid primary key references auth.users (id) on delete cascade,
  squad jsonb not null default '[]'::jsonb,
  bank numeric not null default 0,
  free_transfers integer not null default 1,
  chips jsonb not null default '{"wildcard": true, "freeHit": true, "benchBoost": true, "tripleCaptain": true}'::jsonb,
  captain_id integer,
  vice_captain_id integer,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.my_teams enable row level security;

-- A user can only see and change their own profile and team.
drop policy if exists "Users manage their own profile" on public.profiles;
create policy "Users manage their own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users manage their own team" on public.my_teams;
create policy "Users manage their own team" on public.my_teams
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
