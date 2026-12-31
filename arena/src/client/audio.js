// SOUND, made from scratch in code (no files). One style throughout, a warm fireside: plucked strings and a wooden
// flute for anything with a tune (music.js, chimes, the win), and wood, stone, steel, earth and fire for the rest.
// Every sound is built from a few materials (knock, stone, steel, thud, air, ...), and no two are quite the same:
// each play is a touch higher or lower than the last. Sounds far from the camera are quieter, duller, and come from
// the left or right. Everything goes through one gentle limiter, so a big fight never crackles.

import { WILD, wildBuffer, keepWild, airReady, airAhead } from './wild.js';
import { ask, helpersNow } from './helpers.js';
import { FOLEY, made, making } from './foley.js';

export const A = { ac: null, master: null, fx: null, music: null, amb: null, room: null, noiseBuf: null };   // the graph (music.js uses it too)
const VOL = { fx: 1, music: 1 };                        // Settings: how loud the effects and the music are (0..1)
let muted = false;                                      // Sound off: the effects and the sounds around you. The music has its own button (music.js)
const fxLoud = () => (muted ? 0 : VOL.fx);
try { muted = localStorage.getItem('arena.muted') === '1'; Object.assign(VOL, JSON.parse(localStorage.getItem('arena.vol') || '{}')); } catch (e) { /* storage may be off */ }
export const volume = k => VOL[k];
export function setVolume(k, v) {
  VOL[k] = Math.max(0, Math.min(1, +v || 0));
  try { localStorage.setItem('arena.vol', JSON.stringify(VOL)); } catch (e) { /* fine */ }
  if (!A.ac) return;
  const g = k === 'music' ? A.music : A.fx;
  g.gain.setTargetAtTime(k === 'music' ? VOL.music : fxLoud(), A.ac.currentTime, 0.05);
  if (k === 'fx') A.amb.gain.setTargetAtTime(fxLoud(), A.ac.currentTime, 0.05);
}
const LOUD = 0.8;

// Everything sound passes through on its way out. (ac: the page's, or one that records: tools/record_music.mjs)
export function wire(ac) {
  A.ac = ac;
  const lim = ac.createDynamicsCompressor();
  lim.threshold.value = -10; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.16;
  A.master = ac.createGain(); A.master.gain.value = LOUD;
  A.master.connect(lim); lim.connect(ac.destination);
  for (const k of ['fx', 'music', 'amb']) { A[k] = ac.createGain(); A[k].gain.value = k === 'music' ? VOL.music : fxLoud(); A[k].connect(A.master); }
  const sr = ac.sampleRate;
  A.noiseBuf = ac.createBuffer(1, sr, sr);
  const d = A.noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  A.place = ''; A.room = ac.createConvolver(); setPlace('camp');
  const wet = ac.createGain(); wet.gain.value = 0.9; A.room.connect(wet); wet.connect(A.master);
}
// WHAT THE PLACE ANSWERS. Everything sends a little of itself here, more from far off. By the fire (the menus) a short, dark echo; in the forest a scatter from the trunks and then a long soft tail; snow swallows nearly
// all of it; in the desert it comes back late, thin, off the rocks. One echo at a time: it costs the same everywhere. (After what BOOM Library recorded outdoors: long tails, few early echoes; and forest studies: trunk by trunk.)
//   secs, how fast it dies away, how bright it begins and ends, [when an echo comes back, how loud] …
const PLACES = { camp: [0.9, 2.6, 0.5, 0.08, []], green: [1.35, 2.9, 0.42, 0.05, Array.from({ length: 11 }, (_, i) => [0.022 + i * 0.0125 + (i * 7 % 5) * 0.003, 5 * 0.84 ** i])], snow: [0.7, 4.2, 0.22, 0.03, [[0.03, 2.4]]], desert: [1.4, 3.6, 0.5, 0.10, [[0.19, 7], [0.31, 4.6], [0.52, 3]]] };
export function setPlace(id) {
  const P = PLACES[id] || PLACES.camp, ac = A.ac; if (!ac || !A.room || A.place === id) return; A.place = id; const [secs, dies, bright, dark, back] = P, sr = ac.sampleRate, n = Math.floor(sr * secs), ir = ac.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const k = i / n; lp += ((Math.random() * 2 - 1) - lp) * (bright + (dark - bright) * k); b[i] = i < sr * 0.012 ? 0 : lp * (1 - k) ** dies; } for (const [at, v] of back) { let q = 0; const s = Math.floor((at + (c ? 0.004 : 0) * (1 + at * 6)) * sr), m = Math.floor(sr * 0.012); for (let i = 0; i < m && s + i < n; i++) { q += ((Math.random() * 2 - 1) - q) * 0.4; b[s + i] += q * v * 0.35 * (1 - i / m); } } }
  A.room.buffer = ir;
}
function ensure() {
  if (A.ac) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  wire(new AC());
  return true;
}
const later = [];                                       // (music.js: what to start once sound is allowed)
export const onSound = fn => later.push(fn);
// Browsers only allow sound after a tap or key press: call this from one.
export function unlockAudio(then) {
  const go = () => { for (const f of later) f(); if (typeof then === 'function') then(); setTimeout(recordAll, 3000); };   // (then: something to play once sound is on; a little later, every sound recorded, in spare moments)
  if (ensure() && A.ac.state === 'suspended') A.ac.resume().then(go, () => {}); else go();
}
// Another tab, or a locked phone: quiet until you're back. (A tab in the background can't keep time, so the music would stutter.)
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (!A.ac || A.recording) return; if (document.hidden) A.ac.suspend().catch(() => {}); else A.ac.resume().catch(() => {}); });
  addEventListener('pointerdown', () => { if (A.ac && !A.recording && A.ac.state !== 'running') A.ac.resume().catch(() => {}); });   // (some phones want a tap first)
}
export const soundOn = () => !!A.ac && (A.ac.state === 'running' || !!A.recording);
export function setMuted(v) { muted = v; try { localStorage.setItem('arena.muted', v ? '1' : '0'); } catch (e) { /* fine */ } if (A.ac) for (const g of [A.fx, A.amb]) g.gain.setTargetAtTime(fxLoud(), A.ac.currentTime, 0.02); }
export const isMuted = () => muted;

// ---- the materials ----
let vary = 1;                                           // this play's pitch, next to the sound as written
const hz = n => 440 * 2 ** ((n - 69) / 12);
export function noise(d, t, dur, vol, type, f0, f1 = f0, q = 1, attack = 0) {
  const ac = A.ac, s = ac.createBufferSource(); s.buffer = A.noiseBuf; s.loop = dur > 0.45;
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
  if (f0 === f1) f.frequency.value = f0 * vary; else { f.frequency.setValueAtTime(f0 * vary, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * vary), t + dur); }
  const g = ac.createGain();
  if (attack) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); } else g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(d);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
