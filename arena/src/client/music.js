// MUSIC, written as notes and played by the same strings and flute as the rest (audio.js). No files.
//   lobby   a fireside tune in six-eight: two lutes, a flute that comes and goes, a hand drum. About a minute and a half
//           before it comes round again.
//   match   follows the match. Nothing much going on: a lute now and then, over a low drone, with long rests. The more
//           danger (setDanger, 0 to 1), the more joins in: bass and shaker, then hand drums and a driving low string, then
//           the big drum. It never gets in the way of hearing someone come up behind you.

import { A, soundOn, onSound, hit, pluck, flute } from './audio.js';

let musicOn = true, want = null, playing = null, timer = 0, nextT = 0, stepN = 0, out = null, danger = 0, felt = 0;
try { musicOn = localStorage.getItem('arena.music') !== '0'; } catch (e) { /* fine */ }

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = n => { const m = /^([A-G])(#?)(\d)$/.exec(n); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] ? 1 : 0); };
// A bar of melody: "E5:3 C5:1 -:2" (a note or - for a rest, and how many eighths it lasts).
const bar = str => { let s = 0; return str.split(' ').filter(Boolean).map(tok => { const [n, l] = tok.split(':'); const e = { s, n: n === '-' ? null : midi(n), len: +l }; s += +l; return e; }).filter(e => e.n !== null); };
// Chords: the bass note, then the strings above it from low to high.
const CH = {
  Am: [45, 52, 57, 60, 64], C: [48, 55, 60, 64, 67], G: [43, 50, 55, 59, 62], F: [41, 53, 57, 60, 65], Dm: [50, 57, 62, 65, 69],
  Em: [40, 52, 55, 59, 64], E: [40, 52, 56, 59, 64], D: [50, 57, 62, 66, 69], A: [45, 52, 57, 61, 64], Bb: [46, 53, 58, 62, 65],
};

// ---- the lobby ----
const TUNE_A = ['A4:2 C5:1 E5:2 D5:1', 'E5:3 G5:2 E5:1', 'D5:2 B4:1 G4:2 B4:1', 'C5:1 B4:1 G4:1 A4:3', 'A4:2 C5:1 F5:2 E5:1', 'E5:2 D5:1 C5:2 G4:1', 'B4:2 C5:1 D5:1 C5:1 B4:1', 'A4:5 -:1'].map(bar);
const TUNE_B = ['C5:2 F5:1 A5:3', 'G5:2 F5:1 E5:1 D5:2', 'E5:2 G5:1 B5:2 A5:1', 'A5:2 G5:1 E5:3', 'F5:2 E5:1 C5:2 A4:1', 'G4:2 C5:1 E5:3', 'D5:2 F5:1 E5:1 D5:1 C5:1', 'B4:3 G#4:2 -:1'].map(bar);
const PROG_A = ['Am', 'C', 'G', 'Am', 'F', 'C', 'G', 'Am'], PROG_B = ['F', 'G', 'Em', 'Am', 'F', 'C', 'Dm', 'E'];
const REST = Array(8).fill([]);
// Each part: chords, tune, how busy the second lute is, the drum.
const FORM = [
  [PROG_A.slice(0, 4), [], 0, 0], [PROG_A, TUNE_A, 0, 0], [PROG_A, TUNE_A, 1, 1], [PROG_B, TUNE_B, 1, 1], [PROG_A, TUNE_A, 1, 1],
  [PROG_B, REST, 2, 0], [PROG_A, TUNE_A, 2, 1], [['F', 'G', 'Am', 'Am'], ['A4:3 C5:3', 'B4:3 D5:3', 'A4:6', '-:6'].map(bar), 0, 0],
];
const LOBBY = FORM.flatMap(([prog, tune, busy, drum], part) => prog.map((ch, i) => ({ ch: CH[ch], tune: tune[i] || [], next: CH[prog[(i + 1) % prog.length]], busy, drum, part, last: i === prog.length - 1 })));
const swing = (i) => (Math.sin(i * 12.9898) * 43758.5453) % 1;                    // the same small unevenness each time round
function lobbyStep(i, t, sp) {
  const b = LOBBY[Math.floor(i / 6) % LOBBY.length], s = i % 6, c = b.ch, t1 = t + Math.abs(swing(i)) * 0.012, v = 0.9 + 0.2 * swing(i * 3.7);
  // first lute: the bass, then up and down the chord
  if (s === 0) pluck(out.lute, t1, c[0], 0.5 * v, 'bass');
  else pluck(out.lute, t1, c[[0, 2, 3, 4, 3, 2][s]], (s === 3 ? 0.3 : 0.23) * v, 'lute', sp * 3.5);
  if (s === 3) pluck(out.lute, t1, c[0] + 7 > 55 ? c[0] : c[0] + 7, 0.3, 'bass');
  // second lute: high answers
  if (b.busy && (s === 2 || s === 5)) pluck(out.side, t1, c[s === 2 ? 4 : 3] + 12, 0.13 * v);
  if (b.busy === 2) { const run = [4, 3, 4, 2, 3, 4]; if (s !== 0) pluck(out.side, t1, c[run[s]] + 12, 0.17 * v); if (s === 0) for (let k = 1; k < 5; k++) pluck(out.side, t1 + k * 0.022, c[k], 0.16); }
  for (const e of b.tune) if (e.s === s) {
    flute(out.lead, t, e.n, sp * e.len * 0.96, 0.2);
    if (b.part === 4 || b.part === 6) pluck(out.side, t, e.n, 0.16);                // (the last times round, a lute plays along)
  }
  if (b.drum) { if (s === 0) drum(out.drum, t1, 0.4, 92); if (s === 3) drum(out.drum, t1, 0.24, 120); if (s === 2 || s === 5) shake(out.drum, t1, 0.05); if (b.last && s > 3) drum(out.drum, t1, 0.2, 150); }
}
const drum = (d, t, v, f) => hit(d, t, f < 100 ? 'low' : f < 140 ? 'mid' : 'high', v);
const shake = (d, t, v) => hit(d, t, 'shake', v);

// ---- a match ----
const PROG_M = ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'Dm', 'E', 'Am', 'C', 'G', 'Dm', 'F', 'C', 'E', 'Am'];
const CALM = ['A4:3 C5:1 B4:4', '-:8', 'C5:2 A4:2 F4:4', 'G4:6 -:2', 'E5:3 D5:1 C5:4', '-:4 B4:2 A4:2', 'D5:4 A4:4', 'B4:6 -:2', 'A4:2 E5:6', 'G4:4 E5:4', '-:2 D5:2 B4:4', 'A4:8', 'C5:3 F5:1 E5:4', '-:8', 'B4:3 G#4:5', 'A4:8'].map(bar);
const CALL = ['E5:1 E5:1 A5:2 G5:1 E5:3', 'D5:1 E5:1 G5:2 E5:4', 'A5:2 G5:1 E5:1 D5:4', 'E5:1 D5:1 C5:1 D5:1 A4:4'].map(bar);
function matchStep(i, t, sp) {
  const B = Math.floor(i / 8), b = B % 16, s = i % 8, ch = PROG_M[b], c = CH[ch], phrase = Math.floor(B / 8), v = 0.9 + 0.2 * swing(i * 1.7);
  felt += (danger - felt) * (danger > felt ? 0.14 : 0.025);                         // (joins in quickly, leaves slowly)
  const x = felt, rest = phrase % 3 === 2 && x < 0.25;                               // calm: one phrase in three is silence
  if (!rest && x < 0.7) {
    if (s === 0 && B % 2 === 0) { pluck(out.lute, t, c[0], 0.34 * v, 'bass'); if (B % 4 === 0) for (let k = 1; k < 4; k++) pluck(out.lute, t + k * 0.05, c[k], 0.12); }
    for (const e of CALM[b]) if (e.s === s) pluck(out.lute, t, e.n, 0.26 * v * (1 - x * 0.6));
  }
  if (x > 0.25) {                                                                    // something's up: bass and a shaker
    const k = Math.min(1, (x - 0.25) * 4);
    if (s === 0 || s === 3 || s === 6) pluck(out.lute, t, c[0] - (c[0] > 47 ? 12 : 0) + (s === 6 ? 12 : 0), 0.4 * k * v, 'bass', sp * 1.6);
    shake(out.drum, t, (s % 2 ? 0.03 : 0.06) * k);
  }
  if (x > 0.5) {                                                                     // a fight: hand drums, a driving low string, the flute calling
    const k = Math.min(1, (x - 0.5) * 5);
    if ([0, 3, 6].includes(s)) drum(out.drum, t, 0.5 * k * v, 88);
    if (s === 4 || (B % 2 && s === 7)) drum(out.drum, t, 0.32 * k, 150);
    pluck(out.side, t, c[s % 2 ? 2 : 1], 0.2 * k * v, 'mute');
    if (B % 8 >= 4) for (const e of CALL[b % 4]) if (e.s === s) flute(out.lead, t, e.n - (x > 0.8 ? 0 : 12), sp * e.len * 0.8, 0.09 * k);
  }
  if (x > 0.78 && (s === 0 || (s === 5 && B % 2))) hit(out.drum, t, 'big', 0.6);   // the big drum
}

const SONGS = { lobby: { eighth: 60 / 70 / 3, vol: 0.85, step: lobbyStep }, match: { eighth: 60 / 104 / 2, vol: 0.5, step: matchStep } };
export const LENGTH = { lobby: LOBBY.length * 6 * SONGS.lobby.eighth, match: 16 * 8 * SONGS.match.eighth };

// Where the instruments sit: lute left of the middle, its answer right, flute in front, a touch of room.
function band(vol) {
  const ac = A.ac, all = ac.createGain(); all.gain.value = 0.0001; all.connect(A.music);
  const o = { all, vol, sends: [] };
  for (const [k, pan, wet] of [['lute', -0.22, 0.22], ['side', 0.35, 0.3], ['lead', 0.06, 0.4], ['drum', 0, 0.12]]) {
    const g = ac.createGain(); let head = g;
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); head = p; }
    head.connect(all);
    const s = ac.createGain(); s.gain.value = wet; g.connect(s); o.sends.push(s); o[k] = g;
  }
  const w = ac.createGain(); w.gain.value = 0.0001; for (const s of o.sends) s.connect(w); w.connect(A.room); o.wet = w;
  return o;
}
function level(o, v, secs) { const t = A.ac.currentTime; for (const g of [o.all, o.wet]) g.gain.setTargetAtTime(Math.max(0.0001, v * (g === o.wet ? 0.8 * musicVol() : 1)), t, secs); }
const musicVol = () => (A.music ? A.music.gain.value : 1);
function schedule() {
  if (!playing || !out) return;
  const S = SONGS[playing], sp = S.eighth, now = A.ac.currentTime;
  if (nextT < now - 0.1) nextT = now + 0.05;                                        // fell behind (a hidden tab): skip ahead, no burst of notes
  while (nextT < now + 0.35) { S.step(stepN, nextT, sp); nextT += sp; stepN++; }
  if (stepN % 4 === 0) level(out, out.vol, 0.5);
}
function stopSong() {
  clearInterval(timer); timer = 0; playing = null;
  if (out && A.ac) { const o = out; level(o, 0, 0.3); setTimeout(() => { o.all.disconnect(); o.wet.disconnect(); }, 2500); }
  out = null;
}
function startSong() {
  if (playing === want && (timer || !want)) return;
  stopSong();
  if (!want || !musicOn || !soundOn()) return;
  playing = want; out = band(SONGS[want].vol); level(out, out.vol, 0.8);
  nextT = A.ac.currentTime + 0.2; stepN = 0; felt = 0;
  timer = setInterval(schedule, 70); schedule();
}
onSound(startSong);
// Which tune should play now: 'lobby', 'match' or null for none. Starts once the browser allows sound.
export function setSong(name) { want = name; startSong(); }
export function setMusic(on) { musicOn = on; try { localStorage.setItem('arena.music', on ? '1' : '0'); } catch (e) { /* fine */ } stopSong(); startSong(); }
export const isMusicOn = () => musicOn;
// How dangerous it is right now, 0 (nobody about) to 1 (in the thick of it).
export function setDanger(v) { danger = Math.max(0, Math.min(1, v)); }
// A song for a recording or a measurement (tools/record_music.mjs), a piece at a time: go(t) writes it up to t seconds in.
// feel: the danger, a number or a function of the time.
export function stream(name, feel) {
  const S = SONGS[name], f = typeof feel === 'function' ? feel : () => feel || 0;
  out = band(S.vol); out.all.gain.value = S.vol; out.wet.gain.value = S.vol * 0.8; felt = f(0);
  let i = 0, t = 0.1;
  return to => { while (t < to) { danger = f(t); S.step(i++, t, S.eighth); t += S.eighth; } };
}
