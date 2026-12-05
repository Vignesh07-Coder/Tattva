'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { CoverageStatus, ExamCategory, ExamOutline, QuizSummary } from '@tattva/contracts';
import { listExams, listQuizzes } from '../../lib/api-client';
import { countReady, groupBySection, groupBySemester } from '../../lib/exams';
import { groupBySubject } from '../../lib/quiz';
import { MockQuiz } from './MockQuiz';
import { REVISION_SUBJECT, RevisionSheet } from './RevisionSheet';

const STATUS_LABEL: Record<CoverageStatus, string> = {
  ready: 'Ready',
  partial: 'Partial',
  no_source: 'No source yet',
};

const CATEGORIES: ReadonlyArray<{ key: ExamCategory; label: string }> = [
  { key: 'semester', label: 'Semester' },
  { key: 'competitive', label: 'Competitive' },
];

function Subject({ exam }: { exam: ExamOutline }) {
  const [open, setOpen] = useState(false);
  const hasSyllabus = exam.entries.length > 0;

  return (
    <li className="rounded-2xl border border-line bg-surface-2">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={!hasSyllabus}
        aria-expanded={hasSyllabus ? open : undefined}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left enabled:cursor-pointer"
      >
        <span className="flex min-w-0 items-center gap-2">
          {open ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-fg-muted" />
          ) : (
            <ChevronRight className={`h-4 w-4 shrink-0 ${hasSyllabus ? 'text-fg-muted' : 'text-fg-faint'}`} />
          )}
          <span className="font-display text-lg text-fg">{exam.title}</span>
        </span>
        <span className="shrink-0 font-mono text-xs text-fg-muted">
          {hasSyllabus ? `${countReady(exam)} of ${exam.entries.length} ready` : 'Syllabus not added yet'}
        </span>
      </button>

      {open && (
        <div className="space-y-4 border-t border-line px-4 py-4">
          {groupBySection(exam.entries).map((section) => (
            <section key={section.title}>
              <h3 className="text-sm font-semibold text-fg">{section.title}</h3>
              <ul className="mt-2 space-y-1">
                {section.entries.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface-1 px-3 py-2"
                  >
                    <span className="text-sm text-fg-body">{entry.syllabusText}</span>
                    <span className="shrink-0 font-mono text-xs text-fg-muted">{STATUS_LABEL[entry.status]}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </li>
  );
}

function PracticeCard({
  group,
  onStart,
  onRevise,
}: {
  group: ReturnType<typeof groupBySubject>[number];
  onStart: (quiz: QuizSummary) => void;
  onRevise: () => void;
}) {
  const { subject, quizzes } = group;
  const button = 'rounded-lg bg-gold px-3 py-2 text-xs font-bold text-gold-ink hover:bg-gold-hover cursor-pointer';
  return (
    <section className="rounded-2xl border border-line bg-surface-2 p-4">
      <h2 className="font-display text-lg text-fg">{subject.title}</h2>
      <p className="mt-1 text-xs text-fg-muted">
        {subject.institution} · Semester {subject.semester} · Practice quizzes
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {quizzes.map((quiz) => (
          <button key={quiz.id} type="button" onClick={() => onStart(quiz)} className={button}>
            {quiz.title}
          </button>
        ))}
        {subject.slug === REVISION_SUBJECT && (
          <button type="button" onClick={onRevise} className={button}>
            Revision sheet: 30 Q&amp;A
          </button>
        )}
      </div>
    </section>
  );
}

/** Syllabus checklists. Each line's status is computed by the server from the library. */
export const ExamsView: React.FC<{ initialQuizId?: string | null }> = ({ initialQuizId }) => {
  const [category, setCategory] = useState<ExamCategory>('semester');
  const [exams, setExams] = useState<ExamOutline[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    listExams()
      .then((response) => active && setExams(response.data))
      .catch((error) => {
        console.warn('Could not load exams', error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null);
  const [quizzesFailed, setQuizzesFailed] = useState(false);
  const [quiz, setQuiz] = useState<QuizSummary | null>(null);
  useEffect(() => {
    let active = true;
    listQuizzes()
      .then((response) => {
        if (!active) return;
        setQuizzes(response.data);
        const requested = response.data.find((q) => q.id === initialQuizId);
        if (requested) setQuiz(requested);
      })
      .catch((error) => {
        console.warn('Could not load quizzes', error);
        if (active) setQuizzesFailed(true);
      });
    return () => {
      active = false;
    };
  }, [initialQuizId]);
  const [revising, setRevising] = useState(false);
  const semesters = groupBySemester(exams ?? []);

  if (revising) return <RevisionSheet onClose={() => setRevising(false)} />;
  if (quiz) return <MockQuiz quiz={quiz} onClose={() => setQuiz(null)} />;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 text-fg">
      <header>
        <h1 className="font-display text-3xl font-normal tracking-tight sm:text-4xl">Exams</h1>
        <p className="mt-1 max-w-2xl text-sm text-fg-muted">
          Your syllabus as a checklist, showing which topics have source material in the library.
        </p>
      </header>

      <div className="flex gap-2">
        {CATEGORIES.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setCategory(key)}
            aria-pressed={category === key}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              category === key ? 'border-gold bg-gold text-gold-ink' : 'border-line bg-surface-2 text-fg-muted hover:text-fg'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {category === 'semester' &&
        (quizzesFailed ? (
          <p className="text-sm text-fg-muted">Could not load practice quizzes. Try again later.</p>
        ) : quizzes === null ? (
          <p className="text-sm text-fg-muted">Loading practice quizzes…</p>
        ) : (
          groupBySubject(quizzes).map((group) => (
            <PracticeCard key={group.subject.slug} group={group} onStart={setQuiz} onRevise={() => setRevising(true)} />
          ))
        ))}

      {category === 'competitive' ? (
        <p className="text-sm text-fg-muted">Competitive exams are coming soon.</p>
      ) : failed ? (
        <p className="text-sm text-fg-muted">Could not load the syllabus. Try again later.</p>
      ) : exams === null ? (
        <p className="text-sm text-fg-muted">Loading syllabus…</p>
      ) : semesters.length === 0 ? (
        <p className="text-sm text-fg-muted">No semester syllabus has been added yet.</p>
      ) : (
        semesters.map((group) => (
          <section key={group.title} className="space-y-3">
            <h2 className="text-sm font-semibold text-fg-muted">{group.title}</h2>
            <ul className="space-y-3">
              {group.exams.map((exam) => (
                <Subject key={exam.id} exam={exam} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
};
