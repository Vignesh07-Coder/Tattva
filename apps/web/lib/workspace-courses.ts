import type { CourseKey, Inquiry } from '@tattva/contracts';
import { NPTEL_LECTURES, type NptelLecture, type NptelTrack } from '../data/nptelPlaylists';

export interface CourseInfo {
  key: CourseKey;
  track: NptelTrack;
  title: string;
}

/** The curated Masterclass courses. Phase 2 replaces this list with database rows. */
export const COURSES: ReadonlyArray<CourseInfo> = [
  { key: 'maths-for-ml', track: 'Maths for ML', title: 'Mathematical Foundations of Machine Learning (IISc)' },
  { key: 'coa', track: 'COA', title: 'Computer Organization and Architecture (NPTEL)' },
];

export function courseKeyForTrack(track: NptelTrack): CourseKey {
  const course = COURSES.find((c) => c.track === track);
  if (!course) throw new Error(`No course for track ${track}`);
  return course.key;
}

export interface TopicGroup {
  lecture: NptelLecture;
  inquiries: Inquiry[];
}

export interface CourseGroup {
  course: CourseInfo;
  /** Every lecture of the course, in teaching order. */
  topics: TopicGroup[];
  inquiryCount: number;
}

export interface WorkspaceGroups {
  courses: CourseGroup[];
  /** Inquiries that do not belong to an enrolled course. Nothing is dropped. */
  unsorted: Inquiry[];
}

/**
 * Sorts a learner's inquiries under the courses they enrolled in. A lecture
 * is a topic. An inquiry whose source is not a lecture of an enrolled course
 * goes to `unsorted`.
 */
export function groupWorkspace(
  enrolledKeys: ReadonlyArray<CourseKey>,
  inquiries: ReadonlyArray<Inquiry>,
  lectures: ReadonlyArray<NptelLecture> = NPTEL_LECTURES,
): WorkspaceGroups {
  const placed = new Set<string>();

  const courses: CourseGroup[] = [];
  for (const key of enrolledKeys) {
    const course = COURSES.find((c) => c.key === key);
    if (!course) continue;

    const topics = lectures
      .filter((lecture) => lecture.track === course.track)
      .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
      .map((lecture) => {
        const own = inquiries.filter((i) => i.learningSourceId === lecture.learningSourceId);
        own.forEach((i) => placed.add(i.id));
        return { lecture, inquiries: own };
      });

    courses.push({
      course,
      topics,
      inquiryCount: topics.reduce((total, topic) => total + topic.inquiries.length, 0),
    });
  }

  return { courses, unsorted: inquiries.filter((i) => !placed.has(i.id)) };
}
