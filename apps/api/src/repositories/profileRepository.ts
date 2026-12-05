import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProfileIdentity, ProfileUpdate } from '@tattva/contracts';

/** Reads use the caller's token (RLS) and also filter by user id. */
export interface ProfileRow {
  display_name: string | null;
  college: string | null;
  branch: ProfileIdentity['branch'];
  semester: number | null;
}

export async function findProfile(client: SupabaseClient, userId: string): Promise<ProfileRow | null> {
  const { data, error } = await client
    .from('profiles')
    .select('display_name, college, branch, semester')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load profile: ${error.message}`);
  return data as ProfileRow | null;
}

/** Writes go through the server only; `userId` must be the verified caller. */
export async function saveProfile(admin: SupabaseClient, userId: string, update: ProfileUpdate): Promise<void> {
  const { error } = await admin.from('profiles').upsert({
    user_id: userId,
    display_name: update.displayName,
    college: update.college || null,
    branch: update.branch,
    semester: update.semester,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Failed to save profile: ${error.message}`);
}

export async function listAttempts(
  client: SupabaseClient,
  userId: string,
): Promise<Array<{ quizRowId: string; scorePct: number; completedAt: string }>> {
  const { data, error } = await client
    .from('exam_attempts')
    .select('quiz_id, score_pct, completed_at')
    .eq('user_id', userId);
  if (error) throw new Error(`Failed to load attempts: ${error.message}`);
  return (data ?? []).map((row) => ({ quizRowId: row.quiz_id as string, scorePct: Number(row.score_pct), completedAt: row.completed_at as string }));
}
