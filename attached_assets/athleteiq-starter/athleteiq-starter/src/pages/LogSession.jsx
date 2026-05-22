import { useState } from 'react';
import { METRICS } from '../lib/metrics';

const today = () => new Date().toISOString().slice(0, 10);

export default function LogSession({ sessions, onAddSession, onDeleteSession }) {
  const [form, setForm] = useState({ date: today(), notes: '', metrics: {} });

  function updateMetric(key, value) {
    setForm((current) => ({ ...current, metrics: { ...current.metrics, [key]: value } }));
  }

  function submit(event) {
    event.preventDefault();
    onAddSession(form);
    setForm({ date: today(), notes: '', metrics: {} });
  }

  return (
    <div className="page stack">
      <form className="panel stack" onSubmit={submit}>
        <div className="section-heading"><p className="eyebrow">Testing day</p><h2>Log Session</h2></div>
        <label>Date<input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
        <label>Notes<input placeholder="Freelap timing, turf field, camp, etc." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
        <div className="metric-form-grid">
          {METRICS.map((metric) => (
            <label key={metric.key}>{metric.label}<input inputMode="decimal" placeholder={metric.unit} value={form.metrics[metric.key] ?? ''} onChange={(e) => updateMetric(metric.key, e.target.value)} /></label>
          ))}
        </div>
        <button className="primary-btn">Save Session</button>
      </form>

      <section className="stack">
        <div className="section-heading"><p className="eyebrow">History</p><h2>Past Sessions</h2></div>
        {[...sessions].reverse().map((session) => (
          <article className="session-row" key={session.id}>
            <div><strong>{session.date}</strong><p>{session.notes || 'No notes'}</p></div>
            <button onClick={() => onDeleteSession(session.id)}>Delete</button>
          </article>
        ))}
      </section>
    </div>
  );
}
