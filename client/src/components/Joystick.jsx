import { useRef, useState, useCallback, useEffect } from 'react';
import { useSocket } from '../socket-context';

function haptic(pattern) {
  if (navigator.vibrate) navigator.vibrate(pattern);
}

const BUTTONS = [
  { id: 'LB',  label: 'LB',   cls: 'btn-lb', pos: [0, 0] },
  { id: 'RB',  label: 'RB',   cls: 'btn-rb', pos: [0, 2] },
  { id: 'Y',   label: 'Y',    cls: 'btn-y',  pos: [1, 1] },
  { id: 'X',   label: 'X',    cls: 'btn-x',  pos: [2, 0] },
  { id: 'B',   label: 'B',    cls: 'btn-b',  pos: [2, 2] },
  { id: 'A',   label: 'A',    cls: 'btn-a',  pos: [3, 1] },
];

const DPAD = [
  { id: 'UP',   label: '▲', pos: [0, 1] },
  { id: 'LEFT', label: '◀', pos: [1, 0] },
  { id: 'RIGHT',label: '▶', pos: [1, 2] },
  { id: 'DOWN', label: '▼', pos: [2, 1] },
];

function DraggableGroup({ id, editMode, layout, setLayout, children, selectedId, setSelectedId }) {
  const pos = layout[id] || { x: 0, y: 0, scale: 1 };
  const dragRef = useRef(null);

  const onPointerDown = (e) => {
    if (!editMode) return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedId(id);
    dragRef.current = { startX: e.clientX, startY: e.clientY, initX: pos.x, initY: pos.y };

    const onMove = (moveEv) => {
      const dx = moveEv.clientX - dragRef.current.startX;
      const dy = moveEv.clientY - dragRef.current.startY;
      setLayout(prev => ({
        ...prev,
        [id]: { ...(prev[id] || { scale: 1 }), x: dragRef.current.initX + dx, y: dragRef.current.initY + dy }
      }));
    };
    
    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
    };

    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  };

  return (
    <div
      onPointerDown={onPointerDown}
      style={{
        transform: `translate(${pos.x}px, ${pos.y}px) scale(${pos.scale})`,
        touchAction: editMode ? 'none' : 'auto',
        position: 'relative',
        zIndex: selectedId === id ? 100 : 1,
        transition: editMode ? 'none' : 'transform 0.2s',
        ...(editMode ? {
          outline: selectedId === id ? '2px dashed var(--accent)' : '1px dashed rgba(255,255,255,0.2)',
          cursor: 'grab'
        } : {})
      }}
    >
      {editMode && <div style={{ position: 'absolute', inset: 0, zIndex: 999 }} />}
      {children}
    </div>
  );
}

