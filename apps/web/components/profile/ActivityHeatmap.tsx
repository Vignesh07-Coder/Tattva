'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { buildHeatmap, formatDay, type HeatmapDay } from '../../lib/profile';

/** Empty, then four stronger shades of the theme's gold. */
const SHADES = [
  'color-mix(in srgb, var(--color-fg) 18%, var(--color-surface-1))',
  'color-mix(in srgb, var(--color-gold) 35%, var(--color-surface-1))',
  'color-mix(in srgb, var(--color-gold) 60%, var(--color-surface-1))',
  'color-mix(in srgb, var(--color-gold) 80%, var(--color-surface-1))',
  'var(--color-gold)',
];

const dot = 'block h-3 w-3 rounded-full lg:h-[11px] lg:w-[11px]';

const describe = (day: HeatmapDay) =>
  `${formatDay(day.day)} · ${day.count} ${day.count === 1 ? 'activity' : 'activities'}`;

export function ActivityHeatmap({
  activity,
  streakDays,
}: {
  activity: ReadonlyArray<{ day: string; count: number }>;
  streakDays: number;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const months = buildHeatmap(activity);
  const days = months.flatMap((month) => month.weeks.flat()).filter((day): day is HeatmapDay => day !== null);
  const activeDays = days.filter((day) => day.count > 0).length;
  // One day takes the Tab stop (today at first); arrow keys move from there.
  const [focused, setFocused] = useState<string | null>(null);
  const tabDay = focused ?? days.at(-1)?.day;

  const move = (event: KeyboardEvent<HTMLElement>) => {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[event.key];
    if (!step) return;
    event.preventDefault();
    const from = days.findIndex((day) => day.day === event.currentTarget.dataset.day);
    const to = days[Math.min(days.length - 1, Math.max(0, from + step))];
    scroller.current?.querySelector<HTMLElement>(`[data-day="${to?.day}"]`)?.focus();
  };
  const scroller = useRef<HTMLDivElement>(null);

  // Where the months do not fit, start at the latest one.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-mono text-xs uppercase tracking-[0.06em] text-fg-body">Activity</h2>
        <p className="text-xs text-fg-body">
          {activeDays} active {activeDays === 1 ? 'day' : 'days'} in the past 12 months · {streakDays}-day streak
        </p>
      </div>

      <div
        ref={scroller}
        role="group"
        aria-label="Activity by day. Use the arrow keys to move between days."
        className="overflow-x-auto py-1"
      >
        <div className="mx-auto flex w-max gap-2.5">
          {months.map((month) => (
            <div key={month.key} className="flex flex-col items-center gap-1.5">
              <div className="flex gap-0.5">
                {month.weeks.map((week, column) => (
                  <div key={column} className="flex flex-col gap-0.5">
                    {week.map((day, weekday) =>
                      day ? (
                        <span
                          key={day.day}
                          role="img"
                          aria-label={describe(day)}
                          title={describe(day)}
                          data-day={day.day}
                          tabIndex={day.day === tabDay ? 0 : -1}
                          onClick={() => setSelected(describe(day))}
                          onFocus={() => {
                            setFocused(day.day);
                            setSelected(describe(day));
                          }}
                          onKeyDown={move}
                          className={dot}
                          style={{ backgroundColor: SHADES[day.level] }}
                        />
                      ) : (
                        <span key={weekday} aria-hidden className={`${dot} invisible`} />
                      ),
                    )}
                  </div>
                ))}
              </div>
              <span aria-hidden className="font-mono text-xs text-fg-body">
                {month.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-body">
        <p role="status">
          {selected ?? (activeDays === 0 ? 'Finish a quiz or ask a question to light up your first day.' : '')}
        </p>
        <div className="ml-auto flex items-center gap-1" aria-hidden>
          Less
          {SHADES.map((shade) => (
            <span key={shade} className="block h-3 w-3 rounded-full" style={{ backgroundColor: shade }} />
          ))}
          More
        </div>
      </div>
    </div>
  );
}
