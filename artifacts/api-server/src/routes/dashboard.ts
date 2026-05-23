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

const RANGES: Record<string, [number, number]> = {
  forty:      [5.4, 4.3],
  tenYdSplit: [1.85, 1.4],
  fly10:      [1.35, 1.0],
  fly20:      [2.55, 1.85],
  vertical:   [22, 40],
  broadJump:  [84, 126],
  shuttle:    [5.1, 4.0],
  lDrill:     [7.7, 6.7],
  benchPress: [95, 275],
  powerClean: [95, 285],
  squat:      [135, 455],
  deadlift:   [185, 525],
};

const LOWER_IS_BETTER = new Set(["forty", "tenYdSplit", "fly10", "fly20", "shuttle", "lDrill"]);

function normalizeMetric(key: string, value: number): number | null {
  const range = RANGES[key];
  if (!range) return null;
  const [low, high] = range;
  const raw = LOWER_IS_BETTER.has(key)
    ? (low - value) / (low - high)
    : (value - low) / (high - low);
  return Math.max(0, Math.min(100, Math.round(raw * 100)));
}

const CATEGORY_WEIGHTS: Record<string, Array<{ key: string; w: number }>> = {
  speed:     [{ key: "forty", w: 0.50 }, { key: "tenYdSplit", w: 0.20 }, { key: "fly10", w: 0.18 }, { key: "fly20", w: 0.12 }],
  explosion: [{ key: "vertical", w: 0.55 }, { key: "broadJump", w: 0.45 }],
  agility:   [{ key: "shuttle", w: 0.75 }, { key: "lDrill", w: 0.25 }],
  strength:  [
    { key: "powerClean", w: 0.4 },
    { key: "benchPress", w: 0.35 },
    { key: "squat",      w: 0.15 },
    { key: "deadlift",   w: 0.1  },
  ],
};

function calcCategoryScore(
  metrics: Record<string, number | null>,
  weights: Array<{ key: string; w: number }>,
): number | null {
  let total = 0;
  let used = 0;
  for (const { key, w } of weights) {
    const v = metrics[key];
    if (v == null) continue;
    const s = normalizeMetric(key, Number(v));
    if (s == null) continue;
    total += s * w;
    used += w;
  }
  return used > 0 ? Math.round(total / used) : null;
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

function getTierLabel(score: number | null): string | null {
  if (score === null) return null;
  if (score >= 90) return "Elite";
  if (score >= 80) return "D1 Caliber";
  if (score >= 70) return "Varsity Impact";
  if (score >= 60) return "Developmental";
  return "Developing";
}

router.get("/dashboard", async (req, res) => {
  const athleteRows = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, req.userId))
    .limit(1);

  if (athleteRows.length === 0) {
    return res.json({
      sessionCount: 0,
      athleteIQ: null,
      tier: null,
      categoryScores: null,
      latestMetrics: {},
      bestForty: null,
      bestVertical: null,
      fortyPercentile: null,
    });
  }

  const athlete = athleteRows[0];

  const sessions = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.userId, req.userId))
    .orderBy(sessionsTable.sessionDate);

  const sessionCount = sessions.length;
  const last = sessions[sessions.length - 1];

  const allKeys = [
    "forty", "tenYdSplit", "fly10", "fly20", "vertical", "broadJump",
    "shuttle", "lDrill", "benchPress", "powerClean",
    "squat", "deadlift", "weight", "height",
  ];

  const rawMetrics = last
    ? (last.metrics as Record<string, number | null> ?? {})
    : {};

  const latestMetrics = last
    ? Object.fromEntries(
        allKeys.map((k) => [k, rawMetrics[k] ?? null])
      )
    : {};

  // Best-ever value per metric across ALL sessions (respects lowerIsBetter).
  // Used for AthleteIQ and category scores so partial sessions don't wipe out
  // previously recorded categories.
  const allTimeBest: Record<string, number | null> = {};
  for (const key of allKeys) {
    const vals = sessions
      .map((s) => ((s.metrics as Record<string, number | null>)?.[key] ?? null))
      .filter((v): v is number => v != null);
    if (vals.length === 0) { allTimeBest[key] = null; continue; }
    allTimeBest[key] = LOWER_IS_BETTER.has(key) ? Math.min(...vals) : Math.max(...vals);
  }

  const athleteIQ = sessions.length
    ? calculateAthleteIQ(allTimeBest)
    : null;

  const tier = getTierLabel(athleteIQ);

  const categoryScores = sessions.length
    ? {
        speed:     calcCategoryScore(allTimeBest, CATEGORY_WEIGHTS.speed),
        explosion: calcCategoryScore(allTimeBest, CATEGORY_WEIGHTS.explosion),
        agility:   calcCategoryScore(allTimeBest, CATEGORY_WEIGHTS.agility),
        strength:  calcCategoryScore(allTimeBest, CATEGORY_WEIGHTS.strength),
      }
    : null;

  const fortyValues = sessions
    .map((s) => ((s.metrics as Record<string, number | null>)?.forty ?? null))
    .filter((v): v is number => v != null);
  const bestForty = fortyValues.length ? Math.min(...fortyValues) : null;

  const vertValues = sessions
    .map((s) => ((s.metrics as Record<string, number | null>)?.vertical ?? null))
    .filter((v): v is number => v != null);
  const bestVertical = vertValues.length ? Math.max(...vertValues) : null;

  let fortyPercentile: number | null = null;
  const pos = athlete.position;
  const grad = athlete.gradClass;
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
    tier,
    categoryScores,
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
