import { useState, useEffect, useRef } from "react";
import {
  useGetSessions,
  useCreateSession,
  useDeleteSession,
  useUpdateSession,
  getGetSessionsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { METRICS, formatValue } from "@/lib/metrics";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  Trash2, ChevronDown, ChevronUp, Plus, Pencil, X, Check, Trophy, ChevronRight,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const today = () => new Date().toISOString().slice(0, 10);

function formatSessionDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return `${month}/${day}/${year}`;
}

type MetricMap = Record<string, string>;

// ── Constants ─────────────────────────────────────────────────────────────────

const SESSION_TYPES = [
  "Speed Session", "Testing Day", "Camp", "Combine",
  "Strength Session", "Body Measurements", "Game Verified",
] as const;

const TESTING_SOURCES = [
  "Freelap", "Laser", "Camp", "Combine", "Coach Verified",
  "Hudl", "Self Reported", "Weight Room", "Other",
] as const;

const SURFACES = ["Turf", "Grass", "Track", "Indoor", "Weight Room"] as const;

const TEMPLATES = [
  { id: "speed",    label: "Speed",    dot: "bg-yellow-400", sessionType: "Speed Session",     categories: ["Speed"]                        },
  { id: "testing",  label: "Testing",  dot: "bg-blue-400",   sessionType: "Testing Day",       categories: ["Speed", "Explosion", "Agility"] },
  { id: "strength", label: "Strength", dot: "bg-red-400",    sessionType: "Strength Session",  categories: ["Strength"]                      },
  { id: "body",     label: "Body",     dot: "bg-green-400",  sessionType: "Body Measurements", categories: ["Profile"]                       },
] as const;

type TemplateId = (typeof TEMPLATES)[number]["id"] | "all";

const CATEGORY_CFG: Record<string, { color: string; dot: string; display: string }> = {
  Speed:     { color: "text-yellow-400", dot: "bg-yellow-400",  display: "Speed"        },
  Explosion: { color: "text-blue-400",   dot: "bg-blue-400",    display: "Explosion"    },
  Agility:   { color: "text-purple-400", dot: "bg-purple-400",  display: "Agility"      },
  Strength:  { color: "text-red-400",    dot: "bg-red-400",     display: "Strength"     },
  Profile:   { color: "text-green-400",  dot: "bg-green-400",   display: "Body Metrics" },
};

// ── Auto-format decimal on blur ───────────────────────────────────────────────
// Timing: user types "468" → "4.68"; jump: "315" → "31.5"; whole-num: no change
function autoFormatDecimal(key: string, raw: string): string {
  const metric = METRICS.find((m) => m.key === key);
  if (!metric || metric.decimals === 0 || !raw.trim()) return raw;
  if (/^\d+$/.test(raw.trim())) {
    const n = parseInt(raw.trim(), 10);
    const divisor = metric.decimals === 2 ? 100 : 10;
    return (n / divisor).toFixed(metric.decimals);
  }
  return raw;
}

// ── String ↔ number converters ────────────────────────────────────────────────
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

// ── PR computation ────────────────────────────────────────────────────────────
type PREntry = { label: string; prev: string; current: string };

function computeNewPRs(
  newMetrics: MetricMap,
  previousSessions: Array<{ metrics: unknown }>,
): PREntry[] {
  const prs: PREntry[] = [];
  for (const m of METRICS) {
    const newValStr = newMetrics[m.key];
    if (!newValStr?.trim()) continue;
    const newVal = parseFloat(newValStr);
    if (isNaN(newVal)) continue;

    const prevVals = previousSessions
      .map((s) => {
        const v = (s.metrics as Record<string, number | null>)[m.key];
        return v != null ? Number(v) : null;
      })
      .filter((v): v is number => v !== null);

    if (prevVals.length === 0) continue;

    const prevBest =
      m.lowerIsBetter === true  ? Math.min(...prevVals)
      : m.lowerIsBetter === false ? Math.max(...prevVals)
      : null;

    if (prevBest === null) continue;

    const isNewPR =
      m.lowerIsBetter === true  ? newVal < prevBest
      : m.lowerIsBetter === false ? newVal > prevBest
      : false;

    if (isNewPR) {
      prs.push({ label: m.label, prev: formatValue(m.key, prevBest), current: formatValue(m.key, newVal) });
    }
  }
  return prs;
}

