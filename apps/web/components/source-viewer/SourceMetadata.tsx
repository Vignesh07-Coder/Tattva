import type { LearningSource } from '../../lib/workspace-types';

export function SourceMetadata({ source }: { source: LearningSource }) {
  const isUrl = /^https?:\/\//i.test(source.sourceReference);

  return (
    <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-fg-muted">
      <div className="flex gap-1.5">
        <dt>Runtime</dt>
        <dd className="text-fg-body font-mono">{source.durationMinutes} min</dd>
      </div>
      {isUrl ? (
        <div className="flex gap-1.5">
          <dd>
            <a
              href={source.sourceReference}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-gold hover:underline"
            >
              Watch on YouTube ↗
            </a>
          </dd>
        </div>
      ) : (
        <div className="flex min-w-0 gap-1.5">
          <dt className="shrink-0">Reference</dt>
          <dd className="font-mono text-fg-body break-all">{source.sourceReference}</dd>
        </div>
      )}
    </dl>
  );
}
