import { useRef, useState } from 'react';
import { useSocket } from '../socket-context';

const SPECIAL_KEYS = [
  ['Esc', 'escape', 'danger-key'],
  ['Tab', 'tab', '', 'wide'],
  ['Caps', 'capslock', ''],
  ['Bksp', 'backspace', '', 'wide'],
  ['Enter', 'enter', '', 'wide'],
  ['Space', 'space', '', 'wider'],
  ['Del', 'delete', 'danger-key'],
  ['Ins', 'insert', ''],
  ['PrtSc', 'printscreen'],
  ['Pause', 'pause'],
];

const ARROW_KEYS = [
  ['Up', 'up'], ['Down', 'down'], ['Left', 'left'], ['Right', 'right'],
];

const NAV_KEYS = [
  ['Home', 'home'], ['End', 'end'], ['PgUp', 'pageup'], ['PgDn', 'pagedown'],
];

const FUNCTION_ROW = [
  ['F1', 'f1'], ['F2', 'f2'], ['F3', 'f3'], ['F4', 'f4'],
  ['F5', 'f5'], ['F6', 'f6'], ['F7', 'f7'], ['F8', 'f8'],
  ['F9', 'f9'], ['F10', 'f10'], ['F11', 'f11'], ['F12', 'f12'],
];

const MODIFIER_KEYS = [
  ['Ctrl', 'control', 'modifier'],
  ['Alt', 'alt', 'modifier'],
  ['Shift', 'shift', 'modifier'],
  ['Win', 'command', 'modifier'],
];

const MEDIA_KEYS = [
  ['Prev', 'audio_prev'],
  ['Play', 'audio_play'],
  ['Next', 'audio_next'],
  ['Mute', 'audio_mute'],
  ['Vol-', 'audio_vol_down'],
  ['Vol+', 'audio_vol_up'],
];

const QWERTY_ROWS = [
  ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']', '\\'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
];

function haptic(ms = 30) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

export default function Keyboard() {
  const { emit } = useSocket();
  const textRef = useRef(null);
  const [pressedKeys, setPressedKeys] = useState(new Set());
  const [activeModifiers, setActiveModifiers] = useState(new Set());
  const [landscape, setLandscape] = useState(false);

  const flash = (key) => {
    setPressedKeys(p => new Set(p).add(key));
    setTimeout(() => setPressedKeys(p => {
      const next = new Set(p);
      next.delete(key);
      return next;
    }), 150);
  };

  const pressKey = (key) => {
    const mods = [...activeModifiers];
    emit('keyboard:key', { key, modifiers: mods });
    haptic(25);
    flash(key);
    if (!['control', 'alt', 'shift', 'command'].includes(key)) {
      setActiveModifiers(new Set());
    }
  };

  const toggleModifier = (key) => {
    haptic(20);
    setActiveModifiers(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const sendText = () => {
    const val = textRef.current?.value?.trim();
    if (!val) return;
    emit('keyboard:type', { text: val });
    textRef.current.value = '';
    haptic(40);
  };

  const renderKey = ({ label, keyName, cls = '', width = '' }) => (
    <button
      key={keyName}
      className={`kb-key ${cls} ${width}${pressedKeys.has(keyName) ? ' pressed' : ''}`}
      onPointerDown={(e) => { e.preventDefault(); pressKey(keyName); }}
    >
      {label}
    </button>
  );

  return (
    <div className={`keyboard-page${landscape ? ' landscape-mode' : ''}`}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <p className="kb-hint" style={{ flex: 1 }}>Type or tap keys to control PC</p>
        <button
          className={`mode-option${landscape ? ' active' : ''}`}
          style={{ fontSize: '0.7rem', padding: '4px 12px', borderRadius: 'var(--radius-full)', border: '1px solid var(--border)', background: landscape ? 'var(--accent)' : 'var(--bg-elevated)', color: landscape ? 'white' : 'var(--text-secondary)', cursor: 'pointer' }}
          onClick={() => setLandscape(v => !v)}
        >
          {landscape ? 'Portrait' : 'QWERTY'}
        </button>
      </div>

      <div className="type-area">
        <textarea
          ref={textRef}
          className="type-input"
          placeholder="Type text to send to PC..."
          rows={2}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendText(); } }}
        />
        <button className="send-btn" onClick={sendText}>Send</button>
      </div>

      <div className="kb-row" style={{ flexWrap: 'nowrap', gap: 6 }}>
        {MODIFIER_KEYS.map(([label, key]) => (
          <button
            key={key}
            className={`kb-key modifier${activeModifiers.has(key) ? ' pressed' : ''}`}
            onPointerDown={(e) => { e.preventDefault(); toggleModifier(key); }}
          >
            {label}
          </button>
        ))}
        {renderKey({ label: 'Win', keyName: 'command', cls: 'modifier' })}
      </div>

      {landscape ? (
        <div className="qwerty-layout">
          {QWERTY_ROWS.map((row, ri) => (
            <div key={ri} className="kb-row qwerty-row">
              {ri === 0 && renderKey({ label: 'Esc', keyName: 'escape', cls: 'danger-key' })}
              {row.map(ch => renderKey({ label: ch.toUpperCase(), keyName: ch }))}
              {ri === 0 && renderKey({ label: 'Bksp', keyName: 'backspace' })}
              {ri === 1 && renderKey({ label: 'Enter', keyName: 'enter', cls: 'wide' })}
              {ri === 2 && renderKey({ label: 'Caps', keyName: 'capslock' })}
              {ri === 3 && renderKey({ label: 'Space', keyName: 'space', cls: 'wider' })}
            </div>
          ))}
          <div className="kb-row">
            {renderKey({ label: 'Tab', keyName: 'tab' })}
            {renderKey({ label: 'Del', keyName: 'delete', cls: 'danger-key' })}
            {renderKey({ label: 'Ins', keyName: 'insert' })}
            {ARROW_KEYS.map(([label, key]) => renderKey({ label, keyName: key }))}
          </div>
        </div>
      ) : (
        <>
          <span className="kb-section-title">Special</span>
          <div className="kb-row">
            {SPECIAL_KEYS.map(([label, key, cls = '', width = '']) => (
              renderKey({ label, keyName: key, cls, width })
            ))}
          </div>

          <span className="kb-section-title">Navigation</span>
          <div className="kb-row">
            {NAV_KEYS.map(([label, key]) => renderKey({ label, keyName: key }))}
            {ARROW_KEYS.map(([label, key]) => renderKey({ label, keyName: key }))}
          </div>

          <span className="kb-section-title">Function Keys</span>
          <div className="kb-row">
            {FUNCTION_ROW.map(([label, key]) => renderKey({ label, keyName: key }))}
          </div>

          <span className="kb-section-title">Media</span>
          <div className="kb-row">
            {MEDIA_KEYS.map(([label, key]) => renderKey({ label, keyName: key }))}
          </div>
        </>
      )}
    </div>
  );
}
