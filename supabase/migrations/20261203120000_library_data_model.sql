-- Library data model (docs/MVP.md, Phase 2). One library, many views: topics
-- and source blocks exist once; courses, exams and workspaces point at them.
--
-- Library tables are read-only to learners. Only the service role (the
-- ingestion pipeline and the API) writes them. Workspace forks are the
-- learner's own copies. Additive: no existing row is changed or deleted.

-- 1. Courses ---------------------------------------------------------------
create table if not exists public.courses (
  key text primary key check (key ~ '^[a-z0-9-]{1,64}$'),
  title text not null,
  created_at timestamptz not null default now()
);

insert into public.courses (key, title) values
  ('maths-for-ml', 'Mathematical Foundations of Machine Learning (IISc)'),
  ('coa', 'Computer Organization and Architecture (NPTEL)')
on conflict (key) do nothing;

alter table public.course_enrollments
  drop constraint if exists course_enrollments_course_key_fkey;
alter table public.course_enrollments
  add constraint course_enrollments_course_key_fkey
  foreign key (course_key) references public.courses (key) on delete restrict;

-- 2. Topics ----------------------------------------------------------------
create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  subject text not null,
  title text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.topic_prerequisites (
  topic_id uuid not null references public.topics (id) on delete cascade,
  prerequisite_id uuid not null references public.topics (id) on delete restrict,
  primary key (topic_id, prerequisite_id),
  check (topic_id <> prerequisite_id)
);

create table if not exists public.course_topics (
  course_key text not null references public.courses (key) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete restrict,
  position integer not null check (position > 0),
  primary key (course_key, topic_id),
  unique (course_key, position)
);

create table if not exists public.topic_lectures (
  topic_id uuid not null references public.topics (id) on delete cascade,
  learning_source_id uuid not null references public.learning_sources (id) on delete cascade,
  primary key (topic_id, learning_source_id)
);

