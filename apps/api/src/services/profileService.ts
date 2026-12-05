import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { ProfileBadge, ProfileIdentity, ProfileStats, ProfileSummaryResponse } from '@tattva/contracts';
import { getAdminClient } from '../integrations/supabase/client';
import { findProfile, listAttempts, type ProfileRow } from '../repositories/profileRepository';
import { listPublishedQuizTitles, listQuizzesForBadges, type QuizTitle } from '../repositories/quizRepository';
import { readStamina } from '../repositories/questionNodeRepository';
import { listAllNodesForUser, type NodeForStamina } from '../repositories/staminaLedgerRepository';
import { logger } from '../utils/logger';
import { computeBadges } from './badges';
import { computeStreakDays, countActivityByDay } from './streak';

/** Display name, then Google name, then the email's first part. Never an id. */
export function resolveName(profile: ProfileRow | null, user: Pick<User, 'email' | 'user_metadata'>): string {
  const google: unknown = user.user_metadata?.full_name ?? user.user_metadata?.name;
  if (profile?.display_name) return profile.display_name;
  if (typeof google === 'string' && google.trim()) return google.trim();
  const local = user.email?.split('@')[0];
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : 'Learner';
}

type Attempt = { quizRowId: string; scorePct: number; completedAt: string };

/** Lowest latest score among tried quizzes; a tie goes to the older attempt. */
export function findNeedsPractice(
  attempts: ReadonlyArray<Attempt>,
  quizzes: ReadonlyArray<QuizTitle>,
): ProfileStats['needsPractice'] {
  const latest = new Map<string, Attempt>();
  for (const attempt of attempts) {
    const seen = latest.get(attempt.quizRowId);
    if (!seen || Date.parse(attempt.completedAt) > Date.parse(seen.completedAt)) latest.set(attempt.quizRowId, attempt);
  }
  const [weakest] = quizzes
    .flatMap((quiz) => {
      const attempt = latest.get(quiz.rowId);
      return attempt ? [{ quiz, attempt }] : [];
    })
    .sort(
      (a, b) =>
        a.attempt.scorePct - b.attempt.scorePct ||
        Date.parse(a.attempt.completedAt) - Date.parse(b.attempt.completedAt),
    );
  if (!weakest) return null;
  const { quizId, quizTitle, subjectTitle } = weakest.quiz;
  return { quizId, quizTitle, subjectTitle, scorePct: Math.round(weakest.attempt.scorePct) };
}

export function computeStats(
  nodes: ReadonlyArray<NodeForStamina>,
  attempts: ReadonlyArray<Attempt>,
  now: Date = new Date(),
  quizzes: ReadonlyArray<QuizTitle> = [],
): ProfileStats {
  const scores = attempts.map((a) => a.scorePct);
  const resolved = nodes.flatMap((n) => (n.isTrap && n.trapResolvedAt ? [n.trapResolvedAt] : []));
  const activity = [...nodes.map((n) => n.createdAt), ...resolved, ...attempts.map((a) => a.completedAt)];
  return {
    quizzesCompleted: attempts.length,
    averageScore: scores.length ? Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length) : null,
    bestScore: scores.length ? Math.round(Math.max(...scores)) : null,
    trapsResolved: resolved.length,
    streakDays: computeStreakDays(activity, now),
    activity: countActivityByDay(activity, now),
    needsPractice: findNeedsPractice(attempts, quizzes),
  };
}

async function loadIdentity(client: SupabaseClient, userId: string): Promise<ProfileIdentity> {
  const [profile, auth, stamina] = await Promise.all([
    findProfile(client, userId),
    getAdminClient().auth.admin.getUserById(userId),
    readStamina(client),
  ]);
  if (auth.error || !auth.data.user) throw new Error(`Failed to load user: ${auth.error?.message ?? 'not found'}`);
  const user = auth.data.user;
  const avatar: unknown = user.user_metadata?.avatar_url;
  return {
    name: resolveName(profile, user),
    avatarUrl: typeof avatar === 'string' && avatar.startsWith('https://') ? avatar : null,
    college: profile ? profile.college : 'REVA University',
    branch: profile?.branch ?? null,
    semester: profile?.semester ?? null,
    memberSince: user.created_at,
    stamina: stamina.balance,
  };
}

async function loadStats(client: SupabaseClient, userId: string): Promise<ProfileStats> {
  const [nodes, attempts] = await Promise.all([listAllNodesForUser(client, userId), listAttempts(client, userId)]);
  const quizzes = await listPublishedQuizTitles([...new Set(attempts.map((a) => a.quizRowId))]);
  return computeStats(nodes, attempts, new Date(), quizzes);
}

async function loadBadges(client: SupabaseClient, userId: string): Promise<ProfileBadge[]> {
  const [nodes, attempts, quizzes] = await Promise.all([
    listAllNodesForUser(client, userId),
    listAttempts(client, userId),
    listQuizzesForBadges(),
  ]);
  return computeBadges(nodes, attempts, quizzes);
}

async function section<T>(name: string, load: Promise<T>): Promise<T | null> {
  try {
    return await load;
  } catch (error) {
    logger.warn({ err: error, section: name }, 'Profile section failed to load');
    return null;
  }
}

/** The one source for everything the profile page counts. */
export async function getProfileSummary(
  client: SupabaseClient,
  userId: string,
): Promise<ProfileSummaryResponse['data']> {
  const [identity, stats, badges] = await Promise.all([
    section('identity', loadIdentity(client, userId)),
    section('stats', loadStats(client, userId)),
    section('badges', loadBadges(client, userId)),
  ]);
  return { identity, stats, badges };
}
