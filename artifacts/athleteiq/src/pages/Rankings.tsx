import { useState } from "react";
import { useGetRankings } from "@workspace/api-client-react";
import { METRICS, POSITIONS, GRAD_CLASSES, formatValue } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CheckCircle, Circle } from "lucide-react";

const RANK_METRICS = [
  { key: "athleteIQ", label: "AthleteIQ" },
  ...METRICS.filter((m) => m.weight > 0).map((m) => ({ key: m.key, label: m.label })),
];

export default function Rankings() {
  const { data: rankings, isLoading } = useGetRankings();
  const [metricKey, setMetricKey] = useState("athleteIQ");
  const [position, setPosition] = useState("ALL");
  const [gradClass, setGradClass] = useState("ALL");

  const metric = METRICS.find((m) => m.key === metricKey);

  const filtered = (rankings ?? [])
    .filter((r) => position === "ALL" || r.position === position)
    .filter((r) => gradClass === "ALL" || r.gradClass === gradClass)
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

  const myIndex = filtered.findIndex((r) => r.isMe);

  return (
    <div className="px-4 py-5 space-y-4" data-testid="rankings-page">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Leaderboard</p>
        <h2 className="text-xl font-bold text-foreground mt-0.5">Peer Rankings</h2>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-3 gap-2">
        <Select value={metricKey} onValueChange={setMetricKey}>
          <SelectTrigger data-testid="select-metric" className="bg-card border-border text-xs h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANK_METRICS.map((m) => (
              <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={position} onValueChange={setPosition}>
          <SelectTrigger data-testid="select-position" className="bg-card border-border text-xs h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Pos</SelectItem>
            {POSITIONS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={gradClass} onValueChange={setGradClass}>
          <SelectTrigger data-testid="select-grad-class" className="bg-card border-border text-xs h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Classes</SelectItem>
            {GRAD_CLASSES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Rankings List */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">No athletes match these filters.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((row, idx) => {
            const isMe = row.isMe;
            const val = metricKey === "athleteIQ"
              ? (row.athleteIQ != null ? String(row.athleteIQ) : "—")
              : formatValue(metricKey, (row as unknown as Record<string, number | null>)[metricKey]);
            const rank = idx + 1;
            return (
              <div
                key={`${row.name}-${idx}`}
                data-testid={`rank-row-${idx}`}
                className={`rounded-xl border p-3 flex items-center gap-3 transition-colors ${
                  isMe
                    ? "bg-primary/10 border-primary/40"
                    : "bg-card border-border"
                }`}
              >
                <span
                  className={`w-7 text-center text-sm font-bold font-mono ${
                    rank === 1 ? "text-yellow-400" : rank === 2 ? "text-slate-300" : rank === 3 ? "text-orange-400" : "text-muted-foreground"
                  }`}
                >
                  #{rank}
                </span>
                <div className="w-9 h-9 rounded-full bg-secondary flex items-center justify-center font-bold text-sm text-foreground flex-shrink-0">
                  {row.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className={`font-semibold text-sm truncate ${isMe ? "text-primary" : "text-foreground"}`}>
                      {row.name}
                      {isMe && <span className="ml-1 text-[10px] font-mono text-primary">(you)</span>}
                    </p>
                    {row.verified
                      ? <CheckCircle size={13} className="text-primary flex-shrink-0" />
                      : <Circle size={13} className="text-muted-foreground/40 flex-shrink-0" />
                    }
                  </div>
                  <p className="text-xs text-muted-foreground">{row.position} · Class of {row.gradClass}</p>
                </div>
                <span className={`font-bold font-mono text-sm ${isMe ? "text-primary" : "text-foreground"}`}>
                  {val}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {myIndex === -1 && !isLoading && (
        <p className="text-xs text-muted-foreground text-center px-4">
          Log a session to appear on the rankings board.
        </p>
      )}

      <p className="text-[10px] text-muted-foreground text-center px-2 pb-2">
        Demo rankings use placeholder data. Verified results are marked with a check.
      </p>
    </div>
  );
}
