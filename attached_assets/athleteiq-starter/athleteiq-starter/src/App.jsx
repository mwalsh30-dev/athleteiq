import { useEffect, useMemo, useState } from 'react';
import BottomNav from './components/BottomNav';
import Dashboard from './pages/Dashboard';
import LogSession from './pages/LogSession';
import Rankings from './pages/Rankings';
import Report from './pages/Report';
import Profile from './pages/Profile';
import { loadProfile, loadSessions, saveProfile, saveSessions } from './lib/storage';

export default function App() {
  const [tab, setTab] = useState('dashboard');
  const [profile, setProfileState] = useState(loadProfile);
  const [sessions, setSessionsState] = useState(loadSessions);

  useEffect(() => saveProfile(profile), [profile]);
  useEffect(() => saveSessions(sessions), [sessions]);

  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => a.date.localeCompare(b.date)),
    [sessions]
  );

  function saveProfileAndStay(nextProfile) {
    setProfileState(nextProfile);
    setTab('dashboard');
  }

  function addSession(session) {
    setSessionsState((current) => [...current, { ...session, id: crypto.randomUUID() }]);
    setTab('report');
  }

  function deleteSession(id) {
    setSessionsState((current) => current.filter((session) => session.id !== id));
  }

  const screenProps = { profile, sessions: sortedSessions, onSaveProfile: saveProfileAndStay, onAddSession: addSession, onDeleteSession: deleteSession };

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Verified athlete development</p>
          <h1><span>⚡</span> AthleteIQ</h1>
        </div>
        <div className="cloud-pill">Demo Mode</div>
      </header>

      <section className="screen">
        {tab === 'dashboard' && <Dashboard {...screenProps} />}
        {tab === 'log' && <LogSession {...screenProps} />}
        {tab === 'rankings' && <Rankings {...screenProps} />}
        {tab === 'report' && <Report {...screenProps} />}
        {tab === 'profile' && <Profile {...screenProps} />}
      </section>

      <BottomNav activeTab={tab} onChange={setTab} />
    </main>
  );
}
