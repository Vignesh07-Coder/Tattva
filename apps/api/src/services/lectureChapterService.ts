import { env } from '../config/env';
import { NPTEL_CURRICULUM_SOURCES } from '../data/nptelCurriculum';
import { getAdminClient, isSupabaseAdminConfigured } from '../integrations/supabase/client';
import { logger } from '../utils/logger';

const endpoint = 'https://api.sarvam.ai/v1/chat/completions';
const model = 'sarvam-105b';

const STUB_MARKER = 'Use this lecture alongside the embedded NPTEL video to explore derivations';

export function isStubLectureContent(content?: string | null): boolean {
  const trimmed = (content ?? '').trim();
  return trimmed.length < 1500 || trimmed.includes(STUB_MARKER);
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseTimedTextXml(xml: string): string {
  const segments: string[] = [];
  const regex = /<text\b[^>]*>([\s\S]*?)<\/text>/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const cleaned = decodeXmlEntities(match[1] ?? '');
    if (cleaned) segments.push(cleaned);
  }
  return segments.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Fetches English YouTube captions (`captionTracks`) for a lecture video.
 * Returns null gracefully if captions are unavailable or unreachable.
 */
export async function fetchYoutubeTranscript(youtubeId: string): Promise<string | null> {
  try {
    const watchRes = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!watchRes.ok) return null;
    const html = await watchRes.text();

    const match = html.match(/"captionTracks":(\[[\s\S]*?\])/);
    if (!match?.[1]) return null;

    const tracks = JSON.parse(match[1]) as Array<{
      baseUrl?: string;
      languageCode?: string;
      kind?: string;
    }>;
    if (!Array.isArray(tracks) || tracks.length === 0) return null;

    const preferred =
      tracks.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ??
      tracks.find((t) => t.languageCode?.startsWith('en')) ??
      tracks[0];

    if (!preferred?.baseUrl) return null;

    const captionRes = await fetch(preferred.baseUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!captionRes.ok) return null;

    const xml = await captionRes.text();
    const transcript = parseTimedTextXml(xml);
    return transcript.length >= 80 ? transcript.slice(0, 22_000) : null;
  } catch (err) {
    logger.warn({ err, youtubeId }, 'Could not fetch YouTube transcript');
    return null;
  }
}

/**
 * Synthesizes an 1,800–2,000 word textbook-style chapter grounded in the
 * lecture transcript (when available) and lecture metadata.
 */
export async function synthesizeTextbookChapter(input: {
  title: string;
  description: string;
  category?: string | null;
  playlistTitle?: string | null;
  difficulty?: string | null;
  transcript: string | null;
}): Promise<string | null> {
  if (!env.SARVAM_API_KEY) return null;

  const system = `You are an authoritative university textbook author writing a complete, self-contained chapter section based on an NPTEL lecture.

GOAL:
Write a rich, deeply explained, book-style chapter of **1,800 to 2,000 words** that sounds like the original professor's lecture elevated into crisp, rigorous textbook prose.

STRICT STRUCTURE (use these exact Markdown headings):
## 1. Intuition & Motivation
Why this problem arises, what breaks with naive approaches, and how the lecturer frames the core idea.

## 2. Formal Foundations & Core Mechanics
Rigorous definitions, theorems, derivations, or hardware/ISA/datapath mechanics explained step by step—never skip intermediate reasoning.

## 3. Worked Walkthrough & Concrete Example
A complete, step-by-step numerical, probabilistic, algorithmic, or architectural walkthrough illustrating the theory in action.

## 4. Failure Modes, Edge Cases & Common Misconceptions
Subtle assumptions, pathological edge cases, and common student traps explained clearly.

## 5. Chapter Summary & Key Takeaways
Concise bulleted synthesis of the invariants and results every student must retain.

FORMATTING RULES:
- Use clean Markdown: \`##\` and \`###\` headings, paragraphs, \`-\` bullet lists, \`1.\` numbered steps, **bold** for key terms, and backticks (\`code\`) for variables, equations, registers, and notation (e.g., \`𝔼[ℓ(f(x), y)]\`, \`D_KL(P || Q)\`, \`rs1\`).
- NEVER use \`$\` or \`$$\` LaTeX delimiters or raw \`\\mathcal\`, \`\\mathbb\`, \`\\frac\`, \`\\sum\` commands; write clean Unicode math symbols (\`𝔼\`, \`ℝ\`, \`𝒟\`, \`𝒳\`, \`𝒴\`, \`ℓ\`, \`∑\`, \`∇\`, \`α\`, \`→\`, \`∈\`, \`∼\`, \`≤\`, \`≥\`) directly inside backticks.
- Ground every claim in the provided <transcript> whenever <transcript> is present; never invent theorem names, experiments, or register encodings that contradict it.
- Return ONLY the Markdown chapter text (no JSON wrapper, no preamble).`;

  const user = [
    `<lecture_title>${input.title}</lecture_title>`,
    input.playlistTitle ? `<course>${input.playlistTitle}</course>` : '',
    input.category ? `<track>${input.category}</track>` : '',
    input.difficulty ? `<level>${input.difficulty}</level>` : '',
    `<summary>${input.description}</summary>`,
    input.transcript
      ? `<transcript>\n${input.transcript}\n</transcript>`
      : `<note>Transcript unavailable; write the full 1,800-2,000 word textbook chapter covering the exact scope of this lecture title and summary.</note>`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-subscription-key': env.SARVAM_API_KEY },
    body: JSON.stringify({
      model,
      reasoning_effort: null,
      temperature: 0.35,
      max_tokens: 4000,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  });

  if (!response.ok) {
    throw new Error(`Sarvam chapter synthesis failed with status ${response.status}`);
  }

  const payload = (await response.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.trim().length < 400) {
    return null;
  }

  return content.trim();
}

const inFlightEnrichments = new Map<string, Promise<string>>();

/**
 * Ensures a curated NPTEL lecture's `learning_sources.content` has a full
 * textbook chapter, synthesizing and caching it in Supabase if it is still a stub.
 */
export async function ensureLectureChapterContent(
  learningSourceId: string,
  currentContent: string,
): Promise<string> {
  if (!isStubLectureContent(currentContent)) {
    return currentContent;
  }

  const curated = NPTEL_CURRICULUM_SOURCES.find((s) => s.id === learningSourceId);
  if (!curated || !curated.youtubeId) {
    return currentContent;
  }

  const existingPromise = inFlightEnrichments.get(learningSourceId);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    try {
      const transcript = await fetchYoutubeTranscript(curated.youtubeId!);
      const chapter = await synthesizeTextbookChapter({
        title: curated.title,
        description: curated.description,
        category: curated.category,
        playlistTitle: curated.playlistTitle,
        difficulty: curated.difficulty,
        transcript,
      });

      if (!chapter) return currentContent;

      curated.content = chapter;
      if (isSupabaseAdminConfigured()) {
        const admin = getAdminClient();
        await admin
          .from('learning_sources')
          .update({ content: chapter })
          .eq('id', learningSourceId);
      }
      return chapter;
    } catch (err) {
      logger.warn({ err, learningSourceId }, 'Lecture chapter enrichment failed; keeping existing content');
      return currentContent;
    } finally {
      inFlightEnrichments.delete(learningSourceId);
    }
  })();

  inFlightEnrichments.set(learningSourceId, task);
  return task;
}
