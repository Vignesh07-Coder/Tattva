import { z } from 'zod';

export const communityCategorySchema = z.enum(['Maths for ML', 'COA', 'Systems', 'AI']);
export type CommunityCategory = z.infer<typeof communityCategorySchema>;

export const communityPostSchema = z.object({
  id: z.string().uuid(),
  authorId: z.string().uuid().nullable(),
  authorName: z.string(),
  authorHandle: z.string(),
  title: z.string(),
  subtitle: z.string(),
  category: z.string(),
  tags: z.array(z.string()),
  highlights: z.array(z.string()),
  contentMarkdown: z.string(),
  sourceUrl: z.string().nullable(),
  learningSourceId: z.string().uuid().nullable(),
  sparksCount: z.number().int().min(0),
  starredByUser: z.boolean(),
  commentsCount: z.number().int().min(0),
  createdAt: z.string(),
});

export type CommunityPost = z.infer<typeof communityPostSchema>;

export const communityCommentSchema = z.object({
  id: z.string().uuid(),
  postId: z.string().uuid(),
  authorId: z.string().uuid().nullable(),
  authorName: z.string(),
  body: z.string(),
  createdAt: z.string(),
});

export type CommunityComment = z.infer<typeof communityCommentSchema>;

export const ingestCommunityRequestSchema = z.object({
  mode: z.enum(['markdown', 'url']),
  rawText: z.string().max(40000).optional(),
  url: z.string().url().max(2000).optional(),
  category: communityCategorySchema.default('Maths for ML'),
});

export type IngestCommunityRequest = z.infer<typeof ingestCommunityRequestSchema>;

export const ingestCommunityResponseSchema = z.object({
  data: z.object({
    title: z.string(),
    subtitle: z.string(),
    category: z.string(),
    tags: z.array(z.string()),
    highlights: z.array(z.string()),
    contentMarkdown: z.string(),
    sourceUrl: z.string().nullable(),
  }),
});

export type IngestCommunityResponse = z.infer<typeof ingestCommunityResponseSchema>;

export const createCommunityPostRequestSchema = z.object({
  title: z.string().trim().min(3).max(200),
  subtitle: z.string().trim().min(3).max(400),
  category: communityCategorySchema,
  tags: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  highlights: z.array(z.string().trim().min(1).max(400)).min(1).max(6),
  contentMarkdown: z.string().trim().min(20).max(40000),
  sourceUrl: z.string().url().nullable().optional(),
});

export type CreateCommunityPostRequest = z.infer<typeof createCommunityPostRequestSchema>;

export const listCommunityPostsResponseSchema = z.object({
  data: z.array(communityPostSchema),
});

export const communityPostResponseSchema = z.object({
  data: communityPostSchema,
});

export const listCommunityCommentsResponseSchema = z.object({
  data: z.array(communityCommentSchema),
});

export const createCommunityCommentRequestSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

export const communityCommentResponseSchema = z.object({
  data: communityCommentSchema,
});

export const sparkCommunityPostResponseSchema = z.object({
  data: z.object({
    postId: z.string().uuid(),
    sparksCount: z.number().int().min(0),
    starredByUser: z.boolean(),
  }),
});
