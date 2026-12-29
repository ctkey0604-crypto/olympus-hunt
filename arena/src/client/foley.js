// WHAT GETS STRUCK, swung or walked on, worked out sample by sample instead of put together from a few pure tones (audio.js). What real recordings of blows have, and those hadn't (measured on
// free ones, nothing copied): dozens of uneven pitches ringing at once and dying each at its own speed, full loudness within a few thousandths of a second, and a handful of small knocks
// after the blow as things settle. Each is worked out four times, in spare moments (audio.js, record), and then only played back, so it costs a slow computer nothing more.
// Picked by measuring from three versions of each (28 December 2026; the others are in commit 505585d): Connor said to pick them, and nobody here can hear.

const SR = 32000, R = Math.random, some = (a, b) => a + R() * (b - a), buf = secs => new Float32Array(Math.ceil(SR * secs));

// ---- the materials ----  (y: what's added to; at: when, in seconds)
// All of it is put off in small steps till there's time for them (making, below): a big sound worked out in one go would hold up a school laptop for five pictures. bit: fn(i) for i from 0 to n, so many a step.
let todo = []; const bit = (n, many, fn) => { for (let a = 0; a < n; a += many) todo.push(() => { for (let i = a, z = Math.min(n, a + many); i < z; i++) fn(i); }); };
// Something struck: n uneven pitches from lo to hi Hz. ring: how long a pitch of 1,000 Hz sounds (its own 1/e time); fade: how much sooner the higher ones stop. body: where it's
// strongest [Hz, how wide in octaves, ...how much]; hard: how sharp the blow (seconds to full loudness).
function struck(y, at, vol, { n = 42, lo = 180, hi = 7000, ring = 0.03, fade = 0.55, body = [[900, 1.2, 1], [3200, 1, 0.9]], hard = 0.002, bend = 0 }) {
  const i0 = Math.floor(at * SR), rise = Math.max(1, hard * SR);
  bit(n, bend ? 2 : 10, k => {
    const f = lo * (hi / lo) ** ((k + R()) / n); let a = 0.05; for (const [c, w, v] of body) a += v * Math.exp(-(((Math.log2(f / c)) / w) ** 2));
    a *= vol * some(0.35, 1) / Math.sqrt(n) * 1.6; const tau = ring * (f / 1000) ** -fade * some(0.6, 1.5) * SR, len = Math.min(y.length - i0, Math.ceil(tau * 7)), w = 2 * Math.PI * f / SR;
    if (bend) { let ph = R() * 6.28; for (let i = 0; i < len; i++) { ph += w * (1 + bend * Math.exp(-i / (0.012 * SR))); y[i0 + i] += Math.sin(ph) * a * Math.exp(-i / tau) * Math.min(1, i / rise); } return; }
    // (a turning pair of numbers instead of a sine each time: ten times quicker)
    let c = Math.cos(6.28 * k * 0.37), s = Math.sin(6.28 * k * 0.37), e = a; const cw = Math.cos(w), sw = Math.sin(w), d = Math.exp(-1 / tau);
    for (let i = 0; i < len; i++) { y[i0 + i] += s * e * (i < rise ? i / rise : 1); const q = c * cw - s * sw; s = s * cw + c * sw; c = q; e *= d; }
  });
}
// A log's own voice: a few clear low notes, and the higher each is the sooner it's gone (wood rubs itself quiet inside: a note lasts so many swings, whatever its pitch; that's what tells wood from stone or steel).
// f0: its lowest note in Hz; q: how many swings, about, before it has died away. (Connor, 29 Dec: "make the tree hitting sound more like wood": it was a cloud of pitches, loudest up at 4,000 Hz.)
function tock(y, at, vol, f0, q = 15, notes = [[1, 1], [1.58, 0.62], [2.33, 0.55], [3.21, 0.34], [4.4, 0.2], [6.1, 0.1]]) {
  const i0 = Math.floor(at * SR); for (const [m, v] of notes) { const f = f0 * m * some(0.97, 1.03), tau = q / (Math.PI * f) * some(0.85, 1.2) * SR, n = Math.min(y.length - i0, Math.ceil(tau * 7)), a = vol * v * some(0.8, 1.15), w = 6.2832 * f / SR, rise = 0.0007 * SR; let ph = 0; bit(n, 1500, i => { ph += w * (1 + 0.05 * Math.exp(-i / (0.006 * SR))); y[i0 + i] += Math.sin(ph) * a * Math.exp(-i / tau) * Math.min(1, i / rise); }); }
}
// The crack of the blow itself, or a brush over something rough: noise between lo and hi Hz, up in `rise` seconds and gone in `tau`; hiEnd: how dull it has become by the end.
function rough(y, at, vol, { lo = 400, hi = 6000, rise = 0.001, tau = 0.012, len = tau * 7, hiEnd = hi * 0.5 }) {
  const i0 = Math.floor(at * SR), n = Math.min(y.length - i0, Math.ceil((rise + len) * SR)), up = Math.max(1, rise * SR), kl = 1 - Math.exp(-6.28 * lo / SR); let a = 0, b = 0, l = 0;
  bit(n, 1500, i => { const f = hi + (hiEnd - hi) * i / n, k = 1 - Math.exp(-6.28 * f / SR); a += (R() * 2 - 1 - a) * k; b += (a - b) * k; l += (b - l) * kl; y[i0 + i] += (b - l) * vol * 1.7 * (i < up ? i / up : Math.exp(-(i - up) / (tau * SR))); });
}
// Weight: a low note that drops as it lands.
function weight(y, at, vol, f0, f1, tau, rise = 0.003) { const i0 = Math.floor(at * SR), n = Math.min(y.length - i0, Math.ceil(tau * 7 * SR)); let ph = 0; bit(n, 1500, i => { ph += 6.2832 * (f1 + (f0 - f1) * Math.exp(-i / (tau * 0.45 * SR))) / SR; y[i0 + i] += Math.sin(ph) * vol * Math.exp(-i / (tau * SR)) * Math.min(1, i / (rise * SR)); }); }
// What settles after a blow: small knocks, farther and farther apart and fainter. each(when, how loud): one of them.
function settle(at, count, gap, first, each) { let t = at; for (let i = 0; i < count; i++) { t += gap * some(0.5, 1.5) * (1 + i * 0.12); each(t, first * (1 - i / (count + 1)) * some(0.4, 1)); } }
// Something passing through the air: a band of noise that rises and falls in pitch as it goes by. (peak: when it's nearest, 0 to 1; q: how much of a whistle)
function past(y, at, vol, { len = 0.2, f0 = 500, f1 = 1800, f2 = 700, peak = 0.45, q = 1.6, flutter = 0 }) {
  const i0 = Math.floor(at * SR), n = Math.min(y.length - i0, Math.ceil(len * SR)); let lo = 0, bp = 0;
  bit(n, 1000, i => { const k = i / n, f = k < peak ? f0 * (f1 / f0) ** (k / peak) : f1 * (f2 / f1) ** ((k - peak) / (1 - peak)), g = 2 * Math.sin(Math.PI * Math.min(f, SR / 7) / SR), e = k < peak ? (k / peak) ** 2.2 : (1 - (k - peak) / (1 - peak)) ** 1.7;
    const x = R() * 2 - 1, hp = x - lo - bp / q; bp += g * hp; lo += g * bp; y[i0 + i] += bp * vol * e / Math.sqrt(q) * (flutter ? 1 - flutter * (0.5 + 0.5 * Math.sin(6.28 * 38 * i / SR)) : 1); });
}
// Grains: a surface giving under a foot, or bits running down: many tiny clicks. shape(k): how thick they come through it (0 to 1).
function grains(y, at, vol, { len = 0.08, n = 40, lo = 1500, hi = 7000, tau = 0.0012, shape = k => 1 - k }) { for (let j = 0; j < n; j++) { const k = R(), a = shape(k) * some(0.2, 1); if (a > 0.02) rough(y, at + k * len, vol * a, { lo, hi: hi * some(0.6, 1), rise: 0.0003, tau: tau * some(0.5, 1.8) }); } }
// A little too much for the loudspeaker, as a loud blow is for a microphone: rounds the top off and thickens it.
const drive = (y, k) => { const top = Math.tanh(k); bit(y.length, 4000, i => { y[i] = Math.tanh(y[i] * k) / top; }); };

