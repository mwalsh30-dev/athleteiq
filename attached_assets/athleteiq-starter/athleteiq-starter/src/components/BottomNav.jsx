import { BarChart3, ClipboardPlus, Home, Medal, User } from 'lucide-react';

const items = [
  { key: 'dashboard', label: 'Home', Icon: Home },
  { key: 'log', label: 'Log', Icon: ClipboardPlus },
  { key: 'rankings', label: 'Rank', Icon: Medal },
  { key: 'report', label: 'Report', Icon: BarChart3 },
  { key: 'profile', label: 'Profile', Icon: User }
];

export default function BottomNav({ activeTab, onChange }) {
  return (
    <nav className="bottom-nav">
      {items.map(({ key, label, Icon }) => (
        <button key={key} className={activeTab === key ? 'active' : ''} onClick={() => onChange(key)}>
          <Icon size={19} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
