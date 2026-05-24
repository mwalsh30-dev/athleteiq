import { Router } from "express";
import { eq, ne, or, and, ilike, isNull, inArray } from "drizzle-orm";
import { db, athletesTable, sessionsTable, uploadsTable, followsTable, type Follow } from "@workspace/db";
import { GetAthleteResponse, UpdateAthleteBody, UpdateAthleteResponse } from "@workspace/api-zod";
import { computeVerificationTier } from "../lib/verification";
import { syncAthleteProfileToSupabase } from "../lib/syncAthleteProfile";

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

// GET /athletes/search?q=... — search athletes by name, username, or school
router.get("/athletes/search", async (req, res) => {
  const raw = req.query.q;
  const q = typeof raw === "string" ? raw.trim() : "";
  if (!q) {
    return res.status(400).json({ error: "Query parameter 'q' is required." });
  }

  const me = await getOrCreateAthlete(req.userId);
  const pattern = `%${q}%`;

  const results = await db
    .select()
    .from(athletesTable)
    .where(
      and(
        ne(athletesTable.id, me.id),
        or(
          eq(athletesTable.profileVisibility, "public"),
          isNull(athletesTable.profileVisibility),
        ),
        or(
          ilike(athletesTable.name, pattern),
          ilike(athletesTable.username, pattern),
          ilike(athletesTable.school, pattern),
        ),
      ),
    )
    .limit(25);

  const athleteIds = results.map((r) => r.id);

  // Batch-fetch follow relationships and uploads
  const [follows, allUploads] = await Promise.all([
    athleteIds.length > 0
      ? db
          .select()
          .from(followsTable)
          .where(
            or(
              and(eq(followsTable.requesterId, me.id), inArray(followsTable.addresseeId, athleteIds)),
              and(eq(followsTable.addresseeId, me.id), inArray(followsTable.requesterId, athleteIds)),
            ),
          )
      : Promise.resolve([] as Follow[]),
    athleteIds.length > 0
      ? db
          .select({ athleteId: uploadsTable.athleteId, type: uploadsTable.type, status: uploadsTable.status })
          .from(uploadsTable)
          .where(inArray(uploadsTable.athleteId, athleteIds))
      : Promise.resolve([] as { athleteId: number; type: string; status: string }[]),
  ]);

  const uploadsMap: Record<number, { type: string; status: string }[]> = {};
  for (const u of allUploads) {
    if (!uploadsMap[u.athleteId]) uploadsMap[u.athleteId] = [];
    uploadsMap[u.athleteId].push({ type: u.type, status: u.status });
  }

  const data = results.map((athlete) => {
    const follow = follows.find(
      (f) =>
        (f.requesterId === me.id && f.addresseeId === athlete.id) ||
        (f.addresseeId === me.id && f.requesterId === athlete.id),
    );
    let followStatus: "none" | "pending_sent" | "pending_received" | "friends" = "none";
    if (follow) {
      if (follow.status === "accepted") {
        followStatus = "friends";
      } else if (follow.requesterId === me.id) {
        followStatus = "pending_sent";
      } else {
        followStatus = "pending_received";
      }
    }

    return {
      athleteId: athlete.id,
      name: athlete.name,
      username: athlete.username ?? null,
      school: athlete.school ?? null,
      position: athlete.position ?? null,
      gradClass: athlete.gradClass ?? null,
      profilePhotoUrl: athlete.profilePhotoUrl ?? null,
      verificationTier: computeVerificationTier(uploadsMap[athlete.id] ?? []),
      followStatus,
    };
  });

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
