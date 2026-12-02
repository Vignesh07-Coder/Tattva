import type { Request, Response } from 'express';
import { enrollRequestSchema, type EnrollResponse, type ListEnrollmentsResponse } from '@tattva/contracts';
import { ApiError } from '../types/api';
import { createRequestScopedClient } from '../integrations/supabase/client';
import { enrollUserInCourse, listEnrollmentsForUser } from '../repositories/enrollmentRepository';

export async function getEnrollments(req: Request, res: Response<ListEnrollmentsResponse>): Promise<void> {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const client = createRequestScopedClient(req.auth.accessToken);
  const data = await listEnrollmentsForUser(client, req.auth.userId);
  res.status(200).json({ data });
}

export async function postEnrollment(req: Request, res: Response<EnrollResponse>): Promise<void> {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const { courseKey } = enrollRequestSchema.parse(req.body);
  const client = createRequestScopedClient(req.auth.accessToken);
  const data = await enrollUserInCourse(client, req.auth.userId, courseKey);
  res.status(200).json({ data });
}
