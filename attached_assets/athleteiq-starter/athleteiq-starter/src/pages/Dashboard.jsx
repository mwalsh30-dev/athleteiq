import TrendChart from '../components/TrendChart';
import { calculateAthleteIQ, bestForMetric, formatValue, percentileFor } from '../lib/metrics';
import { demoPeerBoard } from '../lib/demoData';

export default function Dashboard({ profile, sessions }) {
  const latest = sessions.at(-1);
  const athleteIQ = calculateAthleteIQ(latest?.metrics);
  const forty = latest?.metrics?.forty;
  const fortyPercentile = percentileFor('forty', forty, demoPeerBoard.filter((p) => p.position === profile.position && p.gradClass === profile.gradClass));

  return (
    <div className="page stack">
      <section className="hero-card">
        <div>
          <p className="eyebrow">Athlete profile</p>
          <h2>{profile.name}</h2>
          <p>{profile.school}</p>
          <p className="muted">{profile.position} · Class of {profile.gradClass} · Age {profile.age}</p>
        </div>
        <div className="score-ring">
          <span>{athleteIQ ?? '—'}</span>
          <small>AthleteIQ</small>
        </div>
      </section>

      <section className="grid-2">
        <div className="stat-card"><span>40-Yard</span><strong>{formatValue('forty', forty)}</strong><small>{fortyPercentile ? `Top ${100 - fortyPercentile + 1}% peer speed` : 'Need more peer data'}</small></div>
        <div className="stat-card"><span>Best Vertical</span><strong>{formatValue('vertical', bestForMetric(sessions, 'vertical'))}</strong><small>Best recorded jump</small></div>
        <div className="stat-card"><span>Sessions</span><strong>{sessions.length}</strong><small>Testing history</small></div>
        <div className="stat-card"><span>Status</span><strong>{profile.verified ? 'Verified' : 'Unverified'}</strong><small>Upload proof to verify</small></div>
      </section>

      <TrendChart sessions={sessions} metricKey="forty" />

      <section className="notice-card">
        <strong>Next product step</strong>
        <p>This starter runs in demo/local mode. Connect Supabase to enable real accounts, cloud sync, media uploads, and verified rankings.</p>
      </section>
    </div>
  );
}
