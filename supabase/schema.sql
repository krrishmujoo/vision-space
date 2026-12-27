-- Planned cloud schema for the next phase.
-- Do not run until a Supabase project has been created and row-level security reviewed.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.vision_sections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subtitle text,
  body text,
  category text,
  theme text not null default 'light' check (theme in ('light','dark')),
  image_path text,
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text,
  note text,
  status text not null default 'direction',
  target_date date,
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text,
  memory_type text not null default 'reflection',
  source_type text not null default 'manual',
  source_reference text,
  occurred_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table if not exists public.agent_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  memory_key text not null,
  memory_value jsonb not null,
  source_type text not null,
  source_reference text,
  confidence numeric check (confidence >= 0 and confidence <= 1),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, memory_key)
);

create table if not exists public.suggested_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  summary text,
  evidence jsonb not null default '[]'::jsonb,
  confidence numeric check (confidence >= 0 and confidence <= 1),
  review_status text not null default 'pending' check (review_status in ('pending','approved','edited','dismissed')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.source_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  scopes text[] not null default '{}',
  status text not null default 'pending',
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

alter table public.profiles enable row level security;
alter table public.vision_sections enable row level security;
alter table public.goals enable row level security;
alter table public.memories enable row level security;
alter table public.agent_memories enable row level security;
alter table public.source_connections enable row level security;
alter table public.suggested_achievements enable row level security;

create policy "profiles are private to their owner" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "sections are private to their owner" on public.vision_sections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "goals are private to their owner" on public.goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "memories are private to their owner" on public.memories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "agent memories are private to their owner" on public.agent_memories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "connections are private to their owner" on public.source_connections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "suggestions are private to their owner" on public.suggested_achievements
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- Optional manual workspace snapshots. One JSON snapshot per authenticated user.
create table if not exists public.user_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.user_workspaces enable row level security;
drop policy if exists "workspace snapshots are private to their owner" on public.user_workspaces;
create policy "workspace snapshots are private to their owner" on public.user_workspaces
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Metadata only; binary files remain in browser IndexedDB in v0.3.
create table if not exists public.media_assets (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  collection_name text not null default 'Unsorted',
  caption text,
  object_key text,
  created_at timestamptz not null default now()
);
alter table public.media_assets enable row level security;
drop policy if exists "media metadata is private to their owner" on public.media_assets;
create policy "media metadata is private to their owner" on public.media_assets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
