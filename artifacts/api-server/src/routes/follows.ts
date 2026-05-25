/**
 * Follow routes — Instagram-style one-way follows.
 *
 * Data model: one row per DIRECTIONAL relationship.
 *   requester_id = who is following · addressee_id = who is being followed
 *   status: 'pending' | 'accepted'
 *
 * "Following" = accepted rows where I am requester (I follow them)
 * "Followers"  = accepted rows where I am addressee (they follow me)
 * "Requests"   = pending rows where I am addressee (they want to follow me)
 *
 * IMPORTANT: Two independent rows can exist for a pair (A→B and B→A).
 */

import { Router } from "express";
import { and, or, eq, inArray, desc, isNull } from "drizzle-orm";
import {
  db,
  athletesTable,
  sessionsTable,
  followsTable,
  uploadsTable,
  notificationsTable,
} from "@workspace/db";
import { computeVerificationTier } from "../lib/verification";
import { computeAthleteIQ } from "../lib/scoring";

const router = Router();

// ── Helpers ──────────────────────────────────────────────────────────────

/**
 * Get OR create the local athlete row for an authenticated user.
 * Follows the same logic as athlete.ts: check existing → claim unclaimed → create new.
 * Using this instead of getOrCreateAthlete(find-only) means follow routes work
 * even if the user has never visited GET /athlete (the dashboard).
 */
async function getOrCreateAthlete(userId: string) {
  const existing = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, userId))
    .limit(1);
  if (existing.length > 0) return existing[0];

  // Claim any unclaimed legacy row (userId = '' OR null) — never claim demo_seed_* rows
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
    return adopted[0];
  }

  const created = await db
    .insert(athletesTable)
    .values({ userId, name: "Athlete", school: null, position: null, gradClass: null, age: null, verified: false })
    .returning();
  return created[0];
}

const SCORED_KEYS = [
  "forty", "tenYdSplit", "fly10", "fly20",
  "vertical", "broadJump", "shuttle", "lDrill",
  "benchPress", "powerClean", "squat", "deadlift",
] as const;
const LOWER_IS_BETTER = new Set(["forty", "tenYdSplit", "fly10", "fly20", "shuttle", "lDrill"]);

function computeBests(sessions: { metrics: unknown }[]) {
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
  return bests;
}

async function buildEntryList(
  athleteIds: number[],
  statusMap: Map<number, string>,
) {
  if (athleteIds.length === 0) return [];

  const athletes = await db
    .select()
    .from(athletesTable)
    .where(inArray(athletesTable.id, athleteIds));

  if (athletes.length === 0) return [];

  const allUploads = await db
    .select({ athleteId: uploadsTable.athleteId, type: uploadsTable.type, status: uploadsTable.status })
    .from(uploadsTable)
    .where(inArray(uploadsTable.athleteId, athleteIds));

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
    status: statusMap.get(a.id) ?? "friends",
  }));
}

// ── GET /follows/status/:athleteId ───────────────────────────────────────

router.get("/follows/status/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  req.log.info({ userId: req.userId, targetId }, "follows/status: start");

  if (isNaN(targetId)) {
    req.log.warn({ raw: req.params.athleteId }, "follows/status: invalid athleteId");
    return res.status(400).json({ error: "Invalid athleteId" });
  }

  const me = await getOrCreateAthlete(req.userId);
  req.log.info({ me: me ? { id: me.id, name: me.name } : null }, "follows/status: resolved me");

  if (!me || me.id === targetId) return res.json({ status: "none", followId: null });

  const myFollow = await db
    .select()
    .from(followsTable)
    .where(and(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, targetId)))
    .limit(1);

  req.log.info({ myFollow }, "follows/status: outgoing follow lookup");

  if (myFollow.length > 0) {
    const f = myFollow[0];
    return res.json({
      status: f.status === "accepted" ? "friends" : "pending_sent",
      followId: f.id,
    });
  }

  const theirPending = await db
    .select()
    .from(followsTable)
    .where(
      and(
        eq(followsTable.requesterId, targetId),
        eq(followsTable.addresseeId, me.id),
        eq(followsTable.status, "pending"),
      ),
    )
    .limit(1);

  req.log.info({ theirPending }, "follows/status: incoming pending lookup");

  if (theirPending.length > 0) {
    return res.json({ status: "pending_received", followId: theirPending[0].id });
  }

  return res.json({ status: "none", followId: null });
});

