'use client';

import { Flame, GitBranch, Layers, ShieldCheck, User } from 'lucide-react';
import type { Inquiry } from '@tattva/contracts';

export interface ProfileViewProps {
  userId?: string;
  staminaBalance?: number;
  streakDays?: number;
  inquiries?: Inquiry[];
  conqueredInquiryIds?: string[];
  onSelectInquiry?: (inquiryId: string) => void;
}

export function ProfileView({
  userId = 'anonymous',
  staminaBalance = 0,
  streakDays = 0,
  inquiries = [],
  conqueredInquiryIds = [],
  onSelectInquiry,
}: ProfileViewProps) {
  const trapsResolvedCount = conqueredInquiryIds.length;

  const badges = [
    {
      id: 'first-inquiry',
      label: 'First Inquiry',
      detail: `${inquiries.length} ${inquiries.length === 1 ? 'graph' : 'graphs'} created`,
      icon: GitBranch,
      earned: inquiries.length > 0,
    },
    {
      id: 'trap-survivor',
      label: 'Trap Survivor',
      detail: `${trapsResolvedCount} ${trapsResolvedCount === 1 ? 'inquiry' : 'inquiries'} with every trap resolved`,
      icon: ShieldCheck,
      earned: trapsResolvedCount > 0,
    },
    {
      id: 'stamina-builder',
      label: 'Stamina Builder',
      detail: `${staminaBalance} stamina earned`,
      icon: Layers,
      earned: staminaBalance > 0,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 text-fg">
      <div className="rounded-2xl border border-line bg-surface-1 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-surface-2 border border-line-strong flex items-center justify-center">
            <User className="w-5 h-5 text-fg-body" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-fg">Learner Profile</h1>
            <p className="font-mono text-xs text-fg-muted">ID: {userId.slice(0, 12)}</p>
          </div>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs">
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
            <span className="text-fg-muted">Stamina: </span>
            <span className="font-bold text-gold">{staminaBalance}</span>
          </div>
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-gold" />
            <span className="font-bold text-fg">{streakDays}d</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {badges.map((b) => {
          const Icon = b.icon;
          return (
            <div
              key={b.id}
              className={`rounded-xl border p-4 space-y-1 ${
                b.earned
                  ? 'border-gold-line bg-surface-1 text-fg'
                  : 'border-line bg-surface-1/50 text-fg-muted'
              }`}
            >
              <div className="flex items-center gap-2 font-mono text-xs font-bold">
                <Icon className={`w-4 h-4 ${b.earned ? 'text-gold' : 'text-fg-faint'}`} />
                <span>{b.label}</span>
              </div>
              <p className="text-xs text-fg-muted">{b.detail}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-line bg-surface-1 p-6 space-y-3">
        <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-fg-muted">
          Your Knowledge Graphs ({inquiries.length})
        </h2>
        {inquiries.length === 0 ? (
          <p className="text-sm text-fg-muted">
            No inquiries yet. Start from Masterclass or Overview to build your first Knowledge Graph.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {inquiries.map((inq) => (
              <li key={inq.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-fg truncate">{inq.title || 'Untitled Inquiry'}</p>
                  <p className="font-mono text-xs text-fg-muted">
                    Updated {new Date(inq.updatedAt).toLocaleDateString()}
                  </p>
                </div>
                {onSelectInquiry && (
                  <button
                    type="button"
                    onClick={() => onSelectInquiry(inq.id)}
                    className="rounded-lg border border-line-strong bg-surface-2 px-3 py-1 text-xs font-medium text-fg hover:bg-surface-3 cursor-pointer"
                  >
                    Open
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
