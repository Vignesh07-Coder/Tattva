import { describe, expect, it, vi } from 'vitest';

vi.mock('../integrations/supabase/client', () => ({
  getAdminClient: vi.fn(),
  isSupabaseAdminConfigured: () => false,
}));
vi.mock('../repositories/questionNodeRepository', () => ({ readStamina: vi.fn() }));
vi.mock('../repositories/staminaLedgerRepository', () => ({
  listAllNodesForUser: vi.fn(),
  upsertLedgerEntriesIfMissing: vi.fn(),
}));

import { computeTrapsResolvedInquiryIds } from './staminaAwardService';

function node(inquiryId: string, isTrap: boolean, trapResolvedAt: string | null = null) {
  return {
    id: `${inquiryId}-${Math.random()}`,
    inquiryId,
    parentNodeId: null,
    researchMode: false,
    isTrap,
    trapResolvedAt,
    createdAt: '2026-12-01T00:00:00.000Z',
  };
}

describe('computeTrapsResolvedInquiryIds', () => {
  it('lists only inquiries that raised a trap and resolved every one', () => {
    const ids = computeTrapsResolvedInquiryIds([
      node('no-trap', false),
      node('all-resolved', true, 'now'),
      node('all-resolved', true, 'now'),
      node('one-open', true, 'now'),
      node('one-open', true),
      node('open-then-resolved', true),
      node('open-then-resolved', true, 'now'),
    ]);

    expect(ids).toEqual(['all-resolved']);
  });
});
