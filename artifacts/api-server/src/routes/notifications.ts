/**
 * Notifications routes — all authenticated.
 *
 * Types: follow_request | follow_accepted
 *
 * GET  /notifications/unread-count  — { count: number }
 * GET  /notifications               — NotificationEntry[]
 * PUT  /notifications/read-all      — mark all read
 */

import { Router } from "express";
import { and, eq, inArray, desc } from "drizzle-orm";
import { db, athletesTable, notificationsTable } from "@workspace/db";

const router = Router();

async function getMyAthlete(userId: string) {
  const rows = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, userId))
    .limit(1);
  return rows[0] ?? null;
}

// ── GET /notifications/unread-count ──────────────────────────────────────

router.get("/notifications/unread-count", async (req, res) => {
  const me = await getMyAthlete(req.userId);
  if (!me) return res.json({ count: 0 });

  const rows = await db
    .select({ id: notificationsTable.id })
    .from(notificationsTable)
    .where(and(eq(notificationsTable.userId, me.id), eq(notificationsTable.read, false)));

  req.log.info({ userId: me.id, count: rows.length }, "notifications: unread count");
  return res.json({ count: rows.length });
});

// ── GET /notifications ───────────────────────────────────────────────────

router.get("/notifications", async (req, res) => {
  const me = await getMyAthlete(req.userId);
  if (!me) return res.json([]);

  const notifs = await db
    .select()
    .from(notificationsTable)
    .where(eq(notificationsTable.userId, me.id))
    .orderBy(desc(notificationsTable.createdAt))
    .limit(50);

  if (notifs.length === 0) return res.json([]);

  const actorIds = [...new Set(notifs.map((n) => n.actorId))];
  const actors = await db
    .select()
    .from(athletesTable)
    .where(inArray(athletesTable.id, actorIds));

  const actorMap = new Map(actors.map((a) => [a.id, a]));

  const data = notifs.map((n) => {
    const actor = actorMap.get(n.actorId);
    return {
      id: n.id,
      type: n.type,
      actorAthleteId: n.actorId,
      actorName: actor?.name ?? "Athlete",
      actorUsername: actor?.username ?? null,
      actorPhotoUrl: actor?.profilePhotoUrl ?? null,
      read: n.read,
      createdAt: n.createdAt?.toISOString() ?? new Date().toISOString(),
    };
  });

  req.log.info({ userId: me.id, count: data.length }, "notifications: fetched");
  return res.json(data);
});

// ── PUT /notifications/read-all ──────────────────────────────────────────

router.put("/notifications/read-all", async (req, res) => {
  const me = await getMyAthlete(req.userId);
  if (!me) return res.json({ success: true });

  await db
    .update(notificationsTable)
    .set({ read: true })
    .where(eq(notificationsTable.userId, me.id));

  req.log.info({ userId: me.id }, "notifications: marked all read");
  return res.json({ success: true });
});

export default router;
