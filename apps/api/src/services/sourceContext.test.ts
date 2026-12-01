import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findLearningSourceById } = vi.hoisted(() => ({ findLearningSourceById: vi.fn() }));
vi.mock('../repositories/learningSourceRepository', () => ({ findLearningSourceById }));
vi.mock('../integrations/supabase/client', () => ({ getAdminClient: vi.fn() }));

import { ARENA_SOURCE_ID, ATTENTION_SOURCE_ID, resolveSourceForInquiry } from './sourceContext';

const client = {} as Parameters<typeof resolveSourceForInquiry>[0];

function source(overrides: Record<string, unknown> = {}) {
  return {
    id: '10000000-0000-4000-8000-000000000053',
    title: 'Lec 40 SVM with Kernel Function',
    description: 'desc',
    content: 'Use this lecture alongside the embedded NPTEL video to explore derivations.',
    sourceType: 'video' as const,
    sourceReference: 'https://www.youtube.com/watch?v=x',
    durationMinutes: 29,
    ...overrides,
  };
}

const arena = () =>
  source({
    id: ARENA_SOURCE_ID,
    title: 'Memory Arena Allocators',
    content: 'An arena hands out memory with a bump pointer.',
    sourceType: 'transcript' as const,
    sourceReference: 'seed/memory-arena-allocators.txt',
  });

beforeEach(() => vi.clearAllMocks());

describe('resolveSourceForInquiry', () => {
  it('reports a placeholder lecture as having no source text', async () => {
    const resolved = await resolveSourceForInquiry(client, source(), 'Kernels?', 'Why kernels?');

    expect(resolved).toMatchObject({ title: 'Lec 40 SVM with Kernel Function', textStatus: 'none' });
  });

  it('reports long lecture text as AI-written, never as source text', async () => {
    const chapter = source({ content: '## Chapter\n' + 'Derivation. '.repeat(200) });

    const resolved = await resolveSourceForInquiry(client, chapter, null, '');

    expect(resolved.textStatus).toBe('ai_generated');
  });

  it('reports a stored document as source text', async () => {
    const document = source({ sourceType: 'document' as const, content: 'Notes on paging.' });

    const resolved = await resolveSourceForInquiry(client, document, 'Paging', 'What is paging?');

    expect(resolved).toMatchObject({ textStatus: 'provided', content: 'Notes on paging.' });
  });

  it('gives an unrelated topic on a demo source no text, reference or demo title', async () => {
    const resolved = await resolveSourceForInquiry(client, arena(), 'B-trees', 'What is a B-tree?');

    expect(resolved).toMatchObject({ title: 'B-trees', content: '', sourceReference: '', textStatus: 'none' });
    expect(findLearningSourceById).not.toHaveBeenCalled();
  });

  it('keeps the demo source for an untitled inquiry and for a matching topic', async () => {
    const untitled = await resolveSourceForInquiry(client, arena(), null, 'How is memory freed?');
    const matching = await resolveSourceForInquiry(client, arena(), 'Arenas', 'How is memory freed?');

    for (const resolved of [untitled, matching]) {
      expect(resolved).toMatchObject({ title: 'Memory Arena Allocators', textStatus: 'provided' });
    }
  });

  it('does not show the allocator text for a transformer topic when the paper is missing', async () => {
    findLearningSourceById.mockResolvedValue(null);

    const resolved = await resolveSourceForInquiry(client, arena(), 'Transformers', 'Why attention?');

    expect(findLearningSourceById).toHaveBeenCalledWith(client, ATTENTION_SOURCE_ID);
    expect(resolved).toMatchObject({ content: '', textStatus: 'none' });
  });
});