// what each thing is made of
const WOOD = { lo: 170, hi: 9500, ring: 0.022, fade: 0.32, body: [[420, 0.8, 0.8], [1100, 0.9, 0.8], [3600, 1, 1.2], [5600, 0.7, 0.7]] }, PLANK = { ...WOOD, lo: 240, ring: 0.026, body: [[620, 0.7, 0.9], [1700, 0.8, 0.9], [4200, 1, 1.15]] }, TWIG = { n: 16, lo: 900, hi: 8000, ring: 0.008, body: [[2600, 1.2, 1]] };
const ROCK = { n: 36, lo: 500, hi: 10000, ring: 0.011, fade: 0.4, body: [[1500, 0.8, 0.8], [4200, 1, 1]], hard: 0.0008 }, PEBBLE = { n: 12, lo: 1400, hi: 9500, ring: 0.006, fade: 0.3, body: [[3600, 1, 1]], hard: 0.0004 };
const STEEL = { n: 46, lo: 620, hi: 13000, ring: 0.16, fade: 0.55, body: [[1900, 0.9, 0.7], [5200, 1.1, 1]], hard: 0.0012 }, PLATE = { n: 40, lo: 320, hi: 9000, ring: 0.034, fade: 0.35, body: [[900, 0.9, 1], [2800, 1, 0.8]], hard: 0.0012 };

