---
name: Admin uploads audit trail
description: Columns added to uploads table for review tracking, and how the reject/approve API works
---

## What was added to the uploads table
- `rejection_reason text nullable` — stored on reject, from a preset list
- `approved_by text nullable` — admin email from req.userEmail on approve
- `approved_at timestamp nullable` — server timestamp on approve
- `metric_key text nullable` — which metric the upload is evidence for (set by athlete at upload time; null for legacy uploads)
- `metric_value double_precision nullable` — claimed value for the metric

## API behavior
- `POST /admin/uploads/:id/reject` — body: `{ reason: string }` (one of REJECTION_REASONS preset list or free string)
- `POST /admin/uploads/:id/approve` — reads `req.userEmail` from requireAuth middleware, sets approvedBy + approvedAt
- `GET /admin/uploads` — now also returns athleteSchool, athleteGradClass, athleteUsername (joined from athletes table)
- Bulk endpoints: POST /admin/uploads/bulk-approve, bulk-reject (accepts { ids, reason }), bulk-delete

**Why:** Admin needed to explain rejections to athletes, track who approved what, and enable bulk actions for high-volume review queues.

**How to apply:** Any future schema change to uploads table needs `pnpm --filter @workspace/db run push-force` after editing `lib/db/src/schema/uploads.ts`.
