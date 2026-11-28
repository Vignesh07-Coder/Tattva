import { env } from '../config/env';
import { ApiError } from '../types/api';
import type { CommunityCategory } from '@tattva/contracts';

const endpoint = 'https://api.sarvam.ai/v1/chat/completions';
const model = 'sarvam-105b';

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1' || h.endsWith('.local')) {
    return true;
  }
  // Block private IPv4 ranges (10.x, 172.16-31.x, 192.168.x, 169.254.x)
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)) {
      return true;
    }
  }
  return false;
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article|blockquote)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function fetchUrlContent(urlString: string): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new ApiError(400, 'invalid_url', 'Please provide a valid http or https URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ApiError(400, 'invalid_url', 'Only http and https URLs are supported.');
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new ApiError(400, 'blocked_url', 'Private or local network URLs cannot be ingested.');
  }

  let res: Response;
  try {
    res = await fetch(parsed.toString(), {
      headers: { 'User-Agent': 'Tattva-Ingestion/1.0' },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ApiError(502, 'url_fetch_failed', 'Could not reach the provided URL.');
  }

  if (!res.ok) {
    throw new ApiError(502, 'url_fetch_failed', `Target URL returned status ${res.status}.`);
  }

  const raw = await res.text();
  const contentType = res.headers.get('content-type') || '';
  const cleaned = contentType.includes('html') ? stripHtmlToText(raw) : raw.trim();
  if (cleaned.length < 40) {
    throw new ApiError(422, 'empty_source', 'Not enough readable text could be extracted from that URL.');
  }
  return cleaned.slice(0, 24000);
}

export async function ingestCommunityContent(input: {
  mode: 'markdown' | 'url';
  rawText?: string;
  url?: string;
  category: CommunityCategory;
}): Promise<{
  title: string;
  subtitle: string;
  category: string;
  tags: string[];
  highlights: string[];
  contentMarkdown: string;
  sourceUrl: string | null;
}> {
  let contentText = '';
  let sourceUrl: string | null = null;

  if (input.mode === 'url') {
    if (!input.url) {
      throw new ApiError(400, 'missing_url', 'A URL is required when ingesting from a link.');
    }
    sourceUrl = input.url;
    contentText = await fetchUrlContent(input.url);
  } else {
    contentText = (input.rawText ?? '').trim();
    if (contentText.length < 40) {
      throw new ApiError(400, 'content_too_short', 'Please paste at least 40 characters of technical notes or markdown.');
    }
    contentText = contentText.slice(0, 24000);
  }

  if (!env.SARVAM_API_KEY) {
    // Graceful deterministic fallback when SARVAM_API_KEY is absent in local/test envs
    const firstLine = contentText.split('\n').find((l) => l.trim().length > 0)?.replace(/^#+\s*/, '').trim() || 'Technical Study Note';
    const sentences = contentText.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 15);
    return {
      title: firstLine.slice(0, 100),
      subtitle: (sentences[0] || firstLine).slice(0, 200),
      category: input.category,
      tags: [input.category, 'Study Note'],
      highlights: sentences.slice(0, 3).map((s) => s.slice(0, 220)).length > 0
        ? sentences.slice(0, 3).map((s) => s.slice(0, 220))
        : [firstLine.slice(0, 220)],
      contentMarkdown: contentText,
      sourceUrl,
    };
  }

  const system = `You are Tattva's technical curator. Extract structured metadata from the provided technical material.
Return ONLY valid JSON:
{
  "title": string (concise, max 12 words),
  "subtitle": string (1 sentence summary, max 28 words),
  "tags": string[] (3 to 5 short technical tags),
  "highlights": string[] (3 to 5 crisp, accurate key takeaways, each 1 sentence)
}
Never invent claims not present in the source text.`;

  const user = `<category>${input.category}</category>\n<source_text>\n${contentText.slice(0, 12000)}\n</source_text>`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-subscription-key': env.SARVAM_API_KEY },
      body: JSON.stringify({
        model,
        reasoning_effort: null,
        temperature: 0.2,
        max_tokens: 800,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      throw new Error(`Sarvam status ${response.status}`);
    }
    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const rawJson = payload.choices?.[0]?.message?.content;
    if (!rawJson) throw new Error('Empty Sarvam response');
    const parsed = JSON.parse(rawJson) as {
      title?: unknown;
      subtitle?: unknown;
      tags?: unknown;
      highlights?: unknown;
    };

    const title = typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 160) : 'Technical Study Note';
    const subtitle = typeof parsed.subtitle === 'string' && parsed.subtitle.trim() ? parsed.subtitle.trim().slice(0, 320) : title;
    const tags = Array.isArray(parsed.tags)
      ? parsed.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
      : [input.category];
    const highlights = Array.isArray(parsed.highlights)
      ? parsed.highlights.filter((h): h is string => typeof h === 'string' && h.trim().length > 0).slice(0, 5)
      : [subtitle];

    return {
      title,
      subtitle,
      category: input.category,
      tags: tags.length > 0 ? tags : [input.category],
      highlights: highlights.length > 0 ? highlights : [subtitle],
      contentMarkdown: contentText,
      sourceUrl,
    };
  } catch {
    const firstLine = contentText.split('\n').find((l) => l.trim().length > 0)?.replace(/^#+\s*/, '').trim() || 'Technical Study Note';
    return {
      title: firstLine.slice(0, 100),
      subtitle: firstLine.slice(0, 200),
      category: input.category,
      tags: [input.category],
      highlights: [firstLine.slice(0, 220)],
      contentMarkdown: contentText,
      sourceUrl,
    };
  }
}
