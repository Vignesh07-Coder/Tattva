-- General practice quizzes for any subject, and finished attempts.
--
-- A subject is a row in `exams`. Questions are stored once per subject and a
-- quiz lists them, so mocks can share questions. Old quizzes are archived, not
-- deleted, so attempts keep pointing at them.
--
-- Only the API (service role) reads or writes the quiz tables; learners can
-- read their own attempts. Additive only: no existing table or row is changed.

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  exam_id uuid not null references public.exams (id) on delete restrict,
  title text not null,
  unit_position int check (unit_position > 0), -- null for a full mock
  position int not null default 1,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now()
);

create index if not exists quizzes_exam_idx on public.quizzes (exam_id, status);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete restrict,
  slug text not null,
  prompt text not null check (prompt <> ''),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) >= 2),
  answer_index int not null,
  explanation text not null default '',
  explanation_origin text not null check (explanation_origin in ('source', 'ai', 'human')),
  origin text not null check (origin <> ''), -- the material the question came from
  unique (exam_id, slug),
  check (answer_index >= 0 and answer_index < jsonb_array_length(options))
);

create table if not exists public.quiz_questions (
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete restrict,
  position int not null check (position > 0),
  option_order int[], -- how this quiz arranges the options; null keeps them as stored
  primary key (quiz_id, question_id),
  unique (quiz_id, position)
);

create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  attempt_id uuid not null, -- chosen by the client so a resend is not a new attempt
  quiz_id uuid not null references public.quizzes (id) on delete restrict,
  score int not null,
  total int not null check (total > 0),
  score_pct numeric generated always as (round(score * 100.0 / total, 1)) stored,
  completed_at timestamptz not null default now(),
  check (score between 0 and total),
  unique (user_id, attempt_id)
);

create index if not exists exam_attempts_user_quiz_idx
  on public.exam_attempts (user_id, quiz_id, completed_at desc);

alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.exam_attempts enable row level security;

drop policy if exists exam_attempts_select_own on public.exam_attempts;
create policy exam_attempts_select_own
  on public.exam_attempts
  for select
  to authenticated
  using (user_id = auth.uid());

revoke all on public.quizzes, public.questions, public.quiz_questions, public.exam_attempts
  from anon, authenticated;
grant select on public.exam_attempts to authenticated;
grant select, insert, update, delete
  on public.quizzes, public.questions, public.quiz_questions, public.exam_attempts
  to service_role;
