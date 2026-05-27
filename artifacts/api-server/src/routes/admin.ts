import { Router } from "express";
import { eq, ne, and } from "drizzle-orm";
import { db, athletesTable, uploadsTable, verifiedMetricsTable } from "@workspace/db";
import { requireAdmin } from "../middleware/adminAuth";
import { supabaseAdmin } from "../lib/supabaseAdmin";
import { syncAthleteProfileToSupabase } from "../lib/syncAthleteProfile";
import { computeVerificationTier } from "../lib/verification";
import { parseCreateInput } from "./verified-metrics";

const router = Router();
router.use("/admin", requireAdmin);

const BUCKET = "athlete-uploads";
const VALID_STATUSES = ["pending", "verified", "rejected"] as const;

const REJECTION_REASONS = [
  "Image unreadable",
  "Wrong metric selected",
  "Duplicate submission",
  "Insufficient evidence",
  "Invalid screenshot",
  "Suspicious result",
  "Other",
] as const;

// GET /admin/check
router.get("/admin/check", (_req, res) => {
  res.json({ isAdmin: true });
});

// GET /admin/uploads?status=pending|verified|rejected&uploadType=speed_screenshot|camp_result
router.get("/admin/uploads", async (req, res) => {
  const { status, uploadType } = req.query as { status?: string; uploadType?: string };
  const statusFilter =
    status && (VALID_STATUSES as readonly string[]).includes(status) ? status : null;

  const rows = await db
    .select({
      id:               uploadsTable.id,
      athleteId:        uploadsTable.athleteId,
      athleteName:      athletesTable.name,
      athleteSchool:    athletesTable.school,
      athleteGradClass: athletesTable.gradClass,
      athleteUsername:  athletesTable.username,
      type:             uploadsTable.type,
      publicUrl:        uploadsTable.publicUrl,
      storagePath:      uploadsTable.storagePath,
      status:           uploadsTable.status,
      metricKey:        uploadsTable.metricKey,
      metricValue:      uploadsTable.metricValue,
      rejectionReason:  uploadsTable.rejectionReason,
      approvedBy:       uploadsTable.approvedBy,
      approvedAt:       uploadsTable.approvedAt,
      createdAt:        uploadsTable.createdAt,
    })
    .from(uploadsTable)
    .innerJoin(athletesTable, eq(uploadsTable.athleteId, athletesTable.id))
    .where(
      statusFilter
        ? and(ne(uploadsTable.type, "profile_photo"), eq(uploadsTable.status, statusFilter))
        : ne(uploadsTable.type, "profile_photo"),
    )
    .orderBy(uploadsTable.createdAt);

  // Apply upload type filter (client side after main query to keep query simple)
  const filtered = uploadType && uploadType !== "all"
    ? rows.filter((r) => r.type === uploadType)
    : rows;

  return res.json(
    filtered.map((r) => ({
      ...r,
      createdAt:  r.createdAt.toISOString(),
      approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
    })),
  );
});

// POST /admin/uploads/:id/approve
router.post("/admin/uploads/:id/approve", async (req, res) => {
  const id = Number(req.params["id"]);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const rows = await db
    .select()
    .from(uploadsTable)
    .where(eq(uploadsTable.id, id))
    .limit(1);

  if (rows.length === 0) return res.status(404).json({ error: "Upload not found" });

  const upload = rows[0];

  await db.update(uploadsTable).set({
    status:     "verified",
    approvedBy: req.userEmail ?? "admin",
    approvedAt: new Date(),
  }).where(eq(uploadsTable.id, id));

  if (upload.type !== "profile_photo") {
    await db
      .update(athletesTable)
      .set({ verified: true })
      .where(eq(athletesTable.id, upload.athleteId));
  }

  return res.json({ success: true });
});

// POST /admin/uploads/:id/reject
router.post("/admin/uploads/:id/reject", async (req, res) => {
  const id = Number(req.params["id"]);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const { reason } = req.body as { reason?: string };
  const rejectionReason =
    reason && (REJECTION_REASONS as readonly string[]).includes(reason) ? reason : (reason || null);

  await db.update(uploadsTable).set({
    status: "rejected",
    rejectionReason: rejectionReason ?? null,
  }).where(eq(uploadsTable.id, id));

  return res.json({ success: true });
});

