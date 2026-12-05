import { z } from 'zod';

export const BRANCHES = ['CSE', 'ISE', 'AIML', 'ECE', 'Other'] as const;

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(40),
  college: z.string().trim().max(100),
  branch: z.enum(BRANCHES).nullable(),
  semester: z.number().int().min(1).max(8).nullable(),
});

export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;

export const profileIdentitySchema = z.object({
  name: z.string(),
  avatarUrl: z.string().nullable(),
  college: z.string().nullable(),
  branch: z.enum(BRANCHES).nullable(),
  semester: z.number().int().nullable(),
  memberSince: z.string(),
  stamina: z.number().int(),
});

export type ProfileIdentity = z.infer<typeof profileIdentitySchema>;

export const profileStatsSchema = z.object({
  quizzesCompleted: z.number().int(),
  /** Null until a quiz is finished. */
  averageScore: z.number().nullable(),
  bestScore: z.number().nullable(),
  trapsResolved: z.number().int(),
  streakDays: z.number().int(),
  /** The tried quiz with the lowest score on its latest attempt. */
  needsPractice: z
    .object({ quizId: z.string(), quizTitle: z.string(), subjectTitle: z.string(), scorePct: z.number().int() })
    .nullable(),
  /** Days with activity in the past 53 weeks, by Asia/Kolkata date. */
  activity: z.array(z.object({ day: z.string(), count: z.number().int() })),
});

export type ProfileStats = z.infer<typeof profileStatsSchema>;

export const BADGE_IDS = [
  'first_step',
  'curious_mind',
  'unit_cleared',
  'subject_ready',
  'perfect_score',
  'trap_spotter',
  'first_try',
  'on_a_roll',
] as const;

export const profileBadgeSchema = z.object({
  id: z.enum(BADGE_IDS),
  name: z.string(),
  criterion: z.string(),
  /** Null while locked. */
  earnedAt: z.string().nullable(),
  progress: z.object({ value: z.number(), target: z.number(), label: z.string() }),
});

export type ProfileBadge = z.infer<typeof profileBadgeSchema>;

/** Each section is null if it could not be loaded, so the rest still shows. */
export const profileSummaryResponseSchema = z.object({
  data: z.object({
    identity: profileIdentitySchema.nullable(),
    stats: profileStatsSchema.nullable(),
    badges: z.array(profileBadgeSchema).nullable(),
  }),
});

export type ProfileSummaryResponse = z.infer<typeof profileSummaryResponseSchema>;
