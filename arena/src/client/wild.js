// BIRDS, CRICKETS, OWLS, FROGS, WINGS: the sounds of the wild, worked out number by number (no recordings), so they're nobody else's. Each one fills
// y (sr numbers a second) and never repeats exactly: who's singing, how high and how fast are drawn anew every time.
import { ask } from './helpers.js';

const TAU = Math.PI * 2, R = Math.random, between = (a, b) => a + R() * (b - a);
// One whistled note. path: how the pitch goes ([when 0..1, Hz], …); warble: how much it trembles, and how fast; breath: a little air in it.
function whistle(y, sr, at, dur, vol, path, { warble = 0, rate = 28, breath = 0.03, soft = 0.25, over = 0.06 } = {}) {
  const n = Math.floor(dur * sr), a = Math.floor(at * sr); let ph = R() * 6, lp = 0;
  for (let i = 0; i < n && a + i < y.length; i++) {
    const k = i / n; let j = 0; while (j < path.length - 2 && k > path[j + 1][0]) j++;
    const p = path[j], q = path[j + 1], u = Math.min(1, Math.max(0, (k - p[0]) / (q[0] - p[0] || 1))), s = u * u * (3 - 2 * u), f = (p[1] + (q[1] - p[1]) * s) * (1 + warble * Math.sin(TAU * rate * i / sr));
    ph += TAU * f / sr; const env = Math.min(1, k / soft, (1 - k) / soft), e = env * env * (3 - 2 * env); lp += ((R() * 2 - 1) - lp) * 0.6;
    y[a + i] += (Math.sin(ph) + over * Math.sin(2 * ph) + lp * breath) * e * vol;
  }
}
// THE AIR of each land, the rain and the thunder: seconds of it at a time, so never worked out in the middle of play (rain setting in held everything up for 70 ms once). (airAhead)
// Lengths that don't divide into each other (9 s of wind, 11 of leaves, 13 of gale), so together they never come round the same way. How loud each is goes by the gusts you see in the grass (audio.js).
// (it stops for breath every 2000 samples, half a thousandth of a second's work, for a computer with no helper to spare)
function* airOf(name, sr) {
  const R = Math.random, TAU = Math.PI * 2, between = (a, b) => a + R() * (b - a), secs = { leaves: 11, gale: 13, rain: 10, thunder: 6.5 }[name], y = new Float32Array(Math.floor(secs * sr));
  // noise that goes round without a seam (its end is folded into its start); a value that wanders between 0 and 1, about so many times a second; a filter that lets the low through
  const round = function* (f) { const n = y.length, x = Math.floor(sr * 0.6), t = new Float32Array(n + x); for (let i = 0; i < n + x; i++) { t[i] = f(i); if (i % 2000 === 1999) yield; } for (let i = 0; i < n; i++) y[i] = i < x ? t[i] * Math.sqrt(i / x) + t[n + i] * Math.sqrt(1 - i / x) : t[i]; };
  const drift = rate => { let a = R(), b = R(), k = 0; const d = rate / sr; return () => { k += d; if (k >= 1) { k -= 1; a = b; b = R(); } return a + (b - a) * k * k * (3 - 2 * k); }; };
  const low = hz => { const k = 1 - Math.exp(-TAU * hz / sr); let a = 0; return v => (a += (v - a) * k); };
  // leaves: a dry hiss in countless small flutters
  if (name === 'leaves') { let a = 0, b = 0; const fl = drift(19), sway = drift(1.3), slow = drift(0.35); yield* round(() => { a += ((R() * 2 - 1) - a) * 0.62; b += (a - b) * 0.16; const v = fl(); return (a - b) * (0.18 + v * v * 1.1) * (0.25 + 0.75 * sway()) * (0.5 + 0.5 * slow()) * 0.55; }); }
  // the wind over snow: a hollow note that wanders up and down
  if (name === 'gale') { let lo = 0, bp = 0, lo2 = 0, bp2 = 0; const f1 = drift(0.45), f2 = drift(0.3), v = drift(0.5); yield* round(() => { const w = R() * 2 - 1, F = TAU * (330 + 420 * f1()) / sr, G = TAU * (760 + 520 * f2()) / sr; lo += F * bp; bp += F * (w - lo - 0.10 * bp); lo2 += G * bp2; bp2 += G * (w - lo2 - 0.09 * bp2); return (bp * 0.075 + bp2 * 0.03) * (0.2 + 0.8 * v()); }); }
  // rain: thousands of tiny hits a second, on leaves, grass and earth, that melt into one steady rush, with some weight under it. No drop stands out: single drops belong to the puddles (main.js, drips). (It was 260 plinks a second over a thin hiss: "it sounds like droplets ... make the rain sound more like rain", Connor, 29 Dec)
  if (name === 'rain') { const top = low(3600), top2 = low(5200), gs = low(4200), cut = low(900), mid = low(2600), midCut = low(380), deep = low(210), deep2 = low(210), sw = drift(0.5), sw2 = drift(2.2); let g = 0, gk = 0.9; yield* round(() => {
    const w = R() * 2 - 1, h = top2(top(w)); if (R() < 1500 / sr) { g += (R() < 0.5 ? -1 : 1) * (0.08 + 0.92 * R() ** 7); gk = 0.84 + 0.12 * R(); } g *= gk;      // (h: the rush; g: the hits)
    const m = mid(w); return ((h - cut(h)) * 0.72 + (m - midCut(m)) * 0.42 + deep2(deep(R() * 2 - 1)) * 1.5) * (0.74 + 0.16 * sw() + 0.10 * sw2()) * 0.30 + gs(g) * 0.35; }); }
  // thunder a long way off: a dull crack, and the rolling that comes after it
  if (name === 'thunder') { let a = 0, b = 0, c = 0; const roll = drift(3.2), H = Array.from({ length: 5 }, (_, i) => [0.05 + i * between(0.25, 0.75), between(0.5, 1) * 0.8 ** i]); for (let i = 0; i < y.length; i++) { if (i % 2000 === 1999) yield; const t = i / sr, w = R() * 2 - 1; a += (w - a) * 0.03; b += (a - b) * 0.03; c += (w - c) * 0.10; let e = 0; for (const [at, v] of H) if (t > at) e += v * Math.min(1, (t - at) / 0.03) * Math.exp(-(t - at) * 1.5); y[i] = (b * 9 * (0.4 + 0.6 * roll()) + c * 0.35 * Math.exp(-t * 5)) * e * Math.min(1, (6.5 - t) / 1.5); } }
  return y;
}
export const airWhole = (name, sr) => { const g = airOf(name, sr); for (;;) { const r = g.next(); if (r.done) return r.value; } };
const air = (name, secs, loop) => ({ secs, loop, fill(y, sr) { y.set(airWhole(name, sr).subarray(0, y.length)); } });
export const WILD = {
  leaves: air('leaves', 11, true), gale: air('gale', 13, true), rain: air('rain', 10, true), thunder: air('thunder', 6.5, false),
  // a robin: short bright phrases, every one different, with a breath between
  robin: { secs: 4.6, fill(y, sr) { let t = 0.05; const base = between(2300, 2900); while (t < 3.6) { const n = 2 + (R() * 3 | 0); for (let i = 0; i < n; i++) { const d = between(0.08, 0.2), f = base * between(0.85, 1.55), g = f * between(0.78, 1.25); whistle(y, sr, t, d, between(0.16, 0.3), [[0, f], [between(0.3, 0.6), (f + g) / 2 * between(0.94, 1.1)], [1, g]], { warble: R() < 0.35 ? 0.03 : 0.004, rate: between(24, 44) }); t += d + between(0.015, 0.05); } t += between(0.28, 0.6); } } },
  // two long clear notes, the second lower
  feebee: { secs: 1.6, fill(y, sr) { const f = between(3500, 4000); whistle(y, sr, 0.05, 0.42, 0.24, [[0, f * 1.01], [0.2, f], [1, f * 0.985]], { warble: 0.002, rate: 9, soft: 0.16 }); whistle(y, sr, 0.56, 0.2, 0.2, [[0, f * 0.845], [1, f * 0.84]], { soft: 0.2 }); whistle(y, sr, 0.8, 0.34, 0.22, [[0, f * 0.845], [1, f * 0.835]], { soft: 0.2 }); } },
  // a finch: it starts slowly, runs faster and faster down, and ends with a flourish
  finch: { secs: 2.6, fill(y, sr) { let t = 0.05, gap = 0.17, f = between(4300, 5000); for (let i = 0; i < 13; i++) { whistle(y, sr, t, 0.05, 0.1 + i * 0.011, [[0, f * 1.18], [1, f * 0.82]], { soft: 0.3 }); t += gap; gap = Math.max(0.062, gap * 0.87); f *= 0.963; } whistle(y, sr, t + 0.03, 0.17, 0.26, [[0, f * 0.9], [0.45, f * 1.6], [1, f * 0.95]], { warble: 0.02, rate: 40 }); } },
  // sparrows talking: single chirps, a few of them, at different distances
  sparrows: { secs: 3, fill(y, sr) { for (let b = 0; b < 3; b++) { const f = between(3000, 4200), v = between(0.07, 0.2); for (let t = between(0.02, 0.6); t < 2.7; t += between(0.24, 0.8)) whistle(y, sr, t, between(0.05, 0.085), v * between(0.7, 1), [[0, f * 0.8], [0.35, f * 1.28], [1, f * 0.78]], { over: 0.16, breath: 0.05 }); } } },
  // a wood dove, low and round
  dove: { secs: 3.4, fill(y, sr) { const f = between(460, 520); for (const [t, d, v, k] of [[0.05, 0.34, 0.2, 0.96], [0.46, 0.62, 0.34, 1.05], [1.22, 0.44, 0.24, 0.95], [1.78, 0.36, 0.22, 0.95], [2.24, 0.5, 0.2, 0.93]]) whistle(y, sr, t, d, v, [[0, f * k * 0.93], [0.3, f * k * 1.03], [1, f * k * 0.94]], { over: 0.1, breath: 0.1, soft: 0.3, warble: 0.006, rate: 17 }); } },
  // wings: a small flock taking off all at once
  wings: { secs: 1.1, fill(y, sr) { for (let b = 0; b < 4; b++) { const rate = between(15, 21), s = between(0, 0.13), v = between(0.12, 0.24); let lp = 0, hp = 0; for (let i = 0; i < y.length; i++) { const t = i / sr - s; if (t < 0) continue; const beat = Math.max(0, Math.sin(TAU * rate * t)) ** 3, w = R() * 2 - 1; lp += (w - lp) * (0.1 + 0.1 * beat); hp += (lp - hp) * 0.03; y[i] += (lp - hp) * beat * v * 3 * Math.exp(-t * 3.4); } } } },
  // field crickets: three quick strokes and a rest, each cricket at its own pitch and pace. (Made to go round and round.)
  crickets: { secs: 9, loop: true, fill(y, sr) { for (let c = 0; c < 6; c++) { const f = between(3900, 4900), per = between(0.44, 0.62), v = between(0.012, 0.05), st = Math.round(9 / per), p = 9 / st, off = R() * p, on = between(0.6, 1); for (let k = 0; k < st; k++) { if (R() > on) continue; for (let j = 0; j < 3; j++) { const at = Math.floor(((k * p + off + j * 0.034) % 9) * sr), n = Math.floor(0.021 * sr); for (let i = 0; i < n; i++) { const e = Math.sin(Math.PI * i / n); y[(at + i) % y.length] += Math.sin(TAU * f * i / sr) * e * e * v * (0.7 + j * 0.15); } } } } } },
  // the long soft trill of tree crickets, swelling and sinking like the night breathing
  trill: { secs: 10, loop: true, fill(y, sr) { for (let c = 0; c < 3; c++) { const f = between(2700, 3300), pulse = Math.round(between(38, 50) * 10) / 10, v = between(0.012, 0.026), a = 1 + (R() * 3 | 0), o = R() * 6; for (let i = 0; i < y.length; i++) { const t = i / sr, e = Math.max(0, Math.sin(TAU * pulse * t)); y[i] += Math.sin(TAU * f * t) * e * v * (0.55 + 0.45 * Math.sin(TAU * a * t / 10 + o)); } } } },
  // an owl, far off: hoo, hoo-hoo … hooo
  owl: { secs: 4.2, fill(y, sr) { const f = between(345, 395); for (const [t, d, v] of [[0.05, 0.26, 0.2], [0.62, 0.15, 0.24], [0.84, 0.36, 0.32], [1.62, 0.5, 0.3], [2.5, 0.44, 0.22]]) whistle(y, sr, t, d, v, [[0, f * 0.95], [0.25, f * 1.02], [1, f * 0.93]], { over: 0.14, breath: 0.09, soft: 0.28, warble: 0.008, rate: 13 }); } },
  // a tawny owl: one long note, a pause, then a long shaking one
  tawny: { secs: 5, fill(y, sr) { const f = between(760, 860); whistle(y, sr, 0.05, 0.75, 0.2, [[0, f * 0.9], [0.2, f * 1.05], [1, f * 0.86]], { over: 0.1, breath: 0.07, soft: 0.2 }); whistle(y, sr, 2.1, 0.12, 0.1, [[0, f * 0.9], [1, f * 0.92]], { breath: 0.08 }); whistle(y, sr, 2.45, 1.7, 0.22, [[0, f * 0.93], [0.25, f * 1.03], [1, f * 0.8]], { over: 0.1, breath: 0.07, soft: 0.14, warble: 0.022, rate: 11 }); } },
  // frogs at a pond
  frogs: { secs: 4.5, fill(y, sr) { for (let c = 0; c < 3; c++) { const f = between(900, 1500), v = between(0.07, 0.17); for (let t = between(0.05, 0.8); t < 3.9; t += between(0.5, 1.2)) for (const [o, d, k] of [[0, 0.13, 0.9], [0.17, 0.19, 1.12]]) { const n = Math.floor(d * sr), a = Math.floor((t + o) * sr); let ph = 0; for (let i = 0; i < n && a + i < y.length; i++) { const u = i / n; ph += TAU * f * k * (1 + 0.12 * u) / sr; const buzz = 0.5 + 0.5 * Math.sin(TAU * 62 * i / sr); y[a + i] += (Math.sin(ph) + 0.35 * Math.sin(ph * 2.02)) * buzz * buzz * Math.sin(Math.PI * u) * v; } } } } },
  // wolves, a long way off over the snow
  wolf: { secs: 5.4, fill(y, sr) { for (const [t, f, v] of [[0.05, between(370, 420), 0.2], [between(1.1, 1.7), between(450, 520), 0.11]]) whistle(y, sr, t, 3.4, v, [[0, f * 0.7], [0.14, f * 1.08], [0.6, f], [1, f * 0.72]], { over: 0.3, breath: 0.05, soft: 0.16, warble: 0.007, rate: 5.5 }); } },
};
const kept = new Map();
// A sound as the browser plays it. A few of each are kept, so it isn't the same bird every time, and nothing is worked out twice.
// (Made ahead by a helper on another core where there is one, helpers.js: a bird worked out in the middle of a match held a school laptop up for four or five pictures.)
export function wildSamples(name) { const W = WILD[name], sr = 32000, y = new Float32Array(Math.floor(W.secs * sr)); W.fill(y, sr); return { y, sr }; }
const mine = (ac, name) => { const had = kept.get(name) || []; if (had.ac !== ac) { had.length = 0; had.ac = ac; had.ahead = false; kept.set(name, had); } return had; };
export function keepWild(ac, name, { y, sr }) { const b = ac.createBuffer(1, y.length, sr), had = mine(ac, name); b.copyToChannel(y, 0); had.push(b); had.ahead = true; }
export function wildBuffer(ac, name) {
  const W = WILD[name], sr = 32000, had = mine(ac, name); if (had.ahead) return had[(R() * had.length) | 0];
  if (had.length >= (W.loop ? 1 : 3) && (W.loop || R() < 0.85)) return had[(R() * had.length) | 0];
  const b = ac.createBuffer(1, Math.floor(W.secs * sr), sr); W.fill(b.getChannelData(0), sr); if (had.length >= 3) had[(R() * 3) | 0] = b; else had.push(b); return b;
}

// Made ahead: by a helper on another core (helpers.js); where there's none, a little between pictures.
let slow = null; const asked = new Set(), line = [];
export const airReady = (ac, name) => mine(ac, name).length > 0;
export function airAhead(ac, name) {
  if (asked.has(name)) return; asked.add(name);
  for (const n of name === 'thunder' ? [name, name] : [name]) ask({ wild: n }, true).then(r => { if (r) { keepWild(ac, n, r); return; } line.push([ac, n]); if (!slow) slow = setTimeout(bit, 30); });
}
function bit() { const L = line[0]; if (!L) { slow = null; return; } if (!L[2]) L[2] = airOf(L[1], 32000); const until = performance.now() + 0.8; let r; do r = L[2].next(); while (!r.done && performance.now() < until); if (r.done) { line.shift(); keepWild(L[0], L[1], { y: r.value, sr: 32000 }); } slow = setTimeout(bit, 12); }
