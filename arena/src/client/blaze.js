// FIRE, SMOKE AND WHAT THEY LEAVE BEHIND. Each picture is worked out dot by dot from one small table of noise, once for each size, colour and moment, and then kept: showing it costs one drawImage.
// A burst goes the way real fire goes: white, then yellow, orange, red as it cools; it tears into rags from the middle out, and the last of it is thin smoke, never dark balls.
// (Connor, 29 Dec: "the fireball gives off like a black disk instead of FX". Bursts were flat ovals with ink round them, which ended as black dots, over a flat dark oval on the ground.)

const N = 64, M = N - 1; let table = null;                // (64 x 64, it goes on without a seam; every value from 0 to 1 as often as any other, so a limit of 0.3 is always three dots in ten)
function noise() {
  if (table) return table; let s = 9; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const sum = new Float32Array(N * N); for (const [cells, k] of [[6, 1], [13, 0.55], [32, 0.3]]) { const g = Float32Array.from({ length: cells * cells }, rnd), sm = v => v * v * (3 - 2 * v); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v), a = sm(u - i), b = sm(v - j), at = (p, q) => g[(q % cells) * cells + p % cells]; sum[y * N + x] += k * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b); } }
  const order = Array.from(sum.keys()).sort((a, b) => sum[a] - sum[b]); table = new Float32Array(N * N); order.forEach((i, k) => { table[i] = k / (N * N); }); return table;
}
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }, clamp1 = v => (v < 0 ? 0 : v > 1 ? 1 : v), BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const KEPT = new Map();
// dot(x, y): [red, green, blue, how solid] for each one, or nothing.
function make(key, w, h, dot) {
  let c = KEPT.get(key); if (c) return c; if (KEPT.size > 1600) KEPT.clear();
  c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), d = g.createImageData(w, h), D = d.data;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const p = dot(x, y); if (p) { D[i] = p[0]; D[i + 1] = p[1]; D[i + 2] = p[2]; D[i + 3] = p[3]; } }
  g.putImageData(d, 0, 0); KEPT.set(key, c); return c;
}
const ramps = new Map(), LAST = 150; // a fire's six colours, hottest first, the last one see-through
const ramp = C => { const k = C.join(); let r = ramps.get(k); if (!r) { if (ramps.size > 60) ramps.clear(); ramps.set(k, r = C.map((c, i) => [...rgb(c), i === 5 ? LAST : 255])); r.key = k; } return r; };
const heatOf = (R, h) => (h > 0.86 ? R[0] : h > 0.66 ? R[1] : h > 0.48 ? R[2] : h > 0.31 ? R[3] : h > 0.15 ? R[4] : R[5]);
export const FLARE = ['#fff6d0', '#ffd463', '#ff9a3c', '#ff7a2b', '#d9493b', '#7a3326'];
export const ARCANE = ['#ffffff', '#dcc0ff', '#b98aff', '#8f5cf0', '#6d48c8', '#46318c'];

