'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { QuizQuestion, QuizSummary } from '@tattva/contracts';
import { getQuiz, submitExamAttempt } from '../../lib/api-client';
import {
  answerTexts,
  loadAttempt,
  loadProgress,
  saveAttempt,
  saveProgress,
  score,
  type AttemptMarker,
  type Choices,
} from '../../lib/quiz';

/** Loads a quiz's questions, then shows it. */
export const MockQuiz: React.FC<{ quiz: QuizSummary; onClose: () => void }> = ({ quiz, onClose }) => {
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getQuiz(quiz.id)
      .then((response) => active && setQuestions(response.data.questions))
      .catch((error) => {
        console.warn('Could not load the quiz', error);
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [quiz.id]);

  if (questions) return <QuizPaper quiz={quiz} questions={questions} onClose={onClose} />;
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8 text-fg">
      <button type="button" onClick={onClose} className="text-xs font-semibold text-fg-muted hover:text-fg cursor-pointer">
        ← Back to Exams
      </button>
      <p role="status" className="text-sm text-fg-muted">
        {loadFailed ? 'Could not load this quiz. Go back and try again.' : 'Loading quiz…'}
      </p>
    </div>
  );
};

/** Each answer is marked as soon as it is picked. Answers are kept on this device; a finished attempt is also sent to the account. */
function QuizPaper({ quiz, questions, onClose }: { quiz: QuizSummary; questions: QuizQuestion[]; onClose: () => void }) {
  const [chosen, setChosen] = useState<Choices>(() => loadProgress(quiz.id, questions));
  const top = useRef<HTMLDivElement>(null);
  const answered = Object.keys(chosen).length;
  const progress = `${score(questions, chosen)} correct. ${answered} of ${questions.length} answered.`;

  const [attempt, setAttempt] = useState<AttemptMarker | null>(() => loadAttempt(quiz.id));
  const [failed, setFailed] = useState(false);
  // The attempt on screen, so a late reply cannot mark a restarted quiz as saved.
  const current = useRef(attempt?.id);

  const send = useCallback(
    (id: string, answers: Choices) => {
      current.current = id;
      submitExamAttempt({ attemptId: id, quizId: quiz.id, answers: answerTexts(questions, answers) })
        .then(() => {
          if (current.current !== id) return;
          const saved = { id, saved: true };
          saveAttempt(quiz.id, saved);
          setAttempt(saved);
        })
        .catch((error) => {
          console.warn('Could not save the attempt', error);
          if (current.current === id) setFailed(true);
        });
    },
    [quiz.id, questions],
  );

  // An attempt finished earlier but never confirmed is sent again on opening.
  useEffect(() => {
    const pending = loadAttempt(quiz.id);
    const answers = loadProgress(quiz.id, questions);
    if (pending && !pending.saved && Object.keys(answers).length === questions.length) send(pending.id, answers);
  }, [quiz.id, questions, send]);

  const update = (next: Choices) => {
    setChosen(next);
    saveProgress(quiz.id, questions, next);
  };

  const pickAnswer = (questionId: string, index: number) => {
    const next = { ...chosen, [questionId]: index };
    update(next);
    if (Object.keys(next).length === questions.length) {
      const marker = { id: crypto.randomUUID(), saved: false };
      saveAttempt(quiz.id, marker);
      setAttempt(marker);
      setFailed(false);
      send(marker.id, next);
    }
  };

  const restart = () => {
    update({});
    saveAttempt(quiz.id, null);
    setAttempt(null);
    setFailed(false);
    current.current = undefined;
    top.current?.scrollIntoView();
  };

  return (
    <div ref={top} className="mx-auto max-w-3xl space-y-4 px-4 py-8 text-fg">
      <button type="button" onClick={onClose} className="text-xs font-semibold text-fg-muted hover:text-fg cursor-pointer">
        ← Back to Exams
      </button>
      <h1 className="font-display text-3xl">{quiz.subject.title} · {quiz.title}</h1>
      <p role="status" className="sticky top-0 z-10 -mx-4 border-b border-line bg-surface-1 px-4 py-2 text-sm font-semibold">
        {progress}
      </p>

      <ol className="space-y-3">
        {questions.map((q, n) => {
          const pick = chosen[q.id];
          const done = pick !== undefined;
          return (
            <li key={q.id} className="rounded-2xl border border-line bg-surface-2 p-4">
              <fieldset disabled={done} className="min-w-0">
                <legend className="mb-2 max-w-full break-words text-sm font-semibold">
                  {n + 1}. {q.question.split('\n')[0]}
                </legend>
                {q.question.includes('\n') && (
                  <pre className="mb-2 max-w-full overflow-x-auto rounded-lg border border-line bg-surface-1 p-3 font-mono text-xs">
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
                        className={`flex min-h-11 min-w-0 touch-manipulation items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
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
                          onChange={() => pickAnswer(q.id, i)}
                          className="mt-0.5 h-4 w-4 shrink-0"
                        />
                        <span className="min-w-0 break-words">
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
                <p aria-live="polite" className="mt-2 break-words text-xs text-fg-muted">
                  <strong className="text-fg">Correct answer: {q.options[q.answer]}.</strong> {q.explanation}
                  {q.explanation && q.explanationOrigin === 'ai' && <span className="ml-1 italic">(AI-written explanation)</span>}
                </p>
              )}
            </li>
          );
        })}
      </ol>

      <p className="text-sm font-semibold">{progress}</p>
      {attempt && (
        <p role="status" className="text-sm text-fg-muted">
          {attempt.saved ? 'Attempt saved to your account.' : failed ? 'Could not save this attempt. ' : 'Saving attempt…'}
          {!attempt.saved && failed && (
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                send(attempt.id, chosen);
              }}
              className="font-semibold text-gold cursor-pointer"
            >
              Retry
            </button>
          )}
        </p>
      )}
      <button
        type="button"
        onClick={restart}
        className="rounded-lg bg-gold px-4 py-2 text-sm font-bold text-gold-ink hover:bg-gold-hover cursor-pointer"
      >
        Start again
      </button>
      <p className="text-xs text-fg-muted">Answers in progress stay in this browser. A finished quiz is saved to your account.</p>
    </div>
  );
}
