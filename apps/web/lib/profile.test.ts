import { describe, expect, it } from 'vitest';
import { formatDay, initials } from './profile';

describe('profile formatting', () => {
  it('takes initials from the first and last words', () => {
    expect(initials('asha devi kumar')).toBe('AK');
    expect(initials('Asha')).toBe('A');
  });

  it('writes dates as day and short month', () => {
    expect(formatDay('2026-12-04T12:00:00Z')).toBe('4 Dec');
  });
});
