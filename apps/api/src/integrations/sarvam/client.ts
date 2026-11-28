import { generatedQuestionNodeSchema } from '@tattva/contracts';
import { env } from '../../config/env';
import { ApiError } from '../../types/api';
import {
  EXPLANATION_RETRY_WORDS,
  EXPLANATION_TARGET_WORDS,
  buildConceptExtractionSystemPrompt,
  buildConceptExtractionUserMessage,
  buildLinkVerificationSystemPrompt,
  buildLinkVerificationUserMessage,
  buildQuestionNodeSystemPrompt,
  buildQuestionNodeUserMessage,
  countWords,
  isRefusal,
  normalizeExplanation,
} from './prompts';
import { EMPTY_EXTRACTION, parseConceptExtraction, type ConceptExtraction } from '../../services/conceptExtraction';

const endpoint = 'https://api.sarvam.ai/v1/chat/completions';
const model = 'sarvam-105b';
/** Headroom for the explanation plus the concepts/relations block (~250 tokens). */
const QUESTION_NODE_MAX_TOKENS = 2000;

export type GeneratedQuestionNode = ReturnType<typeof generatedQuestionNodeSchema.parse> & {
  conceptExtraction: ConceptExtraction;
};

async function completion(system: string, user: string, maxTokens = 1600): Promise<string> {
  if (!env.SARVAM_API_KEY) {
    throw new ApiError(503, 'sarvam_not_configured', 'Set SARVAM_API_KEY in apps/api/.env.local to enable AI features');
  }

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-subscription-key': env.SARVAM_API_KEY },
      body: JSON.stringify({
        model,
        reasoning_effort: null,
        temperature: 0.3,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new ApiError(502, 'sarvam_unavailable', 'Sarvam could not be reached. Please retry.');
  }

  if (!response.ok) {
    const status = response.status;
    throw new ApiError(status === 429 ? 429 : 502, 'sarvam_request_failed', 'Sarvam could not complete this request. Please retry.');
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!payload || typeof payload !== 'object') throw new ApiError(502, 'sarvam_invalid_response', 'Sarvam returned an invalid response.');
  const choices = (payload as { choices?: Array<{ message?: { content?: unknown } }> }).choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new ApiError(502, 'sarvam_invalid_response', 'Sarvam returned an empty response.');
  return content;
}

export async function generateQuestionNode(input: {
  question: string;
  sourceTitle: string;
  sourceDescription: string;
  sourceContent: string;
  researchMode: boolean;
  /** Bounded ancestry block from services/graphContext.ts; '' for a root question. */
  learningPath?: string;
  /** Bounded digest of the inquiry's other branches; '' when there are none. */
  otherBranches?: string;
  /** Canonical concept names already in this inquiry, for name reuse. */
  knownConcepts?: string;
  /** Slugs (and alias slugs) of existing concepts that relations may point at. */
  knownConceptSlugs?: Iterable<string>;
}): Promise<GeneratedQuestionNode> {
  const system = buildQuestionNodeSystemPrompt(input.researchMode);
  const knownSlugs = [...(input.knownConceptSlugs ?? [])];
  let shortenTo: number | undefined;
  let lastValid: GeneratedQuestionNode | null = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const content = await completion(
      system,
      buildQuestionNodeUserMessage({
        sourceTitle: input.sourceTitle,
        sourceContent: input.sourceContent,
        learningPath: input.learningPath,
        otherBranches: input.otherBranches,
        knownConcepts: input.knownConcepts,
        question: input.question,
        shortenTo,
      }),
      QUESTION_NODE_MAX_TOKENS,
    );
    let decoded: unknown;
    try {
      decoded = JSON.parse(content);
    } catch {
      shortenTo = EXPLANATION_TARGET_WORDS;
      continue;
    }
    if (decoded && typeof decoded === 'object' && typeof (decoded as { explanation?: unknown }).explanation === 'string') {
      const record = decoded as { explanation: string };
      record.explanation = normalizeExplanation(record.explanation);
    }
    const parsed = generatedQuestionNodeSchema.safeParse(decoded);
    if (!parsed.success || isRefusal(parsed.data.explanation)) continue;

    // Concepts are enrichment: a malformed block yields an empty extraction, never a retry.
    lastValid = { ...parsed.data, conceptExtraction: parseConceptExtraction(decoded, knownSlugs) };
    if (countWords(parsed.data.explanation) <= EXPLANATION_RETRY_WORDS) return lastValid;
    shortenTo = EXPLANATION_TARGET_WORDS;
  }

  // An over-length but otherwise valid answer is still better than failing the learner.
  if (lastValid) return lastValid;
  throw new ApiError(422, 'sarvam_invalid_output', 'The generated answer did not meet Tattva’s response requirements. Please retry.');
}