-- 3. Sources, versions and blocks ------------------------------------------
-- No rights basis means no import: licence fields are required.
create table if not exists public.source_works (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  authors text not null,
  origin_url text not null,
  licence text not null check (char_length(licence) > 0),
  licence_url text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.source_versions (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.source_works (id) on delete restrict,
  version_label text not null,
  checksum_sha256 text not null check (checksum_sha256 ~ '^[0-9a-f]{64}$'),
  -- Library text is never AI-generated, so there is no 'ai' method.
  extraction_method text not null check (extraction_method in ('latex_parser', 'manual')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (work_id, version_label)
);

create table if not exists public.source_blocks (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.source_versions (id) on delete restrict,
  stable_key text not null,
  kind text not null check (kind in ('definition', 'theorem', 'proof', 'example', 'exercise', 'prose')),
  section_ref text not null,
  position integer not null check (position > 0),
  content text not null check (char_length(content) > 0),
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (version_id, stable_key),
  unique (version_id, position)
);

create table if not exists public.topic_blocks (
  topic_id uuid not null references public.topics (id) on delete cascade,
  block_id uuid not null references public.source_blocks (id) on delete restrict,
  required boolean not null default true,
  primary key (topic_id, block_id)
);

-- Published text is never silently rewritten: a correction is a new version.
-- No block can be added to, changed in, or removed from a published version,
-- and a published version cannot be changed, unpublished or deleted.
create or replace function public.protect_published_blocks()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_ids uuid[] := '{}';
begin
  if tg_op <> 'INSERT' then v_ids := v_ids || old.version_id; end if;
  if tg_op <> 'DELETE' then v_ids := v_ids || new.version_id; end if;
  if exists (
    select 1 from public.source_versions v
    where v.id = any (v_ids) and v.published_at is not null
  ) then
    raise exception 'blocks of a published source version cannot be changed';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists source_blocks_protect_published on public.source_blocks;
create trigger source_blocks_protect_published
  before insert or update or delete on public.source_blocks
  for each row execute function public.protect_published_blocks();

create or replace function public.protect_published_versions()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if old.published_at is not null then
    raise exception 'a published source version cannot be changed';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists source_versions_protect_published on public.source_versions;
create trigger source_versions_protect_published
  before update or delete on public.source_versions
  for each row execute function public.protect_published_versions();

-- The author, origin and licence of a published work are part of its record.
create or replace function public.protect_published_works()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if exists (
    select 1 from public.source_versions v
    where v.work_id = old.id and v.published_at is not null
  ) then
    raise exception 'a work with a published version cannot be changed';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists source_works_protect_published on public.source_works;
create trigger source_works_protect_published
  before update or delete on public.source_works
  for each row execute function public.protect_published_works();

-- TRUNCATE skips row triggers, so it is refused outright on source tables.
create or replace function public.refuse_source_truncate()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  raise exception 'source tables cannot be truncated';
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['source_works', 'source_versions', 'source_blocks'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_refuse_truncate', t);
    execute format(
      'create trigger %I before truncate on public.%I for each statement execute function public.refuse_source_truncate()',
      t || '_refuse_truncate', t);
  end loop;
end $$;

-- 4. Exams -------------------------------------------------------------------
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category text not null check (category in ('semester', 'competitive')),
  title text not null,
  institution text,
  programme text,
  semester integer check (semester between 1 and 12),
  syllabus_year integer,
  syllabus_url text,
  created_at timestamptz not null default now(),
  check (category <> 'semester' or (institution is not null and semester is not null))
);

-- `syllabus_text` is the syllabus wording. `topic_id` is empty until the entry
-- is mapped to a library topic (shown as "No source yet").
create table if not exists public.exam_entries (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  section text not null,
  position integer not null check (position > 0),
  syllabus_text text not null,
  topic_id uuid references public.topics (id) on delete set null,
  unique (exam_id, position)
);

-- 5. Workspace forks: the learner's own copy of a library block -------------
create table if not exists public.workspace_forks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_block_id uuid not null references public.source_blocks (id) on delete restrict,
  content text not null check (char_length(content) <= 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspace_forks_user_id_idx on public.workspace_forks (user_id);

-- 6. Row Level Security ------------------------------------------------------
alter table public.courses enable row level security;
alter table public.topics enable row level security;
alter table public.topic_prerequisites enable row level security;
alter table public.course_topics enable row level security;
alter table public.topic_lectures enable row level security;
alter table public.source_works enable row level security;
alter table public.source_versions enable row level security;
alter table public.source_blocks enable row level security;
alter table public.topic_blocks enable row level security;
alter table public.exams enable row level security;
alter table public.exam_entries enable row level security;
alter table public.workspace_forks enable row level security;

revoke all on
  public.courses, public.topics, public.topic_prerequisites, public.course_topics,
  public.topic_lectures, public.source_works, public.source_versions,
  public.source_blocks, public.topic_blocks, public.exams, public.exam_entries,
  public.workspace_forks
  from anon, authenticated;

grant select on
  public.courses, public.topics, public.topic_prerequisites, public.course_topics,
  public.topic_lectures, public.source_works, public.source_versions,
  public.source_blocks, public.topic_blocks, public.exams, public.exam_entries
  to authenticated;

grant select, insert, update, delete on
  public.courses, public.topics, public.topic_prerequisites, public.course_topics,
  public.topic_lectures, public.source_works, public.source_versions,
  public.source_blocks, public.topic_blocks, public.exams, public.exam_entries,
  public.workspace_forks
  to service_role;

grant select, insert, update, delete on public.workspace_forks to authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'courses', 'topics', 'topic_prerequisites', 'course_topics', 'topic_lectures',
    'source_works', 'topic_blocks', 'exams', 'exam_entries'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_select_authenticated', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (true)',
      t || '_select_authenticated', t);
  end loop;
end $$;

-- Unpublished or unreviewed text is never visible to learners.
drop policy if exists source_versions_select_published on public.source_versions;
create policy source_versions_select_published on public.source_versions
  for select to authenticated using (published_at is not null);

drop policy if exists source_blocks_select_published on public.source_blocks;
create policy source_blocks_select_published on public.source_blocks
  for select to authenticated using (
    review_status = 'approved'
    and exists (
      select 1 from public.source_versions v
      where v.id = version_id and v.published_at is not null
    )
  );

-- Forks are owner-only, and can only copy a block the learner can see.
drop policy if exists workspace_forks_select_own on public.workspace_forks;
create policy workspace_forks_select_own on public.workspace_forks
  for select to authenticated using (user_id = auth.uid());

drop policy if exists workspace_forks_insert_own on public.workspace_forks;
create policy workspace_forks_insert_own on public.workspace_forks
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (select 1 from public.source_blocks b where b.id = source_block_id)
  );

drop policy if exists workspace_forks_update_own on public.workspace_forks;
create policy workspace_forks_update_own on public.workspace_forks
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.source_blocks b where b.id = source_block_id)
  );

drop policy if exists workspace_forks_delete_own on public.workspace_forks;
create policy workspace_forks_delete_own on public.workspace_forks
  for delete to authenticated using (user_id = auth.uid());
