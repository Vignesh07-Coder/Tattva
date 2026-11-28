import { getMe, listInquiries } from './api-client';
import { getAccessToken } from './auth';

export interface WorkspaceSession {
  inquiryId: string | null;
  userId: string;
  isAnonymous: boolean;
}

let inFlight: Promise<WorkspaceSession> | null = null;

/**
 * Establishes an authenticated session (anonymous or signed-in) and checks
 * whether the user already has persisted inquiries, without auto-creating
 * a hardcoded demo inquiry.
 */
export function bootstrapSession(): Promise<WorkspaceSession> {
  if (!inFlight) {
    inFlight = resolveSession().catch((error: unknown) => {
      inFlight = null;
      throw error;
    });
  }

  return inFlight;
}

async function resolveSession(): Promise<WorkspaceSession> {
  await getAccessToken();
  const [me, existing] = await Promise.all([getMe(), listInquiries()]);
  const latest = existing.data[0] ?? null;

  return {
    inquiryId: latest ? latest.id : null,
    userId: me.data.user.id,
    isAnonymous: me.data.user.isAnonymous,
  };
}
