import type { SupabaseClient } from '@supabase/supabase-js';
import { courseKeySchema, type CourseKey, type Enrollment } from '@tattva/contracts';

interface EnrollmentRow {
  course_key: string;
  enrolled_at: string;
}

function mapRow(row: EnrollmentRow): Enrollment | null {
  // A key the API no longer knows (a removed course) is skipped, not an error.
  const key = courseKeySchema.safeParse(row.course_key);
  return key.success ? { courseKey: key.data, enrolledAt: row.enrolled_at } : null;
}

/**
 * `course_enrollments` data access. Uses the request-scoped (RLS-protected)
 * client, so rows are limited to the caller; every query also filters by
 * `user_id` as the second authorization layer (docs/ARCHITECTURE.md §6.2).
 */
export async function listEnrollmentsForUser(client: SupabaseClient, userId: string): Promise<Enrollment[]> {
  const { data, error } = await client
    .from('course_enrollments')
    .select('course_key, enrolled_at')
    .eq('user_id', userId)
    .order('enrolled_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to list enrollments: ${error.message}`);
  }

  return (data ?? []).map(mapRow).filter((e): e is Enrollment => e !== null);
}

/** Enrolls the user. Repeating the call keeps the first enrollment date. */
export async function enrollUserInCourse(
  client: SupabaseClient,
  userId: string,
  courseKey: CourseKey,
): Promise<Enrollment> {
  const { error } = await client
    .from('course_enrollments')
    .upsert({ user_id: userId, course_key: courseKey }, { onConflict: 'user_id,course_key', ignoreDuplicates: true });

  if (error) {
    throw new Error(`Failed to enroll in course: ${error.message}`);
  }

  const { data, error: readError } = await client
    .from('course_enrollments')
    .select('course_key, enrolled_at')
    .eq('user_id', userId)
    .eq('course_key', courseKey)
    .single();

  const enrollment = data ? mapRow(data) : null;
  if (readError || !enrollment) {
    throw new Error(`Failed to read enrollment: ${readError?.message ?? 'not found'}`);
  }

  return enrollment;
}
