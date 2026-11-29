/**
 * Writes textbook chapters for curated NPTEL lectures into `learning_sources`.
 * Each generated chapter is one paid Sarvam call, so nothing runs by default.
 *
 *   npx tsx scripts/enrich-nptel-chapters.ts <learningSourceId> [more ids...]
 *
 * A lecture whose YouTube transcript cannot be fetched is skipped. Pass
 * --allow-without-transcript to write it from the title and summary anyway;
 * check such chapters for accuracy before learners rely on them.
 */
import '../src/config/env';
import { NPTEL_CURRICULUM_SOURCES } from '../src/data/nptelCurriculum';
import {
  ensureCuratedSourceExists,
  findLearningSourceById,
} from '../src/repositories/learningSourceRepository';
import { getAdminClient, isSupabaseAdminConfigured } from '../src/integrations/supabase/client';
import {
  generateLectureChapter,
  isStubLectureContent,
} from '../src/services/lectureChapterService';

async function main() {
  const args = process.argv.slice(2);
  const allowWithoutTranscript = args.includes('--allow-without-transcript');
  const ids = args.filter((arg) => !arg.startsWith('--'));
  if (ids.length === 0) {
    console.error('Pass one or more learning source ids, e.g. 10000000-0000-4000-8000-000000000053');
    process.exit(1);
  }
  if (!isSupabaseAdminConfigured()) {
    console.error('SUPABASE_SERVICE_ROLE_KEY is required in apps/api/.env.local');
    process.exit(1);
  }

  const admin = getAdminClient();
  for (const id of ids) {
    const curated = NPTEL_CURRICULUM_SOURCES.find((s) => s.id === id);
    if (!curated) {
      console.log(`[SKIP] ${id}: not a curated lecture`);
      continue;
    }

    await ensureCuratedSourceExists(id);
    const existing = await findLearningSourceById(admin, id);
    if (existing && !isStubLectureContent(existing.content)) {
      console.log(`[SKIP] ${curated.title}: already has a chapter`);
      continue;
    }

    const result = await generateLectureChapter(id, { allowWithoutTranscript });
    if (result.status === 'generated') {
      const words = result.content.split(/\s+/).length;
      const basis = result.usedTranscript ? 'from transcript' : 'WITHOUT transcript';
      console.log(`[OK]   ${curated.title}: ${words} words, ${basis}`);
    } else {
      console.log(`[SKIP] ${curated.title}: ${result.status}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
