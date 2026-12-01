import type { SupabaseClient } from '@supabase/supabase-js';
import type { LearningSourceSummary, SourceTextStatus } from '@tattva/contracts';
import { findLearningSourceById } from '../repositories/learningSourceRepository';
import { isStubLectureContent } from './lectureChapterService';

/** The two original demo sources, which also back inquiries on custom topics. */
export const ARENA_SOURCE_ID = '11111111-1111-4111-8111-111111111111';
export const ATTENTION_SOURCE_ID = '22222222-2222-4222-8222-222222222222';

export type ResolvedSource = LearningSourceSummary & { textStatus: SourceTextStatus };

function classify(source: LearningSourceSummary): ResolvedSource {
  const content = source.content ?? '';
  let textStatus: SourceTextStatus = 'provided';
  if (!content.trim()) {
    textStatus = 'none';
  } else if (source.sourceType === 'video') {
    // Lectures ship with a placeholder. Anything longer was written by the
    // offline chapter generator, so it is AI text rather than the lecture.
    textStatus = isStubLectureContent(content) ? 'none' : 'ai_generated';
  }
  return { ...source, textStatus };
}

/**
 * The source an inquiry really has. The same answer drives the source panel,
 * typed questions and voice, so none of them shows or cites text that is not
 * about the learner's topic.
 *
 * A source the learner chose is used as it is. The two legacy demo sources also
 * back inquiries on unrelated custom topics: there, the topic (inquiry title and
 * first question) decides, and an unrelated topic has no source text at all.
 */
export async function resolveSourceForInquiry(
  client: SupabaseClient,
  source: LearningSourceSummary,
  inquiryTitle: string | null,
  rootQuestion: string,
): Promise<ResolvedSource> {
  if (source.id !== ARENA_SOURCE_ID && source.id !== ATTENTION_SOURCE_ID) return classify(source);

  const title = inquiryTitle?.trim() ?? '';
  // Without a custom title the inquiry is about the demo source itself.
  if (!title) return classify(source);

  const mentions = (text: string, terms: string[]) =>
    terms.some((term) => text.toLowerCase().includes(term));

  const isTransformer =
    mentions(rootQuestion, ['transformer', 'vaswani', 'multi-head attention', 'self-attention']) ||
    mentions(title, ['transformer', 'attention is all you need']);
  const isArena =
    mentions(rootQuestion, ['arena', 'bump pointer']) ||
    (mentions(rootQuestion, ['allocator']) && mentions(rootQuestion, ['malloc'])) ||
    mentions(title, ['arena']);

  if (isTransformer || isArena) {
    const demoId = isTransformer ? ATTENTION_SOURCE_ID : ARENA_SOURCE_ID;
    const demo = demoId === source.id ? source : await findLearningSourceById(client, demoId);
    if (demo) return classify(demo);
  }

  return {
    ...source,
    title,
    description: 'No source material is attached to this topic.',
    content: '',
    sourceReference: '',
    textStatus: 'none',
  };
}
