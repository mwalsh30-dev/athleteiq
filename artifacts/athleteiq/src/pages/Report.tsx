import { useState, useMemo } from "react";
import {
  useGetSessions,
  useGetAthlete,
  useGetDashboard,
  useGetRankings,
  useGetVerifiedMetrics,
} from "@workspace/api-client-react";
import { METRICS, PERCENTILE_50, formatValue, improvement } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { AppSelect } from "@/components/ui/app-select";
import {
  Printer,
  Shield,
  BadgeCheck,
  TrendingUp,
  TrendingDown,
  Minus,
  Share2,
  ArrowRight,
  CalendarDays,
  Trophy,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import TrendChart from "@/components/TrendChart";
import { cn } from "@/lib/utils";
import { useLocation } from "wouter";

// ── Date range ────────────────────────────────────────────────────────────────

type DateRange = "30d" | "90d" | "6m" | "1y" | "all";

const DATE_RANGE_OPTIONS: { key: DateRange; label: string }[] = [
  { key: "30d", label: "30D" },
  { key: "90d", label: "90D" },
  { key: "6m",  label: "6M"  },
  { key: "1y",  label: "1Y"  },
  { key: "all", label: "All" },
];

function getCutoffDate(range: DateRange): Date | null {
  if (range === "all") return null;
  const days: Record<string, number> = { "30d": 30, "90d": 90, "6m": 180, "1y": 365 };
  return new Date(Date.now() - (days[range] ?? 30) * 86400000);
}

// ── Session helpers ───────────────────────────────────────────────────────────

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
  for (const s of sessions) { const v = getVal(s, key); if (v != null) return v; }
  return null;
}

function getLastVal(sessions: RawSession[], key: string): number | null {
  for (let i = sessions.length - 1; i >= 0; i--) { const v = getVal(sessions[i], key); if (v != null) return v; }
  return null;
}

function getAllTimeBest(sessions: RawSession[], key: string, lowerIsBetter: boolean | null): number | null {
  const vals = sessions
    .map((s) => getVal(s, key))
    .filter((v): v is number => v != null);
  if (!vals.length) return null;
  if (lowerIsBetter === true)  return Math.min(...vals);
  if (lowerIsBetter === false) return Math.max(...vals);
  return vals[vals.length - 1] ?? null;
}

// ── Dotted leader row ─────────────────────────────────────────────────────────

function LeaderRow({
  label,
  value,
  verified,
  isBest,
  highlight,
}: {
  label: string;
  value: string;
  verified?: boolean;
  isBest?: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-1.5 py-1.5">
      <span className={cn(
        "text-sm font-mono shrink-0",
        highlight ? "text-foreground font-semibold" : "text-foreground/80",
      )}>
        {label}
      </span>
      <span className="flex-1 border-b border-dotted border-muted-foreground/20 self-center mb-0.5" />
      <div className="flex items-center gap-1.5 shrink-0">
        {verified && (
          <Shield size={10} className="text-primary/80 flex-shrink-0" />
        )}
        {isBest && !verified && (
          <span className="text-[8px] font-mono font-bold px-1 py-0.5 rounded bg-yellow-500/15 text-yellow-400 border border-yellow-500/20">
            PR
          </span>
        )}
        <span className={cn(
          "text-sm font-mono tabular-nums",
          highlight ? "text-primary font-bold text-base" : "text-foreground",
        )}>
          {value}
        </span>
      </div>
    </div>
  );
}

// ── Section header ────────────────────────────────────────────────────────────