export function tone(d, t, dur, vol, type, f0, f1 = f0, attack = 0.004) {
  const ac = A.ac, o = ac.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0 * vary, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * vary), t + dur);
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(d); o.start(t); o.stop(t + dur + 0.02);
}
// Something heavy landing: a low thump that drops in pitch.
const thud = (d, t, vol, f = 110, dur = 0.18) => { tone(d, t, dur, vol, 'sine', f, f * 0.4, 0.002); noise(d, t, dur * 0.4, vol * 0.35, 'lowpass', f * 5, f * 2); };
// Wood struck: two short notes of the plank itself, and the crack of the blow.
const knock = (d, t, vol, f = 420, dur = 0.09) => { tone(d, t, dur, vol * 0.7, 'sine', f, f * 0.9, 0.001); tone(d, t, dur * 0.6, vol * 0.4, 'triangle', f * 2.3, f * 2, 0.001); noise(d, t, 0.03, vol * 0.7, 'bandpass', f * 4, f * 2, 0.8); };
// Stone struck: a hard click, a dull body, grit.
const stone = (d, t, vol, f = 900) => { noise(d, t, 0.02, vol, 'highpass', 2600); tone(d, t, 0.05, vol * 0.45, 'triangle', f * 1.6, f, 0.001); tone(d, t, 0.09, vol * 0.5, 'sine', f * 0.25, f * 0.16, 0.001); noise(d, t + 0.015, 0.09, vol * 0.25, 'bandpass', 3400, 1600, 0.8); };
// Steel: the uneven overtones of a bar of metal, the high ones gone first.
const steel = (d, t, vol, f = 1250, dur = 0.35) => { [[1, 1, 1], [2.76, 0.6, 0.6], [5.4, 0.35, 0.35], [8.9, 0.15, 0.2]].forEach(([k, v, l]) => { if (f * k < 12000) tone(d, t, dur * l, vol * v * 0.45, 'sine', f * k, f * k * 0.995, 0.001); }); noise(d, t, 0.02, vol * 0.4, 'highpass', 4000); };
// A plate of armor struck: a hard clank that's over at once. Its notes sit close and clash (a bell's are far apart, and ring), the body of
// whoever wears it stops them, and the straps rattle after.
const plate = (d, t, vol, k = 1) => {
  noise(d, t, 0.012, vol * 0.8, 'highpass', 3200); noise(d, t, 0.055, vol * 0.9, 'bandpass', 2300 * k, 1500 * k, 1.6);
  for (const [f, v, l] of [[412, 0.5, 0.075], [587, 0.42, 0.065], [743, 0.4, 0.06], [1130, 0.3, 0.05], [1610, 0.26, 0.045], [2370, 0.18, 0.035]]) tone(d, t, l, vol * v * 0.5, 'square', f * k, f * k * 0.93, 0.001);
  noise(d, t + 0.05, 0.02, vol * 0.22, 'bandpass', 3100 * k, 2500 * k, 3); noise(d, t + 0.085, 0.018, vol * 0.14, 'bandpass', 2700 * k, 2200 * k, 3);
};
// Air: a blade or a body going past.
const air = (d, t, vol, f0, f1, dur, q = 1.1) => noise(d, t, dur, vol, 'bandpass', f0, f1, q, dur * 0.3);
// Bits falling after something breaks.
const bits = (d, t, vol, n, f, gap = 0.05) => { for (let i = 0; i < n; i++) { const at = t + i * gap * (0.6 + Math.random() * 0.9), v = vol * (1 - i / (n + 1)); tone(d, at, 0.04, v, 'triangle', f * (0.7 + Math.random() * 0.8), f * 0.5, 0.001); noise(d, at, 0.025, v * 0.6, 'bandpass', f * 3, f * 2, 1); } };
// Flames catching or gusting.
const flame = (d, t, vol, dur) => { noise(d, t, dur, vol, 'bandpass', 350, 1300, 0.5, dur * 0.25); noise(d, t, dur * 0.8, vol * 0.5, 'lowpass', 300, 120, 0.7, dur * 0.1); };

// The Golem's: a great weight coming down (with enough above 200 Hz for a phone to play it), stone grinding on stone, and
// its crystal: glass, a pure cold ring with a slow beat in it.
const boom = (d, t, vol, f, dur) => { thud(d, t, vol * 0.72, f, dur); tone(d, t, dur * 0.6, vol * 0.7, 'triangle', f * 5.2, f * 2.2, 0.002); tone(d, t, dur * 0.3, vol * 0.3, 'square', f * 3.1, f * 1.4, 0.002); };
const grind = (d, t, vol, dur, f0, f1) => { const n = Math.max(2, Math.round(dur / 0.055)); for (let i = 0; i < n; i++) { const k = i / n, f = f0 + (f1 - f0) * k; noise(d, t + dur * k + Math.random() * 0.02, 0.05 + Math.random() * 0.05, vol * (0.55 + 0.45 * Math.random()), 'bandpass', f * (1.6 + Math.random()), f * 1.4, 2.2, 0.012); } noise(d, t, dur, vol * 0.5, 'lowpass', f0 * 1.6, f1 * 1.6, 0.8, dur * 0.3); };
const glass = (d, t, vol, n, dur) => { const f = hz(n); for (const [k, v, l] of [[1, 1, 1], [1.006, 0.7, 0.9], [2.32, 0.45, 0.6], [4.25, 0.25, 0.35]]) if (f * k < 12000) tone(d, t, dur * l, vol * v * 0.55, 'sine', f * k, f * k * 0.998, 0.003); };

// A plucked string, worked out sample by sample (a burst of noise going round and round a loop, a little duller each
// time: Karplus and Strong's trick), once per note, then kept.
const STRINGS = new Map();
export function string(n, kind = 'lute') {
  const key = kind + n;
  let b = STRINGS.get(key);
  if (b) return b;                                      // (a buffer plays in any context: kept for the page's and for recordings)
  const sr = 22050, f = hz(n), N = Math.max(8, Math.round(sr / f - 0.5)), bass = kind === 'bass', dur = bass ? 1.8 : kind === 'mute' ? 0.35 : 2.2, len = Math.floor(sr * dur);
  const buf = A.ac.createBuffer(1, len, sr), y = buf.getChannelData(0);
  const damp = kind === 'mute' ? 0.93 : bass ? 0.992 : 0.996, S = Math.min(0.5, 0.5 * Math.sqrt(330 / f)), soft = bass ? 0.25 : 0.55;
  let lp = 0; const pick = new Float32Array(N);
  for (let i = 0; i < N; i++) { lp += ((Math.random() * 2 - 1) - lp) * soft; pick[i] = lp; }
  let m = 0; for (const v of pick) m += v; m /= N;
  const at = Math.max(1, Math.floor(N * 0.18));         // (where on the string it's plucked)
  for (let i = 0; i < len; i++) y[i] = i < N ? (pick[i] - m) - (pick[(i + N - at) % N] - m) * 0.6 : damp * ((1 - S) * y[i - N] + S * (i > N ? y[i - N - 1] : 0));
  let peak = 0; for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(y[i]));
  let end = len; while (end > sr * 0.2 && Math.abs(y[end - 1]) < peak * 0.006) end--;            // (no longer than it can be heard)
  const kept = A.ac.createBuffer(1, end, sr), k = kept.getChannelData(0);
  for (let i = 0; i < end; i++) k[i] = (y[i] / (peak || 1)) * Math.min(1, (end - i) / (sr * 0.1));
  b = { ac: A.ac, buf: kept, rate: f / (sr / (N + S)) };
  STRINGS.set(key, b);
  return b;
}
export function pluck(d, t, n, vol, kind = 'lute', dur = 0) {
  const ac = A.ac, st = string(n, kind), s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = st.buf; s.playbackRate.value = st.rate; g.gain.setValueAtTime(vol, t);
  if (dur) g.gain.setTargetAtTime(0.0001, t + dur, 0.06);
  s.connect(g); g.connect(d); s.start(t); if (dur) s.stop(t + dur + 0.4);
}
// The music's drums and shaker, worked out once and kept.
const HITS = new Map();
export function hit(d, t, kind, vol) {
  let b = HITS.get(kind);
  if (!b) {
    const sr = 22050, [dur, f0, f1, tone1, grit, hp] = { low: [0.3, 92, 50, 1, 0.3, 0], mid: [0.24, 125, 72, 1, 0.35, 0], high: [0.16, 165, 110, 0.9, 0.5, 0], big: [0.6, 64, 38, 1, 0.25, 0], shake: [0.07, 1, 1, 0, 1, 1] }[kind];
    const n = Math.floor(sr * dur), buf = A.ac.createBuffer(1, n, sr), y = buf.getChannelData(0);
    let ph = 0, lp = 0;
    for (let i = 0; i < n; i++) {
      const k = i / n, w = Math.random() * 2 - 1; ph += (2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-k * 7))) / sr; lp += (w - lp) * (hp ? 0.7 : 0.18);
      const g = hp ? w - lp : lp; y[i] = Math.sin(ph) * tone1 * Math.exp(-k * 5.5) + g * grit * (hp ? Math.sin(Math.PI * Math.min(1, k * 1.3)) ** 2 : Math.exp(-k * 38) * 2);
      y[i] *= Math.min(1, (n - i) / 200);
    }
    HITS.set(kind, b = { ac: A.ac, buf });
  }
  const s = A.ac.createBufferSource(), g = A.ac.createGain(); s.buffer = b.buf; g.gain.value = vol; s.connect(g); g.connect(d); s.start(t);
}
// A wooden flute: a soft, slightly breathy note that starts to waver when it's held.
export function flute(d, t, n, dur, vol) {
  const ac = A.ac, f = hz(n), g = ac.createGain(), lp = ac.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = Math.min(6000, f * 3.2);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.07, dur * 0.3));
  g.gain.setTargetAtTime(vol * 0.75, t + 0.1, 0.2); g.gain.setTargetAtTime(0.0001, t + Math.max(0.05, dur - 0.05), 0.05);
  const wav = ac.createOscillator(), wg = ac.createGain(); wav.frequency.value = 4.8; wg.gain.setValueAtTime(0, t); wg.gain.linearRampToValueAtTime(dur > 0.45 ? 14 : 3, t + Math.min(dur, 0.6)); wav.connect(wg);
  for (const [k, v, type] of [[1, 1, 'triangle'], [2, 0.16, 'sine']]) { const o = ac.createOscillator(), og = ac.createGain(); o.type = type; o.frequency.value = f * k; og.gain.value = v; wg.connect(o.detune); o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.35); }
  lp.connect(g); g.connect(d); wav.start(t); wav.stop(t + dur + 0.35);
  const v0 = vary; vary = 1; noise(g, t, Math.max(0.08, dur * 0.8), 0.1, 'bandpass', f * 2, f * 2, 3, 0.03); vary = v0;
}
const chime = (d, t, notes, gap, vol) => notes.forEach((n, i) => pluck(d, t + i * gap, n, vol));
const swell = (d, t, dur, n) => { tone(d, t, dur, 0.26, 'triangle', 92, 300 + n * 90, dur * 0.75); tone(d, t, dur, 0.12, 'sine', 184, 600 + n * 180, dur * 0.8); noise(d, t, dur, 0.34, 'bandpass', 350, 2600 + n * 600, 0.9, dur * 0.9); const k = Math.round(dur / 0.1); for (let i = 1; i < k; i++) knock(d, t + dur * (1 - (1 - i / k) ** 1.4), 0.16 + 0.42 * (i / k), 190 + i * 14, 0.05); for (let i = 0; i < n; i++) { chime(d, t + i * 0.32 + 0.01, [[69, 73, 76, 81, 88][i]], 0, 0.36 + i * 0.05); glass(d, t + i * 0.32 + 0.01, 0.08 + i * 0.03, [69, 73, 76, 81, 88][i] + 12, 0.35); } };

