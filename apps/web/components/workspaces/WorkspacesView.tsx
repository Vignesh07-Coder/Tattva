'use client';

import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, GitBranch, MonitorPlay } from 'lucide-react';
import type { CourseKey, Inquiry } from '@tattva/contracts';
import type { NptelLecture } from '../../data/nptelPlaylists';
import { groupWorkspace, type CourseGroup } from '../../lib/workspace-courses';

interface WorkspacesViewProps {
  enrolledCourseKeys: ReadonlyArray<CourseKey>;
  inquiries: ReadonlyArray<Inquiry>;
  onSelectInquiry: (inquiryId: string) => void;
  onAskAboutTopic: (lecture: NptelLecture) => void;
  onOpenMasterclass: () => void;
}

function inquiryLabel(inquiry: Inquiry): string {
  return inquiry.title?.trim() || 'Untitled inquiry';
}

function InquiryRow({ inquiry, onSelect }: { inquiry: Inquiry; onSelect: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(inquiry.id)}
      className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-fg-body hover:bg-surface-3 cursor-pointer"
    >
      <GitBranch className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
      <span className="truncate">{inquiryLabel(inquiry)}</span>
    </button>
  );
}

function CourseSection({
  group,
  onSelectInquiry,
  onAskAboutTopic,
}: {
  group: CourseGroup;
  onSelectInquiry: (id: string) => void;
  onAskAboutTopic: (lecture: NptelLecture) => void;
}) {
  const [showAllTopics, setShowAllTopics] = useState(false);
  // Show the topics you asked about; the rest stay one click away.
  const visibleTopics = showAllTopics ? group.topics : group.topics.filter((t) => t.inquiries.length > 0);

  return (
    <section className="rounded-2xl border border-line bg-surface-2 p-5 shadow-xl">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl text-fg">{group.course.title}</h2>
        <span className="font-mono text-xs text-fg-muted">
          {group.topics.length} topics · {group.inquiryCount} {group.inquiryCount === 1 ? 'inquiry' : 'inquiries'}
        </span>
      </div>

      {visibleTopics.length === 0 && (
        <p className="mt-3 text-xs text-fg-muted">
          No inquiries yet. Open the topic list below and ask about a topic.
        </p>
      )}

      <ol className="mt-3 space-y-1">
        {visibleTopics.map(({ lecture, inquiries }) => (
          <li key={lecture.id} className="rounded-xl border border-line bg-surface-1 px-3 py-2">
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-sm text-fg">
                <span className="mr-2 font-mono text-xs text-fg-muted">
                  {String(lecture.sequenceOrder).padStart(2, '0')}
                </span>
                {lecture.title}
              </p>
              <button
                type="button"
                onClick={() => onAskAboutTopic(lecture)}
                className="shrink-0 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs font-semibold text-fg hover:border-line-strong cursor-pointer"
              >
                Ask
              </button>
            </div>
            {inquiries.length > 0 && (
              <div className="mt-1">
                {inquiries.map((inquiry) => (
                  <InquiryRow key={inquiry.id} inquiry={inquiry} onSelect={onSelectInquiry} />
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={() => setShowAllTopics((open) => !open)}
        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-fg-muted hover:text-fg cursor-pointer"
      >
        {showAllTopics ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        {showAllTopics ? 'Show only topics I have asked about' : `Show all ${group.topics.length} topics`}
      </button>
    </section>
  );
}

/**
 * The learner's own area. It starts empty; pressing Inquire on a Masterclass
 * course enrolls them, and the course then appears here with its topics in
 * teaching order and their inquiries under each topic.
 */
export const WorkspacesView: React.FC<WorkspacesViewProps> = ({
  enrolledCourseKeys,
  inquiries,
  onSelectInquiry,
  onAskAboutTopic,
  onOpenMasterclass,
}) => {
  const { courses, unsorted } = useMemo(
    () => groupWorkspace(enrolledCourseKeys, inquiries),
    [enrolledCourseKeys, inquiries],
  );
  const isEmpty = courses.length === 0 && unsorted.length === 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 text-fg">
      <header>
        <h1 className="font-display text-3xl font-normal tracking-tight sm:text-4xl">Workspaces</h1>
        <p className="mt-1 max-w-2xl text-sm text-fg-muted">
          Your courses, topics and inquiries. Enroll by pressing Inquire on a course in Masterclass.
        </p>
      </header>

      {isEmpty && (
        <div className="grid place-items-center rounded-2xl border border-dashed border-line-strong bg-surface-1/60 px-6 py-14 text-center">
          <MonitorPlay className="h-6 w-6 text-fg-faint" />
          <p className="mt-3 text-sm font-medium text-fg">Your workspace is empty</p>
          <p className="mt-1 max-w-sm text-xs text-fg-muted">
            Pick a lecture in Masterclass and press Inquire. Its course is added here with your questions.
          </p>
          <button
            type="button"
            onClick={onOpenMasterclass}
            className="mt-4 rounded-lg bg-gold px-4 py-2 text-xs font-bold text-gold-ink hover:bg-gold-hover cursor-pointer"
          >
            Open Masterclass
          </button>
        </div>
      )}

      {courses.map((group) => (
        <CourseSection
          key={group.course.key}
          group={group}
          onSelectInquiry={onSelectInquiry}
          onAskAboutTopic={onAskAboutTopic}
        />
      ))}

      {unsorted.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface-2 p-5 shadow-xl">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-xl text-fg">Unsorted</h2>
            <span className="font-mono text-xs text-fg-muted">{unsorted.length}</span>
          </div>
          <p className="mt-1 text-xs text-fg-muted">
            Inquiries that do not belong to a course you enrolled in yet.
          </p>
          <div className="mt-3">
            {unsorted.map((inquiry) => (
              <InquiryRow key={inquiry.id} inquiry={inquiry} onSelect={onSelectInquiry} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
