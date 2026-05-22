import { useMemo, useState } from 'react';
import { demoPeerBoard } from '../lib/demoData';
import { calculateAthleteIQ, formatValue, GRAD_CLASSES, METRICS, POSITIONS } from '../lib/metrics';

export default function Rankings({ profile, sessions }) {
  const [metricKey, setMetricKey] = useState('athleteIQ');
  const [position, setPosition] = useState('ALL');
  const [gradClass, setGradClass] = useState(profile.gradClass || 'ALL');
  const latest = sessions.at(-1);
  const me = latest ? { name: profile.name, position: profile.position, gradClass: profile.gradClass, verified: profile.verified, athleteIQ: calculateAthleteIQ(latest.metrics), ...latest.metrics, isMe: true } : null;

  const rows = useMemo(() => {
    const metric = METRICS.find((m) => m.key === metricKey);
    return [...demoPeerBoard, ...(me ? [me] : [])]
      .filter((row) => (position === 'ALL' || row.position === position) && (gradClass === 'ALL' || row.gradClass === gradClass))
      .filter((row) => row[metricKey] !== undefined && row[metricKey] !== null)
      .sort((a, b) => {
        if (metricKey === 'athleteIQ') return b.athleteIQ - a.athleteIQ;
        return metric?.lowerIsBetter ? a[metricKey] - b[metricKey] : b[metricKey] - a[metricKey];
      });
  }, [metricKey, position, gradClass, me]);

  return (
    <div className="page stack">
      <div className="section-heading"><p className="eyebrow">Rankings</p><h2>Peer Board</h2></div>
      <div className="filter-row">
        <select value={metricKey} onChange={(e) => setMetricKey(e.target.value)}><option value="athleteIQ">AthleteIQ</option>{METRICS.filter((m) => m.weight).map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select>
        <select value={position} onChange={(e) => setPosition(e.target.value)}><option value="ALL">All Pos</option>{POSITIONS.map((p) => <option key={p}>{p}</option>)}</select>
        <select value={gradClass} onChange={(e) => setGradClass(e.target.value)}><option value="ALL">All Classes</option>{GRAD_CLASSES.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <div className="rank-list">
        {rows.map((row, index) => (
          <article className={`rank-row ${row.isMe ? 'me' : ''}`} key={`${row.name}-${index}`}>
            <strong>#{index + 1}</strong>
            <div className="avatar">{row.name[0]}</div>
            <div><h3>{row.name} {row.verified && <span>✓</span>}</h3><p>{row.position} · Class of {row.gradClass}</p></div>
            <b>{metricKey === 'athleteIQ' ? row.athleteIQ : formatValue(metricKey, row[metricKey])}</b>
          </article>
        ))}
      </div>
      <p className="footnote">Demo rankings are placeholders. Real rankings should be based on verified user submissions and filters for position, class, state, region, and verified-only data.</p>
    </div>
  );
}
