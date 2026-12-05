import type { ProfileBadge } from '@tattva/contracts';
import { computeStreakDays } from './streak';

export interface BadgeNode {
  isTrap: boolean;
  trapResolvedAt: string | null;
  trapAttempts?: number;
  createdAt: string;
}

export interface BadgeAttempt {
  quizRowId: string;
  scorePct: number;
  completedAt: string;
}

/** Every quiz learners could have taken, archived ones included. */
export interface BadgeQuiz {
  rowId: string;
  examId: string;
  /** Null for a full mock. */
  unit: number | null;
}

const UNIT_CLEARED_PCT = 80;
const ROLL_DAYS = 3;
const DAY_MS = 86_400_000;

const indiaDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const oldestFirst = (timestamps: string[]) => [...timestamps].sort((a, b) => Date.parse(a) - Date.parse(b));
const first = (timestamps: string[]): string | null => oldestFirst(timestamps)[0] ?? null;

/** When the learner first completed a run of `ROLL_DAYS` active India days. */
function firstRoll(timestamps: string[]): string | null {
  let run = 0;
  let previous = '';
  for (const ts of oldestFirst(timestamps)) {
    const day = indiaDay.format(new Date(ts));
    if (day === previous) continue;
    run = previous && Date.parse(day) - Date.parse(previous) === DAY_MS ? run + 1 : 1;
    previous = day;
    if (run === ROLL_DAYS) return ts;
  }
  return null;
}

/** The subject closest to having every unit practised, and when one first was. */
function unitCoverage(quizzes: ReadonlyArray<BadgeQuiz>, attempts: ReadonlyArray<BadgeAttempt>) {
  const subjects = new Map<string, Map<number, string[]>>();
  for (const quiz of quizzes) {
    if (quiz.unit === null) continue;
    const units = subjects.get(quiz.examId) ?? new Map<number, string[]>();
    const times = attempts.filter((a) => a.quizRowId === quiz.rowId).map((a) => a.completedAt);
    units.set(quiz.unit, [...(units.get(quiz.unit) ?? []), ...times]);
    subjects.set(quiz.examId, units);
  }

  let best = { done: 0, total: 0 };
  const completed: string[] = [];
  for (const units of subjects.values()) {
    const firsts = [...units.values()].map(first);
    const done = firsts.filter((ts) => ts !== null).length;
    if (done === units.size) completed.push(oldestFirst(firsts as string[]).at(-1)!);
    if (!best.total || done / units.size > best.done / best.total) best = { done, total: units.size };
  }
  return { ...best, earnedAt: first(completed) };
}

/**
 * Badges worked out from stored activity on every load, so the earned date is
 * the first moment the data met the rule. Earned badges come first (newest
 * first), then locked ones, closest to completion first.
 */
export function computeBadges(
  nodes: ReadonlyArray<BadgeNode>,
  attempts: ReadonlyArray<BadgeAttempt>,
  quizzes: ReadonlyArray<BadgeQuiz>,
  now: Date = new Date(),
): ProfileBadge[] {
  const unitIds = new Set(quizzes.filter((q) => q.unit !== null).map((q) => q.rowId));
  const unitAttempts = attempts.filter((a) => unitIds.has(a.quizRowId));
  const bestUnit = Math.floor(Math.max(0, ...unitAttempts.map((a) => a.scorePct)));
  const unitAt = (pct: number) => first(unitAttempts.filter((a) => a.scorePct >= pct).map((a) => a.completedAt));

  const resolved = nodes.flatMap((n) => (n.isTrap && n.trapResolvedAt ? [{ at: n.trapResolvedAt, tries: n.trapAttempts }] : []));
  const activity = [...nodes.map((n) => n.createdAt), ...resolved.map((r) => r.at), ...attempts.map((a) => a.completedAt)];
  const coverage = unitCoverage(quizzes, attempts);
  const streak = Math.min(computeStreakDays(activity, now), ROLL_DAYS);

  const badge = (
    id: ProfileBadge['id'],
    name: string,
    criterion: string,
    earnedAt: string | null,
    value: number,
    target: number,
    label = `${value} / ${target}`,
  ): ProfileBadge => ({ id, name, criterion, earnedAt, progress: { value, target, label } });
  const once = (id: ProfileBadge['id'], name: string, criterion: string, earnedAt: string | null) =>
    badge(id, name, criterion, earnedAt, earnedAt ? 1 : 0, 1);

  const badges = [
    once('first_step', 'First Step', 'Complete your first quiz', first(attempts.map((a) => a.completedAt))),
    once('curious_mind', 'Curious Mind', 'Start your first inquiry', first(nodes.map((n) => n.createdAt))),
    badge('unit_cleared', 'Unit Cleared', 'Score 80% or more on any unit', unitAt(UNIT_CLEARED_PCT),
      bestUnit, UNIT_CLEARED_PCT, `Best ${bestUnit}% of ${UNIT_CLEARED_PCT}%`),
    badge('subject_ready', 'Subject Ready', 'Practise every unit of one subject', coverage.earnedAt,
      coverage.done, coverage.total || 1, coverage.total ? `${coverage.done} / ${coverage.total} units` : 'No unit quizzes yet'),
    badge('perfect_score', 'Perfect Score', 'Score 100% on any unit', unitAt(100), bestUnit, 100, `Best ${bestUnit}%`),
    once('trap_spotter', 'Trap Spotter', 'Resolve your first trap', first(resolved.map((r) => r.at))),
    once('first_try', 'First Try', 'Resolve a trap on your first attempt',
      first(resolved.filter((r) => r.tries === 1).map((r) => r.at))),
    badge('on_a_roll', 'On a Roll', 'Practise 3 days in a row', firstRoll(activity),
      streak, ROLL_DAYS, `${streak} / ${ROLL_DAYS} days`),
  ];

  const share = (b: ProfileBadge) => b.progress.value / b.progress.target;
  return badges.sort((a, b) => {
    if (a.earnedAt && b.earnedAt) return Date.parse(b.earnedAt) - Date.parse(a.earnedAt);
    if (a.earnedAt || b.earnedAt) return a.earnedAt ? -1 : 1;
    return share(b) - share(a);
  });
}
