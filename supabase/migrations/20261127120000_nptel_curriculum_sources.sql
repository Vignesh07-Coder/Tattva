-- =========================================================================
-- 20261127120000_nptel_curriculum_sources.sql
-- Curated NPTEL playlists: Mathematical Foundations of Machine Learning (IISc)
-- and Basic Computer Architecture / COA (Prof. Smruti R. Sarangi).
-- =========================================================================

alter table public.learning_sources
  add column if not exists category text,
  add column if not exists playlist_id text,
  add column if not exists playlist_title text,
  add column if not exists youtube_id text,
  add column if not exists difficulty text check (difficulty is null or difficulty in ('Foundation', 'Intermediate', 'Full-Depth')),
  add column if not exists sequence_order integer,
  add column if not exists key_concepts text[] not null default '{}';

alter table public.learning_sources
  drop constraint if exists learning_sources_duration_minutes_check;

alter table public.learning_sources
  add constraint learning_sources_duration_minutes_check check (duration_minutes >= 1);

create index if not exists learning_sources_category_idx on public.learning_sources (category, sequence_order);
