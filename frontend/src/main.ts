// src/main.ts
// Bootstrap: renderer + game + rAF loop + input (keyboard / touch / mouse).

import './styles.css';
import { inject } from '@vercel/analytics';
import { Game } from './core/game';
import { initHUD, onOverlayClick, bindNameInput, playerName } from './ui/hud';
import type { GameCallbacks } from './core/types';

// Vercel Web Analytics: page views + Web Vitals. Fires once at boot — not in the
// rAF loop, so the 60 FPS path is untouched. Custom game events would use track().
inject();

const canvas = document.getElementById('c') as HTMLCanvasElement;

initHUD();

// Best-effort leaderboard submit (M7: Express backend).
// Buffered at run end; actually posted when the name field commits (blur/Enter)
// so the first run includes the typed name instead of defaulting to "Player".
let pendingScore: number | null = null;

// API base. Dev: empty → relative /api → Vite proxy → :3001.
// Production (Vercel static site + backend on a different origin): set VITE_API_BASE
// at build time, e.g. https://iron-shadow-api.onrender.com (no trailing slash).
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

function submitScore() {
  if (pendingScore === null) return;
  const score = pendingScore;
  pendingScore = null;
  fetch(`${API_BASE}/api/scores`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: playerName(), score }),
  }).catch(() => { /* offline or backend not running */ });
}

const cb: GameCallbacks = {
  onGameEnd: (score, _best, _won) => { pendingScore = score; },
};

const game = new Game(canvas, (score, best, won) => cb.onGameEnd?.(score, best, won));

// Debug/test hook: lets a headless smoke test (tools/smoke.mjs) drive the
// real Game instance — state transitions, boss fight, finale.
;(window as any).__game = game;

onOverlayClick(() => game.start());
bindNameInput(submitScore);

// --- keyboard ---
const KEY: Record<string, () => void> = {
  ArrowLeft: () => game.move(-1),
  KeyA: () => game.move(-1),
  ArrowRight: () => game.move(1),
  KeyD: () => game.move(1),
  ArrowUp: () => game.doJump(),
  KeyW: () => game.doJump(),
  Space: () => game.doJump(),
  KeyF: () => game.fire(),
  KeyJ: () => game.fire(),
};

const nmEl = document.getElementById('nm') as HTMLInputElement;

window.addEventListener('keydown', (e) => {
  if (document.activeElement === nmEl) {
    if (e.code === 'Enter') nmEl.blur();
    return;
  }
  const fn = KEY[e.code];
  if (fn) { e.preventDefault(); fn(); }
  if ((e.code === 'Enter' || e.code === 'Space') && game.state === 'over') {
    e.preventDefault();
    game.start();
  }
});

// --- mouse (desktop blast) ---
window.addEventListener('mousedown', (e) => {
  if ((e.target as HTMLElement).id === 'nm') return;
  game.fire();
});

// --- touch: swipe to move, flick up to jump, tap to blast ---
let tx = 0, ty = 0, tt = 0, touched = false;

window.addEventListener('touchstart', (e) => {
  const t = e.changedTouches[0];
  tx = t.clientX; ty = t.clientY; tt = performance.now();
  touched = true;
}, { passive: true });

window.addEventListener('touchend', (e) => {
  if (!touched) return;
  touched = false;
  if ((e.target as HTMLElement).id === 'nm') return;
  const t = e.changedTouches[0];
  const dx = t.clientX - tx;
  const dy = t.clientY - ty;
  if (Math.abs(dx) > 28) {
    game.move(dx > 0 ? 1 : -1);
  } else if (dy < -28) {
    game.doJump();
  } else if (performance.now() - tt < 300) {
    // short tap — blast
    if (game.state === 'over') game.start();
    else game.fire();
  }
}, { passive: true });

// --- resize ---
window.addEventListener('resize', () => game.resize());

// --- rAF loop with delta clamping ---
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
