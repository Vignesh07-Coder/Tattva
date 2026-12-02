import { z } from 'zod';

/**
 * Course enrollments (docs/MVP.md, Phase 1). Pressing "Inquire" on a
 * Masterclass course enrolls the learner; Workspaces lists their courses.
 * The keys are the curated courses we ship today. Phase 2 replaces them with
 * rows in a `courses` table.
 */
export const courseKeySchema = z.enum(['maths-for-ml', 'coa']);

export type CourseKey = z.infer<typeof courseKeySchema>;

export const enrollRequestSchema = z.object({
  courseKey: courseKeySchema,
});

export type EnrollRequest = z.infer<typeof enrollRequestSchema>;

export const enrollmentSchema = z.object({
  courseKey: courseKeySchema,
  enrolledAt: z.string(),
});

export type Enrollment = z.infer<typeof enrollmentSchema>;

export const listEnrollmentsResponseSchema = z.object({
  data: z.array(enrollmentSchema),
});

export type ListEnrollmentsResponse = z.infer<typeof listEnrollmentsResponseSchema>;

export const enrollResponseSchema = z.object({
  data: enrollmentSchema,
});

export type EnrollResponse = z.infer<typeof enrollResponseSchema>;
