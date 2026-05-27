import { useState, useMemo } from "react";
import { useGetSessions, useGetAthlete, useGetDashboard } from "@workspace/api-client-react";
import { METRICS, PERCENTILE_50, formatValue, improvement } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { AppSelect } from "@/components/ui/app-select";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Printer,
  ArrowUp,
  ArrowDown,
  Shield,
  Star,
  Activity,
  CalendarDays,
  Database,
} from "lucide-react";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import TrendChart from "@/components/TrendChart";
import { cn } from "@/lib/utils";

// ── Date range types + helpers ────────────────────────────────────────────────

type DateRange = "30d" | "90d" | "6m" | "1y" | "all";

const DATE_RANGE_OPTIONS: { key: DateRange; label: string; longLabel: string }[] = [
  { key: "30d", label: "30D",      longLabel: "30 Days" },
  { key: "90d", label: "90D",      longLabel: "90 Days" },
  { key: "6m",  label: "6M",       longLabel: "6 Months" },
  { key: "1y",  label: "1Y",       longLabel: "1 Year" },
  { key: "all", label: "All Time", longLabel: "All Time" },
];

function getCutoffDate(range: DateRange): Date | null {
  if (range === "all") return null;
  const now = new Date();
  const days: Record<string, number> = { "30d": 30, "90d": 90, "6m": 180, "1y": 365 };
  return new Date(now.getTime() - (days[range] ?? 30) * 24 * 60 * 60 * 1000);
}

// ── Session value helpers ─────────────────────────────────────────────────────

type RawSession = {
  date: string;
  source?: string | null;
  metrics?: Record<string, number | null> | null;
};

function getVal(s: RawSession, key: string): number | null {
  const v = s.metrics?.[key];
  return v != null ? Number(v) : null;
}

function getFirstVal(sessions: RawSession[], key: string): number | null {
  for (const s of sessions) {
    const v = getVal(s, key);
    if (v != null) return v;
  }
  return null;
}

function getLastVal(sessions: RawSession[], key: string): number | null {
  for (let i = sessions.length - 1; i >= 0; i--) {
    const v = getVal(sessions[i], key);
    if (v != null) return v;
  }
  return null;
}

// ── Category rating label ─────────────────────────────────────────────────────

