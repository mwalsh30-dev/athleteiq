import { useState } from "react";
import {
  useGetDashboard,
  useGetAthlete,
  useGetSessions,
  useGetVerifiedMetrics,
} from "@workspace/api-client-react";
import type { VerifiedMetric } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { METRICS, PERCENTILE_50, formatValue } from "@/lib/metrics";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import TrendChart from "@/components/TrendChart";
import {
  UserCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  BadgeCheck,
  ChevronRight,
  Clock,
  Info,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
} from "@/components/ui/drawer";

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatShortDate(iso: string): string {
  const parts = iso.slice(0, 10).split("-").map(Number);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${months[(parts[1] ?? 1) - 1]} ${parts[2]}, ${parts[0]}`;
}

const SOURCE_LABELS: Record<string, string> = {
  freelap: "Freelap / OVR",
  laser:   "Laser Timing",
  camp:    "Camp",
  combine: "Combine",
  video:   "Video",
  other:   "Other",
};

// ── Tier configuration ───────────────────────────────────────────────────────

const TIER_CONFIG: Record<string, {
  color: string; bg: string; border: string; desc: string; min: number;
}> = {
  Elite: {
    color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/25",
    desc: "Top 5% of high school athletes nationwide. Multiple D1 offers expected.", min: 90,
  },
  "D1 Prospect": {
    color: "text-primary", bg: "bg-primary/10", border: "border-primary/25",
    desc: "Division I prospect. Strong all-around combine profile at the scholarship level.", min: 80,
  },
  Varsity: {
    color: "text-sky-400", bg: "bg-sky-500/10", border: "border-sky-500/25",
    desc: "Quality varsity performer. Recruitable at the D2 and D3 level.", min: 70,
  },
  Developmental: {
    color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/25",
    desc: "Solid foundation with room to grow. Consistent training unlocks higher tiers.", min: 60,
  },
  Beginner: {
    color: "text-violet-400", bg: "bg-violet-500/10", border: "border-violet-500/25",
    desc: "Building the athletic foundation. Early consistent training drives rapid gains.", min: 50,
  },
  Developing: {
    color: "text-muted-foreground", bg: "bg-muted/20", border: "border-border",
    desc: "Early in development. Focus on your lowest category to move up fastest.", min: 0,
  },
};

// ── Category configuration ───────────────────────────────────────────────────

const CATEGORY_CONFIG = [
  { key: "speed"     as const, label: "Speed",     sub: "40-Yard · 10-Yd Split",        bar: "bg-primary",    text: "text-primary",    color: "hsl(75 100% 50%)"  },
  { key: "explosion" as const, label: "Explosion",  sub: "Vertical · Broad Jump",        bar: "bg-violet-500", text: "text-violet-400", color: "hsl(265 90% 65%)"  },
  { key: "agility"   as const, label: "Agility",    sub: "Shuttle · L-Drill",            bar: "bg-sky-500",    text: "text-sky-400",    color: "hsl(200 90% 60%)"  },
  { key: "strength"  as const, label: "Strength",   sub: "Power Clean · Bench · Squat",  bar: "bg-orange-500", text: "text-orange-400", color: "hsl(25 100% 55%)"  },
] as const;

type CategoryKey = "speed" | "explosion" | "agility" | "strength";

const TIER_LADDER = [
  { label: "Beginner" }, { label: "Developmental" }, { label: "Varsity" },
  { label: "D1 Prospect" }, { label: "Elite" },
] as const;

// ── Verified metric detail drawer ────────────────────────────────────────────

function VerifiedDetailDrawer({
  metric,
  onClose,
}: {
  metric: VerifiedMetric | null;
  onClose: () => void;
}) {
  const meta = metric ? METRICS.find((m) => m.key === metric.metricKey) : null;

  return (
    <Drawer open={metric !== null} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent className="max-h-[70vh]">
        <div className="mx-auto w-12 h-1.5 flex-shrink-0 rounded-full bg-muted mt-4 mb-2" />

        {metric && (
          <div className="px-5 pb-8 pt-2 space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <BadgeCheck size={14} className="text-primary" />
                  <span className="text-[9px] font-mono uppercase tracking-widest text-primary font-bold">
                    Verified Performance
                  </span>
                </div>
                <p className="font-display font-bold text-3xl text-foreground leading-none">
                  {formatValue(metric.metricKey, metric.value)}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  {meta?.label ?? metric.metricKey}
                </p>
              </div>
            </div>

            {/* Source + date grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-card border border-border p-3.5">
                <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1.5">
                  Verified Source
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {SOURCE_LABELS[metric.source] ?? metric.source}
                </p>
              </div>
              <div className="rounded-xl bg-card border border-border p-3.5">
                <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1.5">
                  Verified On
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {formatShortDate(metric.verifiedAt)}
                </p>
              </div>
            </div>

            {/* Notes */}
            {metric.notes && (
              <div className="rounded-xl bg-card border border-border p-3.5">
                <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1.5">
                  Notes
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {metric.notes}
                </p>
              </div>
            )}

            {/* Explanation */}
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-primary/5 border border-primary/15">
              <ChevronRight size={11} className="text-primary mt-0.5 flex-shrink-0" />
              <p className="text-[10px] font-mono text-muted-foreground/70 leading-relaxed">
                Verified performances are reviewed by the AthleteIQ team and trusted by college coaches.
              </p>
            </div>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}

// ── Metric history drawer ────────────────────────────────────────────────────

type SessionRow = { date: string; value: number; kind: "verified" | "self-reported"; source?: string };

function MetricHistoryDrawer({
  metricKey,
  sessions,
  verifiedMetrics,
  onClose,
}: {
  metricKey: string | null;
  sessions: Array<{ date: string; metrics: unknown }>;
  verifiedMetrics: VerifiedMetric[];
  onClose: () => void;
}) {
  const [showFullHistory, setShowFullHistory] = useState(false);
  const meta = metricKey ? METRICS.find((m) => m.key === metricKey) : null;

  // ── Build deduplicated rows ──────────────────────────────────────────────
  const rows: SessionRow[] = [];
  if (meta && metricKey) {
    const verifiedForKey = verifiedMetrics.filter((v) => v.metricKey === metricKey);
    const verifiedSigs = new Set(
      verifiedForKey.map((vm) => `${vm.verifiedAt.slice(0, 10)}:${vm.value}`),
    );
    for (const s of sessions) {
      const raw = (s.metrics as Record<string, number | null> | undefined)?.[metricKey];
      if (raw == null || isNaN(Number(raw))) continue;
      const val = Number(raw);
      const date = s.date as string;
      if (!verifiedSigs.has(`${date}:${val}`)) {
        rows.push({ date, value: val, kind: "self-reported" });
      }
    }
    for (const vm of verifiedForKey) {
      rows.push({ date: vm.verifiedAt.slice(0, 10), value: vm.value, kind: "verified", source: vm.source });
    }
    rows.sort((a, b) => b.date.localeCompare(a.date)); // newest first
  }

  // ── Summary stats ────────────────────────────────────────────────────────
  const p50val = meta ? PERCENTILE_50[meta.key] : undefined;
  const allValues = rows.map((r) => r.value);
  const verifiedRows = rows.filter((r) => r.kind === "verified");

  const currentBest = allValues.length === 0 ? null
    : meta?.lowerIsBetter === true  ? Math.min(...allValues)
    : meta?.lowerIsBetter === false ? Math.max(...allValues)
    : rows[0]?.value ?? null;

  const currentBestRow = currentBest !== null
    ? rows.find((r) => r.value === currentBest) ?? null
    : null;

  const verifiedValues = verifiedRows.map((r) => r.value);
  const verifiedBest = verifiedValues.length === 0 ? null
    : meta?.lowerIsBetter === true  ? Math.min(...verifiedValues)
    : meta?.lowerIsBetter === false ? Math.max(...verifiedValues)
    : verifiedValues[0] ?? null;

  const chronoRows = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const oldestRow  = chronoRows[0] ?? null;

  let improvement: number | null = null;
  let pctImprovement: number | null = null;
  let improved: boolean | null = null;
  if (currentBest !== null && oldestRow && oldestRow.value !== currentBest && rows.length > 1) {
    const delta = currentBest - oldestRow.value;
    improvement    = meta?.lowerIsBetter === true ? -delta : delta; // positive = athlete got better
    pctImprovement = Math.abs(delta / oldestRow.value * 100);
    improved       = improvement > 0 ? true : improvement < 0 ? false : null;
  }

  let aboveAvg: boolean | null = null;
  if (currentBest !== null && p50val != null && meta) {
    aboveAvg = meta.lowerIsBetter === true  ? currentBest < p50val
             : meta.lowerIsBetter === false ? currentBest > p50val
             : null;
  }

  // ── Progression milestones ───────────────────────────────────────────────
  // First entry + verified entries in between + last entry (≤5 total)
  const milestones: SessionRow[] = [];
  if (chronoRows.length >= 1) {
    milestones.push(chronoRows[0]!);
    for (const r of chronoRows.slice(1, -1)) {
      if (r.kind === "verified") milestones.push(r);
    }
    if (chronoRows.length > 1) milestones.push(chronoRows[chronoRows.length - 1]!);
  }
  const displayMilestones = milestones.length > 5
    ? [milestones[0]!, ...milestones.slice(-4)]
    : milestones;

  // ── Formatting helpers ───────────────────────────────────────────────────
  function fmtImprovement() {
    if (improvement === null || !meta) return "—";
    const sign = improvement >= 0 ? "+" : "−";
    return `${sign}${Math.abs(improvement).toFixed(meta.decimals)} ${meta.unit}`;
  }

  function fmtDateRange() {
    const first = oldestRow?.date;
    const last  = rows[0]?.date;
    if (!first || !last || first === last) return null;
    const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    const fmt = (d: string) => {
      const p = d.slice(0, 10).split("-").map(Number);
      return `${months[(p[1] ?? 1) - 1]} ${p[0]}`;
    };
    return `${fmt(first)} → ${fmt(last)}`;
  }

  return (
    <Drawer
      open={metricKey !== null}
      onOpenChange={(open) => {
        if (!open) { setShowFullHistory(false); onClose(); }
      }}
    >
      <DrawerContent className="max-h-[82vh]">
        <div className="mx-auto w-12 h-1.5 flex-shrink-0 rounded-full bg-muted mt-4 mb-2" />

        {meta && (
          <div className="px-5 pb-8 pt-2 overflow-y-auto">
            {/* Header */}
            <div className="mb-4">
              <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-0.5">
                {meta.category}
              </p>
              <h3 className="font-display font-bold text-2xl text-foreground leading-tight">
                {meta.label}
              </h3>
            </div>

            {rows.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No data recorded yet.</p>
            ) : (
              <div className="space-y-3">

                {/* ── Recruiter summary card ─────────────────────────────── */}
                <div className="rounded-xl border border-border bg-card overflow-hidden">
                  {/* Current best — hero row */}
                  <div className="px-4 pt-3.5 pb-3 border-b border-border/50">
                    <p className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-1 leading-none">
                      Current Best
                    </p>
                    <div className="flex items-end justify-between gap-3">
                      <span className="font-display font-bold text-3xl text-foreground tabular-nums leading-none">
                        {currentBest !== null ? formatValue(meta.key, currentBest) : "—"}
                      </span>
                      {aboveAvg !== null && (
                        <span className={cn(
                          "text-[9px] font-mono font-medium mb-0.5 inline-flex items-center gap-0.5",
                          aboveAvg ? "text-primary/80" : "text-muted-foreground/60",
                        )}>
                          {aboveAvg
                            ? <><TrendingUp size={9} /> Above Average</>
                            : <><TrendingDown size={9} /> Below Average</>}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 3-stat grid */}
                  <div className="grid grid-cols-3 divide-x divide-border/50">
                    <div className="px-3 py-2.5">
                      <p className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-1 leading-none">
                        Verified Best
                      </p>
                      {verifiedBest !== null ? (
                        <div className="flex items-center gap-0.5">
                          <span className="font-display font-bold text-[15px] text-primary tabular-nums leading-none">
                            {formatValue(meta.key, verifiedBest)}
                          </span>
                          <BadgeCheck size={9} className="text-primary flex-shrink-0 mb-0.5" />
                        </div>
                      ) : (
                        <span className="text-[9px] font-mono text-muted-foreground/35">None yet</span>
                      )}
                    </div>

                    <div className="px-3 py-2.5">
                      <p className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-1 leading-none">
                        Improvement
                      </p>
                      {improvement !== null ? (
                        <span className={cn(
                          "font-display font-bold text-[15px] tabular-nums leading-none",
                          improved === true  ? "text-primary"
                          : improved === false ? "text-destructive"
                          : "text-foreground",
                        )}>
                          {fmtImprovement()}
                        </span>
                      ) : (
                        <span className="text-[9px] font-mono text-muted-foreground/35">
                          {rows.length === 1 ? "1 entry" : "—"}
                        </span>
                      )}
                    </div>

                    <div className="px-3 py-2.5">
                      <p className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-1 leading-none">
                        Span
                      </p>
                      <span className="text-[9px] font-mono text-foreground/70 leading-tight">
                        {fmtDateRange() ?? formatShortDate(rows[0]!.date)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* ── Progression timeline ───────────────────────────────── */}
                {displayMilestones.length >= 2 && (
                  <div className="rounded-xl border border-border bg-card px-4 py-3 space-y-2">
                    <p className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground/40">
                      Progression
                    </p>
                    <div className="flex items-center flex-wrap gap-y-1">
                      {displayMilestones.map((m, i) => (
                        <div key={i} className="flex items-center">
                          <span className={cn(
                            "font-display font-bold text-sm tabular-nums",
                            m.kind === "verified" ? "text-primary" : "text-foreground",
                          )}>
                            {formatValue(meta.key, m.value)}
                            {m.kind === "verified" && (
                              <BadgeCheck size={8} className="text-primary inline ml-0.5 mb-0.5" />
                            )}
                          </span>
                          {i < displayMilestones.length - 1 && (
                            <ChevronRight size={11} className="text-muted-foreground/25 mx-1 flex-shrink-0" />
                          )}
                        </div>
                      ))}
                    </div>
                    {pctImprovement !== null && improved !== null && (
                      <p className={cn(
                        "text-[9px] font-mono",
                        improved ? "text-primary/70" : "text-muted-foreground/40",
                      )}>
                        {improved
                          ? `↑ ${pctImprovement.toFixed(1)}% improvement since first entry`
                          : `↓ ${pctImprovement.toFixed(1)}% decline since first entry`
                        }
                      </p>
                    )}
                  </div>
                )}

                {/* ── Full history toggle ────────────────────────────────── */}
                <button
                  type="button"
                  onClick={() => setShowFullHistory((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-border bg-card hover:bg-surface/50 transition-colors"
                >
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-muted-foreground/60">
                    {showFullHistory ? "Hide Full History" : `View Full History (${rows.length})`}
                  </span>
                  <ChevronRight size={13} className={cn(
                    "text-muted-foreground/40 transition-transform duration-200",
                    showFullHistory && "rotate-90",
                  )} />
                </button>

                {/* ── Full history list ──────────────────────────────────── */}
                {showFullHistory && (
                  <div className="divide-y divide-border/50 rounded-xl border border-border overflow-hidden">
                    {rows.map((r, i) => {
                      const isBest = r.value === currentBest && r.date === currentBestRow?.date;
                      return (
                        <div key={i} className={cn(
                          "flex items-center justify-between px-4 py-3 bg-card gap-4",
                          isBest && "bg-primary/5",
                        )}>
                          {/* Left: date + trust */}
                          <div className="flex items-start gap-2.5 min-w-0">
                            <Clock size={11} className="text-muted-foreground/40 flex-shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-[11px] font-mono text-foreground/80 leading-none">
                                  {formatShortDate(r.date)}
                                </p>
                                {isBest && (
                                  <span className="text-[7px] font-mono font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-primary/15 text-primary leading-none">
                                    Best
                                  </span>
                                )}
                              </div>
                              {r.kind === "verified" ? (
                                <div className="mt-0.5">
                                  <span className="inline-flex items-center gap-0.5 text-[8px] font-mono font-bold text-primary">
                                    <BadgeCheck size={7} /> Verified
                                  </span>
                                  {r.source && (
                                    <p className="text-[8px] font-mono text-muted-foreground/40 mt-0.5 truncate">
                                      {SOURCE_LABELS[r.source] ?? r.source}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[8px] font-mono text-muted-foreground/40 mt-0.5 block">
                                  Self Reported
                                </span>
                              )}
                            </div>
                          </div>
                          {/* Right: value */}
                          <span className={cn(
                            "font-display font-bold text-lg tabular-nums leading-none flex-shrink-0",
                            r.kind === "verified" ? "text-primary" : "text-foreground",
                          )}>
                            {formatValue(meta.key, r.value)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

              </div>
            )}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}

// ── Score detail modal ───────────────────────────────────────────────────────

function ScoreDetailModal({
  open, onClose, score, tier, categoryScores,
}: {
  open: boolean;
  onClose: () => void;
  score: number | null | undefined;
  tier: string | null | undefined;
  categoryScores: Record<CategoryKey, number | null> | null | undefined;
}) {
  const tierCfg = tier ? (TIER_CONFIG[tier] ?? TIER_CONFIG.Developing) : null;
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm mx-auto rounded-2xl bg-card border border-border p-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-4 border-b border-border/60">
          <DialogTitle className="font-display font-bold text-xl text-foreground tracking-wide">
            AthleteIQ Breakdown
          </DialogTitle>
          <div className="flex items-center gap-3 mt-1">
            <span className="font-display font-bold text-4xl text-primary leading-none">{score ?? "—"}</span>
            <span className="text-sm font-mono text-muted-foreground/50">/ 100</span>
            {tierCfg && tier && (
              <span className={cn("ml-auto text-[10px] font-mono font-bold px-2.5 py-1 rounded-full border uppercase tracking-wider", tierCfg.bg, tierCfg.border, tierCfg.color)}>
                {tier}
              </span>
            )}
          </div>
        </DialogHeader>
        <div className="px-5 py-4 space-y-3.5">
          {CATEGORY_CONFIG.map((cat) => {
            const s = categoryScores?.[cat.key] ?? null;
            const barPct = s != null ? Math.max(0, Math.min(100, ((s - 50) / 50) * 100)) : 0;
            return (
              <div key={cat.key}>
                <div className="flex items-center justify-between mb-1.5">
                  <div>
                    <span className={cn("text-[10px] font-mono font-bold uppercase tracking-widest", cat.text)}>{cat.label}</span>
                    <span className="text-[9px] font-mono text-muted-foreground/50 ml-2">{cat.sub}</span>
                  </div>
                  <span className={cn("font-display font-bold text-xl leading-none", s != null ? "text-foreground" : "text-muted-foreground/30")}>
                    {s ?? "—"}
                  </span>
                </div>
                <div className="relative h-2 rounded-full bg-border/40 overflow-hidden">
                  {s != null && <div className={cn("absolute top-0 left-0 h-full rounded-full transition-all duration-700", cat.bar)} style={{ width: `${barPct}%` }} />}
                </div>
              </div>
            );
          })}
        </div>
        <div className="px-5 pb-5 pt-2 border-t border-border/40">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-2">How it's calculated</p>
          <p className="text-[11px] text-muted-foreground/70 leading-relaxed">
            AthleteIQ is a composite score from 50–100. Each metric is normalized against high-school football
            benchmarks and weighted by your position. Speed carries the most weight for skill positions;
            Strength weighs more for linemen. Scores update every time you log a session.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Score breakdown card ─────────────────────────────────────────────────────

function ScoreBreakdown({
  score, tier, categoryScores, nextTier,
}: {
  score: number;
  tier: string | null | undefined;
  categoryScores: Record<CategoryKey, number | null> | null | undefined;
  nextTier?: { label: string; threshold: number; pointsNeeded: number } | null;
}) {
  const tierCfg = tier ? (TIER_CONFIG[tier] ?? TIER_CONFIG.Developing) : null;
  const tierProgressPct = nextTier ? Math.max(5, Math.round(((10 - nextTier.pointsNeeded) / 10) * 100)) : null;
  const nextTierCfg = nextTier ? (TIER_CONFIG[nextTier.label] ?? null) : null;

  const scoredCats = CATEGORY_CONFIG
    .filter((cat) => categoryScores?.[cat.key] != null)
    .map((cat) => ({ cat, s: categoryScores![cat.key]! }))
    .sort((a, b) => b.s - a.s);

  const topTraits = scoredCats.filter(({ s }) => s >= 75).map(({ cat, s }) => ({
    cat, label: s >= 90 ? "Elite" : s >= 82 ? "Above Avg" : "Strong",
  }));
  const devAreas = scoredCats.filter(({ s }) => s < 65);

  return (
    <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-100" data-testid="score-breakdown">
      <div className="px-5 pt-5 pb-4 border-b border-border/60">
        <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">AthleteIQ · Score Breakdown</p>
        <div className="flex items-start justify-between gap-3 mt-1">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display font-bold text-4xl text-primary leading-none">{score}</span>
              <span className="text-base font-mono text-muted-foreground/50 leading-none mt-1">/ 100</span>
            </div>
            {scoredCats.length > 0 && (
              <div className="mt-2.5 space-y-2">
                {topTraits.length > 0 && (
                  <div>
                    <p className="text-[8px] font-mono uppercase tracking-widest text-primary/60 mb-1">Top Traits</p>
                    <ul className="space-y-0.5">
                      {topTraits.map(({ cat, label }) => (
                        <li key={cat.key} className="flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full flex-shrink-0" style={{ background: cat.color, boxShadow: `0 0 4px ${cat.color}` }} />
                          <span className="text-[11px] font-mono text-foreground/80">{label} {cat.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {devAreas.length > 0 && (
                  <div>
                    <p className="text-[8px] font-mono uppercase tracking-widest text-amber-400/70 mb-1">Development Area</p>
                    <ul className="space-y-0.5">
                      {devAreas.map(({ cat }) => (
                        <li key={cat.key} className="flex items-center gap-1.5">
                          <span className="w-1 h-1 rounded-full bg-amber-400/50 flex-shrink-0" />
                          <span className="text-[11px] font-mono text-muted-foreground">{cat.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {topTraits.length === 0 && devAreas.length === 0 && tierCfg && (
                  <p className="text-xs text-muted-foreground leading-relaxed max-w-[220px]">{tierCfg.desc}</p>
                )}
              </div>
            )}
          </div>
          {tierCfg && tier && (
            <span className={cn("flex-shrink-0 text-[10px] font-mono font-bold px-3 py-1.5 rounded-full border uppercase tracking-wider", tierCfg.bg, tierCfg.border, tierCfg.color)}>
              {tier}
            </span>
          )}
        </div>
      </div>

      <div className="px-5 pt-4 pb-2 space-y-4">
        {CATEGORY_CONFIG.map((cat) => {
          const catScore = categoryScores?.[cat.key] ?? null;
          const barPct = catScore != null ? Math.max(0, Math.min(100, ((catScore - 50) / 50) * 100)) : 0;
          return (
            <div key={cat.key}>
              <div className="flex items-center justify-between mb-1.5">
                <div>
                  <span className={cn("text-[10px] font-mono font-bold uppercase tracking-widest", cat.text)}>{cat.label}</span>
                  <span className="text-[9px] font-mono text-muted-foreground/50 ml-2">{cat.sub}</span>
                </div>
                <span className={cn("font-display font-bold text-xl leading-none", catScore != null ? "text-foreground" : "text-muted-foreground/30")}>
                  {catScore ?? "—"}
                </span>
              </div>
              <div className="relative h-2.5 rounded-full bg-border/40 overflow-hidden">
                {catScore != null && <div className={cn("absolute top-0 left-0 h-full rounded-full transition-all duration-1000 ease-out", cat.bar)} style={{ width: `${barPct}%` }} />}
              </div>
            </div>
          );
        })}
      </div>

      <div className="px-5 pt-4 pb-5 border-t border-border/40 mt-2">
        <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-3">Tier Progression</p>
        <div className="flex flex-wrap gap-2">
          {TIER_LADDER.map(({ label: t }) => {
            const cfg = TIER_CONFIG[t] ?? TIER_CONFIG.Developing;
            const isActive = tier === t;
            return (
              <span key={t} className={cn("inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold uppercase tracking-wider border transition-all duration-200", isActive ? cn(cfg.bg, cfg.border, cfg.color) : "bg-surface/20 border-border/25 text-muted-foreground/25")}>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-current flex-shrink-0" />}
                {t}
              </span>
            );
          })}
        </div>
      </div>

      {nextTier && tierProgressPct != null && (
        <div className="mx-5 mb-4 mt-3 px-3.5 py-2.5 rounded-xl border border-border/50 bg-surface/40">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/70">Next tier</span>
            <span className={cn("text-[9px] font-mono font-bold uppercase tracking-wider", nextTierCfg?.color ?? "text-primary")}>{nextTier.label}</span>
          </div>
          <div className="h-1.5 rounded-full bg-border/40 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-1000 ease-out bg-primary" style={{ width: `${tierProgressPct}%` }} />
          </div>
          <p className="text-[9px] font-mono text-muted-foreground/40 mt-1.5 text-right">
            {nextTier.pointsNeeded} pt{nextTier.pointsNeeded !== 1 ? "s" : ""} away · {nextTier.threshold} threshold
          </p>
        </div>
      )}
    </div>
  );
}

// ── Avatar with error fallback ───────────────────────────────────────────────

function AvatarCell({ url, name }: { url?: string | null; name?: string | null }) {
  const [err, setErr] = useState(false);
  return url && !err ? (
    <img src={url} alt={name ?? ""} loading="lazy" decoding="async" className="w-full h-full object-cover" onError={() => setErr(true)} />
  ) : (
    <div className="w-full h-full bg-surface flex items-center justify-center">
      <UserCircle size={28} className="text-muted-foreground" />
    </div>
  );
}

// ── Score Ring (tappable) ────────────────────────────────────────────────────

function ScoreRing({ score, tier, onClick }: { score: number | null | undefined; tier?: string | null; onClick?: () => void }) {
  const s = score ?? 0;
  const radius = 44;
  const stroke = 5;
  const circumference = 2 * Math.PI * radius;
  const progress = (s / 100) * circumference;
  const size = 110;
  const tierColor = tier ? (TIER_CONFIG[tier]?.color ?? "text-muted-foreground") : null;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("relative flex items-center justify-center animate-scale-in delay-200 rounded-full transition-transform duration-150", onClick && "active:scale-95 hover:opacity-90 cursor-pointer")}
      style={{ width: size, height: size }}
      aria-label="View AthleteIQ score breakdown"
    >
      <div className="absolute inset-0 rounded-full bg-primary/5 blur-md" />
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="hsl(var(--border))" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="hsl(var(--primary))" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${progress} ${circumference}`} className="transition-all duration-1000 ease-out" style={{ filter: "drop-shadow(0 0 6px hsl(75 100% 50% / 0.6))" }} />
      </svg>
      <div className="absolute flex flex-col items-center gap-0">
        <span className="font-display font-bold text-3xl text-primary leading-none animate-count-up delay-300">{score ?? "—"}</span>
        <span className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mt-1">AthleteIQ</span>
        {tier && tierColor && (
          <span className={cn("text-[7px] font-mono font-bold uppercase tracking-wider mt-0.5", tierColor)}>
            {tier === "D1 Prospect" ? "D1 Pros." : tier}
          </span>
        )}
      </div>
      {onClick && (
        <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 text-[8px] font-mono text-muted-foreground/40 whitespace-nowrap">
          tap for details
        </span>
      )}
    </button>
  );
}