// ── POST /follows/:athleteId ─────────────────────────────────────────────

router.post("/follows/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  req.log.info({ userId: req.userId, targetId, rawParam: req.params.athleteId }, "follows/post: start");

  if (isNaN(targetId)) {
    req.log.warn({ raw: req.params.athleteId }, "follows/post: invalid athleteId — NaN");
    return res.status(400).json({ error: "Invalid athleteId" });
  }

  const me = await getOrCreateAthlete(req.userId);
  req.log.info({ me: me ? { id: me.id, name: me.name, userId: me.userId } : null }, "follows/post: resolved me");

  if (!me) {
    req.log.error({ userId: req.userId }, "follows/post: no local athlete row for this userId — user must visit GET /athlete first");
    return res.status(400).json({ error: "No athlete profile found. Visit your profile page first." });
  }

  if (me.id === targetId) {
    req.log.warn({ meId: me.id }, "follows/post: attempted self-follow");
    return res.status(400).json({ error: "Cannot follow yourself" });
  }

  // Verify target athlete exists and fetch their visibility setting
  const target = await db
    .select({ id: athletesTable.id, name: athletesTable.name, profileVisibility: athletesTable.profileVisibility })
    .from(athletesTable)
    .where(eq(athletesTable.id, targetId))
    .limit(1);
  req.log.info({ target }, "follows/post: target athlete lookup");

  if (target.length === 0) {
    req.log.error({ targetId }, "follows/post: target athlete does not exist in local DB");
    return res.status(404).json({ error: "Target athlete not found" });
  }

  const isPublicProfile = (target[0].profileVisibility ?? "public") === "public";
  req.log.info({ targetId, isPublicProfile, profileVisibility: target[0].profileVisibility }, "follows/post: target visibility");

  // Check if MY outgoing follow already exists
  const existing = await db
    .select()
    .from(followsTable)
    .where(and(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, targetId)))
    .limit(1);

  req.log.info({ existing }, "follows/post: existing outgoing follow check");

  if (existing.length > 0) {
    const f = existing[0];
    req.log.info({ followId: f.id, status: f.status }, "follows/post: duplicate — returning existing status");
    return res.json({ status: f.status === "accepted" ? "friends" : "pending_sent" });
  }

  if (isPublicProfile) {
    // ── Public account: instant follow — no approval needed ────────────────
    const inserted = await db.insert(followsTable).values({
      requesterId: me.id,
      addresseeId: targetId,
      status: "accepted",
    }).returning();
    req.log.info({ inserted }, "follows/post: public — follow row inserted as accepted");

    try {
      const notif = await db.insert(notificationsTable).values({
        userId: targetId,
        actorId: me.id,
        type: "new_follower",
      }).returning();
      req.log.info({ notif }, "follows/post: new_follower notification created");
    } catch (err) {
      req.log.warn({ targetId, actorId: me.id, err }, "follows/post: failed to create new_follower notification");
    }

    req.log.info({ requesterId: me.id, addresseeId: targetId }, "follows/post: SUCCESS — public instant follow");
    return res.status(201).json({ status: "friends" });
  } else {
    // ── Private account: pending request — must be approved ────────────────
    const inserted = await db.insert(followsTable).values({
      requesterId: me.id,
      addresseeId: targetId,
      status: "pending",
    }).returning();
    req.log.info({ inserted }, "follows/post: private — follow row inserted as pending");

    try {
      const notif = await db.insert(notificationsTable).values({
        userId: targetId,
        actorId: me.id,
        type: "follow_request",
      }).returning();
      req.log.info({ notif }, "follows/post: follow_request notification created");
    } catch (err) {
      req.log.warn({ targetId, actorId: me.id, err }, "follows/post: failed to create follow_request notification");
    }

    req.log.info({ requesterId: me.id, addresseeId: targetId, insertedId: inserted[0]?.id }, "follows/post: SUCCESS — private follow request sent");
    return res.status(201).json({ status: "pending_sent" });
  }
});

