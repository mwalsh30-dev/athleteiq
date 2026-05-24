/**
 * Follow routes — Instagram-style one-way follows.
 *
 * Data model: one row per DIRECTIONAL relationship.
 *   requester_id = who is following · addressee_id = who is being followed
 *   status: 'pending' | 'accepted'
 *
 * "Following" = accepted rows where I am requester (I follow them)
 * "Followers" = accepted rows where I am addressee (they follow me)
 * "Requests"  = pending rows where I am addressee (they want to follow me)
 *
 * IMPORTANT: Two independent rows can exist for a pair (A→B and B→A).
 * This enables true one-way follows — A following B does NOT mean B follows A.
 */

import { Router } from "express";
import { and, or, eq, inArray, desc } from "drizzle-orm";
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

async function getMyAthlete(userId: string) {
  const rows = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, userId))
    .limit(1);
  return rows[0] ?? null;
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
// Returns MY relationship status toward this athlete (outgoing follow direction).

router.get("/follows/status/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getMyAthlete(req.userId);
  if (!me || me.id === targetId) return res.json({ status: "none", followId: null });

  // Check my outgoing follow first
  const myFollow = await db
    .select()
    .from(followsTable)
    .where(and(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, targetId)))
    .limit(1);

  if (myFollow.length > 0) {
    const f = myFollow[0];
    return res.json({
      status: f.status === "accepted" ? "friends" : "pending_sent",
      followId: f.id,
    });
  }

  // Check if they sent me a pending request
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

  if (theirPending.length > 0) {
    return res.json({ status: "pending_received", followId: theirPending[0].id });
  }

  return res.json({ status: "none", followId: null });
});

// ── POST /follows/:athleteId ─────────────────────────────────────────────
// Send a one-way follow request. Creates an independent directional row.

router.post("/follows/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getMyAthlete(req.userId);
  if (!me) return res.status(400).json({ error: "No athlete profile found" });
  if (me.id === targetId) return res.status(400).json({ error: "Cannot follow yourself" });

  // Check if MY outgoing follow already exists (do not create duplicates)
  const existing = await db
    .select()
    .from(followsTable)
    .where(and(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, targetId)))
    .limit(1);

  if (existing.length > 0) {
    const f = existing[0];
    return res.json({ status: f.status === "accepted" ? "friends" : "pending_sent" });
  }

  // Insert new directional follow request
  await db.insert(followsTable).values({
    requesterId: me.id,
    addresseeId: targetId,
    status: "pending",
  });

  // Notify the target athlete about the new follow request
  try {
    await db.insert(notificationsTable).values({
      userId: targetId,
      actorId: me.id,
      type: "follow_request",
    });
  } catch {
    req.log.warn({ targetId, actorId: me.id }, "follows: failed to create follow_request notification");
  }

  req.log.info({ requesterId: me.id, addresseeId: targetId }, "follows: follow request sent");
  return res.status(201).json({ status: "pending_sent" });
});

// ── PUT /follows/:athleteId/accept ───────────────────────────────────────
// Accept an incoming pending follow request from targetId.

router.put("/follows/:athleteId/accept", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getMyAthlete(req.userId);
  if (!me) return res.status(400).json({ error: "No athlete profile found" });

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

  if (rows.length === 0) return res.status(404).json({ error: "Follow request not found" });

  await db.update(followsTable).set({ status: "accepted" }).where(eq(followsTable.id, rows[0].id));

  // Notify the requester that their follow was accepted
  try {
    await db.insert(notificationsTable).values({
      userId: targetId,
      actorId: me.id,
      type: "follow_accepted",
    });
  } catch {
    req.log.warn({ userId: targetId, actorId: me.id }, "follows: failed to create follow_accepted notification");
  }

  req.log.info({ acceptorId: me.id, requesterId: targetId }, "follows: follow request accepted");
  return res.json({ status: "friends" });
});

// ── DELETE /follows/:athleteId ───────────────────────────────────────────
// Unfollow / cancel my pending request / decline their pending request.
// Does NOT remove the other person's independent follow of me if it's accepted.

router.delete("/follows/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getMyAthlete(req.userId);
  if (!me) return res.status(400).json({ error: "No athlete profile found" });

  await db.delete(followsTable).where(
    or(
      // My outgoing follow (unfollow or cancel pending request)
      and(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, targetId)),
      // Their pending request to me (decline) — only if still pending
      and(
        eq(followsTable.requesterId, targetId),
        eq(followsTable.addresseeId, me.id),
        eq(followsTable.status, "pending"),
      ),
    ),
  );

  return res.json({ status: "none" });
});

// ── GET /follows/following ───────────────────────────────────────────────
// Athletes I follow (outgoing direction) — both pending and accepted.

router.get("/follows/following", async (req, res) => {
  const me = await getMyAthlete(req.userId);
  if (!me) return res.json([]);

  const rows = await db
    .select()
    .from(followsTable)
    .where(eq(followsTable.requesterId, me.id))
    .orderBy(desc(followsTable.createdAt));

  const addresseeIds = rows.map((f) => f.addresseeId);
  const statusMap = new Map<number, string>(
    rows.map((f) => [f.addresseeId, f.status === "accepted" ? "friends" : "pending_sent"]),
  );
  return res.json(await buildEntryList(addresseeIds, statusMap));
});

// ── GET /follows/followers ───────────────────────────────────────────────
// Athletes who follow me (accepted only — they've been accepted or I accepted them).

router.get("/follows/followers", async (req, res) => {
  const me = await getMyAthlete(req.userId);
  if (!me) return res.json([]);

  const rows = await db
    .select()
    .from(followsTable)
    .where(and(eq(followsTable.addresseeId, me.id), eq(followsTable.status, "accepted")))
    .orderBy(desc(followsTable.createdAt));

  const requesterIds = rows.map((f) => f.requesterId);
  const statusMap = new Map<number, string>(requesterIds.map((id) => [id, "friends"]));
  return res.json(await buildEntryList(requesterIds, statusMap));
});

// ── GET /follows/incoming ────────────────────────────────────────────────
// Pending follow requests addressed to me.

router.get("/follows/incoming", async (req, res) => {
  const me = await getMyAthlete(req.userId);
  if (!me) return res.json([]);

  const rows = await db
    .select()
    .from(followsTable)
    .where(and(eq(followsTable.addresseeId, me.id), eq(followsTable.status, "pending")))
    .orderBy(desc(followsTable.createdAt));

  const requesterIds = rows.map((f) => f.requesterId);
  const statusMap = new Map<number, string>(requesterIds.map((id) => [id, "pending_received"]));
  return res.json(await buildEntryList(requesterIds, statusMap));
});

// ── GET /follows/friends ─────────────────────────────────────────────────
// Athletes I follow (accepted). Used internally for the compare gate.

router.get("/follows/friends", async (req, res) => {
  const me = await getMyAthlete(req.userId);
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
// Side-by-side performance comparison. Gate: I must follow them (accepted).

router.get("/follows/compare/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getMyAthlete(req.userId);
  if (!me) return res.status(400).json({ error: "No athlete profile found" });

  // Gate: I must follow them (accepted)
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