// ── Session highlights (top results + PR flags) ───────────────────────────────
function getSessionHighlights(
  session: { id: number; metrics: unknown; date: string },
  allSessions: Array<{ id: number; metrics: unknown; date: string }>,
): { text: string; isPR: boolean }[] {
  const sorted = [...allSessions].sort((a, b) => a.date.localeCompare(b.date));
  const idx = sorted.findIndex((s) => s.id === session.id);
  const prevSessions = sorted.slice(0, idx);
  const sessionMetrics = session.metrics as Record<string, number | null>;

  const highlights: { text: string; isPR: boolean }[] = [];
  for (const m of METRICS) {
    if (highlights.length >= 3) break;
    const val = sessionMetrics[m.key];
    if (val == null) continue;
    const numVal = Number(val);

    if (prevSessions.length === 0) {
      highlights.push({ text: `${m.label} ${formatValue(m.key, numVal)}`, isPR: false });
      continue;
    }

    const prevVals = prevSessions
      .map((s) => {
        const sv = (s.metrics as Record<string, number | null>)[m.key];
        return sv != null ? Number(sv) : null;
      })
      .filter((v): v is number => v !== null);

    if (prevVals.length === 0) {
      highlights.push({ text: `${m.label} ${formatValue(m.key, numVal)}`, isPR: false });
      continue;
    }

    const prevBest =
      m.lowerIsBetter === true  ? Math.min(...prevVals)
      : m.lowerIsBetter === false ? Math.max(...prevVals)
      : null;

    const isPR = prevBest !== null && (
      m.lowerIsBetter === true  ? numVal < prevBest
      : m.lowerIsBetter === false ? numVal > prevBest
      : false
    );

    highlights.push({ text: `${m.label} ${formatValue(m.key, numVal)}`, isPR });
  }
  return highlights;
}

// ── Height input ──────────────────────────────────────────────────────────────
function HeightInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const parse = (v: string) => { const t = v !== "" ? Math.round(parseFloat(v)) : NaN; return isNaN(t) ? null : t; };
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

  const cls = "w-full bg-background border border-border rounded-xl px-2 py-2.5 pr-7 text-sm font-mono text-foreground text-center placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all";

  return (
    <div className="flex gap-1.5">
      <div className="relative flex-1">
        <input inputMode="numeric" placeholder="—" value={ft}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setFt(v); emit(v, ins); }}
          className={cls} />
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted-foreground/60 pointer-events-none">ft</span>
      </div>
      <div className="relative flex-1">
        <input inputMode="numeric" placeholder="—" value={ins}
          onChange={(e) => { const raw = e.target.value.replace(/\D/g, ""); const clamped = raw !== "" && parseInt(raw, 10) > 11 ? "11" : raw; setIns(clamped); emit(ft, clamped); }}
          className={cls} />
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted-foreground/60 pointer-events-none">in</span>
      </div>
    </div>
  );
}

// ── Metric input with blur auto-format ────────────────────────────────────────
function MetricInput({ metricKey, value, onChange, placeholder, unit, compact = false }: {
  metricKey: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  unit: string;
  compact?: boolean;
}) {
  return (
    <div className="relative">
      <input
        id={`metric-${metricKey}`}
        data-testid={`input-metric-${metricKey}`}
        inputMode="numeric"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ""))}
        onBlur={(e) => {
          const formatted = autoFormatDecimal(metricKey, e.target.value);
          if (formatted !== e.target.value) onChange(formatted);
        }}
        className={cn(
          "w-full bg-background border border-border rounded-xl px-3 pr-10 text-sm font-mono text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all",
          compact ? "py-2" : "py-2.5",
        )}
      />
      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted-foreground/60 pointer-events-none">
        {unit}
      </span>
    </div>
  );
}

