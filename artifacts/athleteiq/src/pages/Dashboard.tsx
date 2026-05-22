import { useGetDashboard, useGetAthlete, useGetSessions } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { METRICS, formatValue } from "@/lib/metrics";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import VerifiedBadge from "@/components/VerifiedBadge";
import { UserCircle } from "lucide-react";

function ScoreRing({ score }: { score: number | null | undefined }) {
  const s = score ?? 0;
  const radius = 44;
  const stroke = 5;
  const circumference = 2 * Math.PI * radius;
  const progress = (s / 100) * circumference;
  const size = 110;

  return (
    <div className="relative flex items-center justify-center animate-scale-in delay-200" style={{ width: size, height: size }}>
      {/* Outer glow ring */}
      <div className="absolute inset-0 rounded-full bg-primary/5 blur-md" />
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          fill="none"
          stroke="hsl(var(--border))"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2} cy={size / 2} r={radius}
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

const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-xl px-3 py-2 shadow-xl">
      <p className="text-[10px] font-mono text-muted-foreground">{label}</p>
      <p className="font-display font-bold text-lg text-primary leading-tight">{payload[0].value}s</p>
    </div>
  );
};

export default function Dashboard() {
  const { data: dashboard, isLoading: dashLoading } = useGetDashboard();
  const { data: athlete, isLoading: athleteLoading } = useGetAthlete();
  const { data: sessions } = useGetSessions();

  const isLoading = dashLoading || athleteLoading;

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
    <div className="px-4 py-5 space-y-4">
      {/* Hero Card */}
      <div className="relative rounded-2xl overflow-hidden card-glow animate-fade-up" data-testid="dashboard-page">
        {/* Background gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-card via-card to-primary/5 pointer-events-none" />
        <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl pointer-events-none" />

        <div className="relative p-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {/* Avatar */}
            {!isLoading && (
              <div className="w-14 h-14 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-border">
                {athlete?.profilePhotoUrl ? (
                  <img src={athlete.profilePhotoUrl} alt={athlete.name} className="w-full h-full object-cover" />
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
                    {athlete?.verified && <VerifiedBadge size="sm" showLabel={false} />}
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

          {/* IQ Ring */}
          {isLoading ? (
            <Skeleton className="w-[110px] h-[110px] rounded-full flex-shrink-0" />
          ) : (
            <div className="flex-shrink-0">
              <ScoreRing score={dashboard?.athleteIQ} />
            </div>
          )}
        </div>
      </div>

      {/* Summary stat pills */}
      <div className="grid grid-cols-2 gap-3 animate-fade-up delay-100">
        {[
          {
            label: "Sessions",
            value: String(dashboard?.sessionCount ?? 0),
            sub: "Logged",
          },
          {
            label: "Status",
            value: athlete?.verified ? "Verified" : "Unverified",
            sub: athlete?.verified ? "Official" : "Self-reported",
            highlight: athlete?.verified,
          },
        ].map(({ label, value, sub, highlight }) => (
          <div
            key={label}
            className={`rounded-xl p-4 border transition-colors ${
              highlight
                ? "bg-primary/8 border-primary/25 card-glow-primary"
                : "bg-card border-border card-glow"
            }`}
          >
            {isLoading ? (
              <div className="space-y-1.5">
                <Skeleton className="h-2.5 w-16" />
                <Skeleton className="h-7 w-12" />
              </div>
            ) : (
              <>
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">{label}</p>
                <p className={`font-display font-bold text-2xl mt-1 leading-tight ${highlight ? "text-primary" : "text-foreground"}`}>
                  {value}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Best Metrics */}
      {bestMetrics.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up delay-150" data-testid="stats-grid">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">All-time</p>
              <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">Personal Bests</h3>
            </div>
            <span className="text-[10px] font-mono text-muted-foreground bg-surface px-2 py-1 rounded-md border border-border">
              {bestMetrics.length} metrics
            </span>
          </div>

          <div className="divide-y divide-border/60">
            {bestMetrics.map(({ metric, best }, i) => (
              <div
                key={metric.key}
                className="flex items-center justify-between px-5 py-3.5 group hover:bg-surface/50 transition-colors"
                data-testid={`stat-${metric.key}`}
                style={{ animationDelay: `${200 + i * 40}ms` }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary/50 flex-shrink-0" />
                  <div>
                    <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">{metric.category}</p>
                    <p className="text-sm font-semibold text-foreground mt-0.5">{metric.label}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-display font-bold text-xl text-foreground tracking-wide leading-none">
                    {formatValue(metric.key, best)}
                  </p>
                  <p className="text-[9px] font-mono text-muted-foreground mt-0.5">
                    {metric.lowerIsBetter === true ? "fastest" : metric.lowerIsBetter === false ? "best" : "latest"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 40-Yard Trend */}
      {chartData.length > 1 && (
        <div className="rounded-2xl bg-card border border-border p-5 card-glow animate-fade-up delay-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Trend</p>
              <h3 className="font-display font-bold text-xl text-foreground tracking-wide mt-0.5">40-Yard Dash</h3>
            </div>
            <span className="font-display font-bold text-2xl text-primary">
              {chartData.at(-1)?.forty}s
            </span>
          </div>
          <ResponsiveContainer width="100%" height={100}>
            <AreaChart data={chartData} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="fortyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(75 100% 50%)" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="hsl(75 100% 50%)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" hide />
              <YAxis domain={["auto", "auto"]} hide />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="forty"
                stroke="hsl(75 100% 50%)"
                strokeWidth={2.5}
                fill="url(#fortyGrad)"
                dot={{ r: 4, fill: "hsl(75 100% 50%)", strokeWidth: 0 }}
                activeDot={{ r: 6, fill: "hsl(75 100% 50%)", strokeWidth: 0 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* IQ Explainer */}
      <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4 animate-fade-up delay-300">
        <div className="flex items-start gap-3">
          <div className="w-6 h-6 rounded-md bg-primary/15 flex items-center justify-center flex-shrink-0 mt-0.5">
            <span className="font-display font-bold text-xs text-primary leading-none">IQ</span>
          </div>
          <div>
            <p className="text-xs font-semibold text-primary mb-1">About AthleteIQ</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Your composite score is calculated from weighted performance metrics — speed, explosion, agility, and strength. Log more sessions to improve your score over time.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
