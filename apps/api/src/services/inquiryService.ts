import type {
  CreateQuestionNodeRequest,
  Inquiry,
  InquiryDetail,
  QuestionNode,
} from '@tattva/contracts';
import { createRequestScopedClient, getAdminClient, isSupabaseAdminConfigured } from '../integrations/supabase/client';
import { ApiError } from '../types/api';
import { ensureCuratedSourceExists, findLearningSourceById } from '../repositories/learningSourceRepository';
import {
  createInquiry as createInquiryRow,
  deleteInquiryById,
  findInquiryByIdForUser,
  listInquiriesForUser,
} from '../repositories/inquiryRepository';
import { createNodeAtomically, listNodesForInquiry, readStamina, resolveTrapForUser } from '../repositories/questionNodeRepository';
import { attachNodeConcepts, listConceptGraphForInquiry } from '../repositories/conceptGraphRepository';
import { generateQuestionNode, evaluateTrap } from '../integrations/sarvam/client';
import { buildConceptPromptContext, buildGraphContext, formatGraphContext, GraphContextError } from './graphContext';
import { dropCyclicPrerequisites, resolveAgainstKnown } from './conceptExtraction';
import { logger } from '../utils/logger';
import { resolveSourceForInquiry } from './sourceContext';
import type { ConceptGraph } from '@tattva/contracts';

/** What the model is told when a topic has no source text. */
const NO_SOURCE_PROMPT =
  'No source material is attached to this topic. Answer from established knowledge of the field. Do not claim that any source supports the answer.';

/** The concept layer is enrichment: failing to read it must not block a learner's question. */
async function loadConceptGraphSafely(client: Parameters<typeof listConceptGraphForInquiry>[0], inquiryId: string): Promise<ConceptGraph> {
  try {
    return await listConceptGraphForInquiry(client, inquiryId);
  } catch (error) {
    logger.warn({ err: error, inquiryId }, 'Concept graph unavailable; continuing without it');
    return { concepts: [], nodeConcepts: [], conceptEdges: [] };
  }
}

/**
 * Inquiry service (docs/ARCHITECTURE.md §3). Owns ownership checks and
 * cross-entity assembly; controllers never touch repositories directly.
 */
export async function createInquiryForUser(
  accessToken: string,
  userId: string,
  learningSourceId: string,
  title?: string,
): Promise<Inquiry> {
  const client = createRequestScopedClient(accessToken);

  let source = await findLearningSourceById(client, learningSourceId);
  if (!source) {
    source = await ensureCuratedSourceExists(learningSourceId);
  }
  if (!source) {
    throw new ApiError(404, 'learning_source_not_found', 'The referenced learning source does not exist');
  }

  return title !== undefined
    ? createInquiryRow(client, userId, learningSourceId, title)
    : createInquiryRow(client, userId, learningSourceId);
}

export async function createQuestionNodeForUser(
  accessToken: string, userId: string, inquiryId: string, input: CreateQuestionNodeRequest,
): Promise<QuestionNode> {
  const client = createRequestScopedClient(accessToken);
  const inquiry = await findInquiryByIdForUser(client, inquiryId, userId);
  if (!inquiry) throw new ApiError(404, 'inquiry_not_found', 'Inquiry not found');
  const source = await findLearningSourceById(client, inquiry.learningSourceId);
  if (!source) throw new ApiError(404, 'learning_source_not_found', 'The inquiry references a missing learning source');

  const existingNodes = await listNodesForInquiry(client, inquiryId);
  const rootQuestion = existingNodes.find((node) => node.parentNodeId === null)?.userQuestion ?? input.question;
  const context = await resolveSourceForInquiry(client, source, inquiry.title, rootQuestion);

  if (input.selectedFollowUpId) {
    const parent = existingNodes.find((node) => node.id === input.parentNodeId);
    if (!parent) throw new ApiError(404, 'parent_node_not_found', 'Parent node not found');
    if (parent.isTrap && !parent.trapResolvedAt) throw new ApiError(409, 'trap_unresolved', 'Resolve the trap before continuing.');
    const followUp = parent.followUps.find((item) => item.id === input.selectedFollowUpId);
    if (!followUp || followUp.isSelected || followUp.childNodeId) throw new ApiError(409, 'followup_unavailable', 'That follow-up has already been used or is unavailable.');
    if (followUp.questionText !== input.question) throw new ApiError(400, 'followup_question_mismatch', 'Use the selected follow-up question as written.');
  } else if (input.parentNodeId) {
    const parent = existingNodes.find((node) => node.id === input.parentNodeId);
    if (!parent) throw new ApiError(404, 'parent_node_not_found', 'Parent node not found');
    if (parent.isTrap && !parent.trapResolvedAt) throw new ApiError(409, 'trap_unresolved', 'Resolve the trap before continuing.');
  } else if (existingNodes.length > 0) {
    throw new ApiError(409, 'root_already_exists', 'This inquiry already has a root question. Select a follow-up or specify a parent node to branch from.');
  }

  if (!isSupabaseAdminConfigured()) throw new ApiError(503, 'admin_database_not_configured', 'Set SUPABASE_SERVICE_ROLE_KEY in apps/api/.env.local to enable graph writes.');

  let learningPath: string;
  try {
    const selectedFollowUpText = input.selectedFollowUpId ? input.question : null;
    learningPath = formatGraphContext(buildGraphContext(existingNodes, input.parentNodeId), selectedFollowUpText);
  } catch (error) {
    if (error instanceof GraphContextError) throw new ApiError(409, 'invalid_graph_ancestry', 'This branch has inconsistent ancestry and cannot be extended.');
    throw error;
  }

  const conceptGraph = await loadConceptGraphSafely(client, inquiryId);
  const conceptContext = buildConceptPromptContext(existingNodes, input.parentNodeId, conceptGraph);

  const generated = await generateQuestionNode({
    learningPath,
    otherBranches: conceptContext.otherBranches,
    knownConcepts: conceptContext.knownConcepts,
    knownConceptSlugs: conceptContext.knownConceptSlugs,
    question: input.question,
    sourceTitle: context.title,
    sourceDescription: context.description,
    // Placeholder text is not a source, so the model is told there is none.
    sourceContent: context.textStatus === 'none' ? NO_SOURCE_PROMPT : context.content,
    researchMode: input.researchMode,
  });
  const admin = getAdminClient();
  const id = await createNodeAtomically(admin, {
    userId, inquiryId, parentNodeId: input.parentNodeId ?? null,
    selectedFollowUpId: input.selectedFollowUpId ?? null, question: input.question,
    explanation: generated.explanation, researchMode: input.researchMode,
    isTrap: generated.isTrap, trapMetadata: generated.trapMetadata,
    followUps: generated.followUps,
  });

  // Best effort, after the node commits: a concept-write failure leaves a node
  // without concepts (recoverable via scripts/backfill-concepts.ts), never a lost answer.
  try {
    const extraction = dropCyclicPrerequisites(
      resolveAgainstKnown(generated.conceptExtraction, conceptContext.known),
      conceptGraph,
    );
    await attachNodeConcepts(admin, { userId, nodeId: id, extraction });
  } catch (error) {
    logger.warn({ err: error, nodeId: id }, 'Failed to attach concepts to node');
  }
  const created = (await listNodesForInquiry(client, inquiryId)).find((node) => node.id === id);
  if (!created) throw new Error('Created node could not be reloaded');
  return created;
}

