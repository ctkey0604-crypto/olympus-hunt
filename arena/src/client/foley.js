// NEW SOUNDS, worked out sample by sample instead of put together from a few pure tones. What real recordings of blows have, and the old sounds hadn't (measured on free ones,
// nothing copied): dozens of uneven pitches ringing at once and dying each at its own speed, full loudness within a few thousandths of a second, and a handful of small knocks
// after the blow as things settle. Each is worked out once when it's first needed (audio.js, take) and then only played back, so it costs a slow computer nothing more.
// Three versions of each: 1 natural, 2 heavy, 3 crisp. Connor picks by ear on tools/sounds.mjs's page; until then the game doesn't use this file.

const SR = 32000, R = Math.random, some = (a, b) => a + R() * (b - a), buf = secs => new Float32Array(Math.ceil(SR * secs));

// ---- the materials ----  (y: what's added to; at: when, in seconds)
// Something struck: n uneven pitches from lo to hi Hz. ring: how long a pitch of 1,000 Hz sounds (its own 1/e time); fade: how much sooner the higher ones stop. body: where it's
// strongest [Hz, how wide in octaves, ...how much]; hard: how sharp the blow (seconds to full loudness).
function struck(y, at, vol, { n = 42, lo = 180, hi = 7000, ring = 0.03, fade = 0.55, body = [[900, 1.2, 1], [3200, 1, 0.9]], hard = 0.002, bend = 0 }) {
  const i0 = Math.floor(at * SR), rise = Math.max(1, hard * SR);
  for (let k = 0; k < n; k++) {
    const f = lo * (hi / lo) ** ((k + R()) / n); let a = 0.05; for (const [c, w, v] of body) a += v * Math.exp(-(((Math.log2(f / c)) / w) ** 2));
    a *= vol * some(0.35, 1) / Math.sqrt(n) * 1.6; const tau = ring * (f / 1000) ** -fade * some(0.6, 1.5) * SR, len = Math.min(y.length - i0, Math.ceil(tau * 7)), w = 2 * Math.PI * f / SR;
    if (bend) { let ph = R() * 6.28; for (let i = 0; i < len; i++) { ph += w * (1 + bend * Math.exp(-i / (0.012 * SR))); y[i0 + i] += Math.sin(ph) * a * Math.exp(-i / tau) * Math.min(1, i / rise); } continue; }
    // (a turning pair of numbers instead of a sine each time: ten times quicker)
    let c = Math.cos(6.28 * k * 0.37), s = Math.sin(6.28 * k * 0.37), e = a; const cw = Math.cos(w), sw = Math.sin(w), d = Math.exp(-1 / tau);
    for (let i = 0; i < len; i++) { y[i0 + i] += s * e * (i < rise ? i / rise : 1); const q = c * cw - s * sw; s = s * cw + c * sw; c = q; e *= d; }
  }
}
// The crack of the blow itself, or a brush over something rough: noise between lo and hi Hz, up in `rise` seconds and gone in `tau`; hiEnd: how dull it has become by the end.
function rough(y, at, vol, { lo = 400, hi = 6000, rise = 0.001, tau = 0.012, len = tau * 7, hiEnd = hi * 0.5 }) {
  const i0 = Math.floor(at * SR), n = Math.min(y.length - i0, Math.ceil((rise + len) * SR)), up = Math.max(1, rise * SR), kl = 1 - Math.exp(-6.28 * lo / SR); let a = 0, b = 0, l = 0;
  for (let i = 0; i < n; i++) { const f = hi + (hiEnd - hi) * i / n, k = 1 - Math.exp(-6.28 * f / SR); a += (R() * 2 - 1 - a) * k; b += (a - b) * k; l += (b - l) * kl; y[i0 + i] += (b - l) * vol * 1.7 * (i < up ? i / up : Math.exp(-(i - up) / (tau * SR))); }
}
// Weight: a low note that drops as it lands.
function weight(y, at, vol, f0, f1, tau, rise = 0.003) { const i0 = Math.floor(at * SR), n = Math.min(y.length - i0, Math.ceil(tau * 7 * SR)); let ph = 0; for (let i = 0; i < n; i++) { ph += 6.2832 * (f1 + (f0 - f1) * Math.exp(-i / (tau * 0.45 * SR))) / SR; y[i0 + i] += Math.sin(ph) * vol * Math.exp(-i / (tau * SR)) * Math.min(1, i / (rise * SR)); } }
// What settles after a blow: small knocks, farther and farther apart and fainter. each(when, how loud): one of them.
function settle(at, count, gap, first, each) { let t = at; for (let i = 0; i < count; i++) { t += gap * some(0.5, 1.5) * (1 + i * 0.12); each(t, first * (1 - i / (count + 1)) * some(0.4, 1)); } }
// Something passing through the air: a band of noise that rises and falls in pitch as it goes by. (peak: when it's nearest, 0 to 1; q: how much of a whistle)
function past(y, at, vol, { len = 0.2, f0 = 500, f1 = 1800, f2 = 700, peak = 0.45, q = 1.6, flutter = 0 }) {
  const i0 = Math.floor(at * SR), n = Math.min(y.length - i0, Math.ceil(len * SR)); let lo = 0, bp = 0;
  for (let i = 0; i < n; i++) { const k = i / n, f = k < peak ? f0 * (f1 / f0) ** (k / peak) : f1 * (f2 / f1) ** ((k - peak) / (1 - peak)), g = 2 * Math.sin(Math.PI * Math.min(f, SR / 7) / SR), e = k < peak ? (k / peak) ** 2.2 : (1 - (k - peak) / (1 - peak)) ** 1.7;
    const x = R() * 2 - 1, hp = x - lo - bp / q; bp += g * hp; lo += g * bp; y[i0 + i] += bp * vol * e / Math.sqrt(q) * (flutter ? 1 - flutter * (0.5 + 0.5 * Math.sin(6.28 * 38 * i / SR)) : 1); }
}
// Grains: a surface giving under a foot, or bits running down: many tiny clicks. shape(k): how thick they come through it (0 to 1).
function grains(y, at, vol, { len = 0.08, n = 40, lo = 1500, hi = 7000, tau = 0.0012, shape = k => 1 - k }) { for (let j = 0; j < n; j++) { const k = R(), a = shape(k) * some(0.2, 1); if (a > 0.02) rough(y, at + k * len, vol * a, { lo, hi: hi * some(0.6, 1), rise: 0.0003, tau: tau * some(0.5, 1.8) }); } }
// A little too much for the loudspeaker, as a loud blow is for a microphone: rounds the top off and thickens it.
const drive = (y, k) => { for (let i = 0; i < y.length; i++) y[i] = Math.tanh(y[i] * k) / Math.tanh(k); };

