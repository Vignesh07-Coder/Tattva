import { describe, expect, it } from 'vitest';
import { computeBadges } from './badges';

const at = (day: number) => `2026-12-0${day}T06:00:00.000Z`;
const quizzes = [
  { rowId: 'u1', examId: 'java', unit: 1 },
  { rowId: 'u2', examId: 'java', unit: 2 },
  { rowId: 'm1', examId: 'iccl', unit: null },
];
const attempt = (quizRowId: string, scorePct: number, day: number) => ({ quizRowId, scorePct, completedAt: at(day) });
const trap = (day: number, trapAttempts: number) => ({
  isTrap: true,
  trapResolvedAt: at(day),
  trapAttempts,
  createdAt: at(day),
});
const find = (badges: ReturnType<typeof computeBadges>, id: string) => badges.find((b) => b.id === id)!;

describe('computeBadges', () => {
  it('locks all eight for a new learner', () => {
    const badges = computeBadges([], [], quizzes);
    expect(badges).toHaveLength(8);
    expect(badges.every((b) => b.earnedAt === null && b.progress.value === 0)).toBe(true);
  });

  it('dates each badge from the first activity that met its rule', () => {
    const badges = computeBadges([], [attempt('u1', 65, 1), attempt('u1', 90, 2), attempt('u2', 100, 3)], quizzes);
    expect(find(badges, 'first_step').earnedAt).toBe(at(1));
    expect(find(badges, 'unit_cleared').earnedAt).toBe(at(2));
    expect(find(badges, 'perfect_score').earnedAt).toBe(at(3));
    expect(find(badges, 'subject_ready').earnedAt).toBe(at(3));
    expect(find(badges, 'on_a_roll').earnedAt).toBe(at(3));
    expect(badges[0]!.earnedAt).toBe(at(3));
  });

  it('does not count a full mock as a unit', () => {
    const badges = computeBadges([], [attempt('m1', 100, 1)], quizzes);
    expect(find(badges, 'perfect_score').earnedAt).toBeNull();
    expect(find(badges, 'subject_ready').progress.label).toBe('0 / 2 units');
  });

  it('gives First Try only for a trap resolved on one recorded attempt', () => {
    // 0 means the trap was resolved before attempts were counted.
    expect(find(computeBadges([trap(1, 0), trap(2, 3)], [], quizzes), 'first_try').earnedAt).toBeNull();
    expect(find(computeBadges([trap(1, 1)], [], quizzes), 'first_try').earnedAt).toBe(at(1));
  });

  it('keeps On a Roll after the streak ends, and not for days with a gap', () => {
    const run = [attempt('u1', 10, 1), attempt('u1', 10, 2), attempt('u1', 10, 3)];
    expect(find(computeBadges([], run, quizzes, new Date(at(9))), 'on_a_roll').earnedAt).toBe(at(3));
    const gap = [attempt('u1', 10, 1), attempt('u1', 10, 2), attempt('u1', 10, 4)];
    expect(find(computeBadges([], gap, quizzes), 'on_a_roll').earnedAt).toBeNull();
  });
});
