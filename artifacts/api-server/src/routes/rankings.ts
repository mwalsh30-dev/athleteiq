import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, athletesTable, sessionsTable } from "@workspace/db";
import { GetRankingsResponse } from "@workspace/api-zod";

const router = Router();

const DEMO_PEERS = [
  { name: "Marcus Allen", position: "RB", gradClass: "2029", state: "PA", verified: true, forty: 4.38, vertical: 38.5, shuttle: 3.98, broadJump: 122 },
  { name: "Devon Carter", position: "WR", gradClass: "2029", state: "NJ", verified: true, forty: 4.42, vertical: 36.2, shuttle: 4.05, broadJump: 118 },
  { name: "Jaylon Brooks", position: "CB", gradClass: "2029", state: "PA", verified: true, forty: 4.45, vertical: 35.8, shuttle: 4.08, broadJump: 115 },
  { name: "Tyler Ross", position: "RB", gradClass: "2029", state: "NY", verified: false, forty: 4.51, vertical: 33.1, shuttle: 4.12, broadJump: 110 },
  { name: "Chris Evans", position: "WR", gradClass: "2028", state: "PA", verified: false, forty: 4.61, vertical: 34.9, shuttle: 4.18, broadJump: 108 },
  { name: "Darius King", position: "LB", gradClass: "2028", state: "OH", verified: true, forty: 4.65, vertical: 32.0, shuttle: 4.22, broadJump: 105 },
];

function normalizeMetric(key: string, value: number): number | null {
  const ranges: Record<string, [number, number]> = {
    forty: [5.4, 4.3],
    vertical: [22, 40],
    shuttle: [5.1, 4.0],
    broadJump: [84, 126],
    powerClean: [95, 285],
    squat: [135, 455],
    deadlift: [185, 525],
  };
  const lowerIsBetter: Record<string, boolean> = { forty: true, shuttle: true };
  const range = ranges[key];
  if (!range) return null;
  const [low, high] = range;
  const raw = lowerIsBetter[key] ? (low - value) / (low - high) : (value - low) / (high - low);
  return Math.max(0, Math.min(100, Math.round(raw * 100)));
}

function calculateAthleteIQ(metrics: Record<string, number | null>): number | null {
  const weights: Record<string, number> = {
    forty: 0.35, vertical: 0.20, shuttle: 0.20,
    broadJump: 0.15, powerClean: 0.05, squat: 0.03, deadlift: 0.02,
  };
  let weighted = 0;
  let usedWeight = 0;
  for (const [key, w] of Object.entries(weights)) {
    const v = metrics[key];
    if (v == null) continue;
    const score = normalizeMetric(key, Number(v));
    if (score == null) continue;
    weighted += score * w;
    usedWeight += w;
  }
  return usedWeight ? Math.round(weighted / usedWeight) : null;
}

router.get("/rankings", async (req, res) => {
  const athleteRows = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, req.userId))
    .limit(1);

  let myEntry = null;

  if (athleteRows.length > 0) {
    const athlete = athleteRows[0];
    const latestSession = await db
      .select()
      .from(sessionsTable)
      .where(eq(sessionsTable.athleteId, athlete.id))
      .orderBy(sessionsTable.date)
      .limit(100);

    const last = latestSession.at(-1);
    if (last) {
      const metrics = {
        forty: last.forty != null ? Number(last.forty) : null,
        vertical: last.vertical != null ? Number(last.vertical) : null,
        shuttle: last.shuttle != null ? Number(last.shuttle) : null,
        broadJump: last.broadJump != null ? Number(last.broadJump) : null,
        powerClean: last.powerClean != null ? Number(last.powerClean) : null,
        squat: last.squat != null ? Number(last.squat) : null,
        deadlift: last.deadlift != null ? Number(last.deadlift) : null,
      };
      myEntry = {
        name: athlete.name,
        position: athlete.position ?? "ATH",
        gradClass: athlete.gradClass ?? "2029",
        state: null,
        verified: athlete.verified,
        isMe: true,
        athleteIQ: calculateAthleteIQ(metrics),
        forty: metrics.forty,
        vertical: metrics.vertical,
        shuttle: metrics.shuttle,
        broadJump: metrics.broadJump,
      };
    }
  }

  const peers = DEMO_PEERS.map((p) => ({
    ...p,
    isMe: false,
    athleteIQ: calculateAthleteIQ({ forty: p.forty, vertical: p.vertical, shuttle: p.shuttle, broadJump: p.broadJump }),
    state: p.state,
  }));

  const all = myEntry ? [...peers, myEntry] : peers;

  const parsed = GetRankingsResponse.safeParse(all);
  if (!parsed.success) {
    return res.status(500).json({ error: "Internal server error" });
  }
  return res.json(parsed.data);
});

export default router;
