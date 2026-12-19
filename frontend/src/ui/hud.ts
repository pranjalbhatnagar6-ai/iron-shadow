// src/ui/hud.ts
// DOM HUD control — cached refs, no querySelector in the hot path.

let prog: HTMLElement, hp: HTMLElement, sc: HTMLElement;
let msg: HTMLElement, ov: HTMLElement, go: HTMLButtonElement;
let ovDesc: HTMLElement, ovH1: HTMLElement, nm: HTMLInputElement;

export function initHUD() {
  prog = document.querySelector('#prog i')!;
  hp = document.querySelector('#hp i')!;
  sc = document.getElementById('sc')!;
  msg = document.getElementById('msg')!;
  ov = document.getElementById('ov')!;
  go = document.getElementById('go') as HTMLButtonElement;
  ovDesc = document.getElementById('ov-desc')!;
  ovH1 = ov!.querySelector('h1')!;
  nm = document.getElementById('nm') as HTMLInputElement;
}

export function updateHUD(hpPct: number, score: number, progressPct: number) {
  if (!prog) return;
  hp.style.width = `${Math.max(0, hpPct)}%`;
  sc.textContent = String(score);
  prog.style.width = `${progressPct}%`;
}

export function showMessage(text: string) {
  if (!msg) return;
  msg.textContent = text;
  msg.style.opacity = text ? '1' : '0';
}

export function showOverlay() {
  if (!ov) return;
  ov.classList.remove('hidden');
}

export function hideOverlay() {
  if (!ov) return;
  ov.classList.add('hidden');
}

export function setOverlayContent(title: string, body: string, buttonText: string) {
  if (!ovH1 || !go || !ovDesc) return;
  ovH1.textContent = title;
  ovDesc.innerHTML = body;
  go.textContent = buttonText;
  showOverlay();
}

export function onOverlayClick(fn: () => void) {
  if (!go) return;
  go.addEventListener('click', fn);
}

// Player-name field (M7 leaderboard). Remembered in localStorage.
export function showNameInput(show: boolean) {
  if (!nm) return;
  nm.hidden = !show;
  if (show) {
    try { nm.value = localStorage.getItem('ism') || ''; } catch { /* no storage */ }
  }
}

export function playerName(): string {
  try { return localStorage.getItem('ism') || ''; } catch { return ''; }
}

export function bindNameInput(onCommit?: () => void) {
  if (!nm) return;
  nm.addEventListener('input', () => {
    try { localStorage.setItem('ism', nm.value.trim()); } catch { /* no storage */ }
  });
  nm.addEventListener('blur', () => { if (onCommit) onCommit(); });
}
