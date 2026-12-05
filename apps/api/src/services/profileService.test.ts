import { describe, expect, it } from 'vitest';
import { computeStats, resolveName } from './profileService';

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
        { scorePct: 65, completedAt: at },
        { scorePct: 90.5, completedAt: at },
      ],
      new Date('2026-12-05T06:00:00Z'),
    );
    expect(stats).toEqual({ quizzesCompleted: 2, averageScore: 78, bestScore: 91, trapsResolved: 0, streakDays: 1 });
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
