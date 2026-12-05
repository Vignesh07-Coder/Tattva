import { z } from 'zod';

/**
 * A finished practice quiz. The client sends the chosen option text for every
 * question and the server computes the score; a client-sent score is ignored.
 */
export const examAttemptRequestSchema = z.object({
  /** Chosen by the client, so a resend is recognised as the same attempt. */
  attemptId: z.uuid(),
  quizId: z.string().min(1).max(64),
  /** Question id to the text of the chosen option. */
  answers: z.record(z.string().max(64), z.string().max(2000)),
});

export type ExamAttemptRequest = z.infer<typeof examAttemptRequestSchema>;

export const examAttemptSchema = z.object({
  attemptId: z.string(),
  quizId: z.string(),
  score: z.number().int(),
  total: z.number().int(),
  completedAt: z.string(),
});

export type ExamAttempt = z.infer<typeof examAttemptSchema>;

export const examAttemptResponseSchema = z.object({
  data: examAttemptSchema,
});

export type ExamAttemptResponse = z.infer<typeof examAttemptResponseSchema>;
