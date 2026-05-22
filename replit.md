# AthleteIQ

Verified athlete development and performance tracking app for high-school football athletes. Athletes log testing sessions, track combine metrics, view their AthleteIQ composite score, compare against peers on a rankings board, and generate shareable recruiting reports.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/athleteiq run dev` — run the frontend (port 21934)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind CSS + shadcn/ui + Recharts
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — API contract (source of truth)
- `lib/db/src/schema/athletes.ts` — athletes table
- `lib/db/src/schema/sessions.ts` — training sessions table (includes all metrics inline)
- `artifacts/athleteiq/src/pages/` — frontend pages (Dashboard, LogSession, Rankings, Report, Profile)
- `artifacts/athleteiq/src/lib/metrics.ts` — METRICS constants, formatValue, improvement helpers, AthleteIQ score logic
- `artifacts/api-server/src/routes/` — Express route handlers (athlete, sessions, rankings, dashboard)

## Architecture decisions

- Single "default athlete" model — no auth, first athlete row is always the user's profile (multi-user ready when auth is added)
- All session metrics stored as `numeric` columns directly on the sessions table (not a separate metrics table) for simplicity
- AthleteIQ score calculated server-side in the `/api/dashboard` route using normalized weighted ranges
- Demo peer rankings are hardcoded on the server (`rankings.ts`) and combined with the real user's latest session
- Frontend is mobile-first with a fixed bottom nav bar; `max-w-lg mx-auto` centers content on larger screens

## Product

- Dashboard: hero card (name, school, position, class, age + AthleteIQ ring), 4 stat tiles, 40-yard trend chart
- Log Session: form to log date/notes + all metrics, expandable session history with delete
- Rankings: filterable/sortable peer leaderboard with verified badges, user appears when they have a session
- Report: shareable performance card with AthleteIQ rating, per-metric trend chart, latest vs previous comparison, print/export
- Profile: edit athlete info (name, school, position, grad class, age), verification status display

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- The Google Fonts `@import url(...)` in `index.css` must be the very first line — before `@import "tailwindcss"`. PostCSS fails if it appears after other rules.
- After any `lib/db/src/schema` change: run `pnpm run typecheck:libs` before `pnpm --filter @workspace/api-server run typecheck`
- Drizzle `date` columns return `string` in TypeScript (not `Date`); pass `String(date)` when inserting form values

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
