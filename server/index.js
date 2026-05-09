const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const qrcode = require('qrcode-terminal');
const { spawn } = require('child_process');

function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  try {
    const content = require('fs').readFileSync(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key && process.env[key] === undefined) process.env[key] = value;
    }
  } catch (_) {
    // Optional local config.
  }
}

loadEnvFile();

const PORT = Number(process.env.PORT || 9000);
let ACCESS_TOKEN = process.env.ACCESS_TOKEN || '';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
const REQUIRE_TOKEN = process.env.REQUIRE_TOKEN !== 'false';

if (REQUIRE_TOKEN && !ACCESS_TOKEN) {
  ACCESS_TOKEN = crypto.randomBytes(24).toString('hex');
  console.warn('WARNING: ACCESS_TOKEN is not set. Generated a temporary token for this run.');
  console.warn('Create server/.env from .env.example to keep a stable private QR link.');
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.length === 0) return true;
  return ALLOWED_ORIGINS.includes(origin);
}

function clampNumber(value, min, max, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function safeButton(button) {
  return ['left', 'right', 'middle'].includes(button) ? button : 'left';
}

function safeText(text) {
  if (typeof text !== 'string') return '';
  return text.slice(0, 500);
}

// ─── RobotJS (mouse only — mouse functions are stable) ───
let robot;
try {
  robot = require('robotjs');
  robot.setMouseDelay(0);
  console.log('✅ RobotJS: mouse enabled');
} catch (e) {
  console.warn('⚠️  RobotJS unavailable, mouse disabled');
}

// ─── Native Xbox Virtual Gamepad (ViGEm) ───
const ViGEmClient = require('vigemclient');
let vigemController = null;
try {
  const client = new ViGEmClient();
  client.connect();
  vigemController = client.createX360Controller();
  vigemController.connect();
  console.log("🎮 Native Xbox Controller Subsystem active!");

} catch (e) {
  console.warn("⚠️  ViGEm driver missing. Gamepad emulation disabled.");
}

// ─── VK Code map: all key names → Windows Virtual Key codes ───
const VK = {
  backspace: 0x08, tab: 0x09, enter: 0x0D, return: 0x0D,
  shift: 0x10, control: 0x11, alt: 0x12,
  pause: 0x13, capslock: 0x14, escape: 0x1B, space: 0x20,
  pageup: 0x21, pagedown: 0x22, end: 0x23, home: 0x24,
  left: 0x25, up: 0x26, right: 0x27, down: 0x28,
  insert: 0x2D, delete: 0x2E, printscreen: 0x2C,
  // Numbers
  '0': 0x30, '1': 0x31, '2': 0x32, '3': 0x33, '4': 0x34,
  '5': 0x35, '6': 0x36, '7': 0x37, '8': 0x38, '9': 0x39,
  // Letters
  a: 0x41, b: 0x42, c: 0x43, d: 0x44, e: 0x45, f: 0x46,
  g: 0x47, h: 0x48, i: 0x49, j: 0x4A, k: 0x4B, l: 0x4C,
  m: 0x4D, n: 0x4E, o: 0x4F, p: 0x50, q: 0x51, r: 0x52,
  s: 0x53, t: 0x54, u: 0x55, v: 0x56, w: 0x57, x: 0x58,
  y: 0x59, z: 0x5A,
  // Windows key
  command: 0x5B,
  // Function keys
  f1: 0x70, f2: 0x71, f3: 0x72, f4: 0x73,
  f5: 0x74, f6: 0x75, f7: 0x76, f8: 0x77,
  f9: 0x78, f10: 0x79, f11: 0x7A, f12: 0x7B,
  numlock: 0x90, scrolllock: 0x91,
  // Media
  audio_mute:     0xAD,
  audio_vol_down: 0xAE,
  audio_vol_up:   0xAF,
  audio_next:     0xB0,
  audio_prev:     0xB1,
  audio_play:     0xB3,
  // Punctuation (US layout)
  ';': 0xBA, '=': 0xBB, ',': 0xBC, '-': 0xBD, '.': 0xBE,
  '/': 0xBF, '`': 0xC0, '[': 0xDB, '\\': 0xDC, ']': 0xDD,
  "'": 0xDE,
};

// ─── PowerShell process for keyboard input ───
let ps = null;
let psReady = false;

function startPowerShell() {
  ps = spawn('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-NoLogo', '-Command', '-'
  ], { stdio: ['pipe', 'pipe', 'pipe'] });

  // Compile the keybd_event wrapper ONCE at startup
  const init = `
$ErrorActionPreference = 'Continue'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class KB {
    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, int dwFlags, int dwExtraInfo);
    [DllImport("user32.dll")]
    public static extern void mouse_event(int dwFlags, int dx, int dy, int dwData, int dwExtraInfo);
    [DllImport("user32.dll")]
    public static extern uint MapVirtualKey(uint uCode, uint uMapType);
}
"@
$wsh = New-Object -ComObject WScript.Shell
Write-Host 'READY'
`;
  ps.stdin.write(init + '\n');

  ps.stdout.on('data', d => {
    if (d.toString().includes('READY')) {
      psReady = true;
      console.log('✅ PowerShell keyboard driver: ready');
    }
  });

  ps.stderr.on('data', d => {
    const msg = d.toString().trim();
    if (msg) console.warn('PS:', msg);
  });

  ps.on('exit', code => {
    psReady = false;
    console.warn(`PowerShell exited (${code}), restarting in 1s…`);
    setTimeout(startPowerShell, 1000);
  });
}