// ---- every sound in the game ----  (d: where it goes; t: when. Blows, footsteps, the bow, wood and stone giving way: foley.js, added below)
const SFX = {
  // fighting
  thrust: (d, t) => { air(d, t, 0.9, 1400, 3000, 0.12, 1.4); },
  reap:   (d, t) => { air(d, t, 0.85, 500, 2400, 0.24, 1.1); },                                                              // the scythe: one long sweep
  smash:  (d, t) => { thud(d, t, 0.9, 85, 0.2); plate(d, t, 0.35, 0.7); noise(d, t, 0.12, 0.4, 'lowpass', 900, 200); },       // the mace landing
  whoosh: (d, t) => { air(d, t, 1, 220, 1500, 0.34, 0.7); air(d, t + 0.05, 0.5, 700, 2600, 0.2, 1); tone(d, t, 0.3, 0.2, 'sine', 80, 45, 0.08); },   // a charged mace coming round
  charged: (d, t) => { plate(d, t, 0.22, 1.3); tone(d, t, 0.14, 0.1, 'triangle', 330, 440); },                                 // a mace all the way up
  draw:   (d, t) => { for (let i = 0; i < 5; i++) noise(d, t + i * 0.055, 0.035, 0.4 + i * 0.08, 'bandpass', 700 + i * 110, 600, 6); },
  dash:   (d, t) => air(d, t, 0.4, 900, 2400, 0.16, 0.9),
  dodge:  (d, t) => { air(d, t, 0.4, 2600, 5200, 0.12, 1.2); pluck(d, t, 88, 0.12, 'mute'); },
  roll:   (d, t) => { noise(d, t, 0.24, 0.35, 'lowpass', 500, 180, 0.7, 0.04); noise(d, t + 0.07, 0.14, 0.16, 'bandpass', 1700, 700, 0.7, 0.03); thud(d, t + 0.13, 0.22, 90, 0.1); },
  pant:   (d, t) => { noise(d, t, 0.26, 0.4, 'bandpass', 1000, 700, 1.6, 0.08); noise(d, t + 0.38, 0.28, 0.32, 'bandpass', 800, 600, 1.6, 0.08); },
  cannon: (d, t) => { thud(d, t, 0.8, 95, 0.4); noise(d, t, 0.45, 0.4, 'lowpass', 700, 90); },              // someone falls
  // feet
  stepWater: (d, t) => { noise(d, t, 0.14, 0.32, 'bandpass', 900, 2000, 1.4, 0.02); tone(d, t + 0.03, 0.07, 0.07, 'sine', 500, 900); },
  // the land
  creak:  (d, t) => { for (let i = 0; i < 9; i++) { const at = t + i * 0.055 * (1.25 - i * 0.05); tone(d, at, 0.05, 0.07 + i * 0.012, 'sawtooth', 105 + i * 11, 95 + i * 10, 0.004); noise(d, at, 0.03, 0.1, 'bandpass', 700 + i * 60, 600, 5); } },
  // building and breaking
  fireHit:  (d, t) => { flame(d, t, 0.4, 0.28); thud(d, t, 0.45, 100, 0.14); noise(d, t, 0.03, 0.4, 'highpass', 3000); },   // a Hearth struck
  ignite: (d, t) => { flame(d, t, 0.8, 0.7); bits(d, t + 0.05, 0.12, 4, 1500, 0.09); steel(d, t, 0.12, 2600, 0.12); },
  crackle:(d, t) => { bits(d, t, 0.14, 3, 1500, 0.04); },
  // a turret: a Golem comes near and it wakes, stone turning on stone under a rising fire and its crystals lighting; its fire drawn in, humming in the crystals; let go, a cough of flame and the rush of it leaving; and the burst, with stones thrown about
  turretWake: (d, t) => { grind(d, t, 0.32, 0.5, 240, 460); flame(d, t + 0.1, 0.5, 0.8); tone(d, t + 0.05, 0.7, 0.2, 'triangle', 147, 440, 0.45); [69, 76, 81].forEach((n, i) => glass(d, t + 0.28 + i * 0.1, 0.13, n, 0.8)); },
  turretCharge: (d, t) => { noise(d, t, 0.55, 0.4, 'bandpass', 300, 1900, 0.9, 0.45); tone(d, t, 0.55, 0.2, 'triangle', 110, 290, 0.4); glass(d, t + 0.2, 0.1, 84, 0.4); },
  turretShot: (d, t) => { boom(d, t, 0.95, 74, 0.38); noise(d, t, 0.05, 0.5, 'highpass', 2600); flame(d, t, 0.85, 0.6); air(d, t + 0.03, 0.6, 420, 3000, 0.5); stone(d, t + 0.02, 0.35, 420); glass(d, t, 0.14, 79, 0.5); },
  turretHit: (d, t) => { boom(d, t, 1, 62, 0.6); noise(d, t, 0.04, 0.5, 'highpass', 2400); noise(d, t, 0.55, 0.5, 'lowpass', 2800, 130); flame(d, t + 0.03, 0.8, 0.8); stone(d, t + 0.01, 0.7, 520); stone(d, t + 0.07, 0.45, 700); bits(d, t + 0.14, 0.32, 9, 420, 0.06); glass(d, t + 0.02, 0.12, 74, 0.7); },
  blast:  (d, t) => { thud(d, t, 1, 80, 0.45); flame(d, t, 0.9, 0.6); noise(d, t, 0.4, 0.5, 'lowpass', 1600, 150); },
  hearthDown: (d, t) => { flame(d, t, 0.6, 0.5); noise(d, t + 0.2, 1.5, 0.35, 'highpass', 5200, 1800, 0.5, 0.05); thud(d, t, 0.9, 75, 0.6); [57, 53, 52, 45].forEach((n, i) => pluck(d, t + 0.25 + i * 0.24, n, 0.5, 'bass')); },
  hearthUp: (d, t) => { flame(d, t, 0.6, 0.8); chime(d, t + 0.1, [57, 64, 69, 73, 76], 0.09, 0.32); },
  // the Golem
// (each one the same three things: its weight, stone grinding on stone, and the crystal's cold ring. A phone's speaker plays
  // nothing under about 200 Hz, so the weight has a body above that too: see boom)
  golemRaise: (d, t) => { grind(d, t, 0.5, 0.42, 260, 520); tone(d, t, 0.5, 0.26, 'triangle', 62, 150, 0.3); air(d, t + 0.2, 0.4, 240, 900, 0.34, 0.8); },   // its fists going up: heard before they land
  mechUp: (d, t) => {                                      // stones roll together, and the crystal lights
    grind(d, t, 0.45, 1.15, 220, 420); noise(d, t, 1.3, 0.35, 'lowpass', 240, 800, 0.7, 0.9);
    [0.12, 0.36, 0.56, 0.72, 0.85, 0.96].forEach((at, i) => { stone(d, t + at, 0.3 + i * 0.07, 340 + i * 50); thud(d, t + at, 0.25 + i * 0.08, 90, 0.12); });
    [62, 69, 74, 81].forEach((n, i) => glass(d, t + 0.75 + i * 0.09, 0.16, n, 1.1));
    boom(d, t + 1.15, 0.9, 56, 0.5); stone(d, t + 1.16, 0.6, 420);
  },
  mechIn: (d, t) => {                                      // someone climbs in: a scrape and a clunk, its fire catches, and it roars
    noise(d, t, 0.12, 0.3, 'bandpass', 700, 1400, 0.8); stone(d, t + 0.2, 0.55, 520); thud(d, t + 0.2, 0.4, 110, 0.12); glass(d, t + 0.26, 0.2, 74, 0.8); glass(d, t + 0.32, 0.16, 81, 0.9);
    boom(d, t + 0.4, 1, 56, 0.7); flame(d, t + 0.4, 0.9, 1.1); horn(d, t + 0.43, 33, 1.3, 0.3); horn(d, t + 0.45, 40, 1.15, 0.13);
  },
  crystal: (d, t) => { noise(d, t, 0.03, 0.8, 'highpass', 3600); glass(d, t, 0.42, 86, 0.65); glass(d, t + 0.02, 0.26, 93, 0.45); bits(d, t + 0.05, 0.2, 5, 2600, 0.045); thud(d, t, 0.5, 150, 0.14); },   // and its crystal: this is the place
  mechDown: (d, t) => {                                    // the crystal bursts, the light runs out of it, and it comes down in pieces
    noise(d, t, 0.05, 0.7, 'highpass', 3000); [93, 88, 81, 74].forEach((n, i) => glass(d, t + i * 0.05, 0.22, n, 0.9)); bits(d, t + 0.05, 0.3, 9, 2500, 0.05);
    tone(d, t + 0.05, 0.9, 0.3, 'triangle', 330, 48, 0.02); flame(d, t + 0.1, 0.5, 0.7);
    [[0.3, 0.6, 85], [0.52, 0.75, 72], [0.8, 1, 50]].forEach(([at, v, f]) => { boom(d, t + at, v, f, at > 0.7 ? 0.8 : 0.3); stone(d, t + at, v * 0.7, 420); });
    noise(d, t + 0.3, 1.4, 0.5, 'lowpass', 1500, 100, 0.7, 0.4); bits(d, t + 0.85, 0.4, 14, 420, 0.07);
  },
  ember:  (d, t) => { flame(d, t, 0.45, 0.35); thud(d, t, 0.3, 120, 0.12); air(d, t + 0.03, 0.35, 500, 1500, 0.3); },
  // a crate: two knocks, the lid going, and what was in it (a Legendary gets a fanfare)
  crateKnock1: (d, t) => { knock(d, t, 0.8, 210, 0.12); bits(d, t + 0.05, 0.2, 3, 420, 0.04); steel(d, t, 0.1, 900, 0.15); },
  crateKnock2: (d, t) => { knock(d, t, 1, 180, 0.14); knock(d, t + 0.07, 0.6, 260, 0.1); bits(d, t + 0.06, 0.28, 5, 460, 0.04); glass(d, t + 0.05, 0.14, 84, 0.5); },
  crateKnock3: (d, t) => { knock(d, t, 1, 150, 0.16); boom(d, t, 0.4, 90, 0.2); bits(d, t + 0.05, 0.3, 6, 500, 0.04); },
  // it hums louder and higher till it goes (CHARGE in crates.js), with a note each time its light climbs a colour (CLIMB)
  crateCharge1: (d, t) => swell(d, t, 0.7, 1), crateCharge2: (d, t) => swell(d, t, 1.02, 2), crateCharge3: (d, t) => swell(d, t, 1.36, 3), crateCharge4: (d, t) => swell(d, t, 1.74, 4), crateCharge5: (d, t) => swell(d, t, 2.3, 5),
  crateName: (d, t) => { thud(d, t, 0.6, 130, 0.16); steel(d, t, 0.12, 1500, 0.4); },
  crateOpen: (d, t) => { boom(d, t, 0.66, 84, 0.35); knock(d, t, 0.75, 160, 0.16); noise(d, t, 0.4, 0.4, 'bandpass', 900, 3200, 0.7, 0.05); bits(d, t + 0.08, 0.3, 9, 480, 0.05); steel(d, t + 0.05, 0.25, 780, 0.5); },
  reveal1: (d, t) => { chime(d, t, [64, 69, 73], 0.07, 0.34); },
  reveal2: (d, t) => { chime(d, t, [64, 69, 73, 76, 81], 0.07, 0.36); flute(d, t + 0.3, 81, 0.5, 0.13); },
reveal3: (d, t) => { chime(d, t, [61, 64, 69, 73, 76, 81], 0.06, 0.38); flute(d, t + 0.3, 81, 0.2, 0.14); flute(d, t + 0.48, 85, 0.6, 0.15); glass(d, t + 0.35, 0.16, 93, 0.8); },
  reveal4: (d, t) => { chime(d, t, [57, 64, 69, 73, 76, 81, 85], 0.07, 0.38); horn(d, t + 0.1, 57, 0.8, 0.14); flute(d, t + 0.45, 81, 0.25, 0.15); flute(d, t + 0.68, 85, 0.9, 0.16); glass(d, t + 0.5, 0.2, 93, 1); thud(d, t, 0.5, 80, 0.3); },
  reveal5: (d, t) => { boom(d, t, 0.55, 62, 0.6); [[57, 0, 0.3], [57, 0.32, 0.14], [64, 0.48, 0.3], [69, 0.8, 1.2]].forEach(([n, a, l]) => { horn(d, t + a, n, l, 0.15); horn(d, t + a, n - 12, l, 0.1); }); chime(d, t, [57, 64, 69, 73, 76, 81, 85, 88, 93], 0.055, 0.34); chime(d, t + 0.82, [69, 73, 76, 81, 85, 88, 93], 0.05, 0.34); flute(d, t + 0.8, 81, 0.22, 0.14); flute(d, t + 1.02, 85, 0.22, 0.14); flute(d, t + 1.24, 88, 0.9, 0.16); for (let i = 0; i < 6; i++) glass(d, t + 0.9 + i * 0.12, 0.13, 88 + [0, 5, 9, 12, 5, 9][i], 0.7); },
  // the spells: each its own (Fireball in three: gathering, let go, going off)
  fireGather: (d, t) => { noise(d, t, 0.3, 0.55, 'bandpass', 320, 3000, 0.9, 0.26); tone(d, t, 0.28, 0.26, 'triangle', 110, 420, 0.22); bits(d, t + 0.05, 0.12, 4, 1500, 0.05); },
  fireLaunch: (d, t) => { thud(d, t, 0.8, 130, 0.2); flame(d, t, 0.9, 0.55); air(d, t, 0.8, 2600, 500, 0.4, 0.7); tone(d, t, 0.22, 0.22, 'sawtooth', 300, 90, 0.004); },
  fireBurst: (d, t) => { noise(d, t, 0.03, 1, 'highpass', 1800); boom(d, t, 1, 66, 0.6); thud(d, t + 0.05, 0.7, 105, 0.35); noise(d, t, 0.8, 0.8, 'lowpass', 3600, 120); flame(d, t + 0.08, 0.8, 0.9); for (const [at, f, v] of [[0.12, 120, 0.45], [0.19, 150, 0.36], [0.27, 135, 0.28]]) { thud(d, t + at, v, f, 0.16); noise(d, t + at, 0.12, v * 0.7, 'lowpass', 2200, 300); } bits(d, t + 0.3, 0.16, 7, 500, 0.06); },
  mending: (d, t) => { chime(d, t, [64, 69, 73, 76, 81], 0.06, 0.26); flute(d, t + 0.1, 76, 0.5, 0.12); flute(d, t + 0.28, 81, 0.7, 0.12); noise(d, t, 0.7, 0.12, 'bandpass', 1200, 4200, 1.5, 0.35); },
  wardUp: (d, t) => { tone(d, t, 0.16, 0.3, 'triangle', 180, 520, 0.12); steel(d, t + 0.15, 0.5, 620, 0.7); glass(d, t + 0.15, 0.35, 76, 0.9); thud(d, t + 0.15, 0.6, 140, 0.2); },
  frostNova: (d, t) => { air(d, t, 0.7, 900, 5200, 0.22, 0.8); for (let i = 0; i < 7; i++) { const at = t + 0.03 + i * 0.028; noise(d, at, 0.03, 0.55 - i * 0.05, 'highpass', 2600 + i * 250); glass(d, at, 0.24 - i * 0.02, 88 + ((i * 5) % 12), 0.5); } thud(d, t + 0.02, 0.6, 150, 0.2); noise(d, t + 0.2, 0.6, 0.18, 'highpass', 4200); },
  blinkAway: (d, t) => { boom(d, t + 0.13, 0.8, 92, 0.35); noise(d, t + 0.13, 0.3, 0.45, 'lowpass', 2600, 200); tone(d, t, 0.12, 0.35, 'sine', 300, 1700, 0.01); air(d, t, 0.8, 700, 6000, 0.12, 1.2); thud(d, t + 0.12, 0.5, 190, 0.12); tone(d, t + 0.13, 0.2, 0.26, 'triangle', 1500, 320, 0.004); glass(d, t + 0.14, 0.18, 86, 0.5); },
  golemCharge: (d, t) => { noise(d, t, 0.42, 0.5, 'bandpass', 260, 2400, 0.8, 0.36); tone(d, t, 0.42, 0.3, 'triangle', 70, 210, 0.3); flame(d, t + 0.05, 0.4, 0.45); glass(d, t + 0.12, 0.12, 81, 0.4); },   // its fire blast: drawn in,
  golemFire: (d, t) => { boom(d, t, 1, 72, 0.4); flame(d, t, 0.9, 0.7); noise(d, t, 0.5, 0.6, 'lowpass', 2600, 180); stone(d, t + 0.02, 0.35, 480); },                                                      // let go,
  golemBlast: (d, t) => { boom(d, t, 1, 52, 0.8); thud(d, t + 0.05, 0.7, 88, 0.4); flame(d, t, 1, 1.1); noise(d, t, 0.9, 0.7, 'lowpass', 2000, 90); bits(d, t + 0.14, 0.4, 9, 460, 0.055); },            // and landing
  // shipments
  launch: (d, t) => { pluck(d, t, 33, 0.9, 'mute'); knock(d, t + 0.02, 0.5, 190, 0.12); air(d, t + 0.05, 0.4, 500, 1500, 0.3); },
  whistle:(d, t) => { tone(d, t, 1.2, 0.07, 'sine', 1700, 520, 0.2); noise(d, t, 1.2, 0.14, 'bandpass', 2000, 700, 2.5, 0.4); },
  land:   (d, t) => { thud(d, t, 1, 90, 0.35); knock(d, t, 0.6, 150, 0.16); noise(d, t, 0.4, 0.4, 'lowpass', 1200, 150); bits(d, t + 0.09, 0.2, 3, 420, 0.06); },
  crate:  (d, t) => { knock(d, t, 0.6, 220, 0.12); knock(d, t + 0.08, 0.4, 300, 0.09); chime(d, t + 0.1, [69, 73, 76, 81], 0.07, 0.3); },
  chest:  (d, t) => { knock(d, t, 0.45, 260, 0.1); for (let i = 0; i < 4; i++) tone(d, t + 0.05 + i * 0.035, 0.03, 0.05, 'sawtooth', 190 + i * 30); chime(d, t + 0.16, [76, 81, 85], 0.07, 0.3); },
  // you
  pickup: (d, t) => { chime(d, t, [76, 81], 0.055, 0.26); },
  coins:  (d, t) => { steel(d, t, 0.2, 2900, 0.2); steel(d, t + 0.06, 0.2, 3500, 0.3); },
  favor:  (d, t) => { chime(d, t, [81, 85], 0.06, 0.25); },
  heal:   (d, t) => { flute(d, t, 76, 0.16, 0.13); flute(d, t + 0.13, 81, 0.3, 0.13); chime(d, t, [57, 64], 0.06, 0.2); },
  // the mortar, like artillery: a deep cough and the rush of the shell leaving; the whistle of it coming down; and the burst, a boom that rolls on, with earth raining down
  mortar: (d, t) => { boom(d, t, 1, 66, 0.4); noise(d, t, 0.3, 0.55, 'lowpass', 1800, 140); thud(d, t, 0.5, 74, 0.22); steel(d, t + 0.02, 0.14, 420, 0.3); air(d, t + 0.02, 0.5, 500, 2600, 0.42); },
  gunOn:  (d, t) => { knock(d, t, 0.4, 230, 0.09); grind(d, t + 0.06, 0.3, 0.24, 300, 420); stone(d, t + 0.28, 0.35, 420); steel(d, t + 0.32, 0.2, 520, 0.25); },   // someone gets on it: the cradle turns, a shell drops in
  mortarFall: (d, t) => { tone(d, t, 0.44, 0.2, 'sine', 2100, 620, 0.08); tone(d, t, 0.44, 0.09, 'triangle', 2130, 640, 0.1); air(d, t, 0.22, 3000, 900, 0.44); },
  mortarHit: (d, t) => { boom(d, t, 1, 58, 0.6); thud(d, t + 0.03, 0.6, 96, 0.3); noise(d, t, 0.6, 0.65, 'lowpass', 3200, 110); noise(d, t + 0.12, 0.9, 0.22, 'lowpass', 700, 60); flame(d, t + 0.04, 0.3, 0.5); stone(d, t + 0.26, 0.22, 380); stone(d, t + 0.4, 0.15, 520); },
  spell:  (d, t) => { noise(d, t, 0.5, 0.12, 'bandpass', 1500, 5200, 2, 0.12); chime(d, t, [69, 76, 80, 83], 0.05, 0.24); },
  respawn:(d, t) => { flame(d, t, 0.35, 0.5); chime(d, t + 0.05, [57, 61, 64, 69], 0.08, 0.28); },
  streak: (d, t) => { chime(d, t, [69, 73, 76, 81], 0.06, 0.34); flute(d, t + 0.2, 81, 0.35, 0.12); },
  levelup:(d, t) => { chime(d, t, [57, 64, 69, 73, 76, 81], 0.07, 0.36); flute(d, t + 0.35, 76, 0.18, 0.15); flute(d, t + 0.53, 81, 0.6, 0.16); },
  count:  (d, t) => { knock(d, t, 0.5, 520, 0.07); pluck(d, t, 57, 0.3); },
  start:  (d, t) => { horn(d, t, 45, 0.5, 0.2); horn(d, t + 0.38, 52, 1.1, 0.24); thud(d, t, 0.6, 75, 0.3); thud(d, t + 0.38, 0.8, 70, 0.4); },
  fog:    (d, t) => { horn(d, t, 41, 1, 0.22); },
  feast:  (d, t) => { chime(d, t, [57, 61, 64, 69], 0.12, 0.35); },
  win:    (d, t) => { [[69, 0], [73, 0.16], [76, 0.32], [81, 0.48], [76, 0.72], [81, 0.88]].forEach(([n, at], i) => { flute(d, t + at, n, i === 5 ? 1.2 : 0.2, 0.18); pluck(d, t + at, n - 12, 0.4); }); [45, 52, 57, 61, 64].forEach((n, i) => pluck(d, t + 0.88 + i * 0.03, n, 0.4)); thud(d, t, 0.5, 80, 0.3); thud(d, t + 0.88, 0.7, 75, 0.4); },
  lose:   (d, t) => { [[72, 0], [71, 0.28], [69, 0.56], [64, 0.9]].forEach(([n, at], i) => flute(d, t + at, n, i === 3 ? 1.2 : 0.28, 0.15)); [45, 52, 57, 60].forEach((n, i) => pluck(d, t + 0.9 + i * 0.05, n, 0.35)); },
  // the end of a match (menus.js plays them in time with what you see): each line of what you earned is set down like a chip of wood, the bar climbs in little plucks that rise with it, and one you lose
  // falls, lower and duller. All soft: you hear them after every match. (Connor, 29 Dec: "it has a ticking sound for going up and a ticking sound for going down ... make it more alive")
  resWin:   (d, t) => { flame(d, t, 0.34, 0.9); air(d, t, 0.14, 500, 2400, 0.5, 0.7); chime(d, t + 0.06, [57, 64, 69, 73, 76], 0.055, 0.19); },          // the fire flares up
  resLose:  (d, t) => { noise(d, t, 0.9, 0.17, 'bandpass', 5200, 1500, 0.6, 0.05); thud(d, t, 0.4, 82, 0.3); pluck(d, t + 0.1, 45, 0.26, 'mute'); },          // water on embers
  resOpen:  (d, t) => { thud(d, t, 0.36, 110, 0.16); air(d, t + 0.02, 0.14, 700, 1800, 0.22, 0.8); },
  // one drop into a puddle: the small splash, then the bubble under it singing upward (main.js says from where, and how deep a puddle)
  drip:     (d, t) => { noise(d, t, 0.012, 0.16, 'highpass', 2600); tone(d, t + 0.006, 0.075, 0.30, 'sine', 620, 1050, 0.003); tone(d, t + 0.010, 0.040, 0.08, 'sine', 1900, 2700, 0.002); },
  drip2:    (d, t) => { noise(d, t, 0.018, 0.13, 'bandpass', 1800, 900, 0.8); tone(d, t + 0.008, 0.110, 0.30, 'sine', 380, 640, 0.004); },
  statIn:   (d, t) => { knock(d, t, 0.13, 760, 0.03); },
  lineIn:   (d, t) => { knock(d, t, 0.22, 430, 0.05); pluck(d, t + 0.004, 69, 0.13, 'mute'); },
  lineGold: (d, t) => { knock(d, t, 0.22, 520, 0.05); pluck(d, t + 0.004, 76, 0.2); pluck(d, t + 0.05, 81, 0.17); },
  lineBad:  (d, t) => { knock(d, t, 0.28, 170, 0.08); pluck(d, t + 0.004, 52, 0.2, 'mute'); },
  sumUp:    (d, t) => { thud(d, t, 0.34, 135, 0.13); knock(d, t, 0.3, 300, 0.07); chime(d, t + 0.015, [57, 64, 69], 0.025, 0.2); },
  sumDown:  (d, t) => { thud(d, t, 0.38, 92, 0.18); pluck(d, t + 0.02, 57, 0.2); pluck(d, t + 0.13, 52, 0.22); },
  xpUp:     (d, t) => { knock(d, t, 0.13, 1150, 0.02); pluck(d, t, 74, 0.15, 'mute'); },
  xpDown:   (d, t) => { knock(d, t, 0.2, 260, 0.04); pluck(d, t, 55, 0.16, 'mute'); },
  xpFull:   (d, t) => { chime(d, t, [76, 81], 0.07, 0.2); },
  xpRest:   (d, t) => { thud(d, t, 0.3, 78, 0.2); pluck(d, t + 0.01, 45, 0.2, 'mute'); },
  levelDown: (d, t) => { thud(d, t, 0.36, 96, 0.2); pluck(d, t + 0.02, 64, 0.22); pluck(d, t + 0.16, 60, 0.22); pluck(d, t + 0.32, 57, 0.24); },
  prize:    (d, t) => { air(d, t, 0.12, 1800, 5200, 0.3, 0.8); chime(d, t + 0.02, [69, 76, 81, 85], 0.055, 0.22); },
  crateSet: (d, t) => { thud(d, t, 0.55, 105, 0.17); knock(d, t, 0.4, 230, 0.09); knock(d, t + 0.075, 0.2, 300, 0.05); },
  // menus and chat
  click:  (d, t) => { knock(d, t, 0.3, 560, 0.05); },
  // (all of them wood and string, like the rest of the camp: a tap under the pointer; a choice; a page turned and a note up; back, a note down; cloth pulled on; and off you go)
  menuOver: (d, t) => { knock(d, t, 0.1, 880, 0.025); },
  menuTick: (d, t) => { knock(d, t, 0.34, 470, 0.06); pluck(d, t + 0.004, 76, 0.1, 'mute'); },
  menuOpen: (d, t) => { knock(d, t, 0.32, 250, 0.08); air(d, t + 0.01, 0.16, 900, 2600, 0.16, 0.8); pluck(d, t + 0.02, 69, 0.2); pluck(d, t + 0.09, 76, 0.17); },
  menuBack: (d, t) => { knock(d, t, 0.32, 210, 0.08); air(d, t, 0.13, 2300, 800, 0.15, 0.8); pluck(d, t + 0.02, 69, 0.17, 'mute'); pluck(d, t + 0.08, 64, 0.18); },
  menuWear: (d, t) => { noise(d, t, 0.09, 0.2, 'bandpass', 1500, 3200, 0.7, 0.02); noise(d, t + 0.09, 0.1, 0.15, 'bandpass', 2400, 1100, 0.7, 0.02); knock(d, t + 0.13, 0.26, 340, 0.06); pluck(d, t + 0.14, 73, 0.16); },
  menuGo: (d, t) => { thud(d, t, 0.55, 120, 0.16); knock(d, t, 0.4, 220, 0.09); flame(d, t + 0.02, 0.22, 0.4); chime(d, t + 0.03, [57, 64, 69, 76], 0.045, 0.24); },
  begin:  (d, t) => { flame(d, t, 0.45, 0.8); chime(d, t + 0.08, [57, 64, 69, 72, 76, 81], 0.08, 0.32); },   // the start screen: a fire catching, and a rising strum
  chatSend: (d, t) => { pluck(d, t, 81, 0.16, 'mute'); },
  partyJoin:  (d, t) => { knock(d, t, 0.3, 190, 0.09); pluck(d, t + 0.02, 64, 0.26); pluck(d, t + 0.11, 69, 0.26); pluck(d, t + 0.2, 76, 0.3); },   // a friend steps up to the fire: three notes up
  partyLeave: (d, t) => { pluck(d, t, 72, 0.24, 'mute'); pluck(d, t + 0.13, 67, 0.22, 'mute'); pluck(d, t + 0.27, 60, 0.24); },                 // and goes: three down
  chatGet:  (d, t) => { pluck(d, t, 81, 0.2, 'mute'); pluck(d, t + 0.08, 76, 0.2, 'mute'); },
  deny:   (d, t) => { knock(d, t, 0.35, 150, 0.08); knock(d, t + 0.09, 0.3, 130, 0.08); },
};
// A far-off horn.
function horn(d, t, n, dur, vol) {
  const ac = A.ac, f = hz(n), g = ac.createGain(), lp = ac.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 2, t); lp.frequency.linearRampToValueAtTime(f * 6, t + dur * 0.35); lp.frequency.linearRampToValueAtTime(f * 2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.07); g.gain.setTargetAtTime(0.0001, t + dur * 0.75, dur * 0.12);
  for (const c of [-6, 5]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; o.connect(lp); o.start(t); o.stop(t + dur * 1.6); }
  lp.connect(g); g.connect(d);
}
for (const n in FOLEY) SFX[n] = (d, t) => { const s = A.ac.createBufferSource(); s.buffer = foley(n); s.connect(d); s.start(t); };
export const SOUNDS = Object.keys(SFX);
const TUNED = new Set(['resWin', 'lineIn', 'lineGold', 'lineBad', 'sumUp', 'sumDown', 'xpUp', 'xpDown', 'xpFull', 'xpRest', 'levelDown', 'prize', 'menuOpen', 'menuBack', 'menuWear', 'menuGo', 'partyJoin', 'partyLeave', 'pickup', 'favor', 'reveal1', 'reveal2', 'reveal3', 'reveal4', 'reveal5', 'heal', 'spell', 'mending', 'wardUp', 'respawn', 'streak', 'levelup', 'start', 'fog', 'feast', 'win', 'lose', 'begin', 'hearthUp', 'crate', 'chest', 'count', 'chatSend', 'chatGet']);   // these keep their notes in tune
const DRY = new Set(['statIn', 'lineIn', 'lineBad', 'xpUp', 'xpDown', 'click', 'menuOver', 'menuTick', 'menuOpen', 'menuBack', 'menuWear', 'deny', 'chatSend', 'chatGet', 'stepGrass', 'stepSnow', 'stepSand', 'stepDirt', 'stepStone', 'stepWater', 'draw', 'count']);
const lastAt = new Map();                                 // name -> when, and how loud: ten walls hit at once don't add up to a roar
let busy = [];                                            // when each sound still going ends (no more than 28 at once)

