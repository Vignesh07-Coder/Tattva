import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExamCategory, ExamOutline, ReviewStatus } from '@tattva/contracts';
import { getAdminClient } from '../integrations/supabase/client';
import { computeCoverage, type LinkedBlock } from '../services/coverage';

interface ExamRow {
  id: string;
  slug: string;
  category: ExamCategory;
  title: string;
  institution: string | null;
  programme: string | null;
  semester: number | null;
  exam_entries: Array<{
    id: string;
    section: string;
    position: number;
    syllabus_text: string;
    topic_id: string | null;
  }>;
}

interface LinkRow {
  topic_id: string;
  required: boolean;
  source_blocks: {
    review_status: ReviewStatus;
    source_versions: { published_at: string | null };
  };
}

/**
 * Every block linked to these topics. Uses the admin client on purpose: row
 * security hides unreviewed blocks from learners, which would overstate
 * coverage. Only library data is read, never anything owned by a learner.
 */
async function linkedBlocksByTopic(topicIds: string[]): Promise<Map<string, LinkedBlock[]>> {
  const byTopic = new Map<string, LinkedBlock[]>();
  if (topicIds.length === 0) return byTopic;

  const { data, error } = await getAdminClient()
    .from('topic_blocks')
    .select('topic_id, required, source_blocks!inner(review_status, source_versions!inner(published_at))')
    .in('topic_id', topicIds);
  if (error) throw new Error(`Failed to load topic coverage: ${error.message}`);

  for (const row of (data ?? []) as unknown as LinkRow[]) {
    const links = byTopic.get(row.topic_id) ?? [];
    links.push({
      required: row.required,
      reviewStatus: row.source_blocks.review_status,
      published: row.source_blocks.source_versions.published_at !== null,
    });
    byTopic.set(row.topic_id, links);
  }
  return byTopic;
}

/** All exams with their syllabus lines, read with the caller's own token. */
export async function listExamOutlines(client: SupabaseClient): Promise<ExamOutline[]> {
  const { data, error } = await client
    .from('exams')
    .select('id, slug, category, title, institution, programme, semester, exam_entries(id, section, position, syllabus_text, topic_id)')
    .order('title', { ascending: true });
  if (error) throw new Error(`Failed to list exams: ${error.message}`);

  const exams = (data ?? []) as unknown as ExamRow[];
  const topicIds = exams.flatMap((e) => e.exam_entries.flatMap((x) => (x.topic_id ? [x.topic_id] : [])));
  const links = await linkedBlocksByTopic([...new Set(topicIds)]);

  return exams.map(({ exam_entries, ...exam }) => ({
    ...exam,
    entries: [...exam_entries]
      .sort((a, b) => a.position - b.position)
      .map((entry) => ({
        id: entry.id,
        section: entry.section,
        position: entry.position,
        syllabusText: entry.syllabus_text,
        status: computeCoverage((entry.topic_id && links.get(entry.topic_id)) || []),
      })),
  }));
}
