-- Run this in your Supabase SQL Editor
-- Includes base tables + Survey/Offerwall S2S ledger + Daily Streak + Atomic RPCs + RLS hardening

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  password_hash text,
  email text unique,
  google_id text unique,
  avatar_url text,
  balance numeric(10, 2) not null default 0.00,
  videos_watched integer not null default 0,
  watch_seconds integer not null default 0,
  surveys_completed integer not null default 0,
  total_earned numeric(10, 2) not null default 0.00,
  referral_earnings numeric(10, 2) not null default 0.00,
  referred_by uuid references public.users(id) on delete set null,
  referrals_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- Safe migrations if users table already exists
alter table public.users alter column password_hash drop not null;
alter table public.users add column if not exists email text;
alter table public.users add column if not exists google_id text;
alter table public.users add column if not exists avatar_url text;
create unique index if not exists idx_users_email_unique on public.users (email) where email is not null;
create unique index if not exists idx_users_google_id_unique on public.users (google_id) where google_id is not null;
alter table public.users add column if not exists surveys_completed integer not null default 0;
alter table public.users add column if not exists total_earned numeric(10, 2) not null default 0.00;
alter table public.users add column if not exists referral_earnings numeric(10, 2) not null default 0.00;

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.users(id) on delete cascade,
  referred_id uuid not null unique references public.users(id) on delete cascade,
  reward_amount numeric(10, 2) not null default 0.00,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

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

create table if not exists public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  amount numeric(10, 2) not null check (amount >= 50),
  upi_id text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

-- Lower withdrawal minimum constraint if upgrading from old schema (₹1,000 -> ₹50)
alter table public.withdrawals drop constraint if exists withdrawals_amount_check;
alter table public.withdrawals add constraint withdrawals_amount_check check (amount >= 50);

-- Immutable S2S Postback & Reward Ledger
create table if not exists public.offer_transactions (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_tx_id text not null,
  user_id uuid not null references public.users(id) on delete cascade,
  offer_name text not null default 'Paid Survey',
  task_type text not null default 'survey',
  gross_usd numeric(10, 4) not null default 0.0000,
  gross_inr numeric(10, 2) not null default 0.00,
  user_reward_inr numeric(10, 2) not null default 0.00,
  platform_profit_inr numeric(10, 2) not null default 0.00,
  status text not null default 'completed' check (status in ('completed', 'reversed')),
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  unique (provider, external_tx_id)
);

create index if not exists idx_offer_tx_user_created
  on public.offer_transactions (user_id, created_at desc);

create index if not exists idx_offer_tx_created
  on public.offer_transactions (created_at desc);

-- Daily Check-In Streak Table
create table if not exists public.daily_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  claim_date date not null default current_date,
  streak_day integer not null default 1,
  reward_inr numeric(10, 2) not null default 0.50,
  created_at timestamptz not null default now(),
  unique (user_id, claim_date)
);

-- Atomic S2S Survey / Offerwall Credit + 10% Lifetime Referral Commission
create or replace function public.credit_offer_postback(
  p_provider text,
  p_external_tx_id text,
  p_user_id uuid,
  p_offer_name text,
  p_task_type text,
  p_gross_usd numeric,
  p_gross_inr numeric,
  p_user_reward_inr numeric,
  p_platform_profit_inr numeric,
  p_is_reversal boolean default false,
  p_raw_payload jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.offer_transactions%rowtype;
  v_referrer_id uuid;
  v_ref_commission numeric(10, 2);
  v_net_profit numeric(10, 2);
begin
  select * into v_existing
  from public.offer_transactions
  where provider = p_provider and external_tx_id = p_external_tx_id
  for update;

  if p_is_reversal then
    if not found then
      return jsonb_build_object('ok', true, 'action', 'reversal_ignored_missing');
    end if;

    if v_existing.status = 'reversed' then
      return jsonb_build_object('ok', true, 'action', 'already_reversed');
    end if;

    update public.offer_transactions
    set status = 'reversed',
        raw_payload = coalesce(p_raw_payload, raw_payload)
    where id = v_existing.id;

    update public.users
    set balance = greatest(0, balance - v_existing.user_reward_inr),
        surveys_completed = greatest(0, surveys_completed - 1)
    where id = v_existing.user_id;

    return jsonb_build_object('ok', true, 'action', 'reversed', 'deducted', v_existing.user_reward_inr);
  end if;

  if found then
    return jsonb_build_object('ok', true, 'action', 'duplicate_ignored');
  end if;

  select referred_by into v_referrer_id
  from public.users
  where id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'user_not_found');
  end if;

  -- Pay 10% referral commission out of platform gross margin (keeps unit economics positive)
  v_ref_commission := 0.00;
  if v_referrer_id is not null and p_task_type in ('survey', 'offer') and p_user_reward_inr > 0 then
    v_ref_commission := round((p_user_reward_inr * 0.10)::numeric, 2);
    if v_ref_commission > p_platform_profit_inr then
      v_ref_commission := greatest(0, p_platform_profit_inr);
    end if;
  end if;

  v_net_profit := round((p_platform_profit_inr - v_ref_commission)::numeric, 2);

  insert into public.offer_transactions (
    provider, external_tx_id, user_id, offer_name, task_type,
    gross_usd, gross_inr, user_reward_inr, platform_profit_inr, status, raw_payload
  ) values (
    p_provider, p_external_tx_id, p_user_id, coalesce(nullif(p_offer_name, ''), 'Paid Survey'),
    coalesce(nullif(p_task_type, ''), 'survey'),
    p_gross_usd, p_gross_inr, p_user_reward_inr, v_net_profit, 'completed', p_raw_payload
  );

  update public.users
  set balance = round((balance + p_user_reward_inr)::numeric, 2),
      total_earned = round((total_earned + p_user_reward_inr)::numeric, 2),
      surveys_completed = surveys_completed + case when p_task_type in ('survey', 'offer', 'screenout') then 1 else 0 end
  where id = p_user_id;

  if v_referrer_id is not null and v_ref_commission > 0 then
    update public.users
    set balance = round((balance + v_ref_commission)::numeric, 2),
        total_earned = round((total_earned + v_ref_commission)::numeric, 2),
        referral_earnings = round((referral_earnings + v_ref_commission)::numeric, 2)
    where id = v_referrer_id;

    insert into public.offer_transactions (
      provider, external_tx_id, user_id, offer_name, task_type,
      gross_usd, gross_inr, user_reward_inr, platform_profit_inr, status
    ) values (
      'referral',
      p_provider || ':' || p_external_tx_id || ':ref',
      v_referrer_id,
      '10% Friend Commission',
      'referral',
      0, 0, v_ref_commission, 0, 'completed'
    ) on conflict (provider, external_tx_id) do nothing;
  end if;

  return jsonb_build_object(
    'ok', true,
    'action', 'credited',
    'user_reward_inr', p_user_reward_inr,
    'referral_commission_inr', v_ref_commission
  );
