import { Router } from "express";
import { eq, or, desc, isNull, inArray } from "drizzle-orm";
import { db, athletesTable, sessionsTable, uploadsTable } from "@workspace/db";
import { GetRankingsResponse } from "@workspace/api-zod";
import { computeVerificationTier } from "../lib/verification";
import { computeAthleteIQ } from "../lib/scoring";

const router = Router();

router.get("/rankings", async (req, res) => {
  try {
    // ── 1. Resolve current user's athlete row ────────────────────────────
    let myAthleteId: number | null = null;

    let meRows = await db
      .select()
      .from(athletesTable)
      .where(eq(athletesTable.userId, req.userId))
      .limit(1);

    if (meRows.length === 0) {
      // Adopt the first unclaimed row (userId = '' OR userId IS NULL)
      const unclaimed = await db
        .select()
        .from(athletesTable)
        .where(or(eq(athletesTable.userId, ""), isNull(athletesTable.userId)))
        .limit(1);

      if (unclaimed.length > 0) {
        req.log.info({ userId: req.userId }, "rankings: claiming unclaimed athlete row");
        const adopted = await db
          .update(athletesTable)
          .set({ userId: req.userId })
          .where(eq(athletesTable.id, unclaimed[0].id))
          .returning();
        // Adopt any legacy empty-string sessions
        await db
          .update(sessionsTable)
          .set({ userId: req.userId })
          .where(or(eq(sessionsTable.userId, ""), isNull(sessionsTable.userId)));
        meRows = adopted;
      }
    }

    if (meRows.length > 0) myAthleteId = meRows[0].id;

    // ── 2. Fetch all public athletes ─────────────────────────────────────
    const athletes = await db
      .select()
      .from(athletesTable)
      .where(
        or(
          eq(athletesTable.profileVisibility, "public"),
          isNull(athletesTable.profileVisibility),
        ),
      );

    // ── 3. Batch-fetch latest session per athlete ────────────────────────
    const userIds = athletes
      .map((a) => a.userId)
      .filter((id): id is string => !!id);

    const allSessions =
      userIds.length > 0
        ? await db
            .select()
            .from(sessionsTable)
            .where(inArray(sessionsTable.userId, userIds))
            .orderBy(desc(sessionsTable.id))
        : [];

    // Map userId → latest session
    const latestSessionMap: Record<string, (typeof allSessions)[0]> = {};
    for (const s of allSessions) {
      if (!latestSessionMap[s.userId]) latestSessionMap[s.userId] = s;
    }

    // ── 4. Batch-fetch uploads for verification tiers ────────────────────
    const athleteIds = athletes.map((a) => a.id);
    const allUploads =
      athleteIds.length > 0
        ? await db
            .select({
              athleteId: uploadsTable.athleteId,
              type: uploadsTable.type,
              status: uploadsTable.status,
            })
            .from(uploadsTable)
            .where(inArray(uploadsTable.athleteId, athleteIds))
        : [];

    const uploadsMap: Record<number, { type: string; status: string }[]> = {};
    for (const u of allUploads) {
      if (!uploadsMap[u.athleteId]) uploadsMap[u.athleteId] = [];
      uploadsMap[u.athleteId].push({ type: u.type, status: u.status });
    }

    // ── 5. Build rankings entries ─────────────────────────────────────────
    const entries: object[] = [];

    for (const athlete of athletes) {
      const session = athlete.userId ? latestSessionMap[athlete.userId] : null;
      if (!session) continue; // skip athletes with no logged sessions

      const m = (session.metrics ?? {}) as Record<string, number | null>;
      const metrics = {
        forty:      m.forty      ?? null,
        vertical:   m.vertical   ?? null,
        shuttle:    m.shuttle    ?? null,
        broadJump:  m.broadJump  ?? null,
        powerClean: m.powerClean ?? null,
        squat:      m.squat      ?? null,
        deadlift:   m.deadlift   ?? null,
      };

      entries.push({
        name:             athlete.name,
        position:         athlete.position ?? "ATH",
        gradClass:        athlete.gradClass ?? "2029",
        state:            athlete.state ?? null,
        verified:         athlete.verified,
        verificationTier: computeVerificationTier(uploadsMap[athlete.id] ?? []),
        isMe:             athlete.id === myAthleteId,
        username:         athlete.username ?? null,
        athleteIQ:        computeAthleteIQ(metrics, athlete.position),
        forty:            metrics.forty,
        vertical:         metrics.vertical,
        shuttle:          metrics.shuttle,
        broadJump:        metrics.broadJump,
      });
    }

    req.log.info({ count: entries.length, myAthleteId }, "rankings: built entries from DB");

    const parsed = GetRankingsResponse.safeParse(entries);
    if (!parsed.success) {
      req.log.error({ issues: parsed.error.issues }, "rankings: parse failed");
      return res.status(500).json({ error: "Internal server error" });
    }
    return res.json(parsed.data);
  } catch (err) {
    req.log.error({ err }, "GET /rankings failed");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
