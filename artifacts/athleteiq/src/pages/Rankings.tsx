import { useState } from "react";
import { useGetRankings } from "@workspace/api-client-react";
import { METRICS, POSITIONS, GRAD_CLASSES, formatValue } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import VerifiedBadge, { VerificationTier } from "@/components/VerifiedBadge";
import { useLocation } from "wouter";

const RANK_METRICS = [
  { key: "athleteIQ", label: "AthleteIQ" },
  ...METRICS.filter((m) => m.weight > 0).map((m) => ({ key: m.key, label: m.label })),
];

const RANK_STYLES = [
  { bg: "bg-yellow-500/8 border-yellow-500/20", num: "text-yellow-400", medal: "🥇" },
  { bg: "bg-slate-400/8 border-slate-400/20", num: "text-slate-300", medal: "🥈" },
  { bg: "bg-orange-500/8 border-orange-500/20", num: "text-orange-400", medal: "🥉" },
];

export default function Rankings() {
  const { data: rankings, isLoading } = useGetRankings();
  const [metricKey, setMetricKey] = useState("athleteIQ");
  const [position, setPosition] = useState("ALL");
  const [gradClass, setGradClass] = useState("ALL");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [, navigate] = useLocation();

  const metric = METRICS.find((m) => m.key === metricKey);

  const availableStates = [...new Set((rankings ?? []).map((r) => r.state).filter(Boolean))].sort() as string[];

  const filtered = (rankings ?? [])
    .filter((r) => position === "ALL" || r.position === position)
    .filter((r) => gradClass === "ALL" || r.gradClass === gradClass)
    .filter((r) => stateFilter === "ALL" || r.state === stateFilter)
    .filter((r) => {
      if (metricKey === "athleteIQ") return r.athleteIQ != null;
      return (r as unknown as Record<string, unknown>)[metricKey] != null;
    })
    .sort((a, b) => {
      if (metricKey === "athleteIQ") return (b.athleteIQ ?? 0) - (a.athleteIQ ?? 0);
      const av = ((a as unknown as Record<string, number | null>)[metricKey]) ?? 0;
      const bv = ((b as unknown as Record<string, number | null>)[metricKey]) ?? 0;
      return metric?.lowerIsBetter ? av - bv : bv - av;
    });

  const myRank = filtered.findIndex((r) => r.isMe);

  return (
    <div className="px-4 py-5 space-y-4" data-testid="rankings-page">
      {/* Header */}
      <div className="animate-fade-up">
        <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Leaderboard</p>
        <h2 className="font-display font-bold text-3xl text-foreground tracking-wide mt-0.5">Peer Rankings</h2>
        {myRank >= 0 && (
          <p className="text-xs text-muted-foreground mt-1">
            You are ranked <span className="text-primary font-semibold">#{myRank + 1}</span> of {filtered.length} athletes
          </p>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 gap-2 animate-fade-up delay-50">
        <Select value={metricKey} onValueChange={setMetricKey}>
          <SelectTrigger data-testid="select-metric" className="bg-card border-border text-xs h-9 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANK_METRICS.map((m) => (
              <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={position} onValueChange={setPosition}>
          <SelectTrigger data-testid="select-position" className="bg-card border-border text-xs h-9 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Positions</SelectItem>
            {POSITIONS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={gradClass} onValueChange={setGradClass}>
          <SelectTrigger data-testid="select-grad-class" className="bg-card border-border text-xs h-9 rounded-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Classes</SelectItem>
            {GRAD_CLASSES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={stateFilter} onValueChange={setStateFilter}>
          <SelectTrigger data-testid="select-state" className="bg-card border-border text-xs h-9 rounded-xl">
            <SelectValue placeholder="All States" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All States</SelectItem>
            {availableStates.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Rankings List */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[72px] rounded-xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground">No athletes match these filters.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((row, idx) => {
            const isMe = row.isMe;
            const rank = idx + 1;
            const rankStyle = RANK_STYLES[idx] ?? null;
            const val = metricKey === "athleteIQ"
              ? (row.athleteIQ != null ? String(row.athleteIQ) : "—")
              : formatValue(metricKey, (row as unknown as Record<string, number | null>)[metricKey]);

            // All athletes with a public username have a clickable profile
            const username = (row as unknown as Record<string, unknown>).username as string | undefined;
            const isClickable = !!username;

            return (
              <div
                key={`${row.name}-${idx}`}
                data-testid={`rank-row-${idx}`}
                onClick={isClickable ? () => navigate(`/athlete/${username}`) : undefined}
                className={`rounded-xl border p-4 flex items-center gap-3 transition-all duration-200 animate-fade-up card-glow ${
                  isMe
                    ? "bg-primary/8 border-primary/30 card-glow-primary"
                    : rankStyle
                      ? `${rankStyle.bg}`
                      : "bg-card border-border"
                } ${isClickable ? "cursor-pointer hover:border-primary/50 active:scale-[0.99]" : ""}`}
                style={{ animationDelay: `${idx * 35}ms` }}
              >
                {/* Rank */}
                <div className="w-8 flex-shrink-0 text-center">
                  {rank <= 3 ? (
                    <span className="text-lg leading-none">{RANK_STYLES[idx].medal}</span>
                  ) : (
                    <span className={`font-display font-bold text-lg ${isMe ? "text-primary" : "text-muted-foreground"}`}>
                      {rank}
                    </span>
                  )}
                </div>

                {/* Avatar */}
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-lg flex-shrink-0 ${
                  isMe ? "bg-primary text-primary-foreground" : "bg-surface text-foreground"
                }`}>
                  {row.name.charAt(0)}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={`font-semibold text-sm truncate ${isMe ? "text-primary" : "text-foreground"}`}>
                      {row.name}
                      {isMe && (
                        <span className="ml-1.5 text-[9px] font-mono bg-primary/15 text-primary px-1.5 py-0.5 rounded-md">YOU</span>
                      )}
                    </p>
                    <VerifiedBadge tier={row.verificationTier as VerificationTier} size="sm" showLabel={false} />
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    <span className="font-mono font-semibold">{row.position}</span>
                    {" · "}Class of {row.gradClass}
                    {row.state && ` · ${row.state}`}
                  </p>
                </div>

                {/* Value */}
                <div className="text-right flex-shrink-0">
                  <p className={`font-display font-bold text-xl tracking-wide ${isMe ? "text-primary" : "text-foreground"}`}>
                    {val}
                  </p>
                  <p className="text-[9px] font-mono text-muted-foreground mt-0.5">
                    {RANK_METRICS.find(m => m.key === metricKey)?.label ?? ""}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {myRank === -1 && !isLoading && (
        <div className="rounded-xl bg-surface border border-border p-4 text-center animate-fade-up">
          <p className="text-xs text-muted-foreground">
            Log a session to appear on the rankings board.
          </p>
        </div>
      )}

      <p className="text-[9px] font-mono text-muted-foreground/50 text-center pb-2">
        Tap any athlete to view their full profile · Verified results marked with shield
      </p>
    </div>
  );
}