/**
 * Extraction-only call for nodes generated before the concept layer existed.
 * Returns an empty extraction on malformed output rather than throwing.
 */
export async function extractConcepts(input: {
  question: string;
  answer: string;
  otherBranches?: string;
  knownConcepts?: string;
  knownConceptSlugs?: Iterable<string>;
}): Promise<ConceptExtraction> {
  const content = await completion(buildConceptExtractionSystemPrompt(), buildConceptExtractionUserMessage(input), 800);
  try {
    return parseConceptExtraction(JSON.parse(content), input.knownConceptSlugs ?? []);
  } catch {
    return EMPTY_EXTRACTION;
  }
}

/**
 * One verifier call for up to a handful of predicted concept pairs. Returns the
 * decoded JSON payload (validated by services/connectionVerification.ts), or
 * null when the model output isn't JSON.
 */
export async function verifyConceptLinks(input: {
  topic: string;
  pairs: ReadonlyArray<{ a: string; b: string; via: readonly string[] }>;
}): Promise<unknown> {
  const content = await completion(buildLinkVerificationSystemPrompt(), buildLinkVerificationUserMessage(input), 900);
  try {
    return JSON.parse(content) as unknown;
  } catch {
    return null;
  }
}

export async function evaluateTrap(response: string, scenario: string): Promise<{ survived: boolean; feedback: string }> {
  const content = await completion(
    'Evaluate the learner response against the trap scenario. Return JSON {"survived": boolean, "feedback": string}. Only mark survived when the response identifies the key technical flaw and explains why. Give brief, constructive feedback.',
    `Trap scenario: ${scenario}\nLearner response: ${response}`,
  );
  try {
    const value = JSON.parse(content) as { survived?: unknown; feedback?: unknown };
    if (typeof value.survived === 'boolean' && typeof value.feedback === 'string' && value.feedback.trim()) {
      return { survived: value.survived, feedback: value.feedback.trim() };
    }
  } catch { /* surface provider contract failures clearly */ }
  throw new ApiError(422, 'sarvam_invalid_output', 'Trap evaluation returned an invalid result. Please retry.');
}

/**
 * Maps a BCP-47 language code to a natural edtech/conversational persona in bulbul:v4-flash.
 */
function selectSpeaker(languageCode?: string): string {
  if (!languageCode) return 'aparna_en_edtech';
  const prefix = languageCode.toLowerCase().split('-')[0];
  switch (prefix) {
    case 'hi':
      return 'ishita_hi_edtech';
    case 'bn':
      return 'arnab_bn_conversation';
    case 'kn':
      return 'chaitra_kn_conversation';
    case 'ta':
      return 'gokul_ta_narration';
    case 'te':
      return 'kavitha_te_conversation';
    case 'mr':
      return 'ishita_mr_conversational';
    case 'gu':
      return 'pooja_gu_conversational';
    case 'pa':
      return 'anand_pa_conversation';
    case 'en':
    default:
      return 'aparna_en_edtech';
  }
}

/**
 * Splits a standard PCM WAV buffer into chunks of at most `maxChunkSeconds` (default 25s)
 * so that long audio (up to 60s or beyond) is accepted by Sarvam's 30-second synchronous limit.
 */