// Plays a sound. dist/pan: how far and which side of the camera it happened (0 = right here).
// high: how much higher or lower than usual (1 as it is, 2 an octave up): the bar on the results climbs with it.
// far: 0 beside you, 1 as far as you can hear. Air takes the high tones first and leaves the echo: so does this.
export function play(name, vol = 1, pan = 0, far = 0, high = 1) {
  if (muted || !soundOn() || !SFX[name] || vol * VOL.fx <= 0.01) return false;
  const ac = A.ac, now = ac.currentTime, L = lastAt.get(name);
  if (L && now - L.t < 0.035 && vol <= L.v * 1.3) return false;
  busy = busy.filter(b => b > now);
  if (busy.length >= 28 && vol < 0.8) return false;
  lastAt.set(name, { t: now, v: vol }); busy.push(now + 0.35);
  const g = ac.createGain(); g.gain.value = vol * (0.92 + Math.random() * 0.16);
  let head = g;
  if (far > 0.04) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = 650 + 15000 * (1 - far) ** 3; g.connect(f); head = f; }
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-0.85, Math.min(0.85, pan)); head.connect(p); head = p; }
  head.connect(A.fx);
  if (!DRY.has(name)) { const s = ac.createGain(); s.gain.value = (0.12 + 1.1 * far) * (1 + 0.3 * (A.night || 0)) * VOL.fx; head.connect(s); s.connect(A.room); setTimeout(() => s.disconnect(), 4000); }
  const v = high * (TUNED.has(name) ? 1 : 0.93 + Math.random() * 0.14), takes = TAKES.get(name);
  if (takes) {                                           // recorded already: one part plays it back, a touch higher or lower
    const src = ac.createBufferSource(); src.buffer = takes[(Math.random() * takes.length) | 0]; src.playbackRate.value = v;
    src.connect(g); src.start(now + 0.005);
    src.onended = () => g.disconnect();
  } else {                                               // not yet: built from scratch as before (and recorded for next time)
    vary = v;
    try { SFX[name](g, now + 0.005); } finally { vary = 1; }
    record(name);
  }
  return true;
}

