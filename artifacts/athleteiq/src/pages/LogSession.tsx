import { useState, useEffect, useRef } from "react";
import {
  useGetSessions,
  useCreateSession,
  useDeleteSession,
  useUpdateSession,
  getGetSessionsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { METRICS } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { Trash2, ChevronDown, ChevronUp, Plus, Pencil, X, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const today = () => new Date().toISOString().slice(0, 10);

function formatSessionDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return `${month}/${day}/${year}`;
}

type MetricMap = Record<string, string>;

function metricsToStrings(metrics: unknown): MetricMap {
  const src = (metrics ?? {}) as Record<string, number | null | undefined>;
  const out: MetricMap = {};
  for (const m of METRICS) {
    const v = src[m.key];
    out[m.key] = v != null ? String(v) : "";
  }
  return out;
}

function stringsToNumbers(map: MetricMap): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const m of METRICS) {
    const v = map[m.key];
    out[m.key] = v && v.trim() !== "" ? parseFloat(v) : null;
  }
  return out;
}

// ── Height input: two integer fields (ft + in) ─────────────────────────
function HeightInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const parse = (v: string) => {
    const t = v !== "" ? Math.round(parseFloat(v)) : NaN;
    return isNaN(t) ? null : t;
  };
  const total = parse(value);
  const [ft, setFt] = useState(() => (total != null ? String(Math.floor(total / 12)) : ""));
  const [ins, setIns] = useState(() => (total != null ? String(total % 12) : ""));
  const prevRef = useRef(value);

  useEffect(() => {
    if (prevRef.current !== value) {
      prevRef.current = value;
      const t = parse(value);
      setFt(t != null ? String(Math.floor(t / 12)) : "");
      setIns(t != null ? String(t % 12) : "");
    }
  }, [value]);

  function emit(newFt: string, newIns: string) {
    if (newFt === "" && newIns === "") { onChange(""); return; }
    const f = parseInt(newFt, 10);
    const i = parseInt(newIns, 10);
    if (!isNaN(f) && !isNaN(i)) onChange(String(f * 12 + i));
  }

  const cls =
    "w-full bg-background border border-border rounded-xl px-2 py-2.5 pr-7 text-sm font-mono text-foreground text-center placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all";

  return (
    <div className="flex gap-1.5">
      <div className="relative flex-1">
        <input
          inputMode="numeric"
          placeholder="—"
          value={ft}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            setFt(v);
            emit(v, ins);
          }}
          className={cls}
        />
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted-foreground/60 pointer-events-none">
          ft
        </span>
      </div>
      <div className="relative flex-1">
        <input
          inputMode="numeric"
          placeholder="—"
          value={ins}
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, "");
            const clamped = raw !== "" && parseInt(raw, 10) > 11 ? "11" : raw;
            setIns(clamped);
            emit(ft, clamped);
          }}
          className={cls}
        />
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted-foreground/60 pointer-events-none">
          in
        </span>
      </div>
    </div>
  );
}

