// SOUND EFFECTS, made from scratch in code (no files): bursts of noise and short tones, shaped and filtered.
// Sounds far from the camera are quieter and come from the left or right.

let ac = null, master = null, noiseBuf = null, muted = false;
const VOL = { fx: 1, music: 1 };                        // Settings: how loud the effects and the music are (0..1)
try { muted = localStorage.getItem('arena.muted') === '1'; Object.assign(VOL, JSON.parse(localStorage.getItem('arena.vol') || '{}')); } catch (e) { /* storage may be off */ }
export const volume = k => VOL[k];
export function setVolume(k, v) {
  VOL[k] = Math.max(0, Math.min(1, +v || 0));
  try { localStorage.setItem('arena.vol', JSON.stringify(VOL)); } catch (e) { /* fine */ }
  if (k === 'music' && musicGain && ac && want && SONGS[want]) musicGain.gain.setTargetAtTime(Math.max(0.0001, SONGS[want].vol * VOL.music), ac.currentTime, 0.2);
}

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
export function unlockAudio(then) {
  const go = () => { startSong(); if (typeof then === 'function') then(); };   // (then: something to play once sound is on)
  if (ensure() && ac.state === 'suspended') ac.resume().then(go, () => {}); else go();
}
export function setMuted(v) { muted = v; try { localStorage.setItem('arena.muted', v ? '1' : '0'); } catch (e) { /* fine */ } if (master) master.gain.value = v ? 0 : 0.55; }
export const isMuted = () => muted;

function out(vol, pan) {
  const g = ac.createGain(); g.gain.value = vol * VOL.fx;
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
  begin:  (d, t) => { noise(d, t, 0.45, 0.16, 'bandpass', 500, 2600, 0.7); [523, 784, 1047].forEach((f, i) => tone(d, t + 0.06 + i * 0.08, 0.55, 0.11, 'triangle', f)); },   // the start screen: a whoosh and a rising chime
  chatSend: (d, t) => { tone(d, t, 0.05, 0.07, 'sine', 880); tone(d, t + 0.05, 0.06, 0.05, 'sine', 1175); },
  chatGet:  (d, t) => { tone(d, t, 0.08, 0.08, 'triangle', 1047); tone(d, t + 0.08, 0.12, 0.07, 'triangle', 784); },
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
  streak: (d, t) => { [659, 880, 1175].forEach((f, i) => tone(d, t + i * 0.06, 0.18, 0.16, 'square', f)); tone(d, t + 0.18, 0.4, 0.12, 'triangle', 1568); },
  levelup:(d, t) => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(d, t + i * 0.07, 0.45, 0.16, 'triangle', f)); noise(d, t + 0.3, 0.6, 0.12, 'highpass', 5000, 3000); },
  pant:   (d, t) => { noise(d, t, 0.25, 0.12, 'bandpass', 900, 600, 2); noise(d, t + 0.35, 0.25, 0.1, 'bandpass', 900, 600, 2); },
};

// Plays a sound. dist/pan: how far and which side of the camera it happened (0 = right here).
export function play(name, vol = 1, pan = 0) {
  if (muted || !ac || ac.state !== 'running' || !SFX[name] || vol * VOL.fx <= 0.01) return;
  SFX[name](out(vol, pan), ac.currentTime + 0.005);
}

