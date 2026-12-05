'use client';

import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { Pencil, Share2 } from 'lucide-react';
import type { ProfileIdentity, ProfileStats, ProfileSummaryResponse, ProfileUpdate } from '@tattva/contracts';
import { getProfile, updateProfile } from '../../lib/api-client';
import { initials, shareText } from '../../lib/profile';
import { ActivityHeatmap } from './ActivityHeatmap';
import { BadgesRow } from './BadgesRow';
import { EditProfileSheet } from './EditProfileSheet';
import { isPreview, previewSummary } from './previewData';

export interface ProfileViewProps {
  onPractise?: (quizId: string) => void;
}

const card = 'card-in rounded-2xl border border-line bg-surface-1 p-5 shadow-card md:p-6';
const stagger = (index: number) => ({ '--card-index': index }) as CSSProperties;
const tileStyle = 'rounded-xl bg-surface-2 p-4 transition-colors hover:bg-surface-3 motion-reduce:transition-none';

const block = 'animate-pulse bg-surface-2 [animation-duration:1.6s] motion-reduce:animate-none';

/** Placeholders shaped like the card they stand in for. */
function Skeleton({ shape }: { shape: 'header' | 'stats' | 'badges' | 'activity' }) {
  const title = <div className={`${block} h-3 w-24 rounded-full`} />;
  return (
    <div aria-hidden>
      {shape === 'header' && (
        <div className="flex items-center gap-4">
          <div className={`${block} h-14 w-14 shrink-0 rounded-full md:h-16 md:w-16`} />
          <div className="space-y-2">
            <div className={`${block} h-6 w-40 rounded-lg`} />
            <div className={`${block} h-3 w-56 max-w-full rounded-full`} />
            <div className={`${block} h-3 w-32 rounded-full`} />
          </div>
        </div>
      )}
      {shape === 'stats' && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${block} h-28 rounded-xl`} />
          ))}
        </div>
      )}
      {shape === 'badges' && (
        <div className="space-y-3">
          {title}
          <div className="grid grid-cols-4 justify-items-center gap-3 sm:flex sm:justify-between">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className={`${block} h-12 w-12 rounded-full`} />
            ))}
          </div>
        </div>
      )}
      {shape === 'activity' && (
        <div className="space-y-3">
          {title}
          <div className={`${block} h-28 rounded-xl`} />
        </div>
      )}
    </div>
  );
}
const eyebrow = 'font-mono text-xs uppercase tracking-[0.06em] text-fg-body';

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <p className="text-sm text-fg-body">
      Couldn&apos;t load this section.{' '}
      <button type="button" onClick={onRetry} className="min-h-11 font-semibold text-gold-hover cursor-pointer">
        Retry
      </button>
    </p>
  );
}

const iconButton =
  'grid h-11 w-11 place-items-center rounded-lg border border-line-strong text-fg-body hover:text-fg cursor-pointer';

/** The system share sheet where there is one, otherwise the clipboard. */
function ShareButton({ stats }: { stats: ProfileStats | null }) {
  const [message, setMessage] = useState('');

  const share = async () => {
    const text = shareText(stats);
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setMessage('Copied');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return; // sheet closed
      setMessage("Couldn't share");
    }
    window.setTimeout(() => setMessage(''), 2500);
  };

  return (
    <>
      <span role="status" className="text-xs text-fg-body">
        {message}
      </span>
      <button type="button" onClick={share} aria-label="Share your progress" title="Share" className={iconButton}>
        <Share2 className="h-4 w-4" />
      </button>
    </>
  );
}

function Header({
  identity,
  stats,
  onEdit,
}: {
  identity: ProfileIdentity;
  stats: ProfileStats | null;
  onEdit: () => void;
}) {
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
          <div aria-hidden className={`${ring} grid place-items-center bg-gold-wash font-display text-lg font-semibold text-gold-hover`}>
            {initials(identity.name)}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="break-words font-display text-xl font-semibold leading-tight text-fg md:text-2xl">{identity.name}</h1>
          {details && <p className="text-sm text-fg-body">{details}</p>}
          <p className="font-mono text-xs uppercase text-fg-body">Member since {since}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-gold-wash px-3 py-1 font-mono text-xs text-gold-hover">● {identity.stamina} STAMINA</span>
        <ShareButton stats={stats} />
        <button type="button" onClick={onEdit} aria-label="Edit profile" className={iconButton}>
          <Pencil className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function Stats({ stats, onPractise }: { stats: ProfileStats; onPractise?: (quizId: string) => void }) {
  const tiles = [
    { label: 'Quizzes completed', value: String(stats.quizzesCompleted) },
    {
      label: 'Average score',
      value: stats.averageScore === null ? '—' : `${stats.averageScore}%`,
      hint: stats.bestScore === null ? undefined : `Best: ${stats.bestScore}%`,
    },
    { label: 'Traps resolved', value: String(stats.trapsResolved) },
  ];
  const weakest = stats.needsPractice;
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => (
        <li key={tile.label} className={tileStyle}>
          <p className="flex items-center gap-1.5 font-display text-xl font-semibold tabular-nums text-fg md:text-2xl">
            {tile.value}
          </p>
          <p className={eyebrow}>{tile.label}</p>
          {tile.hint && <p className="text-xs text-fg-body">{tile.hint}</p>}
        </li>
      ))}
      <li className={tileStyle}>
        <p className="font-display text-xl font-semibold tabular-nums text-fg md:text-2xl">
          {weakest ? `${weakest.scorePct}%` : '—'}
        </p>
        <p className={eyebrow}>Needs practice</p>
        {weakest ? (
          <>
            <p className="text-xs text-fg-body">
              {weakest.subjectTitle} · {weakest.quizTitle}
            </p>
            {onPractise && (
              <button
                type="button"
                onClick={() => onPractise(weakest.quizId)}
                className="mt-2 min-h-11 rounded-lg bg-gold-hover px-3 text-sm font-semibold text-gold-ink cursor-pointer md:min-h-9"
              >
                Practise →
              </button>
            )}
          </>
        ) : (
          <p className="text-xs text-fg-body">Finish a quiz to see this.</p>
        )}
      </li>
    </ul>
  );
}

/** Every number here comes from the server's profile summary. */
export function ProfileView({ onPractise }: ProfileViewProps) {
  const [summary, setSummary] = useState<ProfileSummaryResponse['data'] | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    const preview = previewSummary();
    (preview ?? getProfile())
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
    if (isPreview()) return; // preview data is never saved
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

  return (
    <div className="mx-auto max-w-[960px] space-y-4 p-4 text-fg md:space-y-5 md:p-6">
      <section className={card} style={stagger(0)} aria-busy={loading}>
        {identity ? <Header identity={identity} stats={summary?.stats ?? null} onEdit={() => setEditing(true)} /> : loading ? <Skeleton shape="header" /> : <LoadError onRetry={retry} />}
      </section>

      {identity && (!identity.branch || !identity.semester) && (
        <div className={`${card} flex flex-wrap items-center justify-between gap-2`}>
          <p className="text-sm text-fg-body">Add your branch and semester to see your SEE readiness.</p>
          <button type="button" onClick={() => setEditing(true)} className="min-h-11 text-sm font-semibold text-gold-hover cursor-pointer">
            Add details
          </button>
        </div>
      )}

      <section className={card} style={stagger(1)} aria-label="Your progress" aria-busy={loading}>
        {stats ? <Stats stats={stats} onPractise={onPractise} /> : loading ? <Skeleton shape="stats" /> : <LoadError onRetry={retry} />}
      </section>

      {(summary || loading) && (
        <section className={card} style={stagger(2)} aria-busy={loading}>
          {summary?.badges ? <BadgesRow badges={summary.badges} /> : loading ? <Skeleton shape="badges" /> : <LoadError onRetry={retry} />}
        </section>
      )}

      {(stats || loading) && (
        <section className={card} style={stagger(3)} aria-busy={loading}>
          {stats ? <ActivityHeatmap activity={stats.activity} streakDays={stats.streakDays} /> : <Skeleton shape="activity" />}
        </section>
      )}

      {editing && identity && <EditProfileSheet identity={identity} onSave={save} onClose={() => setEditing(false)} />}
    </div>
  );
}
