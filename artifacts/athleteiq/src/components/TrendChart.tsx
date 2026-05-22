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
  primary: "hsl(75 100% 50%)",
  overlay: "hsl(210 90% 65%)",
  pr: "hsl(45 100% 55%)",
  pct: "hsl(220 10% 45%)",
  bg: "hsl(220 22% 4%)",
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
      (lowerIsBetter === true && val < best) ||
      (lowerIsBetter === false && val > best);
    if (isBetter) {
      best = val;
      result.add(i);
    }
  });
  return result;
}

// ── Custom dots ───────────────────────────────────────────────────────

function makeDot(dataKey: string, color: string) {
  return function Dot(props: unknown) {
    const { cx, cy, payload } = props as {
      cx?: number;
      cy?: number;
      payload?: Record<string, unknown>;
    };
    if (!cx || !cy || payload?.[dataKey] == null) return <g />;
    if (payload?.[`${dataKey}_pr`]) {
      return (
        <g>
          <circle cx={cx} cy={cy} r={9} fill={C.pr} opacity={0.18} />
          <circle
            cx={cx}
            cy={cy}
            r={4.5}
            fill={C.pr}
            stroke={C.bg}
            strokeWidth={1.5}
          />
        </g>
      );
    }
    return <circle cx={cx} cy={cy} r={3} fill={color} opacity={0.85} />;
  };
}

function makeActiveDot(color: string) {
  return function ActiveDot(props: unknown) {
    const { cx, cy } = props as { cx?: number; cy?: number };
    if (!cx || !cy) return <g />;
    return (
      <g>
        <circle cx={cx} cy={cy} r={11} fill={color} opacity={0.12} />
        <circle cx={cx} cy={cy} r={5.5} fill={color} stroke={C.bg} strokeWidth={2} />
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
  const entries = payload.filter((p) => keys.includes(p.dataKey));
  if (!entries.length) return null;

  return (
    <div className="bg-card border border-border rounded-xl px-3 py-2.5 shadow-2xl min-w-[152px] pointer-events-none">
      <p className="text-[10px] font-mono text-muted-foreground mb-2 border-b border-border/50 pb-1.5">
        {label}
      </p>
      {entries.map((e) => {
        const meta = METRICS.find((m) => m.key === e.dataKey);
        const isPR = e.payload?.[`${e.dataKey}_pr`] as boolean | undefined;
        const formatted =
          typeof e.value === "number"
            ? `${e.value.toFixed(meta?.decimals ?? 1)} ${meta?.unit ?? ""}`
            : String(e.value);
        return (
          <div
            key={e.dataKey}
            className="flex items-center justify-between gap-3 mt-1.5"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ background: e.color }}
              />
              <span className="text-[10px] font-mono text-muted-foreground truncate">
                {meta?.label ?? e.dataKey}
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <span
                className="font-display font-bold text-sm leading-none"
                style={{ color: e.color }}
              >
                {formatted}
              </span>
              {isPR && (
                <span className="text-[8px] font-mono font-bold px-1 py-0.5 rounded bg-yellow-500/15 text-yellow-400 border border-yellow-500/25">
                  PR
                </span>
              )}
            </div>
          </div>
        );
      })}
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

  // Compute PR indices per key
  const prSets: Record<string, Set<number>> = {};
  for (const key of keys) {
    const meta = METRICS.find((m) => m.key === key);
    prSets[key] = computePRIndices(sessions, key, meta?.lowerIsBetter ?? null);
  }

  // Build chart data
  const data = sessions
    .map((s, i) => {
      const point: Record<string, unknown> = { date: fmtDate(s.date), _i: i };
      for (const key of keys) {
        point[key] = getVal(s, key);
        point[`${key}_pr`] = prSets[key]?.has(i) ?? false;
      }
      return point;
    })
    .filter((p) => keys.some((k) => p[k] != null));

  if (data.length < 1) return null;

  // Y domains with padding
  const primaryVals = data
    .map((d) => d[primaryKey] as number | null)
    .filter((v): v is number => v != null);
  const pMin = Math.min(...primaryVals);
  const pMax = Math.max(...primaryVals);
  const pPad = (pMax - pMin) * 0.25 || pMax * 0.05;
  const primaryDomain = [pMin - pPad, pMax + pPad];

  const overlayVals = overlayKey
    ? data
        .map((d) => d[overlayKey] as number | null)
        .filter((v): v is number => v != null)
    : [];
  const oMin = overlayVals.length ? Math.min(...overlayVals) : 0;
  const oMax = overlayVals.length ? Math.max(...overlayVals) : 0;
  const oPad = (oMax - oMin) * 0.25 || oMax * 0.05;
  const overlayDomain = overlayVals.length ? [oMin - oPad, oMax + oPad] : ["auto", "auto"];

  const percentileVal =
    showPercentile && primaryKey ? PERCENTILE_50[primaryKey] : undefined;

  // Determine if percentile is within primary domain range (show if within ±20% of data)
  const showPctLine =
    percentileVal != null &&
    percentileVal >= primaryDomain[0] - pPad &&
    percentileVal <= primaryDomain[1] + pPad;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: showPctLine ? 28 : 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`grad-${primaryKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={C.primary} stopOpacity={0.22} />
            <stop offset="90%" stopColor={C.primary} stopOpacity={0} />
          </linearGradient>
        </defs>

        {showGrid && (
          <CartesianGrid
            stroke="hsl(220 22% 11%)"
            strokeDasharray="3 4"
            vertical={false}
          />
        )}

        <XAxis
          dataKey="date"
          tick={{
            fontSize: 9,
            fill: "hsl(220 10% 45%)",
            fontFamily: "Space Mono, monospace",
          }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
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

        {showPctLine && (
          <ReferenceLine
            yAxisId="primary"
            y={percentileVal}
            stroke={C.pct}
            strokeDasharray="4 3"
            strokeWidth={1.5}
            label={{
              value: "Avg",
              position: "insideRight",
              fontSize: 8,
              fill: C.pct,
              fontFamily: "Space Mono, monospace",
              dx: 4,
            }}
          />
        )}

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
            stroke: "hsl(220 22% 22%)",
            strokeWidth: 1,
            strokeDasharray: "4 3",
          }}
        />

        <Area
          yAxisId="primary"
          type="monotone"
          dataKey={primaryKey}
          stroke={C.primary}
          strokeWidth={2.5}
          fill={`url(#grad-${primaryKey})`}
          dot={makeDot(primaryKey, C.primary)}
          activeDot={makeActiveDot(C.primary)}
          isAnimationActive
          animationDuration={800}
          animationEasing="ease-out"
          connectNulls={false}
        />

        {overlayKey && (
          <Line
            yAxisId="overlay"
            type="monotone"
            dataKey={overlayKey}
            stroke={C.overlay}
            strokeWidth={2}
            dot={makeDot(overlayKey, C.overlay)}
            activeDot={makeActiveDot(C.overlay)}
            isAnimationActive
            animationDuration={1000}
            animationEasing="ease-out"
            connectNulls={false}
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
