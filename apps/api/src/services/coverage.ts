import type { CoverageStatus, ReviewStatus } from '@tattva/contracts';

/** One `topic_blocks` link, with the state of the block it points at. */
export interface LinkedBlock {
  required: boolean;
  reviewStatus: ReviewStatus;
  published: boolean;
}

/**
 * A topic's coverage. Learners can only see approved blocks of published
 * versions, so only those count. Callers must pass every link of the topic,
 * read with the server's credentials: a learner-scoped read hides the missing
 * blocks and would overstate coverage.
 *
 * - `no_source`: the learner can see nothing (also an unmapped syllabus line).
 * - `ready`: there is at least one required block and all of them are visible.
 * - `partial`: anything in between.
 */
export function computeCoverage(links: ReadonlyArray<LinkedBlock>): CoverageStatus {
  const visible = (block: LinkedBlock) => block.published && block.reviewStatus === 'approved';
  if (!links.some(visible)) return 'no_source';

  const required = links.filter((block) => block.required);
  return required.length > 0 && required.every(visible) ? 'ready' : 'partial';
}
