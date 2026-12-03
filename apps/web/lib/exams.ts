import type { ExamOutline, ExamOutlineEntry } from '@tattva/contracts';

export function countReady(exam: ExamOutline): number {
  return exam.entries.filter((entry) => entry.status === 'ready').length;
}

/** Entries arrive in syllabus order; sections keep that order. */
export function groupBySection(entries: ReadonlyArray<ExamOutlineEntry>) {
  const sections = new Map<string, ExamOutlineEntry[]>();
  for (const entry of entries) {
    sections.set(entry.section, [...(sections.get(entry.section) ?? []), entry]);
  }
  return [...sections].map(([title, items]) => ({ title, entries: items }));
}

/** Semester exams by institution and semester. Subjects with a syllabus come first. */
export function groupBySemester(exams: ReadonlyArray<ExamOutline>) {
  const groups = new Map<string, ExamOutline[]>();
  for (const exam of exams) {
    if (exam.category !== 'semester') continue;
    const title = `${exam.institution} · Semester ${exam.semester}`;
    groups.set(title, [...(groups.get(title) ?? []), exam]);
  }
  return [...groups].map(([title, items]) => ({
    title,
    exams: [...items].sort((a, b) => Number(b.entries.length > 0) - Number(a.entries.length > 0)),
  }));
}
