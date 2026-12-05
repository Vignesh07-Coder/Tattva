import type { Request, Response } from 'express';
import type { ListExamsResponse } from '@tattva/contracts';
import { ApiError } from '../types/api';
import { createRequestScopedClient, isSupabaseAdminConfigured } from '../integrations/supabase/client';
import { listExamOutlines } from '../repositories/examRepository';
import { listExamIdsWithQuizzes } from '../repositories/quizRepository';

export async function getExams(req: Request, res: Response<ListExamsResponse>): Promise<void> {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const exams = await listExamOutlines(createRequestScopedClient(req.auth.accessToken));
  // A subject that only has quizzes is shown with its quizzes, not as a missing syllabus.
  const withQuizzes = isSupabaseAdminConfigured() ? await listExamIdsWithQuizzes() : new Set<string>();
  const data = exams.filter((exam) => exam.entries.length > 0 || !withQuizzes.has(exam.id));
  res.status(200).json({ data });
}
