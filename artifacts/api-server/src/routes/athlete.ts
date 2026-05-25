import { Router } from "express";
import { eq, or, and, isNull, inArray } from "drizzle-orm";
import { db, athletesTable, sessionsTable, uploadsTable, followsTable, type Follow } from "@workspace/db";
import { GetAthleteResponse, UpdateAthleteBody, UpdateAthleteResponse } from "@workspace/api-zod";
import { computeVerificationTier } from "../lib/verification";
import { syncAthleteProfileToSupabase } from "../lib/syncAthleteProfile";
import { supabaseAdmin } from "../lib/supabaseAdmin";
import { getOrImportAthleteFromSupabase } from "../lib/importAthleteFromSupabase";
import type { VerificationTier } from "../lib/verification";

const VALID_TIERS = new Set<string>([
  "self_reported", "photo_verified", "performance_pending",
  "verified_athlete", "elite_verified",
]);
function toTier(raw: string | null | undefined): VerificationTier {
  return (raw && VALID_TIERS.has(raw) ? raw : "self_reported") as VerificationTier;
}

const router = Router();

async function getOrCreateAthlete(userId: string) {
  const existing = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, userId))
    .limit(1);
  if (existing.length > 0) return existing[0];

  // Claim any unclaimed athlete row (userId = '' OR userId IS NULL) — legacy rows
  // created before auth was set up. Never adopt demo_seed_* rows.
  const unclaimed = await db
    .select()
    .from(athletesTable)
    .where(or(eq(athletesTable.userId, ""), isNull(athletesTable.userId)))
    .limit(1);
  if (unclaimed.length > 0) {
    const adopted = await db
      .update(athletesTable)
      .set({ userId })
      .where(eq(athletesTable.id, unclaimed[0].id))
      .returning();
    // Adopt legacy empty-string sessions too
    await db
      .update(sessionsTable)
      .set({ userId })
      .where(or(eq(sessionsTable.userId, ""), isNull(sessionsTable.userId)));
    return adopted[0];
  }

  const created = await db
    .insert(athletesTable)
    .values({
      userId,
      name: "Athlete",
      school: null,
      position: null,
      gradClass: null,
      age: null,
      verified: false,
    })
    .returning();
  return created[0];
}

async function getAthleteUploads(athleteId: number) {
  return db
    .select({ type: uploadsTable.type, status: uploadsTable.status })
    .from(uploadsTable)
    .where(eq(uploadsTable.athleteId, athleteId));
}

router.get("/athlete", async (req, res) => {
  const athlete = await getOrCreateAthlete(req.userId);
  const uploads = await getAthleteUploads(athlete.id);
  const verificationTier = computeVerificationTier(uploads);

  // Fire-and-forget: keep Supabase athlete_profiles in sync
  void syncAthleteProfileToSupabase({
    userId: req.userId,
    name: athlete.name,
    school: athlete.school ?? null,
    position: athlete.position ?? null,
    gradClass: athlete.gradClass ?? null,
    state: athlete.state ?? null,
    avatarUrl: athlete.profilePhotoUrl ?? null,
    verificationStatus: verificationTier,
    username: athlete.username ?? null,
  }).catch((err: unknown) =>
    console.error("[GET /athlete] syncAthleteProfileToSupabase threw:", err),
  );

  const parsed = GetAthleteResponse.safeParse({
    id: athlete.id,
    name: athlete.name,
    school: athlete.school ?? null,
    position: athlete.position ?? null,
    gradClass: athlete.gradClass ?? null,
    state: athlete.state ?? null,
    age: athlete.age ?? null,
    verified: athlete.verified,
    profilePhotoUrl: athlete.profilePhotoUrl ?? null,
    verificationTier,
    username: athlete.username ?? null,
    profileVisibility: athlete.profileVisibility ?? "public",
  });
  if (!parsed.success) {
    return res.status(500).json({ error: "Internal server error" });
  }
  return res.json(parsed.data);
});

router.put("/athlete", async (req, res) => {
  const bodyResult = UpdateAthleteBody.safeParse(req.body);
  if (!bodyResult.success) {
    return res.status(400).json({ error: "Invalid request body" });
  }

  const athlete = await getOrCreateAthlete(req.userId);
  const updated = await db
    .update(athletesTable)
    .set({
      name: bodyResult.data.name,
      school: bodyResult.data.school ?? null,
      position: bodyResult.data.position ?? null,
      gradClass: bodyResult.data.gradClass ?? null,
      state: bodyResult.data.state ?? null,
      age: bodyResult.data.age ?? null,
    })
    .where(eq(athletesTable.id, athlete.id))
    .returning();

  const row = updated[0];
  const uploads = await getAthleteUploads(row.id);
  const verificationTier = computeVerificationTier(uploads);

  // Fire-and-forget: sync updated profile to Supabase athlete_profiles
  void syncAthleteProfileToSupabase({
    userId: req.userId,
    name: row.name,
    school: row.school ?? null,
    position: row.position ?? null,
    gradClass: row.gradClass ?? null,
    state: row.state ?? null,
    avatarUrl: row.profilePhotoUrl ?? null,
    verificationStatus: verificationTier,
    username: row.username ?? null,
  }).catch((err: unknown) =>
    console.error("[PUT /athlete] syncAthleteProfileToSupabase threw:", err),
  );

  const parsed = UpdateAthleteResponse.safeParse({
    id: row.id,
    name: row.name,
    school: row.school ?? null,
    position: row.position ?? null,
    gradClass: row.gradClass ?? null,
    state: row.state ?? null,
    age: row.age ?? null,
    verified: row.verified,
    profilePhotoUrl: row.profilePhotoUrl ?? null,
    verificationTier,
  });
  if (!parsed.success) {
    return res.status(500).json({ error: "Internal server error" });
  }
  return res.json(parsed.data);
});

