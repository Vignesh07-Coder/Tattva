import type { LearningSource } from '../../lib/workspace-types';
import { Panel } from '../shared/Panel';
import { Badge } from '../shared/Badge';
import { SourceMetadata } from './SourceMetadata';
import { FormattedArticleReader } from '../community/FormattedArticleReader';

/** What the panel's text is. `textStatus` is absent when the API predates it. */
const TEXT_LABELS = {
  provided: { tone: 'accent', label: 'Source text' },
  ai_generated: { tone: 'danger', label: 'AI-written notes, not verified' },
  none: { tone: 'neutral', label: 'No source text yet' },
} as const;

export function SourceViewer({ source, body }: { source: LearningSource; body: string }) {
  const text = source.textStatus
    ? TEXT_LABELS[source.textStatus]
    : ({ tone: 'neutral', label: 'Source' } as const);

  return (
    <Panel title="Source material" className="h-full lg:border-r lg:border-line">
      <div className="flex h-full flex-col overflow-y-auto">
        <div className="shrink-0 space-y-2.5 border-b border-line px-6 py-5">
          <div className="flex items-center gap-2">
            <Badge tone={text.tone}>{text.label}</Badge>
          </div>
          <h1 className="text-xl font-semibold leading-snug text-fg font-display">{source.title}</h1>
          <p className="text-sm leading-relaxed text-fg-muted font-sans">{source.description}</p>
          {source.sourceReference && <SourceMetadata source={source} />}
          {source.textStatus === 'none' && (
            <p className="text-xs text-fg-body">
              Answers here are AI explanations from general knowledge, not checked against a source.
            </p>
          )}
        </div>

        <article className="flex-1 px-6 py-6 max-w-prose">
          <FormattedArticleReader content={body} />
        </article>
      </div>
    </Panel>
  );
}
