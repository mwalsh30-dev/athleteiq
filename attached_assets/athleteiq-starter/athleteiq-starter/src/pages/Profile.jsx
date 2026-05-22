import { useState } from 'react';
import { GRAD_CLASSES, POSITIONS } from '../lib/metrics';

export default function Profile({ profile, onSaveProfile }) {
  const [form, setForm] = useState(profile);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <div className="page stack">
      <form className="panel stack" onSubmit={(e) => { e.preventDefault(); onSaveProfile(form); }}>
        <div className="profile-avatar">{form.name?.[0] || '?'}</div>
        <div className="section-heading"><p className="eyebrow">Profile</p><h2>Athlete Details</h2></div>
        <label>Name<input value={form.name || ''} onChange={(e) => update('name', e.target.value)} /></label>
        <label>School<input value={form.school || ''} onChange={(e) => update('school', e.target.value)} /></label>
        <label>Age<input inputMode="numeric" value={form.age || ''} onChange={(e) => update('age', e.target.value)} /></label>
        <label>Position<select value={form.position || 'ATH'} onChange={(e) => update('position', e.target.value)}>{POSITIONS.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label>Grad Class<select value={form.gradClass || '2029'} onChange={(e) => update('gradClass', e.target.value)}>{GRAD_CLASSES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="checkbox-row"><input type="checkbox" checked={Boolean(form.verified)} onChange={(e) => update('verified', e.target.checked)} /> Mark verified for demo</label>
        <button className="primary-btn">Save Profile</button>
      </form>
      <section className="notice-card"><strong>Future cloud version</strong><p>This profile should become a Supabase athlete record. Parents/coaches can own multiple athlete profiles under one login.</p></section>
    </div>
  );
}
