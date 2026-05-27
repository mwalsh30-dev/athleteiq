import { useState, useMemo } from "react";
import {
  useGetSessions,
  useGetAthlete,
  useGetDashboard,
  useGetRankings,
  useGetVerifiedMetrics,
} from "@workspace/api-client-react";
import { METRICS, formatValue } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { AppSelect } from "@/components/ui/app-select";
import {
  Share2,
  BadgeCheck,
  TrendingUp,
  UserCircle,
  Smartphone,
  Printer,
  X,
  Trophy,
  ChevronRight,
} from "lucide-react";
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

// ── Types & helpers ───────────────────────────────────────────────────────────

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

function getFirstDate(sessions: RawSession[], key: string): string | null {
  for (const s of sessions) { if (getVal(s, key) != null) return s.date; }
  return null;
}

function getLastDate(sessions: RawSession[], key: string): string | null {
  for (let i = sessions.length - 1; i >= 0; i--) {
    if (getVal(sessions[i], key) != null) return sessions[i].date;
  }
  return null;
}

function getAllTimeBest(sessions: RawSession[], key: string, lowerIsBetter: boolean | null): number | null {
  const vals = sessions.map((s) => getVal(s, key)).filter((v): v is number => v != null);
  if (!vals.length) return null;
  if (lowerIsBetter === true)  return Math.min(...vals);
  if (lowerIsBetter === false) return Math.max(...vals);
  return vals[vals.length - 1] ?? null;
}

function fmtMonthYear(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  try {
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  } catch { return null; }
}

const SOURCE_LABELS: Record<string, string> = {
  freelap: "Freelap Timing",
  laser:   "Laser Timing",
  camp:    "Camp Testing",
  combine: "Combine Testing",
  video:   "Video Analysis",
  other:   "Coach Verified",
};

// ── Story Card overlay ────────────────────────────────────────────────────────