// ── PUT /follows/:athleteId/accept ───────────────────────────────────────

router.put("/follows/:athleteId/accept", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  req.log.info({ userId: req.userId, targetId }, "follows/accept: start");

  if (isNaN(targetId)) {
    req.log.warn({ raw: req.params.athleteId }, "follows/accept: invalid athleteId");
    return res.status(400).json({ error: "Invalid athleteId" });
  }

  const me = await getOrCreateAthlete(req.userId);
  req.log.info({ me: me ? { id: me.id, name: me.name } : null }, "follows/accept: resolved me");

  if (!me) {
    req.log.error({ userId: req.userId }, "follows/accept: no local athlete row");
    return res.status(400).json({ error: "No athlete profile found" });
  }

  // Find the pending follow request FROM targetId TO me
  const rows = await db
    .select()
    .from(followsTable)
    .where(
      and(
        eq(followsTable.requesterId, targetId),
        eq(followsTable.addresseeId, me.id),
        eq(followsTable.status, "pending"),
      ),
    )
    .limit(1);

  req.log.info({ rows, query: { requesterId: targetId, addresseeId: me.id, status: "pending" } }, "follows/accept: pending row lookup");

  if (rows.length === 0) {
    req.log.warn({ targetId, meId: me.id }, "follows/accept: no pending follow request found — it may already be accepted or never existed");
    return res.status(404).json({ error: "Follow request not found" });
  }

  const updated = await db
    .update(followsTable)
    .set({ status: "accepted" })
    .where(eq(followsTable.id, rows[0].id))
    .returning();

  req.log.info({ updated }, "follows/accept: row updated to accepted");

  // Notify the requester
  try {
    const notif = await db.insert(notificationsTable).values({
      userId: targetId,
      actorId: me.id,
      type: "follow_accepted",
    }).returning();
    req.log.info({ notif }, "follows/accept: follow_accepted notification created");
  } catch (err) {
    req.log.warn({ userId: targetId, actorId: me.id, err }, "follows/accept: failed to create notification");
  }

  req.log.info({ acceptorId: me.id, requesterId: targetId }, "follows/accept: SUCCESS");
  return res.json({ status: "friends" });
});

// ── DELETE /follows/:athleteId ───────────────────────────────────────────

router.delete("/follows/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  req.log.info({ userId: req.userId, targetId }, "follows/delete: start");

  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getOrCreateAthlete(req.userId);
  req.log.info({ me: me ? { id: me.id } : null }, "follows/delete: resolved me");

  if (!me) {
    req.log.error({ userId: req.userId }, "follows/delete: no local athlete row");
    return res.status(400).json({ error: "No athlete profile found" });
  }

  const deleted = await db.delete(followsTable).where(
    or(
      and(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, targetId)),
      and(
        eq(followsTable.requesterId, targetId),
        eq(followsTable.addresseeId, me.id),
        eq(followsTable.status, "pending"),
      ),
    ),
  ).returning();

  req.log.info({ deleted, meId: me.id, targetId }, "follows/delete: rows removed");
  return res.json({ status: "none" });
});

// ── GET /follows/following ───────────────────────────────────────────────

router.get("/follows/following", async (req, res) => {
  const me = await getOrCreateAthlete(req.userId);
  req.log.info({ userId: req.userId, me: me ? { id: me.id, name: me.name } : null }, "follows/following: resolved me");

  if (!me) return res.json([]);

  const rows = await db
    .select()
    .from(followsTable)
    .where(eq(followsTable.requesterId, me.id))
    .orderBy(desc(followsTable.createdAt));

  req.log.info({ count: rows.length, rows }, "follows/following: rows found");

  const addresseeIds = rows.map((f) => f.addresseeId);
  const statusMap = new Map<number, string>(
    rows.map((f) => [f.addresseeId, f.status === "accepted" ? "friends" : "pending_sent"]),
  );
  const result = await buildEntryList(addresseeIds, statusMap);
  req.log.info({ result }, "follows/following: returning");
  return res.json(result);
});

