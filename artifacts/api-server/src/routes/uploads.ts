import { Router } from "express";
import { eq, and } from "drizzle-orm";
import { createClient } from "@supabase/supabase-js";
import { db, athletesTable, uploadsTable } from "@workspace/db";

const router = Router();

const supabaseAdmin = createClient(
  process.env["VITE_SUPABASE_URL"]!,
  process.env["SUPABASE_SERVICE_ROLE_KEY"]!,
);

const BUCKET = "athlete-uploads";
const UPLOAD_TYPES = ["profile_photo", "speed_screenshot", "camp_result"] as const;
type UploadType = (typeof UPLOAD_TYPES)[number];

// Ensure bucket exists and is public so getPublicUrl() works
async function initBucket() {
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  const exists = buckets?.some((b) => b.name === BUCKET);
  if (exists) {
    await supabaseAdmin.storage.updateBucket(BUCKET, { public: true });
  } else {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: true, fileSizeLimit: 10485760 });
  }
}
initBucket().catch((err) => console.error("Failed to init storage bucket:", err));

async function getOrCreateAthleteId(userId: string): Promise<number> {
  const existing = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, userId))
    .limit(1);
  if (existing.length > 0) return existing[0].id;
  const created = await db
    .insert(athletesTable)
    .values({ userId, name: "Athlete", verified: false })
    .returning();
  return created[0].id;
}

// GET /uploads — list all uploads for this user
router.get("/uploads", async (req, res) => {
  const athleteId = await getOrCreateAthleteId(req.userId);
  const rows = await db
    .select()
    .from(uploadsTable)
    .where(eq(uploadsTable.athleteId, athleteId))
    .orderBy(uploadsTable.createdAt);

  return res.json(
    rows.map((r) => ({
      id: r.id,
      type: r.type,
      publicUrl: r.publicUrl,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    })),
  );
});

// POST /uploads — create a signed upload URL + DB record
router.post("/uploads", async (req, res) => {
  const { type, fileName, contentType } = req.body as {
    type: UploadType;
    fileName: string;
    contentType: string;
  };

  if (!UPLOAD_TYPES.includes(type) || !fileName || !contentType) {
    return res.status(400).json({ error: "Invalid request body" });
  }

  const athleteId = await getOrCreateAthleteId(req.userId);
  const ext = fileName.split(".").pop() ?? "jpg";
  const storagePath = `${req.userId}/${type}/${Date.now()}.${ext}`;

  // Generate signed upload URL (60s expiry)
  const { data: signedData, error: signErr } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUploadUrl(storagePath);

  if (signErr || !signedData) {
    req.log.error({ err: signErr }, "Failed to create signed upload URL");
    return res.status(500).json({ error: "Failed to create upload URL" });
  }

  // Permanent public URL — bucket is set to public at startup
  const { data: publicUrlData } = supabaseAdmin.storage
    .from(BUCKET)
    .getPublicUrl(storagePath);
  const publicUrl = publicUrlData.publicUrl;

  // Profile photos are approved automatically; other evidence goes to review
  const initialStatus = type === "profile_photo" ? "verified" : "pending";

  const inserted = await db
    .insert(uploadsTable)
    .values({ athleteId, type, storagePath, publicUrl, status: initialStatus })
    .returning();

  return res.status(201).json({
    uploadId: inserted[0].id,
    signedUrl: signedData.signedUrl,
    publicUrl,
    storagePath,
  });
});

// DELETE /uploads/:id
router.delete("/uploads/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const athleteId = await getOrCreateAthleteId(req.userId);
  const rows = await db
    .select()
    .from(uploadsTable)
    .where(and(eq(uploadsTable.id, id), eq(uploadsTable.athleteId, athleteId)))
    .limit(1);

  if (rows.length === 0) return res.status(404).json({ error: "Upload not found" });

  const row = rows[0];

  // Remove from Supabase Storage
  await supabaseAdmin.storage.from(BUCKET).remove([row.storagePath]);

  // If this was the profile photo, clear it from the athlete row
  const athlete = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.id, athleteId))
    .limit(1);
  if (athlete[0]?.profilePhotoUrl === row.publicUrl) {
    await db
      .update(athletesTable)
      .set({ profilePhotoUrl: null })
      .where(eq(athletesTable.id, athleteId));
  }

  await db
    .delete(uploadsTable)
    .where(and(eq(uploadsTable.id, id), eq(uploadsTable.athleteId, athleteId)));

  return res.json({ success: true });
});

// POST /uploads/:id/set-profile-photo — promote an upload to profile photo
router.post("/uploads/:id/set-profile-photo", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const athleteId = await getOrCreateAthleteId(req.userId);
  const rows = await db
    .select()
    .from(uploadsTable)
    .where(and(eq(uploadsTable.id, id), eq(uploadsTable.athleteId, athleteId)))
    .limit(1);

  if (rows.length === 0) return res.status(404).json({ error: "Upload not found" });

  await db
    .update(athletesTable)
    .set({ profilePhotoUrl: rows[0].publicUrl })
    .where(eq(athletesTable.id, athleteId));

  return res.json({ success: true, profilePhotoUrl: rows[0].publicUrl });
});

// POST /uploads/:id/verify — mark an evidence upload as verified (admin / demo)
router.post("/uploads/:id/verify", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const athleteId = await getOrCreateAthleteId(req.userId);
  const rows = await db
    .select()
    .from(uploadsTable)
    .where(and(eq(uploadsTable.id, id), eq(uploadsTable.athleteId, athleteId)))
    .limit(1);

  if (rows.length === 0) return res.status(404).json({ error: "Upload not found" });

  await db
    .update(uploadsTable)
    .set({ status: "verified" })
    .where(eq(uploadsTable.id, id));

  // If at least one evidence upload is verified, mark athlete as verified
  const verifiedCount = await db
    .select()
    .from(uploadsTable)
    .where(
      and(
        eq(uploadsTable.athleteId, athleteId),
        eq(uploadsTable.status, "verified"),
      ),
    );

  if (verifiedCount.length > 0) {
    await db
      .update(athletesTable)
      .set({ verified: true })
      .where(eq(athletesTable.id, athleteId));
  }

  return res.json({ success: true });
});

export default router;
