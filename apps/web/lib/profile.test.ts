import { describe, expect, it } from 'vitest';
import { buildHeatmap, formatDay, heatLevel, initials, shareText } from './profile';

describe('profile formatting', () => {
  it('takes initials from the first and last words', () => {
    expect(initials('asha devi kumar')).toBe('AK');
    expect(initials('Asha')).toBe('A');
  });

  it('writes dates as day and short month', () => {
    expect(formatDay('2026-12-04T12:00:00Z')).toBe('4 Dec');
  });
});

describe('activity heatmap', () => {
  it('has four levels above empty', () => {
    expect([0, 1, 2, 3, 4, 6, 7, 40].map(heatLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('gives each of the last 12 months its own Sunday-first columns', () => {
    // Friday 4 December 20:00 UTC is already Saturday 5 December in India.
    const months = buildHeatmap([{ day: '2026-12-05', count: 2 }], new Date('2026-12-04T20:00:00Z'));
    expect(months).toHaveLength(12);
    expect([months[0]!.key, months[11]!.key]).toEqual(['2026-01', '2026-12']);

    // 1 January 2026 is a Thursday: four empty cells before it, and the month ends on a Saturday.
    const january = months[0]!.weeks;
    expect(january[0]!.slice(0, 4)).toEqual([null, null, null, null]);
    expect(january[0]![4]!.day).toBe('2026-01-01');
    expect(january.flat().filter(Boolean)).toHaveLength(31);

    // The current month stops at today.
    const december = months[11]!.weeks;
    expect(december).toHaveLength(1);
    expect(december[0]![6]).toEqual({ day: '2026-12-05', count: 2, level: 2 });
    expect(december.flat().filter(Boolean)).toHaveLength(5);
  });
});

describe('shareText', () => {
  it('lists only what the learner has done', () => {
    expect(shareText({ quizzesCompleted: 12, averageScore: 78, trapsResolved: 1 })).toContain(
      'Tattva: 12 quizzes done, 78% average, 1 trap resolved.',
    );
    expect(shareText({ quizzesCompleted: 0, averageScore: null, trapsResolved: 0 })).toContain('on Tattva.\n');
  });
});
