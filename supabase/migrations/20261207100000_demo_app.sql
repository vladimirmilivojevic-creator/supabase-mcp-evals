-- Demo multi-tenant app that the MCP server exposes to agents.
-- Two organisations share one database; Row Level Security keeps them apart.

create schema if not exists private;

create table public.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  plan text not null check (plan in ('free', 'pro', 'team'))
);
comment on table public.orgs is 'Customer organisations. A user sees only orgs they are a member of.';

create table public.memberships (
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  primary key (org_id, user_id)
);
comment on table public.memberships is 'Which user belongs to which org, and with which role.';

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  name text not null,
  region text not null,
  status text not null check (status in ('active', 'paused')),
  created_at timestamptz not null default now(),
  unique (org_id, name)
);
comment on table public.projects is 'Supabase projects owned by an org (name, region, status).';

create table public.tickets (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.orgs (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null,
  priority text not null check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null check (status in ('open', 'pending', 'closed')),
  opened_at timestamptz not null,
  closed_at timestamptz
);
comment on table public.tickets is 'Support tickets per project. status is open, pending or closed.';

create index tickets_org_id_idx on public.tickets (org_id);
create index tickets_project_id_idx on public.tickets (project_id);
create index projects_org_id_idx on public.projects (org_id);
create index memberships_user_id_idx on public.memberships (user_id);

-- security definer so policies can check membership without recursing into memberships' own policy.
create function private.is_member(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = target_org and m.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_member(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid) to authenticated;

alter table public.orgs enable row level security;
alter table public.memberships enable row level security;
alter table public.projects enable row level security;
alter table public.tickets enable row level security;

create policy "members read their orgs" on public.orgs
  for select to authenticated using (private.is_member(id));

create policy "members read memberships of their orgs" on public.memberships
  for select to authenticated using (private.is_member(org_id));

create policy "members read their projects" on public.projects
  for select to authenticated using (private.is_member(org_id));

create policy "members read their tickets" on public.tickets
  for select to authenticated using (private.is_member(org_id));

-- Read-only surface: the Data API roles may select, never write.
revoke all on public.orgs, public.memberships, public.projects, public.tickets from anon, authenticated;
grant select on public.orgs, public.memberships, public.projects, public.tickets to anon, authenticated;
