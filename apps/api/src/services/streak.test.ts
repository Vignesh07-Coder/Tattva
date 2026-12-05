import { describe, expect, it } from 'vitest';
import { computeStreakDays } from './streak';

const now = new Date('2026-12-05T10:00:00+05:30');

describe('computeStreakDays', () => {
  it('is 0 with no activity, or when the last activity was two days ago', () => {
    expect(computeStreakDays([], now)).toBe(0);
    expect(computeStreakDays(['2026-12-03T12:00:00+05:30'], now)).toBe(0);
  });

  it('keeps yesterday’s streak before any activity today', () => {
    expect(computeStreakDays(['2026-12-04T12:00:00+05:30', '2026-12-03T12:00:00+05:30'], now)).toBe(2);
  });

  it('counts days by India time, not UTC', () => {
    // Both are 4 December in UTC, but 4 and 5 December in India.
    expect(computeStreakDays(['2026-12-04T10:00:00Z', '2026-12-04T20:00:00Z'], now)).toBe(2);
  });

  it('counts several activities on one day once', () => {
    expect(computeStreakDays(['2026-12-05T01:00:00+05:30', '2026-12-05T09:00:00+05:30'], now)).toBe(1);
  });
});
