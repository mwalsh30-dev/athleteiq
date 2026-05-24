import { Router } from "express";
import { eq, or, desc } from "drizzle-orm";
import { db, athletesTable, sessionsTable, uploadsTable } from "@workspace/db";
import { GetRankingsResponse } from "@workspace/api-zod";
import { computeVerificationTier, VerificationTier } from "../lib/verification";
import { computeAthleteIQ } from "../lib/scoring";

const router = Router();

type DemoPeer = {
  name: string;
  position: string;
  gradClass: string;
  state: string;
  verified: boolean;
  verificationTier: VerificationTier;
  forty: number;
  vertical: number;
  shuttle: number;
  broadJump: number;
};

const DEMO_PEERS: DemoPeer[] = [
  { name: "Marcus Allen",  position: "RB", gradClass: "2029", state: "PA", verified: true,  verificationTier: "elite_verified",     forty: 4.38, vertical: 38.5, shuttle: 3.98, broadJump: 122 },
  { name: "Devon Carter",  position: "WR", gradClass: "2029", state: "NJ", verified: true,  verificationTier: "verified_athlete",    forty: 4.42, vertical: 36.2, shuttle: 4.05, broadJump: 118 },
  { name: "Jaylon Brooks", position: "CB", gradClass: "2029", state: "PA", verified: true,  verificationTier: "verified_athlete",    forty: 4.45, vertical: 35.8, shuttle: 4.08, broadJump: 115 },
  { name: "Tyler Ross",    position: "RB", gradClass: "2029", state: "NY", verified: false, verificationTier: "self_reported",       forty: 4.51, vertical: 33.1, shuttle: 4.12, broadJump: 110 },
  { name: "Chris Evans",   position: "WR", gradClass: "2028", state: "PA", verified: false, verificationTier: "photo_verified",      forty: 4.61, vertical: 34.9, shuttle: 4.18, broadJump: 108 },
  { name: "Darius King",   position: "LB", gradClass: "2028", state: "OH", verified: false, verificationTier: "performance_pending", forty: 4.65, vertical: 32.0, shuttle: 4.22, broadJump: 105 },
];

router.get("/rankings", async (req, res) => {
  try {
    let athleteRows = await db
      .select()
      .from(athletesTable)
      .where(eq(athletesTable.userId, req.userId))
      .limit(1);

    if (athleteRows.length === 0) {
      const unclaimed = await db
        .select()
        .from(athletesTable)
        .where(eq(athletesTable.userId, ""))
        .limit(1);

      if (unclaimed.length > 0) {
        req.log.info({ userId: req.userId }, "rankings: claiming unclaimed athlete row");
        const adopted = await db
          .update(athletesTable)
          .set({ userId: req.userId })
          .where(eq(athletesTable.id, unclaimed[0].id))
          .returning();
        await db
          .update(sessionsTable)
          .set({ userId: req.userId })
          .where(eq(sessionsTable.userId, ""));
        athleteRows = adopted;
      }
    }

    let myEntry = null;

    if (athleteRows.length > 0) {
      const athlete = athleteRows[0];
      const [allSessions, uploads] = await Promise.all([
        db
          .select()
          .from(sessionsTable)
          .where(or(
            eq(sessionsTable.userId, req.userId),
            eq(sessionsTable.userId, ""),
          ))
          .orderBy(desc(sessionsTable.id)),
        db
          .select({ type: uploadsTable.type, status: uploadsTable.status })
          .from(uploadsTable)
          .where(eq(uploadsTable.athleteId, athlete.id)),
      ]);

      const last = allSessions[0];
      if (last) {
        const m = (last.metrics ?? {}) as Record<string, number | null>;
        const metrics = {
          forty:      m.forty      ?? null,
          vertical:   m.vertical   ?? null,
          shuttle:    m.shuttle    ?? null,
          broadJump:  m.broadJump  ?? null,
          powerClean: m.powerClean ?? null,
          squat:      m.squat      ?? null,
          deadlift:   m.deadlift   ?? null,
        };
        myEntry = {
          name:             athlete.name,
          position:         athlete.position ?? "ATH",
          gradClass:        athlete.gradClass ?? "2029",
          state:            athlete.state ?? null,
          verified:         athlete.verified,
          verificationTier: computeVerificationTier(uploads),
          isMe:             true,
          username:         athlete.username ?? null,
          athleteIQ:        computeAthleteIQ(metrics, athlete.position),
          forty:            metrics.forty,
          vertical:         metrics.vertical,
          shuttle:          metrics.shuttle,
          broadJump:        metrics.broadJump,
        };
        req.log.info({ athleteIQ: myEntry.athleteIQ, metrics }, "rankings: built myEntry");
      } else {
        req.log.warn({ userId: req.userId }, "rankings: athlete found but no sessions");
      }
    } else {
      req.log.warn({ userId: req.userId }, "rankings: no athlete found for user");
    }

    const peers = DEMO_PEERS.map((p) => ({
      ...p,
      isMe:      false,
      athleteIQ: computeAthleteIQ({ forty: p.forty, vertical: p.vertical, shuttle: p.shuttle, broadJump: p.broadJump }, p.position),
      state:     p.state,
    }));

    const all = myEntry ? [...peers, myEntry] : peers;

    const parsed = GetRankingsResponse.safeParse(all);
    if (!parsed.success) {
      req.log.error({ issues: parsed.error.issues, myEntry }, "rankings: GetRankingsResponse parse failed");
      return res.status(500).json({ error: "Internal server error" });
    }
    return res.json(parsed.data);
  } catch (err) {
    req.log.error({ err }, "GET /rankings failed");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
