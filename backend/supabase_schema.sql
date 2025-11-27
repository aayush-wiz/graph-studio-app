-- Graph Studio schema for Supabase
-- Safe to run repeatedly; drops & recreates tables/policies.

-- Enable required extensions
create extension if not exists "pgcrypto";

-- Helper to keep updated_at fresh
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at := timezone('utc', now());
  return new;
end;
$$ language plpgsql;

-- Drop policies and tables if they exist
do $$
begin
  if to_regclass('public.graphs') is not null then
    drop table public.graphs cascade;
  end if;
  if to_regclass('public.animation_presets') is not null then
    drop table public.animation_presets cascade;
  end if;
  if to_regclass('public.sessions') is not null then
    drop table public.sessions cascade;
  end if;
  if to_regclass('public.graph_chat_messages') is not null then
    drop table public.graph_chat_messages cascade;
  end if;
  if to_regclass('public.graph_chat_sessions') is not null then
    drop table public.graph_chat_sessions cascade;
  end if;
  if to_regclass('public.graph_project_snapshots') is not null then
    drop table public.graph_project_snapshots cascade;
  end if;
  if to_regclass('public.graph_projects') is not null then
    drop table public.graph_projects cascade;
  end if;
end $$;

-- graphs table
create table public.graphs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  chart_type text not null,
  model text not null,
  prompt text not null,
  payload jsonb not null,
  animation_config jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger graphs_set_updated_at
before update on public.graphs
for each row execute function public.set_updated_at();

create index graphs_user_updated_idx on public.graphs (user_id, updated_at desc);

alter table public.graphs enable row level security;

create policy "Users can manage their own graphs"
  on public.graphs
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- animation_presets table
create table public.animation_presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  description text not null,
  category text not null,
  properties jsonb not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger animation_presets_set_updated_at
before update on public.animation_presets
for each row execute function public.set_updated_at();

create index animation_presets_user_idx on public.animation_presets (user_id);

alter table public.animation_presets enable row level security;

create policy "Anyone can read shared presets"
  on public.animation_presets
  for select
  using (user_id is null or auth.uid() = user_id);

create policy "Users manage their presets"
  on public.animation_presets
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- projects table stores the current state of the canvas
create table public.graph_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  cover_graph_id uuid references public.graphs(id) on delete set null,
  canvas jsonb not null default '{}'::jsonb,
  metadata jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger graph_projects_set_updated_at
before update on public.graph_projects
for each row execute function public.set_updated_at();

create index graph_projects_user_updated_idx on public.graph_projects (user_id, updated_at desc);

alter table public.graph_projects enable row level security;

create policy "Users manage their projects"
  on public.graph_projects
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- snapshots capture every canvas change for replay/history
create table public.graph_project_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.graph_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  payload jsonb not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index graph_project_snapshots_project_idx on public.graph_project_snapshots (project_id, created_at desc);

alter table public.graph_project_snapshots enable row level security;

create policy "Owners can read project snapshots"
  on public.graph_project_snapshots
  for select
  using (exists (
    select 1
    from public.graph_projects p
    where p.id = project_id and p.user_id = auth.uid()
  ));

create policy "Owners can insert project snapshots"
  on public.graph_project_snapshots
  for insert
  with check (exists (
    select 1
    from public.graph_projects p
    where p.id = project_id and p.user_id = auth.uid()
  ));

-- conversational sessions are scoped to a project
create table public.graph_chat_sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.graph_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  metadata jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger graph_chat_sessions_set_updated_at
before update on public.graph_chat_sessions
for each row execute function public.set_updated_at();

create index graph_chat_sessions_project_idx on public.graph_chat_sessions (project_id, updated_at desc);

alter table public.graph_chat_sessions enable row level security;

create policy "Owners manage their chat sessions"
  on public.graph_chat_sessions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- chat messages belong to a chat session
create table public.graph_chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.graph_chat_sessions(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  attachments jsonb,
  metadata jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index graph_chat_messages_session_idx on public.graph_chat_messages (session_id, created_at asc);

alter table public.graph_chat_messages enable row level security;

create policy "Owners can read session messages"
  on public.graph_chat_messages
  for select
  using (exists (
    select 1
    from public.graph_chat_sessions s
    where s.id = session_id and s.user_id = auth.uid()
  ));

create policy "Owners can insert session messages"
  on public.graph_chat_messages
  for insert
  with check (exists (
    select 1
    from public.graph_chat_sessions s
    where s.id = session_id and s.user_id = auth.uid()
  ));

-- sessions table
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  model text,
  operation text not null,
  prompt text,
  graph_id uuid references public.graphs(id) on delete set null,
  metadata jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index sessions_user_created_idx on public.sessions (user_id, created_at desc);

alter table public.sessions enable row level security;

create policy "Users can view their own session events"
  on public.sessions
  for select
  using (auth.uid() = user_id);

create policy "Backend can insert session events"
  on public.sessions
  for insert
  with check (auth.uid() = user_id);