startPowerShell();

// ─── Key helpers ───
const KEYUP_FLAG = 2;
const KEYSCAN_FLAG = 8; // KEYEVENTF_SCANCODE

function vkDown(vk) {
  if (!ps || !psReady) return;
  ps.stdin.write(`$scan = [KB]::MapVirtualKey(${vk}, 0)\n`);
  ps.stdin.write(`[KB]::keybd_event(${vk}, $scan, ${KEYSCAN_FLAG}, 0)\n`);
}
function vkUp(vk) {
  if (!ps || !psReady) return;
  ps.stdin.write(`$scan = [KB]::MapVirtualKey(${vk}, 0)\n`);
  ps.stdin.write(`[KB]::keybd_event(${vk}, $scan, ${KEYUP_FLAG} -bor ${KEYSCAN_FLAG}, 0)\n`);
}
function vkTap(vk) {
  vkDown(vk);
  vkUp(vk);
}

function pressKey(key, modifiers = []) {
  const k = String(key).toLowerCase();
  const vk = VK[k];
  if (!vk) { console.warn('Unknown key:', k); return; }

  const mods = modifiers.map(m => VK[m.toLowerCase()]).filter(Boolean);
  for (const m of mods) vkDown(m);
  vkTap(vk);
  for (const m of [...mods].reverse()) vkUp(m);
}

function typeText(text) {
  if (!ps || !psReady) return;
  // Escape special SendKeys characters
  const escaped = text
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "''")
    .replace(/[+^%~(){}]/g, c => `{${c}}`);
  ps.stdin.write(`$wsh.SendKeys('${escaped}')\n`);
}

// ─── Joystick state (per socket) ───
function nativeScroll(dy) {
  if (!ps || !psReady) return;
  const amount = dy * -20;
  ps.stdin.write(`[KB]::mouse_event(0x0800, 0, 0, ${amount}, 0)\n`);
}

const joyState = new Map(); // For keyboard emulation legacy if needed
const gamepadStates = new Map(); // Track [button/axis] state per socket for disconnect reset
const DIRS = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

// ─── Express + Socket.io ───
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      return callback(new Error('Origin not allowed'));
    },
    methods: ['GET', 'POST'],
  },
  transports: ['websocket'],
  pingInterval: 2000,
  pingTimeout: 5000,
});

function shutdown(signal) {
  console.log(`\n${signal} received, shutting down...`);
  try { if (vigemController) vigemController.disconnect(); } catch (_) {}
  try { if (ps) ps.kill(); } catch (_) {}
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed'));
  },
}));
const clientBuild = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientBuild));
app.get('/{*path}', (req, res) =>
  res.sendFile(path.join(clientBuild, 'index.html'))
);

io.use((socket, next) => {
  if (!REQUIRE_TOKEN || !ACCESS_TOKEN) return next();
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  if (token === ACCESS_TOKEN) return next();
  return next(new Error('Unauthorized'));
});