// ---- a burst, r across the middle: picture i of BURSTS ----
export const BURSTS = 11;
export function burstPic(r, i, C = FLARE) {
  const R = ramp(C), w = Math.ceil(r * 2.9) | 1, h = Math.ceil(r * 2.5) | 1; return make('b' + r + '.' + i + R.key, w, h, burstDot(r, i, R, w >> 1, (h >> 1) + Math.round(r * 0.1)));
}
function burstDot(r, i, R, cx, cy) {
  const n = noise(), t = (i + 0.5) / BURSTS, grow = r * (0.46 + 0.6 * (1 - (1 - t) ** 3)), up = r * 0.24 * t * t, gone = clamp1((t - 0.24) / 0.76), o = (r * 7) & M, roll = Math.round(t * 9);
  return (x, y) => {
    const dx = (x - cx) / grow, dy = (y - cy + up) / (grow * 0.78), q = Math.sqrt(dx * dx + dy * dy); if (q > 1.36) return null;
    const big = n[(((y >> 1) + o + roll) & M) * N + (((x >> 1) + o) & M)], small = n[((y + roll * 2) & M) * N + ((x + o) & M)], edge = 1.02 + (big - 0.5) * 0.62; if (q > edge) return null;
    if (gone > 0 && big * 0.62 + small * 0.38 + 0.26 * Math.min(1, q) - 0.06 < gone * 1.12) return null;                                       // (it tears, first in the middle)
    const hot = 1.42 - 1.18 * t - 0.50 * q * q + (big - 0.5) * 0.62 + (small - 0.5) * 0.24 - dy * 0.10; if (q > edge - 1.6 / grow && t < 0.45) return hot > 0.75 ? R[3] : R[4]; return heatOf(R, hot);
  };
}
// ---- something burning as it flies: its head, and the flame it drags along. way: where it's going (in radians). f: the moment (it goes round after 6) ----
const WAYS = 32;
export function drawBolt(ctx, x, y, way, f, wide, long, C) {
  const R = ramp(C), k = ((Math.round(way / 6.2832 * WAYS) % WAYS) + WAYS) % WAYS, a = k / WAYS * 6.2832, c = Math.cos(a), s = Math.sin(a), pad = wide + 3, tx = -c * long, ty = -s * long, x0 = Math.floor(Math.min(-pad, tx - 3)), y0 = Math.floor(Math.min(-pad, ty - 3)), x1 = Math.ceil(Math.max(pad, tx + 3)), y1 = Math.ceil(Math.max(pad, ty + 3)); f = ((f % 6) + 6) % 6;
  const p = make('f' + [k, f, wide, long].join() + R.key, x1 - x0 + 1, y1 - y0 + 1, (X, Y) => {
    const px = X + x0, py = Y + y0, u = -(px * c + py * s), v0 = -px * s + py * c, n = noise(), back = clamp1(u / long), v = v0 - Math.sin(u * 0.24 - f * 1.0472) * back * wide * 0.42; let q;                       // (u: how far behind the head, v: how far to the side)
    if (u > long) return null; const half = u < 0 ? wide : Math.max(0.9, wide * (1 - back) ** 0.72); q = u < 0 ? Math.sqrt(u * u + v0 * v0) / wide : Math.abs(v) / half;
    const nn = n[((Math.floor(v * 1.5) + 32) & M) * N + ((Math.floor(u * 1.1) - Math.round(f * 10.667)) & M)]; if (q > 1.05 + (nn - 0.5) * (0.35 + back * 1.3)) return null; if (back > 0.3 && nn < (back - 0.3) * 0.75) return null;
    return heatOf(R, 1.30 - q * q * 0.80 - back * 0.86 + (nn - 0.5) * (0.30 + 0.35 * back));
  });
  ctx.drawImage(p, Math.round(x) + x0, Math.round(y) + y0);
}
// ---- a puff of smoke or dust, s across: rounder than a cross, lit from above, and worn through as it thins (worn: 0 to 3) ----
// (Few sizes on purpose: a puff grows a dot at a time, and each size of each colour is a picture of its own.)
export function puffPic(s, col, worn, kind) {
  s = s < 6 ? s : s < 14 ? (s + 1) & ~1 : Math.round(s / 4) * 4; const key = 'p' + s + col + worn + kind; let have = KEPT.get(key); if (have) return have;
  const w = s + 2, n = noise(), r = s / 2, o = kind * 23 + s * 5, c = rgb(col), T = [1.16, 1, 0.80].map(k => [255, 170].map(a => [...c.map(v => Math.min(255, v * k)), a])); return make(key, w, w, (x, y) => {
    const dx = (x - w / 2 + 0.5) / r, dy = (y - w / 2 + 0.5) / r, q = Math.sqrt(dx * dx + dy * dy); if (q > 1.25) return null; const big = n[(((y * 3 >> 2) + o) & M) * N + (((x * 3 >> 2) + o * 3) & M)], small = n[((y * 2 + o) & M) * N + ((x * 2 + o) & M)];
    if (s > 3 && q > 1.0 + (big - 0.5) * 0.55) return null; if (worn && big * 0.5 + small * 0.5 - q * 0.12 < worn * 0.215) return null;
    const l = -dy * 0.75 - dx * 0.35 + (big - 0.5) * 0.9; return T[l > 0.42 ? 0 : l < -0.42 ? 2 : 1][q > 0.86 ? 1 : 0];
  });
}
// ---- burnt ground: black in the middle, thinning out in streaks, no edge anywhere ----
export function drawScorch(ctx, x, y, r, kind = 0) {
  const rr = Math.round(r), w = Math.ceil(rr * 2.9) | 1, h = Math.ceil(rr * 1.95) | 1, p = make('s' + rr + '.' + kind, w, h, (X, Y) => {
    const n = noise(), dx = (X - (w >> 1)) / rr, dy = (Y - (h >> 1)) / (rr * 0.66), q = Math.sqrt(dx * dx + dy * dy); if (q > 1.42) return null; const a = Math.atan2(dy, dx), ray = 0.5 + 0.5 * Math.sin(a * 7 + kind * 2 + 1.6 * Math.sin(a * 3 + kind)), big = n[(((Y >> 1) + kind * 13) & M) * N + ((X >> 1) & M)], small = n[((Y * 2 + 7) & M) * N + ((X * 2 + kind * 9) & M)];
    const soft = n[((Y >> 2) + 9 & M) * N + ((X >> 2) + kind * 7 & M)], d = 1.0 - q * (1.26 - 0.34 * ray) + (big - 0.5) * 0.24 + (small - 0.5) * 0.34 + (soft - 0.5) * 0.12; if (d <= 0) return null; const by = BAYER[(Y & 3) * 4 + (X & 3)], al = Math.floor(Math.min(1, d * 1.55) * 5 + by) / 5; if (al <= 0) return null;
    return d > 0.55 && small > 0.72 ? [58, 44, 38, al * 200] : [24, 16, 13, al * 190];
  }); ctx.drawImage(p, Math.round(x) - (w >> 1), Math.round(y) - (h >> 1));
}
export const Look = { lit: false, puffs: false, PUFF: 4 };                       // (lit: Windows, in a match: the chip lights the ground, so no painted light. puffs: it draws the smoke too, from this size up)
// ---- light on the ground, for a version with no light of its own: strongest in the middle, thinning out dot by dot ----
export function drawShine(ctx, x, y, rx, ry, col) {
  rx = Math.max(2, Math.round(rx / 2) * 2); ry = Math.max(1, Math.round(ry)); const c = rgb(col), w = rx * 2 + 1, h = ry * 2 + 1, p = make('g' + [rx, ry, col].join(), w, h, (X, Y) => { const dx = (X - rx) / rx, dy = (Y - ry) / ry, q = 1 - dx * dx - dy * dy; if (q <= 0) return null; const al = Math.floor(q * 4 + BAYER[(Y & 3) * 4 + (X & 3)]) / 4; return al > 0 ? [c[0], c[1], c[2], al * 255] : null; });
  ctx.drawImage(p, Math.round(x) - rx, Math.round(y) - ry);
}
// ---- frozen ground, r across: rime with a crumbling edge, cracks through it. K: a frost's colours, brightest first. big: how much of it there is yet (0 to 1) ----
export function drawRime(ctx, x, y, r, K, big = 1) {
  const w = Math.ceil(r * 2.24) | 1, h = Math.ceil(r * 1.62) | 1, A = K.map(rgb), p = make('r' + r + K.join(), w, h, (X, Y) => {
    const n = noise(), dx = (X - (w >> 1)) / r, dy = (Y - (h >> 1)) / (r * 0.72), q = Math.sqrt(dx * dx + dy * dy); if (q > 1.12) return null; const big_ = n[((Y >> 1) & M) * N + ((X >> 1) & M)], small = n[((Y * 2) & M) * N + ((X * 2) & M)], slow = n[((Y / 3 | 0) & M) * N + (((X / 3 | 0) + 20) & M)], edge = 1 + (big_ - 0.5) * 0.10 + (small - 0.5) * 0.12; if (q > edge) return null;
    const rim = edge - q < 0.055 + 0.05 * big_, a = Math.atan2(dy, dx) + (slow - 0.5) * 0.5, crack = q > 0.12 && Math.abs(((a / 6.2832 * 7 + 10) % 1) - 0.5) < 0.010 / q + 0.004 || Math.abs(slow - 0.5) < 0.014; if (crack) return [...A[0], 225];
    const d = (rim ? 0.78 : 0.34 + 0.24 * (1 - q)) + (big_ - 0.5) * 0.28, al = Math.floor(clamp1(d) * 6 + BAYER[(Y & 3) * 4 + (X & 3)]) / 6; if (al <= 0) return null; const c = rim && small > 0.4 ? A[1] : big_ > 0.6 ? A[1] : A[2]; return [c[0], c[1], c[2], al * 185];
  }); const W = Math.max(1, Math.round(w * big)), H = Math.max(1, Math.round(h * big)); ctx.drawImage(p, Math.round(x - W / 2), Math.round(y - H / 2), W, H);
}
// ---- a ring running outward: a thin broken line, not a string of beads ----
export function drawWave(ctx, x, y, rx, ry, col, thick = 1, seed = 0) {
  const n = noise(), m = Math.min(130, Math.ceil(rx * 2.3)); ctx.fillStyle = col; for (let i = 0; i < m; i++) { if (n[((seed * 7 + 3) & M) * N + ((i * 64 / m | 0) & M)] < 0.24) continue; const a = i / m * 6.2832; ctx.fillRect(Math.round(x + Math.cos(a) * rx) - (thick >> 1), Math.round(y + Math.sin(a) * ry), Math.abs(Math.sin(a)) > 0.5 ? thick + 2 : thick, thick); }
}
// ---- a shaft of light standing on the ground, soft at the sides and lost toward the top; thin at the foot, so whoever stands in it can be seen ----
export function drawShaft(ctx, x, y, wide, tall, cols) {
  const w = Math.max(1, Math.round(wide / 2) * 2 + 1), A = cols.map(rgb), p = make('l' + [w, tall, ...cols].join(), w, tall, (X, Y) => { const q = Math.abs(X - (w >> 1)) / (w / 2), up = 1 - Y / tall, d = (1 - q * q) * (1 - up * up) * (0.30 + 0.65 * clamp1((up * tall - 14) / 14)), al = Math.floor(clamp1(d) * 6 + BAYER[(Y & 3) * 4 + (X & 3)]) / 6; if (al <= 0) return null; const c = q < 0.28 ? A[0] : q < 0.62 ? A[1] : A[2]; return [c[0], c[1], c[2], al * (q < 0.28 ? 150 : 120)]; });
  ctx.drawImage(p, Math.round(x) - (w >> 1), Math.round(y) - tall);
}

// ---- the big ones made ahead, a picture every few frames, so the first burst of a match doesn't hold anything up ----
let soon = null; const kept = drawn => drawn({ drawImage() {}, fillRect() {} });      // (makes the picture, shows it nowhere)
export function blazeAhead(rime, frost) {
  if (!soon) { soon = [() => noise(), () => kept(c => drawRime(c, 0, 0, rime, frost))]; for (const r of [40, 15]) for (let i = 0; i < BURSTS; i++) soon.push(() => burstPic(r, i)); for (let k = 0; k < 4; k++) soon.push(() => kept(c => drawScorch(c, 0, 0, 27, k))); for (let f = 0; f < 6; f++) soon.push(() => kept(c => drawBolt(c, 0, 0, Math.PI / 2, f, 9, 62, FLARE))); }
  const next = soon.shift(); if (next) next();
}