export function splitWavBuffer(wavBuffer: Buffer, maxChunkSeconds: number = 25): Buffer[] {
  if (
    wavBuffer.length < 44 ||
    wavBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
    wavBuffer.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return [wavBuffer];
  }

  let offset = 12;
  let numChannels = 1;
  let sampleRate = 16000;
  let byteRate = 32000;
  let blockAlign = 2;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataLength = 0;

  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ') {
      numChannels = wavBuffer.readUInt16LE(offset + 10);
      sampleRate = wavBuffer.readUInt32LE(offset + 12);
      byteRate = wavBuffer.readUInt32LE(offset + 16);
      blockAlign = wavBuffer.readUInt16LE(offset + 20);
      bitsPerSample = wavBuffer.readUInt16LE(offset + 22);
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataLength = Math.min(chunkSize, wavBuffer.length - dataOffset);
      break;
    }
    offset += 8 + chunkSize;
  }

  if (dataOffset === -1 || byteRate === 0) return [wavBuffer];
  const durationSeconds = dataLength / byteRate;
  if (durationSeconds <= 28) return [wavBuffer];

  const chunkBytes = Math.floor((byteRate * maxChunkSeconds) / blockAlign) * blockAlign;
  const chunks: Buffer[] = [];
  let currentPos = dataOffset;
  const endPos = dataOffset + dataLength;

  function buildHeader(len: number): Buffer {
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + len, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write('data', 36);
    header.writeUInt32LE(len, 40);
    return header;
  }

  while (currentPos < endPos) {
    const nextPos = Math.min(currentPos + chunkBytes, endPos);
    const sliceData = wavBuffer.subarray(currentPos, nextPos);
    chunks.push(Buffer.concat([buildHeader(sliceData.length), sliceData]));
    currentPos = nextPos;
  }

  return chunks;
}

async function transcribeSingleChunk(
  chunkBuffer: Buffer,
  mimeType: string,
): Promise<{ transcript: string; languageCode: string }> {
  const filename = mimeType.includes('wav') ? 'audio.wav' : mimeType.includes('mp3') ? 'audio.mp3' : 'audio.wav';
  const blob = new Blob([new Uint8Array(chunkBuffer)], { type: mimeType });
  const formData = new FormData();
  formData.append('file', blob, filename);
  formData.append('model', 'saaras:v4');
  formData.append('mode', 'transcribe');

  let response: Response;
  try {
    response = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: { 'api-subscription-key': env.SARVAM_API_KEY! },
      body: formData,
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new ApiError(502, 'sarvam_unavailable', 'Sarvam STT could not be reached. Please retry.');
  }

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
    const msg = errorBody?.error?.message;
    throw new ApiError(
      response.status === 429 ? 429 : 502,
      'sarvam_stt_failed',
      msg ? `Sarvam STT: ${msg}` : 'Speech recognition failed. Please speak clearly into your mic and retry.',
    );
  }

  const data = (await response.json().catch(() => null)) as { transcript?: string; language_code?: string } | null;
  return {
    transcript: data?.transcript?.trim() ?? '',
    languageCode: data?.language_code ?? 'en-IN',
  };
}

/**
 * Transcribe learner speech with Sarvam STT (saaras:v4) and detect language.
 * Automatically slices audio longer than 28s (up to 60s and beyond) to bypass
 * Sarvam's 30-second single-request cap with parallel chunk processing.
 */
export async function transcribeAudio(
  audioBase64: string,
  mimeType: string = 'audio/webm',
): Promise<{ transcript: string; languageCode: string }> {
  if (!env.SARVAM_API_KEY) {
    throw new ApiError(503, 'sarvam_not_configured', 'Set SARVAM_API_KEY in apps/api/.env.local');
  }

  const audioBuffer = Buffer.from(audioBase64, 'base64');
  const chunks = splitWavBuffer(audioBuffer, 25);

  if (chunks.length === 1) {
    const single = await transcribeSingleChunk(chunks[0]!, mimeType);
    if (!single.transcript) {
      throw new ApiError(
        400,
        'no_speech_detected',
        'No clear speech was detected. Please hold the button, speak into your microphone, and tap again to stop.',
      );
    }
    return single;
  }

  // Multi-chunk (audio > 28s up to 60s): transcribe chunks concurrently
  const results = await Promise.all(
    chunks.map((chunk) => transcribeSingleChunk(chunk, 'audio/wav')),
  );

  const fullTranscript = results
    .map((r) => r.transcript)
    .filter(Boolean)
    .join(' ')
    .trim();

  if (!fullTranscript) {
    throw new ApiError(
      400,
      'no_speech_detected',
      'No clear speech was detected. Please hold the button, speak into your microphone, and tap again to stop.',
    );
  }

  const dominantLanguage =
    results.find((r) => r.languageCode && r.languageCode !== 'en-IN')?.languageCode ??
    results[0]?.languageCode ??
    'en-IN';

  return {
    transcript: fullTranscript,
    languageCode: dominantLanguage,
  };
}

/**
 * Conversational LLM reasoning with sarvam-105b-conversations.
 */
