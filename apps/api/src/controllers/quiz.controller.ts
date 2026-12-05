import type { Request, Response } from 'express';
import type { ListQuizzesResponse, QuizResponse } from '@tattva/contracts';
import { ApiError } from '../types/api';
import { isSupabaseAdminConfigured } from '../integrations/supabase/client';
import { findPublishedQuiz, listPublishedQuizzes } from '../repositories/quizRepository';

export function requireQuizDatabase(): void {
  if (!isSupabaseAdminConfigured()) {
    throw new ApiError(503, 'admin_database_not_configured', 'Set SUPABASE_SERVICE_ROLE_KEY in apps/api/.env.local to use quizzes.');
  }
}

export async function getQuizzes(_req: Request, res: Response<ListQuizzesResponse>): Promise<void> {
  requireQuizDatabase();
  res.status(200).json({ data: await listPublishedQuizzes() });
}

export async function getQuiz(req: Request, res: Response<QuizResponse>): Promise<void> {
  requireQuizDatabase();
  const slug = String(req.params.quizId);
  const quiz = await findPublishedQuiz(slug);
  if (!quiz) throw new ApiError(404, 'quiz_not_found', 'Quiz not found');
  res.status(200).json({ data: { id: slug, questions: quiz.questions } });
}