export async function submitTrapAttempt(accessToken: string, userId: string, nodeId: string, response: string) {
  const client = createRequestScopedClient(accessToken);
  const { data, error } = await client.from('question_nodes')
    .select('id, inquiry_id, is_trap, trap_metadata, trap_resolved_at, inquiries!inner(user_id)')
    .eq('id', nodeId).eq('inquiries.user_id', userId).maybeSingle();
  if (error) throw new Error(`Failed to load trap: ${error.message}`);
  if (!data || !data.is_trap || !data.trap_metadata) throw new ApiError(404, 'trap_not_found', 'Trap not found');
  if (data.trap_resolved_at) throw new ApiError(409, 'trap_already_resolved', 'This trap has already been resolved.');
  const metadata = data.trap_metadata as { scenario?: unknown };
  if (typeof metadata.scenario !== 'string') throw new ApiError(422, 'invalid_trap_data', 'Trap metadata is incomplete.');
  if (!isSupabaseAdminConfigured()) throw new ApiError(503, 'admin_database_not_configured', 'Set SUPABASE_SERVICE_ROLE_KEY in apps/api/.env.local to resolve traps.');
  const evaluation = await evaluateTrap(response, metadata.scenario);
  // Count every evaluated answer. A failed count must not block the learner.
  const counted = await getAdminClient().rpc('record_trap_attempt', { p_node_id: nodeId });
  if (counted.error) logger.warn({ err: counted.error, nodeId }, 'Failed to count trap attempt');
  if (!evaluation.survived) return { result: 'retry' as const, feedback: evaluation.feedback };
  const trapResolvedAt = await resolveTrapForUser(getAdminClient(), userId, nodeId);
  return { result: 'survived' as const, trapResolvedAt, staminaAwarded: null };
}

export async function getStaminaForUser(accessToken: string, userId: string) {
  const client = createRequestScopedClient(accessToken);
  void userId; // The request token enforces owner-only ledger reads through RLS.
  return readStamina(client);
}

export async function listInquiries(accessToken: string, userId: string): Promise<Inquiry[]> {
  const client = createRequestScopedClient(accessToken);
  return listInquiriesForUser(client, userId);
}

export async function getInquiryDetail(
  accessToken: string,
  userId: string,
  inquiryId: string,
): Promise<InquiryDetail> {
  const client = createRequestScopedClient(accessToken);

  const inquiry = await findInquiryByIdForUser(client, inquiryId, userId);
  if (!inquiry || inquiry.userId !== userId) {
    // 404, not 403: do not leak existence of another user's resource (docs/ARCHITECTURE.md §7.1).
    throw new ApiError(404, 'inquiry_not_found', 'Inquiry not found');
  }

  const source = await findLearningSourceById(client, inquiry.learningSourceId);
  if (!source) {
    throw new ApiError(404, 'learning_source_not_found', 'The inquiry references a missing learning source');
  }

  const [nodes, conceptGraph] = await Promise.all([
    listNodesForInquiry(client, inquiry.id),
    loadConceptGraphSafely(client, inquiry.id),
  ]);

  const rootQuestion = nodes.find((node) => node.parentNodeId === null)?.userQuestion ?? '';
  // The source keeps its own title: the inquiry heading is not the source's name.
  const learningSource = await resolveSourceForInquiry(client, source, inquiry.title, rootQuestion);

  return { id: inquiry.id, learningSource, nodes, conceptGraph };
}

export async function deleteInquiryForUser(
  accessToken: string,
  userId: string,
  inquiryId: string,
): Promise<void> {
  const client = createRequestScopedClient(accessToken);
  const inquiry = await findInquiryByIdForUser(client, inquiryId, userId);
  if (!inquiry || inquiry.userId !== userId) {
    throw new ApiError(404, 'inquiry_not_found', 'Inquiry not found');
  }

  const admin = isSupabaseAdminConfigured() ? getAdminClient() : client;
  await deleteInquiryById(admin, inquiryId);
}
