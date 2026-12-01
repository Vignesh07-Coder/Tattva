import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { consumeAiQuota, ingestCommunityContent } = vi.hoisted(() => ({
  consumeAiQuota: vi.fn(),
  ingestCommunityContent: vi.fn(),
}));

vi.mock('../repositories/aiUsageRepository', () => ({ consumeAiQuota, refundAiQuota: vi.fn() }));
vi.mock('../services/communityIngestionService', () => ({ ingestCommunityContent }));
vi.mock('../integrations/supabase/client', () => ({
  createRequestScopedClient: vi.fn(),
  getAdminClient: vi.fn(),
  isSupabaseAdminConfigured: () => true,
}));
vi.mock('../middleware/auth.middleware', () => ({
  requireAuth: (req: { auth?: unknown }, _res: unknown, next: () => void) => {
    req.auth = { userId: 'user-1', isAnonymous: true, accessToken: 'token' };
    next();
  },
}));

import { createApp } from '../app';

const BODY = { mode: 'markdown', rawText: 'x'.repeat(60), category: 'COA' };

beforeEach(() => vi.clearAllMocks());

describe('POST /api/v1/community/ingest', () => {
  it('does not call the model once the daily budget is spent', async () => {
    consumeAiQuota.mockResolvedValue({ allowed: false, reason: 'service_at_capacity', used: null, limit: 25 });

    const res = await request(createApp()).post('/api/v1/community/ingest').send(BODY);

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('service_at_capacity');
    expect(ingestCommunityContent).not.toHaveBeenCalled();
  });

  it('spends one unit of the question quota', async () => {
    consumeAiQuota.mockResolvedValue({ allowed: true, reason: null, used: 1, limit: 25 });
    ingestCommunityContent.mockResolvedValue({
      title: 't', subtitle: 's', category: 'COA', tags: [], highlights: [], contentMarkdown: 'c', sourceUrl: null,
    });

    const res = await request(createApp()).post('/api/v1/community/ingest').send(BODY);

    expect(res.status).toBe(200);
    expect(consumeAiQuota).toHaveBeenCalledWith('user-1', 'question', 25, expect.any(Number));
  });
});
