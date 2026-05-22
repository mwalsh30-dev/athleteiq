import { demoProfile, demoSessions } from './demoData';

const PROFILE_KEY = 'athleteiq_profile';
const SESSIONS_KEY = 'athleteiq_sessions';

export function loadProfile() {
  const saved = localStorage.getItem(PROFILE_KEY);
  return saved ? JSON.parse(saved) : demoProfile;
}

export function saveProfile(profile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function loadSessions() {
  const saved = localStorage.getItem(SESSIONS_KEY);
  return saved ? JSON.parse(saved) : demoSessions;
}

export function saveSessions(sessions) {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
}
