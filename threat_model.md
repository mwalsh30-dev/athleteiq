# Threat Model

## Project Overview

AthleteIQ is a publicly deployed React + Vite frontend with an Express API and PostgreSQL database for high-school football athletes to track performance data, upload recruiting evidence, and display rankings and recruiting reports. Authentication is handled with Supabase JWTs; every application API route except `/api/healthz` is intended to require a valid bearer token, and a narrower admin surface is gated by an `ADMIN_EMAILS` allowlist.

Production assumptions for this repo: the Replit deployment is public, TLS is handled by the platform, `NODE_ENV=production`, and mock or starter assets under non-runtime paths should be ignored unless there is concrete evidence they are deployed.

## Assets

- **Athlete profiles and performance history** — athlete identity, school, class year, age, session history, metrics, and notes. This data is privacy-sensitive and its integrity directly affects recruiting outcomes.
- **Verification state and recruiting credibility** — upload review outcomes, `verified` flags, and derived verification tiers such as `verified_athlete` and `elite_verified`. This trust signal is central to the product and must not be user-forgeable.
- **Uploaded evidence and profile photos** — user-submitted screenshots, camp results, and photos stored in Supabase Storage. These may contain personal data and drive verification decisions.
- **Administrative review capabilities** — the admin queue can approve, reject, and delete uploads across athletes. Compromise would let an attacker arbitrarily alter trust signals and media.
- **Secrets and privileged service access** — database credentials, Supabase anon key, and especially `SUPABASE_SERVICE_ROLE_KEY`, which can mint privileged storage operations from the API.

## Trust Boundaries

- **Browser to API** — all client input crossing into Express is untrusted. The API must authenticate bearer tokens and authorize every state-changing action server-side.
- **API to Supabase Auth** — the API trusts Supabase token introspection to establish `req.userId` and `req.userEmail`.
- **API to PostgreSQL** — route handlers have direct read/write access to athlete, session, and upload tables. Authorization flaws at the API layer become full data tampering against the database.
- **API to Supabase Storage** — the server uses a service-role client to create upload URLs, manage a public bucket, and delete stored objects. Misuse here can expose or overwrite user media.
- **Authenticated user to admin** — normal athletes and admins share the same authenticated API surface, but admin-only review actions must remain unreachable without explicit allowlist membership.

## Scan Anchors

- **Production entry points:** `artifacts/api-server/src/index.ts`, `artifacts/api-server/src/app.ts`, `artifacts/api-server/src/routes/*.ts`, `artifacts/athleteiq/src/App.tsx`
- **Highest-risk areas:** `artifacts/api-server/src/routes/uploads.ts`, `artifacts/api-server/src/routes/admin.ts`, `artifacts/api-server/src/middleware/auth.ts`, `artifacts/api-server/src/middleware/adminAuth.ts`
- **Public surface:** `GET /api/healthz`, public deployment URL, Supabase-hosted auth flows
- **Authenticated surface:** athlete profile, sessions, dashboard, rankings, uploads
- **Admin surface:** `/api/admin/*` guarded by `requireAdmin`
- **Usually dev-only / out of scope unless proven reachable:** `attached_assets/`, local scripts, starter templates, and local Supabase setup artifacts

## Threat Categories

### Spoofing

The core guarantee is that every non-health API request must map to the correct Supabase user and that only explicitly allowlisted emails can cross the admin boundary. Any route that trusts `req.userId` or `req.userEmail` must rely on validated bearer tokens rather than client-controlled identifiers.

### Tampering

Athletes can modify their own profile, sessions, and uploads, so the server must ensure that only the owning user can change those records and that trust-bearing fields such as upload approval state and athlete verification status cannot be self-assigned. Product claims shown to coaches or peers must be backed by server-enforced rules, not UI-only workflow assumptions.

### Information Disclosure

Athlete profile data, session history, and uploaded evidence must only be returned to the owning athlete or an authorized admin path. Error handling and logging must avoid leaking secrets, raw tokens, or internal service-role details, and media exposure through the public storage bucket must align with intended visibility.

### Denial of Service

Authenticated endpoints that create uploads or write new sessions can still be abused for storage or database churn. The system should avoid unbounded expensive operations, oversized uploads, or privileged storage actions that can be triggered repeatedly without meaningful checks.

### Elevation of Privilege

The highest-risk failure mode in this app is a normal athlete crossing into trusted verification or administrative capabilities. Upload approval, athlete verification, and admin review actions must remain server-side privileged operations; any user-controlled path that can mint a trusted badge or access admin functions is a production-critical issue.
