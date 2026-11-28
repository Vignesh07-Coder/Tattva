'use client';

import React from 'react';
import { Clock, GitBranch, Sparkles, X } from 'lucide-react';
import type { NptelLecture } from '../../data/nptelPlaylists';

interface VideoPlayerModalProps {
  video: NptelLecture | null;
  onClose: () => void;
  onConvertVideoToInquiry: (video: NptelLecture) => void;
}

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  video,
  onClose,
  onConvertVideoToInquiry,
}) => {
  if (!video) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-bg/80 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-surface-1 border border-line-strong shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-line bg-surface-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-surface-3 text-fg">
              {video.track} · {video.difficulty}
            </span>
            <span className="text-xs font-medium text-fg-muted truncate">
              {video.playlistTitle}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close video player"
            className="p-1 rounded-lg text-fg-muted hover:text-fg hover:bg-surface-3 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative w-full aspect-video bg-bg shrink-0">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}?list=${video.playlistId}&autoplay=1&rel=0`}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="absolute inset-0 w-full h-full border-0"
          />
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div>
              <h2 id="video-title" className="text-lg sm:text-xl font-bold text-fg">
                {video.title}
              </h2>
              <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-fg-muted font-medium">
                <span className="font-semibold text-fg-body">{video.instructor}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 font-mono bg-surface-2 px-2 py-0.5 rounded text-fg">
                  <Clock className="w-3 h-3 text-gold" />
                  {video.duration}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onConvertVideoToInquiry(video);
                onClose();
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gold hover:bg-gold-hover text-gold-ink text-xs sm:text-sm font-bold shadow-sm shrink-0 cursor-pointer"
            >
              <GitBranch className="w-4 h-4" />
              <span>Explore as Knowledge Graph</span>
            </button>
          </div>

          <p className="text-sm text-fg-body leading-relaxed">{video.description}</p>

          <div className="pt-2 border-t border-line">
            <div className="text-xs font-semibold text-fg-muted mb-2">Key Concepts Covered</div>
            <div className="flex flex-wrap gap-1.5">
              {video.keyConcepts.map((concept) => (
                <span
                  key={concept}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-surface-2 text-fg border border-line"
                >
                  {concept}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-line-strong bg-surface-2 p-3.5 flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-gold shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-gold">Recommended Starter Question</div>
              <p className="text-sm font-medium text-fg mt-0.5 italic">
                &ldquo;{video.suggestedInquiryQuestion}&rdquo;
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onConvertVideoToInquiry(video);
                onClose();
              }}
              className="text-xs font-semibold text-gold hover:underline shrink-0 cursor-pointer"
            >
              Launch →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
