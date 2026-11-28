'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  GitBranch,
  Heart,
  Link2,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { CommunityComment, CommunityCategory, CommunityPost } from '@tattva/contracts';
import {
  createCommunityComment,
  createCommunityPost,
  ingestCommunityContent,
  listCommunityComments,
  listCommunityPosts,
  toggleCommunitySpark,
} from '../../lib/api-client';
import { FormattedArticleReader } from './FormattedArticleReader';

interface CommunityViewProps {
  onForkPostToInquiry?: (post: CommunityPost) => void;
}

const CATEGORIES: Array<'All' | CommunityCategory> = ['All', 'Maths for ML', 'COA', 'Systems', 'AI'];

export const CommunityView: React.FC<CommunityViewProps> = ({ onForkPostToInquiry }) => {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'All' | CommunityCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Ingestion modal state
  const [isIngestOpen, setIsIngestOpen] = useState(false);
  const [ingestMode, setIngestMode] = useState<'markdown' | 'url'>('markdown');
  const [ingestCategory, setIngestCategory] = useState<CommunityCategory>('Maths for ML');
  const [rawText, setRawText] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [ingestError, setIngestError] = useState<string | null>(null);

  // Extracted draft fields
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('');
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [draftHighlights, setDraftHighlights] = useState<string[]>([]);
  const [draftContent, setDraftContent] = useState('');
  const [draftSourceUrl, setDraftSourceUrl] = useState<string | null>(null);
  const [hasExtracted, setHasExtracted] = useState(false);

  // Comments
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [commentInput, setCommentInput] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await listCommunityPosts();
        if (active) setPosts(res.data);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load community posts.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId) ?? null,
    [posts, selectedPostId],
  );

  useEffect(() => {
    if (!selectedPostId) {
      setComments([]);
      return;
    }
    let active = true;
    listCommunityComments(selectedPostId)
      .then((res) => {
        if (active) setComments(res.data);
      })
      .catch(() => {
        if (active) setComments([]);
      });
    return () => {
      active = false;
    };
  }, [selectedPostId]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [posts, selectedCategory, searchQuery]);

  const resetIngestModal = () => {
    setIngestError(null);
    setRawText('');
    setSourceUrl('');
    setDraftTitle('');
    setDraftSubtitle('');
    setDraftTags([]);
    setDraftHighlights([]);
    setDraftContent('');
    setDraftSourceUrl(null);
    setHasExtracted(false);
  };

  const handleExtract = async () => {
    setIngestError(null);
    setIsExtracting(true);
    try {
      const res = await ingestCommunityContent({
        mode: ingestMode,
        category: ingestCategory,
        ...(ingestMode === 'markdown' ? { rawText } : { url: sourceUrl }),
      });
      setDraftTitle(res.data.title);
      setDraftSubtitle(res.data.subtitle);
      setDraftTags(res.data.tags);
      setDraftHighlights(res.data.highlights);
      setDraftContent(res.data.contentMarkdown);
      setDraftSourceUrl(res.data.sourceUrl);
      setHasExtracted(true);
    } catch (err) {
      setIngestError(err instanceof Error ? err.message : 'Ingestion failed.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setIngestError(null);
    setIsPublishing(true);
    try {
      const res = await createCommunityPost({
        title: draftTitle,
        subtitle: draftSubtitle,
        category: ingestCategory,
        tags: draftTags,
        highlights: draftHighlights.filter((h) => h.trim().length > 0),
        contentMarkdown: draftContent,
        sourceUrl: draftSourceUrl,
      });
      setPosts((prev) => [res.data, ...prev]);
      setIsIngestOpen(false);
      resetIngestModal();
    } catch (err) {
      setIngestError(err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSpark = async (postId: string) => {
    try {
      const res = await toggleCommunitySpark(postId);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, sparksCount: res.data.sparksCount, starredByUser: res.data.starredByUser }
            : p,
        ),
      );
    } catch {
      // ignore transient error
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !commentInput.trim()) return;
    try {
      const res = await createCommunityComment(selectedPost.id, commentInput.trim());
      setComments((prev) => [...prev, res.data]);
      setPosts((prev) =>
        prev.map((p) => (p.id === selectedPost.id ? { ...p, commentsCount: p.commentsCount + 1 } : p)),
      );
      setCommentInput('');
    } catch {
      // ignore
    }
  };

  if (selectedPost) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 text-fg">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedPostId(null)}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface-1 px-3 py-1.5 text-xs font-mono text-fg-muted hover:text-fg cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Community</span>
          </button>

          {onForkPostToInquiry && selectedPost.learningSourceId && (
            <button
              type="button"
              onClick={() => onForkPostToInquiry(selectedPost)}
              className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2 text-xs font-mono font-bold text-gold-ink hover:bg-gold-hover cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Fork to Knowledge Graph</span>
            </button>
          )}
        </div>

        <article className="rounded-2xl border border-line bg-surface-1 p-6 sm:p-8 space-y-6">
          <div className="space-y-2 border-b border-line pb-5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-fg-muted">
              <span className="px-2 py-0.5 rounded bg-surface-2 text-gold border border-gold-line">
                {selectedPost.category}
              </span>
              <span>{selectedPost.authorName}</span>
              <span>·</span>
              <span>{new Date(selectedPost.createdAt).toLocaleDateString()}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-normal text-fg">{selectedPost.title}</h1>
            <p className="text-sm text-fg-muted">{selectedPost.subtitle}</p>
            {selectedPost.sourceUrl && (
              <a
                href={selectedPost.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-gold hover:underline"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Original Source ↗</span>
              </a>
            )}
          </div>

          {selectedPost.highlights.length > 0 && (
            <div className="rounded-xl border border-line-strong bg-surface-2 p-4 space-y-2">
              <p className="font-mono text-xs font-bold text-gold">Key Highlights</p>
              <ul className="space-y-1.5 text-xs sm:text-sm text-fg-body list-disc pl-4">
                {selectedPost.highlights.map((h, idx) => (
                  <li key={idx}>{h}</li>
                ))}
              </ul>
            </div>
          )}

          <FormattedArticleReader content={selectedPost.contentMarkdown} />
        </article>

        <section className="rounded-2xl border border-line bg-surface-1 p-6 space-y-4">
          <h2 className="font-mono text-xs font-bold text-fg-muted">
            Discussion ({comments.length})
          </h2>
          <form onSubmit={handleAddComment} className="flex gap-2">
            <input
              type="text"
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="Add a technical note or question..."
              className="flex-1 rounded-xl border border-line-strong bg-surface-2 px-3 py-2 text-xs text-fg placeholder-fg-faint focus:border-gold focus:outline-none"
            />
            <button
              type="submit"
              disabled={!commentInput.trim()}
              className="rounded-xl bg-surface-3 px-4 py-2 text-xs font-semibold text-fg hover:bg-gold hover:text-gold-ink transition cursor-pointer disabled:opacity-40"
            >
              Comment
            </button>
          </form>

          <div className="space-y-3">
            {comments.map((c) => (
              <div key={c.id} className="rounded-xl border border-line bg-surface-2 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between text-fg-muted font-mono">
                  <span className="font-bold text-fg">{c.authorName}</span>
                  <span>{new Date(c.createdAt).toLocaleDateString()}</span>
                </div>
                <p className="text-fg-body">{c.body}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 text-fg">
      <div className="rounded-2xl border border-line bg-surface-2 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-block font-mono text-xs font-bold text-gold">
            Community Knowledge Ingestion
          </span>
          <h1 className="text-2xl sm:text-3xl font-normal text-fg">
            Ingest. Distill. Fork to Inquiry.
          </h1>
          <p className="text-xs sm:text-sm text-fg-muted max-w-2xl">
            Paste lecture notes, technical markdown, or an article URL. Sarvam AI extracts key highlights and turns it into a forkable learning source.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetIngestModal();
            setIsIngestOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2.5 font-mono text-xs font-bold text-gold-ink hover:bg-gold-hover cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ingest Material</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-surface-3 text-fg font-bold'
                  : 'border border-line bg-surface-2 text-fg-muted hover:text-fg'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter posts..."
            className="w-full rounded-xl border border-line bg-surface-1 pl-8 pr-3 py-1.5 text-xs text-fg placeholder-fg-faint focus:border-gold focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-fg-muted">Loading community feed…</div>
      ) : error ? (
        <div className="rounded-xl border border-trap/30 bg-trap-wash p-4 text-xs text-trap">{error}</div>
      ) : filteredPosts.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface-1 p-12 text-center space-y-3">
          <p className="text-sm text-fg-body">No ingested community notes yet.</p>
          <p className="text-xs text-fg-muted">
            Click &ldquo;Ingest Material&rdquo; to extract highlights from a technical URL or markdown note.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filteredPosts.map((post) => (
            <div
              key={post.id}
              className="rounded-2xl border border-line bg-surface-1 p-5 flex flex-col justify-between gap-4 hover:border-line-strong transition"
            >
              <div className="space-y-2 cursor-pointer" onClick={() => setSelectedPostId(post.id)}>
                <div className="flex items-center justify-between font-mono text-xs text-fg-muted">
                  <span className="px-2 py-0.5 rounded bg-surface-2 text-gold">{post.category}</span>
                  <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                </div>
                <h2 className="text-lg font-medium text-fg leading-snug">{post.title}</h2>
                <p className="text-xs text-fg-muted line-clamp-2">{post.subtitle}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {post.tags.slice(0, 4).map((t) => (
                    <span key={t} className="font-mono text-xs px-2 py-0.5 rounded bg-surface-2 text-fg-muted">
                      #{t}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-line flex items-center justify-between text-xs font-mono text-fg-muted">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => void handleSpark(post.id)}
                    className={`inline-flex items-center gap-1 cursor-pointer ${
                      post.starredByUser ? 'text-gold' : 'hover:text-fg'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${post.starredByUser ? 'fill-current' : ''}`} />
                    <span>{post.sparksCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPostId(post.id)}
                    className="inline-flex items-center gap-1 hover:text-fg cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{post.commentsCount}</span>
                  </button>
                </div>

                {onForkPostToInquiry && post.learningSourceId && (
                  <button
                    type="button"
                    onClick={() => onForkPostToInquiry(post)}
                    className="inline-flex items-center gap-1 text-gold hover:underline cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Inquire</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {isIngestOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-bg/80 backdrop-blur-xs"
          onClick={() => setIsIngestOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-line-strong bg-surface-1 p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-base font-semibold text-fg">Ingest Technical Material</h2>
              <button
                type="button"
                onClick={() => setIsIngestOpen(false)}
                className="p-1 rounded-lg text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {ingestError && (
              <div className="rounded-lg border border-trap/40 bg-trap-wash px-3 py-2 text-xs text-trap">
                {ingestError}
              </div>
            )}

            {!hasExtracted ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 font-mono text-xs">
                  {(['markdown', 'url'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setIngestMode(m)}
                      className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                        ingestMode === m ? 'bg-surface-3 text-fg font-bold' : 'bg-surface-2 text-fg-muted'
                      }`}
                    >
                      {m === 'markdown' ? 'Paste Markdown / Notes' : 'Import from URL'}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block font-mono text-xs text-fg-muted mb-1">Track / Category</label>
                  <select
                    value={ingestCategory}
                    onChange={(e) => setIngestCategory(e.target.value as CommunityCategory)}
                    className="w-full rounded-xl border border-line-strong bg-surface-2 px-3 py-2 text-xs text-fg"
                  >
                    <option value="Maths for ML">Maths for ML</option>
                    <option value="COA">COA</option>
                    <option value="Systems">Systems</option>
                    <option value="AI">AI</option>
                  </select>
                </div>

                {ingestMode === 'markdown' ? (
                  <textarea
                    rows={7}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder="Paste lecture notes, proofs, or technical markdown (min 40 characters)..."
                    className="w-full rounded-xl border border-line-strong bg-surface-2 p-3 text-xs text-fg placeholder-fg-faint focus:border-gold focus:outline-none"
                  />
                ) : (
                  <input
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-line-strong bg-surface-2 px-3 py-2.5 text-xs text-fg placeholder-fg-faint focus:border-gold focus:outline-none"
                  />
                )}

                <button
                  type="button"
                  disabled={isExtracting || (ingestMode === 'markdown' ? rawText.trim().length < 40 : !sourceUrl.trim())}
                  onClick={() => void handleExtract()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gold py-2.5 font-mono text-xs font-bold text-gold-ink hover:bg-gold-hover cursor-pointer disabled:opacity-50"
                >
                  {isExtracting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Extracting highlights with Sarvam AI…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Extract Highlights &amp; Preview</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <form onSubmit={handlePublish} className="space-y-4">
                <div>
                  <label className="block font-mono text-xs text-fg-muted mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="w-full rounded-xl border border-line-strong bg-surface-2 px-3 py-2 text-xs text-fg"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs text-fg-muted mb-1">Subtitle</label>
                  <input
                    type="text"
                    required
                    value={draftSubtitle}
                    onChange={(e) => setDraftSubtitle(e.target.value)}
                    className="w-full rounded-xl border border-line-strong bg-surface-2 px-3 py-2 text-xs text-fg"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs text-fg-muted mb-1">Extracted Highlights</label>
                  <textarea
                    rows={4}
                    value={draftHighlights.join('\n')}
                    onChange={(e) => setDraftHighlights(e.target.value.split('\n'))}
                    className="w-full rounded-xl border border-line-strong bg-surface-2 p-3 text-xs text-fg"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHasExtracted(false)}
                    className="rounded-xl border border-line px-4 py-2 text-xs text-fg-muted hover:text-fg cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={isPublishing}
                    className="flex-1 rounded-xl bg-gold py-2.5 font-mono text-xs font-bold text-gold-ink hover:bg-gold-hover cursor-pointer disabled:opacity-50"
                  >
                    {isPublishing ? 'Publishing…' : 'Publish & Create Learning Source'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
