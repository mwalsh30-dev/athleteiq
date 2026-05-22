import { useState } from "react";
import { useGetSessions, useGetAthlete, useGetDashboard } from "@workspace/api-client-react";
import { METRICS, formatValue, improvement } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrendingUp, TrendingDown, Minus, Printer } from "lucide-react";
import VerifiedBadge from "@/components/VerifiedBadge";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

const ChartTooltip = ({ active, payload, label, metricKey }: {
  active?: boolean;
  payload?: Array<{ value: number }>;
  label?: string;
  metricKey: string;
}) => {
  if (!active || !payload?.length) return null;
  const meta = METRICS.find((m) => m.key === metricKey);
  return (
    <div className="bg-card border border-border rounded-xl px-3 py-2 shadow-xl">
      <p className="text-[10px] font-mono text-muted-foreground">{label}</p>
      <p className="font-display font-bold text-xl text-primary leading-tight">
        {payload[0].value} <span className="text-sm text-muted-foreground">{meta?.unit}</span>
      </p>
    </div>
  );
};

export default function Report() {
  const { data: sessions, isLoading } = useGetSessions();
  const { data: athlete } = useGetAthlete();
  const { data: dashboard } = useGetDashboard();
  const [metricKey, setMetricKey] = useState("forty");

  const latest = sessions?.at(-1);
  const previous = sessions?.at(-2);

  const testedMetrics = METRICS.filter((m) =>
    (sessions ?? []).some((s) => s.metrics?.[m.key as keyof typeof s.metrics] != null),
  );

  const effectiveKey =
    testedMetrics.find((m) => m.key === metricKey)?.key ??
    testedMetrics[0]?.key ??
    "forty";

  const chartData = (sessions ?? [])
    .map((s) => ({
      date: s.date,
      value: s.metrics?.[effectiveKey as keyof typeof s.metrics] ?? null,
    }))
    .filter((d) => d.value != null);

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
          <p className="text-xs text-muted-foreground mt-1">Log a session to generate your performance report.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-5 space-y-4 print:space-y-6 animate-fade-up" data-testid="report-page">
      {/* Identity card */}
      <div className="relative rounded-2xl bg-card border border-border overflow-hidden card-glow">
        <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/4 rounded-full blur-3xl pointer-events-none" />
        <div className="relative p-6 text-center">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Shareable Report</p>
          <h2 className="font-display font-bold text-4xl text-foreground tracking-wide mt-1 leading-tight">
            {athlete?.name ?? "—"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {[athlete?.school, athlete?.position, athlete?.gradClass ? `Class of ${athlete.gradClass}` : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {athlete?.verified && (
            <div className="mt-3 flex justify-center">
              <VerifiedBadge size="md" />
            </div>
          )}
          {dashboard?.athleteIQ != null && (
            <div className="inline-flex flex-col items-center mt-4 px-6 py-3 rounded-2xl bg-primary/10 border border-primary/25">
              <span className="font-display font-bold text-5xl text-primary leading-none">{dashboard.athleteIQ}</span>
              <span className="text-[9px] font-mono uppercase tracking-widest text-primary/60 mt-1.5">AthleteIQ Rating</span>
            </div>
          )}
        </div>
      </div>

      {/* Trend Chart */}
      {testedMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border p-5 card-glow">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Performance trend</p>
              <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">
                {METRICS.find((m) => m.key === effectiveKey)?.label ?? effectiveKey}
              </h3>
            </div>
            <Select value={effectiveKey} onValueChange={setMetricKey}>
              <SelectTrigger
                data-testid="select-report-metric"
                className="h-8 text-xs w-36 bg-background border-border rounded-xl"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {testedMetrics.map((m) => (
                  <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {chartData.length > 1 ? (
            <ResponsiveContainer width="100%" height={150}>
              <AreaChart data={chartData} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="reportGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(75 100% 50%)" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="hsl(75 100% 50%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} opacity={0.5} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))", fontFamily: "Space Mono" }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis domain={["auto", "auto"]} hide />
                <Tooltip content={<ChartTooltip metricKey={effectiveKey} />} />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="hsl(75 100% 50%)"
                  strokeWidth={2.5}
                  fill="url(#reportGrad)"
                  dot={{ r: 4, fill: "hsl(75 100% 50%)", strokeWidth: 0 }}
                  activeDot={{ r: 6, fill: "hsl(75 100% 50%)", strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-8">
              Log more sessions to see a trend for this metric.
            </p>
          )}
        </div>
      )}

      {/* Metric Breakdown */}
      {testedMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          <div className="px-5 py-4 border-b border-border">
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Latest vs previous</p>
            <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Metric Breakdown</h3>
          </div>
          <div className="divide-y divide-border/60">
            {testedMetrics.map((m, i) => {
              const curr = latest.metrics?.[m.key as keyof typeof latest.metrics] as number | null | undefined;
              const prev = previous?.metrics?.[m.key as keyof typeof previous.metrics] as number | null | undefined;
              const imp = improvement(m.key, prev, curr);

              const allVals = (sessions ?? [])
                .map((s) => {
                  const v = s.metrics?.[m.key as keyof typeof s.metrics];
                  return v != null ? Number(v) : null;
                })
                .filter((v): v is number => v != null && !isNaN(v));

              const best = allVals.length === 0 ? null :
                m.lowerIsBetter === true ? Math.min(...allVals) : Math.max(...allVals);

              const mostRecentWithMetric = [...(sessions ?? [])].reverse().find(
                (s) => (s.metrics as Record<string, number | null>)?.[m.key] != null,
              );
              const displayCurr = curr != null ? curr :
                ((mostRecentWithMetric?.metrics as Record<string, number | null>)?.[m.key] ?? null);

              return (
                <div
                  key={m.key}
                  data-testid={`metric-row-${m.key}`}
                  className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface/50 transition-colors animate-fade-up"
                  style={{ animationDelay: `${i * 40}ms` }}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">{m.category} · {m.label}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <p className="font-display font-bold text-xl text-foreground leading-tight">
                        {formatValue(m.key, displayCurr as number)}
                      </p>
                      {imp && imp.improved !== null ? (
                        imp.improved
                          ? <TrendingUp size={14} className="text-primary" />
                          : <TrendingDown size={14} className="text-destructive" />
                      ) : imp ? (
                        <Minus size={14} className="text-muted-foreground" />
                      ) : null}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Prev</p>
                    <p className="text-sm font-mono text-muted-foreground mt-0.5">{formatValue(m.key, prev as number)}</p>
                  </div>
                  <div className="text-right min-w-[56px]">
                    <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Best</p>
                    <p className="text-sm font-mono font-bold text-primary mt-0.5">{formatValue(m.key, best as number)}</p>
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
