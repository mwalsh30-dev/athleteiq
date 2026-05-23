export const METRICS = [
  { key: "forty",      label: "40-Yard Dash",   unit: "sec", lowerIsBetter: true,  weight: 0.30, decimals: 2, category: "Speed",     placeholder: "4.92" },
  { key: "tenYdSplit", label: "10-Yd Split",     unit: "sec", lowerIsBetter: true,  weight: 0.05, decimals: 2, category: "Speed",     placeholder: "1.56" },
  { key: "fly10",      label: "Fly 10",          unit: "sec", lowerIsBetter: true,  weight: 0.04, decimals: 2, category: "Speed",     placeholder: "1.09" },
  { key: "fly20",      label: "Fly 20",          unit: "sec", lowerIsBetter: true,  weight: 0.03, decimals: 2, category: "Speed",     placeholder: "2.04" },
  { key: "vertical",   label: "Vertical Jump",   unit: "in",  lowerIsBetter: false, weight: 0.2,  decimals: 1, category: "Explosion", placeholder: "32.0" },
  { key: "broadJump",  label: "Broad Jump",      unit: "in",  lowerIsBetter: false, weight: 0.15, decimals: 1, category: "Explosion", placeholder: "102"  },
  { key: "shuttle",    label: "5-10-5 Shuttle",  unit: "sec", lowerIsBetter: true,  weight: 0.15, decimals: 2, category: "Agility",   placeholder: "4.18" },
  { key: "lDrill",     label: "L-Drill",         unit: "sec", lowerIsBetter: true,  weight: 0.05, decimals: 2, category: "Agility",   placeholder: "7.24" },
  { key: "benchPress", label: "Bench Press",     unit: "lb",  lowerIsBetter: false, weight: 0.02, decimals: 0, category: "Strength",  placeholder: "185"  },
  { key: "powerClean", label: "Power Clean",     unit: "lb",  lowerIsBetter: false, weight: 0.05, decimals: 0, category: "Strength",  placeholder: "185"  },
  { key: "squat",      label: "Squat",           unit: "lb",  lowerIsBetter: false, weight: 0.01, decimals: 0, category: "Strength",  placeholder: "225"  },
  { key: "deadlift",   label: "Deadlift",        unit: "lb",  lowerIsBetter: false, weight: 0.01, decimals: 0, category: "Strength",  placeholder: "275"  },
  { key: "weight",     label: "Body Weight",     unit: "lb",  lowerIsBetter: null,  weight: 0,    decimals: 1, category: "Profile",   placeholder: "185"  },
  { key: "height",     label: "Height",          unit: "in",  lowerIsBetter: null,  weight: 0,    decimals: 0, category: "Profile",   placeholder: "—"    },
] as const;

export type MetricKey = (typeof METRICS)[number]["key"];

export const POSITIONS = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "K/P", "ATH"];
export const GRAD_CLASSES = ["2026", "2027", "2028", "2029", "2030", "2031", "2032", "2033"];
export const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA",
  "HI","ID","IL","IN","IA","KS","KY","LA","ME","MD",
  "MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
  "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC",
  "SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC",
];

// 50th-percentile reference benchmarks for high school football (national avg)
export const PERCENTILE_50: Record<string, number> = {
  forty: 4.89,
  tenYdSplit: 1.68,
  vertical: 27.5,
  broadJump: 93,
  shuttle: 4.55,
  lDrill: 7.28,
  benchPress: 175,
  powerClean: 185,
  squat: 225,
  deadlift: 275,
};

export function getMetric(key: string) {
  return METRICS.find((m) => m.key === key);
}

export function formatHeight(totalInches: number): string {
  const ft = Math.floor(totalInches / 12);
  const ins = Math.round(totalInches % 12);
  return `${ft}'${ins}"`;
}

export function formatValue(key: string, value: number | null | undefined): string {
  const metric = getMetric(key);
  if (!metric || value == null) return "—";
  const num = Number(value);
  if (Number.isNaN(num)) return "—";
  if (key === "height") return formatHeight(num);
  return `${num.toFixed(metric.decimals)} ${metric.unit}`;
}

export function improvement(
  key: string,
  previous: number | null | undefined,
  current: number | null | undefined
): { diff: number; improved: boolean | null } | null {
  const metric = getMetric(key);
  const prev = Number(previous);
  const curr = Number(current);
  if (!metric || Number.isNaN(prev) || Number.isNaN(curr)) return null;
  const diff = curr - prev;
  const improved =
    metric.lowerIsBetter === null ? null : metric.lowerIsBetter ? diff < 0 : diff > 0;
  return { diff, improved };
}