// ─── Native Game Rumble Bridge ───
if (vigemController) {
  let lastRumbleTime = 0;
  let lastLarge = 0;
  let lastSmall = 0;

  vigemController.on('notification', (data) => {
    const now = Date.now();
    // Throttle to max 20Hz (50ms) to prevent UI proxy flooding
    if (now - lastRumbleTime < 50) return;
    
    // Only emit if there's a significant change to avoid idle noise
    if (data.LargeMotor === lastLarge && data.SmallMotor === lastSmall) return;
    
    lastRumbleTime = now;
    lastLarge = data.LargeMotor;
    lastSmall = data.SmallMotor;

    const pattern = [];
    if (data.LargeMotor > 0) pattern.push(data.LargeMotor / 2);
    if (data.SmallMotor > 0) pattern.push(data.SmallMotor / 3);
    
    if (pattern.length > 0) {
      io.emit('joystick:rumble', { 
        large: data.LargeMotor, 
        small: data.SmallMotor,
        pattern: pattern 
      });
    } else {
      // Send a "stop" event if motors go to zero
      io.emit('joystick:rumble', { large: 0, small: 0, pattern: 0 });
    }
  });
}

// ─── Socket events ───
io.on('connection', (socket) => {
  console.log(`📱 Connected: ${socket.id}`);
  
  // Initialize state tracker for this socket to ensure clean disconnect
  const state = {
    buttons: new Set(),
    dpad: { UP: false, DOWN: false, LEFT: false, RIGHT: false },
    axes: { leftX: 0, leftY: 0, rightX: 0, rightY: 0, lt: 0, rt: 0 }
  };
  gamepadStates.set(socket.id, state);

  const resetGamepad = () => {
    if (!vigemController) return;
    state.buttons.forEach(b => vigemController.button[b].setValue(false));
    state.buttons.clear();
    vigemController.axis.dpadVert.setValue(0);
    vigemController.axis.dpadHorz.setValue(0);
    vigemController.axis.leftX.setValue(0);
    vigemController.axis.leftY.setValue(0);
    vigemController.axis.rightX.setValue(0);
    vigemController.axis.rightY.setValue(0);
    vigemController.axis.leftTrigger.setValue(0);
    vigemController.axis.rightTrigger.setValue(0);
  };

  // MOUSE
  socket.on('mouse:move', ({ dx, dy }) => {
    if (!robot) return;
    try {
      const p = robot.getMousePos();
      robot.moveMouse(
        p.x + clampNumber(dx, -100, 100),
        p.y + clampNumber(dy, -100, 100),
      );
    } catch (_) {}
  });
  socket.on('mouse:scroll', ({ dx, dy }) => {
    try { nativeScroll(clampNumber(dy, -20, 20)); } catch (_) {}
  });
  socket.on('mouse:click', ({ button = 'left', double = false }) => {
    if (!robot) return;
    try { robot.mouseClick(safeButton(button), Boolean(double)); } catch (_) {}
  });
  socket.on('mouse:down', ({ button = 'left' }) => {
    if (!robot) return;
    try { robot.mouseToggle('down', safeButton(button)); } catch (_) {}
  });
  socket.on('mouse:up', ({ button = 'left' }) => {
    if (!robot) return;
    try { robot.mouseToggle('up', safeButton(button)); } catch (_) {}
  });

  // KEYBOARD
  socket.on('keyboard:type', ({ text }) => {
    try { typeText(safeText(text)); } catch (e) { console.warn('type err:', e.message); }
  });

  socket.on('keyboard:key', ({ key, modifiers = [] }) => {
    const safeModifiers = Array.isArray(modifiers) ? modifiers.slice(0, 4) : [];
    try { pressKey(key, safeModifiers); } catch (e) { console.warn('key err:', e.message); }
  });

  socket.on('keyboard:holdKey', ({ key, isDown }) => {
    try {
      const vk = VK[String(key).toLowerCase()];
      if (vk) isDown ? vkDown(vk) : vkUp(vk);
    } catch (_) {}
  });

const DEADZONE = 0.05; // 5% deadzone is standard for pro controllers
function applyDeadzone(value) {
  if (Math.abs(value) < DEADZONE) return 0;
  // This scales the value so it starts smoothly after the deadzone range
  return (value - (Math.sign(value) * DEADZONE)) / (1 - DEADZONE);
}

  // JOYSTICK (NATIVE VIGEM)
  socket.on('joystick:axis', ({ x, y }) => {
    if (!vigemController) return;
    const dx = applyDeadzone(clampNumber(x, -1, 1));
    const dy = applyDeadzone(-clampNumber(y, -1, 1));
    state.axes.leftX = dx;
    state.axes.leftY = dy;
    vigemController.axis.leftX.setValue(dx);
    vigemController.axis.leftY.setValue(dy);
  });

  socket.on('joystick:r_axis', ({ x, y }) => {
    if (!vigemController) return;
    const dx = applyDeadzone(clampNumber(x, -1, 1));
    const dy = applyDeadzone(-clampNumber(y, -1, 1));
    state.axes.rightX = dx;
    state.axes.rightY = dy;
    vigemController.axis.rightX.setValue(dx);
    vigemController.axis.rightY.setValue(dy);
  });

  socket.on('joystick:axisRelease', () => {
    if (!vigemController) return;
    state.axes.leftX = 0; state.axes.leftY = 0;
    vigemController.axis.leftX.setValue(0);
    vigemController.axis.leftY.setValue(0);
  });

  socket.on('joystick:r_axisRelease', () => {
    if (!vigemController) return;
    state.axes.rightX = 0; state.axes.rightY = 0;
    vigemController.axis.rightX.setValue(0);
    vigemController.axis.rightY.setValue(0);
  });

  // Map web UI buttons to ViGEm Buttons
  const getJoyKey = (btn) => {
    const map = {
      A: 'A', B: 'B', X: 'X', Y: 'Y',
      START: 'START', SELECT: 'BACK',
      L3: 'LEFT_THUMB', R3: 'RIGHT_THUMB',
      LB: 'LEFT_SHOULDER', RB: 'RIGHT_SHOULDER',
    };
    return map[btn];
  };

  socket.on('joystick:btnDown', ({ button }) => {
    if (!vigemController) return;
    if (button === 'LT') {
      state.axes.lt = 1.0;
      vigemController.axis.leftTrigger.setValue(1.0);
      return;
    }
    if (button === 'RT') {
      state.axes.rt = 1.0;
      vigemController.axis.rightTrigger.setValue(1.0);
      return;
    }
    const b = getJoyKey(button);
    if (b) {
      state.buttons.add(b);
      vigemController.button[b].setValue(true);
    }
  });

  socket.on('joystick:btnUp', ({ button }) => {
    if (!vigemController) return;
    if (button === 'LT') {
      state.axes.lt = 0;
      vigemController.axis.leftTrigger.setValue(0.0);
      return;
    }
    if (button === 'RT') {
      state.axes.rt = 0;
      vigemController.axis.rightTrigger.setValue(0.0);
      return;
    }
    const b = getJoyKey(button);
    if (b) {
      state.buttons.delete(b);
      vigemController.button[b].setValue(false);
    }
  });

  const updateDpad = () => {
    if (!vigemController) return;
    const vert = (state.dpad.UP ? 1 : 0) + (state.dpad.DOWN ? -1 : 0);
    const horz = (state.dpad.RIGHT ? 1 : 0) + (state.dpad.LEFT ? -1 : 0);
    vigemController.axis.dpadVert.setValue(vert);
    vigemController.axis.dpadHorz.setValue(horz);
  };

  socket.on('joystick:dpadDown', ({ dir }) => {
    if (state.dpad.hasOwnProperty(dir)) {
      state.dpad[dir] = true;
      updateDpad();
    }
  });

  socket.on('joystick:dpadUp', ({ dir }) => {
    if (state.dpad.hasOwnProperty(dir)) {
      state.dpad[dir] = false;
      updateDpad();
    }
  });

  socket.on('disconnect', () => {
    console.log(`❌ Disconnected: ${socket.id}`);
    resetGamepad();
    gamepadStates.delete(socket.id);
  });
});

// ─── Start ───
server.listen(PORT, '0.0.0.0', () => {
  console.log('\n═══════════════════════════════════════════════');
  console.log('   🖥️  Gravity Remote Control Server');
  console.log('═══════════════════════════════════════════════');
  const nets = os.networkInterfaces();
  const ips = [];
  for (const iface of Object.values(nets))
    for (const alias of iface)
      if (alias.family === 'IPv4' && !alias.internal) ips.push(alias.address);

  if (ips.length === 0) {
    console.log(`   http://localhost:${PORT}`);
  } else {
    const tokenParam = ACCESS_TOKEN ? `?token=${encodeURIComponent(ACCESS_TOKEN)}` : '';
    const url = `http://${ips[0]}:${PORT}${tokenParam}`;
    console.log(`\n   📡 Scan on your phone:\n   ${url}\n`);
    qrcode.generate(url, { small: true });
    ips.forEach(ip => console.log(`   http://${ip}:${PORT}${tokenParam}`));
  }
  console.log('\n   ⚡ Both devices must be on the same WiFi!');
  console.log('═══════════════════════════════════════════════\n');
});
