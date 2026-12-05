/** Calendar day in Asia/Kolkata, as YYYY-MM-DD. */
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const DAY_MS = 86_400_000;

/**
 * Consecutive active days ending today, or ending yesterday when there is no
 * activity yet today, so the streak does not read 0 every morning.
 */
export function computeStreakDays(timestamps: ReadonlyArray<string>, now: Date = new Date()): number {
  const days = new Set(timestamps.map((ts) => dayFormat.format(new Date(ts))));
  // India has no daylight saving, so stepping 24 hours always moves one day.
  let cursor = now.getTime();
  if (!days.has(dayFormat.format(cursor))) cursor -= DAY_MS;

  let streak = 0;
  while (days.has(dayFormat.format(cursor))) {
    streak += 1;
    cursor -= DAY_MS;
  }
  return streak;
}

/** Activity per India day over the past 53 weeks, oldest first. */
export function countActivityByDay(
  timestamps: ReadonlyArray<string>,
  now: Date = new Date(),
): Array<{ day: string; count: number }> {
  const oldest = dayFormat.format(now.getTime() - 370 * DAY_MS);
  const counts = new Map<string, number>();
  for (const ts of timestamps) {
    const day = dayFormat.format(new Date(ts));
    if (day >= oldest) counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([day, count]) => ({ day, count }));
}
