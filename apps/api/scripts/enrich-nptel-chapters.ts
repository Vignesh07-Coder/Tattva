import '../src/config/env';
import { NPTEL_CURRICULUM_SOURCES } from '../src/data/nptelCurriculum';
import { ensureCuratedSourceExists, findLearningSourceById } from '../src/repositories/learningSourceRepository';
import { getAdminClient, isSupabaseAdminConfigured } from '../src/integrations/supabase/client';
import {
  ensureLectureChapterContent,
  isStubLectureContent,
} from '../src/services/lectureChapterService';

async function main() {
  if (!isSupabaseAdminConfigured()) {
    console.error('SUPABASE_SERVICE_ROLE_KEY is required in apps/api/.env.local');
    process.exit(1);
  }

  const maths = NPTEL_CURRICULUM_SOURCES.filter((s) => s.category === 'Maths for ML').slice(0, 8);
  const coa = NPTEL_CURRICULUM_SOURCES.filter((s) => s.category === 'COA').slice(0, 7);
  const batch = [...maths, ...coa];

  const admin = getAdminClient();
  let enriched = 0;
  let skipped = 0;

  for (const item of batch) {
    await ensureCuratedSourceExists(item.id);
    const existing = await findLearningSourceById(admin, item.id);
    const currentContent = existing?.content ?? item.content;

    if (!isStubLectureContent(currentContent)) {
      console.log(`[SKIP] ${item.title} (${currentContent.split(/\s+/).length} words)`);
      skipped += 1;
      continue;
    }

    console.log(`[GEN]  ${item.title}...`);
    const chapter = await ensureLectureChapterContent(item.id, currentContent);
    const words = chapter.split(/\s+/).length;
    console.log(`[OK]   ${item.title} -> ${words} words`);
    enriched += 1;
  }

  console.log(`Done. Enriched: ${enriched}, Skipped: ${skipped}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
