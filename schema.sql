-- ============================================================================
-- TradeBay — Complete Self-Contained Supabase Schema (English Only)
-- Paste this entire file into Supabase SQL Editor and click "Run".
-- ============================================================================

-- Enable required extensions
create extension if not exists pgcrypto;

-- Reset TradeBay tables cleanly so existing conflicting schemas do not block setup
drop table if exists
  public.journal_entries,
  public.paper_trades,
  public.chat_messages,
  public.verification_requests,
  public.section_comments,
  public.exam_results,
  public.lesson_progress,
  public.profiles
cascade;

-- 1. Profiles / Users table (stores all user details, PIN, stage progress, verification)
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  email text unique not null,
  password_plain text not null,
  pin_code text not null check (pin_code ~ '^[0-9]{6}$'),
  birth_year integer not null check (birth_year <= 2015),
  avatar_url text default '',
  is_verified boolean not null default false,
  is_admin boolean not null default false,
  terms_accepted boolean not null default false,
  pin_lock_enabled boolean not null default false,
  selected_theme text not null default 'obsidian',
  current_module integer not null default 1,
  current_lesson integer not null default 1,
  tasks_completed integer not null default 0,
  tasks_correct integer not null default 0,
  unlocked_exams integer[] not null default '{}',
  paper_balance numeric not null default 10000,
  banned_until timestamptz,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Lesson & Task Progress
create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  module_id integer not null,
  lesson_id integer not null,
  tasks_answered integer not null default 0,
  tasks_correct integer not null default 0,
  passed boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, module_id, lesson_id)
);

-- 3. Exam Results & Grades (E, D, C, B, B*, A, A*)
create table if not exists public.exam_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  exam_key text not null,
  exam_title text not null,
  score integer not null,
  total_questions integer not null,
  grade text not null,
  duration_seconds integer not null default 0,
  taken_at timestamptz not null default now()
);

-- 4. Section Comments (with reactions)
create table if not exists public.section_comments (
  id uuid primary key default gen_random_uuid(),
  section_key text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  username text not null,
  avatar_url text default '',
  is_verified boolean not null default false,
  content text not null,
  reactions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 5. Verification Requests (screenshots cleared upon approval)
create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  username text not null,
  instagram_handle text not null,
  screenshot_data text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- 6. Community Chat Messages (auto-pruned after 2 days from DB; archived in localStorage)
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  username text not null,
  avatar_url text default '',
  is_verified boolean not null default false,
  content text not null,
  reactions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 7. Paper Trading Positions & History
create table if not exists public.paper_trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  symbol text not null,
  side text not null check (side in ('BUY', 'SELL')),
  amount numeric not null,
  leverage integer not null default 1,
  entry_price numeric not null,
  exit_price numeric,
  pnl numeric not null default 0,
  status text not null default 'open' check (status in ('open', 'closed')),
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

-- 8. Trading Journal Entries
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  pair text not null,
  setup text not null,
  outcome text not null check (outcome in ('Win', 'Loss', 'Breakeven')),
  rr_ratio text not null,
  notes text not null,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Helper Function: Prune chat messages older than 2 days from Supabase
-- ============================================================================
create or replace function public.prune_old_chat_messages()
returns integer
language plpgsql
security definer
as $$
declare
  deleted_count integer;
begin
  delete from public.chat_messages
  where created_at < now() - interval '2 days';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

-- ============================================================================
-- Helper Function: Approve verification & delete screenshot from database
-- ============================================================================
create or replace function public.approve_verification_request(req_id uuid, reviewer text)
returns void
language plpgsql
security definer
as $$
declare
  target_user uuid;
begin
  select user_id into target_user
  from public.verification_requests
  where id = req_id;

  if target_user is not null then
    update public.profiles
    set is_verified = true, updated_at = now()
    where id = target_user;

    update public.verification_requests
    set status = 'approved',
        screenshot_data = null,
        reviewed_by = reviewer,
        reviewed_at = now()
    where id = req_id;

    update public.section_comments
    set is_verified = true
    where user_id = target_user;

    update public.chat_messages
    set is_verified = true
    where user_id = target_user;
  end if;
end;
$$;

-- ============================================================================
-- Row Level Security (Open client policies for instant plug-and-play setup)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.exam_results enable row level security;
alter table public.section_comments enable row level security;
alter table public.verification_requests enable row level security;
alter table public.chat_messages enable row level security;
alter table public.paper_trades enable row level security;
alter table public.journal_entries enable row level security;

drop policy if exists "Allow all profiles" on public.profiles;
create policy "Allow all profiles" on public.profiles for all using (true) with check (true);

drop policy if exists "Allow all lesson_progress" on public.lesson_progress;
create policy "Allow all lesson_progress" on public.lesson_progress for all using (true) with check (true);

drop policy if exists "Allow all exam_results" on public.exam_results;
create policy "Allow all exam_results" on public.exam_results for all using (true) with check (true);

drop policy if exists "Allow all section_comments" on public.section_comments;
create policy "Allow all section_comments" on public.section_comments for all using (true) with check (true);

drop policy if exists "Allow all verification_requests" on public.verification_requests;
create policy "Allow all verification_requests" on public.verification_requests for all using (true) with check (true);

drop policy if exists "Allow all chat_messages" on public.chat_messages;
create policy "Allow all chat_messages" on public.chat_messages for all using (true) with check (true);

drop policy if exists "Allow all paper_trades" on public.paper_trades;
create policy "Allow all paper_trades" on public.paper_trades for all using (true) with check (true);

drop policy if exists "Allow all journal_entries" on public.journal_entries;
create policy "Allow all journal_entries" on public.journal_entries for all using (true) with check (true);

-- ============================================================================
-- Seed Official Moderator Account: Raul Bayram
-- ============================================================================
insert into public.profiles (
  username,
  email,
  password_plain,
  pin_code,
  birth_year,
  avatar_url,
  is_verified,
  is_admin,
  terms_accepted
) values (
  'Raul Bayram',
  'raul.bayram@tradebay.app',
  'brbr100500bayramli100',
  '100500',
  2000,
  'RB',
  true,
  true,
  true
)
on conflict (username) do update
set password_plain = excluded.password_plain,
    is_verified = true,
    is_admin = true;