function StoryCard({
  name, position, gradClass, school, score, isVerified, photoUrl, topMetrics, onClose,
}: {
  name: string;
  position?: string | null;
  gradClass?: string | null;
  school?: string | null;
  score: number | null;
  isVerified: boolean;
  photoUrl?: string | null;
  topMetrics: Array<{ label: string; value: string; verified: boolean }>;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center gap-4 px-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[300px] rounded-3xl overflow-hidden shadow-2xl"
        style={{ background: "linear-gradient(160deg, #0d1a00 0%, #080808 60%, #0d1a00 100%)" }}
      >
        <div className="h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent" />
        <div className="px-7 pt-7 pb-8 flex flex-col gap-5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
              <span className="text-[11px] font-display font-bold text-primary-foreground leading-none">IQ</span>
            </div>
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/35">AthleteIQ</span>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-14 h-14 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-primary/25 bg-white/5">
              {photoUrl ? (
                <img src={photoUrl} alt={name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <UserCircle size={24} className="text-white/20" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="font-display font-bold text-xl text-white leading-tight">{name}</h2>
                {isVerified && <BadgeCheck size={13} className="text-primary flex-shrink-0" />}
              </div>
              {(position || gradClass) && (
                <p className="text-[11px] font-mono text-white/45 mt-0.5">
                  {[position, gradClass ? `Class of ${gradClass}` : null].filter(Boolean).join(" · ")}
                </p>
              )}
              {school && <p className="text-[10px] text-white/25 mt-0.5 truncate">{school}</p>}
            </div>
          </div>

          {score != null && (
            <div>
              <p className="text-[8px] font-mono uppercase tracking-[0.2em] text-primary/40 mb-1">AthleteIQ Rating</p>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-bold text-6xl text-primary leading-none">{score}</span>
                <span className="text-base font-mono text-white/20">/100</span>
              </div>
            </div>
          )}

          {topMetrics.length > 0 && (
            <div className="border-t border-white/8 pt-4 space-y-2.5">
              <p className="text-[8px] font-mono uppercase tracking-[0.15em] text-white/25 mb-3">Best Performances</p>
              {topMetrics.map(({ label, value, verified }) => (
                <div key={label} className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {verified && <BadgeCheck size={9} className="text-primary flex-shrink-0" />}
                    <span className="text-sm text-white/55 truncate">{label}</span>
                  </div>
                  <span className={cn(
                    "font-mono font-bold text-sm tabular-nums flex-shrink-0",
                    verified ? "text-primary" : "text-white/80"
                  )}>{value}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-white/8">
            <span className="text-[9px] font-mono text-white/18">athleteiq.app</span>
            {isVerified && (
              <span className="flex items-center gap-1 text-[9px] font-mono font-bold text-primary">
                <BadgeCheck size={8} /> Verified Athlete
              </span>
            )}
          </div>
        </div>
      </div>

      <p className="text-[11px] font-mono text-white/25 text-center max-w-[240px] leading-relaxed">
        Screenshot to share · Tap outside to close
      </p>

      <button
        onClick={onClose}
        className="absolute top-5 right-5 w-9 h-9 rounded-full bg-white/8 flex items-center justify-center text-white/40 hover:bg-white/15 transition-colors"
      >
        <X size={16} />
      </button>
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
  const [showStory, setShowStory] = useState(false);

  // ── Sessions ──────────────────────────────────────────────────────────────

  const allSessions = (sessions ?? []) as unknown as RawSession[];

  const filteredSessions = useMemo<RawSession[]>(() => {
    const cutoff = getCutoffDate(dateRange);
    if (!cutoff) return allSessions;
    const f = allSessions.filter((s) => new Date(s.date) >= cutoff);
    return f.length > 0 ? f : allSessions.slice(-1);
  }, [allSessions, dateRange]);

  const latest = allSessions[allSessions.length - 1];

  const testedMetrics = useMemo(
    () => METRICS.filter((m) => m.category !== "Profile" && allSessions.some((s) => s.metrics?.[m.key] != null)),
    [allSessions],
  );

  const progressionMetrics = useMemo(
    () => METRICS.filter((m) =>
      m.category !== "Profile" &&
      allSessions.filter((s) => s.metrics?.[m.key] != null).length >= 2,
    ),
    [allSessions],
  );

  const filteredTestedMetrics = useMemo(
    () => testedMetrics.filter((m) => filteredSessions.some((s) => s.metrics?.[m.key] != null)),
    [testedMetrics, filteredSessions],
  );

  const effectiveKey =
    filteredTestedMetrics.find((m) => m.key === metricKey)?.key ??
    filteredTestedMetrics[0]?.key ??
    testedMetrics[0]?.key ??
    "forty";

  // ── Verified metrics ──────────────────────────────────────────────────────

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

  const verifiedCount = Object.keys(verifiedByKey).length;

  // ── Best performances ─────────────────────────────────────────────────────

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

  // ── Top improvements (all-time, only genuine gains, max 5) ───────────────

  const progressionData = useMemo(() =>
    progressionMetrics
      .flatMap((m) => {
        const startVal = getFirstVal(allSessions, m.key);
        const endVal   = getLastVal(allSessions, m.key);
        if (startVal == null || endVal == null || startVal === endVal) return [];
        const rawDelta = endVal - startVal;
        const improved =
          m.lowerIsBetter === null ? null :
          m.lowerIsBetter ? rawDelta < 0 : rawDelta > 0;
        if (improved !== true) return [];
        const startDate = getFirstDate(allSessions, m.key);
        const endDate   = getLastDate(allSessions, m.key);
        return [{ m, startVal, endVal, absDelta: Math.abs(rawDelta), startDate, endDate }];
      })
      .slice(0, 5),
    [progressionMetrics, allSessions],
  );

  // ── Verification sources ──────────────────────────────────────────────────

  const verificationSources = useMemo(() => {
    const raw = [...new Set(
      allSessions.map((s) => s.source).filter((s): s is string => !!s && s.trim() !== ""),
    )];
    return raw.map((s) => SOURCE_LABELS[s] ?? s);
  }, [allSessions]);

  const isVerified = !!(athlete?.verificationTier &&
    athlete.verificationTier !== "self_reported" &&
    athlete.verificationTier !== "photo_verified");

  // ── Trend chart stats ─────────────────────────────────────────────────────

  const effectiveMeta = METRICS.find((m) => m.key === effectiveKey) ?? null;
  const chartCurrentVal = getLastVal(allSessions, effectiveKey);
  const chartBestVal    = getAllTimeBest(allSessions, effectiveKey, effectiveMeta?.lowerIsBetter ?? null);
  const chartFirstVal   = getFirstVal(allSessions, effectiveKey);
  const chartRawDelta   = chartCurrentVal != null && chartFirstVal != null ? chartCurrentVal - chartFirstVal : null;
  const chartImproved   =
    chartRawDelta != null && effectiveMeta?.lowerIsBetter != null
      ? effectiveMeta.lowerIsBetter ? chartRawDelta < 0 : chartRawDelta > 0
      : null;

  // ── Rankings (only meaningful samples) ───────────────────────────────────

  const rankingStats = useMemo(() => {
    const board = rankings ?? [];
    const myIdx = board.findIndex((r) => r.isMe);
    if (myIdx < 0) return null;
    const me = board[myIdx];
    const classBoard = board.filter((r) => r.gradClass === me.gradClass);
    const classRank  = classBoard.findIndex((r) => r.isMe) + 1;
    const posBoard   = board.filter((r) => r.position === me.position);
    const posRank    = posBoard.findIndex((r) => r.isMe) + 1;
    return { classRank, classTotal: classBoard.length, posRank, posTotal: posBoard.length };
  }, [rankings]);

  // ── Story card metrics ────────────────────────────────────────────────────

  const storyMetrics = useMemo(() => {
    const all = bestPerformances.flatMap(({ rows }) =>
      rows.map(({ m, bestVal, isVerified: rowVerified }) => ({
        label: m.label,
        value: formatValue(m.key, bestVal!),
        verified: rowVerified,
      }))
    );
    return [...all.filter((r) => r.verified), ...all.filter((r) => !r.verified)].slice(0, 5);
  }, [bestPerformances]);

  // ── Share ─────────────────────────────────────────────────────────────────

  function handleShare() {
    const url = athlete?.username
      ? `${window.location.origin}/athlete/${athlete.username}`
      : window.location.href;
    if (navigator.share) {
      navigator.share({ title: `${athlete?.name ?? "Athlete"} — AthleteIQ`, url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(url).then(() => {
        setCopyDone(true);
        setTimeout(() => setCopyDone(false), 2000);
      });
    }
  }

  // ── Loading / empty ───────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="px-4 py-5 space-y-4">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-52 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    );
  }

  if (!latest) {
    return (
      <div className="px-4 py-5">
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <div className="w-14 h-14 rounded-xl bg-surface border border-border flex items-center justify-center mx-auto mb-4">
            <Trophy size={22} className="text-muted-foreground" />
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

      {/* Story Card overlay */}
      {showStory && (
        <StoryCard
          name={athlete?.name ?? "Athlete"}
          position={athlete?.position}
          gradClass={athlete?.gradClass}
          school={athlete?.school}
          score={dashboard?.athleteIQ ?? null}
          isVerified={isVerified}
          photoUrl={athlete?.profilePhotoUrl}
          topMetrics={storyMetrics}
          onClose={() => setShowStory(false)}
        />
      )}

      {/* ── 1. Identity Card ─────────────────────────────────────────────── */}
      <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="h-px bg-gradient-to-r from-primary/20 via-primary/60 to-primary/20" />
        <div className="p-5">
          <div className="flex items-start gap-4">
            {/* Avatar */}
            <div className="w-[72px] h-[72px] rounded-full overflow-hidden flex-shrink-0 ring-2 ring-primary/25 bg-surface">
              {athlete?.profilePhotoUrl ? (
                <img src={athlete.profilePhotoUrl} alt={athlete.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <UserCircle size={30} className="text-muted-foreground" />
                </div>
              )}
            </div>

            {/* Identity */}
            <div className="flex-1 min-w-0 pt-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display font-bold text-2xl text-foreground leading-tight tracking-wide">
                  {athlete?.name ?? "—"}
                </h2>
                {isVerified && <BadgeCheck size={16} className="text-primary flex-shrink-0" />}
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">
                {[athlete?.position, athlete?.gradClass ? `Class of ${athlete.gradClass}` : null]
                  .filter(Boolean).join(" · ")}
              </p>
              {athlete?.school && (
                <p className="text-xs text-muted-foreground/50 mt-0.5 truncate">{athlete.school}</p>
              )}
            </div>

            {/* AthleteIQ Score */}
            {dashboard?.athleteIQ != null && (
              <div className="flex-shrink-0 flex flex-col items-center px-3.5 py-2.5 rounded-xl bg-primary/10 border border-primary/25 text-center">
                <span className="font-display font-bold text-4xl text-primary leading-none">
                  {dashboard.athleteIQ}
                </span>
                <span className="text-[8px] font-mono uppercase tracking-widest text-primary/60 mt-1">
                  AthleteIQ
                </span>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-border/40 flex items-center justify-between">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/40">
              AthleteIQ · Recruiting Report
            </p>
            {latest.date && (
              <p className="text-[9px] font-mono text-muted-foreground/30">
                {fmtMonthYear(latest.date)}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── 2. Best Verified Performances ────────────────────────────────── */}
      {bestPerformances.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border/60 flex items-center justify-between">
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                Combine Metrics
              </p>
              <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
                Best Performances
              </h3>
            </div>
            {verifiedCount > 0 && (
              <span className="flex items-center gap-1 text-[9px] font-mono font-bold text-primary">
                <BadgeCheck size={10} /> {verifiedCount} Verified
              </span>
            )}
          </div>

          {bestPerformances.map(({ cat, rows }) => (
            <div key={cat}>
              <div className="px-5 py-1.5 bg-surface/30 border-b border-border/25">
                <p className="text-[9px] font-mono uppercase tracking-[0.14em] text-muted-foreground/40">
                  {cat}
                </p>
              </div>
              {rows.map(({ m, bestVal, isVerified: rowVerified }) => (
                <div
                  key={m.key}
                  className="flex items-center justify-between px-5 py-3 border-b border-border/20 last:border-0"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {rowVerified
                      ? <BadgeCheck size={11} className="text-primary flex-shrink-0" />
                      : <div className="w-[11px] flex-shrink-0" />
                    }
                    <span className={cn(
                      "text-sm",
                      rowVerified ? "text-foreground font-medium" : "text-foreground/65",
                    )}>
                      {m.label}
                    </span>
                  </div>
                  <span className={cn(
                    "font-mono font-bold tabular-nums flex-shrink-0",
                    rowVerified ? "text-primary text-base" : "text-foreground text-sm",
                  )}>
                    {formatValue(m.key, bestVal!)}
                  </span>
                </div>
              ))}
            </div>
          ))}

          {verifiedCount > 0 && (
            <div className="px-5 py-2.5 border-t border-border/20 bg-surface/20">
              <p className="text-[9px] font-mono text-muted-foreground/30 flex items-center gap-1">
                <BadgeCheck size={9} className="text-primary/35" />
                Verified mark indicates admin-confirmed performance
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── 3. Top Improvements ──────────────────────────────────────────── */}
      {progressionData.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border/60">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
              All-time development
            </p>
            <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
              Top Improvements
            </h3>
          </div>
          <div className="divide-y divide-border/25">
            {progressionData.map(({ m, startVal, endVal, absDelta, startDate, endDate }) => (
              <div key={m.key} className="px-5 py-4">
                <div className="flex items-center justify-between mb-2.5">
                  <p className="text-sm font-semibold text-foreground">{m.label}</p>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <TrendingUp size={11} className="text-primary" />
                    <span className="text-[11px] font-mono font-bold text-primary whitespace-nowrap">
                      {m.lowerIsBetter === true ? "↓ " : "↑ "}{absDelta.toFixed(m.decimals ?? 2)} {m.unit}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm text-muted-foreground tabular-nums">
                    {formatValue(m.key, startVal)}
                  </span>
                  <div className="flex-1 h-px bg-primary/20" />
                  <span className="font-mono font-bold text-base text-primary tabular-nums">
                    {formatValue(m.key, endVal)}
                  </span>
                </div>
                {(startDate || endDate) && (
                  <p className="text-[10px] font-mono text-muted-foreground/35 mt-1.5">
                    {[fmtMonthYear(startDate), fmtMonthYear(endDate)].filter(Boolean).join(" → ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── 4. Performance Trend Chart ───────────────────────────────────── */}
      {filteredTestedMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 pt-5 pb-3 border-b border-border/50">
            {/* Metric selector */}
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                  Performance Trend
                </p>
                <h3 className="font-display font-bold text-xl text-foreground mt-0.5">
                  {effectiveMeta?.label ?? effectiveKey}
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

            {/* Current / Best / Change stats */}
            {chartCurrentVal != null && (
              <div className="grid grid-cols-3 gap-2 mb-4">
                <div className="text-center py-2 rounded-lg bg-surface/60 border border-border/50">
                  <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-0.5">Current</p>
                  <p className="font-mono font-bold text-sm text-foreground leading-none tabular-nums">
                    {formatValue(effectiveKey, chartCurrentVal)}
                  </p>
                </div>
                <div className="text-center py-2 rounded-lg bg-primary/8 border border-primary/20">
                  <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-0.5">Best</p>
                  <p className="font-mono font-bold text-sm text-primary leading-none tabular-nums">
                    {chartBestVal != null ? formatValue(effectiveKey, chartBestVal) : "—"}
                  </p>
                </div>
                <div className="text-center py-2 rounded-lg bg-surface/60 border border-border/50">
                  <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-0.5">Change</p>
                  <p className={cn(
                    "font-mono font-bold text-sm leading-none tabular-nums",
                    chartImproved === true ? "text-primary" :
                    chartImproved === false ? "text-destructive" :
                    "text-foreground",
                  )}>
                    {chartRawDelta != null && effectiveMeta != null
                      ? `${chartRawDelta > 0 ? "+" : ""}${chartRawDelta.toFixed(effectiveMeta.decimals)} ${effectiveMeta.unit}`
                      : "—"}
                  </p>
                </div>
              </div>
            )}

            {/* Date range chips */}
            <div className="flex gap-1.5">
              {DATE_RANGE_OPTIONS.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setDateRange(key)}
                  className={cn(
                    "flex-1 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider transition-all border",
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
                height={140}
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

      {/* ── 5. Verified Data ─────────────────────────────────────────────── */}
      {(isVerified || verifiedCount > 0 || verificationSources.length > 0) && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border/60 flex items-center justify-between">
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Credibility</p>
              <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Verified Data</h3>
            </div>
            {isVerified && (
              <span className="flex items-center gap-1.5 text-[10px] font-mono font-bold text-primary px-2.5 py-1.5 rounded-full bg-primary/10 border border-primary/25">
                <BadgeCheck size={11} /> Verified Athlete
              </span>
            )}
          </div>
          <div className="px-5 py-4 space-y-4">
            {verificationSources.length > 0 && (
              <div>
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-2.5">
                  Verification Sources
                </p>
                <ul className="space-y-2">
                  {verificationSources.map((src) => (
                    <li key={src} className="flex items-center gap-2 text-sm text-foreground/75">
                      <div className="w-1 h-1 rounded-full bg-primary/60 flex-shrink-0" />
                      {src}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {verifiedCount > 0 && (
              <p className="text-[11px] font-mono text-muted-foreground/45">
                {verifiedCount} metric{verifiedCount !== 1 ? "s" : ""} reviewed and confirmed by AthleteIQ
              </p>
            )}
            {!isVerified && verifiedCount === 0 && verificationSources.length === 0 && (
              <p className="text-sm text-muted-foreground/50 py-1">
                Submit evidence to begin verification.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── 6. Rankings (only meaningful samples ≥ 5) ───────────────────── */}
      {rankingStats && (rankingStats.classTotal >= 5 || rankingStats.posTotal >= 5) && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border/60 flex items-center justify-between">
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Peer Comparison</p>
              <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Rankings</h3>
            </div>
            <button
              onClick={() => navigate("/rankings")}
              className="flex items-center gap-1 text-[10px] font-mono text-primary/70 hover:text-primary transition-colors"
            >
              View all <ChevronRight size={12} />
            </button>
          </div>
          <div className="px-5 divide-y divide-border/30">
            {rankingStats.classTotal >= 5 && (
              <div className="flex items-center justify-between py-3">
                <span className="text-sm text-muted-foreground">
                  Class of {athlete?.gradClass ?? "—"}
                </span>
                <span className="text-sm font-bold text-primary">
                  #{rankingStats.classRank} of {rankingStats.classTotal}
                </span>
              </div>
            )}
            {rankingStats.posTotal >= 5 && (
              <div className="flex items-center justify-between py-3">
                <span className="text-sm text-muted-foreground">
                  {athlete?.position ?? "Position"} Ranking
                </span>
                <span className="text-sm font-bold text-foreground">
                  #{rankingStats.posRank} of {rankingStats.posTotal}
                </span>
              </div>
            )}
            {dashboard?.athleteIQ != null && (
              <div className="flex items-center justify-between py-3">
                <span className="text-sm text-muted-foreground">AthleteIQ Rating</span>
                <span className="text-sm font-bold text-primary">{dashboard.athleteIQ}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── 7. Export / Share ────────────────────────────────────────────── */}
      <div className="space-y-2 pb-2">
        <button
          onClick={handleShare}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-primary text-primary-foreground font-mono font-bold text-sm uppercase tracking-wider shadow-[0_0_20px_hsl(75_100%_50%_/_0.25)] hover:bg-primary/90 active:scale-[0.98] transition-all"
        >
          <Share2 size={16} />
          {copyDone ? "Link Copied!" : "Share Profile Link"}
        </button>

        <div className="flex gap-2">
          <button
            onClick={() => setShowStory(true)}
            className="flex-1 flex flex-col items-center justify-center gap-1 py-3.5 rounded-2xl border border-border bg-card text-muted-foreground hover:text-foreground hover:border-primary/30 hover:bg-surface transition-all"
          >
            <Smartphone size={16} />
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider">Story Card</span>
          </button>
          <button
            data-testid="button-print-report"
            onClick={() => window.print()}
            className="flex-1 flex flex-col items-center justify-center gap-1 py-3.5 rounded-2xl border border-border bg-card text-muted-foreground hover:text-foreground hover:border-primary/30 hover:bg-surface transition-all"
          >
            <Printer size={16} />
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider">Save as PDF</span>
          </button>
        </div>
      </div>

    </div>
  );
}
