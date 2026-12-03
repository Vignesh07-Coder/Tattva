'use client';

import React, { useMemo, useRef, useState } from 'react';
import { loadProgress, mockQuestions, saveProgress, score, type Choices, type Mock } from '../../lib/quiz';

/** One mock paper: each answer is marked as soon as it is picked. Progress is saved on this device only. */
export const MockQuiz: React.FC<{ mock: Mock; onClose: () => void }> = ({ mock, onClose }) => {
  const questions = useMemo(() => mockQuestions(mock.id), [mock.id]);
  const [chosen, setChosen] = useState<Choices>(() => loadProgress(mock.id));
  const top = useRef<HTMLDivElement>(null);
  const answered = Object.keys(chosen).length;
  const progress = `${score(questions, chosen)} correct. ${answered} of ${questions.length} answered.`;

  const update = (next: Choices) => {
    setChosen(next);
    saveProgress(mock.id, next);
  };

  const restart = () => {
    update({});
    top.current?.scrollIntoView();
  };

  return (
    <div ref={top} className="mx-auto max-w-3xl space-y-4 px-4 py-8 text-fg">
      <button type="button" onClick={onClose} className="text-xs font-semibold text-fg-muted hover:text-fg cursor-pointer">
        ← Back to Exams
      </button>
      <h1 className="font-display text-3xl">{mock.subject} · {mock.title}</h1>
      <p role="status" className="sticky top-0 z-10 bg-surface-1 py-2 text-sm font-semibold">
        {progress}
      </p>

      <ol className="space-y-3">
        {questions.map((q, n) => {
          const pick = chosen[q.id];
          const done = pick !== undefined;
          return (
            <li key={q.id} className="rounded-2xl border border-line bg-surface-2 p-4">
              <fieldset disabled={done}>
                <legend className="mb-2 text-sm font-semibold">
                  {n + 1}. {q.question.split('\n')[0]}
                </legend>
                {q.question.includes('\n') && (
                  <pre className="mb-2 overflow-x-auto rounded-lg border border-line bg-surface-1 p-3 font-mono text-xs">
                    {q.question.slice(q.question.indexOf('\n') + 1)}
                  </pre>
                )}
                <div className="space-y-1">
                  {q.options.map((option, i) => {
                    const correct = done && i === q.answer;
                    const wrong = pick === i && i !== q.answer;
                    return (
                      <label
                        key={option}
                        className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                          correct
                            ? 'border-green-600 bg-green-600/15 font-semibold'
                            : wrong
                              ? 'border-red-600 bg-red-600/15'
                              : 'border-line bg-surface-1'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={pick === i}
                          onChange={() => update({ ...chosen, [q.id]: i })}
                          className="mt-1"
                        />
                        <span>
                          {option}
                          {correct && <span className="ml-2 text-xs">✓ Correct answer</span>}
                          {wrong && <span className="ml-2 text-xs">✗ Your answer</span>}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              {done && pick !== q.answer && (
                <p aria-live="polite" className="mt-2 text-xs text-fg-muted">
                  <strong className="text-fg">Correct answer: {q.options[q.answer]}.</strong> {q.explanation}
                </p>
              )}
            </li>
          );
        })}
      </ol>

      <p className="text-sm font-semibold">{progress}</p>
      <button
        type="button"
        onClick={restart}
        className="rounded-lg bg-gold px-4 py-2 text-sm font-bold text-gold-ink hover:bg-gold-hover cursor-pointer"
      >
        Start again
      </button>
      <p className="text-xs text-fg-muted">Your answers are saved in this browser only.</p>
    </div>
  );
};
