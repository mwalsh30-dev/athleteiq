import { Router } from "express";
import { eq, and } from "drizzle-orm";
import { db, sessionsTable } from "@workspace/db";
import {
  GetSessionsResponse,
  CreateSessionBody,
  DeleteSessionParams,
  DeleteSessionResponse,
} from "@workspace/api-zod";

const router = Router();

function rowToSession(row: typeof sessionsTable.$inferSelect) {
  const m = (row.metrics ?? {}) as Record<string, number | null>;
  return {
    id: row.id,
    date: row.sessionDate,
    notes: row.notes ?? null,
    metrics: {
      forty: m.forty ?? null,
      vertical: m.vertical ?? null,
      shuttle: m.shuttle ?? null,
      broadJump: m.broadJump ?? null,
      powerClean: m.powerClean ?? null,
      squat: m.squat ?? null,
      deadlift: m.deadlift ?? null,
      weight: m.weight ?? null,
      height: m.height ?? null,
    },
  };
}

router.get("/sessions", async (req, res) => {
  const rows = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.userId, req.userId))
    .orderBy(sessionsTable.sessionDate);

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

  const { date, notes, metrics } = bodyResult.data;

  const inserted = await db
    .insert(sessionsTable)
    .values({
      userId: req.userId,
      sessionDate: String(date),
      notes: notes ?? null,
      metrics: metrics ?? null,
    })
    .returning();

  return res.status(201).json(rowToSession(inserted[0]));
});

router.delete("/sessions/:id", async (req, res) => {
  const paramsResult = DeleteSessionParams.safeParse({ id: Number(req.params.id) });
  if (!paramsResult.success) {
    return res.status(400).json({ error: "Invalid session id" });
  }

  const deleted = await db
    .delete(sessionsTable)
    .where(
      and(
        eq(sessionsTable.id, paramsResult.data.id),
        eq(sessionsTable.userId, req.userId),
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
