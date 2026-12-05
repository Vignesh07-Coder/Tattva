import { describe, expect, it } from 'vitest';
import { computeStats, findNeedsPractice, resolveName } from './profileService';

const node = (isTrap: boolean, trapResolvedAt: string | null) => ({
  id: 'n',
  inquiryId: 'i',
  parentNodeId: null,
  researchMode: false,
  isTrap,
  trapResolvedAt,
  createdAt: '2026-12-01T10:00:00Z',
});

describe('computeStats', () => {
  it('counts each resolved trap, even when another in the inquiry is open', () => {
    const stats = computeStats(
      [node(true, '2026-12-01T11:00:00Z'), node(true, null), node(false, null)],
      [],
    );
    expect(stats.trapsResolved).toBe(1);
    expect([stats.quizzesCompleted, stats.averageScore, stats.bestScore]).toEqual([0, null, null]);
  });

  it('averages and rounds attempt scores', () => {
    const at = '2026-12-05T04:00:00Z';
    const stats = computeStats(
      [],
      [
        { quizRowId: 'a', scorePct: 65, completedAt: at },
        { quizRowId: 'b', scorePct: 90.5, completedAt: at },
      ],
      new Date('2026-12-05T06:00:00Z'),
    );
    expect(stats).toEqual({
      quizzesCompleted: 2,
      averageScore: 78,
      bestScore: 91,
      trapsResolved: 0,
      streakDays: 1,
      activity: [{ day: '2026-12-05', count: 2 }],
      needsPractice: null,
    });
  });
});

describe('resolveName', () => {
  const user = { email: 'asha.k@example.com', user_metadata: { full_name: 'Asha K' } };

  it('prefers the saved name, then Google, then the email', () => {
    expect(resolveName({ display_name: 'Ash', college: null, branch: null, semester: null }, user)).toBe('Ash');
    expect(resolveName(null, user)).toBe('Asha K');
    expect(resolveName(null, { email: 'asha@example.com', user_metadata: {} })).toBe('Asha');
    expect(resolveName(null, { email: undefined, user_metadata: {} })).toBe('Learner');
  });
});

describe('findNeedsPractice', () => {
  const quiz = (rowId: string) => ({ rowId, quizId: rowId, quizTitle: rowId, subjectTitle: 'S' });
  const attempt = (quizRowId: string, scorePct: number, day: number) => ({
    quizRowId,
    scorePct,
    completedAt: `2026-12-0${day}T10:00:00Z`,
  });

  it('uses the latest score of each quiz, not an earlier worse one', () => {
    const attempts = [attempt('a', 10, 1), attempt('a', 90, 3), attempt('b', 60, 2)];
    expect(findNeedsPractice(attempts, [quiz('a'), quiz('b')])).toMatchObject({ quizId: 'b', scorePct: 60 });
  });

  it('breaks a tie with the older attempt, and skips quizzes no longer published', () => {
    const attempts = [attempt('a', 50, 3), attempt('b', 50, 2), attempt('gone', 0, 1)];
    expect(findNeedsPractice(attempts, [quiz('a'), quiz('b')])?.quizId).toBe('b');
    expect(findNeedsPractice([], [quiz('a')])).toBeNull();
  });
});
