# Tattva — Claude Code Instructions

Durable rules for working in this repository. Keep this file concise; put detailed or changing specifications in `docs/` and link them here.

**Architecture:** [ARCHITECTURE](docs/ARCHITECTURE.md), [DATABASE](docs/DATABASE.md), [API_CONTRACTS](docs/API_CONTRACTS.md), [decisions](docs/decisions/) (ADRs). Parts of these still describe the earlier hackathon PRD; where they conflict with this file, surface it.

**Setup and operations:** [development-setup](docs/development-setup.md), [environment-variables](docs/environment-variables.md), [deployment](docs/deployment.md).

## 1. What Tattva is

Tattva helps people discover, understand and connect knowledge while keeping its sources, context and uncertainty visible. It is a knowledge exploration platform, not a generic chatbot.

It starts with technical and scientific learning (computer science, mathematics, engineering). Multilingual, research and heritage work are later ambitions, not current scope.

**Feature test:** does it help someone understand or check knowledge with more depth, context and trust than they could otherwise?

A proposal without a defined user, a verifiable source path, a rights basis, a quality test and a sustainable cost is a bounded experiment, not a product commitment.

## 2. Current stage

Early. Ship one narrow workflow (one user group, one source domain, one measurable outcome) and prove it end to end before widening.

- [docs/MVP.md](docs/MVP.md) defines release scope: **mathematics in depth**, a read-only Masterclass library, learner Workspaces (enroll, fork as a copy) and an Exams tab (semester first). Confirm with the user before building outside it.
- Cognitive Stamina, streaks, "conquered", adversarial traps, Research Mode and Community were built under the earlier PRD. The new direction does not mention them. Keep them working; do not extend or remove them without a decision.
- Never describe a prototype, plan or aspiration as a working capability.

## 3. Trust invariants

New work must follow these. Existing code does not yet meet all of them, so verify before claiming that it does.

1. Never invent a citation, quotation, reading, author, date or source.
2. Store and display source material separately from AI-generated text.
3. Label claims: from the source, AI explanation, or beyond the source.
4. Cite only passages the server retrieved, and validate this on the server.
5. When evidence is missing or disputed, say so. Do not fill the gap with plausible narrative.
6. Every source records its author, origin, licence and extraction method. No rights basis means no import and no publishing.
7. Every AI-suggested graph relation has a type and a reason, and is marked as suggested by AI.
8. Corrections are traceable and never silently rewrite an original source record.
9. These rules apply to voice and every other mode.

## 4. Product behaviour

- Inquiry history is a **persistent graph**, not a chat transcript. A child node keeps its parent.
- A normal answer has **exactly three** follow-up questions, enforced by the server.
- Value depth and user judgement. Add no engagement mechanics that reward volume over understanding.
- AI usage limits are enforced and metered on the server. Use the smallest adequate method: stored results, deterministic code and retrieval before a model call.
- While Stamina exists, its ledger stays append-only and server-written.

## 5. Technical architecture

Do not change the stack casually. Record material changes in an ADR.

| Area | Default |
|---|---|
| Language / package manager | TypeScript / npm workspaces |
| Web | Next.js App Router, React, Tailwind CSS |
| Knowledge Graph | `@xyflow/react` |
| API | Node.js + Express |
| Shared contracts | TypeScript + Zod |
| Database | PostgreSQL via Supabase; SQL migrations |
| AI | Sarvam AI, called only by the backend |
| Quality | Vitest, strict TypeScript, ESLint, Prettier |

- `apps/web`: UI, graph rendering and the API client.
- `apps/api`: HTTP, validation, business rules, AI orchestration and privileged writes.
- `packages/contracts`: the authoritative web/API interface (Zod schemas and inferred types).
- `packages/graph-analytics`: graph algorithms.
- `supabase/`: migrations, seed data and configuration.

Keep a **modular monolith**: no microservices, queues or infrastructure without a present need. Request flow: `Browser → Express API → service → model adapter and/or repository → validated response`. Keep controllers thin. Product routes use `/api/v1`.

**Contracts:** validate HTTP input and model output on the server; do not duplicate API types between `web` and `api`.

**Database and identity:** versioned migrations are the schema source. Model graph relationships explicitly. Apply least privilege and RLS. Identity is the Supabase Auth user, verified by the backend on every request ([ADR-002](docs/decisions/ADR-002-authentication.md), [ADR-004](docs/decisions/ADR-004-permanent-accounts.md)).

**AI providers:** new model calls go through a provider adapter in `apps/api`, so knowledge data and business logic do not depend on one API. Treat output as untrusted and handle malformed output, timeouts, rate limits and provider errors. Check model names and endpoints against official documentation. Never present a mock as a live result. Do not claim quality in a language or task that has not been evaluated.

## 6. Security and rights (non-negotiable)

- Never hardcode credentials or commit real `.env` files; commit safe `.env.example` files only.
- Never expose `SARVAM_API_KEY`, the Supabase service-role key or private configuration to the browser, including through `NEXT_PUBLIC_*`.
- Browser use of public Supabase keys needs correct RLS. Route privileged writes through the API.
- Validate environment variables at each app boundary. Missing optional credentials must not break the health check.
- Never print secrets, or unnecessary learner or source data, in logs, errors, screenshots or documentation.
- Do not trust client-provided user IDs, usage counts, Stamina amounts, multipliers, roles or trap results.
- Use parameterized database operations. Never weaken CORS, RLS or another safeguard to make a demo work.
- Respect copyright, licences, consent, privacy and access restrictions.

## 7. Operations

- The Supabase project `tattva-hackathon-dev` is **production**. Read-only by default; back up before changing data.
- The API deploys only through the Vercel CLI; a GitHub push does not update it.
- Ask before committing, pushing, merging, deploying, migrating or changing live data.
- **This repository is public.** Do not commit the internal vision document or saved session transcripts.
- Before writing web code, follow [apps/web/AGENTS.md](apps/web/AGENTS.md).

## 8. Working protocol and conventions

- Inspect the repository, relevant files and Git status first. Never overwrite existing work.
- Read only the documents the task needs. For multi-file or architecture changes, give a brief plan first.
- Separate confirmed requirements from assumptions. Surface contradictions and record decisions; do not guess.
- Stay within the requested scope. Prefer small, reviewable changes on focused `feat/` or `fix/` branches.
- Never delete existing work, migrations or user data without explicit authorization.
- Prefer readable code. Use strict TypeScript and avoid `any`. Keep business logic out of React components.
- Add a dependency only when it provides clear value; keep `package-lock.json` consistent.
- Diagnose failures honestly. If a service or credential is unavailable, state the exact manual step; never fabricate success.
- Report what changed, what was verified, what remains blocked and what comes next.

## 9. Source of truth

1. The user's latest explicit instruction.
2. The vision document (`Tattva_Vision_Mission_and_Operating_Principles.pdf`, kept locally) for purpose and principles. It is strategy, not a list of release requirements.
3. `docs/MVP.md` for release scope.
4. Accepted ADRs and approved design documents.
5. This file.
6. Existing code, as evidence of current behaviour, not proof of intended behaviour.

If these conflict, explain the conflict and propose the smallest decision needed.

## 10. Definition of done

The requested scope works end to end; contracts are consistent; errors are handled; `npm run typecheck`, `npm test` and lint on changed files were actually run and reported; docs are updated; no secrets or unrelated changes are included. Changes to answers or sources are also checked against real source material, and the results reported.

**North star:** build the smallest reliable workflow that takes someone from a question to understanding they can check.
