import { BADGE_IDS, type ProfileBadge, type ProfileSummaryResponse } from '@tattva/contracts';

const MODES = ['sample', 'empty', 'loading', 'error'];

function previewMode(): string | null {
  if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return null;
  const mode = new URLSearchParams(window.location.search).get('preview');
  return mode && MODES.includes(mode) ? mode : null;
}

export const isPreview = () => previewMode() !== null;

/**
 * Made-up responses for designing the profile locally, with
 * `?view=profile&preview=` sample, empty, loading or error. Never used in a
 * production build.
 */
export function previewSummary(): Promise<ProfileSummaryResponse> | null {
  const mode = previewMode();
  if (!mode) return null;
  if (mode === 'loading') return new Promise(() => {});
  if (mode === 'error') return Promise.resolve({ data: { identity: null, stats: null, badges: null } });
  return Promise.resolve({ data: sampleData(mode === 'sample') });
}

function sampleData(sample: boolean): ProfileSummaryResponse['data'] {

  const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);

  const names: Record<ProfileBadge['id'], [string, string, string]> = {
    first_step: ['First Step', 'Complete your first quiz', '0 / 1'],
    curious_mind: ['Curious Mind', 'Start your first inquiry', '0 / 1'],
    unit_cleared: ['Unit Cleared', 'Score 80% or more on any unit', 'Best 0% of 80%'],
    subject_ready: ['Subject Ready', 'Practise every unit of one subject', '0 / 4 units'],
    perfect_score: ['Perfect Score', 'Score 100% on any unit', 'Best 0%'],
    trap_spotter: ['Trap Spotter', 'Resolve your first trap', '0 / 1'],
    first_try: ['First Try', 'Resolve a trap on your first attempt', '0 / 1'],
    on_a_roll: ['On a Roll', 'Practise 3 days in a row', '0 / 3 days'],
  };
  const badges: ProfileBadge[] = BADGE_IDS.map((id, i) => {
    const [name, criterion, label] = names[id];
    const earnedAt = sample && i < 4 ? new Date(Date.now() - i * 86_400_000).toISOString() : null;
    return { id, name, criterion, earnedAt, progress: { value: 0, target: 1, label } };
  });

  return {
    badges,
    identity: {
      name: 'Sample Student',
      avatarUrl: null,
      college: 'REVA University',
      branch: sample ? 'CSE' : null,
      semester: sample ? 3 : null,
      memberSince: '2026-11-01T00:00:00Z',
      stamina: sample ? 420 : 0,
    },
    stats: {
      quizzesCompleted: sample ? 12 : 0,
      averageScore: sample ? 78 : null,
      bestScore: sample ? 95 : null,
      trapsResolved: sample ? 5 : 0,
      streakDays: sample ? 3 : 0,
      needsPractice: sample
        ? { quizId: 'java-3', quizTitle: 'Unit 3: Strings and Exceptions', subjectTitle: 'Java', scorePct: 55 }
        : null,
      activity: sample
        ? [0, 1, 2, 5, 6, 9, 14, 15, 21, 30, 33, 47, 60, 61, 90].map((ago, i) => ({ day: day(ago), count: (i % 8) + 1 }))
        : [],
    },
  };
}