// ---- MUSIC: two little loops written as notes and played by the same tone maker. The lobby's tune (A minor, a
// folk-ish melody over Am F C G), and a quieter, quicker version with drums under a match. No files, about 40 s each.
let musicOn = true, want = null, playing = null, timer = 0, nextT = 0, stepN = 0, musicGain = null;
try { musicOn = localStorage.getItem('arena.music') !== '0'; } catch (e) { /* fine */ }
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = n => { const m = /^([A-G])(#?)(\d)$/.exec(n); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] ? 1 : 0); };
const hz = n => 440 * 2 ** ((n - 69) / 12);
// A bar of melody: "E5:3 C5:1 -:2" (a note or - for a rest, and how many eighths it lasts).
const bar = str => { let s = 0; return str.split(' ').map(tok => { const [n, l] = tok.split(':'); const e = { s, n: n === '-' ? null : midi(n), len: +l }; s += +l; return e; }).filter(e => e.n !== null); };
const CHORDS = { Am: [57, 60, 64], F: [53, 57, 60], C: [55, 60, 64], G: [55, 59, 62], E: [56, 59, 64], Dm: [57, 62, 65] };
const ROOT = { Am: 45, F: 41, C: 48, G: 43, E: 40, Dm: 50 };
const TUNE = [
  'E5:3 C5:1 A4:2 B4:1 C5:1', 'D5:3 C5:1 A4:2 F4:2', 'G4:2 C5:2 E5:2 D5:1 C5:1', 'D5:4 B4:2 G4:2',
  'E5:2 A5:2 G5:2 E5:1 D5:1', 'C5:3 D5:1 E5:2 C5:2', 'G4:2 C5:1 D5:1 E5:2 G5:2', 'E5:3 D5:1 B4:2 G#4:2',
].map(bar);
const SONGS = {
  lobby: { bpm: 92, vol: 0.2, prog: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'E', 'Am', 'F', 'C', 'G', 'Dm', 'F', 'C', 'E'], tune: [...TUNE, ...TUNE.map(() => [])], drums: false },
  match: { bpm: 112, vol: 0.09, prog: ['Am', 'Am', 'F', 'F', 'C', 'C', 'G', 'E'], tune: [], drums: true },
};
function stepAt(S, i, t, sp) {
  const b = Math.floor(i / 8) % S.prog.length, s = i % 8, ch = S.prog[b], dest = musicGain;
  const r = ROOT[ch];                                   // bass: a pulse on the root and fifth
  if (s === 0) tone(dest, t, sp * 2.8, 0.5, 'triangle', hz(r));
  if (s === 3) tone(dest, t, sp * 0.9, 0.35, 'triangle', hz(r));
  if (s === 4) tone(dest, t, sp * 1.8, 0.4, 'triangle', hz(r + 7));
  if (s === 6) tone(dest, t, sp * 1.8, 0.35, 'triangle', hz(r + 12));
  const c = CHORDS[ch], tones = [c[0], c[1], c[2], c[0] + 12], pat = [0, 1, 2, 3, 2, 1, 2, 1];   // a plucked arpeggio
  tone(dest, t, sp * 0.9, S.drums ? 0.07 : 0.09, 'square', hz(tones[pat[s]] + 12));
  for (const e of S.tune[b] || []) if (e.s === s) {    // the tune, with a softer echo an octave down
    tone(dest, t, sp * e.len * 0.95, 0.3, 'triangle', hz(e.n), hz(e.n), 0.02);
    tone(dest, t + sp * 0.5, sp * e.len * 0.8, 0.06, 'triangle', hz(e.n - 12), hz(e.n - 12), 0.02);
  }
  if (S.drums) {
    if (s === 0 || s === 4) tone(dest, t, 0.18, 0.7, 'sine', 120, 45);
    if (s === 2 || s === 6) noise(dest, t, 0.12, 0.35, 'bandpass', 1800, 900, 0.8);
    noise(dest, t, 0.04, s % 2 ? 0.08 : 0.14, 'highpass', 7000);
  }
}
function schedule() {
  if (!playing || !ac) return;
  const S = SONGS[playing], sp = 60 / S.bpm / 2;
  if (nextT < ac.currentTime - 0.1) nextT = ac.currentTime + 0.05;   // fell behind (a hidden tab): skip ahead, no burst of notes
  while (nextT < ac.currentTime + 0.3) { stepAt(S, stepN, nextT, sp); nextT += sp; stepN++; }
}
function stopSong() {
  clearInterval(timer); timer = 0; playing = null;
  if (musicGain && ac) { const g = musicGain; g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.25); setTimeout(() => g.disconnect(), 1500); }
  musicGain = null;
}
function startSong() {
  if (playing === want && (timer || !want)) return;
  stopSong();
  if (!want || !musicOn || !ac || ac.state !== 'running') return;
  playing = want;
  musicGain = ac.createGain(); musicGain.gain.value = 0.0001; musicGain.connect(master);
  musicGain.gain.setTargetAtTime(Math.max(0.0001, SONGS[want].vol * VOL.music), ac.currentTime, 0.6);
  nextT = ac.currentTime + 0.15; stepN = 0;
  timer = setInterval(schedule, 60); schedule();
}
// Which tune should play now: 'lobby', 'match' or null for none. Starts once the browser allows sound.
export function setSong(name) { want = name; startSong(); }
export function setMusic(on) { musicOn = on; try { localStorage.setItem('arena.music', on ? '1' : '0'); } catch (e) { /* fine */ } stopSong(); startSong(); }
export const isMusicOn = () => musicOn;
