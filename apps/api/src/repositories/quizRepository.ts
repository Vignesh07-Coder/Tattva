import type { QuizQuestion, QuizSummary } from '@tattva/contracts';
import { getAdminClient } from '../integrations/supabase/client';
import { arrangeOptions } from '../services/quizScoring';
import type { BadgeQuiz } from '../services/badges';

/**
 * Quiz content. The tables are closed to browsers, so this uses the admin
 * client. Only published library content is read, nothing owned by a learner.
 */
interface SummaryRow {
  slug: string;
  title: string;
  unit_position: number | null;
  exams: QuizSummary['subject'];
  quiz_questions: Array<{ count: number }>;
}

export async function listPublishedQuizzes(): Promise<QuizSummary[]> {
  const { data, error } = await getAdminClient()
    .from('quizzes')
    .select('slug, title, unit_position, exams!inner(slug, title, institution, semester), quiz_questions(count)')
    .eq('status', 'published')
    .order('position', { ascending: true })
    .order('slug', { ascending: true });
  if (error) throw new Error(`Failed to list quizzes: ${error.message}`);

  return ((data ?? []) as unknown as SummaryRow[]).map((row) => ({
    id: row.slug,
    title: row.title,
    unit: row.unit_position,
    questionCount: row.quiz_questions[0]?.count ?? 0,
    subject: row.exams,
  }));
}

interface QuestionRow {
  option_order: number[] | null;
  questions: {
    slug: string;
    prompt: string;
    options: string[];
    answer_index: number;
    explanation: string;
    explanation_origin: QuizQuestion['explanationOrigin'];
  };
}

/** A published quiz with its questions in order, or null. */
export async function findPublishedQuiz(slug: string): Promise<{ rowId: string; questions: QuizQuestion[] } | null> {
  const admin = getAdminClient();
  const { data: quiz, error } = await admin
    .from('quizzes')
    .select('id')
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();
  if (error) throw new Error(`Failed to load quiz: ${error.message}`);
  if (!quiz) return null;

  const { data, error: questionError } = await admin
    .from('quiz_questions')
    .select('option_order, questions!inner(slug, prompt, options, answer_index, explanation, explanation_origin)')
    .eq('quiz_id', quiz.id)
    .order('position', { ascending: true });
  if (questionError) throw new Error(`Failed to load quiz questions: ${questionError.message}`);

  const questions = ((data ?? []) as unknown as QuestionRow[]).map(({ option_order, questions: q }) => ({
    id: q.slug,
    question: q.prompt,
    ...arrangeOptions(q.options, q.answer_index, option_order),
    explanation: q.explanation,
    explanationOrigin: q.explanation_origin,
  }));
  return { rowId: quiz.id as string, questions };
}

/**
 * Exams that have quizzes. Returns none if the quiz tables cannot be read (for
 * example before the migration), so the syllabus list keeps working.
 */
export async function listExamIdsWithQuizzes(): Promise<Set<string>> {
  const { data, error } = await getAdminClient().from('quizzes').select('exam_id');
  return new Set(error ? [] : (data ?? []).map((row) => row.exam_id as string));
}

export interface QuizTitle {
  rowId: string;
  quizId: string;
  quizTitle: string;
  subjectTitle: string;
}

/** Names of the given quizzes that are still published. */
export async function listPublishedQuizTitles(rowIds: string[]): Promise<QuizTitle[]> {
  if (rowIds.length === 0) return [];
  const { data, error } = await getAdminClient()
    .from('quizzes')
    .select('id, slug, title, exams!inner(title)')
    .eq('status', 'published')
    .in('id', rowIds);
  if (error) throw new Error(`Failed to load quiz titles: ${error.message}`);
  return ((data ?? []) as unknown as Array<{ id: string; slug: string; title: string; exams: { title: string } }>).map(
    (row) => ({ rowId: row.id, quizId: row.slug, quizTitle: row.title, subjectTitle: row.exams.title }),
  );
}

/** Published and archived quizzes, so retiring a quiz never takes a badge away. */
export async function listQuizzesForBadges(): Promise<BadgeQuiz[]> {
  const { data, error } = await getAdminClient()
    .from('quizzes')
    .select('id, exam_id, unit_position')
    .neq('status', 'draft');
  if (error) throw new Error(`Failed to load quizzes: ${error.message}`);
  return (data ?? []).map((row) => ({
    rowId: row.id as string,
    examId: row.exam_id as string,
    unit: row.unit_position as number | null,
  }));
}
