import { useMemo, useState } from 'react';
import MetricCard from '../components/MetricCard';
import TrendChart from '../components/TrendChart';
import { bestForMetric, calculateAthleteIQ, METRICS } from '../lib/metrics';

export default function Report({ profile, sessions }) {
  const [metricKey, setMetricKey] = useState('forty');
  const latest = sessions.at(-1);
  const previous = sessions.at(-2);
  const athleteIQ = calculateAthleteIQ(latest?.metrics);
  const testedMetrics = useMemo(() => METRICS.filter((metric) => latest?.metrics?.[metric.key] !== undefined && latest?.metrics?.[metric.key] !== ''), [latest]);

  if (!latest) return <div className="page"><div className="empty-card">Log a session to generate a report.</div></div>;

  return (
    <div className="page stack report-page">
      <section className="report-header">
        <p className="eyebrow">Shareable report</p>
        <h2>{profile.name}</h2>
        <p>{profile.school} · {profile.position} · Class of {profile.gradClass}</p>
        <div className="report-score"><span>{athleteIQ ?? '—'}</span><small>AthleteIQ Rating</small></div>
      </section>

      <div className="filter-row single">
        <select value={metricKey} onChange={(e) => setMetricKey(e.target.value)}>
          {testedMetrics.map((metric) => <option key={metric.key} value={metric.key}>{metric.label}</option>)}
        </select>
      </div>
      <TrendChart sessions={sessions} metricKey={metricKey} />

      <section className="stack">
        <div className="section-heading"><p className="eyebrow">Latest vs Previous</p><h2>Metric Breakdown</h2></div>
        {testedMetrics.map((metric) => (
          <MetricCard key={metric.key} metric={metric} current={latest.metrics[metric.key]} previous={previous?.metrics?.[metric.key]} best={bestForMetric(sessions, metric.key)} />
        ))}
      </section>

      <button className="primary-btn" onClick={() => window.print()}>Export / Print Report</button>
    </div>
  );
}
