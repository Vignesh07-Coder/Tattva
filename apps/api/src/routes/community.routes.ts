import { Router } from 'express';
import { z } from 'zod';
import {
  communityCommentResponseSchema,
  communityPostResponseSchema,
  createCommunityCommentRequestSchema,
  createCommunityPostRequestSchema,
  ingestCommunityRequestSchema,
  ingestCommunityResponseSchema,
  listCommunityCommentsResponseSchema,
  listCommunityPostsResponseSchema,
  sparkCommunityPostResponseSchema,
} from '@tattva/contracts';
import { requireAuth } from '../middleware/auth.middleware';
import { limitAiBurst, limitAiRequestsByIp } from '../middleware/rateLimit';
import { requireAiQuota } from '../middleware/aiQuota';
import { createRequestScopedClient } from '../integrations/supabase/client';
import { ApiError } from '../types/api';
import { ingestCommunityContent } from '../services/communityIngestionService';
import {
  createCommunityComment,
  createCommunityPost,
  listCommunityComments,
  listCommunityPosts,
  toggleCommunitySpark,
} from '../repositories/communityRepository';

const postIdParamsSchema = z.object({ postId: z.string().uuid() });

export const communityRouter = Router();

/** Burst cap shared by every community write (posts, comments, sparks). */
const limitCommunityWrites = limitAiBurst('community_write', { anonymous: 10, signedIn: 20 });

communityRouter.get('/posts', requireAuth, async (req, res) => {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const client = createRequestScopedClient(req.auth.accessToken);
  const posts = await listCommunityPosts(client, req.auth.userId);
  res.status(200).json(listCommunityPostsResponseSchema.parse({ data: posts }));
});

communityRouter.post(
  '/ingest',
  limitAiRequestsByIp,
  requireAuth,
  limitAiBurst('question', { anonymous: 5, signedIn: 8 }),
  // Ingestion calls Sarvam, so it spends one unit of the daily question quota
  // and counts towards the global daily cap.
  requireAiQuota('question'),
  async (req, res) => {
    if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
    const body = ingestCommunityRequestSchema.parse(req.body);
    const extracted = await ingestCommunityContent(body);
    res.status(200).json(ingestCommunityResponseSchema.parse({ data: extracted }));
  },
);

communityRouter.post('/posts', requireAuth, limitCommunityWrites, async (req, res) => {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const body = createCommunityPostRequestSchema.parse(req.body);
  const authorName = req.auth.isAnonymous ? 'Anonymous Researcher' : 'Tattva Member';
  const authorHandle = `@user_${req.auth.userId.slice(0, 6)}`;
  const created = await createCommunityPost({
    authorId: req.auth.userId,
    authorName,
    authorHandle,
    title: body.title,
    subtitle: body.subtitle,
    category: body.category,
    tags: body.tags,
    highlights: body.highlights,
    contentMarkdown: body.contentMarkdown,
    sourceUrl: body.sourceUrl ?? null,
  });
  res.status(201).json(communityPostResponseSchema.parse({ data: created }));
});

communityRouter.post('/posts/:postId/spark', requireAuth, limitCommunityWrites, async (req, res) => {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const { postId } = postIdParamsSchema.parse(req.params);
  const result = await toggleCommunitySpark(postId, req.auth.userId);
  res.status(200).json(sparkCommunityPostResponseSchema.parse({ data: result }));
});

communityRouter.get('/posts/:postId/comments', requireAuth, async (req, res) => {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const { postId } = postIdParamsSchema.parse(req.params);
  const client = createRequestScopedClient(req.auth.accessToken);
  const comments = await listCommunityComments(client, postId);
  res.status(200).json(listCommunityCommentsResponseSchema.parse({ data: comments }));
});

communityRouter.post('/posts/:postId/comments', requireAuth, limitCommunityWrites, async (req, res) => {
  if (!req.auth) throw new ApiError(401, 'missing_token', 'Authentication required');
  const { postId } = postIdParamsSchema.parse(req.params);
  const body = createCommunityCommentRequestSchema.parse(req.body);
  const authorName = req.auth.isAnonymous ? 'Anonymous Researcher' : 'Tattva Member';
  const created = await createCommunityComment({
    postId,
    authorId: req.auth.userId,
    authorName,
    body: body.body,
  });
  res.status(201).json(communityCommentResponseSchema.parse({ data: created }));
});
