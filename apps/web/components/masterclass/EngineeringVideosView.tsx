'use client';

import React, { useMemo, useState } from 'react';
import { Clock, GitBranch, Play, Search } from 'lucide-react';
import type { CourseKey } from '@tattva/contracts';
import { courseKeyForTrack } from '../../lib/workspace-courses';
import {
  COA_PLAYLIST_ID,
  MATHS_ML_PLAYLIST_ID,
  NPTEL_LECTURES,
  type NptelLecture,
  type NptelTrack,
} from '../../data/nptelPlaylists';

interface EngineeringVideosViewProps {
  onSelectVideo: (lecture: NptelLecture) => void;
  onConvertVideoToInquiry: (lecture: NptelLecture) => void;
  initialCategory?: string;
  /** Courses the learner enrolled in; they get an "Enrolled" mark. */
  enrolledCourseKeys?: ReadonlyArray<CourseKey>;
}

const DIFFICULTY_STYLES: Record<NptelLecture['difficulty'], string> = {
  Foundation: 'border-explored/40 bg-explored/10 text-explored',
  Intermediate: 'border-gold-line bg-gold/10 text-gold',
  'Full-Depth': 'border-trap/40 bg-trap-wash text-trap',
};

export const EngineeringVideosView: React.FC<EngineeringVideosViewProps> = ({
  onSelectVideo,
  onConvertVideoToInquiry,
  initialCategory = 'All',
  enrolledCourseKeys = [],
}) => {
  const [selectedTrack, setSelectedTrack] = useState<'All' | NptelTrack>(
    initialCategory === 'Maths for ML' || initialCategory === 'COA' ? initialCategory : 'All',
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState<'All' | NptelLecture['difficulty']>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const tracks: Array<{ id: 'All' | NptelTrack; label: string }> = [
    { id: 'All', label: 'All NPTEL Tracks' },
    { id: 'Maths for ML', label: 'Maths for ML (IISc)' },
    { id: 'COA', label: 'Computer Organization & Architecture' },
  ];

  const filteredLectures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return NPTEL_LECTURES.filter((lec) => {
      if (selectedTrack !== 'All' && lec.track !== selectedTrack) return false;
      if (selectedDifficulty !== 'All' && lec.difficulty !== selectedDifficulty) return false;
      if (!q) return true;
      return (
        lec.title.toLowerCase().includes(q) ||
        lec.description.toLowerCase().includes(q) ||
        lec.keyConcepts.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [selectedTrack, selectedDifficulty, searchQuery]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 text-fg">
      {/* Header Banner */}
      <div className="rounded-2xl border border-line bg-surface-2 p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded font-mono text-xs font-bold text-fg-muted bg-surface-1 border border-line">
              <span>Masterclass library · NPTEL curated · Foundation → Full-Depth</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-normal text-fg tracking-tight">
              Watch. Question. Master.
            </h1>
            <p className="text-xs sm:text-sm text-fg-muted max-w-2xl leading-relaxed font-sans">
              Two deep-dive NPTEL tracks — <strong className="text-fg">Mathematical Foundations of Machine Learning</strong> and{' '}
              <strong className="text-fg">Computer Organization &amp; Architecture</strong> — structured from fundamentals to full depth.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <a
              href={`https://www.youtube.com/playlist?list=${MATHS_ML_PLAYLIST_ID}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-surface-1 text-fg-body border border-line hover:border-line-strong transition"
            >
              Maths for ML Playlist ↗
            </a>
            <a
              href={`https://www.youtube.com/playlist?list=${COA_PLAYLIST_ID}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-surface-1 text-fg-body border border-line hover:border-line-strong transition"
            >
              COA Playlist ↗
            </a>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          {tracks.map((t) => {
            const isSelected = selectedTrack === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTrack(t.id)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  isSelected
                    ? 'bg-surface-3 text-fg font-bold shadow-xs'
                    : 'border border-line bg-surface-2 text-fg-muted hover:text-fg hover:border-line-strong'
                }`}
              >
                {t.label}
                {t.id !== 'All' && enrolledCourseKeys.includes(courseKeyForTrack(t.id)) ? ' · Enrolled' : ''}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-fg-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${filteredLectures.length} lectures...`}
              className="rounded-lg border border-line bg-surface-1 pl-8 pr-3 py-1 text-xs text-fg placeholder-fg-faint focus:border-gold focus:outline-none w-48"
            />
          </div>
          {(['All', 'Foundation', 'Intermediate', 'Full-Depth'] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setSelectedDifficulty(level)}
              className={`rounded-lg px-2.5 py-1 text-xs transition cursor-pointer ${
                selectedDifficulty === level
                  ? 'bg-surface-3 text-fg font-bold'
                  : 'border border-line bg-surface-1 text-fg-muted hover:text-fg'
              }`}
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      {/* Lecture Grid */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filteredLectures.map((lecture) => (
          <div
            key={lecture.id}
            className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface-2 shadow-xl hover:border-line-strong transition duration-200"
          >
            <div>
              <div
                className="relative aspect-video w-full overflow-hidden bg-bg cursor-pointer"
                onClick={() => onSelectVideo(lecture)}
                title={`Watch ${lecture.title}`}
              >
                <img
                  src={lecture.thumbnail}
                  alt={lecture.title}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-102 opacity-90"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-bg/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-surface-2 text-fg flex items-center justify-center shadow-lg">
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </div>
                </div>
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded font-mono text-xs font-bold bg-bg/85 text-fg border border-line">
                  #{String(lecture.sequenceOrder).padStart(2, '0')} · {lecture.track}
                </span>
                <span
                  className={`absolute top-2 right-2 px-2 py-0.5 rounded font-mono text-xs font-bold border ${DIFFICULTY_STYLES[lecture.difficulty]}`}
                >
                  {lecture.difficulty}
                </span>
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded text-xs font-mono font-bold bg-bg/85 text-fg flex items-center gap-1 border border-line">
                  <Clock className="w-3 h-3 text-fg-muted" />
                  {lecture.duration}
                </span>
              </div>

              <div className="p-4 space-y-2">
                <p className="font-mono text-xs text-fg-muted">{lecture.instructor}</p>
                <h3
                  onClick={() => onSelectVideo(lecture)}
                  className="font-display text-base font-normal text-fg line-clamp-2 cursor-pointer leading-snug"
                >
                  {lecture.title}
                </h3>
                <p className="text-xs text-fg-muted line-clamp-2 leading-relaxed font-sans">
                  {lecture.description}
                </p>
                <div className="flex flex-wrap gap-1 pt-1 font-mono">
                  {lecture.keyConcepts.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="text-xs px-2 py-0.5 rounded bg-surface-1 text-fg-muted border border-line"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-line bg-surface-1 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onSelectVideo(lecture)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg-body hover:text-fg cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current text-fg-muted" />
                <span>Watch Lecture</span>
              </button>

              <button
                type="button"
                onClick={() => onConvertVideoToInquiry(lecture)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-gold text-gold-ink hover:bg-gold-hover cursor-pointer transition"
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>Inquire</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
