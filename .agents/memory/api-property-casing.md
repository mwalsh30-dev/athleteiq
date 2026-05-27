---
name: API property casing
description: Dashboard API response uses athleteIQ (capital IQ), not athleteIq — derived from OpenAPI spec
---

## Rule
When accessing dashboard API response fields, always match the exact casing from `lib/api-spec/openapi.yaml`.
The composite score field is `athleteIQ` (capital I, capital Q) — not `athleteIq` or `athleteiq`.

**Why:** TypeScript will catch mismatches but only at typecheck time. The OpenAPI spec is the source of truth, not memory or convention.

**How to apply:** When using `useGetDashboard()` data, reference `dashData?.athleteIQ`, `dashData?.tier`, etc. Check `lib/api-spec/openapi.yaml` DashboardResponse schema for exact field names.
