import { useState } from "react";
import { useGetDashboard, useGetAthlete, useGetSessions } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { METRICS, PERCENTILE_50, formatValue } from "@/lib/metrics";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import TrendChart from "@/components/TrendChart";
import { UserCircle, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

// ── IQ Score Ring ─────────────────────────────────────────────────────

function ScoreRing({ score }: { score: number | null | undefined }) {
  const s = score ?? 0;
  const radius = 44;
  const stroke = 5;
  const circumference = 2 * Math.PI * radius;
  const progress = (s / 100) * circumference;
  const size = 110;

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

        <div className="relative p-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {!isLoading && (
              <div className="w-14 h-14 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-border">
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
            )}

            <div className="min-w-0 flex-1">
              {isLoading ? (
                <div className="space-y-2 pt-1">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-8 w-36" />
                  <Skeleton className="h-3 w-28" />
                </div>
              ) : (
                <>
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                    Athlete Profile
                  </p>
                  <div className="flex items-center gap-2 flex-wrap mt-0.5">
                    <h2
                      className="font-display font-bold text-3xl text-foreground leading-tight tracking-wide truncate animate-fade-up"
                      data-testid="athlete-name"
                    >
                      {athlete?.name ?? "—"}
                    </h2>
                    {athlete?.verificationTier && athlete.verificationTier !== "self_reported" && athlete.verificationTier !== "photo_verified" && (
                      <VerifiedBadge tier={athlete.verificationTier as VerificationTier} size="sm" />
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mt-0.5 truncate">
                    {athlete?.school ?? "No school set"}
                  </p>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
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
                    {athlete?.age && (
                      <span className="text-[10px] font-mono text-muted-foreground">
                        Age {athlete.age}
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {isLoading ? (
            <Skeleton className="w-[110px] h-[110px] rounded-full flex-shrink-0" />
          ) : (
            <div className="flex-shrink-0">
              <ScoreRing score={dashboard?.athleteIQ} />
            </div>
          )}
        </div>
      </div>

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

              return (
                <div
                  key={metric.key}
                  className="flex items-center justify-between px-5 py-3.5 hover:bg-surface/50 transition-colors"
                  data-testid={`stat-${metric.key}`}
                  style={{ animationDelay: `${200 + i * 40}ms` }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary/50 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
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
                            : metric.lowerIsBetter === true
                              ? "fastest"
                              : metric.lowerIsBetter === false
                                ? "best"
                                : "latest"}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── IQ explainer ── */}
      <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4 animate-fade-up delay-300">
        <div className="flex items-start gap-3">
          <div className="w-6 h-6 rounded-md bg-primary/15 flex items-center justify-center flex-shrink-0 mt-0.5">
            <span className="font-display font-bold text-xs text-primary leading-none">
              IQ
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold text-primary mb-1">
              About AthleteIQ
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Your composite score is calculated from weighted performance
              metrics — speed, explosion, agility, and strength. Log more
              sessions to improve your score over time.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
