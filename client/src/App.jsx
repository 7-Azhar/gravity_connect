import { useState } from 'react';
import './index.css';
import { SocketProvider } from './SocketContext';
import { useSocket } from './socket-context';
import Trackpad from './components/Trackpad';
import Keyboard from './components/Keyboard';
import Joystick from './components/Joystick';
import Settings from './components/Settings';

const TABS = [
  { id: 'trackpad', label: 'Mouse',    icon: '🖱' },
  { id: 'keyboard', label: 'Keyboard', icon: '⌨️' },
  { id: 'joystick', label: 'Gamepad',  icon: '🕹' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
];

function StatusBadge() {
  const { status } = useSocket();
  const label = status === 'connected' ? 'Connected' : status === 'connecting' ? 'Connecting…' : 'Offline';
  return (
    <div className="connection-badge">
      <span className={`status-dot ${status}`} />
      {label}
    </div>
  );
}

function AppInner() {
  const [tab, setTab] = useState('trackpad');
  const [sensitivity, setSensitivity] = useState(1.8);
  const [scrollSpeed, setScrollSpeed] = useState(1.0);
  const [joySensitivity, setJoySensitivity] = useState(1.0);
  const [rumbleIntensity, setRumbleIntensity] = useState(1.0);

  return (
    <div className="app">
      {/* Header */}
      <header className="app-header">
        <div className="logo">
          <span>⚡</span>
          <span>Gravity</span>
          <span style={{ color: 'var(--text-secondary)', fontWeight: 400, fontSize: '0.85rem' }}>Remote</span>
        </div>
        <StatusBadge />
      </header>

      {/* Page content */}
      <main className="page-content">
        {tab === 'trackpad' && <Trackpad sensitivity={sensitivity} scrollSpeed={scrollSpeed} />}
        {tab === 'keyboard' && <Keyboard />}
        {tab === 'joystick' && <Joystick sensitivity={joySensitivity} rumbleIntensity={rumbleIntensity} />}
        {tab === 'settings' && (
          <Settings
            sensitivity={sensitivity} setSensitivity={setSensitivity}
            scrollSpeed={scrollSpeed} setScrollSpeed={setScrollSpeed}
            joySensitivity={joySensitivity} setJoySensitivity={setJoySensitivity}
            rumbleIntensity={rumbleIntensity} setRumbleIntensity={setRumbleIntensity}
          />
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="bottom-nav">
        {TABS.map(t => (
          <button
            key={t.id}
            id={`nav-${t.id}`}
            className={`nav-btn${tab === t.id ? ' active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            <span className="nav-icon">{t.icon}</span>
            <span className="nav-label">{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <SocketProvider>
      <AppInner />
    </SocketProvider>
  );
}
