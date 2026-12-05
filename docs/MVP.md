# Tattva MVP: Mathematics in depth

Release scope for the current stage. Status: **agreed direction, not yet built**, except where "Today" says otherwise. Rules for building it are in [CLAUDE.md](../CLAUDE.md).

## 1. Goal

A learner can study a mathematics topic from verbatim, licensed source material, ask questions about it, and check every answer against that material.

- **User:** a university student studying a semester syllabus, who also prepares for competitive exams such as GATE and may continue into machine-learning research.
- **Subject:** mathematics, from semester level to research depth, then deep computer science one subject at a time. Every subject reuses the same pipeline.
- **Team:** one person, so each step is small and proven before the next.

## 2. Promise and limit

- Library content (definitions, theorems, proofs, examples, exercises) is shown verbatim from licensed sources. It is never AI-generated.
- Standard material is available before the learner asks anything, with no model call.
- AI answers cite retrieved source blocks, or say the sources do not cover the question.
- AI text is labelled and kept apart from source text.
- **We do not promise zero AI error.** We measure it and report it. A citation check proves a block was retrieved, not that it supports the sentence.

## 3. Today

- 137 curated NPTEL lectures (89 "Maths for ML", 48 Computer Organization and Architecture) play in the app. Their source text is a placeholder, so answers come from model knowledge.
- The "Workspaces" and "Masterclass" tabs render the same lecture list; `SourceWorkspaceView.tsx` exists but is not used.
- There are no courses, enrollments, topics or exams in the database. Masterclass content is a fixed list in `apps/api/src/data/nptelCurriculum.ts`.
- Inquiry trees, concept graph, server-side AI quotas and voice work as built under the earlier PRD.
- There are no source blocks, topic pages, exam checklists, citations or equation rendering suited to source text.

## 4. Product shape

One library, many views. Each topic and its source content exist once; workspaces and exams point at them.

```
Course -> Topic (with prerequisites)
            |-- source blocks: definition, theorem, proof, example, exercise
            |-- lectures
Exam (category: semester or competitive) -> list of topic links
User -> enrollment (course) -> workspace: forked copies, inquiries, notes
```

| Tab | Purpose |
|---|---|
| Overview | The learner's inquiries |
| Knowledge Graph | The inquiry workspace |
| Masterclass | Read-only library of courses, curated by us. No creator channels or uploads in this stage |
| Workspaces | The learner's own area. Starts empty. **Inquire** on a Masterclass course enrolls the learner; the workspace then lists their courses, topics in order, and their inquiries. A fork is a **copy** |
| Exams | Categories **Semester** and **Competitive**. Semester is built first; Competitive shows "coming soon". Each exam is a checklist; each entry opens the shared topic page |
| Community | Articles and highly technical posts. No new features. Publishing must respect source rights (CLAUDE.md §3) |

**Topic page:** prerequisites, source blocks with attribution and licence, related lectures, and questions with citations. It opens from Masterclass, Workspaces and Exams.

**Coverage status** is computed from reviewed data, never typed by hand:

- **Ready:** every required block is published and reviewed.
- **Partial:** some are.
- **No source yet:** none are.

## 5. Syllabus scope

**Semester (first).** The first semester syllabus is pending from the user (university, scheme, semester, ideally the PDF). Its topics become the first exam checklist.

