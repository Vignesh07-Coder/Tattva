import type { QuizQuestion } from '@tattva/contracts';

/** Applies a quiz's own option arrangement, keeping the right answer attached to its text. */
export function arrangeOptions(options: string[], answer: number, order: number[] | null) {
  if (!order) return { options, answer };
  return { options: order.map((i) => options[i]!), answer: order.indexOf(answer) };
}

/**
 * Scores answers given as option text. Returns null unless every question has
 * an answer that is one of its options, and nothing else was sent.
 */
export function scoreAnswers(
  questions: ReadonlyArray<QuizQuestion>,
  answers: Readonly<Record<string, string>>,
): { score: number; total: number } | null {
  if (questions.length === 0 || Object.keys(answers).length !== questions.length) return null;
  let score = 0;
  for (const q of questions) {
    const index = q.options.indexOf(answers[q.id] as string);
    if (index < 0) return null;
    if (index === q.answer) score += 1;
  }
  return { score, total: questions.length };
}