// ── GET /follows/followers ───────────────────────────────────────────────

router.get("/follows/followers", async (req, res) => {
  const me = await getOrCreateAthlete(req.userId);
  req.log.info({ userId: req.userId, me: me ? { id: me.id, name: me.name } : null }, "follows/followers: resolved me");

  if (!me) return res.json([]);

  const rows = await db
    .select()
    .from(followsTable)
    .where(and(eq(followsTable.addresseeId, me.id), eq(followsTable.status, "accepted")))
    .orderBy(desc(followsTable.createdAt));

  req.log.info({ count: rows.length, rows }, "follows/followers: rows found");

  const requesterIds = rows.map((f) => f.requesterId);
  const statusMap = new Map<number, string>(requesterIds.map((id) => [id, "friends"]));
  const result = await buildEntryList(requesterIds, statusMap);
  req.log.info({ result }, "follows/followers: returning");
  return res.json(result);
});

// ── GET /follows/incoming ────────────────────────────────────────────────

router.get("/follows/incoming", async (req, res) => {
  const me = await getOrCreateAthlete(req.userId);
  req.log.info({ userId: req.userId, me: me ? { id: me.id, name: me.name } : null }, "follows/incoming: resolved me");

  if (!me) {
    req.log.warn({ userId: req.userId }, "follows/incoming: no athlete row — user needs to visit GET /athlete");
    return res.json([]);
  }

  const rows = await db
    .select()
    .from(followsTable)
    .where(and(eq(followsTable.addresseeId, me.id), eq(followsTable.status, "pending")))
    .orderBy(desc(followsTable.createdAt));

  req.log.info({ meId: me.id, count: rows.length, rows }, "follows/incoming: pending rows found");

  const requesterIds = rows.map((f) => f.requesterId);
  const statusMap = new Map<number, string>(requesterIds.map((id) => [id, "pending_received"]));
  const result = await buildEntryList(requesterIds, statusMap);
  req.log.info({ result }, "follows/incoming: returning");
  return res.json(result);
});

// ── GET /follows/friends ─────────────────────────────────────────────────

router.get("/follows/friends", async (req, res) => {
  const me = await getOrCreateAthlete(req.userId);
  if (!me) return res.json([]);

  const rows = await db
    .select()
    .from(followsTable)
    .where(and(eq(followsTable.requesterId, me.id), eq(followsTable.status, "accepted")));

  const friendIds = rows.map((f) => f.addresseeId);
  const statusMap = new Map<number, string>(friendIds.map((id) => [id, "friends"]));
  return res.json(await buildEntryList(friendIds, statusMap));
});

// ── GET /follows/compare/:athleteId ─────────────────────────────────────

router.get("/follows/compare/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getOrCreateAthlete(req.userId);
  if (!me) return res.status(400).json({ error: "No athlete profile found" });

  const myFollow = await db
    .select()
    .from(followsTable)
    .where(
      and(
        eq(followsTable.requesterId, me.id),
        eq(followsTable.addresseeId, targetId),
        eq(followsTable.status, "accepted"),
      ),
    )
    .limit(1);

  if (myFollow.length === 0) return res.status(403).json({ error: "Not following this athlete" });

  const targetRows = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.id, targetId))
    .limit(1);

  if (targetRows.length === 0) return res.status(404).json({ error: "Athlete not found" });
  const target = targetRows[0];

  const [mySessions, theirSessions] = await Promise.all([
    db.select().from(sessionsTable).where(eq(sessionsTable.userId, me.userId ?? "")),
    db.select().from(sessionsTable).where(eq(sessionsTable.userId, target.userId ?? "")),
  ]);

  const myBests = computeBests(mySessions);
  const theirBests = computeBests(theirSessions);

  return res.json({
    myBests,
    theirBests,
    theirName: target.name,
    myAthleteIQ: computeAthleteIQ(myBests, me.position),
    theirAthleteIQ: computeAthleteIQ(theirBests, target.position),
  });
});

export default router;
