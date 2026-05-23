/**
 * AthleteIQ scoring engine — uses benchmarks.ts for all configuration.
 * All functions are pure and side-effect free for easy testing / debugging.
 */

import {
  BENCHMARKS,
  LOWER_IS_BETTER,
  IQ_WEIGHTS,
  CATEGORY_METRIC_WEIGHTS,
  getPositionGroup,
} from "./benchmarks";

export type { PositionGroup } from "./benchmarks";
export { getPositionGroup };

// ── Core normalization ────────────────────────────────────────────────

/**
 * Normalize a raw value to [0, 1] using benchmark floor/ceiling.
 * Returns null if the metric has no benchmark.
 */
export function normalizeMetric(key: string, value: number): number | null {
  const bm = BENCHMARKS[key];
  if (!bm) return null;
  const { floor, ceiling } = bm;
  if (LOWER_IS_BETTER.has(key)) {
    return Math.max(0, Math.min(1, (floor - value) / (floor - ceiling)));
  }
  return Math.max(0, Math.min(1, (value - floor) / (ceiling - floor)));
}

/**
 * Convert a raw metric value to an AthleteIQ component score in [50, 100].
 * Floor maps to 50 (not 0), so even below-average HS athletes land in a
 * motivating range rather than near zero.
 */
export function metricScore(key: string, value: number): number | null {
  const n = normalizeMetric(key, value);
  if (n == null) return null;
  return 50 + n * 50;
}

// ── Category display scores ───────────────────────────────────────────

/**
 * Weighted average of metricScores for a given category.
 * Missing metrics are skipped; weights are re-normalized.
 * Returns a score in [50, 100] or null if no data.
 */
export function calcCategoryScore(
  metrics: Record<string, number | null | undefined>,
  weights: Array<{ key: string; w: number }>,
): number | null {
  let total = 0;
  let used = 0;
  for (const { key, w } of weights) {
    const v = metrics[key];
    if (v == null) continue;
    const s = metricScore(key, Number(v));
    if (s == null) continue;
    total += s * w;
    used += w;
  }
  return used > 0 ? Math.round(total / used) : null;
}

export function computeAllCategories(metrics: Record<string, number | null | undefined>): {
  speed:     number | null;
  explosion: number | null;
  agility:   number | null;
  strength:  number | null;
} {
  return {
    speed:     calcCategoryScore(metrics, CATEGORY_METRIC_WEIGHTS.speed),
    explosion: calcCategoryScore(metrics, CATEGORY_METRIC_WEIGHTS.explosion),
    agility:   calcCategoryScore(metrics, CATEGORY_METRIC_WEIGHTS.agility),
    strength:  calcCategoryScore(metrics, CATEGORY_METRIC_WEIGHTS.strength),
  };
}

// ── AthleteIQ composite ───────────────────────────────────────────────

/**
 * Compute the AthleteIQ composite score using position-group specific
 * weights from benchmarks.ts.  Returns a score in [50, 100] or null if
 * no scoreable metrics are present.
 */
export function computeAthleteIQ(
  metrics: Record<string, number | null | undefined>,
  position: string | null | undefined,
): number | null {
  const posGroup = getPositionGroup(position);
  const weights = IQ_WEIGHTS[posGroup];
  let total = 0;
  let used = 0;
  for (const { key, w } of weights) {
    const v = metrics[key];
    if (v == null) continue;
    const s = metricScore(key, Number(v));
    if (s == null) continue;
    total += s * w;
    used += w;
  }
  return used > 0 ? Math.round(total / used) : null;
}

// ── Tiers ─────────────────────────────────────────────────────────────

export const TIERS = [
  { label: "Elite",         min: 90 },
  { label: "D1 Prospect",   min: 80 },
  { label: "Varsity",       min: 70 },
  { label: "Developmental", min: 60 },
  { label: "Beginner",      min: 50 },
  { label: "Developing",    min: 0  },
] as const;

export function getTierLabel(score: number | null): string | null {
  if (score == null) return null;
  const tier = TIERS.find((t) => score >= t.min);
  return tier?.label ?? null;
}

export function getNextTier(score: number | null): {
  label: string;
  threshold: number;
  pointsNeeded: number;
} | null {
  if (score == null) return null;
  const next = [...TIERS].reverse().find((t) => t.min > score);
  if (!next) return null;
  return {
    label:        next.label,
    threshold:    next.min,
    pointsNeeded: next.min - score,
  };
}

// ── Commentary ────────────────────────────────────────────────────────

const CURRENT_YEAR = 2026;

/**
 * Generate up to 3 contextual commentary lines based on the athlete's
 * metrics, category scores, position, and class year.
 */
