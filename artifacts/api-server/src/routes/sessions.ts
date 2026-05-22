import { Router } from "express";
import { eq, and } from "drizzle-orm";
import { db, sessionsTable, athletesTable } from "@workspace/db";
import {
  GetSessionsResponse,
  CreateSessionBody,
  DeleteSessionParams,
  DeleteSessionResponse,
} from "@workspace/api-zod";

const router = Router();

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

function rowToSession(row: typeof sessionsTable.$inferSelect) {
  return {
    id: row.id,
    date: row.date,
    notes: row.notes ?? null,
    metrics: {
      forty: row.forty != null ? Number(row.forty) : null,
      vertical: row.vertical != null ? Number(row.vertical) : null,
      shuttle: row.shuttle != null ? Number(row.shuttle) : null,
      broadJump: row.broadJump != null ? Number(row.broadJump) : null,
      powerClean: row.powerClean != null ? Number(row.powerClean) : null,
      squat: row.squat != null ? Number(row.squat) : null,
      deadlift: row.deadlift != null ? Number(row.deadlift) : null,
      weight: row.weight != null ? Number(row.weight) : null,
      height: row.height != null ? Number(row.height) : null,
    },
  };
}

router.get("/sessions", async (req, res) => {
  const athleteId = await getOrCreateAthleteId(req.userId);
  const rows = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.athleteId, athleteId))
    .orderBy(sessionsTable.date);

  const parsed = GetSessionsResponse.safeParse(rows.map(rowToSession));
  if (!parsed.success) {
    return res.status(500).json({ error: "Internal server error" });
  }
  return res.json(parsed.data);
});

router.post("/sessions", async (req, res) => {
  const bodyResult = CreateSessionBody.safeParse(req.body);
  if (!bodyResult.success) {
    return res.status(400).json({ error: "Invalid request body" });
  }

  const athleteId = await getOrCreateAthleteId(req.userId);
  const { date, notes, metrics } = bodyResult.data;

  const inserted = await db
    .insert(sessionsTable)
    .values({
      athleteId,
      date: String(date),
      notes: notes ?? null,
      forty: metrics?.forty != null ? String(metrics.forty) : null,
      vertical: metrics?.vertical != null ? String(metrics.vertical) : null,
      shuttle: metrics?.shuttle != null ? String(metrics.shuttle) : null,
      broadJump: metrics?.broadJump != null ? String(metrics.broadJump) : null,
      powerClean: metrics?.powerClean != null ? String(metrics.powerClean) : null,
      squat: metrics?.squat != null ? String(metrics.squat) : null,
      deadlift: metrics?.deadlift != null ? String(metrics.deadlift) : null,
      weight: metrics?.weight != null ? String(metrics.weight) : null,
      height: metrics?.height != null ? String(metrics.height) : null,
    })
    .returning();

  return res.status(201).json(rowToSession(inserted[0]));
});

router.delete("/sessions/:id", async (req, res) => {
  const paramsResult = DeleteSessionParams.safeParse({ id: Number(req.params.id) });
  if (!paramsResult.success) {
    return res.status(400).json({ error: "Invalid session id" });
  }

  // Only delete sessions belonging to the authenticated user's athlete
  const athleteId = await getOrCreateAthleteId(req.userId);
  const deleted = await db
    .delete(sessionsTable)
    .where(
      and(
        eq(sessionsTable.id, paramsResult.data.id),
        eq(sessionsTable.athleteId, athleteId),
      ),
    )
    .returning();

  if (deleted.length === 0) {
    return res.status(404).json({ error: "Session not found" });
  }

  const parsed = DeleteSessionResponse.safeParse({ success: true });
  return res.json(parsed.data);
});

export default router;