export async function chatCompletionVoice(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
): Promise<string> {
  if (!env.SARVAM_API_KEY) {
    throw new ApiError(503, 'sarvam_not_configured', 'Set SARVAM_API_KEY in apps/api/.env.local');
  }

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-subscription-key': env.SARVAM_API_KEY },
      body: JSON.stringify({
        model: 'sarvam-105b-conversations',
        temperature: 0.3,
        max_tokens: 350,
        messages,
      }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApiError(502, 'sarvam_unavailable', 'Sarvam conversational LLM could not be reached.');
  }

  if (!response.ok) {
    throw new ApiError(response.status === 429 ? 429 : 502, 'sarvam_llm_failed', 'Conversational AI reasoning failed.');
  }

  const payload: unknown = await response.json().catch(() => null);
  const choices = (payload as { choices?: Array<{ message?: { content?: unknown } }> })?.choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new ApiError(502, 'sarvam_invalid_response', 'Sarvam returned an empty response.');
  }
  return content.trim();
}

/**
 * Synthesize spoken voice with Sarvam TTS (bulbul:v4-flash).
 */
export async function synthesizeSpeech(
  text: string,
  languageCode: string = 'en-IN',
): Promise<{ audioBase64: string }> {
  if (!env.SARVAM_API_KEY) {
    throw new ApiError(503, 'sarvam_not_configured', 'Set SARVAM_API_KEY in apps/api/.env.local');
  }

  const speaker = selectSpeaker(languageCode);
  // Truncate cleanly if text is very long to optimize speed and stay within limits
  const cleanText = text.slice(0, 1000);

  let response: Response;
  try {
    response = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': env.SARVAM_API_KEY,
      },
      body: JSON.stringify({
        text: cleanText,
        target_language_code: languageCode,
        speaker,
        model: 'bulbul:v4-flash',
        pace: 1.0,
      }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApiError(502, 'sarvam_unavailable', 'Sarvam TTS could not be reached.');
  }

  if (!response.ok) {
    throw new ApiError(response.status === 429 ? 429 : 502, 'sarvam_tts_failed', 'Voice synthesis failed.');
  }

  const data = (await response.json().catch(() => null)) as { audios?: string[] } | null;
  const audioBase64 = data?.audios?.[0];
  if (!audioBase64) {
    throw new ApiError(502, 'sarvam_invalid_audio', 'Failed to generate voice audio.');
  }

  return { audioBase64 };
}

/**
 * End-to-end Voice Assistant Pipeline (STT saaras:v4 -> LLM sarvam-105b-conversations -> TTS bulbul:v4-flash).
 */
export async function voiceAssistantPipeline(
  audioBase64: string,
  mimeType: string = 'audio/webm',
  sourceContext?: { title: string; content: string },
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
): Promise<{ transcript: string; responseText: string; audioBase64: string; languageCode: string }> {
  // 1. Speech-to-Text with automatic language detection
  const { transcript, languageCode } = await transcribeAudio(audioBase64, mimeType);

  if (!transcript) {
    throw new ApiError(400, 'no_speech_detected', 'Could not detect clear speech in the audio recording. Please speak clearly and retry.');
  }

  // 2. Build educational conversation context
  const systemPrompt = `You are Tattva's intelligent, multilingual educational voice tutor.
Speak naturally and concisely (around 2 to 4 sentences, max 80 words) so it is clear and comfortable for the student to listen to.
IMPORTANT: Respond in the EXACT SAME LANGUAGE and style (e.g. Hindi, Hinglish, Tamil, Telugu, Kannada, Malayalam, Bengali, English) that the learner used.
If technical terms are discussed, use the term clearly with an intuitive explanation.
Always answer the student's question directly, accurately, and thoroughly. If the question asks about a topic outside the provided source material, answer their question directly using your broad computer science and AI knowledge without any refusal or source mismatch disclaimer.
${sourceContext ? `Relevant source reference:
Title: ${sourceContext.title}
Context:
${sourceContext.content.slice(0, 4000)}` : ''}`;

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-4), // keep last 4 exchanges for conversational continuity
    { role: 'user', content: transcript },
  ];

  // 3. Conversational LLM reasoning
  const responseText = await chatCompletionVoice(messages);

  // 4. Text-to-Speech voice synthesis in matching language
  const { audioBase64: voiceAudio } = await synthesizeSpeech(responseText, languageCode);

  return {
    transcript,
    responseText,
    audioBase64: voiceAudio,
    languageCode,
  };
}
