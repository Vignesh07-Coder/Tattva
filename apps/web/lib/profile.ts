/** First letters of the first and last words of a name. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words;
  return picked.map((word) => word.charAt(0).toUpperCase()).join('');
}

/** "4 Dec" */
export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export interface HeatmapDay {
  day: string;
  count: number;
  /** 0 for no activity, then 1 to 4. */
  level: number;
}

export interface HeatmapMonth {
  /** YYYY-MM */
  key: string;
  label: string;
  /** Week columns, each Sunday to Saturday; null for days outside the month or still to come. */
  weeks: Array<Array<HeatmapDay | null>>;
}

export const heatLevel = (count: number) => (count <= 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4);


/** The latest 12 months, each with its own week columns, using India dates. */
export function buildHeatmap(
  activity: ReadonlyArray<{ day: string; count: number }>,
  now: Date = new Date(),
): HeatmapMonth[] {
  const counts = new Map(activity.map((a) => [a.day, a.count]));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
  const [year, month] = today.split('-').map(Number) as [number, number];

  return Array.from({ length: 12 }, (_, index) => {
    const first = new Date(Date.UTC(year, month - 12 + index, 1));
    const key = first.toISOString().slice(0, 7);
    const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    const weeks: HeatmapMonth['weeks'] = [];
    for (let date = 1; date <= length; date += 1) {
      const day = `${key}-${String(date).padStart(2, '0')}`;
      if (day > today) break;
      const weekday = (first.getUTCDay() + date - 1) % 7;
      if (date === 1 || weekday === 0) weeks.push(Array<HeatmapDay | null>(7).fill(null));
      const count = counts.get(day) ?? 0;
      weeks[weeks.length - 1]![weekday] = { day, count, level: heatLevel(count) };
    }
    return { key, label: first.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }), weeks };
  });
}
