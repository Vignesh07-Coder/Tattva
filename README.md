# Tattva

Tattva helps people discover, understand and connect knowledge while keeping its sources, context and uncertainty visible.

It is at an early stage. The current goal is **mathematics in depth**, from GATE Data Science and AI towards machine-learning research, with answers a learner can check against licensed sources. That is not built yet: see [`docs/MVP.md`](docs/MVP.md) for what exists today and what comes next.

## Documentation

- [`docs/MVP.md`](docs/MVP.md) — release scope and build order
- [`CLAUDE.md`](CLAUDE.md) — engineering and trust rules
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — system design and security model
- [`docs/DATABASE.md`](docs/DATABASE.md) — schema and RLS
- [`docs/API_CONTRACTS.md`](docs/API_CONTRACTS.md) — endpoint surface
- [`docs/decisions/`](docs/decisions/) — Architecture Decision Records
- [`docs/development-setup.md`](docs/development-setup.md) — get the dev environment running
- [`docs/environment-variables.md`](docs/environment-variables.md) — environment variable reference
- [`docs/deployment.md`](docs/deployment.md) — deploying to Vercel

Parts of the architecture, database and API documents still describe the earlier hackathon design.

## Monorepo layout

```text
apps/web/                  Next.js App Router frontend
apps/api/                  Express + TypeScript backend
packages/contracts/        Shared Zod schemas and inferred TypeScript types
packages/graph-analytics/  Graph algorithms
supabase/                  Supabase CLI config, migrations, seed data
```

## Quick start

```bash
npm install
npm run dev
```

See [`docs/development-setup.md`](docs/development-setup.md) for prerequisites, environment setup, and troubleshooting (Windows and POSIX shells both covered).

---

_jeetenge bhai.._