function categoryRating(avgScore: number): string {
  if (avgScore >= 6)   return "Elite";
  if (avgScore >= 3)   return "Above Average";
  if (avgScore >= 0.5) return "Average";
  if (avgScore >= -2)  return "Developing";
  return "Needs Work";
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Report() {
  const { data: sessions, isLoading } = useGetSessions();
  const { data: athlete } = useGetAthlete();
  const { data: dashboard } = useGetDashboard();

  const [dateRange, setDateRange] = useState<DateRange>("all");
  const [metricKey, setMetricKey] = useState("forty");
  const [overlayKey, setOverlayKey] = useState<string>("none");

  // ── Filtered sessions for the selected date range ─────────────────────────

  const allSessions = (sessions ?? []) as unknown as RawSession[];

  const filteredSessions = useMemo<RawSession[]>(() => {
    const cutoff = getCutoffDate(dateRange);
    if (!cutoff) return allSessions;
    const filtered = allSessions.filter((s) => new Date(s.date) >= cutoff);
    return filtered.length > 0 ? filtered : allSessions.slice(-1);
  }, [allSessions, dateRange]);

  const latest = allSessions[allSessions.length - 1];
  const previous = allSessions[allSessions.length - 2];

  // ── Tested metrics ────────────────────────────────────────────────────────

  const testedMetrics = useMemo(
    () => METRICS.filter((m) => allSessions.some((s) => s.metrics?.[m.key] != null)),
    [allSessions],
  );

  const filteredTestedMetrics = useMemo(
    () => METRICS.filter((m) => filteredSessions.some((s) => s.metrics?.[m.key] != null)),
    [filteredSessions],
  );

  const effectiveKey =
    filteredTestedMetrics.find((m) => m.key === metricKey)?.key ??
    filteredTestedMetrics[0]?.key ??
    testedMetrics[0]?.key ??
    "forty";

  const effectiveOverlay =
    overlayKey !== "none" && overlayKey !== effectiveKey ? overlayKey : null;

  const primaryMeta = METRICS.find((m) => m.key === effectiveKey);

  // Percentile context
  const p50 = primaryMeta ? PERCENTILE_50[primaryMeta.key] : undefined;
  const latestRangeVal = getLastVal(filteredSessions, effectiveKey);
  let percentileCtx: string | null = null;
  if (latestRangeVal != null && p50 != null) {
    const above =
      primaryMeta?.lowerIsBetter === true
        ? latestRangeVal < p50
        : primaryMeta?.lowerIsBetter === false
          ? latestRangeVal > p50
          : null;
    if (above === true)
      percentileCtx = `Latest is above the HS football average (${p50} ${primaryMeta?.unit})`;
    else if (above === false)
      percentileCtx = `Latest is below the HS football average (${p50} ${primaryMeta?.unit})`;
  }

  // ── Progression analytics ─────────────────────────────────────────────────

  const progressionData = useMemo(() => {
    if (filteredSessions.length < 2) return [];
    return filteredTestedMetrics.flatMap((m) => {
      const sessionsWithMetric = filteredSessions.filter((s) => s.metrics?.[m.key] != null);
      if (sessionsWithMetric.length < 2) return [];

      const startVal = getFirstVal(filteredSessions, m.key)!;
      const endVal   = getLastVal(filteredSessions, m.key)!;
      if (startVal === endVal) return [];

      const delta     = endVal - startVal;
      const pctChange = startVal !== 0 ? (delta / Math.abs(startVal)) * 100 : 0;
      const improved: boolean | null =
        m.lowerIsBetter === null
          ? null
          : m.lowerIsBetter
            ? delta < 0
            : delta > 0;

      return [{
        key:          m.key,
        label:        m.label,
        unit:         m.unit,
        category:     m.category as string,
        lowerIsBetter: m.lowerIsBetter,
        decimals:     m.decimals,
        startVal,
        endVal,
        delta,
        pctChange,
        absDelta: Math.abs(delta),
        absPct:   Math.abs(pctChange),
        improved,
      }];
    });
  }, [filteredSessions, filteredTestedMetrics]);

  // ── Category progression ──────────────────────────────────────────────────

  const categoryProgress = useMemo(() => {
    const cats = ["Speed", "Explosion", "Agility", "Strength"] as const;
    return cats
      .map((cat) => {
        const catMetrics = progressionData.filter(
          (m) => m.category === cat && m.improved !== null,
        );
        if (!catMetrics.length) return null;
        const avgScore =
          catMetrics.reduce((sum, m) => sum + (m.improved ? m.absPct : -m.absPct), 0) /
          catMetrics.length;
        const improvedCount = catMetrics.filter((m) => m.improved).length;
        return {
          cat,
          avgScore,
          improved: avgScore > 0,
          improvedCount,
          total: catMetrics.length,
        };
      })
      .filter(Boolean) as {
        cat: string;
        avgScore: number;
        improved: boolean;
        improvedCount: number;
        total: number;
      }[];
  }, [progressionData]);

  // ── Athlete snapshot stats ────────────────────────────────────────────────

  const snapshotStats = useMemo(() => {
    const improved  = progressionData.filter((m) => m.improved === true);
    const declined  = progressionData.filter((m) => m.improved === false);

    const bestImprovement =
      improved.length > 0
        ? [...improved].sort((a, b) => b.absPct - a.absPct)[0]
        : null;

    // Strongest metric: best absolute performance vs HS average
    let strongestLabel: string | null = null;
    let strongestVal:   string | null = null;
    for (const m of testedMetrics) {
      const val   = getLastVal(allSessions, m.key);
      const p50v  = PERCENTILE_50[m.key];
      if (val == null || p50v == null) continue;
      const above =
        m.lowerIsBetter === true ? val < p50v : m.lowerIsBetter === false ? val > p50v : null;
      if (above === true) {
        strongestLabel = m.label;
        strongestVal   = `${formatValue(m.key, val)}`;
        break;
      }
    }

    return {
      sessionsLogged:    allSessions.length,
      metricsImproved:   improved.length,
      metricsDeclined:   declined.length,
      bestImprovement,
      strongestLabel,
      strongestVal,
    };
  }, [progressionData, testedMetrics, allSessions]);

  // ── Recruiting summary stats ──────────────────────────────────────────────

  const recruitingSummary = useMemo(() => {
    // Count PRs
    let prCount = 0;
    for (const m of testedMetrics) {
      const allVals = allSessions
        .map((s) => {
          const v = s.metrics?.[m.key];
          return v != null ? Number(v) : null;
        })
        .filter((v): v is number => v != null && !isNaN(v));
      if (allVals.length < 2) continue;
      const latest2 = allSessions
        .slice()
        .reverse()
        .find((s) => s.metrics?.[m.key] != null);
      const latestVal = latest2 ? Number(latest2.metrics?.[m.key]) : null;
      const best =
        m.lowerIsBetter === true ? Math.min(...allVals) : Math.max(...allVals);
      if (latestVal != null && latestVal === best) prCount++;
    }

    // Last session date
    const lastDate = latest?.date
      ? new Date(latest.date).toLocaleDateString("en-US", {
          month: "short",
          day:   "numeric",
          year:  "numeric",
        })
      : null;

    // Unique data sources
    const sources = [
      ...new Set(
        allSessions
          .map((s) => s.source)
          .filter((src): src is string => !!src && src.trim() !== ""),
      ),
    ];

    return { prCount, lastDate, sources };
  }, [testedMetrics, allSessions, latest]);

  // ── Loading / empty ───────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="px-4 py-5 space-y-4">
        <Skeleton className="h-10 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  if (!latest) {
    return (
      <div className="px-4 py-5">
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <div className="w-14 h-14 rounded-xl bg-surface border border-border flex items-center justify-center mx-auto mb-4">
            <Printer size={22} className="text-muted-foreground" />
          </div>
          <p className="text-sm font-semibold text-foreground">No report yet</p>
          <p className="text-xs text-muted-foreground mt-1">
            Log a session to generate your performance report.
          </p>
        </div>
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div
      className="px-4 py-5 space-y-4 print:space-y-6 animate-fade-up"
      data-testid="report-page"
    >
      {/* ── Date range chips ── */}
      <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
        {DATE_RANGE_OPTIONS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setDateRange(key)}
            className={cn(
              "flex-shrink-0 px-3.5 py-2 rounded-xl text-[11px] font-mono font-bold uppercase tracking-wider transition-all duration-200 border active:scale-95",
              dateRange === key
                ? "bg-primary text-primary-foreground border-primary shadow-[0_0_14px_hsl(75_100%_50%_/_0.35)]"
                : "bg-surface border-border text-muted-foreground hover:text-foreground hover:border-primary/30",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── Identity card ── */}
      <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/4 rounded-full blur-3xl pointer-events-none" />
        <div className="relative p-6 text-center">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
            Performance Report
          </p>
          <h2 className="font-display font-bold text-4xl text-foreground tracking-wide mt-1 leading-tight">
            {athlete?.name ?? "—"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {[
              athlete?.school,
              athlete?.position,
              athlete?.gradClass ? `Class of ${athlete.gradClass}` : null,
              athlete?.state,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {athlete?.verificationTier &&
            athlete.verificationTier !== "self_reported" &&
            athlete.verificationTier !== "photo_verified" && (
              <div className="mt-3 flex justify-center">
                <VerifiedBadge
                  tier={athlete.verificationTier as VerificationTier}
                  size="md"
                />
              </div>
            )}
          {dashboard?.athleteIQ != null && (
            <div className="inline-flex flex-col items-center mt-4 px-6 py-3 rounded-2xl bg-primary/10 border border-primary/25">
              <span className="font-display font-bold text-5xl text-primary leading-none">
                {dashboard.athleteIQ}
              </span>
              <span className="text-[9px] font-mono uppercase tracking-widest text-primary/60 mt-1.5">
                AthleteIQ Rating
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── Athlete Snapshot ── */}
      <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="px-5 py-4 border-b border-border flex items-center gap-3">
          <Star size={14} className="text-primary flex-shrink-0" />
          <div>
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
              Executive Summary
            </p>
            <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
              Athlete Snapshot
            </h3>
          </div>
        </div>

        <div className="divide-y divide-border/50">
          {dashboard?.athleteIQ != null && (
            <SnapshotRow label="AthleteIQ Rating" value={String(dashboard.athleteIQ)} highlight />
          )}
          {snapshotStats.strongestLabel && snapshotStats.strongestVal && (
            <SnapshotRow
              label="Strongest Metric"
              value={`${snapshotStats.strongestLabel} (${snapshotStats.strongestVal})`}
            />
          )}
          {snapshotStats.bestImprovement && (
            <SnapshotRow
              label="Largest Improvement"
              value={`${snapshotStats.bestImprovement.label} (+${snapshotStats.bestImprovement.absPct.toFixed(1)}%)`}
              positive
            />
          )}
          <SnapshotRow
            label="Sessions Logged"
            value={String(snapshotStats.sessionsLogged)}
          />
          {(snapshotStats.metricsImproved > 0 || snapshotStats.metricsDeclined > 0) && (
            <SnapshotRow
              label="Metrics Improved"
              value={`${snapshotStats.metricsImproved} of ${snapshotStats.metricsImproved + snapshotStats.metricsDeclined}`}
              positive={snapshotStats.metricsImproved > snapshotStats.metricsDeclined}
            />
          )}
        </div>
      </div>

      {/* ── Recruiting Summary ── */}
      <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="px-5 py-4 border-b border-border flex items-center gap-3">
          <Shield size={14} className="text-primary flex-shrink-0" />
          <div>
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
              Credibility &amp; Data Quality
            </p>
            <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
              Recruiting Summary
            </h3>
          </div>
        </div>

        <div className="divide-y divide-border/50">
          <SnapshotRow
            label="Personal Records"
            value={`${recruitingSummary.prCount} metric${recruitingSummary.prCount !== 1 ? "s" : ""}`}
            positive={recruitingSummary.prCount > 0}
          />
          {recruitingSummary.lastDate && (
            <SnapshotRow
              label="Last Performance Update"
              value={recruitingSummary.lastDate}
              icon={<CalendarDays size={11} className="text-muted-foreground/50" />}
            />
          )}
          {recruitingSummary.sources.length > 0 && (
            <SnapshotRow
              label="Data Sources"
              value={recruitingSummary.sources.join(", ")}
              icon={<Database size={11} className="text-muted-foreground/50" />}
            />
          )}
          {athlete?.verificationTier && athlete.verificationTier !== "self_reported" && (
            <SnapshotRow
              label="Verification Status"
              value={
                athlete.verificationTier === "elite_verified"
                  ? "Elite Verified"
                  : athlete.verificationTier === "verified_athlete"
                    ? "Verified Athlete"
                    : "Photo Verified"
              }
              positive
            />
          )}
        </div>
      </div>

      {/* ── Athletic Profile ── */}
      {categoryProgress.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border flex items-center gap-3">
            <Activity size={14} className="text-primary flex-shrink-0" />
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                Performance Categories
              </p>
              <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
                Athletic Profile
              </h3>
            </div>
            <div className="ml-auto">
              <span className="text-[10px] font-mono text-muted-foreground/60 bg-surface border border-border/60 px-2 py-1 rounded-lg">
                {DATE_RANGE_OPTIONS.find((r) => r.key === dateRange)?.longLabel}
              </span>
            </div>
          </div>

          <div className="px-5 py-4 space-y-3">
            {categoryProgress.map(({ cat, avgScore, improved }) => {
              const rating    = categoryRating(avgScore);
              const pctSign   = avgScore >= 0 ? "+" : "";
              const pctLabel  = `${pctSign}${avgScore.toFixed(1)}%`;
              return (
                <div key={cat} className="flex items-center gap-2">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-foreground/70 w-20 flex-shrink-0">
                    {cat}
                  </span>
                  <div className="flex-1 border-b border-dotted border-muted-foreground/20" />
                  <span
                    className={cn(
                      "text-xs font-semibold tracking-wide",
                      improved ? "text-primary" : "text-destructive",
                    )}
                  >
                    {rating}
                  </span>
                  <span
                    className={cn(
                      "text-[10px] font-mono font-bold w-14 text-right",
                      improved ? "text-primary/80" : "text-destructive/80",
                    )}
                  >
                    {pctLabel}
                  </span>
                </div>
              );
            })}

            {dashboard?.athleteIQ != null && (
              <>
                <div className="border-t border-border/60 pt-3 mt-1 flex items-center gap-2">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-foreground/70 w-20 flex-shrink-0">
                    Overall
                  </span>
                  <div className="flex-1 border-b border-dotted border-muted-foreground/20" />
                  <span className="text-xs font-semibold tracking-wide text-foreground">
                    {dashboard.athleteIQ >= 85
                      ? "Elite"
                      : dashboard.athleteIQ >= 75
                        ? "Above Average"
                        : dashboard.athleteIQ >= 60
                          ? "Average"
                          : "Developing"}
                  </span>
                  <span className="text-[10px] font-mono font-bold w-14 text-right text-primary">
                    {dashboard.athleteIQ}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Trend chart ── */}
      {filteredTestedMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 pt-5 pb-4 border-b border-border/50">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="min-w-0">
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                  Performance Trend
                </p>
                <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
                  {primaryMeta?.label ?? effectiveKey}
                  {effectiveOverlay && (
                    <span className="text-base font-display text-muted-foreground ml-2">
                      + {METRICS.find((m) => m.key === effectiveOverlay)?.label}
                    </span>
                  )}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <AppSelect
                data-testid="select-report-metric"
                value={effectiveKey}
                onChange={setMetricKey}
                options={filteredTestedMetrics.map((m) => ({ value: m.key, label: m.label }))}
                className="text-xs py-1.5 w-36"
              />

              {filteredTestedMetrics.length > 1 && (
                <AppSelect
                  value={overlayKey}
                  onChange={setOverlayKey}
                  options={[
                    { value: "none", label: "No comparison" },
                    ...filteredTestedMetrics
                      .filter((m) => m.key !== effectiveKey)
                      .map((m) => ({ value: m.key, label: m.label })),
                  ]}
                  placeholder="Compare with…"
                  className="text-xs py-1.5 w-36"
                />
              )}
            </div>
          </div>

          <div className="px-2 pt-3 pb-2">
            {filteredSessions.filter(
              (s) => s.metrics?.[effectiveKey] != null,
            ).length > 1 ? (
              <TrendChart
                sessions={
                  filteredSessions as unknown as Array<{
                    date: string;
                    metrics?: Record<string, number | null | undefined>;
                  }>
                }
                primaryKey={effectiveKey}
                overlayKey={effectiveOverlay}
                height={190}
                showGrid
                showPercentile
              />
            ) : (
              <p className="text-xs text-muted-foreground text-center py-10">
                {filteredSessions.length < 2
                  ? "No sessions in this date range — try a wider window."
                  : "Log more sessions to see a trend for this metric."}
              </p>
            )}
          </div>

          {percentileCtx && (
            <div className="px-5 pb-4">
              <p className="text-[10px] font-mono text-muted-foreground">
                <span className="text-muted-foreground/40 mr-1">—</span>
                {percentileCtx}
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── Progression analytics ── */}
      {progressionData.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border flex items-center gap-3">
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                Progression
              </p>
              <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
                Range Analytics
              </h3>
            </div>
            <div className="ml-auto">
              <span className="text-[10px] font-mono text-muted-foreground/60 bg-surface border border-border/60 px-2 py-1 rounded-lg">
                {DATE_RANGE_OPTIONS.find((r) => r.key === dateRange)?.longLabel}
              </span>
            </div>
          </div>

          <div className="divide-y divide-border/50">
            {progressionData.map((m, i) => {
              const startFmt = formatValue(m.key, m.startVal);
              const endFmt   = formatValue(m.key, m.endVal);
              const sign     = m.delta > 0 ? "+" : "";
              const deltaFmt = `${sign}${m.delta.toFixed(m.decimals)} ${m.unit}`;
              const pctSign  = m.pctChange >= 0 ? "+" : "";
              const pctFmt   = `${pctSign}${m.pctChange.toFixed(1)}%`;

              const isGood = m.improved === true;
              const isBad  = m.improved === false;

              return (
                <div
                  key={m.key}
                  className="px-5 py-3.5 hover:bg-surface/40 transition-colors animate-fade-up"
                  style={{ animationDelay: `${i * 40}ms` }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                      {m.category} · {m.label}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md",
                          isGood
                            ? "text-primary bg-primary/10 border border-primary/25"
                            : isBad
                              ? "text-destructive bg-destructive/10 border border-destructive/25"
                              : "text-muted-foreground bg-surface border border-border",
                        )}
                      >
                        {pctFmt}
                      </span>
                      {isGood && <ArrowUp size={12} className="text-primary" />}
                      {isBad  && <ArrowDown size={12} className="text-destructive" />}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="text-center">
                      <p className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-wider mb-0.5">
                        Start
                      </p>
                      <p className="font-mono text-sm text-muted-foreground">{startFmt}</p>
                    </div>

                    <div className="flex-1 flex flex-col items-center gap-0.5">
                      <p
                        className={cn(
                          "text-[9px] font-mono font-bold",
                          isGood
                            ? "text-primary"
                            : isBad
                              ? "text-destructive"
                              : "text-muted-foreground",
                        )}
                      >
                        {deltaFmt}
                      </p>
                      <div
                        className={cn(
                          "w-full h-px",
                          isGood ? "bg-primary/30" : isBad ? "bg-destructive/30" : "bg-border",
                        )}
                      />
                      <p
                        className={cn(
                          "text-[8px] font-mono",
                          isGood
                            ? "text-primary/50"
                            : isBad
                              ? "text-destructive/50"
                              : "text-muted-foreground/40",
                        )}
                      >
                        {m.lowerIsBetter ? "lower = better" : "higher = better"}
                      </p>
                    </div>

                    <div className="text-center">
                      <p className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-wider mb-0.5">
                        Now
                      </p>
                      <p
                        className={cn(
                          "font-display font-bold text-lg leading-tight",
                          isGood
                            ? "text-primary"
                            : isBad
                              ? "text-destructive"
                              : "text-foreground",
                        )}
                      >
                        {endFmt}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Metric breakdown (all-time: latest vs prev vs best) ── */}
      {testedMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
              All-Time · Latest vs previous
            </p>
            <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
              Metric Breakdown
            </h3>
          </div>

          <div className="divide-y divide-border/60">
            {testedMetrics.map((m, i) => {
              const curr = (latest.metrics as Record<string, number | null> | undefined)?.[
                m.key
              ] as number | null | undefined;
              const prev = previous
                ? ((previous.metrics as Record<string, number | null> | undefined)?.[
                    m.key
                  ] as number | null | undefined)
                : undefined;
              const imp = improvement(m.key, prev, curr);

              const allVals = allSessions
                .map((s) => {
                  const v = s.metrics?.[m.key];
                  return v != null ? Number(v) : null;
                })
                .filter((v): v is number => v != null && !isNaN(v));

              const best =
                allVals.length === 0
                  ? null
                  : m.lowerIsBetter === true
                    ? Math.min(...allVals)
                    : Math.max(...allVals);

              const mostRecentWithMetric = [...allSessions]
                .reverse()
                .find((s) => s.metrics?.[m.key] != null);
              const displayCurr =
                curr != null ? curr : (mostRecentWithMetric?.metrics?.[m.key] ?? null);

              const isCurrentPR =
                displayCurr != null &&
                best != null &&
                Number(displayCurr) === best &&
                allVals.length > 1;

              const p50val = PERCENTILE_50[m.key];
              let vsAvg: "above" | "below" | null = null;
              if (best != null && p50val != null) {
                vsAvg =
                  m.lowerIsBetter === true
                    ? best < p50val
                      ? "above"
                      : "below"
                    : m.lowerIsBetter === false
                      ? best > p50val
                        ? "above"
                        : "below"
                      : null;
              }

              return (
                <div
                  key={m.key}
                  data-testid={`metric-row-${m.key}`}
                  className="grid items-center px-5 py-3.5 hover:bg-surface/50 transition-colors animate-fade-up"
                  style={{
                    gridTemplateColumns:
                      "minmax(0,1.4fr) minmax(70px,.8fr) minmax(70px,.8fr)",
                    animationDelay: `${i * 40}ms`,
                  }}
                >
                  <div className="min-w-0 pr-3">
                    <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground truncate">
                      {m.category} · {m.label}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <p className="font-display font-bold text-xl text-foreground leading-tight shrink-0">
                        {formatValue(m.key, displayCurr as number)}
                      </p>
                      {imp && imp.improved !== null ? (
                        imp.improved ? (
                          <TrendingUp size={13} className="text-primary shrink-0" />
                        ) : (
                          <TrendingDown size={13} className="text-destructive shrink-0" />
                        )
                      ) : imp ? (
                        <Minus size={13} className="text-muted-foreground shrink-0" />
                      ) : null}
                      {isCurrentPR && (
                        <span className="text-[8px] font-mono font-bold px-1 py-0.5 rounded bg-yellow-500/15 text-yellow-400 border border-yellow-500/25 shrink-0">
                          PR
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">
                      Prev
                    </p>
                    <p className="text-sm font-mono text-muted-foreground mt-0.5">
                      {formatValue(m.key, prev as number)}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">
                      Best
                    </p>
                    <div className="flex flex-col items-end gap-0.5">
                      <p className="text-sm font-mono font-bold text-primary mt-0.5">
                        {formatValue(m.key, best as number)}
                      </p>
                      {vsAvg && (
                        <span
                          className={cn(
                            "text-[8px] font-mono",
                            vsAvg === "above" ? "text-primary/70" : "text-muted-foreground/50",
                          )}
                        >
                          {vsAvg === "above" ? "↑ avg" : "↓ avg"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Export ── */}
      <Button
        data-testid="button-print-report"
        onClick={() => window.print()}
        className="w-full rounded-xl h-12 font-semibold border-border hover:bg-surface transition-colors"
        variant="outline"
      >
        <Printer size={16} className="mr-2" />
        Export / Print Report
      </Button>
    </div>
  );
}

// ── Snapshot row ──────────────────────────────────────────────────────────────

function SnapshotRow({
  label,
  value,
  highlight,
  positive,
  icon,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  positive?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-5 py-3">
      <div className="flex items-center gap-2">
        {icon}
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
      <p
        className={cn(
          "text-sm font-semibold text-right max-w-[55%] leading-snug",
          highlight
            ? "text-primary font-bold text-base"
            : positive === true
              ? "text-primary"
              : positive === false
                ? "text-destructive"
                : "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}
