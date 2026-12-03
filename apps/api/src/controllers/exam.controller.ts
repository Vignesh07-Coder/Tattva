import type { Request, Response } from 'express';
import type { ListExamsResponse } from '@tattva/contracts';
import { ApiError } from '../types/api';
import { createRequestScopedClient } from '../integrations/supabase/client';
import { listExamOutlines } from '../repositories/examRepository';

export async function getExams(req: Request, res: Response<ListExamsResponse>): Promise<void> {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const data = await listExamOutlines(createRequestScopedClient(req.auth.accessToken));
  res.status(200).json({ data });
}
