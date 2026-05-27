import { useState } from "react";
import type { VerifiedMetric } from "@workspace/api-client-react";
import { METRICS, PERCENTILE_50, formatValue } from "@/lib/metrics";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { BadgeCheck, ChevronRight, Clock, TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";

export const SOURCE_LABELS: Record<string, string> = {
  freelap: "Freelap / OVR",
  laser:   "Laser Timing",
  camp:    "Camp",
  combine: "Combine",
  video:   "Video",
  other:   "Other",
};

export function formatShortDate(iso: string): string {
  const parts = iso.slice(0, 10).split("-").map(Number);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${months[(parts[1] ?? 1) - 1]} ${parts[2]}, ${parts[0]}`;
}

export type SessionRow = { date: string; value: number; kind: "verified" | "self-reported"; source?: string };

export default function MetricHistoryDrawer({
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
    rows.sort((a, b) => b.date.localeCompare(a.date));
  }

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
    improvement    = meta?.lowerIsBetter === true ? -delta : delta;
    pctImprovement = Math.abs(delta / oldestRow.value * 100);
    improved       = improvement > 0 ? true : improvement < 0 ? false : null;
  }

  let aboveAvg: boolean | null = null;
  if (currentBest !== null && p50val != null && meta) {
    aboveAvg = meta.lowerIsBetter === true  ? currentBest < p50val
             : meta.lowerIsBetter === false ? currentBest > p50val
             : null;
  }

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
                <div className="rounded-xl border border-border bg-card overflow-hidden">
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

                {showFullHistory && (
                  <div className="divide-y divide-border/50 rounded-xl border border-border overflow-hidden">
                    {rows.map((r, i) => {
                      const isBest = r.value === currentBest && r.date === currentBestRow?.date;
                      return (
                        <div key={i} className={cn(
                          "flex items-center justify-between px-4 py-3 bg-card gap-4",
                          isBest && "bg-primary/5",
                        )}>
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
