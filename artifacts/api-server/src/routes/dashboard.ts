import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, athletesTable, sessionsTable } from "@workspace/db";
import { GetDashboardResponse } from "@workspace/api-zod";

const router = Router();

const DEMO_PEERS = [
  { position: "RB", gradClass: "2029", forty: 4.38 },
  { position: "WR", gradClass: "2029", forty: 4.42 },
  { position: "CB", gradClass: "2029", forty: 4.45 },
  { position: "RB", gradClass: "2029", forty: 4.51 },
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

router.get("/dashboard", async (req, res) => {
  const athlete = await db.select().from(athletesTable).limit(1);

  if (athlete.length === 0) {
    const empty = {
      sessionCount: 0,
      athleteIQ: null,
      latestMetrics: {},
      bestForty: null,
      bestVertical: null,
      fortyPercentile: null,
    };
    return res.json(empty);
  }

  const sessions = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.athleteId, athlete[0].id))
    .orderBy(sessionsTable.date);

  const sessionCount = sessions.length;
  const last = sessions.at(-1);

  const latestMetrics = last
    ? {
        forty: last.forty != null ? Number(last.forty) : null,
        vertical: last.vertical != null ? Number(last.vertical) : null,
        shuttle: last.shuttle != null ? Number(last.shuttle) : null,
        broadJump: last.broadJump != null ? Number(last.broadJump) : null,
        powerClean: last.powerClean != null ? Number(last.powerClean) : null,
        squat: last.squat != null ? Number(last.squat) : null,
        deadlift: last.deadlift != null ? Number(last.deadlift) : null,
        weight: last.weight != null ? Number(last.weight) : null,
        height: last.height != null ? Number(last.height) : null,
      }
    : {};

  const athleteIQ = last ? calculateAthleteIQ(latestMetrics as Record<string, number | null>) : null;

  // Best forty (lowest)
  const fortyValues = sessions
    .map((s) => (s.forty != null ? Number(s.forty) : null))
    .filter((v): v is number => v != null);
  const bestForty = fortyValues.length ? Math.min(...fortyValues) : null;

  // Best vertical (highest)
  const vertValues = sessions
    .map((s) => (s.vertical != null ? Number(s.vertical) : null))
    .filter((v): v is number => v != null);
  const bestVertical = vertValues.length ? Math.max(...vertValues) : null;

  // Forty percentile vs demo peers of same position/class
  let fortyPercentile: number | null = null;
  const pos = athlete[0].position;
  const grad = athlete[0].gradClass;
  if (bestForty != null && pos && grad) {
    const peers = DEMO_PEERS.filter((p) => p.position === pos && p.gradClass === grad);
    if (peers.length) {
      const betterOrEqual = peers.filter((p) => p.forty >= bestForty).length;
      fortyPercentile = Math.round((betterOrEqual / peers.length) * 100);
    }
  }

  const result = {
    sessionCount,
    athleteIQ,
    latestMetrics,
    bestForty,
    bestVertical,
    fortyPercentile,
  };

  const parsed = GetDashboardResponse.safeParse(result);
  if (!parsed.success) {
    return res.status(500).json({ error: "Internal server error" });
  }
  return res.json(parsed.data);
});

export default router;
