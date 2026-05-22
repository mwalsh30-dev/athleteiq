import { useState } from "react";
import { useGetSessions, useCreateSession, useDeleteSession, getGetSessionsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { METRICS } from "@/lib/metrics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const today = () => new Date().toISOString().slice(0, 10);

export default function LogSession() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: sessions, isLoading } = useGetSessions();
  const createSession = useCreateSession();
  const deleteSession = useDeleteSession();

  const [date, setDate] = useState(today());
  const [notes, setNotes] = useState("");
  const [metrics, setMetrics] = useState<Record<string, string>>({});
  const [expandedSession, setExpandedSession] = useState<number | null>(null);

  function updateMetric(key: string, value: string) {
    setMetrics((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numericMetrics: Record<string, number | null> = {};
    for (const m of METRICS) {
      const v = metrics[m.key];
      numericMetrics[m.key] = v && v.trim() !== "" ? parseFloat(v) : null;
    }

    createSession.mutate(
      { data: { date, notes: notes || null, metrics: numericMetrics } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetSessionsQueryKey() });
          setDate(today());
          setNotes("");
          setMetrics({});
          toast({ title: "Session logged", description: "Your training session has been saved." });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to save session.", variant: "destructive" });
        },
      }
    );
  }

  function handleDelete(id: number) {
    deleteSession.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetSessionsQueryKey() });
          toast({ title: "Session deleted" });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to delete session.", variant: "destructive" });
        },
      }
    );
  }

  const grouped = METRICS.reduce<Record<string, typeof METRICS[number][]>>((acc, m) => {
    if (!acc[m.category]) acc[m.category] = [];
    acc[m.category].push(m);
    return acc;
  }, {});

  return (
    <div className="px-4 py-5 space-y-5" data-testid="log-session-page">
      {/* Log Form */}
      <form onSubmit={handleSubmit} className="rounded-xl bg-card border border-border p-4 space-y-4">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Testing day</p>
          <h2 className="text-xl font-bold text-foreground mt-0.5">Log Session</h2>
        </div>

        <div className="space-y-1">
          <Label htmlFor="session-date" className="text-xs text-muted-foreground uppercase tracking-wider font-mono">Date</Label>
          <Input
            id="session-date"
            data-testid="input-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="bg-background"
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="session-notes" className="text-xs text-muted-foreground uppercase tracking-wider font-mono">Notes</Label>
          <Input
            id="session-notes"
            data-testid="input-notes"
            placeholder="Freelap timing, turf field, camp eval..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="bg-background"
          />
        </div>

        {Object.entries(grouped).map(([category, mets]) => (
          <div key={category}>
            <p className="text-[10px] font-mono uppercase tracking-widest text-primary mb-2">{category}</p>
            <div className="grid grid-cols-2 gap-2">
              {mets.map((m) => (
                <div key={m.key} className="space-y-1">
                  <Label htmlFor={`metric-${m.key}`} className="text-xs text-muted-foreground">
                    {m.label}
                  </Label>
                  <Input
                    id={`metric-${m.key}`}
                    data-testid={`input-metric-${m.key}`}
                    inputMode="decimal"
                    placeholder={m.unit}
                    value={metrics[m.key] ?? ""}
                    onChange={(e) => updateMetric(m.key, e.target.value)}
                    className="bg-background"
                  />
                </div>
              ))}
            </div>
          </div>
        ))}

        <Button
          type="submit"
          data-testid="button-submit-session"
          className="w-full bg-primary text-primary-foreground font-bold hover:bg-primary/90"
          disabled={createSession.isPending}
        >
          {createSession.isPending ? "Saving..." : "Save Session"}
        </Button>
      </form>

      {/* Past Sessions */}
      <div className="space-y-3">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">History</p>
          <h2 className="text-xl font-bold text-foreground mt-0.5">Past Sessions</h2>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
          </div>
        ) : sessions && sessions.length > 0 ? (
          <div className="space-y-2">
            {[...sessions].reverse().map((session) => {
              const expanded = expandedSession === session.id;
              const metricKeys = Object.entries(session.metrics ?? {}).filter(([, v]) => v != null);
              return (
                <div
                  key={session.id}
                  data-testid={`session-row-${session.id}`}
                  className="rounded-xl bg-card border border-border overflow-hidden"
                >
                  <div
                    className="flex items-center justify-between p-3 cursor-pointer"
                    onClick={() => setExpandedSession(expanded ? null : session.id)}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-mono font-bold text-foreground text-sm">{session.date}</p>
                      <p className="text-xs text-muted-foreground truncate">{session.notes || "No notes"}</p>
                    </div>
                    <div className="flex items-center gap-2 ml-2">
                      <span className="text-xs text-muted-foreground font-mono">
                        {metricKeys.length} metrics
                      </span>
                      <button
                        data-testid={`button-delete-session-${session.id}`}
                        onClick={(e) => { e.stopPropagation(); handleDelete(session.id); }}
                        className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                        disabled={deleteSession.isPending}
                      >
                        <Trash2 size={15} />
                      </button>
                      {expanded ? <ChevronUp size={15} className="text-muted-foreground" /> : <ChevronDown size={15} className="text-muted-foreground" />}
                    </div>
                  </div>
                  {expanded && metricKeys.length > 0 && (
                    <div className="px-3 pb-3 grid grid-cols-3 gap-2 border-t border-border pt-3">
                      {metricKeys.map(([key, val]) => (
                        <div key={key} className="text-center">
                          <p className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">{key}</p>
                          <p className="text-sm font-bold font-mono text-foreground">{String(val)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border p-8 text-center">
            <p className="text-sm text-muted-foreground">No sessions logged yet.</p>
            <p className="text-xs text-muted-foreground mt-1">Fill out the form above to start tracking.</p>
          </div>
        )}
      </div>
    </div>
  );
}