// DELETE /admin/uploads/:id
router.delete("/admin/uploads/:id", async (req, res) => {
  const id = Number(req.params["id"]);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const rows = await db
    .select()
    .from(uploadsTable)
    .where(eq(uploadsTable.id, id))
    .limit(1);

  if (rows.length === 0) return res.status(404).json({ error: "Upload not found" });

  const row = rows[0];
  await supabaseAdmin.storage.from(BUCKET).remove([row.storagePath]);

  const athletes = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.id, row.athleteId))
    .limit(1);

  if (athletes[0]?.profilePhotoUrl === row.publicUrl) {
    await db
      .update(athletesTable)
      .set({ profilePhotoUrl: null })
      .where(eq(athletesTable.id, row.athleteId));
  }

  await db.delete(uploadsTable).where(eq(uploadsTable.id, id));
  return res.json({ success: true });
});

// POST /admin/uploads/bulk-approve
router.post("/admin/uploads/bulk-approve", async (req, res) => {
  const { ids } = req.body as { ids?: number[] };
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: "ids array required" });
  }
  const approvedBy = req.userEmail ?? "admin";
  const approvedAt = new Date();

  for (const id of ids) {
    const rows = await db.select().from(uploadsTable).where(eq(uploadsTable.id, id)).limit(1);
    if (!rows.length) continue;
    await db.update(uploadsTable).set({ status: "verified", approvedBy, approvedAt }).where(eq(uploadsTable.id, id));
    if (rows[0].type !== "profile_photo") {
      await db.update(athletesTable).set({ verified: true }).where(eq(athletesTable.id, rows[0].athleteId));
    }
  }
  return res.json({ success: true, count: ids.length });
});

// POST /admin/uploads/bulk-reject
router.post("/admin/uploads/bulk-reject", async (req, res) => {
  const { ids, reason } = req.body as { ids?: number[]; reason?: string };
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: "ids array required" });
  }
  for (const id of ids) {
    await db.update(uploadsTable).set({ status: "rejected", rejectionReason: reason ?? null }).where(eq(uploadsTable.id, id));
  }
  return res.json({ success: true, count: ids.length });
});

// POST /admin/uploads/bulk-delete
router.post("/admin/uploads/bulk-delete", async (req, res) => {
  const { ids } = req.body as { ids?: number[] };
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: "ids array required" });
  }
  for (const id of ids) {
    const rows = await db.select().from(uploadsTable).where(eq(uploadsTable.id, id)).limit(1);
    if (!rows.length) continue;
    await supabaseAdmin.storage.from(BUCKET).remove([rows[0].storagePath]);
    await db.delete(uploadsTable).where(eq(uploadsTable.id, id));
  }
  return res.json({ success: true, count: ids.length });
});

// GET /admin/stats
router.get("/admin/stats", async (_req, res) => {
  const [athletes, uploads] = await Promise.all([
    db.select({ id: athletesTable.id, verified: athletesTable.verified }).from(athletesTable),
    db.select({ status: uploadsTable.status }).from(uploadsTable),
  ]);
  return res.json({
    totalAthletes:    athletes.length,
    verifiedAthletes: athletes.filter((a) => a.verified).length,
    pendingUploads:   uploads.filter((u) => u.status === "pending").length,
  });
});

// GET /admin/athletes
router.get("/admin/athletes", async (_req, res) => {
  const rows = await db
    .select({
      id:        athletesTable.id,
      name:      athletesTable.name,
      school:    athletesTable.school,
      position:  athletesTable.position,
      gradClass: athletesTable.gradClass,
      username:  athletesTable.username,
    })
    .from(athletesTable)
    .orderBy(athletesTable.name);
  return res.json(rows);
});

