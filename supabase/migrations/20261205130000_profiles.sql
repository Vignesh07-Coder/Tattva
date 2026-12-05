-- Learner profile fields and trap attempt counts (profile refinements, phase 2).
-- Additive only: no existing row changes apart from the new column's default.

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 2 and 40),
  college text check (char_length(college) <= 100) default 'REVA University',
  branch text check (branch in ('CSE', 'ISE', 'AIML', 'ECE', 'Other')),
  semester smallint check (semester between 1 and 8),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (user_id = auth.uid());

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

alter table public.question_nodes
  add column if not exists trap_attempts int not null default 0;

-- Counts one evaluated answer to an unresolved trap. The API checks ownership
-- before calling; only the service role may run it.
create or replace function public.record_trap_attempt(p_node_id uuid)
returns void
language sql
security definer
set search_path = pg_catalog, public
as $$
  update public.question_nodes
  set trap_attempts = trap_attempts + 1
  where id = p_node_id and is_trap and trap_resolved_at is null;
$$;

revoke all on function public.record_trap_attempt(uuid) from public, anon, authenticated;
grant execute on function public.record_trap_attempt(uuid) to service_role;
