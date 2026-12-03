import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

// The admin client bypasses RLS: reading a learner's inquiries must never touch it.
const { getAdminClient } = vi.hoisted(() => ({ getAdminClient: vi.fn() }));
vi.mock('../integrations/supabase/client', () => ({
  getAdminClient,
  isSupabaseAdminConfigured: () => true,
}));

import { findInquiryByIdForUser, listInquiriesForUser } from './inquiryRepository';

const ME = 'a0a0a0a0-0000-4000-8000-000000000001';
const OTHER = 'b0b0b0b0-0000-4000-8000-000000000002';

const row = (id: string, userId: string) => ({
  id,
  user_id: userId,
  learning_source_id: 'c0c0c0c0-0000-4000-8000-000000000003',
  title: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
});
const rows = [row('mine', ME), row('theirs', OTHER)];

/** A query builder that applies `.eq` filters to the rows above. */
function fakeClient(): SupabaseClient {
  const query = (filtered: typeof rows) => ({
    select: () => query(filtered),
    eq: (column: keyof (typeof rows)[number], value: string) =>
      query(filtered.filter((r) => r[column] === value)),
    order: () => Promise.resolve({ data: filtered, error: null }),
    maybeSingle: () => Promise.resolve({ data: filtered[0] ?? null, error: null }),
  });
  return { from: () => query(rows) } as unknown as SupabaseClient;
}

describe('inquiry ownership', () => {
  beforeEach(() => {
    getAdminClient.mockReset();
    getAdminClient.mockImplementation(() => fakeClient());
  });

  it('lists only the caller’s inquiries', async () => {
    const result = await listInquiriesForUser(fakeClient(), ME);

    expect(result.map((i) => i.id)).toEqual(['mine']);
    expect(getAdminClient).not.toHaveBeenCalled();
  });

  it('does not return or take over another user’s inquiry', async () => {
    expect(await findInquiryByIdForUser(fakeClient(), 'theirs', ME)).toBeNull();
    expect(getAdminClient).not.toHaveBeenCalled();
  });

  it('returns the caller’s own inquiry', async () => {
    expect((await findInquiryByIdForUser(fakeClient(), 'mine', ME))?.userId).toBe(ME);
  });
});