end;
$$;

-- Atomic Daily Streak Claim (1 per UTC day)
create or replace function public.claim_daily_streak(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := current_date;
  v_yesterday date := current_date - 1;
  v_prev_streak integer := 0;
  v_new_streak integer := 1;
  v_reward numeric(10, 2);
  v_new_balance numeric(10, 2);
begin
  if exists (select 1 from public.daily_claims where user_id = p_user_id and claim_date = v_today) then
    return jsonb_build_object('ok', false, 'error', 'already_claimed');
  end if;

  select streak_day into v_prev_streak
  from public.daily_claims
  where user_id = p_user_id and claim_date = v_yesterday;

  if found then
    v_new_streak := (v_prev_streak % 7) + 1;
  else
    v_new_streak := 1;
  end if;

  v_reward := case v_new_streak
    when 1 then 0.50
    when 2 then 0.75
    when 3 then 1.00
    when 4 then 1.25
    when 5 then 1.50
    when 6 then 2.00
    else 3.00
  end;

  insert into public.daily_claims (user_id, claim_date, streak_day, reward_inr)
  values (p_user_id, v_today, v_new_streak, v_reward);

  insert into public.offer_transactions (
    provider, external_tx_id, user_id, offer_name, task_type,
    gross_usd, gross_inr, user_reward_inr, platform_profit_inr, status
  ) values (
    'bonus',
    'streak:' || p_user_id::text || ':' || v_today::text,
    p_user_id,
    'Day ' || v_new_streak || ' Check-in Bonus',
    'daily_streak',
    0, 0, v_reward, 0, 'completed'
  ) on conflict (provider, external_tx_id) do nothing;

  update public.users
  set balance = round((balance + v_reward)::numeric, 2),
      total_earned = round((total_earned + v_reward)::numeric, 2)
  where id = p_user_id
  returning balance into v_new_balance;

  return jsonb_build_object(
    'ok', true,
    'streak_day', v_new_streak,
    'reward_inr', v_reward,
    'new_balance', v_new_balance
  );
end;
$$;

-- Atomic UPI Withdrawal Request
create or replace function public.request_upi_withdrawal(
  p_user_id uuid,
  p_upi_id text,
  p_min_amount numeric default 50.00
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance numeric(10, 2);
  v_withdrawal public.withdrawals%rowtype;
begin
  select balance into v_balance
  from public.users
  where id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'user_not_found');
  end if;

  if v_balance < p_min_amount then
    return jsonb_build_object('ok', false, 'error', 'below_minimum', 'balance', v_balance);
  end if;

  update public.users
  set balance = 0.00
  where id = p_user_id;

  insert into public.withdrawals (user_id, amount, upi_id, status)
  values (p_user_id, v_balance, p_upi_id, 'pending')
  returning * into v_withdrawal;

  return jsonb_build_object(
    'ok', true,
    'withdrawal', jsonb_build_object(
      'id', v_withdrawal.id,
      'amount', v_withdrawal.amount,
      'upi_id', v_withdrawal.upi_id,
      'status', v_withdrawal.status,
      'created_at', v_withdrawal.created_at
    ),
    'new_balance', 0
  );
end;
$$;

-- Custom Email OTP Table (hashed OTPs, max 5 attempts, 10-min expiry, single-use)
create table if not exists public.email_otps (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  otp_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_otps_email_created
  on public.email_otps (email, created_at desc);

-- Security Hardening: Lock down tables with RLS so only SUPABASE_SERVICE_ROLE_KEY (server routes) can access them
alter table public.users enable row level security;
alter table public.referrals enable row level security;
alter table public.videos enable row level security;
alter table public.watch_logs enable row level security;
alter table public.withdrawals enable row level security;
alter table public.offer_transactions enable row level security;
alter table public.daily_claims enable row level security;
alter table public.email_otps enable row level security;

revoke all on table public.users from anon, authenticated;
revoke all on table public.referrals from anon, authenticated;
revoke all on table public.videos from anon, authenticated;
revoke all on table public.watch_logs from anon, authenticated;
revoke all on table public.withdrawals from anon, authenticated;
revoke all on table public.offer_transactions from anon, authenticated;
revoke all on table public.daily_claims from anon, authenticated;
revoke all on table public.email_otps from anon, authenticated;
