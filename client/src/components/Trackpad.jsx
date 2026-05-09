import { useRef, useState, useCallback } from 'react';
import { useSocket } from '../socket-context';

export default function Trackpad({ sensitivity = 1.8, scrollSpeed = 1.0 }) {
  const { emit } = useSocket();
  const lastTouchRef = useRef(null);
  const touchStartRef = useRef(null);
  const gestureStateRef = useRef({ cumulativeX: 0, cumulativeY: 0, gestureFired: false });
  const [active, setActive] = useState(false);
  const [ripples, setRipples] = useState([]);
  const [lmbPressed, setLmbPressed] = useState(false);
  const [rmbPressed, setRmbPressed] = useState(false);

  const addRipple = (x, y) => {
    const id = Date.now();
    setRipples(r => [...r, { id, x, y }]);
    setTimeout(() => setRipples(r => r.filter(rp => rp.id !== id)), 400);
  };

  const onTouchStart = useCallback((e) => {
    e.preventDefault();
    setActive(true);
    const touches = e.touches;

    if (touches.length === 1) {
      lastTouchRef.current = { x: touches[0].clientX, y: touches[0].clientY };
      touchStartRef.current = { x: touches[0].clientX, y: touches[0].clientY, time: Date.now() };
      gestureStateRef.current = { cumulativeX: 0, cumulativeY: 0, gestureFired: false };
    } else if (touches.length >= 2) {
      let ax = 0, ay = 0;
      for (let i = 0; i < touches.length; i++) {
        ax += touches[i].clientX;
        ay += touches[i].clientY;
      }
      ax /= touches.length;
      ay /= touches.length;
      lastTouchRef.current = { x: ax, y: ay };
      gestureStateRef.current = { cumulativeX: 0, cumulativeY: 0, gestureFired: false };
    }
  }, []);

  const onTouchMove = useCallback((e) => {
    e.preventDefault();
    const touches = e.touches;

    if (touches.length === 1 && lastTouchRef.current) {
      const dx = (touches[0].clientX - lastTouchRef.current.x) * sensitivity;
      const dy = (touches[0].clientY - lastTouchRef.current.y) * sensitivity;
      emit('mouse:move', { dx: Math.round(dx), dy: Math.round(dy) });
      lastTouchRef.current = { x: touches[0].clientX, y: touches[0].clientY };
    } else if (touches.length >= 2 && lastTouchRef.current) {
      let ax = 0, ay = 0;
      for (let i = 0; i < touches.length; i++) {
        ax += touches[i].clientX;
        ay += touches[i].clientY;
      }
      ax /= touches.length;
      ay /= touches.length;

      const dx = ax - lastTouchRef.current.x;
      const dy = ay - lastTouchRef.current.y;
      lastTouchRef.current = { x: ax, y: ay };

      gestureStateRef.current.cumulativeX += dx;
      gestureStateRef.current.cumulativeY += dy;

      const absX = Math.abs(gestureStateRef.current.cumulativeX);
      const absY = Math.abs(gestureStateRef.current.cumulativeY);

      if (touches.length === 2) {
        if (absY > absX) {
          // Vertical -> Scroll
          if (Math.abs(dy) > 1) emit('mouse:scroll', { dx: Math.round(dx * scrollSpeed), dy: Math.round(dy * scrollSpeed) });
        } else {
          // Horizontal -> Tab Switch
          if (absX > 60) {
            emit('keyboard:key', { key: gestureStateRef.current.cumulativeX > 0 ? 'pagedown' : 'pageup', modifiers: ['control'] });
            gestureStateRef.current.cumulativeX = 0; // reset for next tab
            if (navigator.vibrate) navigator.vibrate(20);
          }
        }
      } else if (touches.length === 3) {
        if (!gestureStateRef.current.gestureFired) {
          if (absY > 60 && absY > absX) {
            // Vertical -> Task View (up) or Desktop (down)
            emit('keyboard:key', { key: gestureStateRef.current.cumulativeY < 0 ? 'tab' : 'd', modifiers: ['command'] });
            gestureStateRef.current.gestureFired = true;
            if (navigator.vibrate) navigator.vibrate(30);
          } else if (absX > 60 && absX > absY) {
            // Horizontal -> Virtual Desktop Switch
            emit('keyboard:key', { key: gestureStateRef.current.cumulativeX > 0 ? 'right' : 'left', modifiers: ['command', 'control'] });
            gestureStateRef.current.gestureFired = true;
            if (navigator.vibrate) navigator.vibrate(30);
          }
        }
      }
    }
  }, [emit, scrollSpeed, sensitivity]);

  const onTouchEnd = useCallback((e) => {
    e.preventDefault();
    setActive(false);
    lastTouchRef.current = null;

    // Tap detection (< 200ms and < 10px movement)
    if (touchStartRef.current && e.changedTouches.length === 1) {
      const dt = Date.now() - touchStartRef.current.time;
      const dx = Math.abs(e.changedTouches[0].clientX - touchStartRef.current.x);
      const dy = Math.abs(e.changedTouches[0].clientY - touchStartRef.current.y);
      if (dt < 200 && dx < 10 && dy < 10) {
        emit('mouse:click', { button: 'left' });
        const rect = e.currentTarget.getBoundingClientRect();
        addRipple(e.changedTouches[0].clientX - rect.left, e.changedTouches[0].clientY - rect.top);
      }
    }
    touchStartRef.current = null;
  }, [emit]);

  const handleMouseBtn = (button, isDown) => {
    if (button === 'left') setLmbPressed(isDown);
    if (button === 'right') setRmbPressed(isDown);
    emit(isDown ? 'mouse:down' : 'mouse:up', { button });
  };

  return (
    <div className="trackpad-page">
      <div
        className={`trackpad-surface${active ? ' active' : ''}`}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        {ripples.map(r => (
          <div key={r.id} className="trackpad-ripple" style={{ left: r.x, top: r.y }} />
        ))}
      </div>

      <div className="mouse-buttons">
        <button
          className={`mouse-btn${lmbPressed ? ' pressed' : ''}`}
          onPointerDown={(e) => { e.preventDefault(); handleMouseBtn('left', true); }}
          onPointerUp={(e) => { e.preventDefault(); handleMouseBtn('left', false); }}
          onPointerLeave={(e) => { e.preventDefault(); if (lmbPressed) handleMouseBtn('left', false); }}
        >
          🖱 Left Click
        </button>

        <button
          className="mouse-btn scroll-btn"
          onPointerDown={(e) => { e.preventDefault(); emit('mouse:scroll', { dx: 0, dy: -5 }); }}
        >
          <span style={{ fontSize: '14px' }}>⬆</span>
          <span>Scroll</span>
        </button>

        <button
          className={`mouse-btn${rmbPressed ? ' pressed' : ''}`}
          onPointerDown={(e) => { e.preventDefault(); handleMouseBtn('right', true); }}
          onPointerUp={(e) => { e.preventDefault(); handleMouseBtn('right', false); }}
          onPointerLeave={(e) => { e.preventDefault(); if (rmbPressed) handleMouseBtn('right', false); }}
        >
          Right Click 🖱
        </button>
      </div>
    </div>
  );
}