// ── Dashboard ────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { data: dashboard, isLoading: dashLoading } = useGetDashboard();
  const { data: athlete, isLoading: athleteLoading } = useGetAthlete();
  const { data: sessions } = useGetSessions();
  const { data: verifiedMetrics } = useGetVerifiedMetrics();

  const isLoading = dashLoading || athleteLoading;

  const [scoreModalOpen, setScoreModalOpen] = useState(false);
  const [selectedVerified, setSelectedVerified] = useState<VerifiedMetric | null>(null);
  const [selectedMetricKey, setSelectedMetricKey] = useState<string | null>(null);
  const [trustInfoOpen, setTrustInfoOpen] = useState(false);

  const TIER_STAT: Record<string, { value: string; sub: string; highlight: boolean }> = {
    self_reported:       { value: "Unverified",        sub: "No evidence on file",      highlight: false },
    photo_verified:      { value: "ID Verified",        sub: "Identity confirmed",       highlight: false },
    performance_pending: { value: "Under Review",       sub: "Evidence submitted",       highlight: false },
    verified_athlete:    { value: "Athlete Verified",   sub: "Certified performance",    highlight: true  },
    elite_verified:      { value: "Elite Verified",     sub: "Multi-event certified",    highlight: true  },
  };

  // Metrics that have at least one session value
  const availableMetrics = METRICS.filter((m) =>
    (sessions ?? []).some((s) => (s.metrics as Record<string, number | null> | undefined)?.[m.key] != null),
  );

  const [chartMetric, setChartMetric] = useState("forty");
  const [overlayMetric, setOverlayMetric] = useState<string | null>(null);
  const [showOverlayPicker, setShowOverlayPicker] = useState(false);

  const effectiveKey = availableMetrics.find((m) => m.key === chartMetric)?.key ?? availableMetrics[0]?.key ?? "forty";
  const primaryMeta = METRICS.find((m) => m.key === effectiveKey);
  const overlayMeta = overlayMetric ? METRICS.find((m) => m.key === overlayMetric) : null;

  const sessionsWithMetric = (sessions ?? []).filter(
    (s) => (s.metrics as Record<string, number | null> | undefined)?.[effectiveKey] != null,
  );
  const lastSession = sessionsWithMetric[sessionsWithMetric.length - 1];
  const prevSession = sessionsWithMetric[sessionsWithMetric.length - 2];
  const latestVal = lastSession ? Number((lastSession.metrics as Record<string, number | null>)[effectiveKey]) : null;
  const prevVal = prevSession ? Number((prevSession.metrics as Record<string, number | null>)[effectiveKey]) : null;
  const diff = latestVal != null && prevVal != null ? latestVal - prevVal : null;
  const improved = diff == null ? null
    : primaryMeta?.lowerIsBetter === true ? diff < 0
    : primaryMeta?.lowerIsBetter === false ? diff > 0
    : null;

  // Friendly benchmark comparison
  const p50 = primaryMeta ? PERCENTILE_50[primaryMeta.key] : undefined;
  const benchmarkComparison = (() => {
    if (latestVal == null || p50 == null || primaryMeta == null) return null;
    const absDiff = Math.abs(latestVal - p50).toFixed(primaryMeta.decimals);
    const better = primaryMeta.lowerIsBetter === true ? latestVal < p50 : primaryMeta.lowerIsBetter === false ? latestVal > p50 : null;
    const dirWord = primaryMeta.lowerIsBetter === true ? (better ? "faster" : "slower") : primaryMeta.lowerIsBetter === false ? (better ? "higher" : "lower") : (better ? "better" : "below");
    return { p50, absDiff, better, dirWord, unit: primaryMeta.unit };
  })();

  // Last session for the stat pill
  const lastAnySession = sessions && sessions.length > 0 ? sessions[sessions.length - 1] : null;

  // ── Verified + self-reported bests for Personal Bests section ──────────────

  const verifiedByMetricKey: Record<string, VerifiedMetric> = Object.fromEntries(
    (verifiedMetrics ?? []).map((vm) => [vm.metricKey, vm]),
  );

  const selfReportedBests: Record<string, { value: number; date: string }> = {};
  for (const m of METRICS) {
    const withVals = (sessions ?? [])
      .map((s) => {
        const v = (s.metrics as Record<string, number | null> | undefined)?.[m.key];
        return v != null ? { val: Number(v), date: s.date as string } : null;
      })
      .filter((x): x is { val: number; date: string } => x !== null && !isNaN(x.val));
    if (!withVals.length) continue;
    const best = m.lowerIsBetter === true ? Math.min(...withVals.map((x) => x.val)) : Math.max(...withVals.map((x) => x.val));
    const bestEntry = withVals.find((x) => x.val === best);
    if (bestEntry) selfReportedBests[m.key] = { value: best, date: bestEntry.date };
  }

  // All metrics that appear in either verified OR self-reported
  const personalBestMetrics = METRICS.filter(
    (m) => m.key in verifiedByMetricKey || m.key in selfReportedBests,
  ).map((m) => ({
    metric: m,
    verified: verifiedByMetricKey[m.key] ?? null,
    selfReported: selfReportedBests[m.key] ?? null,
  }));

  return (
    <div className="px-4 py-5 space-y-4">
      {/* ── Hero card ── */}
      <div className="relative rounded-2xl overflow-hidden card-glow animate-fade-up" data-testid="dashboard-page">
        <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
        <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
        <div className="relative p-5 flex items-start gap-4">
          {/* LEFT: identity */}
          <div className="flex-1 min-w-0">
            {isLoading ? (
              <div className="flex items-start gap-3">
                <Skeleton className="w-14 h-14 rounded-full flex-shrink-0" />
                <div className="flex-1 space-y-2 pt-1">
                  <Skeleton className="h-3 w-20" /><Skeleton className="h-6 w-36" />
                  <Skeleton className="h-3 w-40" /><Skeleton className="h-3 w-28" />
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start gap-3">
                  <div className="w-14 h-14 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-border">
                    <AvatarCell key={athlete?.profilePhotoUrl} url={athlete?.profilePhotoUrl} name={athlete?.name} />
                  </div>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground leading-none mb-1">Athlete Profile</p>
                    <h2 className="font-display font-bold text-xl text-foreground leading-tight tracking-wide break-words animate-fade-up" data-testid="athlete-name">
                      {athlete?.name ?? "—"}
                    </h2>
                  </div>
                </div>
                <p className="mt-2 text-sm text-muted-foreground/80 leading-snug line-clamp-2">{athlete?.school ?? "No school set"}</p>
                {(athlete?.position || athlete?.gradClass || athlete?.state) && (
                  <p className="mt-1 text-[11px] text-muted-foreground/55 leading-snug font-mono">
                    {[athlete?.position, athlete?.gradClass ? `Class of ${athlete.gradClass}` : null, athlete?.state].filter(Boolean).join(" • ")}
                  </p>
                )}
                {athlete?.verificationTier && athlete.verificationTier !== "self_reported" && athlete.verificationTier !== "photo_verified" && (
                  <div className="mt-2">
                    <VerifiedBadge tier={athlete.verificationTier as VerificationTier} size="sm" />
                  </div>
                )}
              </>
            )}
          </div>
          {/* RIGHT: score ring */}
          <div className="flex-shrink-0 flex items-start justify-center pt-6">
            {isLoading ? (
              <Skeleton className="w-[110px] h-[110px] rounded-full" />
            ) : (
              <ScoreRing
                score={dashboard?.athleteIQ}
                tier={dashboard?.tier}
                onClick={dashboard?.athleteIQ != null ? () => setScoreModalOpen(true) : undefined}
              />
            )}
          </div>
        </div>
      </div>

      {/* ── Score detail modal ── */}
      <ScoreDetailModal
        open={scoreModalOpen}
        onClose={() => setScoreModalOpen(false)}
        score={dashboard?.athleteIQ}
        tier={dashboard?.tier}
        categoryScores={dashboard?.categoryScores as Record<CategoryKey, number | null> | null | undefined}
      />

      {/* ── Score breakdown card ── */}
      {!isLoading && dashboard?.athleteIQ != null && (
        <ScoreBreakdown
          score={dashboard.athleteIQ}
          tier={dashboard.tier}
          categoryScores={dashboard.categoryScores as Record<CategoryKey, number | null> | null | undefined}
          nextTier={dashboard.nextTier}
        />
      )}

      {/* ── Commentary ── */}
      {!isLoading && dashboard?.commentary && dashboard.commentary.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-100">
          <div className="px-5 pt-4 pb-1 border-b border-border/60">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">AthleteIQ · Analysis</p>
          </div>
          <ul className="px-5 py-3 space-y-2.5">
            {dashboard.commentary.map((line, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0 bg-primary" style={{ boxShadow: "0 0 6px hsl(75 100% 50% / 0.5)" }} />
                <p className="text-[11px] font-mono text-muted-foreground leading-relaxed">{line}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Stat pills ── */}
      <div className="grid grid-cols-2 gap-3 animate-fade-up delay-100">
        {/* Sessions Logged */}
        <div className="rounded-xl p-4 border bg-card border-border card-glow">
          {isLoading ? (
            <div className="space-y-1.5"><Skeleton className="h-2.5 w-16" /><Skeleton className="h-7 w-12" /><Skeleton className="h-2.5 w-20" /></div>
          ) : (
            <>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Sessions Logged</p>
              <p className="font-display font-bold text-2xl mt-1 leading-tight text-foreground">{dashboard?.sessionCount ?? 0}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {lastAnySession ? `Last: ${formatShortDate(lastAnySession.date as string)}` : "No sessions yet"}
              </p>
            </>
          )}
        </div>

        {/* Verification Status */}
        {(() => {
          const statCfg = TIER_STAT[athlete?.verificationTier ?? "self_reported"] ?? TIER_STAT.self_reported;
          return (
            <div className={cn("rounded-xl p-4 border transition-colors", statCfg.highlight ? "bg-primary/8 border-primary/25 card-glow-primary" : "bg-card border-border card-glow")}>
              {isLoading ? (
                <div className="space-y-1.5"><Skeleton className="h-2.5 w-16" /><Skeleton className="h-7 w-12" /><Skeleton className="h-2.5 w-20" /></div>
              ) : (
                <>
                  <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Status</p>
                  <p className={cn("font-display font-bold text-xl mt-1 leading-tight", statCfg.highlight ? "text-primary" : "text-foreground")}>{statCfg.value}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{statCfg.sub}</p>
                </>
              )}
            </div>
          );
        })()}
      </div>

      {/* ── Performance Trend ── */}
      {availableMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-150">
          <div className="px-5 pt-5 pb-0">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="min-w-0">
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Performance Trend</p>
                <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
                  {primaryMeta?.label ?? effectiveKey}
                  {overlayMeta && <span className="text-base text-[hsl(210_90%_65%)] ml-2">+ {overlayMeta.label}</span>}
                </h3>
              </div>
              {latestVal != null && (
                <div className="text-right flex-shrink-0">
                  <p className="font-display font-bold text-2xl text-primary leading-none">{formatValue(effectiveKey, latestVal)}</p>
                  {diff != null && improved !== null && (
                    <div className="flex items-center justify-end gap-1 mt-0.5">
                      {improved ? <TrendingUp size={11} className="text-primary" /> : <TrendingDown size={11} className="text-destructive" />}
                      <span className={cn("text-[9px] font-mono font-bold", improved ? "text-primary" : "text-destructive")}>
                        {Math.abs(diff).toFixed(primaryMeta?.decimals ?? 2)} {primaryMeta?.unit}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-3 no-scrollbar">
              {availableMetrics.map((m) => (
                <button
                  key={m.key}
                  onClick={() => { setChartMetric(m.key); if (overlayMetric === m.key) setOverlayMetric(null); setShowOverlayPicker(false); }}
                  className={cn("px-2.5 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest whitespace-nowrap transition-all flex-shrink-0", effectiveKey === m.key ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20" : "bg-surface border border-border text-muted-foreground hover:text-foreground hover:border-primary/30")}
                >
                  {m.label}
                </button>
              ))}
              {availableMetrics.length > 1 && sessionsWithMetric.length >= 2 && (
                <button
                  onClick={() => setShowOverlayPicker((v) => !v)}
                  className={cn("px-2.5 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest whitespace-nowrap transition-all flex-shrink-0 border", showOverlayPicker ? "bg-[hsl(210_90%_65%)/15] border-[hsl(210_90%_65%)/40] text-[hsl(210_90%_65%)]" : "bg-surface border-border text-muted-foreground hover:text-foreground")}
                >
                  {overlayMetric ? "− Compare" : "+ Compare"}
                </button>
              )}
            </div>
            {showOverlayPicker && (
              <div className="flex gap-2 overflow-x-auto pb-3 -mt-1 no-scrollbar">
                <button onClick={() => setOverlayMetric(null)} className={cn("px-2.5 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest whitespace-nowrap transition-all flex-shrink-0 border", !overlayMetric ? "bg-[hsl(210_90%_65%)] text-card border-transparent" : "bg-surface border-border text-muted-foreground hover:text-foreground")}>None</button>
                {availableMetrics.filter((m) => m.key !== effectiveKey).map((m) => (
                  <button key={m.key} onClick={() => setOverlayMetric(m.key)} className={cn("px-2.5 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest whitespace-nowrap transition-all flex-shrink-0 border", overlayMetric === m.key ? "bg-[hsl(210_90%_65%)] text-card border-transparent" : "bg-surface border-border text-muted-foreground hover:text-foreground")}>
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="px-2 pt-1 pb-3">
            {sessionsWithMetric.length >= 2 ? (
              <TrendChart
                sessions={(sessions ?? []) as unknown as Array<{ date: string; metrics?: Record<string, number | null | undefined> }>}
                primaryKey={effectiveKey}
                overlayKey={overlayMetric}
                height={148}
                showPercentile
              />
            ) : (
              <div className="py-8 px-4 text-center">
                <p className="text-xs font-semibold text-foreground">Trend tracking locked</p>
                <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                  Log additional performances to unlock trend tracking for{" "}
                  <span className="text-primary">{primaryMeta?.label ?? effectiveKey}</span>.
                </p>
              </div>
            )}
          </div>
          {benchmarkComparison && sessionsWithMetric.length >= 1 && (
            <div className="mx-4 mb-4 rounded-xl bg-surface border border-border/60 overflow-hidden">
              <div className="grid grid-cols-3 divide-x divide-border/60">
                <div className="px-3 py-2.5 text-center">
                  <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-1">Your Latest</p>
                  <p className="font-mono font-bold text-sm text-foreground">{formatValue(effectiveKey, latestVal!)}</p>
                </div>
                <div className="px-3 py-2.5 text-center">
                  <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-1">HS Avg</p>
                  <p className="font-mono font-bold text-sm text-muted-foreground">{benchmarkComparison.p50} {benchmarkComparison.unit}</p>
                </div>
                <div className="px-3 py-2.5 text-center">
                  <p className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-1">Difference</p>
                  <p className={cn("font-mono font-bold text-sm", benchmarkComparison.better === true ? "text-primary" : benchmarkComparison.better === false ? "text-destructive" : "text-muted-foreground")}>
                    {benchmarkComparison.absDiff} {benchmarkComparison.unit}
                    {benchmarkComparison.better !== null && <span className="text-[9px] font-mono font-normal ml-1">{benchmarkComparison.dirWord}</span>}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Personal Bests ── */}
      {personalBestMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-200" data-testid="stats-grid">
          {/* Header */}
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">All-time</p>
              <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Personal Bests</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTrustInfoOpen(true)}
                className={cn(
                  "inline-flex items-center gap-1 text-[8px] font-mono font-bold px-2 py-1 rounded-md border transition-colors",
                  Object.keys(verifiedByMetricKey).length > 0
                    ? "bg-primary/15 text-primary border-primary/30 hover:bg-primary/20"
                    : "bg-surface text-muted-foreground/50 border-border/50 hover:bg-surface/80",
                )}
                aria-label="Verification level explanation"
              >
                {Object.keys(verifiedByMetricKey).length > 0 && <BadgeCheck size={8} />}
                {Object.keys(verifiedByMetricKey).length > 0
                  ? `${Object.keys(verifiedByMetricKey).length} Verified Metric${Object.keys(verifiedByMetricKey).length !== 1 ? "s" : ""}`
                  : "Verification Levels"
                }
                <Info size={8} className="opacity-60 ml-0.5" />
              </button>
            </div>
          </div>

          {/* Trust-level explanation drawer */}
          <Drawer open={trustInfoOpen} onOpenChange={(o) => !o && setTrustInfoOpen(false)}>
            <DrawerContent className="max-h-[70vh]">
              <div className="mx-auto w-12 h-1.5 flex-shrink-0 rounded-full bg-muted mt-4 mb-2" />
              <div className="px-5 pb-8 pt-2 space-y-4 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-0.5">AthleteIQ</p>
                    <h3 className="font-display font-bold text-xl text-foreground">Verification Levels</h3>
                  </div>
                  <button onClick={() => setTrustInfoOpen(false)} className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-surface transition-colors">
                    <X size={15} />
                  </button>
                </div>

                <div className="space-y-2">
                  {([
                    { color: "bg-muted-foreground/30", border: "border-border/60", label: "Self Reported", desc: "Entered directly by the athlete. Not reviewed." },
                    { color: "bg-amber-400/80",        border: "border-amber-500/30", label: "Pending Verification", desc: "Evidence submitted and awaiting review by AthleteIQ." },
                    { color: "bg-primary",             border: "border-primary/30",  label: "Verified",             desc: "Reviewed and confirmed by the AthleteIQ team." },
                    { color: "bg-violet-500",          border: "border-violet-500/30", label: "Elite Verified",     desc: "Verified through trusted sources — combines, camps, Freelap timing, or official coach validation." },
                  ] as const).map(({ color, border, label, desc }) => (
                    <div key={label} className={`flex items-start gap-3 p-3.5 rounded-xl bg-card border ${border}`}>
                      <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 mt-0.5 ${color}`} />
                      <div>
                        <p className="text-[11px] font-mono font-bold text-foreground leading-none">{label}</p>
                        <p className="text-[10px] font-mono text-muted-foreground/60 mt-1 leading-relaxed">{desc}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-[9px] font-mono text-muted-foreground/30 text-center leading-relaxed">
                  Verified results are trusted by college coaches and recruiting platforms.
                </p>
              </div>
            </DrawerContent>
          </Drawer>

          <div className="divide-y divide-border/50">
            {personalBestMetrics.map(({ metric, verified, selfReported }, i) => {
              const catCfg = CATEGORY_CONFIG.find((c) => c.label.toLowerCase() === metric.category.toLowerCase());
              const p50val = PERCENTILE_50[metric.key];

              // ── Determine true best ──────────────────────────────────────
              // Compare verified vs self-reported and always show the actual best as primary.
              type PrimaryKind = "verified" | "self-reported";
              let primaryValue: number;
              let primaryKind: PrimaryKind;
              let secondaryVerified: VerifiedMetric | null = null;

              if (verified && selfReported) {
                const selfIsBetter =
                  metric.lowerIsBetter === true  ? selfReported.value < verified.value :
                  metric.lowerIsBetter === false ? selfReported.value > verified.value :
                  false;
                if (selfIsBetter) {
                  primaryValue = selfReported.value;
                  primaryKind  = "self-reported";
                  secondaryVerified = verified; // show as secondary "Verified PR"
                } else {
                  primaryValue = verified.value;
                  primaryKind  = "verified";
                  // slower self-reported is not shown
                }
              } else if (verified) {
                primaryValue = verified.value;
                primaryKind  = "verified";
              } else {
                primaryValue = selfReported!.value;
                primaryKind  = "self-reported";
              }

              // Benchmark vs HS average (use primary value)
              let aboveAvg: boolean | null = null;
              if (p50val != null) {
                aboveAvg = metric.lowerIsBetter === true  ? primaryValue < p50val :
                           metric.lowerIsBetter === false ? primaryValue > p50val : null;
              }

              // Date label
              const dateLabel = primaryKind === "verified" && verified
                ? `Verified ${formatShortDate(verified.verifiedAt)}`
                : selfReported
                ? `Logged ${formatShortDate(selfReported.date)}`
                : null;

              return (
                <button
                  key={metric.key}
                  type="button"
                  onClick={() => setSelectedMetricKey(metric.key)}
                  className="w-full text-left px-5 py-3.5 hover:bg-surface/30 active:bg-surface/50 transition-colors"
                  data-testid={`stat-${metric.key}`}
                  style={{ animationDelay: `${200 + i * 40}ms` }}
                >
                  <div className="flex items-start gap-4">
                    {/* Left: category dot + metric name */}
                    <div className="flex items-center gap-2.5 min-w-0 flex-1 pt-1">
                      <div className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0 mt-0.5", catCfg ? catCfg.bar : "bg-primary/50")} />
                      <div className="min-w-0">
                        <p className="text-[15px] font-bold text-foreground truncate leading-tight">
                          {metric.label}
                        </p>
                        <p className={cn("text-[8px] font-mono uppercase tracking-widest leading-none mt-0.5 opacity-50", catCfg ? catCfg.text : "text-muted-foreground")}>
                          {metric.category}
                        </p>
                      </div>
                    </div>

                    {/* Right: value + 3-row metadata stack */}
                    <div className="flex-shrink-0 text-right space-y-1">
                      {/* Primary value — always the true best */}
                      <p className="font-display font-bold text-2xl text-foreground leading-none tabular-nums">
                        {formatValue(metric.key, primaryValue)}
                      </p>

                      {/* Row 1: Trust badge — always present */}
                      {primaryKind === "verified" ? (
                        <span
                          onClick={(e) => { e.stopPropagation(); setSelectedVerified(verified!); }}
                          className="inline-flex items-center gap-0.5 text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-primary/12 text-primary border border-primary/25 whitespace-nowrap cursor-pointer hover:bg-primary/18 transition-colors"
                        >
                          <BadgeCheck size={8} />
                          Verified ✓
                        </span>
                      ) : secondaryVerified ? (
                        <span
                          onClick={(e) => { e.stopPropagation(); setSelectedVerified(secondaryVerified!); }}
                          className="inline-flex items-center gap-0.5 text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-primary/12 text-primary border border-primary/25 whitespace-nowrap cursor-pointer hover:bg-primary/18 transition-colors"
                        >
                          <BadgeCheck size={8} />
                          Verified {formatValue(metric.key, secondaryVerified.value)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-[8px] font-mono px-1.5 py-0.5 rounded bg-surface border border-border/50 text-muted-foreground/50 whitespace-nowrap">
                          Self Reported
                        </span>
                      )}

                      {/* Row 2: Date — always present */}
                      <p className="text-[9px] font-mono text-muted-foreground/50 leading-none">
                        {dateLabel ?? "—"}
                      </p>

                      {/* Row 3: Benchmark — always present */}
                      {aboveAvg !== null ? (
                        <span className={cn(
                          "inline-flex items-center gap-0.5 text-[9px] font-mono font-medium leading-none",
                          aboveAvg ? "text-primary/80" : "text-muted-foreground/60",
                        )}>
                          {aboveAvg
                            ? <><TrendingUp size={9} /> Above Average</>
                            : <><TrendingDown size={9} /> Below Average</>
                          }
                        </span>
                      ) : (
                        <span className="text-[8px] font-mono text-muted-foreground/40 leading-none">
                          No HS Benchmark
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Empty state ── */}
      {!isLoading && (sessions ?? []).length === 0 && personalBestMetrics.length === 0 && (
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

      {/* ── Verified metric detail drawer ── */}
      <VerifiedDetailDrawer
        metric={selectedVerified}
        onClose={() => setSelectedVerified(null)}
      />

      {/* ── Metric history drawer ── */}
      <MetricHistoryDrawer
        metricKey={selectedMetricKey}
        sessions={sessions ?? []}
        verifiedMetrics={verifiedMetrics ?? []}
        onClose={() => setSelectedMetricKey(null)}
      />
    </div>
  );
}
