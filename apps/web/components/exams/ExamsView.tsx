'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { CoverageStatus, ExamCategory, ExamOutline } from '@tattva/contracts';
import { listExams } from '../../lib/api-client';
import { countReady, groupBySection, groupBySemester } from '../../lib/exams';
import { ICCL_MOCKS, JAVA_QUIZZES, type Mock } from '../../lib/quiz';
import { MockQuiz } from './MockQuiz';
import { RevisionSheet } from './RevisionSheet';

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

function IcclCard({ onStart }: { onStart: (mock: Mock) => void }) {
  return (
    <section className="rounded-2xl border border-line bg-surface-2 p-4">
      <h2 className="font-display text-lg text-fg">ICCL — Indian Constitution &amp; Cyber Law</h2>
      <p className="mt-1 text-xs text-fg-muted">REVA University · Semester 3 · SEE practice, 100 MCQs each</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {ICCL_MOCKS.map((mock) => (
          <button
            key={mock.id}
            type="button"
            onClick={() => onStart(mock)}
            className="rounded-lg bg-gold px-3 py-2 text-xs font-bold text-gold-ink hover:bg-gold-hover cursor-pointer"
          >
            {mock.title}
          </button>
        ))}
      </div>
    </section>
  );
}

function JavaCard({ onStart, onRevise }: { onStart: (quiz: Mock) => void; onRevise: () => void }) {
  const button = 'rounded-lg bg-gold px-3 py-2 text-xs font-bold text-gold-ink hover:bg-gold-hover cursor-pointer';
  return (
    <section className="rounded-2xl border border-line bg-surface-2 p-4">
      <h2 className="font-display text-lg text-fg">Object Oriented Programming using Java</h2>
      <p className="mt-1 text-xs text-fg-muted">
        REVA University · Semester 3 · Viva and interview practice, 20 questions per unit
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {JAVA_QUIZZES.map((quiz) => (
          <button key={quiz.id} type="button" onClick={() => onStart(quiz)} className={button}>
            {quiz.title}
          </button>
        ))}
        <button type="button" onClick={onRevise} className={button}>
          Revision sheet: 30 Q&amp;A
        </button>
      </div>
    </section>
  );
}

/** Syllabus checklists. Each line's status is computed by the server from the library. */
export const ExamsView: React.FC = () => {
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

  const [mock, setMock] = useState<Mock | null>(null);
  const [revising, setRevising] = useState(false);
  const semesters = groupBySemester(exams ?? []);

  if (revising) return <RevisionSheet onClose={() => setRevising(false)} />;
  if (mock) return <MockQuiz mock={mock} onClose={() => setMock(null)} />;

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

      {category === 'semester' && (
        <>
          <JavaCard onStart={setMock} onRevise={() => setRevising(true)} />
          <IcclCard onStart={setMock} />
        </>
      )}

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
