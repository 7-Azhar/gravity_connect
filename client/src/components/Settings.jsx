import { useState } from 'react';

export default function Settings({ 
  sensitivity, setSensitivity, 
  scrollSpeed, setScrollSpeed, 
  joySensitivity, setJoySensitivity, 
  rumbleIntensity, setRumbleIntensity 
}) {
  const [haptics, setHaptics] = useState(true);
  const [latencyMode, setLatencyMode] = useState(true);

  return (
    <div className="settings-page">
      <div className="settings-group">
        <div className="settings-group-title">🖱 Mouse</div>

        <div className="settings-row">
          <div>
            <div className="settings-label">Pointer Speed</div>
            <div className="settings-sublabel">Sensitivity multiplier: {sensitivity.toFixed(1)}×</div>
          </div>
          <div className="slider-row">
            <input
              type="range" min="0.5" max="4" step="0.1"
              value={sensitivity}
              onChange={e => setSensitivity(parseFloat(e.target.value))}
            />
          </div>
        </div>

        <div className="settings-row">
          <div>
            <div className="settings-label">Scroll Speed</div>
            <div className="settings-sublabel">Multiplier: {scrollSpeed.toFixed(1)}×</div>
          </div>
          <div className="slider-row">
            <input
              type="range" min="0.5" max="5" step="0.2"
              value={scrollSpeed}
              onChange={e => setScrollSpeed(parseFloat(e.target.value))}
            />
          </div>
        </div>
      </div>
      
      <div className="settings-group">
        <div className="settings-group-title">🕹 Gamepad</div>

        <div className="settings-row">
          <div>
            <div className="settings-label">Stick Sensitivity</div>
            <div className="settings-sublabel">Multiplier: {joySensitivity.toFixed(1)}×</div>
          </div>
          <div className="slider-row">
            <input
              type="range" min="0.5" max="3" step="0.1"
              value={joySensitivity}
              onChange={e => setJoySensitivity(parseFloat(e.target.value))}
            />
          </div>
        </div>

        <div className="settings-row">
          <div>
            <div className="settings-label">Rumble Intensity</div>
            <div className="settings-sublabel">Phone vibration level: {Math.round(rumbleIntensity * 100)}%</div>
          </div>
          <div className="slider-row">
            <input
              type="range" min="0" max="2" step="0.1"
              value={rumbleIntensity}
              onChange={e => setRumbleIntensity(parseFloat(e.target.value))}
            />
          </div>
        </div>
      </div>

      <div className="settings-group">
        <div className="settings-group-title">⚡ Performance</div>

        <div className="settings-row">
          <div>
            <div className="settings-label">Ultra-Low Latency Mode</div>
            <div className="settings-sublabel">WebSocket-only transport (recommended)</div>
          </div>
          <div className={`toggle-switch${latencyMode ? ' on' : ''}`} onClick={() => setLatencyMode(v => !v)} />
        </div>

        <div className="settings-row">
          <div>
            <div className="settings-label">Haptic Feedback</div>
            <div className="settings-sublabel">Vibrate on button press</div>
          </div>
          <div className={`toggle-switch${haptics ? ' on' : ''}`} onClick={() => setHaptics(v => !v)} />
        </div>
      </div>

      <div className="settings-group">
        <div className="settings-group-title">ℹ️ About</div>
        <div className="settings-row">
          <div>
            <div className="settings-label">Gravity Remote</div>
            <div className="settings-sublabel">v1.0.0 — Mobile → PC control via WebSocket</div>
          </div>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-label">Connection Protocol</div>
            <div className="settings-sublabel">Local WiFi · WebSocket · Socket.io</div>
          </div>
        </div>
      </div>
    </div>
  );
}