export function generateCommentary(
  metrics: Record<string, number | null | undefined>,
  categoryScores: { speed: number | null; explosion: number | null; agility: number | null; strength: number | null },
  position: string | null | undefined,
  gradClass: string | null | undefined,
): string[] {
  const posGroup = getPositionGroup(position);
  const posLabel = position ?? "athlete";
  const grad = gradClass ? parseInt(gradClass, 10) : null;
  const classYearsOut = grad ? grad - CURRENT_YEAR : null;

  const forty      = metrics["forty"]      != null ? Number(metrics["forty"])      : null;
  const tenYdSplit = metrics["tenYdSplit"] != null ? Number(metrics["tenYdSplit"]) : null;
  const vertical   = metrics["vertical"]   != null ? Number(metrics["vertical"])   : null;
  const broadJump  = metrics["broadJump"]  != null ? Number(metrics["broadJump"])  : null;
  const powerClean = metrics["powerClean"] != null ? Number(metrics["powerClean"]) : null;
  const benchPress = metrics["benchPress"] != null ? Number(metrics["benchPress"]) : null;

  const lines: string[] = [];

  // Speed
  if (forty != null) {
    if (forty <= 4.40) {
      lines.push("Elite top-end speed — puts you in the top tier of HS prospects nationwide.");
    } else if (forty <= 4.55) {
      lines.push(`Excellent acceleration for your class. Your 40-yard time is well above average.`);
    } else if (forty <= 4.70) {
      lines.push(`Solid speed for a ${posLabel}. Consistent sub-4.7 is a real recruiting benchmark.`);
    } else if (forty > 4.85 && posGroup !== "LINEMEN") {
      lines.push("Top-end speed has strong upside. Focused sprint work can move this number quickly.");
    }
  }

  // Burst / first step
  if (tenYdSplit != null && lines.length < 3) {
    if (tenYdSplit <= 1.55) {
      lines.push("First-step burst is elite — short-area quickness is a standout recruiting tool.");
    } else if (tenYdSplit <= 1.63) {
      lines.push("Strong first-step explosion off the line. Short-area quickness is a real asset.");
    }
  }

  // Vertical / explosion
  if (vertical != null && vertical >= 33 && lines.length < 3) {
    const classCtx = gradClass ? ` in the ${gradClass} class` : "";
    lines.push(`Vertical of ${vertical}" puts you ahead of most ${posLabel}s${classCtx}.`);
  }

  // Broad jump
  if (broadJump != null && broadJump >= 116 && lines.length < 3) {
    lines.push("Broad jump demonstrates elite lower-body power and explosiveness.");
  }

  // Strength standouts
  if (powerClean != null && powerClean >= 225 && lines.length < 3) {
    lines.push(`Power clean of ${powerClean} lbs is an outstanding strength marker for your position.`);
  } else if (benchPress != null && benchPress >= 265 && lines.length < 3) {
    lines.push(`Bench press of ${benchPress} lbs demonstrates excellent upper-body strength.`);
  }

  // Category-level summary
  const cats = [
    { key: "speed",     score: categoryScores.speed,     label: "Speed"     },
    { key: "explosion", score: categoryScores.explosion, label: "Explosion" },
    { key: "agility",   score: categoryScores.agility,   label: "Agility"   },
    { key: "strength",  score: categoryScores.strength,  label: "Strength"  },
  ].filter((c) => c.score != null);

  const best    = cats.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  const weakest = [...cats].sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];

  if (best && (best.score ?? 0) >= 80 && lines.length < 3) {
    lines.push(`${best.label} is your standout category — highlight this in your recruiting profile.`);
  }

  if (weakest && weakest.key !== best?.key && (weakest.score ?? 100) < 68 && lines.length < 3) {
    lines.push(`Improving ${weakest.label.toLowerCase()} is the fastest path to a higher AthleteIQ score.`);
  }

  // Class-year developmental note
  if (classYearsOut != null && classYearsOut >= 3 && lines.length < 3) {
    lines.push(`With ${classYearsOut} years until graduation, your scores have significant room to compound.`);
  }

  // Strength profile for skill positions
  if (
    categoryScores.strength != null &&
    categoryScores.strength >= 76 &&
    posGroup === "SKILL" &&
    lines.length < 3 &&
    !lines.some((l) => l.toLowerCase().includes("strength") || l.toLowerCase().includes("power"))
  ) {
    lines.push(`Strength profile is ahead of most ${posLabel}s in the ${gradClass ?? ""} class.`);
  }

  return lines.slice(0, 3);
}
