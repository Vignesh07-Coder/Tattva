import type { SupabaseClient } from '@supabase/supabase-js';
import type { CommunityComment, CommunityPost } from '@tattva/contracts';
import { getAdminClient, isSupabaseAdminConfigured } from '../integrations/supabase/client';
import { ApiError } from '../types/api';
import { createLearningSource } from './learningSourceRepository';

interface CommunityPostRow {
  id: string;
  author_id: string | null;
  author_name: string;
  author_handle: string;
  title: string;
  subtitle: string;
  category: string;
  tags: string[];
  highlights: string[];
  content_markdown: string;
  source_url: string | null;
  learning_source_id: string | null;
  sparks_count: number;
  created_at: string;
}

interface CommunityCommentRow {
  id: string;
  post_id: string;
  author_id: string | null;
  author_name: string;
  body: string;
  created_at: string;
}

/**
 * Community writes go through the service role only: browsers have no insert,
 * update or delete policy (migration 20261129120000), so author names and spark
 * counts are always set here. Callers pass identities from the verified token.
 */
function writeClient(): SupabaseClient {
  if (!isSupabaseAdminConfigured()) {
    throw new ApiError(
      503,
      'admin_database_not_configured',
      'Set SUPABASE_SERVICE_ROLE_KEY in apps/api/.env.local to enable community writes.',
    );
  }
  return getAdminClient();
}

function mapPost(
  row: CommunityPostRow,
  starredPostIds: Set<string>,
  commentCounts: Map<string, number>,
): CommunityPost {
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorHandle: row.author_handle,
    title: row.title,
    subtitle: row.subtitle,
    category: row.category,
    tags: row.tags ?? [],
    highlights: row.highlights ?? [],
    contentMarkdown: row.content_markdown,
    sourceUrl: row.source_url,
    learningSourceId: row.learning_source_id,
    sparksCount: row.sparks_count,
    starredByUser: starredPostIds.has(row.id),
    commentsCount: commentCounts.get(row.id) ?? 0,
    createdAt: row.created_at,
  };
}

export async function listCommunityPosts(
  client: SupabaseClient,
  userId: string,
): Promise<CommunityPost[]> {
  const { data: posts, error } = await client
    .from('community_posts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    // Graceful empty list if migration hasn't been applied yet
    if (error.message.includes('community_posts')) return [];
    throw new Error(`Failed to list community posts: ${error.message}`);
  }

  const rows = (posts ?? []) as CommunityPostRow[];
  if (rows.length === 0) return [];

  const postIds = rows.map((r) => r.id);
  const [{ data: sparks }, { data: comments }] = await Promise.all([
    client.from('community_sparks').select('post_id').eq('user_id', userId).in('post_id', postIds),
    client.from('community_comments').select('post_id').in('post_id', postIds),
  ]);

  const starredSet = new Set((sparks ?? []).map((s: { post_id: string }) => s.post_id));
  const commentCounts = new Map<string, number>();
  for (const c of (comments ?? []) as Array<{ post_id: string }>) {
    commentCounts.set(c.post_id, (commentCounts.get(c.post_id) ?? 0) + 1);
  }

  return rows.map((row) => mapPost(row, starredSet, commentCounts));
}

export async function createCommunityPost(
  input: {
    authorId: string;
    authorName: string;
    authorHandle: string;
    title: string;
    subtitle: string;
    category: string;
    tags: string[];
    highlights: string[];
    contentMarkdown: string;
    sourceUrl: string | null;
  },
): Promise<CommunityPost> {
  const db = writeClient();
  // Also create a real `learning_sources` row so any Community post can be
  // forked directly into a Socratic Inquiry Workspace.
  const source = await createLearningSource({
    title: input.title,
    description: input.subtitle,
    content: input.contentMarkdown,
    sourceType: 'document',
    sourceReference: input.sourceUrl ?? `community/${input.category.toLowerCase().replace(/\s+/g, '-')}`,
    durationMinutes: 30,
  });

  const { data, error } = await db
    .from('community_posts')
    .insert({
      author_id: input.authorId,
      author_name: input.authorName,
      author_handle: input.authorHandle,
      title: input.title,
      subtitle: input.subtitle,
      category: input.category,
      tags: input.tags,
      highlights: input.highlights,
      content_markdown: input.contentMarkdown,
      source_url: input.sourceUrl,
      learning_source_id: source.id,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Failed to create community post: ${error?.message ?? 'unknown error'}`);
  }

  return mapPost(data as CommunityPostRow, new Set(), new Map());
}

export async function toggleCommunitySpark(
  postId: string,
  userId: string,
): Promise<{ postId: string; sparksCount: number; starredByUser: boolean }> {
  const db = writeClient();
  const { data: existing, error: readError } = await db
    .from('community_sparks')
    .select('post_id')
    .eq('post_id', postId)
    .eq('user_id', userId)
    .maybeSingle();
  if (readError) throw new Error(`Failed to read spark: ${readError.message}`);

  const starredByUser = !existing;
  const { error: writeError } = existing
    ? await db.from('community_sparks').delete().eq('post_id', postId).eq('user_id', userId)
    : await db.from('community_sparks').insert({ post_id: postId, user_id: userId });
  if (writeError) throw new Error(`Failed to toggle spark: ${writeError.message}`);

  // Counted from the spark rows (not incremented), so concurrent toggles cannot drift it.
  const { count, error: countError } = await db
    .from('community_sparks')
    .select('post_id', { count: 'exact', head: true })
    .eq('post_id', postId);
  if (countError) throw new Error(`Failed to count sparks: ${countError.message}`);

  const sparksCount = count ?? 0;
  const { error: updateError } = await db
    .from('community_posts')
    .update({ sparks_count: sparksCount })
    .eq('id', postId);
  if (updateError) throw new Error(`Failed to update spark count: ${updateError.message}`);

  return { postId, sparksCount, starredByUser };
}

export async function listCommunityComments(
  client: SupabaseClient,
  postId: string,
): Promise<CommunityComment[]> {
  const { data, error } = await client
    .from('community_comments')
    .select('id, post_id, author_id, author_name, body, created_at')
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to list comments: ${error.message}`);
  }

  return ((data ?? []) as CommunityCommentRow[]).map((c) => ({
    id: c.id,
    postId: c.post_id,
    authorId: c.author_id,
    authorName: c.author_name,
    body: c.body,
    createdAt: c.created_at,
  }));
}

export async function createCommunityComment(
  input: { postId: string; authorId: string; authorName: string; body: string },
): Promise<CommunityComment> {
  const { data, error } = await writeClient()
    .from('community_comments')
    .insert({
      post_id: input.postId,
      author_id: input.authorId,
      author_name: input.authorName,
      body: input.body,
    })
    .select('id, post_id, author_id, author_name, body, created_at')
    .single();

  if (error || !data) {
    throw new Error(`Failed to create comment: ${error?.message ?? 'unknown error'}`);
  }

  const c = data as CommunityCommentRow;
  return {
    id: c.id,
    postId: c.post_id,
    authorId: c.author_id,
    authorName: c.author_name,
    body: c.body,
    createdAt: c.created_at,
  };
}
