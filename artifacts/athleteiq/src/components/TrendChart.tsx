import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";
import { METRICS, PERCENTILE_50 } from "@/lib/metrics";

// ── Types ─────────────────────────────────────────────────────────────

interface Session {
  date: string;
  metrics?: Record<string, number | null | undefined>;
}

export interface TrendChartProps {
  sessions: Session[];
  primaryKey: string;
  overlayKey?: string | null;
  height?: number;
  showGrid?: boolean;
  showPercentile?: boolean;
}

// ── Palette ───────────────────────────────────────────────────────────

const C = {
  primary:   "hsl(75 100% 50%)",
  overlay:   "hsl(210 90% 65%)",
  pr:        "hsl(45 100% 58%)",
  pct:       "hsl(220 10% 42%)",
  bg:        "hsl(220 22% 4%)",
  grid:      "hsl(220 22% 10%)",
  improved:  "hsl(75 100% 50%)",
  regressed: "hsl(0 72% 58%)",
} as const;

// ── Helpers ───────────────────────────────────────────────────────────

function getVal(s: Session, key: string): number | null {
  const v = s.metrics?.[key];
  return v != null ? Number(v) : null;
}

function fmtDate(iso: string): string {
  const parts = iso.slice(0, 10).split("-").map(Number);
  return `${parts[1]}/${parts[2]}/${String(parts[0]).slice(2)}`;
}

function computePRIndices(
  sessions: Session[],
  key: string,
  lowerIsBetter: boolean | null,
): Set<number> {
  let best: number | null = null;
  const result = new Set<number>();
  sessions.forEach((s, i) => {
    const val = getVal(s, key);
    if (val == null) return;
    const isBetter =
      best == null ||
      (lowerIsBetter === true  && val < best) ||
      (lowerIsBetter === false && val > best);
    if (isBetter) { best = val; result.add(i); }
  });
  return result;
}

// ── Custom dots ───────────────────────────────────────────────────────

function makeDot(dataKey: string, color: string) {
  return function Dot(props: unknown) {
    const { cx, cy, payload } = props as {
      cx?: number; cy?: number; payload?: Record<string, unknown>;
    };
    if (cx == null || cy == null || payload?.[dataKey] == null) return <g />;

    if (payload[`${dataKey}_pr`]) {
      return (
        <g>
          {/* Outer aura */}
          <circle cx={cx} cy={cy} r={16} fill={C.pr} opacity={0.07} />
          <circle cx={cx} cy={cy} r={10} fill={C.pr} opacity={0.14} />
          {/* Core dot */}
          <circle
            cx={cx} cy={cy} r={5.5}
            fill={C.pr} stroke={C.bg} strokeWidth={2}
            style={{ filter: `drop-shadow(0 0 7px ${C.pr})` }}
          />
          {/* Connector tick */}
          <line
            x1={cx} y1={cy - 9} x2={cx} y2={cy - 19}
            stroke={C.pr} strokeWidth={1} strokeOpacity={0.4}
          />
          {/* PR pill label */}
          <rect
            x={cx - 10} y={cy - 29} width={20} height={11}
            rx={4}
            fill="hsl(45 100% 58% / 0.15)"
            stroke={C.pr} strokeWidth={0.6} strokeOpacity={0.6}
          />
          <text
            x={cx} y={cy - 21}
            textAnchor="middle"
            fontSize={7}
            fontFamily="Space Mono, monospace"
            fill={C.pr}
            fontWeight="bold"
            letterSpacing={0.5}
          >
            PR
          </text>
        </g>
      );
    }

    // Regular session dot
    return (
      <circle
        cx={cx} cy={cy} r={4}
        fill={color} stroke={C.bg} strokeWidth={1.5}
        style={{ filter: `drop-shadow(0 0 5px ${color}90)` }}
      />
    );
  };
}

function makeActiveDot(color: string) {
  return function ActiveDot(props: unknown) {
    const { cx, cy } = props as { cx?: number; cy?: number };
    if (cx == null || cy == null) return <g />;
    return (
      <g>
        <circle cx={cx} cy={cy} r={22} fill={color} opacity={0.04} />
        <circle cx={cx} cy={cy} r={14} fill={color} opacity={0.09} />
        <circle cx={cx} cy={cy} r={8} fill={color} opacity={0.15} />
        <circle
          cx={cx} cy={cy} r={6}
          fill={color} stroke={C.bg} strokeWidth={2}
          style={{ filter: `drop-shadow(0 0 10px ${color})` }}
        />
      </g>
    );
  };
}

// ── Tooltip ───────────────────────────────────────────────────────────