**Competitive (later).** Reference: [GATE 2027 DA syllabus](https://gate2027.iitm.ac.in/static/doc/GATE2027_Syllabus/DA_GATE2027_Syllabus.pdf). Show the year and link in the app.

| Order | DA section | Topics |
|---|---|---|
| 1 | Linear Algebra | Vector spaces, subspaces; linear dependence and independence; matrices, including projection, orthogonal, idempotent and partition matrices and their properties; quadratic forms; systems of linear equations, Gaussian elimination; eigenvalues, eigenvectors; determinant, rank, nullity; projections; LU and singular value decomposition |
| 2 | Probability and Statistics | As listed in the syllabus |
| 3 | Calculus and Optimization | Single-variable limits, continuity, differentiability, Taylor series, maxima, minima, optimization |

The other four DA sections would show "No source yet". Research depth needs topics beyond DA, such as multivariable calculus and optimization. GATE CS follows after its syllabus has been read.

## 6. Sources

A source is imported only after its licence is confirmed **on the source itself** and recorded with author, version, official link and checksum.

| Source | Planned use | Licence as checked on 2026-12-01 |
|---|---|---|
| [Hefferon, *Linear Algebra*](https://hefferon.net/source.html) | First | GFDL or CC BY-SA 3.0 US (author's page); LaTeX source available |
| [*Dive into Deep Learning*](https://d2l.ai/) | ML mathematics | CC BY-SA 4.0; confirm the text licence wording |
| [Grinstead and Snell, *Introduction to Probability*](https://textbooks.aimath.org/textbooks/approved-textbooks/grinstead-snell/) | Probability | Listed as GFDL; not yet confirmed in the book |
| [OpenStax *Calculus*](https://openstax.org/books/calculus-volume-1/pages/preface) | Not used | CC BY-NC-SA; AI ingestion needs permission |
| [*Mathematics for Machine Learning*](https://mml-book.github.io/) | Link only | Copyrighted; no reuse licence stated on its page |

Open items: topic-by-topic coverage of Hefferon (singular value decomposition especially); sources for calculus, optimization and statistical tests; reuse rights for GATE past questions, which stay out until checked. Share-alike and attribution terms apply to imported text, including any stored in this public repository.

## 7. Ingestion pipeline

1. **Register** the source and its licence.
2. **Parse** its markup into typed blocks with stable IDs and section references.
3. **Check** numbering, missing blocks and equation rendering automatically.
4. **Review** by hand before anything is published.
5. **Map** blocks to topics and prerequisites.
6. **Publish** a version. A rerun never silently overwrites published content.

## 8. Build order

One pull request per phase. Phases 3 onward need the semester syllabus.

| Phase | Work |
|---|---|
| 0 | This document and CLAUDE.md §2 updated to the product model |
| 1 | Masterclass read-only with Inquire/Enroll; Workspaces shows enrolled courses and topics, existing inquiries under "Unsorted"; old `?view=masterclass` links keep working |
| 2 | Data model: courses, topics, prerequisites, enrollments, source blocks with provenance, exams, forks; new migration |
| 3 | Exams tab, semester shell built from the syllabus |
| 4 | Pipeline for one chapter, with equation rendering |
| 5 | Shared topic page |
| 6 | Cited answers and a 30-question test, including uncovered and false-premise questions |
| 7 | Fill coverage: semester subjects (maths first), then deep CS, then Competitive exams |

Earlier steps 1 and 2 (this document, stop overclaiming) are merged. Estimate the timeline only after phase 6 shows the effort per chapter.

## 9. Exit evidence (proposed targets)

**First chapter (after step 7)**

- Block counts match the book, every equation renders, and sampled blocks match the published PDF.
- Rerunning the pipeline changes nothing unless the source changed.
- At least 90% of citations support their sentence, scored by a person.
- Every uncovered test question is answered with "not covered".

**MVP release (first semester's maths subjects)**

- Each listed topic shows Ready, or its gap is stated openly.
- The citation targets above still hold on a larger test set.
- AI cost per helpful exploration is measured.
- 5 to 10 learners have been observed using it, and at least 3 return unprompted.

## 10. Profile refinements (decided 2026-12-04)

The learner profile gets server-computed progress, SEE readiness, badges and a streak. This is the decision CLAUDE.md §2 asks for before extending streaks. Built in phases; recording finished quiz attempts comes first.

## 11. Not in this stage

Creator channels and public uploads, shared workspaces and collaboration, Competitive exam checklists, note export, provider adapter cleanup, multilingual and heritage workflows, institutions, billing, and new Community features. Cognitive Stamina, streaks, traps and Research Mode stay as they are until decided.
