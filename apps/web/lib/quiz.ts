import bank from '../data/icclQuiz.json';
import explanations from '../data/icclExplanations.json';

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
  title: string;
}

export const ICCL_MOCKS: ReadonlyArray<Mock> = bank.mocks.map(({ id, title }) => ({ id, title }));

/** A mock's questions in order, with options arranged as that mock shows them. */
export function mockQuestions(mockId: string): QuizItem[] {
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
