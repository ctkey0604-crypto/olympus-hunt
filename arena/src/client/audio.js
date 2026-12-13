// SOUND EFFECTS, made from scratch in code (no files): bursts of noise and short tones, shaped and filtered.
// Sounds far from the camera are quieter and come from the left or right.

let ac = null, master = null, noiseBuf = null, muted = false;
try { muted = localStorage.getItem('arena.muted') === '1'; } catch (e) { /* storage may be off */ }

function ensure() {
  if (ac) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ac = new AC();
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return true;
}
// Browsers only allow sound after a tap or key press: call this from one.
export function unlockAudio() { if (ensure() && ac.state === 'suspended') ac.resume(); }
export function setMuted(v) { muted = v; try { localStorage.setItem('arena.muted', v ? '1' : '0'); } catch (e) { /* fine */ } if (master) master.gain.value = v ? 0 : 0.55; }
export const isMuted = () => muted;

function out(vol, pan) {
  const g = ac.createGain(); g.gain.value = vol;
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(master); }
  else g.connect(master);
  return g;
}
function noise(dest, t, dur, vol, type, f0, f1 = f0, q = 1) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function tone(dest, t, dur, vol, type, f0, f1 = f0, attack = 0.004) {
  const o = ac.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
}

const SFX = {
  swing:  (d, t) => noise(d, t, 0.12, 0.35, 'bandpass', 1400, 500, 1.2),
  thrust: (d, t) => { noise(d, t, 0.09, 0.35, 'bandpass', 2200, 900, 1.5); },
  heavy:  (d, t) => { noise(d, t, 0.25, 0.5, 'lowpass', 900, 200); tone(d, t, 0.2, 0.2, 'sine', 120, 50); },
  punch:  (d, t) => { tone(d, t, 0.08, 0.4, 'sine', 150, 60); noise(d, t, 0.05, 0.2, 'lowpass', 800); },
  hit:    (d, t) => { noise(d, t, 0.08, 0.6, 'bandpass', 1000, 400, 0.8); tone(d, t, 0.07, 0.25, 'square', 200, 70); },
  hitMe:  (d, t) => { noise(d, t, 0.12, 0.7, 'lowpass', 1200, 200); tone(d, t, 0.12, 0.35, 'square', 140, 50); },
  armor:  (d, t) => { tone(d, t, 0.09, 0.25, 'triangle', 1500, 900); noise(d, t, 0.05, 0.2, 'highpass', 3000); },
  shatter:(d, t) => { for (let i = 0; i < 4; i++) tone(d, t + i * 0.03, 0.12, 0.2, 'triangle', 1800 - i * 250, 600); noise(d, t, 0.25, 0.3, 'highpass', 2500, 1200); },
  bow:    (d, t) => { tone(d, t, 0.12, 0.3, 'triangle', 320, 150); noise(d, t, 0.06, 0.2, 'highpass', 2500); },
  draw:   (d, t) => noise(d, t, 0.18, 0.08, 'bandpass', 600, 900, 4),
  thunk:  (d, t) => { tone(d, t, 0.06, 0.2, 'sine', 180, 90); noise(d, t, 0.04, 0.15, 'lowpass', 600); },
  dash:   (d, t) => noise(d, t, 0.16, 0.3, 'bandpass', 2600, 700, 0.9),
  dodge:  (d, t) => { noise(d, t, 0.1, 0.2, 'highpass', 4000, 2000); tone(d, t, 0.08, 0.08, 'sine', 1200, 1800); },
  pickup: (d, t) => { tone(d, t, 0.05, 0.14, 'square', 660); tone(d, t + 0.05, 0.07, 0.14, 'square', 990); },
  chest:  (d, t) => { tone(d, t, 0.12, 0.12, 'sawtooth', 220, 120); tone(d, t + 0.1, 0.18, 0.15, 'triangle', 880); tone(d, t + 0.16, 0.25, 0.12, 'triangle', 1320); },
  heal:   (d, t) => { tone(d, t, 0.25, 0.18, 'sine', 520, 780); tone(d, t + 0.08, 0.25, 0.12, 'sine', 780, 1040); },
  cannon: (d, t) => { noise(d, t, 1.1, 0.9, 'lowpass', 260, 60); tone(d, t, 0.7, 0.6, 'sine', 70, 28); },
  crackle:(d, t) => noise(d, t, 0.06, 0.12, 'highpass', 3500, 2000),
  crate:  (d, t) => { [660, 880, 1320, 1760].forEach((f, i) => tone(d, t + i * 0.07, 0.3, 0.14, 'triangle', f)); },
  count:  (d, t) => tone(d, t, 0.12, 0.2, 'square', 660),
  start:  (d, t) => { tone(d, t, 1.6, 0.3, 'sine', 220, 210, 0.01); tone(d, t, 1.4, 0.18, 'triangle', 440, 430, 0.01); noise(d, t, 0.6, 0.3, 'lowpass', 400, 80); },
  fog:    (d, t) => { tone(d, t, 0.9, 0.22, 'sawtooth', 110, 98, 0.08); tone(d, t, 0.9, 0.12, 'sawtooth', 165, 147, 0.08); },
  feast:  (d, t) => { [392, 523, 659, 784].forEach((f, i) => tone(d, t + i * 0.12, 0.5, 0.16, 'triangle', f)); },
  win:    (d, t) => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(d, t + i * 0.13, 0.4, 0.18, 'triangle', f)); },
  lose:   (d, t) => { [440, 392, 330, 262].forEach((f, i) => tone(d, t + i * 0.18, 0.4, 0.16, 'triangle', f)); },
  click:  (d, t) => tone(d, t, 0.04, 0.1, 'square', 1200),
  deny:   (d, t) => tone(d, t, 0.12, 0.15, 'square', 130, 110),
  favor:  (d, t) => { tone(d, t, 0.06, 0.1, 'square', 1320); tone(d, t + 0.06, 0.1, 0.1, 'square', 1760); },
  roll:   (d, t) => { noise(d, t, 0.2, 0.25, 'lowpass', 700, 200); noise(d, t + 0.05, 0.12, 0.15, 'bandpass', 1800, 600, 0.8); },
  chop:   (d, t) => { tone(d, t, 0.07, 0.35, 'square', 240, 120); noise(d, t, 0.06, 0.3, 'bandpass', 1400, 700, 1.5); },
  pick:   (d, t) => { tone(d, t, 0.06, 0.3, 'triangle', 1700, 1100); noise(d, t, 0.05, 0.25, 'highpass', 3000); },
  place:  (d, t) => { tone(d, t, 0.08, 0.3, 'square', 180, 120); noise(d, t, 0.08, 0.2, 'lowpass', 900); tone(d, t + 0.06, 0.06, 0.12, 'square', 360); },
  splinter:(d, t) => { noise(d, t, 0.35, 0.6, 'bandpass', 1100, 300, 0.7); tone(d, t, 0.2, 0.25, 'sawtooth', 160, 60); },
  launch: (d, t) => { tone(d, t, 0.18, 0.3, 'triangle', 220, 70); noise(d, t, 0.12, 0.2, 'bandpass', 700, 300, 2); },
  whistle:(d, t) => { tone(d, t, 1.2, 0.12, 'sine', 1500, 500, 0.15); noise(d, t, 1.2, 0.08, 'bandpass', 2000, 900, 3); },
  land:   (d, t) => { tone(d, t, 0.35, 0.6, 'sine', 120, 35); noise(d, t, 0.5, 0.6, 'lowpass', 1200, 120); noise(d, t + 0.02, 0.25, 0.3, 'bandpass', 1400, 400, 0.8); },
  creak:  (d, t) => { tone(d, t, 0.45, 0.12, 'sawtooth', 90, 140, 0.08); noise(d, t, 0.4, 0.12, 'bandpass', 500, 900, 4); },
  timber: (d, t) => { tone(d, t, 0.3, 0.55, 'sine', 110, 40); noise(d, t, 0.45, 0.5, 'lowpass', 900, 150); noise(d, t + 0.03, 0.3, 0.25, 'bandpass', 2500, 1200, 0.8); },
  crumble:(d, t) => { noise(d, t, 0.5, 0.6, 'lowpass', 1200, 120); for (let i = 0; i < 4; i++) tone(d, t + i * 0.05, 0.08, 0.15, 'triangle', 600 - i * 90, 300); },
  ignite: (d, t) => { noise(d, t, 0.6, 0.5, 'bandpass', 600, 2400, 0.6); noise(d, t + 0.1, 0.5, 0.2, 'highpass', 3000, 1500); },
  hearthDown: (d, t) => { noise(d, t, 1.4, 0.7, 'lowpass', 500, 60); tone(d, t, 1.2, 0.4, 'sine', 110, 40); [392, 330, 262].forEach((f, i) => tone(d, t + 0.2 + i * 0.2, 0.5, 0.14, 'triangle', f)); },
  hearthUp: (d, t) => { noise(d, t, 0.5, 0.3, 'bandpass', 400, 1800, 0.6); [262, 330, 392, 523].forEach((f, i) => tone(d, t + i * 0.1, 0.4, 0.13, 'triangle', f)); },
  respawn:(d, t) => { tone(d, t, 0.3, 0.12, 'sine', 392, 523); tone(d, t + 0.12, 0.3, 0.1, 'sine', 523, 784); },
  coins:  (d, t) => { tone(d, t, 0.06, 0.1, 'square', 1320); tone(d, t + 0.06, 0.1, 0.1, 'square', 1760); },
  pant:   (d, t) => { noise(d, t, 0.25, 0.12, 'bandpass', 900, 600, 2); noise(d, t + 0.35, 0.25, 0.1, 'bandpass', 900, 600, 2); },
};

// Plays a sound. dist/pan: how far and which side of the camera it happened (0 = right here).
export function play(name, vol = 1, pan = 0) {
  if (muted || !ac || ac.state !== 'running' || !SFX[name] || vol <= 0.01) return;
  SFX[name](out(vol, pan), ac.currentTime + 0.005);
}
