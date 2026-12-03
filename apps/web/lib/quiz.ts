import bank from '../data/icclQuiz.json';
import explanations from '../data/icclExplanations.json';
import java from '../data/javaQuiz.json';

export interface QuizItem {
  id: string;
  question: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
  /** One-line reason, written by AI; a correction note where one exists. */
  explanation: string;
}

export interface Mock {
  id: string;
  subject: string;
  title: string;
}

export const ICCL_MOCKS: ReadonlyArray<Mock> = bank.mocks.map(({ id, title }) => ({ id, title, subject: 'ICCL' }));

export const JAVA_QUIZZES: ReadonlyArray<Mock> = java.quizzes.map(({ id, title }) => ({ id, title, subject: 'Java' }));

export const JAVA_REVISION: ReadonlyArray<{ unit: number; question: string; answer: string; killConfusion?: string }> =
  java.revision;

/** A mock's questions in order, with options arranged as that mock shows them. */
export function mockQuestions(mockId: string): QuizItem[] {
  const javaQuiz = java.quizzes.find((quiz) => quiz.id === mockId);
  if (javaQuiz) {
    const byJavaId = new Map(java.questions.map((item) => [item.id, item]));
    return javaQuiz.questionIds.map((id) => byJavaId.get(id)!);
  }

  const mock = bank.mocks.find((m) => m.id === mockId);
  if (!mock) return [];
  const byId = new Map(bank.questions.map((q) => [q.id, q]));

  return mock.items.map((item) => {
    const [id, order] = item as [string, number[]];
    const q = byId.get(id)!;
    return {
      id,
      question: q.question,
      options: order.map((i) => q.options[i]!),
      answer: order.indexOf(q.answer),
      explanation: ('note' in q && q.note) || (explanations as Record<string, string>)[id] || '',
    };
  });
}

export function score(questions: ReadonlyArray<QuizItem>, chosen: Readonly<Record<string, number>>): number {
  return questions.filter((q) => chosen[q.id] === q.answer).length;
}

/** Question id to the index of the chosen option. */
export type Choices = Record<string, number>;

const progressKey = (mockId: string) => `tattva_quiz_${mockId}`;

/**
 * Progress stays on this device. The chosen option's text is stored, not its
 * position, so a later change to the question bank cannot move a saved answer.
 * Blocked or damaged storage never breaks the quiz.
 */
export function loadProgress(mockId: string): Choices {
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey(mockId)) ?? '{}') as Record<string, unknown>;
    const chosen: Choices = {};
    for (const q of mockQuestions(mockId)) {
      const index = q.options.indexOf(saved[q.id] as string);
      if (index >= 0) chosen[q.id] = index;
    }
    return chosen;
  } catch {
    return {};
  }
}

export function saveProgress(mockId: string, chosen: Readonly<Choices>): void {
  const saved: Record<string, string> = {};
  for (const q of mockQuestions(mockId)) {
    const index = chosen[q.id];
    if (index !== undefined) saved[q.id] = q.options[index]!;
  }
  try {
    localStorage.setItem(progressKey(mockId), JSON.stringify(saved));
  } catch {
    // Storage full or blocked: the quiz still works, it just is not saved.
  }
}
