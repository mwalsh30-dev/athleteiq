export const METRICS = [
  { key: 'forty', label: '40-Yard Dash', unit: 'sec', lowerIsBetter: true, weight: 0.35, decimals: 2, category: 'Speed' },
  { key: 'vertical', label: 'Vertical Jump', unit: 'in', lowerIsBetter: false, weight: 0.2, decimals: 1, category: 'Explosion' },
  { key: 'shuttle', label: '5-10-5 Shuttle', unit: 'sec', lowerIsBetter: true, weight: 0.2, decimals: 2, category: 'Agility' },
  { key: 'broadJump', label: 'Broad Jump', unit: 'in', lowerIsBetter: false, weight: 0.15, decimals: 1, category: 'Explosion' },
  { key: 'powerClean', label: 'Power Clean', unit: 'lb', lowerIsBetter: false, weight: 0.05, decimals: 0, category: 'Strength' },
  { key: 'squat', label: 'Squat', unit: 'lb', lowerIsBetter: false, weight: 0.03, decimals: 0, category: 'Strength' },
  { key: 'deadlift', label: 'Deadlift', unit: 'lb', lowerIsBetter: false, weight: 0.02, decimals: 0, category: 'Strength' },
  { key: 'weight', label: 'Body Weight', unit: 'lb', lowerIsBetter: null, weight: 0, decimals: 1, category: 'Profile' },
  { key: 'height', label: 'Height', unit: 'in', lowerIsBetter: null, weight: 0, decimals: 1, category: 'Profile' }
];

export const POSITIONS = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K/P', 'ATH'];
export const GRAD_CLASSES = ['2026','2027','2028','2029','2030','2031','2032','2033'];

export function getMetric(key) {
  return METRICS.find((metric) => metric.key === key);
}

export function formatValue(metricKey, value) {
  const metric = getMetric(metricKey);
  if (!metric || value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (Number.isNaN(num)) return '—';
  return `${num.toFixed(metric.decimals)} ${metric.unit}`;
}

export function improvement(metricKey, previous, current) {
  const metric = getMetric(metricKey);
  const prev = Number(previous);
  const curr = Number(current);
  if (!metric || Number.isNaN(prev) || Number.isNaN(curr)) return null;
  const diff = curr - prev;
  const pct = prev ? (diff / prev) * 100 : 0;
  const improved = metric.lowerIsBetter === null ? null : metric.lowerIsBetter ? diff < 0 : diff > 0;
  return { diff, pct, improved };
}

function normalize(metricKey, value) {
  const v = Number(value);
  if (Number.isNaN(v)) return null;
  const ranges = {
    forty: [5.4, 4.3],
    vertical: [22, 40],
    shuttle: [5.1, 4.0],
    broadJump: [84, 126],
    powerClean: [95, 285],
    squat: [135, 455],
    deadlift: [185, 525]
  };
  const [low, high] = ranges[metricKey] || [0, 100];
  const metric = getMetric(metricKey);
  const raw = metric.lowerIsBetter ? (low - v) / (low - high) : (v - low) / (high - low);
  return Math.max(0, Math.min(100, Math.round(raw * 100)));
}

export function calculateAthleteIQ(latestMetrics = {}) {
  let weighted = 0;
  let usedWeight = 0;
  METRICS.forEach((metric) => {
    if (!metric.weight) return;
    const score = normalize(metric.key, latestMetrics[metric.key]);
    if (score === null) return;
    weighted += score * metric.weight;
    usedWeight += metric.weight;
  });
  return usedWeight ? Math.round(weighted / usedWeight) : null;
}

export function bestForMetric(sessions, metricKey) {
  const metric = getMetric(metricKey);
  const values = sessions.map((s) => Number(s.metrics?.[metricKey])).filter((v) => !Number.isNaN(v));
  if (!values.length || !metric) return null;
  if (metric.lowerIsBetter) return Math.min(...values);
  if (metric.lowerIsBetter === false) return Math.max(...values);
  return values[values.length - 1];
}

export function percentileFor(metricKey, value, peers) {
  const metric = getMetric(metricKey);
  const v = Number(value);
  const vals = peers.map((p) => Number(p[metricKey])).filter((x) => !Number.isNaN(x));
  if (!metric || Number.isNaN(v) || !vals.length) return null;
  const betterOrEqual = vals.filter((x) => metric.lowerIsBetter ? x >= v : x <= v).length;
  return Math.round((betterOrEqual / vals.length) * 100);
}
