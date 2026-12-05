'use client';

import { useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  Flame,
  Footprints,
  Lock,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  type LucideIcon,
} from 'lucide-react';
import type { ProfileBadge } from '@tattva/contracts';
import { formatDay } from '../../lib/profile';

const ICONS: Record<ProfileBadge['id'], LucideIcon> = {
  first_step: Footprints,
  curious_mind: Sparkles,
  unit_cleared: CheckCircle2,
  subject_ready: BookOpenCheck,
  perfect_score: Star,
  trap_spotter: ShieldCheck,
  first_try: Target,
  on_a_roll: Flame,
};

const indiaDay = (ts: string) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const status = (badge: ProfileBadge) =>
  badge.earnedAt ? `Earned ${formatDay(indiaDay(badge.earnedAt))}` : badge.progress.label;

/** One slim row of circles: gold when earned, faded when locked. Tap for details. */
export function BadgesRow({ badges }: { badges: ProfileBadge[] }) {
  const [openId, setOpenId] = useState<ProfileBadge['id'] | null>(null);
  const open = badges.find((badge) => badge.id === openId);
  const earned = badges.filter((badge) => badge.earnedAt).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-mono text-xs uppercase tracking-[0.06em] text-fg-body">Badges</h2>
        <p className="text-xs text-fg-body">
          {earned} of {badges.length} earned
        </p>
      </div>

      <ul className="grid grid-cols-4 justify-items-center gap-3 sm:flex sm:justify-between">
        {badges.map((badge) => {
          const Icon = ICONS[badge.id];
          return (
            <li key={badge.id}>
              <button
                type="button"
                title={`${badge.name}: ${badge.criterion}`}
                aria-label={`${badge.name}, ${badge.earnedAt ? 'earned' : 'locked'}`}
                aria-expanded={badge.id === openId}
                onClick={() => setOpenId(badge.id === openId ? null : badge.id)}
                className={`relative grid h-12 w-12 place-items-center rounded-full border transition-transform hover:scale-105 cursor-pointer motion-reduce:transform-none motion-reduce:transition-none ${
                  badge.earnedAt
                    ? 'border-gold-line bg-gold-wash text-gold-hover'
                    : 'border-line bg-surface-2 text-fg-muted opacity-80'
                } ${badge.id === openId ? 'ring-2 ring-gold-hover' : ''}`}
              >
                <Icon aria-hidden className="h-5 w-5" />
                {!badge.earnedAt && (
                  <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full border border-line bg-surface-1 text-fg-body">
                    <Lock aria-hidden className="h-2.5 w-2.5" />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <p role="status" className="text-xs text-fg-body">
        {open ? (
          <>
            <span className="font-semibold text-fg">{open.name}</span> · {open.criterion} · {status(open)}
          </>
        ) : (
          'Tap a badge to see how to earn it.'
        )}
      </p>
    </div>
  );
}
