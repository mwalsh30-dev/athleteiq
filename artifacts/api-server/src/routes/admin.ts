import { Router } from "express";
import { eq, ne, and } from "drizzle-orm";
import { db, athletesTable, uploadsTable, verifiedMetricsTable } from "@workspace/db";
import { requireAdmin } from "../middleware/adminAuth";
import { supabaseAdmin } from "../lib/supabaseAdmin";
import { syncAthleteProfileToSupabase } from "../lib/syncAthleteProfile";
import { computeVerificationTier } from "../lib/verification";
import { parseCreateInput } from "./verified-metrics";

const router = Router();
// Scope the admin guard to /admin/* paths only.
// Without a path prefix, router.use(requireAdmin) would fire for EVERY
// request that reaches this router (including /follows, /notifications, etc.)
// because adminRouter is mounted without a path in routes/index.ts.
router.use("/admin", requireAdmin);

const BUCKET = "athlete-uploads";
const VALID_STATUSES = ["pending", "verified", "rejected"] as const;

// GET /admin/check — health-check for admin access
router.get("/admin/check", (_req, res) => {
  res.json({ isAdmin: true });
});

// GET /admin/uploads?status=pending|verified|rejected
router.get("/admin/uploads", async (req, res) => {
  const { status } = req.query as { status?: string };
  const statusFilter =
    status && (VALID_STATUSES as readonly string[]).includes(status) ? status : null;

  const rows = await db
    .select({
      id: uploadsTable.id,
      athleteId: uploadsTable.athleteId,
      athleteName: athletesTable.name,
      type: uploadsTable.type,
      publicUrl: uploadsTable.publicUrl,
      storagePath: uploadsTable.storagePath,
      status: uploadsTable.status,
      createdAt: uploadsTable.createdAt,
    })
    .from(uploadsTable)
    .innerJoin(athletesTable, eq(uploadsTable.athleteId, athletesTable.id))
    .where(
      statusFilter
        ? and(ne(uploadsTable.type, "profile_photo"), eq(uploadsTable.status, statusFilter))
        : ne(uploadsTable.type, "profile_photo"),
    )
    .orderBy(uploadsTable.createdAt);

  return res.json(
    rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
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

  await db.update(uploadsTable).set({ status: "verified" }).where(eq(uploadsTable.id, id));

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

  await db.update(uploadsTable).set({ status: "rejected" }).where(eq(uploadsTable.id, id));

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

// GET /admin/stats — summary counts for the admin card on Profile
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

// GET /admin/athletes — list all athletes (for admin metric entry)
router.get("/admin/athletes", async (_req, res) => {
  const rows = await db
    .select({
      id: athletesTable.id,
      name: athletesTable.name,
      school: athletesTable.school,
      position: athletesTable.position,
      gradClass: athletesTable.gradClass,
      username: athletesTable.username,
    })
    .from(athletesTable)
    .orderBy(athletesTable.name);

  return res.json(rows);
});

// GET /admin/athletes/:id/verified-metrics — get verified metrics for a specific athlete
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
      id: r.id,
      metricKey: r.metricKey,
      value: r.value,
      source: r.source,
      verifiedAt: r.verifiedAt,
      notes: r.notes ?? null,
    })),
  );
});

// POST /admin/verified-metrics — add a verified metric for any athlete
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
    id: row.id,
    metricKey: row.metricKey,
    value: row.value,
    source: row.source,
    verifiedAt: row.verifiedAt,
    notes: row.notes ?? null,
  });
});

// DELETE /admin/verified-metrics/:id — remove a verified metric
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

// POST /admin/backfill-profiles — sync ALL athletes from Replit Postgres to Supabase
// Call this once to populate historical rows that predate the sync logic.
router.post("/admin/backfill-profiles", async (req, res) => {
  const allAthletes = await db.select().from(athletesTable);
  const allUploads = await db
    .select({ athleteId: uploadsTable.athleteId, type: uploadsTable.type, status: uploadsTable.status })
    .from(uploadsTable);

  let synced = 0;
  let skipped = 0;
  const errors: { userId: string; error: string }[] = [];

  for (const athlete of allAthletes) {
    if (!athlete.userId) {
      skipped++;
      continue;
    }
    const uploads = allUploads.filter((u) => u.athleteId === athlete.id);
    const verificationTier = computeVerificationTier(uploads);
    try {
      await syncAthleteProfileToSupabase({
        userId: athlete.userId,
        name: athlete.name,
        school: athlete.school ?? null,
        position: athlete.position ?? null,
        gradClass: athlete.gradClass ?? null,
        state: athlete.state ?? null,
        avatarUrl: athlete.profilePhotoUrl ?? null,
        verificationStatus: verificationTier,
        username: athlete.username ?? null,
      });
      synced++;
    } catch (err: unknown) {
      errors.push({
        userId: athlete.userId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  req.log.info({ synced, skipped, errors: errors.length }, "backfill-profiles complete");
  return res.json({ synced, skipped, errors });
});

export default router;
