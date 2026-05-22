import { formatValue, improvement } from '../lib/metrics';

export default function MetricCard({ metric, current, previous, best }) {
  const change = improvement(metric.key, previous, current);
  const cls = change?.improved === true ? 'good' : change?.improved === false ? 'bad' : 'neutral';
  return (
    <article className="metric-card">
      <div>
        <p className="metric-label">{metric.label}</p>
        <strong>{formatValue(metric.key, current)}</strong>
      </div>
      <div className="metric-side">
        <span className={cls}>{change ? `${change.diff > 0 ? '+' : ''}${change.diff.toFixed(metric.decimals)} ${metric.unit}` : '—'}</span>
        <small>Best {formatValue(metric.key, best)}</small>
      </div>
    </article>
  );
}