// ---- every sound recorded once, then played back ----
// Built from scratch, one sound is 5 to 30 parts (tones, noise, filters, envelopes) put together and taken apart again
// each time: many times a second in a fight, on a phone too. So each is recorded once, off to the side (an offline
// recording, two takes so a repeat isn't the same), and played back after that; how far, which side and the room are
// still added each time, as before. Until its recording is ready a sound is built as before, so nothing is ever missing.
// (foley.js's are worked out instead, four of each, on a thread of their own: you hear those most, over and over. Where there's no such thread, the Windows program too, a step at a time between pictures.)
const TAKES = new Map(), toRecord = [];
const LONG = {};                                         // (a sound found to run long: how long to record it)
let recording = false;
const later8 = fn => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 30));
const full = name => (TAKES.get(name) || []).length >= (FOLEY[name] ? 4 : 1), spare = fn => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 8));
function foley(name, { y, sr } = made(name)) { const b = A.ac.createBuffer(1, y.length, sr); b.copyToChannel(y, 0); if (!full(name)) TAKES.set(name, [...(TAKES.get(name) || []), b]); return b; }
let helper = false;                                       // are helpers at it (helpers.js)?
function aside() {
  helper = true; const L = [], put = (what, use) => L.push(ask(what).then(r => { if (r) use(r); })); for (let i = 0; i < 4; i++) for (const name in FOLEY) put({ foley: name }, r => foley(name, r));
  for (let i = 0; i < 2; i++) for (const n of ['crickets', 'trill', 'leaves', 'gale', 'frogs', 'wolf']) if (!i || !WILD[n].loop) put({ wild: n }, r => keepWild(A.ac, n, r));
  Promise.all(L).then(() => { helper = false; for (const n in FOLEY) record(n); });      // (whatever nobody could do is made here)
}
function record(name) {
  if (A.recording || (helper && FOLEY[name]) || full(name) || toRecord.includes(name) || typeof OfflineAudioContext === 'undefined') return;
  toRecord.push(name); nextRecording();
}
const bitByBit = g => new Promise((ok, no) => { const go = d => { const t = performance.now(); try { for (;;) { const r = g.next(); if (r.done) return ok(r.value); if (performance.now() - t > 4 || (d && d.timeRemaining() < 2)) break; } } catch (e) { return no(e); } spare(go); }; spare(go); });   // (only while there's time to spare before the next picture)
// (d: how much time there is. Putting a sound together takes a school laptop 5 ms or more, so with less than half a frame free it waits, 3 seconds at most: it used to go on through the first fight. The Windows program puts them together on a thread of its own.)
async function nextRecording(d) {
  if (recording || !toRecord.length || !A.ac) return;
  if (d && d.timeRemaining && !d.didTimeout && !globalThis.HF_NATIVE && d.timeRemaining() < 8) { later8(nextRecording); return; }
  recording = true;
  const name = toRecord.shift();
  try { if (FOLEY[name]) while (!full(name)) foley(name, await bitByBit(making(name))); else TAKES.set(name, [await take(name), await take(name)]); } catch (e) { /* this browser can't: built each time, as before */ }
  recording = false;
  if (toRecord.length) later8(nextRecording);
}
async function take(name) {
  const live = A.ac, sr = live.sampleRate, secs = LONG[name] || 0.9, off = new OfflineAudioContext(1, Math.ceil(sr * secs), sr);
  A.ac = off;                                            // (the materials build on A.ac: for a moment, the recording)
  try { vary = 1; SFX[name](off.destination, 0.005); } finally { A.ac = live; vary = 1; }
  const buf = await off.startRendering(), y = buf.getChannelData(0);
  let peak = 0; for (let i = 0; i < y.length; i++) peak = Math.max(peak, Math.abs(y[i]));
  // still sounding at the end of the recording: record it again, longer (never cut a sound short)
  let tail = 0; for (let i = Math.max(0, y.length - Math.floor(sr * 0.05)); i < y.length; i++) tail = Math.max(tail, Math.abs(y[i]));
  if (tail > peak * 0.0005 && secs < 4) { LONG[name] = Math.min(4, secs * 2.5); return take(name); }
  let end = y.length; while (end > 1 && Math.abs(y[end - 1]) < peak * 0.0005) end--;   // (no longer than it can be heard)
  const out = new AudioBuffer({ length: Math.max(1, end), numberOfChannels: 1, sampleRate: sr });
  out.copyToChannel(y.subarray(0, Math.max(1, end)), 0);
  return out;
}
export const SOUND_TEST = { TAKES, LONG, helpers: helpersNow, airs: () => ["leaves", "gale", "rain"].map(n => (W[n] ? 1 : 0)) };                // (tests: how long each recording is)
// Records every sound in the background, one at a time in spare moments, once sound is on (unlockAudio).
export function recordAll() { if (!helper && !Object.keys(FOLEY).every(full)) aside(); for (const n of [...Object.keys(FOLEY), ...Object.keys(SFX)]) record(n); }   // (foley.js's first: those take a moment to work out)

