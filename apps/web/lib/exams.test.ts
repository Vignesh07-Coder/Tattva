import { describe, expect, it } from 'vitest';
import type { ExamOutline } from '@tattva/contracts';
import { countReady, groupBySection, groupBySemester } from './exams';

const entry = (position: number, section: string, status: 'ready' | 'no_source') => ({
  id: `e${position}`,
  section,
  position,
  syllabusText: `line ${position}`,
  status,
});

const exam = (title: string, entries: ExamOutline['entries']): ExamOutline => ({
  id: title,
  slug: title,
  category: 'semester',
  title,
  institution: 'Uni',
  programme: null,
  semester: 3,
  entries,
});

const entries = [entry(1, 'Unit 1', 'ready'), entry(2, 'Unit 1', 'no_source'), entry(3, 'Unit 2', 'no_source')];

describe('exam grouping', () => {
  it('keeps syllabus order within sections', () => {
    expect(groupBySection(entries).map((s) => [s.title, s.entries.length])).toEqual([
      ['Unit 1', 2],
      ['Unit 2', 1],
    ]);
  });

  it('counts only ready lines', () => {
    expect(countReady(exam('A', entries))).toBe(1);
  });

  it('lists subjects without a syllabus last', () => {
    const [group] = groupBySemester([exam('Empty', []), exam('Full', entries)]);

    expect(group?.title).toBe('Uni · Semester 3');
    expect(group?.exams.map((e) => e.title)).toEqual(['Full', 'Empty']);
  });
});
