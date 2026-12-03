import { z } from 'zod';

/**
 * Library data model (docs/MVP.md, Phase 2). These mirror the tables in
 * `20261203120000_library_data_model.sql`. Topics and source blocks exist
 * once; courses, exams and workspace forks point at them.
 */

const slugSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export const topicSchema = z.object({
  id: z.uuid(),
  slug: slugSchema,
  subject: z.string().min(1),
  title: z.string().min(1),
});
export type Topic = z.infer<typeof topicSchema>;

/** No rights basis means no import: author, origin and licence are required. */
export const sourceWorkSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1),
  authors: z.string().min(1),
  originUrl: z.url(),
  licence: z.string().min(1),
  licenceUrl: z.url(),
});
export type SourceWork = z.infer<typeof sourceWorkSchema>;

/** Library text is never AI-generated, so there is no AI extraction method. */
export const extractionMethodSchema = z.enum(['latex_parser', 'manual']);
export type ExtractionMethod = z.infer<typeof extractionMethodSchema>;

export const sourceVersionSchema = z.object({
  id: z.uuid(),
  workId: z.uuid(),
  versionLabel: z.string().min(1),
  checksumSha256: z.string().regex(/^[0-9a-f]{64}$/),
  extractionMethod: extractionMethodSchema,
  publishedAt: z.string().nullable(),
});
export type SourceVersion = z.infer<typeof sourceVersionSchema>;

export const blockKindSchema = z.enum([
  'definition',
  'theorem',
  'proof',
  'example',
  'exercise',
  'prose',
]);
export type BlockKind = z.infer<typeof blockKindSchema>;

export const reviewStatusSchema = z.enum(['pending', 'approved', 'rejected']);
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;

export const sourceBlockSchema = z.object({
  id: z.uuid(),
  versionId: z.uuid(),
  stableKey: z.string().min(1),
  kind: blockKindSchema,
  sectionRef: z.string().min(1),
  position: z.int().positive(),
  content: z.string().min(1),
  reviewStatus: reviewStatusSchema,
});
export type SourceBlock = z.infer<typeof sourceBlockSchema>;

/** Computed from the library, never typed by hand. */
export const coverageStatusSchema = z.enum(['ready', 'partial', 'no_source']);
export type CoverageStatus = z.infer<typeof coverageStatusSchema>;

export const examCategorySchema = z.enum(['semester', 'competitive']);
export type ExamCategory = z.infer<typeof examCategorySchema>;

export const examSchema = z
  .object({
    id: z.uuid(),
    slug: slugSchema,
    category: examCategorySchema,
    title: z.string().min(1),
    institution: z.string().min(1).nullable(),
    programme: z.string().nullable(),
    semester: z.int().min(1).max(12).nullable(),
    syllabusYear: z.int().nullable(),
    syllabusUrl: z.url().nullable(),
  })
  .refine((e) => e.category !== 'semester' || (e.institution !== null && e.semester !== null), {
    message: 'A semester exam needs an institution and a semester',
  });
export type Exam = z.infer<typeof examSchema>;

/** One line of a syllabus. `topicId` is null until it is mapped to a topic. */
export const examEntrySchema = z.object({
  id: z.uuid(),
  examId: z.uuid(),
  section: z.string().min(1),
  position: z.int().positive(),
  syllabusText: z.string().min(1),
  topicId: z.uuid().nullable(),
});
export type ExamEntry = z.infer<typeof examEntrySchema>;

export const examOutlineEntrySchema = z.object({
  id: z.uuid(),
  section: z.string(),
  position: z.int().positive(),
  syllabusText: z.string(),
  status: coverageStatusSchema,
});
export type ExamOutlineEntry = z.infer<typeof examOutlineEntrySchema>;

/** An exam with its syllabus lines. No entries means no syllabus has been added. */
export const examOutlineSchema = z.object({
  id: z.uuid(),
  slug: slugSchema,
  category: examCategorySchema,
  title: z.string(),
  institution: z.string().nullable(),
  programme: z.string().nullable(),
  semester: z.int().nullable(),
  entries: z.array(examOutlineEntrySchema),
});
export type ExamOutline = z.infer<typeof examOutlineSchema>;

export const listExamsResponseSchema = z.object({ data: z.array(examOutlineSchema) });
export type ListExamsResponse = z.infer<typeof listExamsResponseSchema>;

/** The learner's own copy of one library block. */
export const workspaceForkSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  sourceBlockId: z.uuid(),
  content: z.string().max(50000),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type WorkspaceFork = z.infer<typeof workspaceForkSchema>;
