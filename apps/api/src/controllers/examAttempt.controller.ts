import type { Request, Response } from 'express';
import { examAttemptRequestSchema, type ExamAttemptResponse } from '@tattva/contracts';
import { ApiError } from '../types/api';
import { getAdminClient } from '../integrations/supabase/client';
import { createWindowLimiter } from '../middleware/rateLimit';
import { recordExamAttempt } from '../repositories/examAttemptRepository';
import { findPublishedQuiz } from '../repositories/quizRepository';
import { scoreAnswers } from '../services/quizScoring';
import { requireQuizDatabase } from './quiz.controller';

const limiter = createWindowLimiter(60_000);
const ATTEMPTS_PER_MINUTE = 10;

export async function postExamAttempt(req: Request, res: Response<ExamAttemptResponse>): Promise<void> {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const { attemptId, quizId, answers } = examAttemptRequestSchema.parse(req.body);

  requireQuizDatabase();
  if (limiter.hit(req.auth.userId, ATTEMPTS_PER_MINUTE) !== null) {
    throw new ApiError(429, 'rate_limited', "You're going a bit fast. Try again in a minute.");
  }

  const quiz = await findPublishedQuiz(quizId);
  const result = quiz && scoreAnswers(quiz.questions, answers);
  if (!quiz || !result) {
    throw new ApiError(400, 'invalid_attempt', 'Answer every question of a published quiz before submitting.');
  }

  // Attempts are written by the server only; the user id comes from the verified token.
  const data = await recordExamAttempt(getAdminClient(), {
    userId: req.auth.userId,
    attemptId,
    quizRowId: quiz.rowId,
    quizId,
    ...result,
  });
  res.status(200).json({ data });
}
