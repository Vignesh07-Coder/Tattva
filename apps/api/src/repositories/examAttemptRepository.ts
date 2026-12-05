import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExamAttempt } from '@tattva/contracts';

export interface NewExamAttempt {
  userId: string;
  attemptId: string;
  /** Database id of the quiz, and its public slug. */
  quizRowId: string;
  quizId: string;
  score: number;
  total: number;
}

/** Stores an attempt once. Repeating the same attempt id returns the first record. */
export async function recordExamAttempt(admin: SupabaseClient, attempt: NewExamAttempt): Promise<ExamAttempt> {
  const { error } = await admin.from('exam_attempts').upsert(
    {
      user_id: attempt.userId,
      attempt_id: attempt.attemptId,
      quiz_id: attempt.quizRowId,
      score: attempt.score,
      total: attempt.total,
    },
    { onConflict: 'user_id,attempt_id', ignoreDuplicates: true },
  );
  if (error) throw new Error(`Failed to record attempt: ${error.message}`);

  const { data, error: readError } = await admin
    .from('exam_attempts')
    .select('attempt_id, score, total, completed_at')
    .eq('user_id', attempt.userId)
    .eq('attempt_id', attempt.attemptId)
    .single();
  if (readError || !data) throw new Error(`Failed to read attempt: ${readError?.message ?? 'not found'}`);

  return {
    attemptId: data.attempt_id,
    quizId: attempt.quizId,
    score: data.score,
    total: data.total,
    completedAt: data.completed_at,
  };
}
