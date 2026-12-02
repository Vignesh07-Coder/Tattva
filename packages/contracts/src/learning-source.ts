import { z } from 'zod';

/**
 * Contract for the curated `learning_sources` row, as embedded in
 * GET /api/v1/inquiries/:inquiryId and returned by GET /api/v1/sources.
 */
export const sourceTypeSchema = z.enum(['video', 'document', 'transcript']);
export const sourceDifficultySchema = z.enum(['Foundation', 'Intermediate', 'Full-Depth']);
/**
 * What the text in `content` is, so the UI never presents it as more than it is:
 * stored source text, AI-written notes, or nothing usable (empty or placeholder).
 */
export const sourceTextStatusSchema = z.enum(['provided', 'ai_generated', 'none']);
export type SourceTextStatus = z.infer<typeof sourceTextStatusSchema>;

export const learningSourceSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  content: z.string(),
  sourceType: sourceTypeSchema,
  sourceReference: z.string(),
  durationMinutes: z.number().int().min(1),
  category: z.string().nullable().optional(),
  playlistId: z.string().nullable().optional(),
  playlistTitle: z.string().nullable().optional(),
  youtubeId: z.string().nullable().optional(),
  difficulty: sourceDifficultySchema.nullable().optional(),
  sequenceOrder: z.number().int().nullable().optional(),
  keyConcepts: z.array(z.string()).optional(),
  /** Set on inquiry details; absent from the source list. */
  textStatus: sourceTextStatusSchema.optional(),
});

export type LearningSourceSummary = z.infer<typeof learningSourceSummarySchema>;

export const listSourcesResponseSchema = z.object({
  data: z.array(learningSourceSummarySchema),
});

export type ListSourcesResponse = z.infer<typeof listSourcesResponseSchema>;