// GET /admin/athletes/:id/verified-metrics
router.get("/admin/athletes/:id/verified-metrics", async (req, res) => {
  const id = Number(req.params["id"]);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const rows = await db
    .select()
    .from(verifiedMetricsTable)
    .where(eq(verifiedMetricsTable.athleteId, id))
    .orderBy(verifiedMetricsTable.verifiedAt);

  return res.json(
    rows.map((r) => ({
      id:          r.id,
      metricKey:   r.metricKey,
      value:       r.value,
      source:      r.source,
      verifiedAt:  r.verifiedAt,
      notes:       r.notes ?? null,
    })),
  );
});

// GET /admin/athletes/:id/uploads
router.get("/admin/athletes/:id/uploads", async (req, res) => {
  const id = Number(req.params["id"]);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const rows = await db
    .select()
    .from(uploadsTable)
    .where(and(eq(uploadsTable.athleteId, id), ne(uploadsTable.type, "profile_photo")))
    .orderBy(uploadsTable.createdAt);

  return res.json(
    rows.map((r) => ({
      id:              r.id,
      type:            r.type,
      status:          r.status,
      metricKey:       r.metricKey,
      metricValue:     r.metricValue,
      rejectionReason: r.rejectionReason,
      approvedBy:      r.approvedBy,
      approvedAt:      r.approvedAt ? r.approvedAt.toISOString() : null,
      createdAt:       r.createdAt.toISOString(),
    })),
  );
});

// POST /admin/verified-metrics
router.post("/admin/verified-metrics", async (req, res) => {
  const parsed = parseCreateInput(req.body);
  if ("error" in parsed) {
    return res.status(400).json({ error: parsed.error });
  }
  const { athleteId, metricKey, value, source, verifiedAt, notes } = parsed.data;

  const athlete = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.id, athleteId))
    .limit(1);
  if (!athlete.length) return res.status(404).json({ error: "Athlete not found" });

  const inserted = await db
    .insert(verifiedMetricsTable)
    .values({ athleteId, metricKey, value, source, verifiedAt, notes: notes ?? null })
    .returning();

  const row = inserted[0];
  return res.status(201).json({
    id:         row.id,
    metricKey:  row.metricKey,
    value:      row.value,
    source:     row.source,
    verifiedAt: row.verifiedAt,
    notes:      row.notes ?? null,
  });
});

// DELETE /admin/verified-metrics/:id
router.delete("/admin/verified-metrics/:id", async (req, res) => {
  const id = Number(req.params["id"]);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const rows = await db
    .select()
    .from(verifiedMetricsTable)
    .where(eq(verifiedMetricsTable.id, id))
    .limit(1);
  if (!rows.length) return res.status(404).json({ error: "Verified metric not found" });

  await db.delete(verifiedMetricsTable).where(eq(verifiedMetricsTable.id, id));
  return res.json({ success: true });
});

// POST /admin/backfill-profiles
router.post("/admin/backfill-profiles", async (req, res) => {
  const allAthletes = await db.select().from(athletesTable);
  const allUploads = await db
    .select({ athleteId: uploadsTable.athleteId, type: uploadsTable.type, status: uploadsTable.status })
    .from(uploadsTable);

  let synced = 0;
  let skipped = 0;
  const errors: { userId: string; error: string }[] = [];

  for (const athlete of allAthletes) {
    if (!athlete.userId) { skipped++; continue; }
    const uploads = allUploads.filter((u) => u.athleteId === athlete.id);
    const verificationTier = computeVerificationTier(uploads);
    try {
      await syncAthleteProfileToSupabase({
        userId:             athlete.userId,
        name:               athlete.name,
        school:             athlete.school ?? null,
        position:           athlete.position ?? null,
        gradClass:          athlete.gradClass ?? null,
        state:              athlete.state ?? null,
        avatarUrl:          athlete.profilePhotoUrl ?? null,
        verificationStatus: verificationTier,
        username:           athlete.username ?? null,
      });
      synced++;
    } catch (err: unknown) {
      errors.push({ userId: athlete.userId, error: err instanceof Error ? err.message : String(err) });
    }
  }

  req.log.info({ synced, skipped, errors: errors.length }, "backfill-profiles complete");
  return res.json({ synced, skipped, errors });
});

export default router;
