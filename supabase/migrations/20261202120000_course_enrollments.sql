-- Course enrollments (docs/MVP.md, Phase 1).
--
-- Pressing "Inquire" on a Masterclass course enrolls the learner. Workspaces
-- lists the learner's enrolled courses. `course_key` is a stable slug for the
-- curated course (the API validates it against the known list). A later
-- migration replaces it with a foreign key once `courses` exists (Phase 2).
--
-- Additive only: no existing table or row is changed.

create table if not exists public.course_enrollments (
  user_id uuid not null references auth.users (id) on delete cascade,
  course_key text not null check (course_key ~ '^[a-z0-9-]{1,64}$'),
  enrolled_at timestamptz not null default now(),
  primary key (user_id, course_key)
);

alter table public.course_enrollments enable row level security;

drop policy if exists course_enrollments_select_own on public.course_enrollments;
create policy course_enrollments_select_own
  on public.course_enrollments
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists course_enrollments_insert_own on public.course_enrollments;
create policy course_enrollments_insert_own
  on public.course_enrollments
  for insert
  to authenticated
  with check (user_id = auth.uid());

-- No update or delete policy: leaving a course is not part of Phase 1.