// PUT /athlete/username — set or update the athlete's unique username
router.put("/athlete/username", async (req, res) => {
  const raw: unknown = req.body?.username;
  if (typeof raw !== "string") {
    return res.status(400).json({ error: "username is required." });
  }
  const username = raw.trim().toLowerCase();
  if (!username || username.length < 3 || username.length > 24 || !/^[a-z0-9_]+$/.test(username)) {
    return res.status(400).json({ error: "Invalid username. Use 3–24 lowercase letters, numbers, or underscores." });
  }

  const athlete = await getOrCreateAthlete(req.userId);

  const existing = await db
    .select({ id: athletesTable.id })
    .from(athletesTable)
    .where(eq(athletesTable.username, username))
    .limit(1);

  if (existing.length > 0 && existing[0].id !== athlete.id) {
    return res.status(409).json({ error: "That username is already taken." });
  }

  await db
    .update(athletesTable)
    .set({ username })
    .where(eq(athletesTable.id, athlete.id));

  return res.json({ success: true, username });
});

// GET /athletes/search?q=... — search Supabase athlete_profiles
router.get("/athletes/search", async (req, res) => {
  const raw = req.query.q;
  const q = typeof raw === "string" ? raw.trim() : "";
  if (!q) {
    return res.status(400).json({ error: "Query parameter 'q' is required." });
  }

  req.log.info({ q }, "search: querying Supabase athlete_profiles");

  // ── 1. Query Supabase (primary discovery source) ────────────────────────
  const { data: sbResults, error: sbErr } = await supabaseAdmin
    .from("athlete_profiles")
    .select("user_id, name, school, position, grad_class, username, verification_status, avatar_url")
    .or(
      `name.ilike.%${q}%,username.ilike.%${q}%,school.ilike.%${q}%,position.ilike.%${q}%`,
    )
    .neq("user_id", req.userId)
    .limit(25);

  if (sbErr) {
    req.log.error({ code: sbErr.code, msg: sbErr.message }, "search: Supabase error");
    return res.status(500).json({ error: "Search failed" });
  }

  req.log.info({ count: sbResults?.length ?? 0 }, "search: Supabase returned results");

  // ── 2. Get my local athlete ID (for follow lookup) ──────────────────────
  const me = await getOrCreateAthlete(req.userId);

  // ── 2b. Local Postgres fallback — finds demo seeds + pre-imported athletes ─
  // Query all local athletes (cheap — small table), filter in JS.
  // This allows demo/seed data and single-user testing to work.
  const lowerQ = q.toLowerCase();
  const sbUserIds = new Set((sbResults ?? []).map((p) => p.user_id).filter(Boolean) as string[]);

  const allLocalRows = await db.select().from(athletesTable);
  const localOnlyMatches = allLocalRows.filter(
    (a) =>
      a.id !== me.id &&
      !sbUserIds.has(a.userId ?? "") && // don't duplicate Supabase results
      (a.userId ?? "") !== req.userId &&
      (
        a.name.toLowerCase().includes(lowerQ) ||
        (a.username ?? "").toLowerCase().includes(lowerQ) ||
        (a.school ?? "").toLowerCase().includes(lowerQ) ||
        (a.position ?? "").toLowerCase().includes(lowerQ)
      ),
  ).slice(0, 10);

  req.log.info(
    { sbCount: sbResults?.length ?? 0, localCount: localOnlyMatches.length },
    "search: combined source counts",
  );

  if ((!sbResults || sbResults.length === 0) && localOnlyMatches.length === 0) {
    return res.json([]);
  }

  // ── 3. Bridge: ensure each Supabase result has a local athlete row ───────
  type BridgedAthlete = { id: number; userId: string; username: string | null; profilePhotoUrl: string | null };
  const bridgedAthletes: BridgedAthlete[] = [];

  for (const p of sbResults ?? []) {
    if (!p.user_id) continue;
    try {
      const local = await getOrImportAthleteFromSupabase({
        user_id: p.user_id,
        name: p.name,
        school: p.school,
        position: p.position,
        grad_class: p.grad_class,
        state: null,
        username: (p as Record<string, unknown>)["username"] as string | null ?? null,
        avatar_url: (p as Record<string, unknown>)["avatar_url"] as string | null ?? null,
      });
      bridgedAthletes.push({
        id: local.id,
        userId: p.user_id,
        username: local.username,
        profilePhotoUrl: local.profilePhotoUrl ?? null,
      });
    } catch (err) {
      req.log.warn({ userId: p.user_id, err }, "search: failed to import user");
    }
  }

  // Local-only rows already have their IDs — add them directly
  for (const a of localOnlyMatches) {
    bridgedAthletes.push({
      id: a.id,
      userId: a.userId ?? "",
      username: a.username ?? null,
      profilePhotoUrl: a.profilePhotoUrl ?? null,
    });
  }

  const allIds = bridgedAthletes.map((a) => a.id);
  req.log.info({ allIds }, "search: all bridged athlete IDs");

  // ── 4. Batch-fetch follow relationships and uploads ──────────────────────
  const [follows, allUploads] = await Promise.all([
    allIds.length > 0
      ? db
          .select()
          .from(followsTable)
          .where(
            or(
              and(eq(followsTable.requesterId, me.id), inArray(followsTable.addresseeId, allIds)),
              and(eq(followsTable.addresseeId, me.id), inArray(followsTable.requesterId, allIds)),
            ),
          )
      : Promise.resolve([] as Follow[]),
    allIds.length > 0
      ? db
          .select({ athleteId: uploadsTable.athleteId, type: uploadsTable.type, status: uploadsTable.status })
          .from(uploadsTable)
          .where(inArray(uploadsTable.athleteId, allIds))
      : Promise.resolve([] as { athleteId: number; type: string; status: string }[]),
  ]);

  const uploadsMap: Record<number, { type: string; status: string }[]> = {};
  for (const u of allUploads) {
    if (!uploadsMap[u.athleteId]) uploadsMap[u.athleteId] = [];
    uploadsMap[u.athleteId].push({ type: u.type, status: u.status });
  }

  // ── 5. Build per-athlete follow status using directional model ───────────
  const followsByOther = new Map<number, { outgoing?: Follow; incoming?: Follow }>();
  for (const f of follows) {
    const otherId = f.requesterId === me.id ? f.addresseeId : f.requesterId;
    if (!followsByOther.has(otherId)) followsByOther.set(otherId, {});
    const bucket = followsByOther.get(otherId)!;
    if (f.requesterId === me.id) bucket.outgoing = f;
    else bucket.incoming = f;
  }

  function buildFollowStatus(id: number): "none" | "pending_sent" | "pending_received" | "friends" {
    const rels = followsByOther.get(id) ?? {};
    if (rels.outgoing?.status === "accepted") return "friends";
    if (rels.outgoing?.status === "pending") return "pending_sent";
    if (rels.incoming?.status === "pending") return "pending_received";
    return "none";
  }

  // ── 6. Build results: Supabase-sourced first, then local-only ────────────
  const sbResultMap = new Map((sbResults ?? []).map((p) => [p.user_id, p]));

  const data = bridgedAthletes
    .map((bridged) => {
      const sbProfile = sbResultMap.get(bridged.userId);
      const localRow = allLocalRows.find((a) => a.id === bridged.id);

      const name = sbProfile?.name ?? localRow?.name ?? "Athlete";
      const school = sbProfile?.school ?? localRow?.school ?? null;
      const position = sbProfile?.position ?? localRow?.position ?? null;
      const gradClass = sbProfile?.grad_class ?? localRow?.gradClass ?? null;
      const username = sbProfile ? ((sbProfile as Record<string, unknown>)["username"] as string | null ?? null) : null;
      const verificationTier = uploadsMap[bridged.id]
        ? computeVerificationTier(uploadsMap[bridged.id])
        : toTier(sbProfile?.verification_status ?? null);

      return {
        athleteId: bridged.id,
        name,
        username: username ?? bridged.username ?? null,
        school,
        position,
        gradClass,
        profilePhotoUrl: bridged.profilePhotoUrl ?? null,
        verificationTier,
        followStatus: buildFollowStatus(bridged.id),
      };
    })
    .filter((r, i, arr) => arr.findIndex((x) => x.athleteId === r.athleteId) === i); // deduplicate

  req.log.info({ results: data.length }, "search: returning results");
  return res.json(data);
});

// PUT /athlete/visibility — set profile visibility (public | private)
router.put("/athlete/visibility", async (req, res) => {
  const vis: unknown = req.body?.profileVisibility;
  if (vis !== "public" && vis !== "private") {
    return res.status(400).json({ error: "Invalid visibility value. Use 'public' or 'private'." });
  }

  const athlete = await getOrCreateAthlete(req.userId);

  await db
    .update(athletesTable)
    .set({ profileVisibility: vis })
    .where(eq(athletesTable.id, athlete.id));

  return res.json({ success: true, profileVisibility: vis });
});

export default router;