// ── Native select ─────────────────────────────────────────────────────────────
function NativeSelect({ value, onChange, options, placeholder, compact = false }: {
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
  placeholder?: string;
  compact?: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "w-full bg-background border border-border rounded-xl px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all appearance-none",
        compact ? "py-2" : "py-2.5",
        !value && "text-muted-foreground/40",
      )}
    >
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

// ── Category divider ──────────────────────────────────────────────────────────
function CategoryDivider({ category }: { category: string }) {
  const cfg = CATEGORY_CFG[category];
  return (
    <div className="flex items-center gap-2 mb-3">
      <div className="h-px flex-1 bg-border/60" />
      {cfg && <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", cfg.dot)} />}
      <p className={cn("text-[9px] font-mono font-bold uppercase tracking-widest", cfg?.color ?? "text-muted-foreground")}>
        {cfg?.display ?? category}
      </p>
      {cfg && <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", cfg.dot)} />}
      <div className="h-px flex-1 bg-border/60" />
    </div>
  );
}

// ── Metrics grid ──────────────────────────────────────────────────────────────
function MetricsGrid({
  grouped,
  metrics,
  onChange,
  activeCategories,
  compact = false,
}: {
  grouped: Record<string, (typeof METRICS)[number][]>;
  metrics: MetricMap;
  onChange: (key: string, v: string) => void;
  activeCategories: string[] | null;
  compact?: boolean;
}) {
  return (
    <>
      {Object.entries(grouped).map(([category, mets]) => {
        if (activeCategories && !activeCategories.includes(category)) return null;
        return (
          <div key={category}>
            <CategoryDivider category={category} />
            <div className="grid grid-cols-2 gap-3">
              {mets.map((m) => (
                <div key={m.key} className={m.key === "height" ? "col-span-2" : ""}>
                  <label htmlFor={`metric-${m.key}`} className="block text-[10px] font-semibold text-muted-foreground mb-1.5">
                    {m.label}
                  </label>
                  {m.key === "height" ? (
                    <HeightInput value={metrics[m.key] ?? ""} onChange={(v) => onChange(m.key, v)} />
                  ) : (
                    <MetricInput
                      metricKey={m.key}
                      value={metrics[m.key] ?? ""}
                      onChange={(v) => onChange(m.key, v)}
                      placeholder={m.placeholder}
                      unit={m.unit}
                      compact={compact}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </>
  );
}

// ── PR Banner ─────────────────────────────────────────────────────────────────
function PRBanner({ prs, onClose }: { prs: PREntry[]; onClose: () => void }) {
  return (
    <div className="rounded-2xl border border-primary/40 bg-primary/10 overflow-hidden animate-fade-up">
      <div className="px-4 py-3 border-b border-primary/20 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy size={14} className="text-primary" />
          <span className="font-display font-bold text-sm text-primary">
            {prs.length === 1 ? "New Personal Record!" : `${prs.length} New Personal Records!`}
          </span>
        </div>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors p-0.5">
          <X size={14} />
        </button>
      </div>
      <div className="px-4 py-3 space-y-2.5">
        {prs.map((pr, i) => (
          <div key={i} className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono text-muted-foreground">{pr.label}</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono text-muted-foreground/50 line-through">{pr.prev}</span>
              <ChevronRight size={10} className="text-primary/60 flex-shrink-0" />
              <span className="text-[13px] font-display font-bold text-primary">{pr.current}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function LogSession() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: sessions, isLoading } = useGetSessions();
  const createSession = useCreateSession();
  const deleteSession = useDeleteSession();
  const updateSession = useUpdateSession();

  // ── New session form state ────────────────────────────────────────────────
  const [activeTemplate, setActiveTemplate] = useState<TemplateId>("all");
  const [date, setDate] = useState(today());
  const [sessionType, setSessionType] = useState("");
  const [source, setSource] = useState("");
  const [surface, setSurface] = useState("");
  const [notes, setNotes] = useState("");
  const [metrics, setMetrics] = useState<MetricMap>({});
  const [prBanner, setPrBanner] = useState<PREntry[] | null>(null);

  // ── Edit state ────────────────────────────────────────────────────────────
  const [expandedSession, setExpandedSession] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editSessionType, setEditSessionType] = useState("");
  const [editSource, setEditSource] = useState("");
  const [editSurface, setEditSurface] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editMetrics, setEditMetrics] = useState<MetricMap>({});

  // ── Computed ──────────────────────────────────────────────────────────────
  const grouped = METRICS.reduce<Record<string, (typeof METRICS)[number][]>>((acc, m) => {
    if (!acc[m.category]) acc[m.category] = [];
    acc[m.category]!.push(m);
    return acc;
  }, {});

  const activeCategories: string[] | null =
    activeTemplate === "all"
      ? null
      : [...(TEMPLATES.find((t) => t.id === activeTemplate)?.categories ?? [])];

  // ── Handlers ──────────────────────────────────────────────────────────────
  function selectTemplate(tpl: (typeof TEMPLATES)[number]) {
    setActiveTemplate(tpl.id);
    setSessionType(tpl.sessionType);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const previousSessions = sessions ?? [];
    createSession.mutate(
      {
        data: {
          date,
          sessionType: sessionType || null,
          source: source || null,
          surface: surface || null,
          notes: notes || null,
          metrics: stringsToNumbers(metrics),
        },
      },
      {
        onSuccess: () => {
          const prs = computeNewPRs(metrics, previousSessions);
          queryClient.invalidateQueries({ queryKey: getGetSessionsQueryKey() });
          setDate(today());
          setSessionType("");
          setSource("");
          setSurface("");
          setNotes("");
          setMetrics({});
          setActiveTemplate("all");
          if (prs.length > 0) {
            setPrBanner(prs);
          } else {
            toast({ title: "Session logged", description: "Your training session has been saved." });
          }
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

  function startEdit(session: {
    id: number; date: string; sessionType?: string | null;
    source?: string | null; surface?: string | null;
    notes: string | null; metrics: unknown;
  }) {
    setEditingId(session.id);
    setEditDate(session.date);
    setEditSessionType(session.sessionType ?? "");
    setEditSource(session.source ?? "");
    setEditSurface(session.surface ?? "");
    setEditNotes(session.notes ?? "");
    setEditMetrics(metricsToStrings(session.metrics));
    setExpandedSession(session.id);
  }

  function cancelEdit() { setEditingId(null); }

  function handleUpdate(id: number) {
    updateSession.mutate(
      {
        id,
        data: {
          date: editDate,
          sessionType: editSessionType || null,
          source: editSource || null,
          surface: editSurface || null,
          notes: editNotes || null,
          metrics: stringsToNumbers(editMetrics),
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetSessionsQueryKey() });
          setEditingId(null);
          toast({ title: "Session updated" });
        },
        onError: () => {
          toast({ title: "Error", description: "Failed to update session.", variant: "destructive" });
        },
      },
    );
  }

  const fieldCls = "w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all";

  return (
    <div className="px-4 py-5 space-y-5" data-testid="log-session-page">

      {/* ── PR Banner ── */}
      {prBanner && (
        <PRBanner prs={prBanner} onClose={() => setPrBanner(null)} />
      )}

      {/* ── Log Form ── */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-card border border-border overflow-hidden card-glow animate-fade-up"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-border bg-gradient-to-r from-card to-primary/5">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
            {sessionType || "New Entry"}
          </p>
          <h2 className="font-display font-bold text-2xl text-foreground tracking-wide mt-0.5">Log Session</h2>
        </div>

        <div className="p-4 space-y-4">

          {/* ── Quick templates ── */}
          <div>
            <p className="text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-2">
              Quick Templates
            </p>
            <div className="flex flex-wrap gap-2">
              {TEMPLATES.map((tpl) => {
                const active = activeTemplate === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => selectTemplate(tpl)}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-mono font-semibold whitespace-nowrap transition-all duration-150",
                      active
                        ? "border-primary/60 bg-primary/10 text-primary shadow-sm shadow-primary/10"
                        : "border-border bg-surface text-muted-foreground hover:border-primary/25 hover:text-foreground",
                    )}
                  >
                    <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", tpl.dot)} />
                    {tpl.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Date | Source ── */}
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1.5">
                Date
              </label>
              <input
                id="session-date"
                data-testid="input-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className={cn(fieldCls, "w-full")}
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1.5">
                Source
              </label>
              <NativeSelect
                value={source}
                onChange={setSource}
                options={TESTING_SOURCES}
                placeholder="Select…"
              />
            </div>
          </div>

          {/* ── Session Type | Surface ── */}
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1.5">
                Session Type
              </label>
              <NativeSelect
                value={sessionType}
                onChange={setSessionType}
                options={SESSION_TYPES}
                placeholder="Select…"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1.5">
                Surface
              </label>
              <NativeSelect
                value={surface}
                onChange={setSurface}
                options={SURFACES}
                placeholder="Select…"
              />
            </div>
          </div>

          {/* ── Metric categories ── */}
          <MetricsGrid
            grouped={grouped}
            metrics={metrics}
            onChange={(key, v) => setMetrics((prev) => ({ ...prev, [key]: v }))}
            activeCategories={activeCategories}
          />

          {/* ── Show all metrics link (when template active) ── */}
          {activeTemplate !== "all" && (
            <button
              type="button"
              onClick={() => setActiveTemplate("all")}
              className="w-full text-[10px] font-mono text-muted-foreground/50 hover:text-muted-foreground text-center py-1 transition-colors"
            >
              + Show all metrics
            </button>
          )}

          {/* ── Notes (optional) ── */}
          <div>
            <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1.5">
              Notes <span className="normal-case font-normal opacity-50">(optional)</span>
            </label>
            <input
              id="session-notes"
              data-testid="input-notes"
              placeholder="Additional comments…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={fieldCls + " placeholder:text-muted-foreground/30"}
            />
          </div>

          {/* ── Submit ── */}
          <button
            type="submit"
            data-testid="button-submit-session"
            disabled={createSession.isPending}
            className="w-full bg-primary text-primary-foreground font-bold py-3.5 rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-primary/90 active:scale-[0.98] transition-all duration-150 disabled:opacity-50 shadow-lg shadow-primary/20 mt-1"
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
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
          </div>
        ) : sessions && sessions.length > 0 ? (
          <div className="space-y-2">
            {[...sessions].reverse().map((session, si) => {
              const expanded = expandedSession === session.id;
              const isEditing = editingId === session.id;
              const metricKeys = Object.entries(session.metrics ?? {}).filter(([, v]) => v != null);
              const highlights = getSessionHighlights(session, sessions);
              const hasPRs = highlights.some((h) => h.isPR);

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
                    onClick={() => { if (isEditing) return; setExpandedSession(expanded ? null : session.id); }}
                  >
                    <div className={cn(
                      "w-1 h-8 rounded-full flex-shrink-0",
                      hasPRs ? "bg-primary" : "bg-primary/30",
                    )} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-display font-bold text-[15px] text-foreground leading-tight tracking-wide">
                          {isEditing ? editDate : formatSessionDate(session.date)}
                        </p>
                        {session.sessionType && !isEditing && (
                          <span className="text-[8px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-surface border border-border text-muted-foreground leading-none">
                            {session.sessionType}
                          </span>
                        )}
                        {hasPRs && !isEditing && (
                          <span className="inline-flex items-center gap-0.5 text-[8px] font-mono font-bold text-primary leading-none">
                            <Trophy size={8} /> PR
                          </span>
                        )}
                      </div>

                      {/* Highlights summary */}
                      {!isEditing && highlights.length > 0 ? (
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          {highlights.map((h, hi) => (
                            <span key={hi} className={cn(
                              "text-[9px] font-mono leading-none",
                              h.isPR ? "text-primary font-bold" : "text-muted-foreground/60",
                            )}>
                              {h.isPR && "✓ "}{h.text}
                            </span>
                          ))}
                        </div>
                      ) : isEditing ? (
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">{editNotes || "No notes"}</p>
                      ) : (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {session.notes || (session.source ?? "No notes")} · {metricKeys.length} metrics
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!isEditing && (
                        <button
                          data-testid={`button-edit-session-${session.id}`}
                          onClick={(e) => { e.stopPropagation(); startEdit(session); }}
                          className="p-1.5 rounded-lg hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                          title="Edit session"
                        >
                          <Pencil size={13} />
                        </button>
                      )}
                      <button
                        data-testid={`button-delete-session-${session.id}`}
                        onClick={(e) => { e.stopPropagation(); handleDelete(session.id); }}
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
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1">Date</label>
                          <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)}
                            className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all" />
                        </div>
                        <div>
                          <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1">Source</label>
                          <NativeSelect value={editSource} onChange={setEditSource} options={TESTING_SOURCES} placeholder="Select…" compact />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1">Session Type</label>
                          <NativeSelect value={editSessionType} onChange={setEditSessionType} options={SESSION_TYPES} placeholder="Select…" compact />
                        </div>
                        <div>
                          <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1">Surface</label>
                          <NativeSelect value={editSurface} onChange={setEditSurface} options={SURFACES} placeholder="Select…" compact />
                        </div>
                      </div>

                      <MetricsGrid
                        grouped={grouped}
                        metrics={editMetrics}
                        onChange={(key, v) => setEditMetrics((prev) => ({ ...prev, [key]: v }))}
                        activeCategories={null}
                        compact
                      />

                      <div>
                        <label className="block text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground mb-1">Notes</label>
                        <input placeholder="Additional comments…" value={editNotes} onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all" />
                      </div>

                      <div className="flex gap-2 pt-1">
                        <button
                          data-testid={`button-save-edit-session-${session.id}`}
                          onClick={() => handleUpdate(session.id)}
                          disabled={updateSession.isPending}
                          className="flex-1 bg-primary text-primary-foreground font-bold py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 hover:bg-primary/90 active:scale-[0.98] transition-all disabled:opacity-50"
                        >
                          {updateSession.isPending
                            ? <div className="w-3.5 h-3.5 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" />
                            : <Check size={14} strokeWidth={2.5} />}
                          {updateSession.isPending ? "Saving…" : "Save Changes"}
                        </button>
                        <button
                          data-testid={`button-cancel-edit-session-${session.id}`}
                          onClick={cancelEdit}
                          className="px-4 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground hover:bg-surface transition-all flex items-center gap-1.5"
                        >
                          <X size={14} /> Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ── Read-only expanded metrics ── */}
                  {expanded && !isEditing && metricKeys.length > 0 && (
                    <div className="px-4 pb-4 border-t border-border pt-3 animate-fade-up space-y-3">
                      {/* Source / Surface / Notes metadata */}
                      {(session.source || session.surface || session.notes) && (
                        <div className="flex flex-wrap gap-2">
                          {session.source && (
                            <span className="text-[9px] font-mono px-2 py-1 rounded-md bg-surface border border-border text-muted-foreground">
                              {session.source}
                            </span>
                          )}
                          {session.surface && (
                            <span className="text-[9px] font-mono px-2 py-1 rounded-md bg-surface border border-border text-muted-foreground">
                              {session.surface}
                            </span>
                          )}
                          {session.notes && (
                            <span className="text-[9px] font-mono text-muted-foreground/60 italic self-center">
                              {session.notes}
                            </span>
                          )}
                        </div>
                      )}
                      {/* Metric tiles */}
                      <div className="grid grid-cols-3 gap-2">
                        {metricKeys.map(([key, val]) => {
                          const meta = METRICS.find((m) => m.key === key);
                          const cfg = meta ? CATEGORY_CFG[meta.category] : null;
                          return (
                            <div key={key} className="bg-surface rounded-lg px-2 py-2 text-center">
                              <p className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground leading-none">
                                {meta?.label ?? key}
                              </p>
                              <p className={cn("text-sm font-display font-bold mt-0.5", cfg?.color ?? "text-foreground")}>
                                {String(val)}{" "}
                                <span className="text-[9px] font-mono font-normal text-muted-foreground">{meta?.unit}</span>
                              </p>
                            </div>
                          );
                        })}
                      </div>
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