// what each thing is made of
const WOOD = { lo: 170, hi: 9500, ring: 0.022, fade: 0.32, body: [[420, 0.8, 0.8], [1100, 0.9, 0.8], [3600, 1, 1.2], [5600, 0.7, 0.7]] }, PLANK = { ...WOOD, lo: 240, ring: 0.026, body: [[620, 0.7, 0.9], [1700, 0.8, 0.9], [4200, 1, 1.15]] }, TWIG = { n: 16, lo: 900, hi: 8000, ring: 0.008, body: [[2600, 1.2, 1]] };
const ROCK = { n: 36, lo: 500, hi: 10000, ring: 0.011, fade: 0.4, body: [[1500, 0.8, 0.8], [4200, 1, 1]], hard: 0.0008 }, PEBBLE = { n: 12, lo: 1400, hi: 9500, ring: 0.006, fade: 0.3, body: [[3600, 1, 1]], hard: 0.0004 };
const STEEL = { n: 46, lo: 620, hi: 13000, ring: 0.16, fade: 0.55, body: [[1900, 0.9, 0.7], [5200, 1.1, 1]], hard: 0.0012 }, PLATE = { n: 40, lo: 320, hi: 9000, ring: 0.034, fade: 0.35, body: [[900, 0.9, 1], [2800, 1, 0.8]], hard: 0.0012 };

