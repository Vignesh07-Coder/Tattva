import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CreateQuestionNodeRequest,
  Inquiry,
  InquiryDetail,
  LearningSourceSummary,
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
import type { ConceptGraph } from '@tattva/contracts';

/** The two original demo sources, which also back inquiries on custom topics. */
const ARENA_SOURCE_ID = '11111111-1111-4111-8111-111111111111';
const ATTENTION_SOURCE_ID = '22222222-2222-4222-8222-222222222222';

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

/**
 * Picks the text an answer is grounded in. A lecture or community source the
 * learner chose is used as it is. The two legacy demo sources also back
 * inquiries on unrelated custom topics, so for those the topic decides.
 */
async function resolveSourceContext(
  client: SupabaseClient,
  source: LearningSourceSummary,
  inquiryTitle: string | null,
  question: string,
): Promise<{ title: string; description: string; content: string }> {
  if (source.id !== ARENA_SOURCE_ID && source.id !== ATTENTION_SOURCE_ID) {
    return { title: source.title, description: source.description, content: source.content };
  }

  const title = inquiryTitle ?? '';
  const mentions = (text: string, terms: string[]) =>
    terms.some((term) => text.toLowerCase().includes(term));

  const isTransformer =
    mentions(question, ['transformer', 'vaswani', 'multi-head attention', 'self-attention']) ||
    mentions(title, ['transformer', 'attention is all you need']);
  const isArena =
    mentions(question, ['arena', 'bump pointer']) ||
    (mentions(question, ['allocator']) && mentions(question, ['malloc'])) ||
    mentions(title, ['arena']);

  if (isTransformer || isArena) {
    const demoId = isTransformer ? ATTENTION_SOURCE_ID : ARENA_SOURCE_ID;
    const demo = (await findLearningSourceById(client, demoId)) ?? source;
    return { title: title || demo.title, description: demo.description, content: demo.content };
  }

  // Isolated, dedicated context for this specific technical inquiry
  const topic = title || question.slice(0, 80);
  return {
    title: topic,
    description: `First-principles technical analysis and systems mechanics for: ${topic}`,
    content: `Domain: Computer Science, Software Engineering, AI & Systems Architecture.
Topic: ${topic}
Learner Question: ${question}

Foundational Analysis:
Analyze the fundamental mechanisms, algorithmic invariants, architectural trade-offs, and failure domains for ${topic}.
All follow-up questions must be strictly, uniquely focused on ${topic}.`,
  };
}

export async function createQuestionNodeForUser(
  accessToken: string, userId: string, inquiryId: string, input: CreateQuestionNodeRequest,
): Promise<QuestionNode> {
  const client = createRequestScopedClient(accessToken);
  const inquiry = await findInquiryByIdForUser(client, inquiryId, userId);
  if (!inquiry) throw new ApiError(404, 'inquiry_not_found', 'Inquiry not found');
  const source = await findLearningSourceById(client, inquiry.learningSourceId);
  if (!source) throw new ApiError(404, 'learning_source_not_found', 'The inquiry references a missing learning source');

  const context = await resolveSourceContext(client, source, inquiry.title, input.question);
  const existingNodes = await listNodesForInquiry(client, inquiryId);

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
    sourceContent: context.content,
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

  const tailoredSource = {
    ...source,
    title: inquiry.title || source.title,
  };

  return { id: inquiry.id, learningSource: tailoredSource, nodes, conceptGraph };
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
