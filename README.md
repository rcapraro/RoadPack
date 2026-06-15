# Roadpack

A lightweight, multi-product **product roadmap** tool for product teams: manage products,
plan increments on a timeline, and track within- and cross-product dependencies. Built to be
simple, credible, and deployable on Vercel.

![stack](https://img.shields.io/badge/Next.js-16-black) ![stack](https://img.shields.io/badge/Drizzle-ORM-green) ![stack](https://img.shields.io/badge/Neon-Postgres-blue) ![stack](https://img.shields.io/badge/Auth.js-v5-purple)

## Screenshots

### Roadmap timeline

Color-coded Gantt bars (grouped by product), dependency arrows, a "today" marker, live summary
cards and URL-persisted filters. Drag a bar to reschedule, drag its edges to resize, or click
empty space to add an increment — edits persist optimistically.

![Roadmap timeline](docs/screenshots/roadmap-timeline.png)

### Table view

The same increments as a dense, scannable table — status, dates, owner, value, cost, risk,
confidence and dependency count.

![Table view](docs/screenshots/table-view.png)

### Increment detail

A side drawer with the full increment: status / priority / risk / confidence badges, progress,
value-cost score, KPIs, business goal, tags and outgoing dependencies (with the auto
**cross-product** badge).

![Increment detail drawer](docs/screenshots/increment-drawer.png)

### Dark mode

Full light/dark theming across the app, including the timeline.

![Dark mode timeline](docs/screenshots/timeline-dark.png)

## Features

- **Multiple products** with color, owner, status, strategic horizon — full CRUD + archive.
- **Increments** per product with dates, status, value/cost, KPIs, risk, confidence, priority, effort, progress, tags, segment, goal, notes — full CRUD.
- **Gantt timeline** ([frappe-gantt](https://frappe.io/gantt), MIT): color-coded bars by product, **drag to reschedule**, **drag edges to resize**, **click empty space to add**, dependency arrows, Week/Month/Year views, and a "today" marker. Edits persist optimistically (no full-page refresh).
- **Table view** for quick scanning (product, increment, status, dates, owner, value, cost, risk, confidence, deps).
- **Dependencies** within and across products: `depends_on`, `blocks`, `relates_to`, with criticality and an auto **cross-product** badge.
- **Business rules**: end-before-start blocked, self-dependency blocked, **cycle detection**, "starts before a blocking dependency ends" warnings, value/cost score, high-risk / low-confidence highlighting.
- **Filters** (product, status, owner, risk, tag) kept in the URL, and **summary cards** (products, increments, delayed/blocked, blocking deps, total value/cost, value/cost ratio, count by status).
- **Auth** via Auth.js (Google) with a one-click **demo login** locally so it runs with zero OAuth setup.

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · shadcn/ui · Auth.js v5 ·
Drizzle ORM · Neon serverless Postgres · Server Actions · frappe-gantt (MIT) for the timeline.

## Architecture

```
app/
  (app)/                 # authenticated shell (guarded by layout + proxy.ts)
    roadmap/             # main page: summary cards, filters, timeline⇄table, drawer
    products/            # product management
  signin/                # Google + demo login
  api/auth/[...nextauth] # Auth.js route handler
components/
  roadmap/  increment/  product/  app-shell/  ui/   # UI (shadcn primitives in ui/)
lib/
  db/        # schema.ts (Drizzle), index.ts (Neon client), seed.ts
  domain/    # types, validation (zod + graph rules), metrics, timeline math
  actions/   # server actions (products, increments, dependencies)
  auth.ts    # Auth.js config (Google + dev Credentials, JWT sessions)
  queries.ts # roadmap aggregate (cached, tag-invalidated)
proxy.ts     # route guard: redirects unauthenticated users to /signin
```

Reads happen in Server Components via `lib/queries.ts` — `getRoadmapData` loads the whole
roadmap in a few flat queries (no N+1), cached under the `roadmap` tag. Writes go through
Server Actions that validate with zod, mutate, then invalidate that cache with
`updateTag("roadmap")`. Filters live in URL search params and are applied in memory, so the
cached aggregate stays filter-agnostic; only drawers, forms and the timeline/table are Client
Components.

> On Next.js 16 the route guard file is `proxy.ts` (the former `middleware.ts` convention),
> cache invalidation uses tags (`updateTag`) rather than `revalidatePath`, and callback props
> passed into Client Components are suffixed `Action` (e.g. `onSelectAction`) to satisfy the
> serializable-props check.

## Local setup

Requirements: Node 18+, pnpm, and (for the zero-cloud DB option) Docker.

```bash
pnpm install
cp .env.example .env
#   - AUTH_SECRET: generate with `npx auth secret` (or `openssl rand -base64 33`).
#   - DATABASE_URL: defaults to the local Docker stack below. For cloud, paste a
#     Neon pooled connection string instead (option B in .env.example).
#   - AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET: optional locally (demo login covers it).
```

### Database — option A: local Docker (zero cloud signup)

The app talks to Neon's serverless HTTP API, so locally we run Postgres behind a
small **Neon HTTP proxy** (`docker-compose.yml`). `db.localtest.me` resolves to
`127.0.0.1`, so no host edits are needed.

```bash
pnpm db:up         # start Postgres (:5432) + Neon HTTP proxy (:4444)
pnpm db:migrate    # apply migrations via the neon-http driver
pnpm db:seed       # insert the 3 demo products, increments, KPIs, dependencies
pnpm dev           # http://localhost:3000
# …later: pnpm db:down  (stop containers; data persists in a named volume)
```

### Database — option B: Neon cloud

Set `DATABASE_URL` to your Neon pooled string, then:

```bash
pnpm db:push       # apply the schema directly (or pnpm db:migrate)
pnpm db:seed
pnpm dev
```

Open `http://localhost:3000` → you're redirected to `/signin` → click **Continue as demo user**.

> Note: `pnpm db:migrate` uses the neon-http driver and works against both the local
> proxy and real Neon. `pnpm db:push` (drizzle-kit) is convenient against cloud Neon;
> for the local proxy prefer `db:migrate`.

### Scripts

| Script | Purpose |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` / `pnpm start` | Production build / serve |
| `pnpm lint` | ESLint |
| `pnpm db:up` / `pnpm db:down` | Start / stop the local Docker DB stack |
| `pnpm db:push` | Apply schema directly, no migration files (cloud Neon) |
| `pnpm db:generate` | Generate SQL migrations from the schema |
| `pnpm db:migrate` | Apply migrations via neon-http (local proxy or cloud) |
| `pnpm db:seed` | Seed demo data (idempotent — clears then inserts) |
| `pnpm db:studio` | Drizzle Studio |

## Environment variables

| Var | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon pooled connection string |
| `AUTH_SECRET` | yes | `npx auth secret` |
| `AUTH_GOOGLE_ID` | prod | Google OAuth client id |
| `AUTH_GOOGLE_SECRET` | prod | Google OAuth client secret |
| `AUTH_ALLOWED_EMAILS` | no | Comma-separated allowlist of emails permitted to sign in via Google; empty = no restriction. Does not affect demo login |
| `AUTH_URL` | prod (non-Vercel) | Deployment URL; auto-detected on Vercel |

When Google credentials are absent (or not in production), a **demo login** provider is enabled
so the app is usable immediately.

## Seed data

Three products with realistic increments, KPIs and dependencies:

- **Suite Epargne** — Refonte tunnel souscription, Simulation rendement personnalisée, Coffre documentaire
- **API Suite** — API d'agrégation contrats, Authentification partenaires v2, Webhooks événements client
- **Pack Connect** — Dashboard client unifié, Centre de notifications, Gestion documentaire client

Cross-product dependencies included (among others):
- Suite Epargne / *Refonte tunnel souscription* → **depends on** → API Suite / *Authentification partenaires v2*
- Pack Connect / *Dashboard client unifié* → **depends on** → API Suite / *API d'agrégation contrats*
- Suite Epargne / *Coffre documentaire* → **depends on** → Pack Connect / *Gestion documentaire client*

## Deploy to Vercel

1. Push the repo to GitHub and import it in Vercel.
2. Add a Neon (or Vercel Postgres) database and set `DATABASE_URL`.
3. Set `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`.
4. In Google Cloud, add the authorized redirect URI:
   `https://<your-app>.vercel.app/api/auth/callback/google`.
5. After the first deploy, apply the schema and seed once (locally pointed at the prod
   `DATABASE_URL`, or via a one-off): `pnpm db:push && pnpm db:seed`.

## Known limitations

- **Timeline** uses frappe-gantt: increments are grouped by product via ordering + color + the legend (frappe is a flat list, not swimlanes), and dependency arrows are drawn uniformly — the **cross-product** distinction lives in the drawer/table badges (authoritative). `relates_to` edges are not drawn as arrows. The view modes are Week/Month/Year (relabeled frappe built-ins).
- **Drag/resize persists optimistically** without a full refresh, so the summary cards and table reflect the new dates on the next navigation/action (the timeline itself is always current).
- **Cycle detection** warns and blocks creating a cycle via the UI, but does not retroactively hard-block pre-existing data.
- **No RBAC** — `owner` is free text; auth is intentionally JWT-only with no user persistence.
- **"Comments"** are implemented as a simple `notes` field, not threaded discussion.
- The app uses the Neon serverless (`neon-http`) driver, so `DATABASE_URL` must point at a Neon endpoint. Locally this is provided by the bundled Docker **Neon HTTP proxy** (`pnpm db:up`); a plain local Postgres alone won't work.