interface TooltipEntry {
  dataKey: string;
  value: number;
  color: string;
  payload?: Record<string, unknown>;
}

function ChartTooltip({
  active,
  payload,
  label,
  keys,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
  keys: string[];
}) {
  if (!active || !payload?.length) return null;

  // Deduplicate by dataKey — glow series and real series share the same key,
  // causing Recharts to include each metric twice in the payload. Keep the
  // last occurrence, which is the real (styled) series with the correct color.
  const seenKeys = new Set<string>();
  const entries: TooltipEntry[] = [];
  for (let i = payload.length - 1; i >= 0; i--) {
    const p = payload[i];
    if (keys.includes(p.dataKey) && !seenKeys.has(p.dataKey)) {
      seenKeys.add(p.dataKey);
      entries.unshift(p);
    }
  }
  if (!entries.length) return null;

  const sessionIdx = payload[0]?.payload?._i;
  const sessionNum = typeof sessionIdx === "number" ? sessionIdx + 1 : null;

  return (
    <div
      className="rounded-xl border border-white/8 pointer-events-none"
      style={{
        background: "hsl(220 22% 7% / 0.97)",
        backdropFilter: "blur(12px)",
        boxShadow: "0 0 0 1px hsl(220 22% 14%), 0 8px 32px hsl(220 22% 2% / 0.8), 0 2px 8px hsl(220 22% 0% / 0.6)",
        minWidth: 180,
        padding: "12px 14px",
      }}
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-3 pb-2 mb-2 border-b border-white/6">
        <p className="text-[10px] font-mono text-muted-foreground tracking-wide">
          {label}
        </p>
        {sessionNum != null && (
          <span
            className="text-[8px] font-mono font-bold text-muted-foreground/50 px-1.5 py-0.5 rounded"
            style={{ background: "hsl(220 22% 11%)" }}
          >
            S{sessionNum}
          </span>
        )}
      </div>

      {/* Metric rows */}
      {entries.map((e) => {
        const meta = METRICS.find((m) => m.key === e.dataKey);
        const isPR   = e.payload?.[`${e.dataKey}_pr`]   as boolean      | undefined;
        const prevVal = e.payload?.[`${e.dataKey}_prev`] as number | null | undefined;
        const delta   = prevVal != null && typeof e.value === "number" ? e.value - prevVal : null;

        const improved =
          delta == null
            ? null
            : meta?.lowerIsBetter === true
              ? delta < 0
              : meta?.lowerIsBetter === false
                ? delta > 0
                : null;

        const formatted =
          typeof e.value === "number"
            ? `${e.value.toFixed(meta?.decimals ?? 1)} ${meta?.unit ?? ""}`
            : String(e.value);

        const deltaFormatted =
          delta != null
            ? `${delta > 0 ? "+" : ""}${delta.toFixed(meta?.decimals ?? 1)} ${meta?.unit ?? ""}`
            : null;

        return (
          <div key={e.dataKey} className="mt-2">
            {/* Value row */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 min-w-0">
                <div
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ background: e.color, boxShadow: `0 0 6px ${e.color}80` }}
                />
                <span className="text-[10px] font-mono text-muted-foreground/80 truncate">
                  {meta?.label ?? e.dataKey}
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <span
                  className="font-display font-bold text-[13px] leading-none"
                  style={{ color: e.color, textShadow: `0 0 12px ${e.color}60` }}
                >
                  {formatted}
                </span>
                {isPR && (
                  <span
                    className="text-[7px] font-mono font-bold px-1 py-0.5 rounded uppercase tracking-wide"
                    style={{
                      background: "hsl(45 100% 58% / 0.15)",
                      color: C.pr,
                      border: "0.5px solid hsl(45 100% 58% / 0.4)",
                    }}
                  >
                    PR
                  </span>
                )}
              </div>
            </div>

            {/* Delta / trend row */}
            {deltaFormatted != null && (
              <div className="flex items-center justify-end gap-1 mt-1">
                <span
                  className="text-[9px] font-mono font-bold"
                  style={{
                    color:
                      improved === true
                        ? C.improved
                        : improved === false
                          ? C.regressed
                          : "hsl(220 10% 45%)",
                  }}
                >
                  {improved === true ? "▲" : improved === false ? "▼" : "—"}{" "}
                  {deltaFormatted}
                </span>
                <span className="text-[8px] font-mono text-muted-foreground/30">
                  vs prev
                </span>
              </div>
            )}
          </div>
        );
      })}

      {/* Percentile footnote — show if single primary metric */}
      {entries.length === 1 && (() => {
        const e = entries[0];
        const meta = METRICS.find((m) => m.key === e.dataKey);
        const p50 = PERCENTILE_50[e.dataKey];
        if (p50 == null || typeof e.value !== "number") return null;
        const above =
          meta?.lowerIsBetter === true  ? e.value < p50 :
          meta?.lowerIsBetter === false ? e.value > p50 : null;
        if (above == null) return null;
        return (
          <div
            className="mt-2.5 pt-2 border-t border-white/5 flex items-center gap-1"
          >
            <span
              className="text-[8px] font-mono font-bold"
              style={{ color: above ? C.improved : C.pct }}
            >
              {above ? "↑" : "↓"}
            </span>
            <span className="text-[8px] font-mono text-muted-foreground/50">
              {above ? "above" : "below"} HS avg · avg = {p50} {meta?.unit}
            </span>
          </div>
        );
      })()}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────

export default function TrendChart({
  sessions,
  primaryKey,
  overlayKey,
  height = 160,
  showGrid = false,
  showPercentile = true,
}: TrendChartProps) {
  const primaryMeta = METRICS.find((m) => m.key === primaryKey);
  const keys = [primaryKey, ...(overlayKey ? [overlayKey] : [])];

  // PR index sets
  const prSets: Record<string, Set<number>> = {};
  for (const key of keys) {
    const meta = METRICS.find((m) => m.key === key);
    prSets[key] = computePRIndices(sessions, key, meta?.lowerIsBetter ?? null);
  }

  // Deduplicate sessions prop by index before building chart data.
  // If the caller accidentally passes duplicate sessions, warn and drop them.
  const dedupedSessions = sessions.filter((s, i, arr) => {
    const first = arr.findIndex((x) => x === s);
    if (first !== i) {
      console.warn(`[TrendChart] Duplicate session detected at index ${i} (first seen at ${first}) — skipping.`);
      return false;
    }
    return true;
  });

  // Build chart data with PR flags and previous-value deltas
  const seenDataIndices = new Set<number>();
  const data = dedupedSessions
    .map((s, i) => {
      const point: Record<string, unknown> = { date: fmtDate(s.date), _i: i };
      for (const key of keys) {
        const val = getVal(s, key);
        point[key] = val;
        point[`${key}_pr`] = prSets[key]?.has(i) ?? false;
        if (val != null) {
          let prev: number | null = null;
          for (let j = i - 1; j >= 0; j--) {
            const v = getVal(dedupedSessions[j], key);
            if (v != null) { prev = v; break; }
          }
          point[`${key}_prev`] = prev;
        }
      }
      return point;
    })
    .filter((p) => {
      if (!keys.some((k) => p[k] != null)) return false;
      const idx = p._i as number;
      if (seenDataIndices.has(idx)) {
        console.warn(`[TrendChart] Duplicate data point index ${idx} — skipping.`);
        return false;
      }
      seenDataIndices.add(idx);
      return true;
    });

  if (data.length < 1) return null;

  // Y-axis domains with generous padding
  const primaryVals = data
    .map((d) => d[primaryKey] as number | null)
    .filter((v): v is number => v != null);
  const pMin = Math.min(...primaryVals);
  const pMax = Math.max(...primaryVals);
  const pPad = (pMax - pMin) * 0.35 || pMax * 0.08;
  const primaryDomain: [number, number] = [pMin - pPad, pMax + pPad + (pMax - pMin) * 0.15];

  const overlayVals = overlayKey
    ? data.map((d) => d[overlayKey] as number | null).filter((v): v is number => v != null)
    : [];
  const oMin = overlayVals.length ? Math.min(...overlayVals) : 0;
  const oMax = overlayVals.length ? Math.max(...overlayVals) : 0;
  const oPad = (oMax - oMin) * 0.35 || oMax * 0.08;
  const overlayDomain: [number, number] | ["auto", "auto"] = overlayVals.length
    ? [oMin - oPad, oMax + oPad]
    : ["auto", "auto"];

  const percentileVal =
    showPercentile && primaryKey ? PERCENTILE_50[primaryKey] : undefined;

  const showPctLine =
    percentileVal != null &&
    percentileVal >= primaryDomain[0] - pPad &&
    percentileVal <= primaryDomain[1] + pPad;

  const glowId    = `glow-blur-${primaryKey}`;
  const gradId    = `grad-fill-${primaryKey}`;
  const glowIdOvl = `glow-blur-${overlayKey ?? "ovl"}`;
  const gradIdOvl = `grad-fill-${overlayKey ?? "ovl"}`;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart
        data={data}
        margin={{ top: 28, right: showPctLine ? 40 : 12, left: 0, bottom: 2 }}
      >
        {/* ── Defs ── */}
        <defs>
          {/* Primary gradient fill */}
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={C.primary} stopOpacity={0.45} />
            <stop offset="55%"  stopColor={C.primary} stopOpacity={0.12} />
            <stop offset="100%" stopColor={C.primary} stopOpacity={0}    />
          </linearGradient>

          {/* Overlay gradient fill */}
          {overlayKey && (
            <linearGradient id={gradIdOvl} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"   stopColor={C.overlay} stopOpacity={0.35} />
              <stop offset="55%"  stopColor={C.overlay} stopOpacity={0.08} />
              <stop offset="100%" stopColor={C.overlay} stopOpacity={0}    />
            </linearGradient>
          )}

          {/* Gaussian blur for glow lines */}
          <filter id={glowId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="4" />
          </filter>
          {overlayKey && (
            <filter id={glowIdOvl} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="4" />
            </filter>
          )}
        </defs>

        {/* ── Grid ── */}
        {showGrid && (
          <CartesianGrid
            stroke={C.grid}
            strokeDasharray="2 6"
            vertical={false}
            strokeOpacity={0.8}
          />
        )}
        {/* Always show subtle grid for depth */}
        {!showGrid && (
          <CartesianGrid
            stroke={C.grid}
            strokeDasharray="2 8"
            vertical={false}
            strokeOpacity={0.5}
          />
        )}

        {/* ── Axes ── */}
        <XAxis
          dataKey="date"
          tick={{
            fontSize: 9,
            fill: "hsl(220 10% 40%)",
            fontFamily: "Space Mono, monospace",
            fontWeight: 500,
          }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          dy={4}
        />
        <YAxis yAxisId="primary" domain={primaryDomain} hide />
        {overlayKey && (
          <YAxis
            yAxisId="overlay"
            orientation="right"
            domain={overlayDomain}
            hide
          />
        )}

        {/* ── Percentile reference line ── */}
        {showPctLine && (
          <ReferenceLine
            yAxisId="primary"
            y={percentileVal}
            stroke={C.pct}
            strokeDasharray="3 4"
            strokeWidth={1.5}
            strokeOpacity={0.7}
            label={{
              value: `HS Avg · ${percentileVal}${primaryMeta?.unit ?? ""}`,
              position: "insideTopRight",
              fontSize: 7,
              fill: C.pct,
              fontFamily: "Space Mono, monospace",
              fontWeight: "bold",
              dx: 4,
              dy: -6,
            }}
          />
        )}

        {/* ── Tooltip ── */}
        <RechartsTooltip
          content={(props) => (
            <ChartTooltip
              active={props.active}
              payload={props.payload as TooltipEntry[]}
              label={props.label as string}
              keys={keys}
            />
          )}
          cursor={{
            stroke: "hsl(220 22% 30%)",
            strokeWidth: 1,
            strokeDasharray: "3 4",
            strokeOpacity: 0.8,
          }}
        />

        {/* ── Primary glow line (behind main) ── */}
        <Area
          yAxisId="primary"
          type="natural"
          dataKey={primaryKey}
          stroke={C.primary}
          strokeWidth={7}
          strokeOpacity={0.18}
          fill="none"
          dot={false}
          activeDot={false}
          isAnimationActive={false}
          style={{ filter: `url(#${glowId})` }}
        />

        {/* ── Primary area ── */}
        <Area
          yAxisId="primary"
          type="natural"
          dataKey={primaryKey}
          stroke={C.primary}
          strokeWidth={2.5}
          fill={`url(#${gradId})`}
          dot={makeDot(primaryKey, C.primary)}
          activeDot={makeActiveDot(C.primary)}
          isAnimationActive
          animationDuration={1000}
          animationEasing="ease-out"
          connectNulls={false}
        />

        {/* ── Overlay glow line ── */}
        {overlayKey && (
          <Line
            yAxisId="overlay"
            type="natural"
            dataKey={overlayKey}
            stroke={C.overlay}
            strokeWidth={7}
            strokeOpacity={0.15}
            dot={false}
            activeDot={false}
            isAnimationActive={false}
            style={{ filter: `url(#${glowIdOvl})` }}
          />
        )}

        {/* ── Overlay line ── */}
        {overlayKey && (
          <Line
            yAxisId="overlay"
            type="natural"
            dataKey={overlayKey}
            stroke={C.overlay}
            strokeWidth={2.5}
            dot={makeDot(overlayKey, C.overlay)}
            activeDot={makeActiveDot(C.overlay)}
            isAnimationActive
            animationDuration={1200}
            animationEasing="ease-out"
            connectNulls={false}
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
