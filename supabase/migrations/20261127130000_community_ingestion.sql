-- =========================================================================
-- 20261127130000_community_ingestion.sql
-- Persisted Community posts, AI-ingested highlights, comments, and sparks.
-- =========================================================================

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users (id) on delete set null,
  author_name text not null default 'Tattva Learner',
  author_handle text not null default '@tattva_learner',
  title text not null,
  subtitle text not null,
  category text not null default 'Maths for ML',
  tags text[] not null default '{}',
  highlights text[] not null default '{}',
  content_markdown text not null,
  source_url text,
  learning_source_id uuid references public.learning_sources (id) on delete set null,
  sparks_count integer not null default 0 check (sparks_count >= 0),
  created_at timestamptz not null default now()
);

create index if not exists community_posts_created_at_idx on public.community_posts (created_at desc);
create index if not exists community_posts_category_idx on public.community_posts (category);

create table if not exists public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  author_name text not null default 'Tattva Learner',
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists community_comments_post_id_idx on public.community_comments (post_id, created_at asc);

create table if not exists public.community_sparks (
  post_id uuid not null references public.community_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_sparks enable row level security;

create policy "community_posts_select_all"
  on public.community_posts for select
  using (true);

create policy "community_posts_insert_own"
  on public.community_posts for insert
  with check (auth.uid() = author_id);

create policy "community_posts_update_own"
  on public.community_posts for update
  using (auth.uid() = author_id);

create policy "community_comments_select_all"
  on public.community_comments for select
  using (true);

create policy "community_comments_insert_own"
  on public.community_comments for insert
  with check (auth.uid() = author_id);

create policy "community_sparks_select_own"
  on public.community_sparks for select
  using (auth.uid() = user_id);

create policy "community_sparks_insert_own"
  on public.community_sparks for insert
  with check (auth.uid() = user_id);

create policy "community_sparks_delete_own"
  on public.community_sparks for delete
  using (auth.uid() = user_id);
