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

function toDateString(value: unknown): string {
  // Zod coerces date strings to JS Date objects — convert back to YYYY-MM-DD
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value);
}

function rowToSession(row: typeof sessionsTable.$inferSelect) {
  const m = (row.metrics ?? {}) as Record<string, number | null>;
  return {
    id: row.id,
    date: row.sessionDate,
    sessionType: row.sessionType ?? null,
    source: row.source ?? null,
    surface: row.surface ?? null,
    notes: row.notes ?? null,
    metrics: {
      forty: m.forty ?? null,
      tenYdSplit: m.tenYdSplit ?? null,
      fly10: m.fly10 ?? null,
      fly20: m.fly20 ?? null,
      vertical: m.vertical ?? null,
      broadJump: m.broadJump ?? null,
      shuttle: m.shuttle ?? null,
      lDrill: m.lDrill ?? null,
      benchPress: m.benchPress ?? null,
      powerClean: m.powerClean ?? null,
      squat: m.squat ?? null,
      deadlift: m.deadlift ?? null,
      weight: m.weight ?? null,
      height: m.height ?? null,
    },
  };
}

router.get("/sessions", async (req, res) => {
  try {
    const rows = await db
      .select()
      .from(sessionsTable)
      .where(eq(sessionsTable.userId, req.userId))
      .orderBy(sessionsTable.sessionDate);

    const parsed = GetSessionsResponse.safeParse(rows.map(rowToSession));
    if (!parsed.success) {
      req.log.error({ error: parsed.error }, "GetSessionsResponse parse failed");
      return res.status(500).json({ error: "Internal server error" });
    }
    return res.json(parsed.data);
  } catch (err) {
    req.log.error({ err }, "GET /sessions failed");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/sessions", async (req, res) => {
  try {
    const bodyResult = CreateSessionBody.safeParse(req.body);
    if (!bodyResult.success) {
      req.log.warn({ error: bodyResult.error }, "CreateSessionBody validation failed");
      return res.status(400).json({ error: "Invalid request body", details: bodyResult.error.issues });
    }

    const { date, notes, metrics, sessionType, source, surface } = bodyResult.data;
    const sessionDate = toDateString(date);

    const inserted = await db
      .insert(sessionsTable)
      .values({
        userId: req.userId,
        sessionDate,
        sessionType: sessionType ?? null,
        source: source ?? null,
        surface: surface ?? null,
        notes: notes ?? null,
        metrics: metrics ?? null,
      })
      .returning();

    return res.status(201).json(rowToSession(inserted[0]));
  } catch (err) {
    req.log.error({ err }, "POST /sessions failed");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/sessions/:id", async (req, res) => {
  try {
    const paramsResult = DeleteSessionParams.safeParse({ id: Number(req.params.id) });
    if (!paramsResult.success) {
      return res.status(400).json({ error: "Invalid session id" });
    }

    const bodyResult = CreateSessionBody.safeParse(req.body);
    if (!bodyResult.success) {
      req.log.warn({ error: bodyResult.error }, "UpdateSession body validation failed");
      return res.status(400).json({ error: "Invalid request body", details: bodyResult.error.issues });
    }

    const { date, notes, metrics, sessionType, source, surface } = bodyResult.data;
    const sessionDate = toDateString(date);

    const updated = await db
      .update(sessionsTable)
      .set({ sessionDate, sessionType: sessionType ?? null, source: source ?? null, surface: surface ?? null, notes: notes ?? null, metrics: metrics ?? null })
      .where(
        and(
          eq(sessionsTable.id, paramsResult.data.id),
          eq(sessionsTable.userId, req.userId),
        ),
      )
      .returning();

    if (updated.length === 0) {
      return res.status(404).json({ error: "Session not found" });
    }

    return res.json(rowToSession(updated[0]));
  } catch (err) {
    req.log.error({ err }, "PUT /sessions/:id failed");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/sessions/:id", async (req, res) => {
  try {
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
  } catch (err) {
    req.log.error({ err }, "DELETE /sessions/:id failed");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
