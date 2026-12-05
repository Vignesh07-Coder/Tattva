'use client';

import { useCallback, useEffect, useState } from 'react';
import { Flame, Pencil } from 'lucide-react';
import type { Inquiry, ProfileIdentity, ProfileStats, ProfileSummaryResponse, ProfileUpdate } from '@tattva/contracts';
import { getProfile, updateProfile } from '../../lib/api-client';
import { formatDay, initials } from '../../lib/profile';
import { EditProfileSheet } from './EditProfileSheet';

export interface ProfileViewProps {
  isAnonymous?: boolean;
  inquiries?: Inquiry[];
  onSelectInquiry?: (inquiryId: string) => void;
  onStartInquiry?: () => void;
  onSaveAccount?: () => void;
}

const card = 'rounded-2xl border border-line bg-surface-1 p-5 shadow-card md:p-6';
const eyebrow = 'font-mono text-xs uppercase tracking-[0.06em] text-fg-muted';

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <p className="text-sm text-fg-body">
      Couldn&apos;t load this section.{' '}
      <button type="button" onClick={onRetry} className="min-h-11 font-semibold text-gold cursor-pointer">
        Retry
      </button>
    </p>
  );
}

function Header({ identity, onEdit }: { identity: ProfileIdentity; onEdit: () => void }) {
  const details = [identity.college, identity.branch, identity.semester && `Semester ${identity.semester}`]
    .filter(Boolean)
    .join(' · ');
  const since = new Date(identity.memberSince).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  const ring = 'h-14 w-14 shrink-0 rounded-full border border-gold-line md:h-16 md:w-16';

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        {identity.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small remote avatar needs no image pipeline
          <img src={identity.avatarUrl} alt="" referrerPolicy="no-referrer" className={ring} />
        ) : (
          <div aria-hidden className={`${ring} grid place-items-center bg-gold-wash font-display text-lg font-semibold text-gold`}>
            {initials(identity.name)}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="break-words font-display text-xl font-semibold leading-tight text-fg md:text-2xl">{identity.name}</h1>
          {details && <p className="text-sm text-fg-muted">{details}</p>}
          <p className="font-mono text-xs uppercase text-fg-muted">Member since {since}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-gold-wash px-3 py-1 font-mono text-xs text-gold">● {identity.stamina} STAMINA</span>
        <button
          type="button"
          onClick={onEdit}
          aria-label="Edit profile"
          className="grid h-11 w-11 place-items-center rounded-lg border border-line-strong text-fg-body hover:text-fg cursor-pointer"
        >
          <Pencil className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function Stats({ stats }: { stats: ProfileStats }) {
  const tiles = [
    { label: 'Quizzes completed', value: String(stats.quizzesCompleted) },
    {
      label: 'Average score',
      value: stats.averageScore === null ? '—' : `${stats.averageScore}%`,
      hint: stats.bestScore === null ? undefined : `Best: ${stats.bestScore}%`,
    },
    { label: 'Traps resolved', value: String(stats.trapsResolved) },
    { label: 'Day streak', value: String(stats.streakDays), flame: stats.streakDays >= 2 },
  ];
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => (
        <li key={tile.label} className="rounded-xl bg-surface-2 p-4">
          <p className="flex items-center gap-1.5 font-display text-xl font-semibold tabular-nums text-fg md:text-2xl">
            {tile.value}
            {tile.flame && <Flame aria-hidden className="h-5 w-5 text-gold" />}
          </p>
          <p className={eyebrow}>{tile.label}</p>
          {tile.hint && <p className="text-xs text-fg-muted">{tile.hint}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Every number here comes from the server's profile summary. */
export function ProfileView({ isAnonymous, inquiries = [], onSelectInquiry, onStartInquiry, onSaveAccount }: ProfileViewProps) {
  const [summary, setSummary] = useState<ProfileSummaryResponse['data'] | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(() => {
    getProfile()
      .then((response) => {
        setSummary(response.data);
        setFailed(false);
      })
      .catch((error) => {
        console.warn('Could not load the profile', error);
        setFailed(true);
      });
  }, []);

  useEffect(load, [load]);

  const save = async (update: ProfileUpdate) => {
    const response = await updateProfile(update);
    setSummary(response.data);
  };

  const retry = () => {
    setFailed(false);
    setSummary(null);
    load();
  };

  const identity = summary?.identity ?? null;
  const stats = summary?.stats ?? null;
  const loading = !summary && !failed;
  const skeleton = (height: string) => <div className={`${height} animate-pulse rounded-xl bg-surface-2 motion-reduce:animate-none`} />;

  return (
    <div className="mx-auto max-w-[960px] space-y-4 p-4 text-fg md:space-y-5 md:p-6">
      <section className={card} aria-busy={loading}>
        {identity ? <Header identity={identity} onEdit={() => setEditing(true)} /> : loading ? skeleton('h-16') : <LoadError onRetry={retry} />}
      </section>

      {identity && (!identity.branch || !identity.semester) && (
        <div className={`${card} flex flex-wrap items-center justify-between gap-2`}>
          <p className="text-sm text-fg-body">Add your branch and semester to see your SEE readiness.</p>
          <button type="button" onClick={() => setEditing(true)} className="min-h-11 text-sm font-semibold text-gold cursor-pointer">
            Add details
          </button>
        </div>
      )}

      {isAnonymous && onSaveAccount && (
        <div className={`${card} flex flex-wrap items-center justify-between gap-2`}>
          <p className="text-sm text-fg-body">Save your account to keep this progress on your other devices.</p>
          <button type="button" onClick={onSaveAccount} className="min-h-11 text-sm font-semibold text-gold cursor-pointer">
            Save account
          </button>
        </div>
      )}

      <section className={card} aria-label="Your progress" aria-busy={loading}>
        {stats ? <Stats stats={stats} /> : loading ? skeleton('h-24') : <LoadError onRetry={retry} />}
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className={eyebrow}>
          Your knowledge graphs <span className="rounded-full bg-surface-2 px-2">{inquiries.length}</span>
        </h2>
        {inquiries.length === 0 ? (
          <p className="text-sm text-fg-body">
            Your graphs appear here once you ask your first question.{' '}
            {onStartInquiry && (
              <button type="button" onClick={onStartInquiry} className="min-h-11 font-semibold text-gold cursor-pointer">
                Start an inquiry →
              </button>
            )}
          </p>
        ) : (
          <ul className="space-y-2">
            {(showAll ? inquiries : inquiries.slice(0, 3)).map((inquiry) => (
              <li key={inquiry.id}>
                <button
                  type="button"
                  onClick={() => onSelectInquiry?.(inquiry.id)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-transparent bg-surface-2 p-3 text-left hover:border-line-strong hover:bg-surface-3 cursor-pointer"
                >
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm font-medium text-fg">{inquiry.title || 'Untitled inquiry'}</span>
                    <span className="font-mono text-xs uppercase text-fg-muted">Updated {formatDay(inquiry.updatedAt)}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-gold">Open →</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {inquiries.length > 3 && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="min-h-11 text-sm font-semibold text-gold cursor-pointer">
            {showAll ? 'Show fewer' : `Show all (${inquiries.length})`}
          </button>
        )}
      </section>

      {editing && identity && <EditProfileSheet identity={identity} onSave={save} onClose={() => setEditing(false)} />}
    </div>
  );
}
