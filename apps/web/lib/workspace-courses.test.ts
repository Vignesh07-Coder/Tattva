import { describe, expect, it } from 'vitest';
import type { Inquiry } from '@tattva/contracts';
import { NPTEL_LECTURES } from '../data/nptelPlaylists';
import { COURSES, courseKeyForTrack, groupWorkspace } from './workspace-courses';

const mathsLectures = NPTEL_LECTURES.filter((l) => l.track === 'Maths for ML');
const coaLectures = NPTEL_LECTURES.filter((l) => l.track === 'COA');

function inquiry(id: string, learningSourceId: string): Inquiry {
  return {
    id,
    userId: '00000000-0000-4000-8000-000000000001',
    learningSourceId,
    title: null,
    createdAt: '2026-12-02T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
  };
}

describe('groupWorkspace', () => {
  it('shows nothing for a learner who has not enrolled and has no inquiries', () => {
    expect(groupWorkspace([], [])).toEqual({ courses: [], unsorted: [] });
  });

  it('lists every lecture of an enrolled course in teaching order', () => {
    const { courses } = groupWorkspace(['maths-for-ml'], []);

    expect(courses).toHaveLength(1);
    expect(courses[0]?.topics).toHaveLength(mathsLectures.length);
    const order = courses[0]!.topics.map((t) => t.lecture.sequenceOrder);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('puts an inquiry under the lecture it was asked about', () => {
    const lecture = mathsLectures[2]!;
    const mine = inquiry('i-1', lecture.learningSourceId);

    const { courses, unsorted } = groupWorkspace(['maths-for-ml'], [mine]);

    const topic = courses[0]!.topics.find((t) => t.lecture.id === lecture.id);
    expect(topic?.inquiries).toEqual([mine]);
    expect(courses[0]?.inquiryCount).toBe(1);
    expect(unsorted).toEqual([]);
  });

  it('keeps an inquiry in Unsorted when its course is not enrolled', () => {
    const mine = inquiry('i-2', coaLectures[0]!.learningSourceId);

    const { courses, unsorted } = groupWorkspace(['maths-for-ml'], [mine]);

    expect(courses[0]?.inquiryCount).toBe(0);
    expect(unsorted).toEqual([mine]);
  });

  it('keeps inquiries on non-lecture sources in Unsorted and never drops one', () => {
    const demo = inquiry('i-3', '11111111-1111-4111-8111-111111111111');
    const lecture = inquiry('i-4', mathsLectures[0]!.learningSourceId);

    const { courses, unsorted } = groupWorkspace(['maths-for-ml'], [demo, lecture]);

    expect(unsorted).toEqual([demo]);
    expect(courses[0]!.inquiryCount + unsorted.length).toBe(2);
  });

  it('follows the order of enrollment', () => {
    const { courses } = groupWorkspace(['coa', 'maths-for-ml'], []);

    expect(courses.map((c) => c.course.key)).toEqual(['coa', 'maths-for-ml']);
  });
});

describe('courses', () => {
  it('maps each Masterclass track to one course key', () => {
    expect(courseKeyForTrack('Maths for ML')).toBe('maths-for-ml');
    expect(courseKeyForTrack('COA')).toBe('coa');
    expect(new Set(COURSES.map((c) => c.key)).size).toBe(COURSES.length);
  });
});
