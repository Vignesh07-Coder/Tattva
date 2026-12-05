import type { Request, Response } from 'express';
import { profileUpdateSchema, type MeResponse, type ProfileSummaryResponse } from '@tattva/contracts';
import { createRequestScopedClient, getAdminClient, isSupabaseAdminConfigured } from '../integrations/supabase/client';
import { saveProfile } from '../repositories/profileRepository';
import { getProfileSummary } from '../services/profileService';
import { ApiError } from '../types/api';

/**
 * GET /api/v1/me (docs/API_CONTRACTS.md). Echoes only the verified identity
 * the auth middleware attached — never a client-supplied value.
 */
export function getMe(req: Request, res: Response<MeResponse>): void {
  if (!req.auth) {
    throw new ApiError(401, 'missing_token', 'Authentication required');
  }

  res.status(200).json({
    data: {
      user: { id: req.auth.userId, isAnonymous: req.auth.isAnonymous },
    },
  });
}

function requireProfileDatabase(): void {
  if (!isSupabaseAdminConfigured()) {
    throw new ApiError(503, 'admin_database_not_configured', 'Set SUPABASE_SERVICE_ROLE_KEY in apps/api/.env.local to use profiles.');
  }
}

export async function getMyProfile(req: Request, res: Response<ProfileSummaryResponse>): Promise<void> {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  requireProfileDatabase();
  const client = createRequestScopedClient(req.auth.accessToken);
  res.status(200).json({ data: await getProfileSummary(client, req.auth.userId) });
}

export async function patchMyProfile(req: Request, res: Response<ProfileSummaryResponse>): Promise<void> {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const update = profileUpdateSchema.parse(req.body);
  requireProfileDatabase();
  await saveProfile(getAdminClient(), req.auth.userId, update);
  const client = createRequestScopedClient(req.auth.accessToken);
  res.status(200).json({ data: await getProfileSummary(client, req.auth.userId) });
}