export default function LogSession() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: sessions, isLoading } = useGetSessions();
  const createSession = useCreateSession();
  const deleteSession = useDeleteSession();
  const updateSession = useUpdateSession();

  // — new session form state —
  const [date, setDate] = useState(today());
  const [notes, setNotes] = useState("");
  const [metrics, setMetrics] = useState<MetricMap>({});

  // — session history UI state —
  const [expandedSession, setExpandedSession] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editMetrics, setEditMetrics] = useState<MetricMap>({});

  function updateMetric(key: string, value: string) {
    setMetrics((prev) => ({ ...prev, [key]: value }));
  }

  function updateEditMetric(key: string, value: string) {
    setEditMetrics((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    createSession.mutate(
      { data: { date, notes: notes || null, metrics: stringsToNumbers(metrics) } },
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
      },
    );
  }

  function handleDelete(id: number) {
    deleteSession.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetSessionsQueryKey() });
          if (editingId === id) setEditingId(null);
          toast({ title: "Session deleted" });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to delete session.", variant: "destructive" });
        },
      },
    );
  }

  function startEdit(session: { id: number; date: string; notes: string | null; metrics: unknown }) {
    setEditingId(session.id);
    setEditDate(session.date);
    setEditNotes(session.notes ?? "");
    setEditMetrics(metricsToStrings(session.metrics));
    setExpandedSession(session.id);
  }

  function cancelEdit() {
    setEditingId(null);
  }

  function handleUpdate(id: number) {
    updateSession.mutate(
      {
        id,
        data: {
          date: editDate,
          notes: editNotes || null,
          metrics: stringsToNumbers(editMetrics),
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetSessionsQueryKey() });
          setEditingId(null);
          toast({ title: "Session updated", description: "Your session has been saved." });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to update session.", variant: "destructive" });
        },
      },
    );
  }

  const grouped = METRICS.reduce<Record<string, (typeof METRICS)[number][]>>((acc, m) => {
    if (!acc[m.category]) acc[m.category] = [];
    acc[m.category].push(m);
    return acc;
  }, {});

  const categoryColors: Record<string, string> = {
    Speed: "text-yellow-400",
    Explosion: "text-blue-400",
    Agility: "text-purple-400",
    Strength: "text-red-400",
    Profile: "text-muted-foreground",
  };

  return (
    <div className="px-4 py-5 space-y-5" data-testid="log-session-page">
      {/* ── Log Form ── */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up"
      >
        <div className="px-4 py-4 sm:px-5 border-b border-border bg-gradient-to-r from-card to-primary/5">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Testing day</p>
          <h2 className="font-display font-bold text-2xl text-foreground tracking-wide mt-0.5">Log Session</h2>
        </div>

        <div className="p-4 sm:p-5 space-y-4 sm:space-y-5">
          {/* Date + Notes */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="session-date"
                className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-2"
              >
                Date
              </label>
              <input
                id="session-date"
                data-testid="input-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
              />
            </div>
            <div>
              <label
                htmlFor="session-notes"
                className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-2"
              >
                Notes
              </label>
              <input
                id="session-notes"
                data-testid="input-notes"
                placeholder="Freelap, turf, camp…"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
              />
            </div>
          </div>

          {/* Metric categories */}
          {Object.entries(grouped).map(([category, mets]) => (
            <div key={category}>
              <div className="flex items-center gap-2 mb-3">
                <div className="h-px flex-1 bg-border" />
                <p
                  className={`text-[9px] font-mono font-bold uppercase tracking-widest ${categoryColors[category] ?? "text-muted-foreground"}`}
                >
                  {category}
                </p>
                <div className="h-px flex-1 bg-border" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {mets.map((m) => (
                  <div key={m.key} className={m.key === "height" ? "col-span-2" : ""}>
                    <label
                      htmlFor={`metric-${m.key}`}
                      className="block text-[10px] font-semibold text-muted-foreground mb-1.5"
                    >
                      {m.label}
                    </label>
                    {m.key === "height" ? (
                      <HeightInput
                        value={metrics[m.key] ?? ""}
                        onChange={(v) => updateMetric(m.key, v)}
                      />
                    ) : (
                      <div className="relative">
                        <input
                          id={`metric-${m.key}`}
                          data-testid={`input-metric-${m.key}`}
                          inputMode="decimal"
                          placeholder={m.placeholder}
                          value={metrics[m.key] ?? ""}
                          onChange={(e) => updateMetric(m.key, e.target.value)}
                          className="w-full bg-background border border-border rounded-xl px-3 py-2.5 pr-10 text-sm font-mono text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted-foreground/60">
                          {m.unit}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}

          <button
            type="submit"
            data-testid="button-submit-session"
            disabled={createSession.isPending}
            className="w-full bg-primary text-primary-foreground font-bold py-3.5 rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-primary/90 active:scale-[0.98] transition-all duration-150 disabled:opacity-50 shadow-lg shadow-primary/20 mt-2"
          >
            {createSession.isPending ? (
              <div className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" />
            ) : (
              <Plus size={16} strokeWidth={2.5} />
            )}
            {createSession.isPending ? "Saving…" : "Save Session"}
          </button>
        </div>
      </form>

      {/* ── Past Sessions ── */}
      <div className="space-y-3 animate-fade-up delay-100">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">History</p>
            <h2 className="font-display font-bold text-2xl text-foreground tracking-wide mt-0.5">Past Sessions</h2>
          </div>
          {sessions && sessions.length > 0 && (
            <span className="text-[10px] font-mono text-muted-foreground bg-surface border border-border px-2 py-1 rounded-md">
              {sessions.length} total
            </span>
          )}
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : sessions && sessions.length > 0 ? (
          <div className="space-y-2">
            {[...sessions].reverse().map((session, si) => {
              const expanded = expandedSession === session.id;
              const isEditing = editingId === session.id;
              const metricKeys = Object.entries(session.metrics ?? {}).filter(([, v]) => v != null);

              return (
                <div
                  key={session.id}
                  data-testid={`session-row-${session.id}`}
                  className="rounded-xl bg-card border border-border overflow-hidden card-glow transition-all duration-200 animate-fade-up"
                  style={{ animationDelay: `${si * 40}ms` }}
                >
                  {/* Row header */}
                  <div
                    className="flex items-center gap-3 p-4 cursor-pointer hover:bg-surface/50 transition-colors"
                    onClick={() => {
                      if (isEditing) return;
                      setExpandedSession(expanded ? null : session.id);
                    }}
                  >
                    <div className="w-1 h-8 rounded-full bg-primary/40 flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold text-lg text-foreground leading-tight tracking-wide">
                        {isEditing ? editDate : formatSessionDate(session.date)}
                      </p>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {isEditing
                          ? (editNotes || "No notes")
                          : (session.notes || "No notes")} · {metricKeys.length} metrics
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!isEditing && (
                        <button
                          data-testid={`button-edit-session-${session.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            startEdit(session);
                          }}
                          className="p-1.5 rounded-lg hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                          title="Edit session"
                        >
                          <Pencil size={13} />
                        </button>
                      )}
                      <button
                        data-testid={`button-delete-session-${session.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(session.id);
                        }}
                        className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                        disabled={deleteSession.isPending}
                        title="Delete session"
                      >
                        <Trash2 size={13} />
                      </button>
                      {!isEditing && (
                        <div className="text-muted-foreground">
                          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ── Edit form ── */}
                  {isEditing && (
                    <div className="border-t border-border px-3 pb-4 pt-3 space-y-3 animate-fade-up sm:px-4">
                      {/* Date + Notes */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1.5">
                            Date
                          </label>
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1.5">
                            Notes
                          </label>
                          <input
                            placeholder="Freelap, turf, camp…"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
                          />
                        </div>
                      </div>

                      {/* Metrics grid */}
                      {Object.entries(grouped).map(([category, mets]) => (
                        <div key={category}>
                          <div className="flex items-center gap-2 mb-2">
                            <div className="h-px flex-1 bg-border" />
                            <p
                              className={`text-[9px] font-mono font-bold uppercase tracking-widest ${categoryColors[category] ?? "text-muted-foreground"}`}
                            >
                              {category}
                            </p>
                            <div className="h-px flex-1 bg-border" />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {mets.map((m) => (
                              <div key={m.key} className={m.key === "height" ? "col-span-2" : ""}>
                                <label className="block text-[10px] font-semibold text-muted-foreground mb-1">
                                  {m.label}
                                </label>
                                {m.key === "height" ? (
                                  <HeightInput
                                    value={editMetrics[m.key] ?? ""}
                                    onChange={(v) => updateEditMetric(m.key, v)}
                                  />
                                ) : (
                                  <div className="relative">
                                    <input
                                      inputMode="decimal"
                                      placeholder={m.placeholder}
                                      value={editMetrics[m.key] ?? ""}
                                      onChange={(e) => updateEditMetric(m.key, e.target.value)}
                                      className="w-full bg-background border border-border rounded-xl px-3 py-2 pr-8 text-sm font-mono text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
                                    />
                                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] font-mono text-muted-foreground/60">
                                      {m.unit}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}

                      {/* Save / Cancel */}
                      <div className="flex gap-2 pt-1">
                        <button
                          data-testid={`button-save-edit-session-${session.id}`}
                          onClick={() => handleUpdate(session.id)}
                          disabled={updateSession.isPending}
                          className="flex-1 bg-primary text-primary-foreground font-bold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-primary/90 active:scale-[0.98] transition-all disabled:opacity-50"
                        >
                          {updateSession.isPending ? (
                            <div className="w-3.5 h-3.5 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" />
                          ) : (
                            <Check size={14} strokeWidth={2.5} />
                          )}
                          {updateSession.isPending ? "Saving…" : "Save Changes"}
                        </button>
                        <button
                          data-testid={`button-cancel-edit-session-${session.id}`}
                          onClick={cancelEdit}
                          className="px-4 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground hover:bg-surface transition-all flex items-center gap-1.5"
                        >
                          <X size={14} />
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ── Read-only expanded metrics ── */}
                  {expanded && !isEditing && metricKeys.length > 0 && (
                    <div className="px-4 pb-4 grid grid-cols-3 gap-2 border-t border-border pt-3 animate-fade-up">
                      {metricKeys.map(([key, val]) => {
                        const meta = METRICS.find((m) => m.key === key);
                        return (
                          <div key={key} className="bg-surface rounded-lg px-2 py-2 text-center">
                            <p className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground">
                              {meta?.label ?? key}
                            </p>
                            <p className="text-sm font-display font-bold text-foreground mt-0.5">
                              {String(val)}{" "}
                              <span className="text-[9px] font-mono font-normal text-muted-foreground">
                                {meta?.unit}
                              </span>
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <div className="w-12 h-12 rounded-xl bg-surface border border-border flex items-center justify-center mx-auto mb-3">
              <Plus size={20} className="text-muted-foreground" />
            </div>
            <p className="text-sm font-semibold text-foreground">No sessions yet</p>
            <p className="text-xs text-muted-foreground mt-1">Fill out the form above to start tracking.</p>
          </div>
        )}
      </div>
    </div>
  );
}
