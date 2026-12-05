import type { QuizQuestion, QuizSummary } from '@tattva/contracts';

export function score(questions: ReadonlyArray<QuizQuestion>, chosen: Readonly<Record<string, number>>): number {
  return questions.filter((q) => chosen[q.id] === q.answer).length;
}

/** Quizzes grouped by subject, keeping the order they arrive in. */
export function groupBySubject(quizzes: ReadonlyArray<QuizSummary>) {
  const groups = new Map<string, { subject: QuizSummary['subject']; quizzes: QuizSummary[] }>();
  for (const quiz of quizzes) {
    const group = groups.get(quiz.subject.slug) ?? { subject: quiz.subject, quizzes: [] };
    group.quizzes.push(quiz);
    groups.set(quiz.subject.slug, group);
  }
  return [...groups.values()];
}

/** Question id to the index of the chosen option. */
export type Choices = Record<string, number>;

const progressKey = (quizId: string) => `tattva_quiz_${quizId}`;

/**
 * Progress stays on this device. The chosen option's text is stored, not its
 * position, so a later change to the question bank cannot move a saved answer.
 * Blocked or damaged storage never breaks the quiz.
 */
export function loadProgress(quizId: string, questions: ReadonlyArray<QuizQuestion>): Choices {
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey(quizId)) ?? '{}') as Record<string, unknown>;
    const chosen: Choices = {};
    for (const q of questions) {
      const index = q.options.indexOf(saved[q.id] as string);
      if (index >= 0) chosen[q.id] = index;
    }
    return chosen;
  } catch {
    return {};
  }
}

/** The answers as option text: what is saved on the device and what the server scores. */
export function answerTexts(questions: ReadonlyArray<QuizQuestion>, chosen: Readonly<Choices>): Record<string, string> {
  const answers: Record<string, string> = {};
  for (const q of questions) {
    const index = chosen[q.id];
    if (index !== undefined) answers[q.id] = q.options[index]!;
  }
  return answers;
}

export function saveProgress(quizId: string, questions: ReadonlyArray<QuizQuestion>, chosen: Readonly<Choices>): void {
  try {
    localStorage.setItem(progressKey(quizId), JSON.stringify(answerTexts(questions, chosen)));
  } catch {
    // Storage full or blocked: the quiz still works, it just is not saved.
  }
}

/** A finished attempt. The id lets a resend be recognised as the same attempt. */
export interface AttemptMarker {
  id: string;
  saved: boolean;
}

const attemptKey = (quizId: string) => `tattva_attempt_${quizId}`;

export function loadAttempt(quizId: string): AttemptMarker | null {
  try {
    const marker = JSON.parse(localStorage.getItem(attemptKey(quizId)) ?? 'null') as Partial<AttemptMarker> | null;
    return typeof marker?.id === 'string' ? { id: marker.id, saved: marker.saved === true } : null;
  } catch {
    return null;
  }
}

export function saveAttempt(quizId: string, marker: AttemptMarker | null): void {
  try {
    if (marker) localStorage.setItem(attemptKey(quizId), JSON.stringify(marker));
    else localStorage.removeItem(attemptKey(quizId));
  } catch {
    // Storage blocked: the attempt is still sent, it just cannot be resent after a reload.
  }
}
