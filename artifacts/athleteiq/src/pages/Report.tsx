import { useState } from "react";
import { useGetSessions, useGetAthlete, useGetDashboard } from "@workspace/api-client-react";
import { METRICS, PERCENTILE_50, formatValue, improvement } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TrendingUp, TrendingDown, Minus, Printer } from "lucide-react";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import TrendChart from "@/components/TrendChart";
import { cn } from "@/lib/utils";

export default function Report() {
  const { data: sessions, isLoading } = useGetSessions();
  const { data: athlete } = useGetAthlete();
  const { data: dashboard } = useGetDashboard();

  const [metricKey, setMetricKey] = useState("forty");
  const [overlayKey, setOverlayKey] = useState<string>("none");

  const latest = sessions?.[sessions.length - 1];
  const previous = sessions?.[sessions.length - 2];

  const testedMetrics = METRICS.filter((m) =>
    (sessions ?? []).some(
      (s) =>
        (s.metrics as Record<string, number | null> | undefined)?.[m.key] != null,
    ),
  );

  const effectiveKey =
    testedMetrics.find((m) => m.key === metricKey)?.key ??
    testedMetrics[0]?.key ??
    "forty";

  const effectiveOverlay =
    overlayKey !== "none" && overlayKey !== effectiveKey ? overlayKey : null;

  const primaryMeta = METRICS.find((m) => m.key === effectiveKey);

  // Percentile context for selected metric
  const p50 = primaryMeta ? PERCENTILE_50[primaryMeta.key] : undefined;

  const latestPrimaryVal = latest
    ? ((latest.metrics as Record<string, number | null> | undefined)?.[effectiveKey] ?? null)
    : null;
  const latestNum = latestPrimaryVal != null ? Number(latestPrimaryVal) : null;

  let percentileCtx: string | null = null;
  if (latestNum != null && p50 != null) {
    const above =
      primaryMeta?.lowerIsBetter === true
        ? latestNum < p50
        : primaryMeta?.lowerIsBetter === false
          ? latestNum > p50
          : null;
    if (above === true)
      percentileCtx = `Your latest is above the HS football average (${p50} ${primaryMeta?.unit})`;
    else if (above === false)
      percentileCtx = `Your latest is below the HS football average (${p50} ${primaryMeta?.unit})`;
  }

  // ── Loading / empty states ─────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="px-4 py-5 space-y-4">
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

  // ── Report ─────────────────────────────────────────────────────────

  return (
    <div
      className="px-4 py-5 space-y-4 print:space-y-6 animate-fade-up"
      data-testid="report-page"
    >
      {/* Identity card */}
      <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/4 rounded-full blur-3xl pointer-events-none" />
        <div className="relative p-6 text-center">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
            Shareable Report
          </p>
          <h2 className="font-display font-bold text-4xl text-foreground tracking-wide mt-1 leading-tight">
            {athlete?.name ?? "—"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {[
              athlete?.school,
              athlete?.position,
              athlete?.gradClass ? `Class of ${athlete.gradClass}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {athlete?.verificationTier && athlete.verificationTier !== "self_reported" && athlete.verificationTier !== "photo_verified" && (
            <div className="mt-3 flex justify-center">
              <VerifiedBadge tier={athlete.verificationTier as VerificationTier} size="md" />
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

      {/* ── Trend chart card ── */}
      {testedMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          {/* Chart header */}
          <div className="px-5 pt-5 pb-4 border-b border-border/50">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="min-w-0">
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                  Performance Trend
                </p>
                <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
                  {primaryMeta?.label ?? effectiveKey}
                  {effectiveOverlay && (
                    <span className="text-base font-display text-[hsl(210_90%_65%)] ml-2">
                      + {METRICS.find((m) => m.key === effectiveOverlay)?.label}
                    </span>
                  )}
                </h3>
              </div>
            </div>

            {/* Metric selectors */}
            <div className="flex items-center gap-2 flex-wrap">
              <Select value={effectiveKey} onValueChange={setMetricKey}>
                <SelectTrigger
                  data-testid="select-report-metric"
                  className="h-8 text-xs w-36 bg-background border-border rounded-xl"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {testedMetrics.map((m) => (
                    <SelectItem key={m.key} value={m.key}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {testedMetrics.length > 1 && (
                <Select value={overlayKey} onValueChange={setOverlayKey}>
                  <SelectTrigger className="h-8 text-xs w-36 bg-background border-border rounded-xl">
                    <SelectValue placeholder="Compare with…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No comparison</SelectItem>
                    {testedMetrics
                      .filter((m) => m.key !== effectiveKey)
                      .map((m) => (
                        <SelectItem key={m.key} value={m.key}>
                          {m.label}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>

          {/* Chart */}
          <div className="px-2 pt-3 pb-2">
            {(sessions ?? []).filter(
              (s) =>
                (s.metrics as Record<string, number | null> | undefined)?.[effectiveKey] != null,
            ).length > 1 ? (
              <TrendChart
                sessions={
                  (sessions ?? []) as unknown as Array<{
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
                Log more sessions to see a trend for this metric.
              </p>
            )}
          </div>

          {/* Percentile context */}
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

      {/* ── Metric breakdown ── */}
      {testedMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
              Latest vs previous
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

              const allVals = (sessions ?? [])
                .map((s) => {
                  const v = (s.metrics as Record<string, number | null> | undefined)?.[m.key];
                  return v != null ? Number(v) : null;
                })
                .filter((v): v is number => v != null && !isNaN(v));

              const best =
                allVals.length === 0
                  ? null
                  : m.lowerIsBetter === true
                    ? Math.min(...allVals)
                    : Math.max(...allVals);

              const mostRecentWithMetric = [...(sessions ?? [])]
                .reverse()
                .find(
                  (s) =>
                    (s.metrics as Record<string, number | null> | undefined)?.[m.key] != null,
                );
              const displayCurr =
                curr != null
                  ? curr
                  : ((mostRecentWithMetric?.metrics as Record<string, number | null> | undefined)?.[
                      m.key
                    ] ?? null);

              const isCurrentPR =
                displayCurr != null && best != null && Number(displayCurr) === best && allVals.length > 1;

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
                    gridTemplateColumns: "minmax(0,1.4fr) minmax(70px,.8fr) minmax(70px,.8fr)",
                    animationDelay: `${i * 40}ms`,
                  }}
                >
                  {/* Metric info — left column, shrinks but never pushes right columns */}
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

                  {/* PREV — always anchored to same grid column */}
                  <div className="text-right">
                    <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">
                      Prev
                    </p>
                    <p className="text-sm font-mono text-muted-foreground mt-0.5">
                      {formatValue(m.key, prev as number)}
                    </p>
                  </div>

                  {/* BEST — always anchored to same grid column */}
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
                            vsAvg === "above"
                              ? "text-primary/70"
                              : "text-muted-foreground/50",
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

      {/* Export */}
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
