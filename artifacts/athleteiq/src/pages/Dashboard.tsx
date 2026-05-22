import { useGetDashboard, useGetAthlete, useGetSessions } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { METRICS, formatValue } from "@/lib/metrics";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import VerifiedBadge from "@/components/VerifiedBadge";
import { UserCircle } from "lucide-react";

function ScoreRing({ score }: { score: number | null | undefined }) {
  const s = score ?? 0;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const progress = (s / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center" style={{ width: 96, height: 96 }}>
      <svg width="96" height="96" viewBox="0 0 96 96" className="-rotate-90">
        <circle cx="48" cy="48" r={radius} fill="none" stroke="hsl(var(--border))" strokeWidth="6" />
        <circle
          cx="48" cy="48" r={radius}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${progress} ${circumference}`}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-2xl font-bold text-primary font-mono leading-none">{score ?? "—"}</span>
        <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mt-0.5">IQ</span>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { data: dashboard, isLoading: dashLoading } = useGetDashboard();
  const { data: athlete, isLoading: athleteLoading } = useGetAthlete();
  const { data: sessions } = useGetSessions();

  const isLoading = dashLoading || athleteLoading;

  // Compute best value for every metric across all sessions
  const bestMetrics = METRICS.map((m) => {
    const vals = (sessions ?? [])
      .map((s) => {
        const v = s.metrics?.[m.key as keyof typeof s.metrics];
        return v != null ? Number(v) : null;
      })
      .filter((v): v is number => v != null && !isNaN(v));

    if (vals.length === 0) return null;
    const best = m.lowerIsBetter === true ? Math.min(...vals) : Math.max(...vals);
    return { metric: m, best };
  }).filter((x): x is NonNullable<typeof x> => x !== null);

  const chartData = (sessions ?? [])
    .map((s) => ({ date: s.date, forty: s.metrics?.forty }))
    .filter((d) => d.forty != null);

  return (
    <div className="px-4 py-5 space-y-4" data-testid="dashboard-page">
      {/* Hero Card */}
      <div className="rounded-xl bg-card border border-border p-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 flex items-start gap-3">
          {!isLoading && (
            <div className="w-12 h-12 rounded-full overflow-hidden bg-secondary flex-shrink-0 flex items-center justify-center mt-0.5">
              {athlete?.profilePhotoUrl ? (
                <img src={athlete.profilePhotoUrl} alt={athlete.name} className="w-full h-full object-cover" />
              ) : (
                <UserCircle size={24} className="text-muted-foreground" />
              )}
            </div>
          )}
          <div className="min-w-0">
            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-7 w-40" />
                <Skeleton className="h-4 w-48" />
              </div>
            ) : (
              <>
                <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Athlete profile</p>
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <h2 className="text-2xl font-bold text-foreground truncate" data-testid="athlete-name">
                    {athlete?.name ?? "—"}
                  </h2>
                  {athlete?.verified && <VerifiedBadge size="sm" showLabel={false} />}
                </div>
                <p className="text-sm text-muted-foreground mt-0.5 truncate">{athlete?.school ?? "No school set"}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {[athlete?.position, athlete?.gradClass ? `Class of ${athlete.gradClass}` : null, athlete?.age ? `Age ${athlete.age}` : null]
                    .filter(Boolean)
                    .join(" · ") || "Complete your profile"}
                </p>
              </>
            )}
          </div>
        </div>
        {isLoading ? (
          <Skeleton className="w-24 h-24 rounded-full flex-shrink-0" />
        ) : (
          <ScoreRing score={dashboard?.athleteIQ} />
        )}
      </div>

      {/* Summary tiles — sessions + status */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-card border border-border p-3">
          {isLoading ? <Skeleton className="h-12" /> : (
            <>
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Sessions</p>
              <p className="text-xl font-bold text-foreground mt-1 font-mono">{dashboard?.sessionCount ?? 0}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Logged</p>
            </>
          )}
        </div>
        <div className="rounded-xl bg-card border border-border p-3">
          {isLoading ? <Skeleton className="h-12" /> : (
            <>
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Status</p>
              <p className="text-xl font-bold text-foreground mt-1 font-mono">{athlete?.verified ? "Verified" : "Unverified"}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{athlete?.verified ? "Official" : "Self-reported"}</p>
            </>
          )}
        </div>
      </div>

      {/* Best metrics — all metrics with at least one recorded value */}
      {bestMetrics.length > 0 && (
        <div className="rounded-xl bg-card border border-border overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Personal bests</p>
            <h3 className="text-lg font-bold text-foreground mt-0.5">Best Metrics</h3>
          </div>
          <div className="grid grid-cols-2 divide-x divide-border" data-testid="stats-grid">
            {bestMetrics.map(({ metric, best }, i) => (
              <div
                key={metric.key}
                className={`p-3 ${i % 2 === 0 && i === bestMetrics.length - 1 ? "col-span-2" : ""} ${i >= 2 ? "border-t border-border" : ""}`}
              >
                <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground truncate">
                  {metric.label}
                </p>
                <p
                  className="text-xl font-bold text-foreground mt-1 font-mono"
                  data-testid={`stat-${metric.key}`}
                >
                  {formatValue(metric.key, best)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {metric.lowerIsBetter === true ? "Best (lowest)" : metric.lowerIsBetter === false ? "Best (highest)" : "Latest"}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 40-Yard Trend */}
      {chartData.length > 1 && (
        <div className="rounded-xl bg-card border border-border p-4">
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">40-Yard Trend</p>
          <ResponsiveContainer width="100%" height={120}>
            <LineChart data={chartData}>
              <XAxis dataKey="date" hide />
              <YAxis domain={["auto", "auto"]} hide />
              <Tooltip
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: 12 }}
                formatter={(v: number) => [`${v} sec`, "40-Yard"]}
              />
              <Line type="monotone" dataKey="forty" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 4, fill: "hsl(var(--primary))", strokeWidth: 0 }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* AthleteIQ note */}
      <div className="rounded-xl bg-primary/5 border border-primary/20 p-4">
        <p className="text-xs font-semibold text-primary mb-1">AthleteIQ Score</p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Your composite score is calculated from weighted performance metrics — speed, explosion, agility, and strength. Log sessions to improve your score over time.
        </p>
      </div>
    </div>
  );
}
