import type { LearningSource } from '../../lib/workspace-types';
import { Panel } from '../shared/Panel';
import { Badge } from '../shared/Badge';
import { SourceMetadata } from './SourceMetadata';
import { FormattedArticleReader } from '../community/FormattedArticleReader';

export function SourceViewer({ source, body }: { source: LearningSource; body: string }) {
  return (
    <Panel title="Source material" className="h-full lg:border-r lg:border-line">
      <div className="flex h-full flex-col overflow-y-auto">
        <div className="shrink-0 space-y-2.5 border-b border-line px-6 py-5">
          <div className="flex items-center gap-2">
            <Badge tone="accent">{source.sourceType === 'video' ? 'Textbook Chapter' : source.sourceType}</Badge>
          </div>
          <h1 className="text-xl font-semibold leading-snug text-fg font-display">{source.title}</h1>
          <p className="text-sm leading-relaxed text-fg-muted font-sans">{source.description}</p>
          <SourceMetadata source={source} />
        </div>

        <article className="flex-1 px-6 py-6 max-w-prose">
          <FormattedArticleReader content={body} />
        </article>
      </div>
    </Panel>
  );
}