function SectionHeader({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
      <div>
        <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
          {eyebrow}
        </p>
        <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
          {title}
        </h3>
      </div>
      {action}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function Report() {
  const { data: sessions, isLoading } = useGetSessions();
  const { data: athlete }             = useGetAthlete();
  const { data: dashboard }           = useGetDashboard();
  const { data: rankings }            = useGetRankings();
  const { data: verifiedMetrics }     = useGetVerifiedMetrics();
  const [, navigate] = useLocation();

  const [dateRange, setDateRange] = useState<DateRange>("all");
  const [metricKey, setMetricKey] = useState("forty");
  const [copyDone, setCopyDone]   = useState(false);

  // ── Sessions ──────────────────────────────────────────────────────────────

  const allSessions = (sessions ?? []) as unknown as RawSession[];

  const filteredSessions = useMemo<RawSession[]>(() => {
    const cutoff = getCutoffDate(dateRange);
    if (!cutoff) return allSessions;
    const f = allSessions.filter((s) => new Date(s.date) >= cutoff);
    return f.length > 0 ? f : allSessions.slice(-1);
  }, [allSessions, dateRange]);

  const latest = allSessions[allSessions.length - 1];

  // Metrics with at least one session value (all-time)
  const testedMetrics = useMemo(
    () => METRICS.filter((m) => m.category !== "Profile" && allSessions.some((s) => s.metrics?.[m.key] != null)),
    [allSessions],
  );

  // Metrics with 2+ values in filtered range (for progression)
  const progressionMetrics = useMemo(
    () => testedMetrics.filter(
      (m) => filteredSessions.filter((s) => s.metrics?.[m.key] != null).length >= 2,
    ),
    [testedMetrics, filteredSessions],
  );

  // Metrics available for trend chart in current range
  const filteredTestedMetrics = useMemo(
    () => testedMetrics.filter((m) => filteredSessions.some((s) => s.metrics?.[m.key] != null)),
    [testedMetrics, filteredSessions],
  );

  const effectiveKey =
    filteredTestedMetrics.find((m) => m.key === metricKey)?.key ??
    filteredTestedMetrics[0]?.key ??
    testedMetrics[0]?.key ??
    "forty";

  // ── Verified metrics lookup ───────────────────────────────────────────────

  const verifiedByKey = useMemo(() => {
    const map: Record<string, number> = {};
    for (const vm of verifiedMetrics ?? []) {
      const m = METRICS.find((x) => x.key === vm.metricKey);
      if (!m) continue;
      const prev = map[vm.metricKey];
      if (prev == null) { map[vm.metricKey] = vm.value; continue; }
      if (m.lowerIsBetter === true  && vm.value < prev) map[vm.metricKey] = vm.value;
      if (m.lowerIsBetter === false && vm.value > prev) map[vm.metricKey] = vm.value;
    }
    return map;
  }, [verifiedMetrics]);

  // ── Best performances table data ──────────────────────────────────────────

  const bestPerformances = useMemo(() => {
    const cats = ["Speed", "Explosion", "Agility", "Strength"] as const;
    return cats.flatMap((cat) => {
      const catMetrics = testedMetrics.filter((m) => m.category === cat);
      if (!catMetrics.length) return [];
      return [{
        cat,
        rows: catMetrics.map((m) => {
          const sessionBest = getAllTimeBest(allSessions, m.key, m.lowerIsBetter);
          const verifiedVal = verifiedByKey[m.key] ?? null;
          // Use verified value if better, otherwise session best
          let bestVal = sessionBest;
          if (verifiedVal != null) {
            if (sessionBest == null) bestVal = verifiedVal;
            else if (m.lowerIsBetter === true  && verifiedVal < sessionBest) bestVal = verifiedVal;
            else if (m.lowerIsBetter === false && verifiedVal > sessionBest) bestVal = verifiedVal;
          }
          const isVerified = verifiedVal != null && verifiedVal === bestVal;
          return { m, bestVal, isVerified };
        }).filter((r) => r.bestVal != null),
      }];
    }).filter((g) => g.rows.length > 0);
  }, [testedMetrics, allSessions, verifiedByKey]);

  // ── Progression data ──────────────────────────────────────────────────────

  const progressionData = useMemo(() =>
    progressionMetrics.flatMap((m) => {
      const startVal = getFirstVal(filteredSessions, m.key);
      const endVal   = getLastVal(filteredSessions, m.key);
      if (startVal == null || endVal == null || startVal === endVal) return [];
      const delta = endVal - startVal;
      const improved: boolean | null =
        m.lowerIsBetter === null ? null : m.lowerIsBetter ? delta < 0 : delta > 0;
      return [{ m, startVal, endVal, delta, improved }];
    }),
    [progressionMetrics, filteredSessions],
  );

  // ── Verification stats ────────────────────────────────────────────────────

  const verificationStats = useMemo(() => {
    const verifiedCount = Object.keys(verifiedByKey).length;
    const totalTested   = testedMetrics.length;

    // PR count: metrics where latest session = all-time best
    let prCount = 0;
    for (const m of testedMetrics) {
      const allVals = allSessions
        .map((s) => getVal(s, m.key))
        .filter((v): v is number => v != null);
      if (allVals.length < 2) continue;
      const lastVal  = getLastVal(allSessions, m.key);
      const bestVal  = m.lowerIsBetter === true ? Math.min(...allVals) : Math.max(...allVals);
      if (lastVal != null && lastVal === bestVal) prCount++;
    }

    const sources = [...new Set(
      allSessions.map((s) => s.source).filter((s): s is string => !!s && s.trim() !== ""),
    )];

    const sourceLabelMap: Record<string, string> = {
      freelap: "Freelap",
      laser:   "Laser Timing",
      camp:    "Camp",
      combine: "Combine",
      video:   "Video",
      other:   "Other",
    };
    const sourceLabels = sources.map((s) => sourceLabelMap[s] ?? s);

    const verificationRate = totalTested > 0 ? Math.round((verifiedCount / totalTested) * 100) : 0;

    const lastDate = latest?.date
      ? new Date(latest.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
      : null;

    return { verifiedCount, prCount, sourceLabels, verificationRate, lastDate, totalTested };
  }, [testedMetrics, allSessions, latest, verifiedByKey]);

  // ── Rankings position ─────────────────────────────────────────────────────

  const rankingStats = useMemo(() => {
    const board = rankings ?? [];
    const myIdx = board.findIndex((r) => r.isMe);
    if (myIdx < 0) return null;
    const me = board[myIdx];
    const overallRank = myIdx + 1;
    const classBoard  = board.filter((r) => r.gradClass === me.gradClass);
    const classRank   = classBoard.findIndex((r) => r.isMe) + 1;
    const posBoard    = board.filter((r) => r.position === me.position);
    const posRank     = posBoard.findIndex((r) => r.isMe) + 1;
    return { overallRank, classRank, posRank, total: board.length, classTotal: classBoard.length, posTotal: posBoard.length };
  }, [rankings]);

  // ── Share ─────────────────────────────────────────────────────────────────

  function handleShare() {
    if (athlete?.username) {
      const url = `${window.location.origin}/athlete/${athlete.username}`;
      navigator.clipboard.writeText(url).then(() => {
        setCopyDone(true);
        setTimeout(() => setCopyDone(false), 2000);
      });
    } else {
      window.print();
    }
  }

  // ── Tier display ──────────────────────────────────────────────────────────

  function tierLabel(tier: string): string {
    if (tier === "elite_verified")  return "Elite Verified";
    if (tier === "verified_athlete") return "Verified Athlete";
    if (tier === "photo_verified")  return "Photo Verified";
    return "Self Reported";
  }

  // ── Loading / empty ───────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="px-4 py-5 space-y-4">
        <Skeleton className="h-10 rounded-2xl" />
        <Skeleton className="h-52 rounded-2xl" />
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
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
            Log a session to generate your recruiting report.
          </p>
        </div>
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="px-4 py-5 space-y-4 animate-fade-up" data-testid="report-page">

      {/* ── Share / Generate button ── */}
      <button
        onClick={handleShare}
        className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-primary text-primary-foreground font-mono font-bold text-sm uppercase tracking-wider shadow-[0_0_20px_hsl(75_100%_50%_/_0.3)] hover:bg-primary/90 active:scale-[0.98] transition-all"
      >
        <Share2 size={16} />
        {copyDone ? "Link Copied!" : athlete?.username ? "Share Athlete Report" : "Generate Recruiting Report"}
      </button>

      {/* ── Cover / Identity card ── */}
      <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
        <div className="absolute top-0 right-0 w-48 h-48 bg-primary/4 rounded-full blur-3xl pointer-events-none" />
        <div className="relative p-6">
          {/* Report label */}
          <div className="flex items-center justify-between mb-4">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
              AthleteIQ · Recruiting Report
            </p>
            {verificationStats.lastDate && (
              <p className="text-[9px] font-mono text-muted-foreground/50 flex items-center gap-1">
                <CalendarDays size={9} />
                {verificationStats.lastDate}
              </p>
            )}
          </div>

          {/* Name + rating side by side */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display font-bold text-3xl text-foreground tracking-wide leading-tight">
                {athlete?.name ?? "—"}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {[athlete?.position, athlete?.gradClass ? `Class of ${athlete.gradClass}` : null, athlete?.school, athlete?.state]
                  .filter(Boolean).join(" · ")}
              </p>
              {athlete?.verificationTier && athlete.verificationTier !== "self_reported" && (
                <div className="mt-2.5">
                  <VerifiedBadge tier={athlete.verificationTier as VerificationTier} size="sm" />
                </div>
              )}
            </div>

            {dashboard?.athleteIQ != null && (
              <div className="flex-shrink-0 flex flex-col items-center px-4 py-3 rounded-2xl bg-primary/10 border border-primary/25 text-center">
                <span className="font-display font-bold text-4xl text-primary leading-none">
                  {dashboard.athleteIQ}
                </span>
                <span className="text-[8px] font-mono uppercase tracking-widest text-primary/60 mt-1">
                  AthleteIQ
                </span>
              </div>
            )}
          </div>

          {/* Quick stat row */}
          {(verificationStats.totalTested > 0 || dashboard?.athleteIQ != null) && (
            <div className="mt-4 pt-4 border-t border-border/50 grid grid-cols-3 gap-3">
              <div className="text-center">
                <p className="font-display font-bold text-xl text-foreground">
                  {allSessions.length}
                </p>
                <p className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mt-0.5">
                  Sessions
                </p>
              </div>
              <div className="text-center border-x border-border/30">
                <p className="font-display font-bold text-xl text-foreground">
                  {verificationStats.prCount}
                </p>
                <p className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mt-0.5">
                  PRs Set
                </p>
              </div>
              <div className="text-center">
                <p className="font-display font-bold text-xl text-foreground">
                  {rankingStats ? `#${rankingStats.overallRank}` : "—"}
                </p>
                <p className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mt-0.5">
                  Ranked
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Verified Best Performances ── */}
      {bestPerformances.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <SectionHeader
            eyebrow="Combine Metrics"
            title="Best Performances"
            action={
              Object.keys(verifiedByKey).length > 0 ? (
                <div className="flex items-center gap-1 text-[10px] font-mono text-primary/70">
                  <Shield size={10} />
                  <span>{Object.keys(verifiedByKey).length} Verified</span>
                </div>
              ) : undefined
            }
          />
          <div className="px-5 py-3 space-y-4">
            {bestPerformances.map(({ cat, rows }) => (
              <div key={cat}>
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-1">
                  {cat}
                </p>
                {rows.map(({ m, bestVal, isVerified }) => (
                  <LeaderRow
                    key={m.key}
                    label={m.label}
                    value={formatValue(m.key, bestVal)}
                    verified={isVerified}
                    highlight={isVerified}
                  />
                ))}
              </div>
            ))}
          </div>
          {Object.keys(verifiedByKey).length > 0 && (
            <div className="px-5 pb-3">
              <p className="text-[9px] font-mono text-muted-foreground/40 flex items-center gap-1">
                <Shield size={9} />
                Shield icon indicates admin-verified performance
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── Performance Progression ── */}
      {progressionData.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <SectionHeader
            eyebrow={`${DATE_RANGE_OPTIONS.find((r) => r.key === dateRange)?.label ?? "All Time"} progression`}
            title="Performance Progression"
          />
          <div className="divide-y divide-border/50">
            {progressionData.map(({ m, startVal, endVal, delta, improved }) => {
              const startFmt = formatValue(m.key, startVal);
              const endFmt   = formatValue(m.key, endVal);
              const sign     = delta > 0 ? "+" : "";
              const deltaFmt = `${sign}${delta.toFixed(m.decimals)} ${m.unit}`;
              const isGood   = improved === true;
              const isBad    = improved === false;
              return (
                <div key={m.key} className="px-5 py-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                      {m.category} · {m.label}
                    </p>
                    <div className="flex items-center gap-1">
                      {isGood && <TrendingUp size={11} className="text-primary" />}
                      {isBad  && <TrendingDown size={11} className="text-destructive" />}
                      {!isGood && !isBad && <Minus size={11} className="text-muted-foreground" />}
                      <span className={cn(
                        "text-[10px] font-mono font-bold",
                        isGood ? "text-primary" : isBad ? "text-destructive" : "text-muted-foreground",
                      )}>
                        {deltaFmt}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm text-muted-foreground tabular-nums">{startFmt}</span>
                    <div className={cn(
                      "flex-1 h-px",
                      isGood ? "bg-primary/30" : isBad ? "bg-destructive/30" : "bg-border",
                    )} />
                    <ArrowRight size={12} className={cn(
                      isGood ? "text-primary/60" : isBad ? "text-destructive/60" : "text-muted-foreground/40",
                    )} />
                    <div className={cn(
                      "flex-1 h-px",
                      isGood ? "bg-primary/30" : isBad ? "bg-destructive/30" : "bg-border",
                    )} />
                    <span className={cn(
                      "font-display font-bold text-lg tabular-nums",
                      isGood ? "text-primary" : isBad ? "text-destructive" : "text-foreground",
                    )}>
                      {endFmt}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Trend chart ── */}
      {filteredTestedMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 pt-5 pb-3 border-b border-border/50">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                  Performance Trend
                </p>
                <h3 className="font-display font-bold text-xl text-foreground mt-0.5">
                  {METRICS.find((m) => m.key === effectiveKey)?.label ?? effectiveKey}
                </h3>
              </div>
              <AppSelect
                data-testid="select-report-metric"
                value={effectiveKey}
                onChange={setMetricKey}
                options={filteredTestedMetrics.map((m) => ({ value: m.key, label: m.label }))}
                className="text-xs py-1.5 w-36"
              />
            </div>
            {/* Date range chips — compact */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {DATE_RANGE_OPTIONS.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setDateRange(key)}
                  className={cn(
                    "flex-shrink-0 px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider transition-all border",
                    dateRange === key
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-surface border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="px-2 pt-3 pb-2">
            {filteredSessions.filter((s) => s.metrics?.[effectiveKey] != null).length > 1 ? (
              <TrendChart
                sessions={filteredSessions as unknown as Array<{ date: string; metrics?: Record<string, number | null | undefined> }>}
                primaryKey={effectiveKey}
                overlayKey={null}
                height={150}
                showGrid
                showPercentile
              />
            ) : (
              <p className="text-xs text-muted-foreground text-center py-8">
                {filteredSessions.length < 2
                  ? "Try a wider date range to see more data."
                  : "Log more sessions with this metric to see a trend."}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── Data Verification ── */}
      {verificationStats.totalTested > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <SectionHeader eyebrow="Credibility" title="Data Verification" />
          <div className="px-5 py-3 space-y-0">
            <DataRow
              label="Metrics Tested"
              value={`${verificationStats.totalTested}`}
            />
            {verificationStats.verifiedCount > 0 && (
              <DataRow
                label="Verified Metrics"
                value={`${verificationStats.verifiedCount}`}
                icon={<Shield size={11} className="text-primary/70" />}
                positive
              />
            )}
            <DataRow
              label="Personal Records"
              value={`${verificationStats.prCount}`}
              icon={<CheckCircle2 size={11} className="text-primary/50" />}
              positive={verificationStats.prCount > 0}
            />
            <DataRow
              label="Sessions Logged"
              value={`${allSessions.length}`}
            />
            {verificationStats.sourceLabels.length > 0 && (
              <DataRow
                label="Data Sources"
                value={verificationStats.sourceLabels.join(", ")}
              />
            )}
            {verificationStats.verifiedCount > 0 && (
              <DataRow
                label="Verification Rate"
                value={`${verificationStats.verificationRate}%`}
                positive={verificationStats.verificationRate >= 50}
              />
            )}
            {athlete?.verificationTier && athlete.verificationTier !== "self_reported" && (
              <DataRow
                label="Verification Status"
                value={tierLabel(athlete.verificationTier)}
                positive
                icon={<BadgeCheck size={11} className="text-primary/70" />}
              />
            )}
          </div>
        </div>
      )}

      {/* ── Rankings Summary ── */}
      {rankingStats && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <SectionHeader
            eyebrow="Peer Comparison"
            title="Rankings"
            action={
              <button
                onClick={() => navigate("/rankings")}
                className="flex items-center gap-1 text-[10px] font-mono text-primary/70 hover:text-primary transition-colors"
              >
                View all <ChevronRight size={12} />
              </button>
            }
          />
          <div className="px-5 py-3 space-y-0">
            <DataRow
              label="Overall Rank"
              value={`#${rankingStats.overallRank} of ${rankingStats.total}`}
              highlight
            />
            {rankingStats.classRank > 0 && rankingStats.classTotal > 1 && (
              <DataRow
                label={`Class of ${athlete?.gradClass ?? "—"}`}
                value={`#${rankingStats.classRank} of ${rankingStats.classTotal}`}
              />
            )}
            {rankingStats.posRank > 0 && rankingStats.posTotal > 1 && (
              <DataRow
                label={`${athlete?.position ?? "Position"} Ranking`}
                value={`#${rankingStats.posRank} of ${rankingStats.posTotal}`}
              />
            )}
            {dashboard?.athleteIQ != null && (
              <DataRow label="AthleteIQ Rating" value={String(dashboard.athleteIQ)} highlight />
            )}
          </div>
          <div className="px-5 pb-4">
            <button
              onClick={() => navigate("/rankings")}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-surface transition-colors"
            >
              <Trophy size={14} />
              View Full Rankings Board
            </button>
          </div>
        </div>
      )}

      {/* ── Export ── */}
      <button
        data-testid="button-print-report"
        onClick={() => window.print()}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-surface transition-colors"
      >
        <Printer size={15} />
        Export / Print Report
      </button>

    </div>
  );
}

// ── DataRow ───────────────────────────────────────────────────────────────────

function DataRow({
  label,
  value,
  positive,
  highlight,
  icon,
}: {
  label: string;
  value: string;
  positive?: boolean;
  highlight?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-border/40 last:border-0">
      <div className="flex items-center gap-1.5">
        {icon}
        <span className="text-sm text-muted-foreground">{label}</span>
      </div>
      <span className={cn(
        "text-sm font-semibold text-right max-w-[55%] leading-snug",
        highlight   ? "text-primary font-bold" :
        positive === true  ? "text-primary" :
        positive === false ? "text-destructive" :
        "text-foreground",
      )}>
        {value}
      </span>
    </div>
  );
}
