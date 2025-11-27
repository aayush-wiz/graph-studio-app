-- Migration: add project workspace and chat persistence tables
-- Run after the original supabase_schema.sql has been applied.

begin;

-- Ensure required extension is available (no-op if already installed)
create extension if not exists "pgcrypto";

-------------------------------------------------------------------------------
-- graph_projects -------------------------------------------------------------
-------------------------------------------------------------------------------

create table if not exists public.graph_projects (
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

create index if not exists graph_projects_user_updated_idx
  on public.graph_projects (user_id, updated_at desc);

alter table public.graph_projects enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_trigger where tgname = 'graph_projects_set_updated_at'
  ) then
    create trigger graph_projects_set_updated_at
      before update on public.graph_projects
      for each row execute function public.set_updated_at();
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'graph_projects'
      and policyname = 'Users manage their projects'
  ) then
    create policy "Users manage their projects"
      on public.graph_projects
      for all
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

-------------------------------------------------------------------------------
-- graph_project_snapshots ----------------------------------------------------
-------------------------------------------------------------------------------

create table if not exists public.graph_project_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.graph_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  payload jsonb not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists graph_project_snapshots_project_idx
  on public.graph_project_snapshots (project_id, created_at desc);

alter table public.graph_project_snapshots enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'graph_project_snapshots'
      and policyname = 'Owners can read project snapshots'
  ) then
    create policy "Owners can read project snapshots"
      on public.graph_project_snapshots
      for select
      using (exists (
        select 1
        from public.graph_projects p
        where p.id = project_id
          and p.user_id = auth.uid()
      ));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'graph_project_snapshots'
      and policyname = 'Owners can insert project snapshots'
  ) then
    create policy "Owners can insert project snapshots"
      on public.graph_project_snapshots
      for insert
      with check (exists (
        select 1
        from public.graph_projects p
        where p.id = project_id
          and p.user_id = auth.uid()
      ));
  end if;
end $$;

-------------------------------------------------------------------------------
-- graph_chat_sessions --------------------------------------------------------
-------------------------------------------------------------------------------

create table if not exists public.graph_chat_sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.graph_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  metadata jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists graph_chat_sessions_project_idx
  on public.graph_chat_sessions (project_id, updated_at desc);

alter table public.graph_chat_sessions enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_trigger where tgname = 'graph_chat_sessions_set_updated_at'
  ) then
    create trigger graph_chat_sessions_set_updated_at
      before update on public.graph_chat_sessions
      for each row execute function public.set_updated_at();
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'graph_chat_sessions'
      and policyname = 'Owners manage their chat sessions'
  ) then
    create policy "Owners manage their chat sessions"
      on public.graph_chat_sessions
      for all
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

-------------------------------------------------------------------------------
-- graph_chat_messages --------------------------------------------------------
-------------------------------------------------------------------------------

create table if not exists public.graph_chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.graph_chat_sessions(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  attachments jsonb,
  metadata jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists graph_chat_messages_session_idx
  on public.graph_chat_messages (session_id, created_at asc);

alter table public.graph_chat_messages enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'graph_chat_messages'
      and policyname = 'Owners can read session messages'
  ) then
    create policy "Owners can read session messages"
      on public.graph_chat_messages
      for select
      using (exists (
        select 1
        from public.graph_chat_sessions s
        where s.id = session_id
          and s.user_id = auth.uid()
      ));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'graph_chat_messages'
      and policyname = 'Owners can insert session messages'
  ) then
    create policy "Owners can insert session messages"
      on public.graph_chat_messages
      for insert
      with check (exists (
        select 1
        from public.graph_chat_sessions s
        where s.id = session_id
          and s.user_id = auth.uid()
      ));
  end if;
end $$;

commit;

