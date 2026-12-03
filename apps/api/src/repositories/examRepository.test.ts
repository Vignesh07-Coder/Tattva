import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const { getAdminClient } = vi.hoisted(() => ({ getAdminClient: vi.fn() }));
vi.mock('../integrations/supabase/client', () => ({ getAdminClient }));

import { listExamOutlines } from './examRepository';

const entry = (position: number, topicId: string | null) => ({
  id: `e${position}`,
  section: 'Unit 1',
  position,
  syllabus_text: `line ${position}`,
  topic_id: topicId,
});

function client(entries: ReturnType<typeof entry>[]): SupabaseClient {
  const exam = { id: 'x', slug: 's', category: 'semester', title: 'T', institution: 'I', programme: null, semester: 3 };
  return {
    from: () => ({
      select: () => ({ order: async () => ({ data: [{ ...exam, exam_entries: entries }], error: null }) }),
    }),
  } as unknown as SupabaseClient;
}

const link = (topicId: string, reviewStatus: string) => ({
  topic_id: topicId,
  required: true,
  source_blocks: { review_status: reviewStatus, source_versions: { published_at: '2026-01-01' } },
});

describe('listExamOutlines', () => {
  beforeEach(() => getAdminClient.mockReset());

  it('orders lines and marks unmapped ones as having no source', async () => {
    const [exam] = await listExamOutlines(client([entry(2, null), entry(1, null)]));

    expect(exam?.entries.map((e) => [e.position, e.status])).toEqual([
      [1, 'no_source'],
      [2, 'no_source'],
    ]);
    expect(getAdminClient).not.toHaveBeenCalled();
  });

  it('computes status from every linked block, including unreviewed ones', async () => {
    getAdminClient.mockReturnValue({
      from: () => ({
        select: () => ({
          in: async () => ({
            data: [link('a', 'approved'), link('b', 'approved'), link('b', 'pending')],
            error: null,
          }),
        }),
      }),
    });

    const [exam] = await listExamOutlines(client([entry(1, 'a'), entry(2, 'b')]));

    expect(exam?.entries.map((e) => e.status)).toEqual(['ready', 'partial']);
  });
});
