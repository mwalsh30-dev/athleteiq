import { useState } from "react";
import { useGetSessions, useGetAthlete, useGetDashboard } from "@workspace/api-client-react";
import { METRICS, formatValue, improvement } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrendingUp, TrendingDown, Minus, Printer } from "lucide-react";
import VerifiedBadge from "@/components/VerifiedBadge";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

export default function Report() {
  const { data: sessions, isLoading } = useGetSessions();
  const { data: athlete } = useGetAthlete();
  const { data: dashboard } = useGetDashboard();
  const [metricKey, setMetricKey] = useState("forty");

  const latest = sessions?.at(-1);
  const previous = sessions?.at(-2);

  // Show every metric that has been recorded in ANY session (not just the latest)
  const testedMetrics = METRICS.filter((m) =>
    (sessions ?? []).some(
      (s) => s.metrics?.[m.key as keyof typeof s.metrics] != null,
    ),
  );

  // For the chart: sessions where the selected metric has a value
  const chartData = (sessions ?? [])
    .map((s) => ({
      date: s.date,
      value: s.metrics?.[metricKey as keyof typeof s.metrics] ?? null,
    }))
    .filter((d) => d.value != null);

  // Keep the selected metric in sync — if current selection isn't available, use first tested
  const effectiveKey =
    testedMetrics.find((m) => m.key === metricKey)?.key ??
    testedMetrics[0]?.key ??
    "forty";

  if (isLoading) {
    return (
      <div className="px-4 py-5 space-y-4">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (!latest) {
    return (
      <div className="px-4 py-5">
        <div className="rounded-xl border border-dashed border-border p-10 text-center">
          <p className="text-sm font-medium text-foreground">No sessions yet</p>
          <p className="text-xs text-muted-foreground mt-1">Log a session to generate your performance report.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-5 space-y-4 print:space-y-6" data-testid="report-page">
      {/* Header */}
      <div className="rounded-xl bg-card border border-border p-4 text-center">
        <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Shareable report</p>
        <h2 className="text-2xl font-bold text-foreground mt-1">{athlete?.name ?? "—"}</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          {[athlete?.school, athlete?.position, athlete?.gradClass ? `Class of ${athlete.gradClass}` : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {athlete?.verified && (
          <div className="mt-2 flex justify-center">
            <VerifiedBadge size="md" />
          </div>
        )}
        {dashboard?.athleteIQ != null && (
          <div className="inline-flex flex-col items-center mt-3 px-5 py-2 rounded-full bg-primary/10 border border-primary/30">
            <span className="text-3xl font-bold text-primary font-mono leading-none">{dashboard.athleteIQ}</span>
            <span className="text-[10px] font-mono uppercase tracking-widest text-primary/70 mt-0.5">AthleteIQ Rating</span>
          </div>
        )}
      </div>

      {/* Trend Chart — shown whenever at least one session has the selected metric */}
      {testedMetrics.length > 0 && (
        <div className="rounded-xl bg-card border border-border p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Performance trend</p>
            <Select
              value={effectiveKey}
              onValueChange={(v) => setMetricKey(v)}
            >
              <SelectTrigger
                data-testid="select-report-metric"
                className="h-7 text-xs w-36 bg-background border-border"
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
          </div>
          {chartData.length > 1 ? (
            <ResponsiveContainer width="100%" height={140}>
              <LineChart data={chartData}>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis domain={["auto", "auto"]} hide />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: 12,
                  }}
                  formatter={(v: number) => [
                    formatValue(effectiveKey, v),
                    METRICS.find((m) => m.key === effectiveKey)?.label ?? effectiveKey,
                  ]}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "hsl(var(--primary))", strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-6">
              Log more sessions to see a trend for this metric.
            </p>
          )}
        </div>
      )}

      {/* Metric Breakdown — all metrics ever recorded */}
      {testedMetrics.length > 0 && (
        <div className="rounded-xl bg-card border border-border overflow-hidden">
          <div className="p-4 border-b border-border">
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Latest vs previous</p>
            <h3 className="text-lg font-bold text-foreground mt-0.5">Metric Breakdown</h3>
          </div>
          <div className="divide-y divide-border">
            {testedMetrics.map((m) => {
              const curr = latest.metrics?.[m.key as keyof typeof latest.metrics] as
                | number
                | null
                | undefined;
              const prev = previous?.metrics?.[m.key as keyof typeof previous.metrics] as
                | number
                | null
                | undefined;
              const imp = improvement(m.key, prev, curr);

              const allVals = (sessions ?? [])
                .map((s) => {
                  const v = s.metrics?.[m.key as keyof typeof s.metrics];
                  return v != null ? Number(v) : null;
                })
                .filter((v): v is number => v != null && !isNaN(v));

              const best =
                allVals.length === 0
                  ? null
                  : m.lowerIsBetter === true
                    ? Math.min(...allVals)
                    : Math.max(...allVals);

              // Use latest value if this session has it, otherwise most recent session that does
              const mostRecentWithMetric = [...(sessions ?? [])].reverse().find(
                (s) => (s.metrics as Record<string, number | null>)?.[m.key] != null,
              );
              const displayCurr =
                curr != null
                  ? curr
                  : ((mostRecentWithMetric?.metrics as Record<string, number | null>)?.[m.key] ?? null);

              return (
                <div
                  key={m.key}
                  data-testid={`metric-row-${m.key}`}
                  className="flex items-center gap-3 p-3"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                      {m.label}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="font-bold text-foreground font-mono">
                        {formatValue(m.key, displayCurr as number)}
                      </p>
                      {imp && imp.improved !== null ? (
                        imp.improved ? (
                          <TrendingUp size={14} className="text-primary" />
                        ) : (
                          <TrendingDown size={14} className="text-destructive" />
                        )
                      ) : imp ? (
                        <Minus size={14} className="text-muted-foreground" />
                      ) : null}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-muted-foreground">Prev</p>
                    <p className="text-sm font-mono text-muted-foreground">
                      {formatValue(m.key, prev as number)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-muted-foreground">Best</p>
                    <p className="text-sm font-mono text-primary">
                      {formatValue(m.key, best as number)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Export Button */}
      <Button
        data-testid="button-print-report"
        onClick={() => window.print()}
        className="w-full"
        variant="outline"
      >
        <Printer size={16} className="mr-2" />
        Export / Print Report
      </Button>
    </div>
  );
}
