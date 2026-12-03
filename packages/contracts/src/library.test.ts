import { describe, expect, it } from 'vitest';
import { examSchema, sourceVersionSchema, sourceWorkSchema } from './library';

const id = '10000000-0000-4000-8000-000000000001';

const work = {
  id,
  title: 'Book',
  authors: 'Author',
  originUrl: 'https://example.org/book',
  licence: 'CC BY-SA 4.0',
  licenceUrl: 'https://example.org/licence',
};

const exam = {
  id,
  slug: 'sem-3-maths',
  category: 'semester',
  title: 'Mathematics',
  institution: 'Example University',
  programme: null,
  semester: 3,
  syllabusYear: null,
  syllabusUrl: null,
};

describe('library schemas', () => {
  it('rejects a source work without a licence', () => {
    expect(sourceWorkSchema.safeParse(work).success).toBe(true);
    expect(sourceWorkSchema.safeParse({ ...work, licence: '' }).success).toBe(false);
  });

  it('has no AI extraction method', () => {
    const version = {
      id,
      workId: id,
      versionLabel: 'v1',
      checksumSha256: 'a'.repeat(64),
      extractionMethod: 'manual',
      publishedAt: null,
    };
    expect(sourceVersionSchema.safeParse(version).success).toBe(true);
    expect(sourceVersionSchema.safeParse({ ...version, extractionMethod: 'ai' }).success).toBe(
      false,
    );
  });

  it('requires an institution and semester for semester exams only', () => {
    expect(examSchema.safeParse(exam).success).toBe(true);
    expect(examSchema.safeParse({ ...exam, institution: null }).success).toBe(false);
    expect(
      examSchema.safeParse({ ...exam, category: 'competitive', institution: null, semester: null })
        .success,
    ).toBe(true);
  });
});
