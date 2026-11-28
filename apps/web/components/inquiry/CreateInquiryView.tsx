'use client';

import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Sparkles } from 'lucide-react';
import { NPTEL_LECTURES } from '../../data/nptelPlaylists';
import { useResearchModeAttribute } from '../../lib/useResearchModeAttribute';

export function deriveTitleFromQuestion(q: string): string {
  const trimmed = q.trim();
  if (!trimmed) return '';
  const firstLine = trimmed.split('\n')[0]?.trim() ?? trimmed;
  let clean = firstLine
    .replace(/^(what is|what are|how does|how do|explain|describe|analyze|why does|why do|can you explain|compare|evaluate)\s+/i, '')
    .replace(/[?.!]+$/, '')
    .trim();
  if (clean.length > 65) {
    clean = clean.slice(0, 62) + '…';
  }
  if (clean.length > 0) {
    clean = clean.charAt(0).toUpperCase() + clean.slice(1);
  }
  return clean;
}

export interface CreateInquiryViewProps {
  initialQuestion?: string;
  initialSourceId?: string;
  onCreateInquiry: (payload: {
    question: string;
    learningSourceId: string;
    title: string;
    researchMode: boolean;
  }) => void;
  onCancel: () => void;
  isSubmitting?: boolean;
}

export const CreateInquiryView: React.FC<CreateInquiryViewProps> = ({
  initialQuestion = '',
  initialSourceId,
  onCreateInquiry,
  onCancel,
  isSubmitting = false,
}) => {
  const [selectedSourceId, setSelectedSourceId] = useState<string>(
    initialSourceId || NPTEL_LECTURES[0]!.learningSourceId,
  );
  const [trackFilter, setTrackFilter] = useState<'All' | 'Maths for ML' | 'COA'>('All');
  const [question, setQuestion] = useState<string>(initialQuestion);
  const [inquiryTitle, setInquiryTitle] = useState<string>(() => deriveTitleFromQuestion(initialQuestion));
  const [userEditedTitle, setUserEditedTitle] = useState<boolean>(false);
  const [researchMode, setResearchMode] = useState<boolean>(false);
  useResearchModeAttribute(researchMode);

  const visibleLectures = NPTEL_LECTURES.filter(
    (lec) => trackFilter === 'All' || lec.track === trackFilter,
  );
  const selectedLecture =
    NPTEL_LECTURES.find((s) => s.learningSourceId === selectedSourceId) ?? NPTEL_LECTURES[0]!;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || isSubmitting) return;

    const finalTitle = inquiryTitle.trim() || deriveTitleFromQuestion(question) || selectedLecture.title;

    onCreateInquiry({
      question: question.trim(),
      learningSourceId: selectedSourceId,
      title: finalTitle,
      researchMode,
    });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6 lg:px-8 text-fg">
      <div className="flex items-center justify-between border-b border-line pb-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface-1 px-3 py-1.5 font-mono text-xs text-fg-muted hover:text-fg hover:border-line-strong transition cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Cancel</span>
        </button>

        <span className="font-mono text-xs font-bold text-fg-muted bg-surface-2 px-2.5 py-0.5 rounded-[6px]">
          NPTEL Curriculum Inquiry
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <h1 className="text-3xl text-fg font-normal">Launch Technical Inquiry</h1>
          <p className="mt-1 text-xs sm:text-sm text-fg-muted font-sans leading-relaxed">
            Attach your inquiry to a curated NPTEL lecture from Maths for ML or Computer Organization &amp; Architecture.
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block font-mono text-xs font-bold text-fg-body">
              1. Select NPTEL Lecture Source
            </label>
            <div className="flex items-center gap-1.5 font-mono text-xs">
              {(['All', 'Maths for ML', 'COA'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTrackFilter(t)}
                  className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                    trackFilter === t ? 'bg-surface-3 text-fg font-bold' : 'bg-surface-1 text-fg-muted hover:text-fg'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {visibleLectures.map((lec) => {
              const isSelected = lec.learningSourceId === selectedSourceId;
              return (
                <div
                  key={lec.id}
                  onClick={() => setSelectedSourceId(lec.learningSourceId)}
                  className={`rounded-xl border p-3.5 cursor-pointer transition ${
                    isSelected
                      ? 'border-gold bg-surface-2 shadow-md shadow-black/30'
                      : 'border-line bg-surface-1 hover:border-line-strong'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-fg-muted bg-surface-2 px-2 py-0.5 rounded-[6px]">
                          {lec.track} · {lec.difficulty}
                        </span>
                        <span className="font-mono text-xs text-fg-muted">{lec.duration}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-fg">{lec.title}</h3>
                      <p className="text-xs text-fg-muted leading-relaxed">{lec.description}</p>
                    </div>
                    <BookOpen className={`w-4 h-4 shrink-0 ${isSelected ? 'text-gold' : 'text-fg-muted'}`} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="block font-mono text-xs font-bold text-fg-body">
              2. Formulate Your Root Question
            </label>
            {selectedLecture?.suggestedInquiryQuestion && (
              <button
                type="button"
                onClick={() => {
                  setQuestion(selectedLecture.suggestedInquiryQuestion);
                  if (!userEditedTitle) {
                    setInquiryTitle(selectedLecture.title);
                  }
                }}
                className="text-xs font-mono text-gold hover:underline cursor-pointer"
              >
                Use lecture starter question
              </button>
            )}
          </div>

          <textarea
            rows={4}
            value={question}
            onChange={(e) => {
              const newQ = e.target.value;
              setQuestion(newQ);
              if (!userEditedTitle) {
                setInquiryTitle(deriveTitleFromQuestion(newQ));
              }
            }}
            disabled={isSubmitting}
            maxLength={3000}
            placeholder="Ask a conceptual question, derivation step, or hardware trade-off..."
            className="w-full rounded-xl border border-line-strong bg-surface-1 px-4 py-3 text-sm text-fg placeholder-fg-faint focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold disabled:opacity-50 font-sans leading-relaxed"
          />

          <div className="space-y-1.5 pt-1">
            <label className="block font-mono text-xs font-bold text-fg-body">
              Inquiry Heading
            </label>
            <input
              type="text"
              value={inquiryTitle}
              onChange={(e) => {
                setInquiryTitle(e.target.value);
                setUserEditedTitle(true);
              }}
              disabled={isSubmitting}
              placeholder="e.g. KL Divergence Asymmetry in ML"
              className="w-full rounded-xl border border-line-strong bg-surface-1 px-4 py-2.5 text-xs text-fg placeholder-fg-faint focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold disabled:opacity-50 font-sans"
            />
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface-1 p-4 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-fg">Research Mode</span>
              <span
                className={`font-mono text-xs px-2 py-0.5 rounded border ${
                  researchMode
                    ? 'text-gold bg-gold/10 border-gold/30'
                    : 'text-fg-muted bg-surface-2 border-line'
                }`}
              >
                3× Cognitive Stamina
              </span>
            </div>
            <p className="text-xs text-fg-muted leading-relaxed">
              Enforces Socratic guidance, primary proof pointers, and adversarial traps.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={researchMode}
            onClick={() => setResearchMode((prev) => !prev)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              researchMode ? 'bg-gold' : 'bg-surface-3'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-fg shadow transition-transform ${
                researchMode ? 'translate-x-[22px]' : 'translate-x-[2px]'
              }`}
            />
          </button>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={!question.trim() || isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gold py-3.5 font-mono text-xs font-bold text-gold-ink hover:bg-gold-hover transition cursor-pointer shadow-lg shadow-black/40 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <span>Synthesizing Inquiry with Sarvam AI…</span>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-gold-ink" />
                <span>Initialize knowledge graph</span>
                <ArrowRight className="w-4 h-4 text-gold-ink" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
