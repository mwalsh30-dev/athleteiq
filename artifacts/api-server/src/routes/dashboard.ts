import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, athletesTable, sessionsTable, uploadsTable } from "@workspace/db";
import { GetDashboardResponse } from "@workspace/api-zod";
import {
  computeAthleteIQ,
  computeAllCategories,
  getTierLabel,
  getNextTier,
  generateCommentary,
  getPositionGroup,
} from "../lib/scoring";
import { syncAthleteProfileToSupabase } from "../lib/syncAthleteProfile";
import { computeVerificationTier } from "../lib/verification";

const router = Router();

const LOWER_IS_BETTER = new Set(["forty", "tenYdSplit", "fly10", "fly20", "shuttle", "lDrill"]);

const ALL_METRIC_KEYS = [
  "forty", "tenYdSplit", "fly10", "fly20", "vertical", "broadJump",
  "shuttle", "lDrill", "benchPress", "powerClean", "squat", "deadlift",
  "weight", "height",
];

const DEMO_PEERS = [
  { position: "RB", gradClass: "2029", forty: 4.38 },
  { position: "WR", gradClass: "2029", forty: 4.42 },
  { position: "CB", gradClass: "2029", forty: 4.45 },
  { position: "RB", gradClass: "2029", forty: 4.51 },
];

router.get("/dashboard", async (req, res) => {
  const athleteRows = await db
    .select()
    .from(athletesTable)
    .where(eq(athletesTable.userId, req.userId))
    .limit(1);

  if (athleteRows.length === 0) {
    return res.json({
      sessionCount:  0,
      athleteIQ:     null,
      tier:          null,
      positionGroup: null,
      categoryScores: null,
      nextTier:      null,
      commentary:    null,
      latestMetrics: {},
      bestForty:     null,
      bestVertical:  null,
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

  const rawMetrics = last
    ? (last.metrics as Record<string, number | null> ?? {})
    : {};

  const latestMetrics = last
    ? Object.fromEntries(ALL_METRIC_KEYS.map((k) => [k, rawMetrics[k] ?? null]))
    : {};

  // Best-ever value per metric across all sessions (respects direction).
  const allTimeBest: Record<string, number | null> = {};
  for (const key of ALL_METRIC_KEYS) {
    const vals = sessions
      .map((s) => ((s.metrics as Record<string, number | null>)?.[key] ?? null))
      .filter((v): v is number => v != null);
    if (!vals.length) { allTimeBest[key] = null; continue; }
    allTimeBest[key] = LOWER_IS_BETTER.has(key) ? Math.min(...vals) : Math.max(...vals);
  }

  const position      = athlete.position ?? null;
  const positionGroup = getPositionGroup(position);

  const athleteIQ      = sessionCount ? computeAthleteIQ(allTimeBest, position) : null;
  const tier           = getTierLabel(athleteIQ);
  const nextTier       = getNextTier(athleteIQ);
  const categoryScores = sessionCount ? computeAllCategories(allTimeBest) : null;
  const commentary     = sessionCount
    ? generateCommentary(allTimeBest, categoryScores ?? { speed: null, explosion: null, agility: null, strength: null }, position, athlete.gradClass)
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
  const grad = athlete.gradClass;
  if (bestForty != null && position && grad) {
    const peers = DEMO_PEERS.filter((p) => p.position === position && p.gradClass === grad);
    if (peers.length) {
      const betterOrEqual = peers.filter((p) => p.forty >= bestForty).length;
      fortyPercentile = Math.round((betterOrEqual / peers.length) * 100);
    }
  }

  // Fire-and-forget: sync the latest AthleteIQ score to Supabase athlete_profiles
  if (sessionCount > 0) {
    const athleteUploads = await db
      .select({ type: uploadsTable.type, status: uploadsTable.status })
      .from(uploadsTable)
      .where(eq(uploadsTable.athleteId, athlete.id));
    const verificationTier = computeVerificationTier(athleteUploads);

    void syncAthleteProfileToSupabase({
      userId: req.userId,
      name: athlete.name,
      school: athlete.school ?? null,
      position: athlete.position ?? null,
      gradClass: athlete.gradClass ?? null,
      state: athlete.state ?? null,
      avatarUrl: athlete.profilePhotoUrl ?? null,
      verificationStatus: verificationTier,
      athleteIqScore: athleteIQ,
      username: athlete.username ?? null,
    }).catch((err: unknown) =>
      console.error("[GET /dashboard] syncAthleteProfileToSupabase threw:", err),
    );
  }

  const result = {
    sessionCount,
    athleteIQ,
    tier,
    positionGroup,
    categoryScores,
    nextTier,
    commentary,
    latestMetrics,
    bestForty,
    bestVertical,
    fortyPercentile,
  };

  const parsed = GetDashboardResponse.safeParse(result);
  if (!parsed.success) {
    req.log.error({ issues: parsed.error.issues }, "dashboard: response parse failed");
    return res.status(500).json({ error: "Internal server error" });
  }
  return res.json(parsed.data);
});

export default router;
