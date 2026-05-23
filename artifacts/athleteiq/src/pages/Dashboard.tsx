import { useState } from "react";
import { useGetDashboard, useGetAthlete, useGetSessions } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { METRICS, PERCENTILE_50, formatValue } from "@/lib/metrics";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import TrendChart from "@/components/TrendChart";
import { UserCircle, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

// ── Tier configuration ─────────────────────────────────────────────────

const TIER_CONFIG: Record<string, {
  color: string;
  bg: string;
  border: string;
  desc: string;
  min: number;
}> = {
  Elite: {
    color: "text-yellow-400",
    bg: "bg-yellow-500/10",
    border: "border-yellow-500/25",
    desc: "Top 5% of high school athletes nationwide. Multiple D1 offers expected.",
    min: 90,
  },
  "D1 Prospect": {
    color: "text-primary",
    bg: "bg-primary/10",
    border: "border-primary/25",
    desc: "Division I prospect with strong all-around combine performance.",
    min: 80,
  },
  Varsity: {
    color: "text-sky-400",
    bg: "bg-sky-500/10",
    border: "border-sky-500/25",
    desc: "Quality varsity performer. Recruitable at the D2/D3 level.",
    min: 70,
  },
  Developmental: {
    color: "text-amber-400",
    bg: "bg-amber-500/10",
    border: "border-amber-500/25",
    desc: "Solid foundation with room to grow. Consistent training unlocks higher tiers.",
    min: 60,
  },
  Beginner: {
    color: "text-violet-400",
    bg: "bg-violet-500/10",
    border: "border-violet-500/25",
    desc: "Building the athletic foundation. Early consistent training unlocks rapid gains.",
    min: 50,
  },
  Developing: {
    color: "text-muted-foreground",
    bg: "bg-muted/20",
    border: "border-border",
    desc: "Early in development. Focus on your lowest category to move up fastest.",
    min: 0,
  },
};

// ── Category configuration ─────────────────────────────────────────────

const CATEGORY_CONFIG = [
  {
    key: "speed"     as const,
    label: "Speed",
    sub: "40-Yard · 10-Yd Split",
    bar: "bg-primary",
    text: "text-primary",
    glow: "shadow-primary/30",
    track: "bg-primary/12",
  },
  {
    key: "explosion" as const,
    label: "Explosion",
    sub: "Vertical · Broad Jump",
    bar: "bg-violet-500",
    text: "text-violet-400",
    glow: "shadow-violet-500/30",
    track: "bg-violet-500/12",
  },
  {
    key: "agility"   as const,
    label: "Agility",
    sub: "Shuttle · L-Drill",
    bar: "bg-sky-500",
    text: "text-sky-400",
    glow: "shadow-sky-500/30",
    track: "bg-sky-500/12",
  },
  {
    key: "strength"  as const,
    label: "Strength",
    sub: "Power Clean · Bench · Squat",
    bar: "bg-orange-500",
    text: "text-orange-400",
    glow: "shadow-orange-500/30",
    track: "bg-orange-500/12",
  },
] as const;

type CategoryKey = "speed" | "explosion" | "agility" | "strength";

// ── Tier thresholds ruler ──────────────────────────────────────────────
// Scores now range 50–100; ticks sit at their absolute score value (= bar %)

const THRESHOLD_TICKS = [
  { pct: 60, label: "Dev",     color: "text-amber-400/60"  },
  { pct: 70, label: "Varsity", color: "text-sky-400/60"    },
  { pct: 80, label: "D1",      color: "text-primary/60"    },
  { pct: 90, label: "Elite",   color: "text-yellow-400/60" },
] as const;

// ── Score breakdown card ───────────────────────────────────────────────

function ScoreBreakdown({
  score,
  tier,
  categoryScores,
  nextTier,
}: {
  score: number;
  tier: string | null | undefined;
  categoryScores: Record<CategoryKey, number | null> | null | undefined;
  nextTier?: { label: string; threshold: number; pointsNeeded: number } | null;
}) {
  const tierCfg = tier ? (TIER_CONFIG[tier] ?? TIER_CONFIG.Developing) : null;

  // Progress within the current 10-point tier band (0–100%)
  const tierProgressPct = nextTier
    ? Math.max(5, Math.round(((10 - nextTier.pointsNeeded) / 10) * 100))
    : null;

  const nextTierCfg = nextTier ? (TIER_CONFIG[nextTier.label] ?? null) : null;

  return (
    <div
      className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-100"
      data-testid="score-breakdown"
    >
      {/* Header */}
      <div className="px-5 pt-5 pb-4 border-b border-border/60">
        <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
          AthleteIQ · Score Breakdown
        </p>
        <div className="flex items-start justify-between gap-3 mt-1">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display font-bold text-4xl text-primary leading-none">
                {score}
              </span>
              <span className="text-base font-mono text-muted-foreground/50 leading-none mt-1">
                / 100
              </span>
            </div>
            {tierCfg && (
              <p className="text-xs text-muted-foreground mt-2 leading-relaxed max-w-[220px]">
                {tierCfg.desc}
              </p>
            )}
          </div>
          {tierCfg && tier && (
            <span
              className={cn(
                "flex-shrink-0 text-[10px] font-mono font-bold px-3 py-1.5 rounded-full border uppercase tracking-wider",
                tierCfg.bg,
                tierCfg.border,
                tierCfg.color,
              )}
            >
              {tier}
            </span>
          )}
        </div>
      </div>

      {/* Category bars */}
      <div className="px-5 pt-4 pb-2 space-y-4">
        {CATEGORY_CONFIG.map((cat) => {
          const catScore = categoryScores?.[cat.key] ?? null;
          // Map 50–100 → 0–100% so the bar fills proportionally within the
          // achievable range rather than always appearing half-full.
          const barPct = catScore != null ? Math.max(0, Math.min(100, ((catScore - 50) / 50) * 100)) : 0;

          return (
            <div key={cat.key}>
              <div className="flex items-center justify-between mb-1.5">
                <div>
                  <span className={cn("text-[10px] font-mono font-bold uppercase tracking-widest", cat.text)}>
                    {cat.label}
                  </span>
                  <span className="text-[9px] font-mono text-muted-foreground/50 ml-2">
                    {cat.sub}
                  </span>
                </div>
                <span
                  className={cn(
                    "font-display font-bold text-xl leading-none",
                    catScore != null ? "text-foreground" : "text-muted-foreground/30",
                  )}
                >
                  {catScore ?? "—"}
                </span>
              </div>

              {/* Track + bar */}
              <div className="relative h-2.5 rounded-full bg-border/40 overflow-hidden">
                {catScore != null && (
                  <div
                    className={cn("absolute top-0 left-0 h-full rounded-full transition-all duration-1000 ease-out", cat.bar)}
                    style={{ width: `${barPct}%` }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Threshold ruler */}
      <div className="relative mx-5 mt-3 mb-1 h-7">
        {/* Base line */}
        <div className="absolute inset-x-0 top-0 h-px bg-border/40" />
        {THRESHOLD_TICKS.map(({ pct, label, color }) => {
          // Map score threshold 60–90 into the bar's 0–100% space (50→0%, 100→100%)
          const barPos = ((pct - 50) / 50) * 100;
          return (
            <div
              key={pct}
              className="absolute flex flex-col items-center"
              style={{ left: `${barPos}%`, transform: "translateX(-50%)" }}
            >
              <div className="w-px h-2 bg-border/60 mb-0.5" />
              <span className={cn("text-[7px] font-mono font-bold uppercase leading-none", color)}>
                {label}
              </span>
              <span className="text-[6px] font-mono text-muted-foreground/30 leading-none mt-0.5">
                {pct}+
              </span>
            </div>
          );
        })}
      </div>

      {/* Next-tier progress strip */}
      {nextTier && tierProgressPct != null && (
        <div className="mx-5 mb-4 mt-3 px-3.5 py-2.5 rounded-xl border border-border/50 bg-surface/40">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/70">
              Next tier
            </span>
            <span
              className={cn(
                "text-[9px] font-mono font-bold uppercase tracking-wider",
                nextTierCfg?.color ?? "text-primary",
              )}
            >
              {nextTier.label}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-border/40 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-1000 ease-out bg-primary"
              style={{
                width: `${tierProgressPct}%`,
                background: nextTierCfg?.color
                  ? undefined
                  : "hsl(75 100% 50%)",
              }}
            />
          </div>
          <p className="text-[9px] font-mono text-muted-foreground/40 mt-1.5 text-right">
            {nextTier.pointsNeeded} pt{nextTier.pointsNeeded !== 1 ? "s" : ""} away · {nextTier.threshold} threshold
          </p>
        </div>
      )}
    </div>
  );
}

// ── IQ Score Ring ─────────────────────────────────────────────────────

function ScoreRing({
  score,
  tier,
}: {
  score: number | null | undefined;
  tier?: string | null;
}) {
  const s = score ?? 0;
  const radius = 44;
  const stroke = 5;
  const circumference = 2 * Math.PI * radius;
  const progress = (s / 100) * circumference;
  const size = 110;

  const tierColor = tier ? (TIER_CONFIG[tier]?.color ?? "text-muted-foreground") : null;

  return (
    <div
      className="relative flex items-center justify-center animate-scale-in delay-200"
      style={{ width: size, height: size }}
    >
      <div className="absolute inset-0 rounded-full bg-primary/5 blur-md" />
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="hsl(var(--border))"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${progress} ${circumference}`}
          className="transition-all duration-1000 ease-out"
          style={{ filter: "drop-shadow(0 0 6px hsl(75 100% 50% / 0.6))" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center gap-0">
        <span className="font-display font-bold text-3xl text-primary leading-none animate-count-up delay-300">
          {score ?? "—"}
        </span>
        <span className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mt-1">
          AthleteIQ
        </span>
        {tier && tierColor && (
          <span className={cn("text-[7px] font-mono font-bold uppercase tracking-wider mt-0.5", tierColor)}>
            {tier === "D1 Prospect" ? "D1 Pros." : tier}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────

export default function Dashboard() {
  const { data: dashboard, isLoading: dashLoading } = useGetDashboard();
  const { data: athlete, isLoading: athleteLoading } = useGetAthlete();
  const { data: sessions } = useGetSessions();

  const isLoading = dashLoading || athleteLoading;

  const TIER_STAT: Record<string, { value: string; sub: string; highlight: boolean }> = {
    self_reported:       { value: "Unverified",  sub: "Self-reported",    highlight: false },
    photo_verified:      { value: "Photo ID",    sub: "ID confirmed",     highlight: false },
    performance_pending: { value: "In Review",   sub: "Pending review",   highlight: false },
    verified_athlete:    { value: "Verified",    sub: "Performance cert.", highlight: true  },
    elite_verified:      { value: "Elite",       sub: "Multi-event cert.", highlight: true  },
  };

  // Which metrics actually have data
  const availableMetrics = METRICS.filter((m) =>
    (sessions ?? []).some((s) => {
      const v = (s.metrics as Record<string, number | null> | undefined)?.[m.key];
      return v != null;
    }),
  );

  const [chartMetric, setChartMetric] = useState("forty");
  const [overlayMetric, setOverlayMetric] = useState<string | null>(null);
  const [showOverlayPicker, setShowOverlayPicker] = useState(false);

  const effectiveKey =
    availableMetrics.find((m) => m.key === chartMetric)?.key ??
    availableMetrics[0]?.key ??
    "forty";

  const primaryMeta = METRICS.find((m) => m.key === effectiveKey);
  const overlayMeta = overlayMetric
    ? METRICS.find((m) => m.key === overlayMetric)
    : null;

  // Latest and previous values for the selected metric
  const sessionsWithMetric = (sessions ?? []).filter(
    (s) => (s.metrics as Record<string, number | null> | undefined)?.[effectiveKey] != null,
  );
  const lastSession = sessionsWithMetric[sessionsWithMetric.length - 1];
  const prevSession = sessionsWithMetric[sessionsWithMetric.length - 2];
  const latestVal = lastSession
    ? Number((lastSession.metrics as Record<string, number | null>)[effectiveKey])
    : null;
  const prevVal = prevSession
    ? Number((prevSession.metrics as Record<string, number | null>)[effectiveKey])
    : null;

  const diff = latestVal != null && prevVal != null ? latestVal - prevVal : null;
  const improved =
    diff == null
      ? null
      : primaryMeta?.lowerIsBetter === true
        ? diff < 0
        : primaryMeta?.lowerIsBetter === false
          ? diff > 0
          : null;

  // Percentile context copy
  const p50 = primaryMeta ? PERCENTILE_50[primaryMeta.key] : undefined;
  let percentileCtx: string | null = null;
  if (latestVal != null && p50 != null) {
    const better =
      primaryMeta?.lowerIsBetter === true
        ? latestVal < p50
        : primaryMeta?.lowerIsBetter === false
          ? latestVal > p50
          : null;
    if (better === true)
      percentileCtx = `Above avg — HS football 50th percentile is ${p50} ${primaryMeta?.unit}`;
    else if (better === false)
      percentileCtx = `Below avg — HS football 50th percentile is ${p50} ${primaryMeta?.unit}`;
    else
      percentileCtx = `HS football 50th percentile: ${p50} ${primaryMeta?.unit}`;
  }

  // Personal bests for all metrics
  const bestMetrics = METRICS.map((m) => {
    const vals = (sessions ?? [])
      .map((s) => {
        const v = (s.metrics as Record<string, number | null> | undefined)?.[m.key];
        return v != null ? Number(v) : null;
      })
      .filter((v): v is number => v != null && !isNaN(v));
    if (vals.length === 0) return null;
    const best =
      m.lowerIsBetter === true ? Math.min(...vals) : Math.max(...vals);
    return { metric: m, best };
  }).filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div className="px-4 py-5 space-y-4">
      {/* ── Hero card ── */}
      <div
        className="relative rounded-2xl overflow-hidden card-glow animate-fade-up"
        data-testid="dashboard-page"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
        <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl pointer-events-none" />

        {/*
         * Mobile  (<md): 5-row vertical stack
         * Mobile layout (flex-col, 3 rows + ring):
         *   Row 1 — avatar  |  name (break-words) + badge stacked
         *   Row 2 — school  (full card width, line-clamp-2)
         *   Row 3 — metadata pills [RB]['29][PA]  (full card width, flex-wrap)
         *   Ring  — centered below all rows
         *
         * Desktop (md+): left column [Row 1-3] beside ring on right.
         * School and pills are siblings of the Row 1 container, so they are
         * NEVER constrained by the avatar width — they always span the full
         * card width regardless of badge presence.
         */}
        <div className="relative p-5 flex flex-col md:flex-row md:items-start md:justify-between md:gap-5">

          {/* ── Left: all athlete info ── */}
          <div className="flex-1 min-w-0">
            {isLoading ? (
              <div className="flex items-start gap-3">
                <Skeleton className="w-14 h-14 rounded-full flex-shrink-0" />
                <div className="flex-1 space-y-2 pt-1">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-8 w-40" />
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
            ) : (
              <>
                {/* ── Row 1: avatar  |  name + badge stacked ──
                    items-start so tall names/badges don't float the avatar */}
                <div className="flex items-start gap-3">
                  <div className="w-14 h-14 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-border mt-0.5">
                    {athlete?.profilePhotoUrl ? (
                      <img
                        src={athlete.profilePhotoUrl}
                        alt={athlete.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-surface flex items-center justify-center">
                        <UserCircle size={28} className="text-muted-foreground" />
                      </div>
                    )}
                  </div>

                  {/* Name + badge column — constrained only by avatar + gap */}
                  <div className="min-w-0 flex-1">
                    <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                      Athlete Profile
                    </p>
                    <h2
                      className="font-display font-bold text-3xl text-foreground leading-tight tracking-wide break-words animate-fade-up"
                      data-testid="athlete-name"
                    >
                      {athlete?.name ?? "—"}
                    </h2>
                    {athlete?.verificationTier &&
                      athlete.verificationTier !== "self_reported" &&
                      athlete.verificationTier !== "photo_verified" && (
                        <div className="mt-1.5">
                          <VerifiedBadge tier={athlete.verificationTier as VerificationTier} size="sm" />
                        </div>
                    )}
                  </div>
                </div>

                {/* ── Row 2: school — full card width, 2-line clamp ──
                    Sibling of Row 1, so avatar width has zero influence here */}
                <p className="mt-3 text-sm text-muted-foreground/80 leading-snug line-clamp-2">
                  {athlete?.school ?? "No school set"}
                </p>

                {/* ── Row 3: metadata pills — full card width, wrap freely ──
                    Always visible regardless of badge state */}
                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                  {athlete?.position && (
                    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground tracking-wider">
                      {athlete.position}
                    </span>
                  )}
                  {athlete?.gradClass && (
                    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground tracking-wider">
                      ′{athlete.gradClass.slice(2)}
                    </span>
                  )}
                  {athlete?.state && (
                    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-surface border border-border rounded-md text-muted-foreground tracking-wider">
                      {athlete.state}
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {/* ── Row 5 (mobile) / right column (desktop): AthleteIQ ring ──
              Centred below info on mobile; right-aligned beside info on desktop. */}
          <div className="flex justify-center mt-4 md:mt-0 md:flex-shrink-0">
            {isLoading ? (
              <Skeleton className="w-[110px] h-[110px] rounded-full" />
            ) : (
              <ScoreRing score={dashboard?.athleteIQ} tier={dashboard?.tier} />
            )}
          </div>
        </div>
      </div>

      {/* ── Score breakdown ── */}
      {!isLoading && dashboard?.athleteIQ != null && (
        <ScoreBreakdown
          score={dashboard.athleteIQ}
          tier={dashboard.tier}
          categoryScores={
            dashboard.categoryScores as Record<CategoryKey, number | null> | null | undefined
          }
          nextTier={dashboard.nextTier}
        />
      )}

      {/* ── Commentary ── */}
      {!isLoading && dashboard?.commentary && dashboard.commentary.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-100">
          <div className="px-5 pt-4 pb-1 border-b border-border/60">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
              AthleteIQ · Analysis
            </p>
          </div>
          <ul className="px-5 py-3 space-y-2.5">
            {dashboard.commentary.map((line, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span
                  className="mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0 bg-primary"
                  style={{ boxShadow: "0 0 6px hsl(75 100% 50% / 0.5)" }}
                />
                <p className="text-[11px] font-mono text-muted-foreground leading-relaxed">
                  {line}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Stat pills ── */}
      <div className="grid grid-cols-2 gap-3 animate-fade-up delay-100">
        {[
          { label: "Sessions", value: String(dashboard?.sessionCount ?? 0), sub: "Logged", highlight: false },
          {
            label: "Status",
            ...(TIER_STAT[athlete?.verificationTier ?? "self_reported"] ?? TIER_STAT.self_reported),
          },
        ].map(({ label, value, sub, highlight }) => (
          <div
            key={label}
            className={cn(
              "rounded-xl p-4 border transition-colors",
              highlight
                ? "bg-primary/8 border-primary/25 card-glow-primary"
                : "bg-card border-border card-glow",
            )}
          >
            {isLoading ? (
              <div className="space-y-1.5">
                <Skeleton className="h-2.5 w-16" />
                <Skeleton className="h-7 w-12" />
              </div>
            ) : (
              <>
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                  {label}
                </p>
                <p
                  className={cn(
                    "font-display font-bold text-2xl mt-1 leading-tight",
                    highlight ? "text-primary" : "text-foreground",
                  )}
                >
                  {value}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>
              </>
            )}
          </div>
        ))}
      </div>

      {/* ── Performance Trend chart ── */}
      {availableMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-150">
          {/* Header */}
          <div className="px-5 pt-5 pb-0">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="min-w-0">
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                  Performance Trend
                </p>
                <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
                  {primaryMeta?.label ?? effectiveKey}
                  {overlayMeta && (
                    <span className="text-base text-[hsl(210_90%_65%)] ml-2">
                      + {overlayMeta.label}
                    </span>
                  )}
                </h3>
              </div>

              {/* Latest value + trend */}
              {latestVal != null && (
                <div className="text-right flex-shrink-0">
                  <p className="font-display font-bold text-2xl text-primary leading-none">
                    {formatValue(effectiveKey, latestVal)}
                  </p>
                  {diff != null && improved !== null && (
                    <div className="flex items-center justify-end gap-1 mt-0.5">
                      {improved ? (
                        <TrendingUp size={11} className="text-primary" />
                      ) : (
                        <TrendingDown size={11} className="text-destructive" />
                      )}
                      <span
                        className={cn(
                          "text-[9px] font-mono font-bold",
                          improved ? "text-primary" : "text-destructive",
                        )}
                      >
                        {Math.abs(diff).toFixed(primaryMeta?.decimals ?? 2)}{" "}
                        {primaryMeta?.unit}
                      </span>
                    </div>
                  )}
                  {diff == null && (
                    <p className="text-[9px] font-mono text-muted-foreground mt-0.5">
                      1 session
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Metric pills — horizontal scroll */}
            <div
              className="flex gap-2 overflow-x-auto pb-3"
              style={{ scrollbarWidth: "none" }}
            >
              {availableMetrics.map((m) => (
                <button
                  key={m.key}
                  onClick={() => {
                    setChartMetric(m.key);
                    if (overlayMetric === m.key) setOverlayMetric(null);
                    setShowOverlayPicker(false);
                  }}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest whitespace-nowrap transition-all flex-shrink-0",
                    effectiveKey === m.key
                      ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                      : "bg-surface border border-border text-muted-foreground hover:text-foreground hover:border-primary/30",
                  )}
                >
                  {m.label}
                </button>
              ))}

              {/* Overlay toggle */}
              {availableMetrics.length > 1 && (
                <button
                  onClick={() => setShowOverlayPicker((v) => !v)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest whitespace-nowrap transition-all flex-shrink-0 border",
                    showOverlayPicker
                      ? "bg-[hsl(210_90%_65%)/15] border-[hsl(210_90%_65%)/40] text-[hsl(210_90%_65%)]"
                      : "bg-surface border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {overlayMetric ? "− Compare" : "+ Compare"}
                </button>
              )}
            </div>

            {/* Overlay picker */}
            {showOverlayPicker && (
              <div
                className="flex gap-2 overflow-x-auto pb-3 -mt-1"
                style={{ scrollbarWidth: "none" }}
              >
                <button
                  onClick={() => setOverlayMetric(null)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest whitespace-nowrap transition-all flex-shrink-0 border",
                    !overlayMetric
                      ? "bg-[hsl(210_90%_65%)] text-card border-transparent"
                      : "bg-surface border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  None
                </button>
                {availableMetrics
                  .filter((m) => m.key !== effectiveKey)
                  .map((m) => (
                    <button
                      key={m.key}
                      onClick={() => setOverlayMetric(m.key)}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest whitespace-nowrap transition-all flex-shrink-0 border",
                        overlayMetric === m.key
                          ? "bg-[hsl(210_90%_65%)] text-card border-transparent"
                          : "bg-surface border-border text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
              </div>
            )}
          </div>

          {/* Chart */}
          <div className="px-2 pt-1 pb-3">
            <TrendChart
              sessions={
                (sessions ?? []) as unknown as Array<{
                  date: string;
                  metrics?: Record<string, number | null | undefined>;
                }>
              }
              primaryKey={effectiveKey}
              overlayKey={overlayMetric}
              height={148}
              showPercentile
            />
          </div>

          {/* Percentile context */}
          {percentileCtx && (
            <div className="px-5 pb-4">
              <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
                <span className="text-muted-foreground/50 mr-1">—</span>
                {percentileCtx}
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── Personal Bests ── */}
      {bestMetrics.length > 0 && (
        <div
          className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-200"
          data-testid="stats-grid"
        >
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                All-time
              </p>
              <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
                Personal Bests
              </h3>
            </div>
            <span className="text-[10px] font-mono text-muted-foreground bg-surface px-2 py-1 rounded-md border border-border">
              {bestMetrics.length} metrics
            </span>
          </div>

          <div className="divide-y divide-border/60">
            {bestMetrics.map(({ metric, best }, i) => {
              const allVals = (sessions ?? [])
                .map((s) => {
                  const v = (s.metrics as Record<string, number | null> | undefined)?.[
                    metric.key
                  ];
                  return v != null ? Number(v) : null;
                })
                .filter((v): v is number => v != null && !isNaN(v));

              const latestForMetric = (sessions ?? [])
                .slice()
                .reverse()
                .find(
                  (s) =>
                    (s.metrics as Record<string, number | null> | undefined)?.[
                      metric.key
                    ] != null,
                );
              const latestForMetricVal = latestForMetric
                ? Number(
                    (latestForMetric.metrics as Record<string, number | null>)[
                      metric.key
                    ],
                  )
                : null;

              const isLatestPR =
                latestForMetricVal != null && latestForMetricVal === best;

              const p50val = PERCENTILE_50[metric.key];
              let aboveAvg: boolean | null = null;
              if (p50val != null) {
                aboveAvg =
                  metric.lowerIsBetter === true
                    ? best < p50val
                    : metric.lowerIsBetter === false
                      ? best > p50val
                      : null;
              }

              // Category color dot
              const catCfg = CATEGORY_CONFIG.find((c) =>
                c.label.toLowerCase() === metric.category.toLowerCase()
              );

              return (
                <div
                  key={metric.key}
                  className="flex items-center justify-between px-5 py-3.5 hover:bg-surface/50 transition-colors"
                  data-testid={`stat-${metric.key}`}
                  style={{ animationDelay: `${200 + i * 40}ms` }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        "w-1.5 h-1.5 rounded-full flex-shrink-0",
                        catCfg ? catCfg.bar : "bg-primary/50",
                      )}
                    />
                    <div className="min-w-0">
                      <p className={cn(
                        "text-[9px] font-mono uppercase tracking-widest",
                        catCfg ? catCfg.text : "text-muted-foreground",
                      )}>
                        {metric.category}
                      </p>
                      <p className="text-sm font-semibold text-foreground mt-0.5 truncate">
                        {metric.label}
                      </p>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0 ml-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <p className="font-display font-bold text-xl text-foreground tracking-wide leading-none">
                        {formatValue(metric.key, best)}
                      </p>
                      {isLatestPR && allVals.length > 1 && (
                        <span className="text-[8px] font-mono font-bold px-1 py-0.5 rounded bg-yellow-500/15 text-yellow-400 border border-yellow-500/25">
                          PR
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-end gap-1 mt-0.5">
                      {aboveAvg === true ? (
                        <TrendingUp size={9} className="text-primary" />
                      ) : aboveAvg === false ? (
                        <TrendingDown size={9} className="text-muted-foreground/60" />
                      ) : (
                        <Minus size={9} className="text-muted-foreground/40" />
                      )}
                      <p className="text-[9px] font-mono text-muted-foreground">
                        {aboveAvg === true
                          ? "above avg"
                          : aboveAvg === false
                            ? "below avg"
                            : "no benchmark"}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Empty state ── */}
      {!isLoading && (sessions ?? []).length === 0 && (
        <div className="rounded-2xl bg-card border border-border p-8 text-center card-glow animate-fade-up delay-150">
          <div className="w-12 h-12 rounded-full bg-surface border border-border flex items-center justify-center mx-auto mb-4">
            <TrendingUp size={20} className="text-muted-foreground" />
          </div>
          <p className="text-sm font-semibold text-foreground">No sessions yet</p>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Log your first session to generate your AthleteIQ score and category breakdown.
          </p>
        </div>
      )}
    </div>
  );
}
