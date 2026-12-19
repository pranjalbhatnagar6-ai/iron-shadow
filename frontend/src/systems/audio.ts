// src/systems/audio.ts
// Web Audio synth SFX — no samples needed, keeps build tiny.

let AC: AudioContext | null = null;

export function initAudio() {
  try {
    AC = AC || new (window.AudioContext || (window as any).webkitAudioContext)();
  } catch { /* unsupported */ }
}

export function blip(freq: number, dur: number, type: OscillatorType = 'square') {
  if (!AC) return;
  const o = AC.createOscillator();
  const g = AC.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = 0.05;
  o.connect(g);
  g.connect(AC.destination);
  o.start();
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
  o.stop(AC.currentTime + dur);
}

export const sfx = {
  move:  () => blip(380, 0.05),
  jump:  () => blip(300, 0.1),
  blast: () => blip(520, 0.08),
  hit:   () => blip(80, 0.2, 'sawtooth'),
  pickup:() => blip(700, 0.12, 'sine'),
  enemyHit: () => blip(300, 0.06),
  enemyKill: () => blip(220, 0.15, 'sawtooth'),
  bossHit: () => blip(160, 0.1),
  end:   () => blip(110, 0.6, 'sawtooth'),
  earthShow: () => blip(90, 1.0, 'sawtooth'),
  boom: () => blip(60, 1.2, 'sawtooth'),
};