// ---- the sounds ----  (v: 1 natural, 2 heavy, 3 crisp; each gives back its samples)
const deep = v => (v === 2 ? 0.78 : v === 3 ? 1.22 : 1);        // (heavier things ring lower)
const at = (m, k) => ({ ...m, lo: m.lo * k, hi: m.hi * Math.sqrt(k), body: m.body.map(([f, w, a]) => [f * k, w, a]) });
export const FOLEY = {
  // blades and fists through the air
  swing: v => { const y = buf(0.32); if (v === 1) past(y, 0, 1, { len: 0.21, f0: 420, f1: 1700, f2: 600, q: 1.5 }); if (v === 2) { past(y, 0, 1, { len: 0.27, f0: 220, f1: 950, f2: 300, q: 1.1 }); past(y, 0.02, 0.4, { len: 0.2, f0: 700, f1: 2300, f2: 900, q: 2 }); } if (v === 3) { past(y, 0, 0.8, { len: 0.15, f0: 900, f1: 3400, f2: 1500, q: 2.6 }); past(y, 0.01, 0.4, { len: 0.12, f0: 2600, f1: 5200, f2: 3600, q: 4 }); } return y; },
  heavy: v => { const y = buf(0.5); past(y, 0, 1, { len: [0, 0.34, 0.42, 0.28][v], f0: [0, 160, 110, 260][v], f1: [0, 760, 520, 1300][v], f2: [0, 240, 150, 420][v], peak: 0.55, q: [0, 1.2, 1, 1.7][v], flutter: v === 2 ? 0.35 : 0.15 }); weight(y, 0.04, 0.25, 90 * deep(v), 50, 0.09, 0.05); return y; },
  punch: v => { const y = buf(0.2); past(y, 0, 1, { len: 0.12, f0: 300 * deep(v), f1: 1100 * deep(v), f2: 380, peak: 0.5, q: 0.9 }); return y; },
  // landing on somebody: cloth and leather over weight; crisp: more of a slap
  hit: v => { const y = buf(0.32), k = deep(v); weight(y, 0, [0, 0.55, 0.85, 0.35][v], 210 * k, 85 * k, [0, 0.036, 0.055, 0.026][v]); rough(y, 0, 1.2, { lo: 350, hi: [0, 2600, 1700, 5200][v], tau: [0, 0.018, 0.026, 0.011][v], hiEnd: 500 }); struck(y, 0, 0.6, { ...PLANK, n: 34, ring: 0.011 }); settle(0.02, 4, 0.024, 0.25, (t, a) => rough(y, t, a, { lo: 500, hi: 3000, tau: 0.007 })); drive(y, v === 2 ? 2.4 : 1.7); return y; },
  hitMe: v => { const y = buf(0.45), k = deep(v); weight(y, 0, [0, 0.8, 1.15, 0.6][v], 170 * k, 60 * k, [0, 0.06, 0.09, 0.045][v]); rough(y, 0, 1, { lo: 200, hi: [0, 1700, 1100, 3400][v], tau: 0.03, hiEnd: 300 }); struck(y, 0.002, 0.35, { ...WOOD, n: 34, ring: 0.014 }); settle(0.03, 4, 0.035, 0.22, (t, a) => rough(y, t, a, { lo: 300, hi: 2200, tau: 0.012 })); drive(y, 2.2); return y; },
  armor: v => { const y = buf(0.55), k = deep(v); struck(y, 0, 1, at({ ...PLATE, ring: [0, 0.034, 0.05, 0.026][v] }, k)); rough(y, 0, 0.7, { lo: 900, hi: 8000, tau: 0.006 }); weight(y, 0, 0.5, 170 * k, 80, 0.04); settle(0.03, 6, 0.032, 0.3, (t, a) => struck(y, t, a, { ...at(PLATE, k * some(1.1, 1.6)), n: 14, ring: 0.014 })); drive(y, 1.8); return y; },
  shatter: v => { const y = buf(0.9), k = deep(v); struck(y, 0, 1, at({ ...PLATE, ring: 0.06 }, k)); struck(y, 0.03, 0.7, at({ ...STEEL, n: 30, ring: 0.06 }, k)); rough(y, 0, 0.9, { lo: 500, hi: 8000, tau: 0.03 }); weight(y, 0, 0.7, 150 * k, 60, 0.07); settle(0.06, 10, 0.045, 0.45, (t, a) => struck(y, t, a, { ...at(PLATE, k * some(1, 2)), n: 14, ring: 0.026 })); drive(y, 1.8); return y; },
  // the bow: the string's slap on the wood, the limbs' short hum, the arrow leaving
  bow: v => { const y = buf(0.42), k = deep(v); struck(y, 0, 0.8, { ...at(PLANK, k), n: 26, ring: 0.014 }); rough(y, 0, 0.8, { lo: 900, hi: v === 3 ? 7500 : 5200, tau: 0.007 }); struck(y, 0.002, [0, 0.5, 0.7, 0.35][v], { n: 9, lo: 105 * k, hi: 760 * k, ring: 0.03, fade: 0.4, body: [[170 * k, 0.9, 1]], bend: 0.12 }); past(y, 0.012, [0, 0.5, 0.35, 0.7][v], { len: 0.2, f0: 3600, f1: 3000, f2: 1000, peak: 0.12, q: 1.4 }); settle(0.03, 3, 0.03, 0.14, (t, a) => struck(y, t, a, { ...TWIG, n: 9 })); return y; },
  thunk: v => { const y = buf(0.4), k = deep(v); struck(y, 0, 1, at({ ...WOOD, ring: 0.02 }, k)); rough(y, 0, 0.8, { lo: 700, hi: 6500, tau: 0.005 }); for (let i = 0; i < 6; i++) struck(y, 0.022 + i * 0.021, 0.16 * (1 - i / 7), { ...TWIG, n: 7, lo: 500 * k, hi: 2600 }); drive(y, 1.5); return y; },   // (and the shaft shivers)
  // wood
  chop: v => { const y = buf(0.45), k = deep(v); struck(y, 0, 1, at(WOOD, k)); rough(y, 0, 0.9, { lo: 600, hi: [0, 7000, 4200, 9500][v], tau: [0, 0.009, 0.014, 0.006][v] }); weight(y, 0, [0, 0.45, 0.8, 0.25][v], 165 * k, 80 * k, 0.035); settle(0.028, 7, 0.022, 0.2, (t, a) => struck(y, t, a, TWIG)); drive(y, 1.8); return y; },
  woodHit: v => { const y = buf(0.5), k = deep(v); struck(y, 0, 1, at(PLANK, k)); struck(y, 0.006, 0.5, at({ ...WOOD, ring: 0.03 }, k * 0.8)); rough(y, 0, 0.9, { lo: 500, hi: 6000, tau: 0.009 }); weight(y, 0, [0, 0.45, 0.85, 0.2][v], 140 * k, 70 * k, 0.05); settle(0.03, 7, 0.024, 0.2, (t, a) => struck(y, t, a, { ...at(PLANK, some(1, 1.8)), n: 14, ring: 0.01 })); drive(y, 1.8); return y; },
  place: v => { const y = buf(0.5), k = deep(v); struck(y, 0, 1, at(PLANK, k)); weight(y, 0, [0, 0.4, 0.8, 0.2][v], 130 * k, 75, 0.04); struck(y, some(0.075, 0.095), 0.65, at(PLANK, k * 1.25)); rough(y, 0, 0.5, { lo: 500, hi: 5000, tau: 0.008 }); settle(0.12, 4, 0.03, 0.18, (t, a) => struck(y, t, a, { ...TWIG, n: 10 })); return y; },
  splinter: v => { const y = buf(0.85), k = deep(v); for (let i = 0; i < 4; i++) { const t = i * some(0.012, 0.03); struck(y, t, 1 - i * 0.18, at({ ...WOOD, ring: 0.03 }, k * some(0.8, 1.5))); rough(y, t, 0.9 - i * 0.15, { lo: 700, hi: 9000, tau: 0.008 }); } weight(y, 0, [0, 0.6, 1, 0.3][v], 130 * k, 55, 0.07); grains(y, 0.02, 0.5, { len: 0.22, n: 60, lo: 900, hi: 7000, tau: 0.002 }); settle(0.09, 11, 0.045, 0.45, (t, a) => struck(y, t, a, { ...at(PLANK, some(0.9, 2)), n: 14, ring: 0.014 })); drive(y, 1.9); return y; },
  timber: v => { const y = buf(1.25), k = deep(v), T = 0.03; for (let i = 0; i < 6; i++) rough(y, i * 0.02 * some(0.6, 1.4), 0.5, { lo: 900, hi: 7000, tau: 0.004 }); past(y, 0, 0.6, { len: 0.8, f0: 900, f1: 2400, f2: 500, peak: 0.2, q: 0.7 }); weight(y, T, [0, 1, 1.4, 0.7][v], 105 * k, 42 * k, 0.13); struck(y, T, 0.8, at({ ...WOOD, ring: 0.05 }, k * 0.7)); rough(y, T, 0.7, { lo: 80, hi: 2200, tau: 0.09, hiEnd: 300 }); grains(y, T, 0.55, { len: 0.7, n: 90, lo: 1100, hi: 7500, tau: 0.002, shape: q => (1 - q) ** 1.5 }); settle(T + 0.05, 9, 0.06, 0.4, (t, a) => struck(y, t, a, { ...at(WOOD, some(1, 2.2)), n: 16, ring: 0.014 })); drive(y, 1.8); return y; },
  // stone
  pick: v => { const y = buf(0.5), k = deep(v); struck(y, 0, 1, at(ROCK, k)); rough(y, 0, 1, { lo: 1200, hi: 11000, tau: 0.004 }); struck(y, 0, [0, 0.28, 0.2, 0.5][v], { ...at(STEEL, k * 1.3), n: 26, ring: 0.055 }); weight(y, 0, [0, 0.3, 0.7, 0.12][v], 180 * k, 90, 0.025); settle(0.025, 7, 0.024, 0.2, (t, a) => struck(y, t, a, PEBBLE)); drive(y, 1.8); return y; },
  stoneHit: v => { const y = buf(0.5), k = deep(v); struck(y, 0, 1, at({ ...ROCK, ring: 0.014 }, k * 0.8)); rough(y, 0, 0.9, { lo: 500, hi: 8000, tau: 0.009 }); weight(y, 0, [0, 0.55, 1, 0.25][v], 150 * k, 70, 0.04); grains(y, 0.012, 0.35, { len: 0.12, n: 26, lo: 1500, hi: 8000 }); settle(0.03, 7, 0.026, 0.2, (t, a) => struck(y, t, a, PEBBLE)); drive(y, 1.9); return y; },
  placeStone: v => { const y = buf(0.55), k = deep(v); struck(y, 0, 0.9, at(ROCK, k * 0.65)); weight(y, 0, [0, 0.8, 1.2, 0.45][v], 120 * k, 60, 0.05); rough(y, 0.02, 0.35, { lo: 700, hi: 4200, rise: 0.02, tau: 0.05 }); struck(y, some(0.08, 0.11), 0.4, at(ROCK, k * 0.8)); settle(0.12, 4, 0.03, 0.16, (t, a) => struck(y, t, a, PEBBLE)); drive(y, 1.5); return y; },
  crumble: v => { const y = buf(1.1), k = deep(v); weight(y, 0, [0, 0.9, 1.3, 0.5][v], 110 * k, 48, 0.1); rough(y, 0, 0.7, { lo: 100, hi: 3500, tau: 0.12, hiEnd: 300 }); for (let i = 0; i < 16; i++) { const t = 0.6 * R() ** 1.8; struck(y, t, 0.75 * (1 - t), at({ ...ROCK, n: 20 }, k * some(0.5, 1.5))); } grains(y, 0.01, 0.5, { len: 0.75, n: 150, lo: 1200, hi: 8000, shape: q => (1 - q) ** 1.4 }); drive(y, 1.9); return y; },
  // feet: the heel, then the ball of the foot, on whatever it is
  stepGrass: v => { const y = buf(0.22); weight(y, 0, [0, 0.3, 0.55, 0.15][v], 110, 60, 0.022); grains(y, 0, 0.5, { len: 0.1, n: 46, lo: [0, 1700, 1000, 2600][v], hi: [0, 6500, 4500, 9000][v], tau: 0.0016, shape: q => Math.sin(Math.PI * Math.min(1, q * 1.25)) }); rough(y, 0.004, 0.22, { lo: 1200, hi: 5200, rise: 0.018, tau: 0.026 }); return y; },
  stepDirt: v => { const y = buf(0.2); weight(y, 0, [0, 0.6, 0.95, 0.35][v], 125 * deep(v), 62, 0.024); rough(y, 0, 0.45, { lo: 200, hi: [0, 1900, 1200, 3200][v], rise: 0.004, tau: 0.018 }); grains(y, 0.012, 0.4, { len: 0.075, n: 20, lo: 900, hi: 4500, tau: 0.0014 }); return y; },
  stepStone: v => { const y = buf(0.2); struck(y, 0, 0.8, { ...at(ROCK, 0.75 * deep(v)), n: 20, ring: 0.007 }); weight(y, 0, [0, 0.35, 0.7, 0.15][v], 150, 85, 0.016); struck(y, some(0.045, 0.06), 0.4, { ...ROCK, n: 14, ring: 0.005 }); rough(y, 0.012, 0.25, { lo: 1500, hi: 6500, rise: 0.012, tau: 0.018 }); return y; },
  stepSnow: v => { const y = buf(0.28); weight(y, 0, [0, 0.25, 0.5, 0.1][v], 100, 60, 0.03); grains(y, 0, 0.6, { len: 0.15, n: 90, lo: [0, 900, 600, 1600][v], hi: [0, 5200, 3600, 7500][v], tau: 0.0022, shape: q => Math.sin(Math.PI * Math.min(1, 0.12 + q * 1.05)) ** 1.3 }); return y; },
  stepSand: v => { const y = buf(0.26); weight(y, 0, [0, 0.25, 0.5, 0.1][v], 95, 55, 0.026); rough(y, 0, 0.4, { lo: 900, hi: [0, 4200, 2800, 6800][v], rise: 0.03, tau: 0.04 }); grains(y, 0.02, 0.22, { len: 0.13, n: 40, lo: 2200, hi: 8000, tau: 0.0009 }); return y; },
  // the Golem: tons of stone. heavy: more of the ground, crisp: more of the rocks
  slam: v => { const y = buf(1.5), k = deep(v); weight(y, 0, [0, 1.3, 1.7, 0.9][v], 95 * k, 33 * k, 0.2); weight(y, 0, 0.7, 240 * k, 90 * k, 0.07); rough(y, 0, 1, { lo: 60, hi: 3200, tau: 0.13, hiEnd: 180 }); struck(y, 0, 0.9, at({ ...ROCK, ring: 0.03 }, k * 0.5)); for (let i = 0; i < 18; i++) { const t = 0.02 + 0.75 * R() ** 1.7; struck(y, t, 0.6 * (1 - t), at({ ...ROCK, n: 18 }, k * some(0.4, 1.3))); } grains(y, 0.03, 0.5, { len: 0.95, n: 170, lo: 900, hi: 7000, shape: q => (1 - q) ** 1.6 }); drive(y, 2.4); return y; },
  mechStep: v => { const y = buf(0.6), k = deep(v); weight(y, 0.02, [0, 1.1, 1.5, 0.8][v], 100 * k, 42 * k, 0.09); struck(y, 0.02, 0.55, at({ ...ROCK, ring: 0.02 }, k * 0.5)); rough(y, 0, 0.35, { lo: 300, hi: 1900, rise: 0.02, tau: 0.06 }); settle(0.05, 6, 0.045, 0.25, (t, a) => struck(y, t, a, at(PEBBLE, 0.7))); drive(y, 2); return y; },
  golemHit: v => { const y = buf(0.5), k = deep(v); struck(y, 0, 1, at({ ...ROCK, ring: 0.018 }, k * 0.6)); rough(y, 0, 0.8, { lo: 700, hi: 9000, tau: 0.005 }); struck(y, 0, 0.25, { ...at(STEEL, k), n: 22, ring: 0.05 }); weight(y, 0, 0.5, 150 * k, 80, 0.03); settle(0.03, 6, 0.03, 0.25, (t, a) => struck(y, t, a, PEBBLE)); drive(y, 1.9); return y; },
};
// Ready to play: only as long as it can be heard, no step at either end, and as loud as the sound it stands in for (level: audio.js's own, the loudest twentieth of a second).
export const loudest = (y, sr = SR) => { const n = Math.floor(sr * 0.05); let s = 0, m = 0, l = 0; const z = new Float32Array(y.length); for (let i = 0; i < y.length; i++) { l += (y[i] - l) * (1 - Math.exp(-6.28 * 180 / sr)); z[i] = y[i] - l * 0.75; } for (let i = 0; i < z.length; i++) { s += z[i] * z[i]; if (i >= n) s -= z[i - n] * z[i - n]; m = Math.max(m, s); } return Math.sqrt(m / n); };   // (the lowest tones count less: ears hear them less)
export function made(name, v, level) {
  const y = FOLEY[name](v); let peak = 0; for (const q of y) peak = Math.max(peak, Math.abs(q)); let end = y.length; while (end > 100 && Math.abs(y[end - 1]) < peak * 0.0008) end--;
  const out = y.subarray(0, end), k = Math.min(level / (loudest(out) || 1), 1.6 / (peak || 1)); for (let i = 0; i < end; i++) out[i] *= k * Math.min(1, (end - i) / (SR * 0.012)); return { y: out, sr: SR };
}
