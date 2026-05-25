/**
 * Debug route — development only.
 * GET /api/debug/social — dumps full social state for the current user.
 * Requires auth (so we can see their exact athlete row + follow state).
 */

import { Router } from "express";
import { and, or, eq, desc } from "drizzle-orm";
import { db, athletesTable, followsTable, notificationsTable } from "@workspace/db";

const router = Router();

router.get("/debug/social", async (req, res) => {
  const userId = req.userId;

  req.log.info({ userId }, "debug/social: start");

  // 1. My athlete row
  const myAthleteRows = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, userId))
    .limit(1);
  const me = myAthleteRows[0] ?? null;

  req.log.info({ me }, "debug/social: my athlete row");

  // 2. All athletes
  const allAthletes = await db
    .select({ id: athletesTable.id, name: athletesTable.name, userId: athletesTable.userId, username: athletesTable.username })
    .from(athletesTable);

  req.log.info({ allAthletes }, "debug/social: all athletes");

  // 3. All follow rows involving me (if athlete found)
  let myFollows: unknown[] = [];
  let myNotifications: unknown[] = [];

  if (me) {
    myFollows = await db
      .select()
      .from(followsTable)
      .where(
        or(
          eq(followsTable.requesterId, me.id),
          eq(followsTable.addresseeId, me.id),
        ),
      )
      .orderBy(desc(followsTable.createdAt));

    myNotifications = await db
      .select()
      .from(notificationsTable)
      .where(eq(notificationsTable.userId, me.id))
      .orderBy(desc(notificationsTable.createdAt));
  }

  req.log.info({ myFollows, myNotifications }, "debug/social: follows + notifications");

  return res.json({
    userId,
    myAthlete: me,
    allAthletes,
    myFollows,
    myNotifications,
    diagnosis: me
      ? `Athlete row found (id=${me.id}). Follow system should work.`
      : `NO athlete row for userId="${userId}". Visit GET /athlete to create one. This is why follow requests fail with 400.`,
  });
});

export default router;
