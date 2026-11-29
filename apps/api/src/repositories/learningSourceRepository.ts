import type { SupabaseClient } from '@supabase/supabase-js';
import type { LearningSourceSummary } from '@tattva/contracts';
import { NPTEL_CURRICULUM_SOURCES } from '../data/nptelCurriculum';
import { getAdminClient, isSupabaseAdminConfigured } from '../integrations/supabase/client';

interface LearningSourceRow {
  id: string;
  title: string;
  description: string;
  content: string;
  source_type: 'video' | 'document' | 'transcript';
  source_reference: string;
  duration_minutes: number;
  category?: string | null;
  playlist_id?: string | null;
  playlist_title?: string | null;
  youtube_id?: string | null;
  difficulty?: 'Foundation' | 'Intermediate' | 'Full-Depth' | null;
  sequence_order?: number | null;
  key_concepts?: string[] | null;
}

function mapRow(row: LearningSourceRow): LearningSourceSummary {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    content: row.content,
    sourceType: row.source_type,
    sourceReference: row.source_reference,
    durationMinutes: row.duration_minutes,
    category: row.category ?? null,
    playlistId: row.playlist_id ?? null,
    playlistTitle: row.playlist_title ?? null,
    youtubeId: row.youtube_id ?? null,
    difficulty: row.difficulty ?? null,
    sequenceOrder: row.sequence_order ?? null,
    keyConcepts: row.key_concepts ?? [],
  };
}

export async function findLearningSourceById(
  client: SupabaseClient,
  id: string,
): Promise<LearningSourceSummary | null> {
  const { data, error } = await client
    .from('learning_sources')
    .select('id, title, description, content, source_type, source_reference, duration_minutes')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load learning source ${id}: ${error.message}`);
  }

  return data ? mapRow(data) : null;
}

/**
 * Ensures a curated NPTEL source (or newly ingested source) exists in `learning_sources`
 * so `inquiries.learning_source_id` foreign key constraint is satisfied.
 */
export async function ensureCuratedSourceExists(id: string): Promise<LearningSourceSummary | null> {
  const curated = NPTEL_CURRICULUM_SOURCES.find((s) => s.id === id);
  if (!curated) return null;

  if (isSupabaseAdminConfigured()) {
    const admin = getAdminClient();
    const { error } = await admin
      .from('learning_sources')
      .upsert(
        {
          id: curated.id,
          title: curated.title,
          description: curated.description,
          content: curated.content,
          source_type: curated.sourceType,
          source_reference: curated.sourceReference,
          duration_minutes: curated.durationMinutes,
          category: curated.category,
          playlist_id: curated.playlistId,
          playlist_title: curated.playlistTitle,
          youtube_id: curated.youtubeId,
          difficulty: curated.difficulty,
          sequence_order: curated.sequenceOrder,
          key_concepts: curated.keyConcepts,
        },
        { onConflict: 'id', ignoreDuplicates: true },
      );
    // Without the row, creating the inquiry would fail later on the foreign key.
    if (error) {
      throw new Error(`Failed to add curated learning source ${id}: ${error.message}`);
    }
  }
  return curated;
}

export async function createLearningSource(input: {
  title: string;
  description: string;
  content: string;
  sourceType: 'video' | 'document' | 'transcript';
  sourceReference: string;
  durationMinutes?: number;
}): Promise<LearningSourceSummary> {
  if (!isSupabaseAdminConfigured()) {
    throw new Error('Supabase admin client is required to persist new learning sources.');
  }
  const admin = getAdminClient();
  const { data, error } = await admin
    .from('learning_sources')
    .insert({
      title: input.title,
      description: input.description,
      content: input.content,
      source_type: input.sourceType,
      source_reference: input.sourceReference,
      duration_minutes: Math.max(25, input.durationMinutes ?? 30),
    })
    .select('id, title, description, content, source_type, source_reference, duration_minutes')
    .single();

  if (error || !data) {
    throw new Error(`Failed to create learning source: ${error?.message ?? 'unknown error'}`);
  }
  return mapRow(data);
}

export function listCuratedSources(category?: string): LearningSourceSummary[] {
  if (!category || category === 'All') {
    return NPTEL_CURRICULUM_SOURCES;
  }
  return NPTEL_CURRICULUM_SOURCES.filter((s) => s.category === category);
}
