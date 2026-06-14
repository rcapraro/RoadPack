# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Roadpack is a multi-product roadmap tool (products, increments on a Gantt timeline, cross-product dependencies). Stack: Next.js 16 App Router · React 19 · TypeScript · Tailwind v4 · shadcn/ui (Radix) · Auth.js v5 · Drizzle ORM · Neon serverless Postgres · next-intl (en/fr). See `README.md` for full feature list, env vars, and deploy steps.

## Commands

Package manager is **pnpm**.

```bash
pnpm dev                 # dev server (http://localhost:3000)
pnpm build               # production build — also the real typecheck gate for routes
pnpm lint                # eslint (eslint-config-next)
pnpm exec tsc --noEmit   # typecheck the whole project

# Local DB (required before dev — see "Neon driver" gotcha below)
pnpm db:up               # start Postgres + Neon HTTP proxy via docker compose
pnpm db:migrate          # apply migrations (neon-http driver; works local + cloud)
pnpm db:seed             # idempotent: clears then inserts the 3 demo products
pnpm db:studio           # Drizzle Studio
pnpm db:generate         # generate SQL migrations from schema.ts
pnpm db:down             # stop containers (data persists in a named volume)
```

There is **no test framework** configured. `pnpm exec tsc --noEmit` and `pnpm lint` are the correctness gates. The harness surfaces TS diagnostics inline on edits — treat those as the fast feedback loop.

## Architecture

**Read/write split (the core pattern):**
- **Reads** go through `lib/queries.ts` → `getRoadmapData`, which loads the entire roadmap in a few flat queries and stitches relations in memory (no N+1). It is wrapped in `unstable_cache` with tag `ROADMAP_TAG` (`"roadmap"`). Server Components call it; **filtering is applied in memory by the caller**, so the cached aggregate is filter-agnostic (filters live in URL search params, not in the query).
- **Writes** are Server Actions in `lib/actions/{products,increments,dependencies}.ts`. Every action follows the same contract: `requireAuth()` (from `auth-guard.ts`) → `zodSchema.safeParse(input)` → DB mutation → **`updateTag(ROADMAP_TAG)`** → return an `ActionResult`. Any mutation that touches products/increments/KPIs/dependencies **must** call `updateTag(ROADMAP_TAG)` or reads serve stale data.

**`ActionResult` + i18n error keys:** Actions return `{ ok: true, id? }` or `{ ok: false, error, fieldErrors? }` (`lib/actions/types.ts`). `fieldErrors` and zod `message` values are **i18n keys** (e.g. `"nameRequired"`, `"titleRequired"`), not English text — resolved client-side via next-intl. Forms use a `tvSafe(key)` helper that falls back to the raw key when no translation exists. zod schemas in `lib/domain/validation.ts` are shared by both forms and actions.

**Domain logic** lives in `lib/domain/` (pure, no I/O): `validation.ts` (zod schemas + graph rules), `metrics.ts` (value/cost score), `timeline.ts` (date math). Dependency semantics run on a **precedence graph**: `precedenceEdge(source, target, type)` orients `depends_on`/`blocks` into "X must finish before Y starts"; `relates_to` imposes no ordering. `wouldCreateCycle` blocks cycles at creation; `computeIncrementWarnings` derives schedule/cycle/blocked warnings.

**Auth:** Auth.js v5 (`lib/auth.ts`), **JWT-only sessions, no user persistence**. A demo Credentials provider is enabled when Google creds are absent or not in production. `proxy.ts` (the route guard) redirects unauthenticated users to `/signin`.

**Gantt timeline** (`components/roadmap/gantt-chart.tsx`) is an **imperative wrapper around frappe-gantt** — it manipulates the SVG directly (label truncation + pill backdrops, dependency-arrow hit overlays, bar hatching) and re-applies these after frappe's own re-renders. Date drag/resize **persists optimistically** (no `router.refresh()` on success; only resync on failure). frappe is a flat list, so per-product grouping is by order + color + legend, and the cross-product distinction lives in the drawer/table badges, not in the arrows.

## Next.js 16 conventions (this project is on the bleeding edge)

- The route guard is **`proxy.ts`**, not `middleware.ts` (Next 16 renamed the convention).
- Caching uses **cache tags**: `unstable_cache({ tags: [...] })` for reads, `updateTag(tag)` for invalidation — not `revalidatePath`.
- **Client-component callback props must be named `action` or end with `Action`** (e.g. `onOpenChangeAction`, `onSelectAction`). Next's serializable-props check (`71007`) flags plain `on*` function props on exported `"use client"` components. The suffix only suppresses the check — these remain ordinary client callbacks at runtime.

## Gotchas

- **Neon driver:** the app talks to Neon's serverless HTTP API (`@neondatabase/serverless`), so `DATABASE_URL` must point at a Neon endpoint. Locally that endpoint is the bundled Docker **Neon HTTP proxy** (`pnpm db:up`) — a plain local Postgres alone will not work. Use `pnpm db:migrate` (neon-http) locally; `pnpm db:push` is for cloud Neon.
- Only drawers, forms, and the timeline/table are Client Components; the rest are Server Components reading via `lib/queries.ts`.