// One sound at a set time, for a recording (tools/record_music.mjs).
export function recordSound(name, t, vol = 1, high = 1) { vary = high; const g = A.ac.createGain(), s = A.ac.createGain(); s.gain.value = DRY.has(name) ? 0 : 0.14; g.gain.value = vol; g.connect(A.fx); g.connect(s); s.connect(A.room); SFX[name](g, t); vary = 1; }

// ---- the world around you: fires, a little wind, birds ----
// Called a few times a second. fire: how near the closest lit fire is (0 to 1), and on which side; water: the same for
// a pond; birds: whether it's calm enough for anything out there to call (not in a fight or the lobby); flock: whether there are birds at all (birds.js).
const W = { fire: null, wind: null, water: null, bird: 0 };
function loop(make, secs) {
  const ac = A.ac, sr = 22050, n = Math.floor(sr * secs), buf = ac.createBuffer(1, n, sr), y = buf.getChannelData(0);
  make(y, sr); const x = Math.floor(sr * 0.25);                         // (the end runs into the start)
  for (let i = 0; i < x; i++) { const k = i / x; y[i] = y[i] * k + y[n - x + i] * (1 - k); }
  const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  s.buffer = buf; s.loop = true; s.loopEnd = (n - x) / sr; g.gain.value = 0; s.connect(g); if (p) { g.connect(p); p.connect(A.amb); } else g.connect(A.amb);
  s.start(); return { g, p, ac };
}
export function ambience({ fire = 0, firePan = 0, water = 0, waterPan = 0, wind = 1, birds = true, flock = false, land = 'green', hour = 0, flew = null, gust = 0.5, trees = 0, rain = 0, boom = false }) {
  if (!soundOn() || A.recording) return;
  const ac = A.ac, now = ac.currentTime, R = Math.random; A.night = Math.max(0, Math.min(1, hour - 0.7));
  if (!W.fire || W.fire.ac !== ac) {
    // A campfire: a soft roar that breathes, a faint hiss, and crackle: clicks of noise a millisecond or so long, in
    // little bursts, most soft, now and then a loud snap. (The clicks have no pitch: little pitched pops, as it had
    // before, sound like water dripping.)
    W.fire = loop((y, sr) => {
      const n = y.length; let a = 0, b = 0, hp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, w = R() * 2 - 1;
        a += (w - a) * 0.06; b += (a - b) * 0.06; hp += (w - hp) * 0.5;
        const breathe = 0.65 + 0.2 * Math.sin(t * 2.1 + 1) * Math.sin(t * 0.7) + 0.15 * Math.sin(t * 5.3);
        y[i] = (b * 3.2 + (w - hp) * 0.03) * breathe;
      }
      for (let t = 0; t < n - 4000;) {
        t += Math.floor(sr * (R() < 0.4 ? 0.003 + R() * 0.022 : 0.03 + R() * 0.12));
        const big = R() < 0.05, v = big ? 0.5 + R() * 0.4 : 0.05 + R() ** 3 * 0.35, len = big ? 60 + R() * 120 : 6 + R() * 30;
        let lp = 0;
        for (let i = 0; i < len * 5; i++) { const w = R() * 2 - 1; lp += (w - lp) * (big ? 0.35 : 0.7); y[t + i] += lp * v * Math.exp(-i / len); }
      }
      for (let i = 0; i < n; i++) y[i] *= 0.68;                       // (as loud overall as the fire was)
    }, 7);
    W.wind = loop(y => { let a = 0, b = 0; for (let i = 0; i < y.length; i++) { a += ((R() * 2 - 1) - a) * 0.05; b += (a - b) * 0.08; y[i] = b * 2.2 * (0.6 + 0.4 * Math.sin(i / y.length * Math.PI * 4)); } }, 9);
    W.water = loop((y, sr) => { let a = 0, b = 0; for (let i = 0; i < y.length; i++) { const w = R() * 2 - 1; a += (w - a) * 0.25; b += (a - b) * 0.04; y[i] = (a - b) * 0.35 * (0.6 + 0.4 * Math.sin(i / sr * 2.1) * Math.sin(i / sr * 3.7)); } for (let k = 0; k < 30; k++) { const at = Math.floor(R() * (y.length - 2000)), f = 0.1 + R() * 0.12; for (let i = 0; i < 1500; i++) y[at + i] += Math.sin(i * (f + i * 0.00004)) * 0.1 * Math.exp(-i / 350); } }, 6);
  }
  const set = (l, v, pan) => { l.g.gain.setTargetAtTime(v, now, 0.25); if (l.p && pan !== undefined) l.p.pan.setTargetAtTime(Math.max(-0.7, Math.min(0.7, pan)), now, 0.2); };
  set(W.fire, fire * fire * 0.5, firePan); set(W.wind, wind * (0.055 + 0.09 * gust)); set(W.water, water * water * 0.22, waterPan);
  // the air of the land: leaves where there are trees, a hollow wind over the snow, dry sand on the move; all of it swelling with the same gusts that bend the grass
  // (leaves: far under everything else. Standing still in a wood there's nothing over them, and at three times this they were "too much": Connor, 31 Dec)
  const bed = (name, v, pan, rate = 1, id = name) => { let l = W[id]; if (!l || l.ac !== ac) { if (v < 0.004 || !airReady(ac, name)) { if (v >= 0.004) airAhead(ac, name); return; } l = W[id] = wildLoop(ac, name, pan, rate); } l.g.gain.setTargetAtTime(v, now, 0.7); };
  bed('leaves', land === 'green' ? (0.008 + 0.10 * trees) * (0.4 + 0.7 * gust) * wind : land === 'desert' ? 0.022 * gust * gust * wind : 0, 0.25, land === 'desert' ? 0.62 : 1); bed('gale', land === 'snow' ? (0.10 + 0.34 * gust * gust) * Math.min(1.3, wind) : 0, -0.2);
  bed('rain', rain * 0.62, -0.7); bed('rain', rain * 0.56, 0.7, 0.93, 'rain2');      // (the same rain twice, one a little slower: it's all round you, and never comes round the same)
  if (land === 'green' && globalThis.HF_NATIVE) for (const n of ['rain', 'thunder']) airAhead(ac, n);      // (before there's a cloud)
  if (boom && airReady(ac, 'thunder')) once(ac, 'thunder', now + 0.7 + R() * 1.4, 0.3, R() * 1.2 - 0.6, 0.8);      // (the flash first, then the sound)
  wild(ac, now, { birds, flock, land, hour, water, waterPan, flew });
}
// The wild, always somewhere out there and never in front: birds by day, fewer toward dusk; crickets, an owl and frogs by night; wolves far off over the snow.
// The moment there's danger they stop, those in the middle of a call too, and only start again once it's been quiet for a while. (Connor, 27 Dec: they chirped loudly right through the fights.)
function wild(ac, now, { birds, flock, land, hour, water, waterPan, flew }) {
  const R = Math.random, night = Math.max(0, Math.min(1, hour - 0.7)), day = Math.max(0, 1 - hour * 0.8);
  if (land === 'green' && night > 0.02 && (!W.crickets || W.crickets.ac !== ac)) { W.crickets = wildLoop(ac, 'crickets', -0.35); W.trill = wildLoop(ac, 'trill', 0.4); }
  if (W.crickets && W.crickets.ac === ac) { const v = land === 'green' ? night * (birds ? 1 : 0.25) : 0; W.crickets.g.gain.setTargetAtTime(v * 0.26, now, 0.9); W.trill.g.gain.setTargetAtTime(v * 0.17, now, 1.4); }
  if (!birds || muted) { W.tense = now; for (const g of W.calls || []) g.gain.setTargetAtTime(0, now, 0.12); W.calls = []; return; }
  if (flew && flew.v > 0) once(ac, 'wings', now, flew.v * 0.16, flew.pan, 1 - flew.v);
  if (now - (W.tense ?? -99) < 9) { W.bird = W.owl = W.frog = now + 2 + R() * 6; return; }
  if (now > (W.bird || 0)) {
    if (flock && W.bird && R() < day + 0.08 && land !== 'snow') once(ac, land === 'desert' ? (R() < 0.6 ? 'finch' : 'feebee') : ['robin', 'finch', 'sparrows', 'feebee', 'dove', 'robin', 'sparrows'][(R() * 7) | 0], now, 0.05 + R() * 0.06, R() * 1.6 - 0.8, 0.45 + R() * 0.45);
    else if (W.bird && land === 'snow' && (flock || night > 0.3) && R() < 0.35) once(ac, night > 0.3 ? 'wolf' : 'feebee', now, 0.05 + R() * 0.05, R() * 1.6 - 0.8, 0.6 + R() * 0.35);
    W.bird = now + (day > 0.4 ? 7 + R() * 14 : 14 + R() * 18);
  }
  if (now > (W.owl || 0)) { if (flock && W.owl && night > 0.35 && land !== 'desert') once(ac, R() < 0.6 ? 'owl' : 'tawny', now, 0.06 + R() * 0.07, R() * 1.6 - 0.8, 0.5 + R() * 0.4); W.owl = now + 22 + R() * 30; }
  if (now > (W.frog || 0)) { if (W.frog && night > 0.2 && water > 0.15 && land === 'green') once(ac, 'frogs', now, water * 0.14, waterPan, 1 - water * 0.7); W.frog = now + 6 + R() * 8; }
}
function wildLoop(ac, name, pan, rate = 1) { const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; s.buffer = wildBuffer(ac, name); s.loop = true; s.playbackRate.value = rate; g.gain.value = 0; s.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(A.amb); } else g.connect(A.amb); s.start(); return { g, p, ac }; }
// one call of something out there: from a side, and with some of the open air on it (the farther, the more)
function once(ac, name, now, vol, pan, far = 0.6) {
  const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null, r = ac.createGain(); s.buffer = wildBuffer(ac, name); s.playbackRate.value = 0.96 + Math.random() * 0.08; g.gain.value = vol; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = 900 + 8000 * (1 - far) ** 2; s.connect(f); f.connect(g); (W.calls || (W.calls = [])).push(g); if (W.calls.length > 6) W.calls.shift();
  if (p) { p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); p.connect(A.amb); } else g.connect(A.amb); r.gain.value = (0.5 + 1.4 * far) * VOL.fx; g.connect(r); r.connect(A.room); s.onended = () => { g.disconnect(); r.disconnect(); }; s.start(now + 0.03);
}
