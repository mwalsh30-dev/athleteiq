/**
 * Centralized AthleteIQ benchmark configuration.
 * Edit here to tune scoring without touching route or component logic.
 */

export const LOWER_IS_BETTER = new Set([
  "forty", "tenYdSplit", "fly10", "fly20", "shuttle", "lDrill",
]);

/**
 * floor  = the "worst end" of the realistic HS football range → score of 50
 * ceiling = the elite end of the HS football range → score of 100
 *
 * Values outside [floor, ceiling] are clamped.
 * For LOWER_IS_BETTER keys, floor > ceiling (floor is the slow/bad side).
 */
export const BENCHMARKS: Record<string, { floor: number; ceiling: number }> = {
  forty:      { floor: 5.60, ceiling: 4.20 },
  tenYdSplit: { floor: 2.00, ceiling: 1.45 },
  fly10:      { floor: 1.60, ceiling: 1.00 },
  fly20:      { floor: 3.00, ceiling: 1.80 },
  vertical:   { floor: 20,   ceiling: 42   },
  broadJump:  { floor: 84,   ceiling: 128  },
  shuttle:    { floor: 5.20, ceiling: 3.90 },
  lDrill:     { floor: 8.00, ceiling: 6.80 },
  benchPress: { floor: 95,   ceiling: 315  },
  powerClean: { floor: 95,   ceiling: 300  },
  squat:      { floor: 135,  ceiling: 495  },
  deadlift:   { floor: 185,  ceiling: 545  },
};

// ── Position groups ───────────────────────────────────────────────────

export type PositionGroup = "SKILL" | "BIG_SKILL" | "LINEMEN" | "QB" | "SPECIALIST";

const SKILL_POSITIONS     = new Set(["WR", "RB", "DB", "CB", "S", "FS", "SS", "WB", "FL", "SE", "KR", "PR", "ATH"]);
const BIG_SKILL_POSITIONS = new Set(["TE", "LB", "OLB", "ILB", "MLB"]);
const LINEMEN_POSITIONS   = new Set(["OL", "DL", "OT", "OG", "C", "DE", "DT", "NT"]);
const QB_POSITIONS        = new Set(["QB"]);
const SPECIALIST_POSITIONS = new Set(["K", "P", "LS"]);

export function getPositionGroup(position: string | null | undefined): PositionGroup {
  const p = (position ?? "").toUpperCase();
  if (QB_POSITIONS.has(p))         return "QB";
  if (SPECIALIST_POSITIONS.has(p)) return "SPECIALIST";
  if (LINEMEN_POSITIONS.has(p))    return "LINEMEN";
  if (BIG_SKILL_POSITIONS.has(p))  return "BIG_SKILL";
  if (SKILL_POSITIONS.has(p))      return "SKILL";
  return "SKILL";
}

// ── AthleteIQ composite weights by position group ─────────────────────
// Weights sum to ≈1 when all metrics are present.
// Missing metrics are skipped and the used weight is re-normalized.

export type MetricWeight = { key: string; w: number };

export const IQ_WEIGHTS: Record<PositionGroup, MetricWeight[]> = {
  SKILL: [
    { key: "forty",      w: 0.25 },
    { key: "tenYdSplit", w: 0.20 },
    { key: "vertical",   w: 0.15 },
    { key: "shuttle",    w: 0.15 },
    { key: "broadJump",  w: 0.10 },
    { key: "lDrill",     w: 0.05 },
    { key: "powerClean", w: 0.04 },
    { key: "benchPress", w: 0.03 },
    { key: "squat",      w: 0.02 },
    { key: "deadlift",   w: 0.01 },
  ],
  BIG_SKILL: [
    { key: "forty",      w: 0.20 },
    { key: "tenYdSplit", w: 0.15 },
    { key: "vertical",   w: 0.12 },
    { key: "shuttle",    w: 0.12 },
    { key: "broadJump",  w: 0.08 },
    { key: "powerClean", w: 0.12 },
    { key: "benchPress", w: 0.10 },
    { key: "squat",      w: 0.06 },
    { key: "deadlift",   w: 0.05 },
  ],
  LINEMEN: [
    { key: "tenYdSplit", w: 0.20 },
    { key: "forty",      w: 0.15 },
    { key: "shuttle",    w: 0.10 },
    { key: "vertical",   w: 0.10 },
    { key: "broadJump",  w: 0.10 },
    { key: "powerClean", w: 0.14 },
    { key: "benchPress", w: 0.12 },
    { key: "squat",      w: 0.05 },
    { key: "deadlift",   w: 0.04 },
  ],
  QB: [
    { key: "forty",      w: 0.20 },
    { key: "tenYdSplit", w: 0.18 },
    { key: "shuttle",    w: 0.15 },
    { key: "vertical",   w: 0.12 },
    { key: "broadJump",  w: 0.10 },
    { key: "lDrill",     w: 0.05 },
    { key: "powerClean", w: 0.08 },
    { key: "benchPress", w: 0.06 },
    { key: "squat",      w: 0.04 },
    { key: "deadlift",   w: 0.02 },
  ],
  SPECIALIST: [
    { key: "forty",      w: 0.25 },
    { key: "tenYdSplit", w: 0.20 },
    { key: "vertical",   w: 0.15 },
    { key: "shuttle",    w: 0.15 },
    { key: "broadJump",  w: 0.10 },
    { key: "lDrill",     w: 0.05 },
    { key: "powerClean", w: 0.04 },
    { key: "benchPress", w: 0.03 },
    { key: "squat",      w: 0.02 },
    { key: "deadlift",   w: 0.01 },
  ],
};

// ── Category display weights (position-independent) ───────────────────
// Used for the Speed / Explosion / Agility / Strength breakdown bars.

export const CATEGORY_METRIC_WEIGHTS: Record<string, MetricWeight[]> = {
  speed:     [{ key: "forty", w: 0.50 }, { key: "tenYdSplit", w: 0.30 }, { key: "fly10", w: 0.12 }, { key: "fly20", w: 0.08 }],
  explosion: [{ key: "vertical", w: 0.55 }, { key: "broadJump", w: 0.45 }],
  agility:   [{ key: "shuttle", w: 0.75 }, { key: "lDrill", w: 0.25 }],
  strength:  [{ key: "powerClean", w: 0.40 }, { key: "benchPress", w: 0.35 }, { key: "squat", w: 0.15 }, { key: "deadlift", w: 0.10 }],
};
