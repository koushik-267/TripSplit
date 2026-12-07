-- TripSplit Database Schema for Supabase (PostgreSQL)
-- Run this in your Supabase Dashboard -> SQL Editor

-- 1. User Profiles (synced with Supabase Auth OAuth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  name text not null,
  initials text not null,
  avatar_url text,
  color text not null default '#F26A4F',
  preferred_currency text not null default 'INR',
  travel_style text default 'Culture, local food & scenic views',
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- 2. Trips (versioned collaborative trip documents)
create table if not exists public.trips (
  id text primary key,
  code text unique not null,
  version integer not null default 1,
  data jsonb not null,
  owner_id uuid references auth.users(id) on delete set null,
  member_auth_ids text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create index if not exists idx_trips_code on public.trips (code);
create index if not exists idx_trips_member_auth_ids on public.trips using gin (member_auth_ids);

alter table public.trips enable row level security;

-- Allow reading trips (for shareable invite links & demo evaluation)
-- Note: Server-side Next.js API routes use SUPABASE_SERVICE_ROLE_KEY for validated writes.
create policy "Public read access for shared trips"
  on public.trips for select
  using (true);

create policy "Authenticated users can insert trips"
  on public.trips for insert
  with check (auth.role() = 'authenticated' or id = 'demo-rajasthan');

create policy "Trip members can update trips"
  on public.trips for update
  using (
    auth.uid() = owner_id
    or auth.uid()::text = any(member_auth_ids)
    or id = 'demo-rajasthan'
  );

-- 3. Enable Supabase Realtime for live multi-user sync
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'trips'
  ) then
    alter publication supabase_realtime add table public.trips;
  end if;
end $$;
