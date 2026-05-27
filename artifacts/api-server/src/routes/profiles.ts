/**
 * Public athlete profile routes — no auth required.
 * GET /api/athletes/:username — returns a public profile with personal bests,
 *   IQ score, session count, and verification tier.
 * These routes are mounted BEFORE requireAuth in routes/index.ts.
 */

import { Router } from "express";
import { eq, desc, and, inArray } from "drizzle-orm";
import { db, athletesTable, sessionsTable, uploadsTable, followsTable } from "@workspace/db";
import { computeVerificationTier } from "../lib/verification";
import { computeAthleteIQ, getTierLabel } from "../lib/scoring";

const router = Router();

// GET /api/athletes/:username
router.get("/athletes/:username", async (req, res, next) => {
  const { username } = req.params;

  // "search" is a reserved path handled by the authenticated search route
  if (username === "search") return next();

  if (!username || username.length < 2) {
    return res.status(400).json({ error: "Invalid username" });
  }

  const rows = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.username, username.toLowerCase()))
    .limit(1);

  if (rows.length === 0) {
    return res.status(404).json({ error: "Athlete not found" });
  }

  const athlete = rows[0];

  // Respect privacy setting
  if (athlete.profileVisibility === "private") {
    return res.status(403).json({ error: "This profile is private" });
  }

  // Fetch sessions and uploads in parallel
  const [sessions, uploads] = await Promise.all([
    db
      .select()
      .from(sessionsTable)
      .where(eq(sessionsTable.userId, athlete.userId ?? ""))
      .orderBy(desc(sessionsTable.id)),
    db
      .select({ type: uploadsTable.type, status: uploadsTable.status })
      .from(uploadsTable)
      .where(eq(uploadsTable.athleteId, athlete.id)),
  ]);

  const verificationTier = computeVerificationTier(uploads);

  // Compute personal bests across all sessions
  const SCORED_KEYS = [
    "forty", "tenYdSplit", "fly10", "fly20",
    "vertical", "broadJump", "shuttle", "lDrill",
    "benchPress", "powerClean", "squat", "deadlift",
    "weight", "height",
  ] as const;
  const LOWER_IS_BETTER = new Set(["forty", "tenYdSplit", "fly10", "fly20", "shuttle", "lDrill"]);

  const bests: Record<string, number> = {};
  for (const key of SCORED_KEYS) {
    const vals = sessions
      .map((s) => {
        const v = (s.metrics as Record<string, number | null> | null)?.[key];
        return v != null ? Number(v) : null;
      })
      .filter((v): v is number => v != null && !isNaN(v));
    if (vals.length === 0) continue;
    bests[key] = LOWER_IS_BETTER.has(key) ? Math.min(...vals) : Math.max(...vals);
  }

  const athleteIQ = computeAthleteIQ(bests, athlete.position);
  const tier = getTierLabel(athleteIQ);

  // Latest session date
  const latestSession = sessions[0];

  // Follower / following counts
  const [followerRows, followingRows] = await Promise.all([
    db
      .select({ id: followsTable.id })
      .from(followsTable)
      .where(and(eq(followsTable.addresseeId, athlete.id), eq(followsTable.status, "accepted"))),
    db
      .select({ id: followsTable.id })
      .from(followsTable)
      .where(and(eq(followsTable.requesterId, athlete.id), eq(followsTable.status, "accepted"))),
  ]);

  return res.json({
    athleteId: athlete.id,
    username: athlete.username,
    name: athlete.name,
    school: athlete.school ?? null,
    position: athlete.position ?? null,
    gradClass: athlete.gradClass ?? null,
    state: athlete.state ?? null,
    age: athlete.age ?? null,
    profilePhotoUrl: athlete.profilePhotoUrl ?? null,
    verified: athlete.verified,
    verificationTier,
    athleteIQ,
    tier,
    sessionCount: sessions.length,
    latestSessionDate: latestSession?.sessionDate ?? null,
    personalBests: bests,
    followerCount: followerRows.length,
    followingCount: followingRows.length,
    instagramUrl: athlete.instagramUrl ?? null,
    twitterUrl: athlete.twitterUrl ?? null,
    hudlUrl: athlete.hudlUrl ?? null,
    youtubeUrl: athlete.youtubeUrl ?? null,
    highlightUrl: athlete.highlightUrl ?? null,
    bio: athlete.bio ?? null,
  });
});

// ── Shared helper: build mini-card list from athlete IDs ──────────────────

async function buildMiniCardList(athleteIds: number[]) {
  if (athleteIds.length === 0) return [];

  const [athletes, allUploads] = await Promise.all([
    db.select().from(athletesTable).where(inArray(athletesTable.id, athleteIds)),
    db
      .select({ athleteId: uploadsTable.athleteId, type: uploadsTable.type, status: uploadsTable.status })
      .from(uploadsTable)
      .where(inArray(uploadsTable.athleteId, athleteIds)),
  ]);

  const uploadsByAthlete = new Map<number, { type: string; status: string }[]>();
  for (const u of allUploads) {
    if (!uploadsByAthlete.has(u.athleteId)) uploadsByAthlete.set(u.athleteId, []);
    uploadsByAthlete.get(u.athleteId)!.push(u);
  }

  return athletes.map((a) => ({
    athleteId: a.id,
    name: a.name,
    username: a.username ?? null,
    school: a.school ?? null,
    position: a.position ?? null,
    gradClass: a.gradClass ?? null,
    profilePhotoUrl: a.profilePhotoUrl ?? null,
    verificationTier: computeVerificationTier(uploadsByAthlete.get(a.id) ?? []),
    athleteIQ: null as number | null,
  }));
}

// ── GET /api/athletes/:username/followers ─────────────────────────────────

router.get("/athletes/:username/followers", async (req, res) => {
  const { username } = req.params;
  const rows = await db
    .select({ id: athletesTable.id })
    .from(athletesTable)
    .where(eq(athletesTable.username, username.toLowerCase()))
    .limit(1);

  if (rows.length === 0) return res.status(404).json({ error: "Athlete not found" });
  const athleteId = rows[0].id;

  const follows = await db
    .select({ requesterId: followsTable.requesterId })
    .from(followsTable)
    .where(and(eq(followsTable.addresseeId, athleteId), eq(followsTable.status, "accepted")));

  const followerIds = follows.map((f) => f.requesterId);
  return res.json(await buildMiniCardList(followerIds));
});

// ── GET /api/athletes/:username/following ─────────────────────────────────

router.get("/athletes/:username/following", async (req, res) => {
  const { username } = req.params;
  const rows = await db
    .select({ id: athletesTable.id })
    .from(athletesTable)
    .where(eq(athletesTable.username, username.toLowerCase()))
    .limit(1);

  if (rows.length === 0) return res.status(404).json({ error: "Athlete not found" });
  const athleteId = rows[0].id;

  const follows = await db
    .select({ addresseeId: followsTable.addresseeId })
    .from(followsTable)
    .where(and(eq(followsTable.requesterId, athleteId), eq(followsTable.status, "accepted")));

  const followingIds = follows.map((f) => f.addresseeId);
  return res.json(await buildMiniCardList(followingIds));
});

export default router;
