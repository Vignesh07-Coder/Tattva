import { describe, expect, it } from 'vitest';
import { isStubLectureContent, parseTimedTextXml } from './lectureChapterService';

describe('lectureChapterService', () => {
  it('detects short stub lecture content and accepts full chapters', () => {
    expect(isStubLectureContent('Short stub')).toBe(true);
    expect(
      isStubLectureContent(
        'Focus Topic: Bagging\n\nUse this lecture alongside the embedded NPTEL video to explore derivations.',
      ),
    ).toBe(true);
    expect(isStubLectureContent('word '.repeat(400))).toBe(false);
  });

  it('parses YouTube timed-text XML into clean plain text', () => {
    const xml = `<?xml version="1.0" encoding="utf-8" ?><transcript>
      <text start="0" dur="4">Welcome to &quot;Mathematical Foundations&quot;.</text>
      <text start="4" dur="3">Today we study KL divergence D_KL(P || Q) &amp; entropy.</text>
    </transcript>`;
    expect(parseTimedTextXml(xml)).toBe(
      'Welcome to "Mathematical Foundations". Today we study KL divergence D_KL(P || Q) & entropy.',
    );
  });
});
