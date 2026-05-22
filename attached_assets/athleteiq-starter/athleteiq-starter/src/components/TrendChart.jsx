import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { formatValue, getMetric } from '../lib/metrics';

export default function TrendChart({ sessions, metricKey = 'forty' }) {
  const metric = getMetric(metricKey);
  const data = sessions
    .filter((session) => session.metrics?.[metricKey] !== undefined && session.metrics?.[metricKey] !== '')
    .map((session) => ({ date: session.date.slice(5), value: Number(session.metrics[metricKey]) }))
    .filter((point) => !Number.isNaN(point.value));

  if (!metric || data.length < 2) return <div className="empty-card">Log 2+ sessions to see trends.</div>;

  return (
    <div className="chart-card">
      <div className="chart-title-row">
        <div>
          <p className="eyebrow">Trend</p>
          <h3>{metric.label}</h3>
        </div>
        <strong>{formatValue(metricKey, data[data.length - 1]?.value)}</strong>
      </div>
      <ResponsiveContainer width="100%" height={210}>
        <LineChart data={data} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.12} />
          <XAxis dataKey="date" tick={{ fill: '#777', fontSize: 11 }} />
          <YAxis tick={{ fill: '#777', fontSize: 11 }} domain={['dataMin', 'dataMax']} />
          <Tooltip contentStyle={{ background: '#111', border: '1px solid #333', borderRadius: 10 }} labelStyle={{ color: '#f5c518' }} />
          <Line type="monotone" dataKey="value" stroke="#f5c518" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 7 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
