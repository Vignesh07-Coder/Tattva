import { z } from 'zod';

/** Practice quizzes for any subject. A subject is an exam in the catalogue. */
export const quizSummarySchema = z.object({
  /** The quiz's slug. */
  id: z.string(),
  title: z.string(),
  /** Null for a full mock. */
  unit: z.number().int().nullable(),
  questionCount: z.number().int(),
  subject: z.object({
    slug: z.string(),
    title: z.string(),
    institution: z.string().nullable(),
    semester: z.number().int().nullable(),
  }),
});

export type QuizSummary = z.infer<typeof quizSummarySchema>;

export const quizQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(z.string()),
  /** Index into `options`. */
  answer: z.number().int(),
  explanation: z.string(),
  explanationOrigin: z.enum(['source', 'ai', 'human']),
});

export type QuizQuestion = z.infer<typeof quizQuestionSchema>;

export const listQuizzesResponseSchema = z.object({ data: z.array(quizSummarySchema) });
export type ListQuizzesResponse = z.infer<typeof listQuizzesResponseSchema>;

export const quizResponseSchema = z.object({
  data: z.object({ id: z.string(), questions: z.array(quizQuestionSchema) }),
});
export type QuizResponse = z.infer<typeof quizResponseSchema>;
