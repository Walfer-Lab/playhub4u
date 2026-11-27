-- Run this in your Supabase SQL Editor

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  password_hash text not null,
  balance numeric(10, 2) not null default 0.00,
  videos_watched integer not null default 0,
  watch_seconds integer not null default 0,
  referred_by uuid references public.users(id) on delete set null,
  referrals_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.users(id) on delete cascade,
  referred_id uuid not null unique references public.users(id) on delete cascade,
  reward_amount numeric(10, 2) not null default 100.00,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

alter table public.referrals disable row level security;
grant all on table public.referrals to anon, authenticated;

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  embed_url text not null,
  duration_seconds integer not null check (duration_seconds > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.watch_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  watched_seconds integer not null default 0,
  completed boolean not null default false,
  earned_amount numeric(10, 2) not null default 0.00,
  created_at timestamptz not null default now(),
  unique (user_id, video_id)
);

-- Example seed video (replace with your own embed URLs and durations)
-- insert into public.videos (embed_url, duration_seconds)
-- values ('https://www.youtube.com/embed/dQw4w9WgXcQ', 212);

-- Allow server API routes using the publishable key to access these tables
alter table public.users disable row level security;
alter table public.videos disable row level security;
alter table public.watch_logs disable row level security;

grant usage on schema public to anon, authenticated;
grant all on table public.users to anon, authenticated;
grant all on table public.videos to anon, authenticated;
grant all on table public.watch_logs to anon, authenticated;

create table if not exists public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  amount numeric(10, 2) not null check (amount >= 1000),
  upi_id text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

alter table public.withdrawals disable row level security;
grant all on table public.withdrawals to anon, authenticated;