export default function Joystick({ sensitivity = 1.0, rumbleIntensity = 1.0 }) {
  const { emit, on } = useSocket();
  const [mode, setMode] = useState('arrows');
  const [pressedBtn, setPressedBtn] = useState(null);
  const [joystickPos, setJoystickPos] = useState({ x: 0, y: 0 });
  const [rumbling, setRumbling] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [hideTopBar, setHideTopBar] = useState(false);
  const [rumbleEnabled, setRumbleEnabled] = useState(true);

  // Listen for real game rumble from server
  useEffect(() => {
    const handleRumble = (data) => {
      if (rumbleEnabled && navigator.vibrate) {
        // High intensity = longer pulse (clamped to 50ms)
        // Scaled by the user's rumbleIntensity setting
        const intensity = Math.max(data.large, data.small) * rumbleIntensity;
        const duration = Math.min(intensity / 3, 50);
        if (duration > 0) navigator.vibrate(duration);
      }
    };
    return on('joystick:rumble', handleRumble);
  }, [on, rumbleEnabled, rumbleIntensity]);

  const [layout, setLayout] = useState(() => {
    try {
      const saved = localStorage.getItem('gravity_joystick_layout');
      return saved ? JSON.parse(saved) : {};
    } catch { return {}; }
  });

  useEffect(() => {
    localStorage.setItem('gravity_joystick_layout', JSON.stringify(layout));
  }, [layout]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => {
        if (window.screen.orientation && window.screen.orientation.lock) {
          window.screen.orientation.lock('landscape').catch(() => {});
        }
      }).catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
      setEditMode(false);
      setSelectedId(null);
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const zoneRef = useRef(null);
  const thumbRef = useRef(null);
  const axisRef = useRef({ x: 0, y: 0, active: false });
  const touchStartPos = useRef(null);

  const rZoneRef = useRef(null);
  const rThumbRef = useRef(null);
  const rAxisRef = useRef({ x: 0, y: 0, active: false });
  const [rStickPos, setRStickPos] = useState({ x: 0, y: 0 });
  const rTouchStartPos = useRef(null);

  const sendIntervalRef = useRef(null);
  const modeRef = useRef('arrows');

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  // Send axis at 60fps while stick is active
  const stopSendLoop = useCallback(() => {
    if (sendIntervalRef.current) clearInterval(sendIntervalRef.current);
  }, []);

  const startSendLoop = useCallback(() => {
    stopSendLoop();
    sendIntervalRef.current = setInterval(() => {
      if (axisRef.current.active) {
        // Apply sensitivity to the sent axis values
        const sx = Math.max(-1, Math.min(1, axisRef.current.x * sensitivity));
        const sy = Math.max(-1, Math.min(1, axisRef.current.y * sensitivity));
        emit('joystick:axis', { x: sx, y: sy, mode: modeRef.current });
      }
      if (rAxisRef.current.active) {
        const sx = Math.max(-1, Math.min(1, rAxisRef.current.x * sensitivity));
        const sy = Math.max(-1, Math.min(1, rAxisRef.current.y * sensitivity));
        emit('joystick:r_axis', { x: sx, y: sy });
      }
    }, 16);
  }, [emit, sensitivity, stopSendLoop]);

  useEffect(() => () => { stopSendLoop(); }, [stopSendLoop]);

  // ─── Touch handlers for left analog stick ───
  const onTouchStart = useCallback((e) => {
    e.preventDefault();
    const touch = e.touches[0];
    touchStartPos.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    axisRef.current.active = true;
    startSendLoop();
    haptic(10);
  }, [startSendLoop]);

  const onTouchMove = useCallback((e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const zone = zoneRef.current;
    if (!zone) return;

    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2 - 10;

    let dx = touch.clientX - cx;
    let dy = touch.clientY - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    const nx = dx / maxR;
    const ny = dy / maxR;
    axisRef.current = { x: nx, y: ny, active: true };
    setJoystickPos({ x: dx, y: dy });
  }, []);

  const onTouchEnd = useCallback((e) => {
    e.preventDefault();
    axisRef.current = { x: 0, y: 0, active: false };
    setJoystickPos({ x: 0, y: 0 });
    
    // Check for L3 click (quick tap without dragging)
    if (e.changedTouches.length > 0 && touchStartPos.current) {
      const touch = e.changedTouches[0];
      const dx = Math.abs(touch.clientX - touchStartPos.current.x);
      const dy = Math.abs(touch.clientY - touchStartPos.current.y);
      const dt = Date.now() - touchStartPos.current.time;
      if (dt < 250 && dx < 15 && dy < 15) {
        emit('joystick:btnDown', { button: 'L3' });
        setTimeout(() => emit('joystick:btnUp', { button: 'L3' }), 60);
        haptic(20);
      }
    }

    if (!rAxisRef.current.active) stopSendLoop();
    emit('joystick:axisRelease', { mode: modeRef.current });
  }, [emit, stopSendLoop]);

  // ─── Touch handlers for right analog stick ───
  const onRTouchStart = useCallback((e) => {
    e.preventDefault();
    const touch = e.touches[0];
    rTouchStartPos.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    rAxisRef.current.active = true;
    startSendLoop();
    haptic(10);
  }, [startSendLoop]);

  const onRTouchMove = useCallback((e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const zone = rZoneRef.current;
    if (!zone) return;

    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2 - 10;

    let dx = touch.clientX - cx;
    let dy = touch.clientY - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    rAxisRef.current = { x: dx / maxR, y: dy / maxR, active: true };
    setRStickPos({ x: dx, y: dy });
  }, []);

  const onRTouchEnd = useCallback((e) => {
    e.preventDefault();
    rAxisRef.current = { x: 0, y: 0, active: false };
    setRStickPos({ x: 0, y: 0 });
    
    // Check for R3 click
    if (e.changedTouches.length > 0 && rTouchStartPos.current) {
      const touch = e.changedTouches[0];
      const dx = Math.abs(touch.clientX - rTouchStartPos.current.x);
      const dy = Math.abs(touch.clientY - rTouchStartPos.current.y);
      const dt = Date.now() - rTouchStartPos.current.time;
      if (dt < 250 && dx < 15 && dy < 15) {
        emit('joystick:btnDown', { button: 'R3' });
        setTimeout(() => emit('joystick:btnUp', { button: 'R3' }), 60);
        haptic(20);
      }
    }
    
    emit('joystick:r_axisRelease');
    if (!axisRef.current.active) stopSendLoop();
  }, [emit, stopSendLoop]);

  // ─── Action button press (Hold) ───
  const onBtnDown = (id, e) => {
    e.preventDefault();
    e.stopPropagation();
    emit('joystick:btnDown', { button: id });
    setPressedBtn(id);
    haptic(15);
  };

  const onBtnUp = (id, e) => {
    e.preventDefault();
    e.stopPropagation();
    emit('joystick:btnUp', { button: id });
    setPressedBtn(null);
  };

  // ─── D-pad press (Hold) ───
  const onDpadDown = (dir, e) => {
    e.preventDefault();
    e.stopPropagation();
    emit('joystick:dpadDown', { dir });
    setPressedBtn('dpad_' + dir);
    haptic(10);
  };

  const onDpadUp = (dir, e) => {
    e.preventDefault();
    e.stopPropagation();
    emit('joystick:dpadUp', { dir });
    setPressedBtn(null);
  };

  // ─── Simulate rumble (demo only — real game rumble requires ViGEmBus) ───
  const demoRumble = () => {
    setRumbling(true);
    haptic([30, 20, 50]);
    setTimeout(() => setRumbling(false), 200);
  };

  const thumbStyle = {
    left: `calc(50% + ${joystickPos.x}px)`,
    top:  `calc(50% + ${joystickPos.y}px)`,
    transform: 'translate(-50%, -50%)',
  };

  const rThumbStyle = {
    left: `calc(50% + ${rStickPos.x}px)`,
    top:  `calc(50% + ${rStickPos.y}px)`,
    transform: 'translate(-50%, -50%)',
  };

  return (
    <div className={`joystick-page${isFullscreen ? ' fullscreen' : ''}`}>
      {/* Immersive Controls */}
      {isFullscreen && (
        <div className="immersive-controls">
          <button
            className="immersion-toggle"
            onClick={() => setHideTopBar(!hideTopBar)}
            title="Toggle Menu Bar"
          >
            {hideTopBar ? '▼' : '▲'}
          </button>
          
          <button
            className={`rumble-toggle ${rumbleEnabled ? 'on' : 'off'}`}
            onClick={() => setRumbleEnabled(!rumbleEnabled)}
            title="Game Haptics"
          >
            {rumbleEnabled ? '📳' : '📴'}
          </button>
        </div>
      )}

      {/* Mode toggle */}
      <div className="joystick-mode-toggle" style={{ opacity: hideTopBar ? 0 : 1, pointerEvents: hideTopBar ? 'none' : 'auto', transition: 'opacity 0.2s' }}>
        {['arrows','wasd'].map(m => (
          <button key={m} className={`mode-option${mode === m ? ' active' : ''}`} onClick={() => setMode(m)}>
            {m === 'arrows' ? '⬆ Arrows' : 'WASD'}
          </button>
        ))}
        <button className="mode-option" onClick={toggleFullscreen} style={{ background: isFullscreen ? 'var(--accent)' : 'transparent', color: isFullscreen ? '#fff' : 'inherit' }}>
          {isFullscreen ? '↙ Exit FS' : '🔲 Full Screen'}
        </button>
        {isFullscreen && (
           <button className={`mode-option${editMode ? ' active' : ''}`} onClick={() => setEditMode(!editMode)}>
              🛠 Edit
           </button>
        )}
        {isFullscreen && editMode && (
           <button className="mode-option" style={{ color: 'var(--danger)' }} onClick={() => setLayout({})}>
              Reset
           </button>
        )}
      </div>

      {/* Resize Slider Popup if an item is selected */}
      {editMode && selectedId && (
        <div style={{ position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', background: 'var(--bg-elevated)', padding: '10px 20px', borderRadius: 'var(--radius-full)', zIndex: 10001, display: 'flex', gap: 10, alignItems: 'center', border: '1px solid var(--accent)' }}>
           <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>Scale</span>
           <input type="range" min="0.5" max="2" step="0.1" value={(layout[selectedId] || {scale:1}).scale} onChange={e => setLayout(prev => ({...prev, [selectedId]: {...(prev[selectedId]||{x:0,y:0,scale:1}), scale: parseFloat(e.target.value)}}))} />
        </div>
      )}

      {/* Main control area */}
      <div className="joystick-main-area" style={{ flexDirection: isFullscreen ? 'row' : 'column', gap: isFullscreen ? 20 : 8 }}>

        {/* ── LEFT: Analog Stick & D-Pad ── */}
        <div className="joystick-half" style={{ flexDirection: isFullscreen ? 'column-reverse' : 'column', touchAction: editMode ? 'none' : 'auto' }}>
          <DraggableGroup id="stick" editMode={editMode} layout={layout} setLayout={setLayout} selectedId={selectedId} setSelectedId={setSelectedId}>
            <div
              ref={zoneRef}
              className={`joystick-zone${rumbling ? ' rumble' : ''}`}
              onTouchStart={onTouchStart}
              onTouchMove={onTouchMove}
              onTouchEnd={onTouchEnd}
              onTouchCancel={onTouchEnd}
            >
              {/* Outer ring decoration */}
              <div className="joystick-ring outer" />
              <div className="joystick-ring inner" />
              <div ref={thumbRef} className="joystick-thumb" style={thumbStyle}>
                <div className="thumb-inner" />
              </div>
            </div>
          </DraggableGroup>
          <div className="stick-label" style={{ display: isFullscreen ? 'none' : 'block' }}>L-Stick ({mode === 'arrows' ? '↑↓←→' : 'WASD'})</div>
          
          {/* D-Pad */}
          <div className="dpad" style={{ marginTop: isFullscreen ? 0 : 16 }}>
            <DraggableGroup id="dpad" editMode={editMode} layout={layout} setLayout={setLayout} selectedId={selectedId} setSelectedId={setSelectedId}>
              <div style={{ display: 'grid', gap: 4, gridTemplateColumns: 'repeat(3, 44px)', gridTemplateRows: 'repeat(3, 44px)' }}>
                {DPAD.map(btn => (
                  <button
                    key={btn.id}
                    className={`dpad-btn${pressedBtn === 'dpad_' + btn.id ? ' pressed' : ''}`}
                    style={{ gridRow: btn.pos[0] + 1, gridColumn: btn.pos[1] + 1 }}
                    onPointerDown={(e) => onDpadDown(btn.id, e)}
                    onPointerUp={(e) => onDpadUp(btn.id, e)}
                    onPointerLeave={(e) => onDpadUp(btn.id, e)}
                    onPointerCancel={(e) => onDpadUp(btn.id, e)}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </DraggableGroup>
          </div>
        </div>

        {/* ── CENTER: System Buttons ── */}
        <div className="joystick-center" style={{ alignSelf: isFullscreen ? 'flex-end' : 'center', paddingBottom: isFullscreen ? 40 : 0 }}>
          <DraggableGroup id="center" editMode={editMode} layout={layout} setLayout={setLayout} selectedId={selectedId} setSelectedId={setSelectedId}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
              <button className="system-btn small"
                onPointerDown={(e) => onBtnDown('SELECT', e)}
                onPointerUp={(e) => onBtnUp('SELECT', e)}
                onPointerLeave={(e) => onBtnUp('SELECT', e)}
                onPointerCancel={(e) => onBtnUp('SELECT', e)}
              >SELECT</button>
              <button
                className={`rumble-btn${rumbling ? ' active' : ''}`}
                onPointerDown={(e) => { e.preventDefault(); demoRumble(); }}
                title="Demo haptic rumble"
              >
                📳
              </button>
              <button className="system-btn small"
                onPointerDown={(e) => onBtnDown('START', e)}
                onPointerUp={(e) => onBtnUp('START', e)}
                onPointerLeave={(e) => onBtnUp('START', e)}
                onPointerCancel={(e) => onBtnUp('START', e)}
              >START</button>
            </div>
          </DraggableGroup>
        </div>

        {/* ── RIGHT: Face Buttons & Shoulder ── */}
        <div className="joystick-half right-half" style={{ flexDirection: 'column' }}>

          <div style={{ display: 'flex', flexDirection: 'row', gap: 20, alignItems: 'center' }}>
            {/* R-Stick */}
            <div className={`rstick-container ${hideTopBar ? 'autohide' : ''}`}>
              <DraggableGroup id="rstick" editMode={editMode} layout={layout} setLayout={setLayout} selectedId={selectedId} setSelectedId={setSelectedId}>
                <div
                  ref={rZoneRef}
                  className={`joystick-zone r-stick-zone ${rumbling ? 'rumble' : ''}`}
                  onTouchStart={onRTouchStart}
                  onTouchMove={onRTouchMove}
                  onTouchEnd={onRTouchEnd}
                  onTouchCancel={onRTouchEnd}
                >
                  <div className="joystick-ring outer" />
                  <div className="joystick-ring inner" />
                  <div ref={rThumbRef} className="joystick-thumb" style={rThumbStyle}>
                    <div className="thumb-inner" />
                  </div>
                </div>
                <div className="stick-label" style={{ marginTop: 8 }}>R-Stick (Aim)</div>
              </DraggableGroup>
            </div>

            {/* Face buttons */}
            <div className="face-buttons">
            <DraggableGroup id="face" editMode={editMode} layout={layout} setLayout={setLayout} selectedId={selectedId} setSelectedId={setSelectedId}>
              <div style={{ display: 'grid', gap: 5, gridTemplateColumns: 'repeat(3, 44px)', gridTemplateRows: 'repeat(4, 44px)' }}>
                {BUTTONS.map(btn => (
                  <button
                    key={btn.id}
                    className={`face-btn ${btn.cls}${pressedBtn === btn.id ? ' pressed' : ''}`}
                    style={{ gridRow: btn.pos[0] + 1, gridColumn: btn.pos[1] + 1 }}
                    onPointerDown={(e) => onBtnDown(btn.id, e)}
                    onPointerUp={(e) => onBtnUp(btn.id, e)}
                    onPointerLeave={(e) => onBtnUp(btn.id, e)}
                    onPointerCancel={(e) => onBtnUp(btn.id, e)}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </DraggableGroup>
          </div>
          </div>

          {/* Shoulder buttons */}
          <div className="shoulder-buttons" style={{ flexDirection: 'row', width: '100%', justifyContent: 'center', marginTop: isFullscreen ? 20 : 16 }}>
            <DraggableGroup id="shoulder" editMode={editMode} layout={layout} setLayout={setLayout} selectedId={selectedId} setSelectedId={setSelectedId}>
              <div style={{ display: 'flex', gap: 8, width: 150, justifyContent: 'space-between' }}>
                <button
                  style={{ flex: 1 }}
                  className={`shoulder-btn lt${pressedBtn === 'LT' ? ' pressed' : ''}`}
                  onPointerDown={(e) => onBtnDown('LT', e)}
                  onPointerUp={(e) => onBtnUp('LT', e)}
                  onPointerLeave={(e) => onBtnUp('LT', e)}
                  onPointerCancel={(e) => onBtnUp('LT', e)}
                >LT</button>
                <button
                  style={{ flex: 1 }}
                  className={`shoulder-btn rt${pressedBtn === 'RT' ? ' pressed' : ''}`}
                  onPointerDown={(e) => onBtnDown('RT', e)}
                  onPointerUp={(e) => onBtnUp('RT', e)}
                  onPointerLeave={(e) => onBtnUp('RT', e)}
                  onPointerCancel={(e) => onBtnUp('RT', e)}
                >RT</button>
              </div>
            </DraggableGroup>
          </div>
        </div>
      </div>
    </div>
  );
}