// ---- the sounds ----  (how loud: the loudest twentieth of a second, next to the rest of audio.js; and how it's made. k: under 1 heavier and lower, over 1 lighter and crisper)
const at = (m, k) => ({ ...m, lo: m.lo * k, hi: m.hi * Math.sqrt(k), body: m.body.map(([f, w, a]) => [f * k, w, a]) });
export const FOLEY = {
  // blades and fists through the air
  swing: [0.0469, () => { const y = buf(0.32); past(y, 0, 1, { len: 0.21, f0: 420, f1: 1700, f2: 600, q: 1.5 }); return y; }],
  heavy: [0.0506, () => { const y = buf(0.5); past(y, 0, 1, { len: 0.42, f0: 110, f1: 520, f2: 150, peak: 0.55, q: 1, flutter: 0.35 }); weight(y, 0.04, 0.25, 70.2, 50, 0.09, 0.05); return y; }],
  punch: [0.0405, () => { const y = buf(0.2); past(y, 0, 1, { len: 0.12, f0: 234, f1: 858, f2: 380, peak: 0.5, q: 0.9 }); return y; }],
  // landing on somebody: cloth and leather over weight
  hit: [0.1167, () => { const y = buf(0.32); weight(y, 0, 0.55, 210, 85, 0.036); rough(y, 0, 1.2, { lo: 350, hi: 2600, tau: 0.018, hiEnd: 500 }); struck(y, 0, 0.6, { ...PLANK, n: 34, ring: 0.011 }); settle(0.02, 4, 0.024, 0.25, (t, a) => rough(y, t, a, { lo: 500, hi: 3000, tau: 0.007 })); drive(y, 1.7); return y; }],
  hitMe: [0.1842, () => { const y = buf(0.45); weight(y, 0, 0.8, 170, 60, 0.06); rough(y, 0, 1, { lo: 200, hi: 1700, tau: 0.03, hiEnd: 300 }); struck(y, 0.002, 0.35, { ...WOOD, n: 34, ring: 0.014 }); settle(0.03, 4, 0.035, 0.22, (t, a) => rough(y, t, a, { lo: 300, hi: 2200, tau: 0.012 })); drive(y, 2.2); return y; }],
  // a hard clank that's over at once, not a bell (Connor)
  armor: [0.1265, () => { const y = buf(0.55), k = 1.22; struck(y, 0, 1, at({ ...PLATE, ring: 0.026 }, k)); rough(y, 0, 0.7, { lo: 900, hi: 8000, tau: 0.006 }); weight(y, 0, 0.5, 170 * k, 80, 0.04); settle(0.03, 6, 0.032, 0.3, (t, a) => struck(y, t, a, { ...at(PLATE, k * some(1.1, 1.6)), n: 14, ring: 0.014 })); drive(y, 1.8); return y; }],
  shatter: [0.1881, () => { const y = buf(0.9), k = 0.78; struck(y, 0, 1, at({ ...PLATE, ring: 0.06 }, k)); struck(y, 0.03, 0.7, at({ ...STEEL, n: 30, ring: 0.06 }, k)); rough(y, 0, 0.9, { lo: 500, hi: 8000, tau: 0.03 }); weight(y, 0, 0.7, 150 * k, 60, 0.07); settle(0.06, 10, 0.045, 0.45, (t, a) => struck(y, t, a, { ...at(PLATE, k * some(1, 2)), n: 14, ring: 0.026 })); drive(y, 1.8); return y; }],
  // the bow: the string's slap on the wood, the limbs' short hum, the arrow leaving. (Never a note that rings on: it sounded like a guitar once)
  bow: [0.1014, () => { const y = buf(0.42), k = 1.22; struck(y, 0, 0.8, { ...at(PLANK, k), n: 26, ring: 0.014 }); rough(y, 0, 0.8, { lo: 900, hi: 7500, tau: 0.007 }); struck(y, 0.002, 0.35, { n: 9, lo: 105 * k, hi: 760 * k, ring: 0.03, fade: 0.4, body: [[170 * k, 0.9, 1]], bend: 0.12 }); past(y, 0.012, 0.7, { len: 0.2, f0: 3600, f1: 3000, f2: 1000, peak: 0.12, q: 1.4 }); settle(0.03, 3, 0.03, 0.14, (t, a) => struck(y, t, a, { ...TWIG, n: 9 })); return y; }],
  thunk: [0.0693, () => { const y = buf(0.4); struck(y, 0, 1, { ...WOOD, ring: 0.02 }); rough(y, 0, 0.8, { lo: 700, hi: 6500, tau: 0.005 }); for (let i = 0; i < 6; i++) struck(y, 0.022 + i * 0.021, 0.16 * (1 - i / 7), { ...TWIG, n: 7, lo: 500, hi: 2600 }); drive(y, 1.5); return y; }],   // (and the shaft shivers)
  // wood
// an axe into a trunk: the trunk's deep tock, the bite of the blade, fibres splitting, a few chips coming down
  chop: [0.1261, () => { const y = buf(0.5), f = some(262, 310); tock(y, 0, 0.8, f, 15, [[1, 0.8], [1.58, 0.95], [2.33, 1], [3.21, 0.8], [4.4, 0.55], [6.1, 0.34], [8.3, 0.2]]); tock(y, 0.0015, 0.4, f * 3.1, 9, [[1, 1], [1.7, 0.7], [2.6, 0.4]]); weight(y, 0, 0.32, 135, 80, 0.03, 0.002); rough(y, 0, 1.15, { lo: 900, hi: 5600, rise: 0.0005, tau: 0.005, hiEnd: 1800 }); grains(y, 0.004, 0.75, { len: 0.055, n: 30, lo: 1100, hi: 5200, tau: 0.0016 }); settle(0.055, 5, 0.034, 0.13, (t, a) => tock(y, t, a, some(700, 1400), 8, [[1, 1], [2.4, 0.5]])); drive(y, 1.5); return y; }],
  woodHit: [0.1186, () => { const y = buf(0.5), k = 0.78; struck(y, 0, 1, at(PLANK, k)); struck(y, 0.006, 0.5, at({ ...WOOD, ring: 0.03 }, k * 0.8)); rough(y, 0, 0.9, { lo: 500, hi: 6000, tau: 0.009 }); weight(y, 0, 0.85, 140 * k, 70 * k, 0.05); settle(0.03, 7, 0.024, 0.2, (t, a) => struck(y, t, a, { ...at(PLANK, some(1, 1.8)), n: 14, ring: 0.01 })); drive(y, 1.8); return y; }],
  place: [0.1152, () => { const y = buf(0.5); struck(y, 0, 1, PLANK); weight(y, 0, 0.4, 130, 75, 0.04); struck(y, some(0.075, 0.095), 0.65, at(PLANK, 1.25)); rough(y, 0, 0.5, { lo: 500, hi: 5000, tau: 0.008 }); settle(0.12, 4, 0.03, 0.18, (t, a) => struck(y, t, a, { ...TWIG, n: 10 })); return y; }],
  splinter: [0.1701, () => { const y = buf(0.85), k = 1.22; for (let i = 0; i < 4; i++) { const t = i * some(0.012, 0.03); struck(y, t, 1 - i * 0.18, at({ ...WOOD, ring: 0.03 }, k * some(0.8, 1.5))); rough(y, t, 0.9 - i * 0.15, { lo: 700, hi: 9000, tau: 0.008 }); } weight(y, 0, 0.3, 130 * k, 55, 0.07); grains(y, 0.02, 0.5, { len: 0.22, n: 60, lo: 900, hi: 7000, tau: 0.002 }); settle(0.09, 11, 0.045, 0.45, (t, a) => struck(y, t, a, { ...at(PLANK, some(0.9, 2)), n: 14, ring: 0.014 })); drive(y, 1.9); return y; }],
  timber: [0.2192, () => { const y = buf(1.25), T = 0.03; for (let i = 0; i < 6; i++) rough(y, i * 0.02 * some(0.6, 1.4), 0.5, { lo: 900, hi: 7000, tau: 0.004 }); past(y, 0, 0.6, { len: 0.8, f0: 900, f1: 2400, f2: 500, peak: 0.2, q: 0.7 }); weight(y, T, 1, 105, 42, 0.13); struck(y, T, 0.8, at({ ...WOOD, ring: 0.05 }, 0.7)); rough(y, T, 0.7, { lo: 80, hi: 2200, tau: 0.09, hiEnd: 300 }); grains(y, T, 0.55, { len: 0.7, n: 90, lo: 1100, hi: 7500, tau: 0.002, shape: q => (1 - q) ** 1.5 }); settle(T + 0.05, 9, 0.06, 0.4, (t, a) => struck(y, t, a, { ...at(WOOD, some(1, 2.2)), n: 16, ring: 0.014 })); drive(y, 1.8); return y; }],
  // stone
  pick: [0.0971, () => { const y = buf(0.5); struck(y, 0, 1, ROCK); rough(y, 0, 1, { lo: 1200, hi: 11000, tau: 0.004 }); struck(y, 0, 0.28, { ...at(STEEL, 1.3), n: 26, ring: 0.055 }); weight(y, 0, 0.3, 180, 90, 0.025); settle(0.025, 7, 0.024, 0.2, (t, a) => struck(y, t, a, PEBBLE)); drive(y, 1.8); return y; }],
  stoneHit: [0.0844, () => { const y = buf(0.5), k = 1.22; struck(y, 0, 1, at({ ...ROCK, ring: 0.014 }, k * 0.8)); rough(y, 0, 0.9, { lo: 500, hi: 8000, tau: 0.009 }); weight(y, 0, 0.25, 150 * k, 70, 0.04); grains(y, 0.012, 0.35, { len: 0.12, n: 26, lo: 1500, hi: 8000 }); settle(0.03, 7, 0.026, 0.2, (t, a) => struck(y, t, a, PEBBLE)); drive(y, 1.9); return y; }],
  placeStone: [0.1125, () => { const y = buf(0.55), k = 0.78; struck(y, 0, 0.9, at(ROCK, k * 0.65)); weight(y, 0, 1.2, 120 * k, 60, 0.05); rough(y, 0.02, 0.35, { lo: 700, hi: 4200, rise: 0.02, tau: 0.05 }); struck(y, some(0.08, 0.11), 0.4, at(ROCK, k * 0.8)); settle(0.12, 4, 0.03, 0.16, (t, a) => struck(y, t, a, PEBBLE)); drive(y, 1.5); return y; }],
  crumble: [0.1477, () => { const y = buf(1.1), k = 0.78; weight(y, 0, 1.3, 110 * k, 48, 0.1); rough(y, 0, 0.7, { lo: 100, hi: 3500, tau: 0.12, hiEnd: 300 }); for (let i = 0; i < 16; i++) { const t = 0.6 * R() ** 1.8; struck(y, t, 0.75 * (1 - t), at({ ...ROCK, n: 20 }, k * some(0.5, 1.5))); } grains(y, 0.01, 0.5, { len: 0.75, n: 150, lo: 1200, hi: 8000, shape: q => (1 - q) ** 1.4 }); drive(y, 1.9); return y; }],
  // feet: the heel, then the ball of the foot, on whatever it is
  stepGrass: [0.0275, () => { const y = buf(0.22); weight(y, 0, 0.55, 110, 60, 0.022); grains(y, 0, 0.5, { len: 0.1, n: 46, lo: 1000, hi: 4500, tau: 0.0016, shape: q => Math.sin(Math.PI * Math.min(1, q * 1.25)) }); rough(y, 0.004, 0.22, { lo: 1200, hi: 5200, rise: 0.018, tau: 0.026 }); return y; }],
  stepDirt: [0.0264, () => { const y = buf(0.2); weight(y, 0, 0.6, 125, 62, 0.024); rough(y, 0, 0.45, { lo: 200, hi: 1900, rise: 0.004, tau: 0.018 }); grains(y, 0.012, 0.4, { len: 0.075, n: 20, lo: 900, hi: 4500, tau: 0.0014 }); return y; }],
  stepStone: [0.0219, () => { const y = buf(0.2); struck(y, 0, 0.8, { ...at(ROCK, 0.915), n: 20, ring: 0.007 }); weight(y, 0, 0.15, 150, 85, 0.016); struck(y, some(0.045, 0.06), 0.4, { ...ROCK, n: 14, ring: 0.005 }); rough(y, 0.012, 0.25, { lo: 1500, hi: 6500, rise: 0.012, tau: 0.018 }); return y; }],
  stepSnow: [0.0214, () => { const y = buf(0.28); weight(y, 0, 0.5, 100, 60, 0.03); grains(y, 0, 0.6, { len: 0.15, n: 90, lo: 600, hi: 3600, tau: 0.0022, shape: q => Math.sin(Math.PI * Math.min(1, 0.12 + q * 1.05)) ** 1.3 }); return y; }],
  stepSand: [0.0216, () => { const y = buf(0.26); weight(y, 0, 0.5, 95, 55, 0.026); rough(y, 0, 0.4, { lo: 900, hi: 2800, rise: 0.03, tau: 0.04 }); grains(y, 0.02, 0.22, { len: 0.13, n: 40, lo: 2200, hi: 8000, tau: 0.0009 }); return y; }],
  // the Golem: tons of stone
  slam: [0.3031, () => { const y = buf(1.5), k = 0.78; weight(y, 0, 1.7, 95 * k, 33 * k, 0.2); weight(y, 0, 0.7, 240 * k, 90 * k, 0.07); rough(y, 0, 1, { lo: 60, hi: 3200, tau: 0.13, hiEnd: 180 }); struck(y, 0, 0.9, at({ ...ROCK, ring: 0.03 }, k * 0.5)); for (let i = 0; i < 18; i++) { const t = 0.02 + 0.75 * R() ** 1.7; struck(y, t, 0.6 * (1 - t), at({ ...ROCK, n: 18 }, k * some(0.4, 1.3))); } grains(y, 0.03, 0.5, { len: 0.95, n: 170, lo: 900, hi: 7000, shape: q => (1 - q) ** 1.6 }); drive(y, 2.4); return y; }],
  mechStep: [0.1656, () => { const y = buf(0.6), k = 0.78; weight(y, 0.02, 1.5, 100 * k, 42 * k, 0.09); struck(y, 0.02, 0.55, at({ ...ROCK, ring: 0.02 }, k * 0.5)); rough(y, 0, 0.35, { lo: 300, hi: 1900, rise: 0.02, tau: 0.06 }); settle(0.05, 6, 0.045, 0.25, (t, a) => struck(y, t, a, at(PEBBLE, 0.7))); drive(y, 2); return y; }],
  golemHit: [0.1378, () => { const y = buf(0.5), k = 0.78; struck(y, 0, 1, at({ ...ROCK, ring: 0.018 }, k * 0.6)); rough(y, 0, 0.8, { lo: 700, hi: 9000, tau: 0.005 }); struck(y, 0, 0.25, { ...at(STEEL, k), n: 22, ring: 0.05 }); weight(y, 0, 0.5, 150 * k, 80, 0.03); settle(0.03, 6, 0.03, 0.25, (t, a) => struck(y, t, a, PEBBLE)); drive(y, 1.9); return y; }],
};
// How loud the loudest twentieth of a second is. (The lowest tones count less: ears hear them less.)
export const loudest = (y, sr = SR) => { const n = Math.floor(sr * 0.05); let s = 0, m = 0, l = 0; const z = new Float32Array(y.length), kl = 1 - Math.exp(-6.28 * 180 / sr); for (let i = 0; i < y.length; i++) { l += (y[i] - l) * kl; z[i] = y[i] - l * 0.75; } for (let i = 0; i < z.length; i++) { s += z[i] * z[i]; if (i >= n) s -= z[i - n] * z[i - n]; m = Math.max(m, s); } return Math.sqrt(m / n); };
// Ready to play: only as long as it can be heard, no click at the end, and as loud as it should be. making: a step at a time; made: all at once.
export function* making(name) {
  todo = []; const [level, make] = FOLEY[name], y = make(), steps = todo; for (const f of steps) { f(); yield; }
  let peak = 0; for (const q of y) peak = Math.max(peak, Math.abs(q)); let end = y.length; while (end > 100 && Math.abs(y[end - 1]) < peak * 0.0008) end--; yield;
  const out = y.subarray(0, end), k = Math.min(level / (loudest(out) || 1), 1.6 / (peak || 1)); yield; for (let i = 0; i < end; i++) out[i] *= k * Math.min(1, (end - i) / (SR * 0.012)); return { y: out, sr: SR };
}
export function made(name) { const g = making(name); for (;;) { const r = g.next(); if (r.done) return r.value; } }
