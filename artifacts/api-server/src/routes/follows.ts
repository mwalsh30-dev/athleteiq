/**
 * Friend / follow routes — all authenticated.
 *
 * Data model: one row per athlete pair.
 *   requester_id = who initiated · addressee_id = who received
 *   status: 'pending' | 'accepted'
 *
 * "Friends"   = status='accepted' (mutual by definition)
 * "Following" = rows where I am requester
 * "Followers" = accepted rows where I am addressee
 * "Requests"  = pending rows where I am addressee
 */

import { Router } from "express";
import { and, or, eq, inArray } from "drizzle-orm";
import {
  db,
  athletesTable,
  sessionsTable,
  followsTable,
  uploadsTable,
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

router.get("/follows/status/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getMyAthlete(req.userId);
  if (!me || me.id === targetId) return res.json({ status: "none", followId: null });

  const rows = await db
    .select()
    .from(followsTable)
    .where(
      or(
        and(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, targetId)),
        and(eq(followsTable.requesterId, targetId), eq(followsTable.addresseeId, me.id)),
      ),
    )
    .limit(1);

  if (rows.length === 0) return res.json({ status: "none", followId: null });

  const f = rows[0];
  if (f.status === "accepted") return res.json({ status: "friends", followId: f.id });
  if (f.requesterId === me.id) return res.json({ status: "pending_sent", followId: f.id });
  return res.json({ status: "pending_received", followId: f.id });
});

// ── POST /follows/:athleteId ─────────────────────────────────────────────

router.post("/follows/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getMyAthlete(req.userId);
  if (!me) return res.status(400).json({ error: "No athlete profile found" });
  if (me.id === targetId) return res.status(400).json({ error: "Cannot follow yourself" });

  const existing = await db
    .select()
    .from(followsTable)
    .where(
      or(
        and(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, targetId)),
        and(eq(followsTable.requesterId, targetId), eq(followsTable.addresseeId, me.id)),
      ),
    )
    .limit(1);

  if (existing.length > 0) {
    const f = existing[0];
    if (f.status === "accepted") return res.json({ status: "friends" });
    if (f.requesterId === targetId) {
      // They already sent to me — auto-accept since I'm following back
      await db.update(followsTable).set({ status: "accepted" }).where(eq(followsTable.id, f.id));
      return res.json({ status: "friends" });
    }
    return res.json({ status: "pending_sent" });
  }

  await db.insert(followsTable).values({
    requesterId: me.id,
    addresseeId: targetId,
    status: "pending",
  });

  return res.status(201).json({ status: "pending_sent" });
});

// ── PUT /follows/:athleteId/accept ───────────────────────────────────────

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

  if (rows.length === 0) return res.status(404).json({ error: "Friend request not found" });

  await db.update(followsTable).set({ status: "accepted" }).where(eq(followsTable.id, rows[0].id));
  return res.json({ status: "friends" });
});

// ── DELETE /follows/:athleteId ───────────────────────────────────────────

router.delete("/follows/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getMyAthlete(req.userId);
  if (!me) return res.status(400).json({ error: "No athlete profile found" });

  await db.delete(followsTable).where(
    or(
      and(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, targetId)),
      and(eq(followsTable.requesterId, targetId), eq(followsTable.addresseeId, me.id)),
    ),
  );

  return res.json({ status: "none" });
});

// ── GET /follows/friends ─────────────────────────────────────────────────

router.get("/follows/friends", async (req, res) => {
  const me = await getMyAthlete(req.userId);
  if (!me) return res.json([]);

  const rows = await db
    .select()
    .from(followsTable)
    .where(
      and(
        or(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, me.id)),
        eq(followsTable.status, "accepted"),
      ),
    );

  const friendIds = rows.map((f) => (f.requesterId === me.id ? f.addresseeId : f.requesterId));
  const statusMap = new Map<number, string>(friendIds.map((id) => [id, "friends"]));
  return res.json(await buildEntryList(friendIds, statusMap));
});

// ── GET /follows/incoming ────────────────────────────────────────────────

router.get("/follows/incoming", async (req, res) => {
  const me = await getMyAthlete(req.userId);
  if (!me) return res.json([]);

  const rows = await db
    .select()
    .from(followsTable)
    .where(
      and(eq(followsTable.addresseeId, me.id), eq(followsTable.status, "pending")),
    );

  const requesterIds = rows.map((f) => f.requesterId);
  const statusMap = new Map<number, string>(requesterIds.map((id) => [id, "pending_received"]));
  return res.json(await buildEntryList(requesterIds, statusMap));
});

// ── GET /follows/following ───────────────────────────────────────────────

router.get("/follows/following", async (req, res) => {
  const me = await getMyAthlete(req.userId);
  if (!me) return res.json([]);

  const rows = await db
    .select()
    .from(followsTable)
    .where(eq(followsTable.requesterId, me.id));

  const addresseeIds = rows.map((f) => f.addresseeId);
  const statusMap = new Map<number, string>(
    rows.map((f) => [f.addresseeId, f.status === "accepted" ? "friends" : "pending_sent"]),
  );
  return res.json(await buildEntryList(addresseeIds, statusMap));
});

// ── GET /follows/followers ───────────────────────────────────────────────

router.get("/follows/followers", async (req, res) => {
  const me = await getMyAthlete(req.userId);
  if (!me) return res.json([]);

  const rows = await db
    .select()
    .from(followsTable)
    .where(
      and(eq(followsTable.addresseeId, me.id), eq(followsTable.status, "accepted")),
    );

  const requesterIds = rows.map((f) => f.requesterId);
  const statusMap = new Map<number, string>(requesterIds.map((id) => [id, "friends"]));
  return res.json(await buildEntryList(requesterIds, statusMap));
});

// ── GET /follows/compare/:athleteId ─────────────────────────────────────

router.get("/follows/compare/:athleteId", async (req, res) => {
  const targetId = parseInt(req.params.athleteId, 10);
  if (isNaN(targetId)) return res.status(400).json({ error: "Invalid athleteId" });

  const me = await getMyAthlete(req.userId);
  if (!me) return res.status(400).json({ error: "No athlete profile found" });

  // Gate: must be friends
  const friendRows = await db
    .select()
    .from(followsTable)
    .where(
      and(
        or(
          and(eq(followsTable.requesterId, me.id), eq(followsTable.addresseeId, targetId)),
          and(eq(followsTable.requesterId, targetId), eq(followsTable.addresseeId, me.id)),
        ),
        eq(followsTable.status, "accepted"),
      ),
    )
    .limit(1);

  if (friendRows.length === 0) return res.status(403).json({ error: "Not friends" });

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
