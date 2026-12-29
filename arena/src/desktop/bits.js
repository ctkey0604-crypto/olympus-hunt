// EMBERS, SPARKS, SNOW, SAND, POLLEN, FIREFLIES (Windows): thousands of them, each kind with a way of moving of its own, on top of the game's own
// particles. They're only air: nothing here ever covers a fighter for long, and none is bigger than two picture pixels.

import { piecesOf } from '../client/pieces.js';
import { T } from '../shared/map.js';
import { TEAMS } from '../shared/data.js';
import { sizeOf } from '../shared/build.js';
import { clamp } from '../shared/util.js';

const MAX = 4096, N = 12;                                // N numbers each: x y z vx vy vz life max kind size seed team
export const Bits = { n: 0, d: new Float32Array(MAX * N), out: new Float32Array(MAX * 8), cap: 2400 };
const R = Math.random, K = { ember: 0, spark: 1, pollen: 2, fly: 3, snow: 4, sand: 5, leaf: 6, ash: 7, moth: 8 };
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(v => v ** 2.2); };
const FLAME = TEAMS.map(t => t.flame.map(hex)), DYED = [], WARM = [hex('#ff5a1c'), hex('#ff9a3c'), hex('#ffe08a')], LEAF = [hex('#6d9a3e'), hex('#c8a03a'), hex('#b8682a')], DUNE = hex('#e8cc94'), WHITE = [0.86, 0.93, 1];
function put(kind, x, y, z, vx, vy, vz, max, size = 1, team = -1) {
  if (Bits.n >= Bits.cap) return; const i = Bits.n++ * N, d = Bits.d;
  d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = vx; d[i + 4] = vy; d[i + 5] = vz; d[i + 6] = max; d[i + 7] = max; d[i + 8] = kind; d[i + 9] = size; d[i + 10] = R() * 100; d[i + 11] = team;
}
const seen = new WeakSet();
export function clearBits() { Bits.n = 0; }
// Sparks in the colours of what burst: a skin's fire, or magic (team -2 and down: which of DYED). They were always orange, whatever it was.
const ARC = ['#9c6ef2', '#cba8ff', '#ffffff'], dyed = (cols) => { const key = cols.join(); let i = DYED.findIndex(d => d.key === key); if (i < 0) { i = DYED.length < 24 ? DYED.length : 0; const d = cols.map(hex); d.key = key; DYED[i] = d; } return -2 - i; };
// What the world gives off this frame. much: how far the slider is up (0 to 1). hour: as in hours.js.
export function feedBits(m, fx, x0, y0, w, h, dt, t, much, hour, wind) {
  const often = n => { const v = n * dt * much; return Math.floor(v) + (R() < v % 1 ? 1 : 0); }, near = (x, y, p = 30) => x > x0 - p && x < x0 + w + p && y > y0 - p && y < y0 + h + p, TS = m.map.tile, land = m.map.land, area = (w * h) / 130000;
  Bits.cap = Math.min(MAX - 8, Math.round(300 + 3600 * much));
  for (const b of piecesOf(m)) {
    const s = sizeOf(b.kind) * TS, x = b.tx * TS + s / 2, y = b.ty * TS + s; if (!near(x, y)) continue;
    if (b.kind === 'hearth') { const k = 0.4 + 0.6 * b.hp / b.maxHp; for (let i = often(20 * k); i > 0; i--) put(K.ember, x + (R() - 0.5) * 9, y - 6, 8 + R() * 8, (R() - 0.5) * 10, (R() - 0.5) * 4, 20 + R() * 34, 1.2 + R() * 1.9, R() < 0.16 ? 2 : 1, b.team); if (hour > 0.8 && land !== 'snow') for (let i = often(1.1 * Math.min(1, (hour - 0.8) * 1.5)); i > 0; i--) put(K.moth, x + (R() - 0.5) * 70, y + (R() - 0.5) * 34, 18 + R() * 18, x, y - 6, 0, 5 + R() * 6, 1); for (let i = often(1.4); i > 0; i--) put(K.ash, x, y - 6, 20, (R() - 0.5) * 8, 0, 16 + R() * 12, 3 + R() * 2); }
    else if (b.kind === 'armory') { for (let i = often(3.2); i > 0; i--) put(K.ember, x + 9, y - 6, 34, (R() - 0.5) * 6, 0, 14 + R() * 16, 0.9 + R(), 1); }
    else if (b.kind === 'turret') for (let i = often(3); i > 0; i--) put(K.ember, x + (R() - 0.5) * 6, y, 44, (R() - 0.5) * 8, 0, 12 + R() * 14, 0.8 + R() * 0.8, 1, b.team);
  }
  for (const f of m.fires) if (near(f.x, f.y)) for (let i = often(f.hot ? 14 : 46); i > 0; i--) { const a = R() * 6.28, d = f.r * Math.sqrt(R()); put(K.ember, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d * 0.55, 4 + R() * 6, (R() - 0.5) * 16, (R() - 0.5) * 6, 26 + R() * 44, 0.8 + R() * 1.5, R() < 0.2 ? 2 : 1); }
  for (const b of fx.booms) if (!seen.has(b)) { seen.add(b); if (!near(b.x, b.y, 60) || b.life > b.max) { if (b.life > b.max) seen.delete(b); continue; } const C = b.cols ? b.cols(t) : null, dye = C ? dyed([C[3], C[2], C[1]]) : b.arcane ? dyed(ARC) : -1; for (let i = Math.round(b.r * 3.2 * much); i > 0; i--) { const a = R() * 6.28, v = 40 + R() * 150; put(R() < 0.6 ? K.spark : K.ember, b.x, b.y + 6, 6 + R() * 8, Math.cos(a) * v, Math.sin(a) * v * 0.6, 40 + R() * 130, 0.5 + R() * 1.1, R() < 0.35 ? 2 : 1, dye); } }
  for (const q of fx.clash) if (!seen.has(q)) { seen.add(q); for (let i = Math.round(4 + 8 * much); i > 0; i--) { const a = q.a + (R() - 0.5) * 2.2, v = 40 + R() * 120; put(K.spark, q.x + Math.cos(q.a) * 6, q.y + Math.sin(q.a) * 5 + 5, 7 + R() * 5, Math.cos(a) * v, Math.sin(a) * v * 0.6, 20 + R() * 90, 0.25 + R() * 0.6, 1); } }      // sparks that fly off, fall and bounce
  // the air of each land
  if (land === 'snow') { for (let i = often(150 * area); i > 0; i--) put(K.snow, x0 + R() * (w + 120) - 20, y0 + R() * (h + 60), 90 + R() * 60, -14 - R() * 16 - wind * 10, 0, -22 - R() * 20, 6, R() < 0.3 ? 2 : 1); }
  else if (land === 'desert') { for (let i = often(60 * area * (0.6 + wind * 0.8)); i > 0; i--) put(K.sand, x0 + R() * w - 40, y0 + R() * h, 1 + R() * 14, 60 + R() * 90, -3 + R() * 6, 0, 1.2 + R() * 1.4, 1); }
  else {
    const day = clamp(1.5 - hour, 0, 1), eve = clamp(hour - 0.9, 0, 1);
    for (let i = often(15 * area * day); i > 0; i--) put(K.pollen, x0 + R() * w, y0 + R() * h, 6 + R() * 40, 3 + R() * 9, (R() - 0.5) * 4, (R() - 0.5) * 3, 4 + R() * 4, 1);
    for (let i = often(10 * area * eve); i > 0; i--) { const x = x0 + R() * w, y = y0 + R() * h, v = m.map.tiles[Math.floor(y / TS) * m.map.n + Math.floor(x / TS)]; if (v === T.FOREST || v === T.BUSH || v === T.TREE || R() < 0.25) put(K.fly, x, y, 5 + R() * 18, 0, 0, 0, 4 + R() * 5, 1); }
    for (let i = often(7); i > 0; i--) { const tx = Math.floor((x0 + R() * w) / TS), ty = Math.floor((y0 + R() * h * 1.1) / TS); if (tx >= 0 && ty >= 0 && tx < m.map.n && ty < m.map.n && m.map.tiles[ty * m.map.n + tx] === T.TREE) put(K.leaf, tx * TS + R() * 16, (ty + 1) * TS, 26 + R() * 14, 8 + wind * 14, 0, -6, 4 + R() * 3, 2); }
  }
}
// Moves them all on, and writes them out for the chip: x, y (on the map, lifted by its height), size, 0, then its colour and how solid (over 1: it shines).
export function stepBits(dt, t, wind) {
  const d = Bits.d, o = Bits.out; let n = 0;
  for (let j = 0; j < Bits.n; j++) {
    const i = j * N; d[i + 6] -= dt; if (d[i + 6] <= 0) continue; const k = d[i + 8], s = d[i + 10]; let a = d[i + 6] / d[i + 7], up = 1;
    if (k === K.ember || k === K.ash) { d[i + 3] += (Math.sin(t * 2.6 + s) * 16 + 9 * wind - d[i + 3]) * dt * 1.6; d[i + 5] += (14 - d[i + 5]) * dt * 0.9; }
    else if (k === K.spark) { d[i + 5] -= 330 * dt; if (d[i + 2] < 0) { d[i + 2] = 0; d[i + 5] *= -0.45; d[i + 3] *= 0.6; d[i + 4] *= 0.6; } }
    else if (k === K.pollen || k === K.fly) { const q = k === K.fly ? 13 : 5; d[i + 3] += (Math.sin(t * 0.9 + s) * q + (k === K.pollen ? 6 * wind + 3 : 0) - d[i + 3]) * dt; d[i + 4] += (Math.cos(t * 0.7 + s * 1.7) * q * 0.6 - d[i + 4]) * dt; d[i + 5] += (Math.sin(t * 1.3 + s * 2.3) * 5 - d[i + 5]) * dt; }
    else if (k === K.moth) { const q = t * (1.7 + (s % 1)) + s, r = 13 + 9 * Math.sin(t * 0.8 + s * 3); d[i] = d[i + 3] + Math.cos(q) * r + Math.sin(t * 11 + s) * 2.2; d[i + 1] = d[i + 4] + Math.sin(q) * r * 0.5; d[i + 2] = 20 + 9 * Math.sin(t * 1.9 + s * 2) + Math.sin(t * 13 + s * 5) * 1.6; }
    else if (k === K.snow) { d[i + 3] += Math.sin(t * 1.6 + s) * 10 * dt; if (d[i + 2] <= 0) { d[i + 2] = 0; d[i + 5] = 0; d[i + 3] = 0; d[i + 6] = Math.min(d[i + 6], 0.7); } }
    else if (k === K.leaf) { d[i + 3] = Math.sin(t * 2.4 + s) * 16 + 10 * wind + 5; d[i + 5] = -7 - 4 * Math.sin(t * 4.8 + s * 2); if (d[i + 2] <= 0) { d[i + 2] = 0; d[i + 3] = 0; d[i + 5] = 0; } }
    if (k !== K.moth) { d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt; }
    if (n !== j) for (let q = 0; q < N; q++) d[n * N + q] = d[i + q];
    const e = n * N, z = n * 8; let c = WHITE, al = 1, size = d[e + 9];
    if (k === K.ember || k === K.spark) { const w = d[e + 11], F = w >= 0 ? FLAME[w] : w < -1 ? DYED[-2 - w] : WARM; c = a > 0.7 ? F[2] : a > 0.32 ? F[1] : F[0]; al = 1 + Math.min(1, a * 3) * (Math.sin(t * 17 + s * 9) > -0.75 ? 1 : 0.35); if (a < 0.4) size = 1; }
    else if (k === K.ash) { c = [0.2, 0.18, 0.17]; al = 0.5 * Math.min(1, a * 3); }
    else if (k === K.pollen) { c = [1, 0.86, 0.46]; al = 1 + 0.42 * Math.sin(Math.min(1, a) * 3.14) * (0.6 + 0.4 * Math.sin(t * 2 + s)); }
    else if (k === K.fly) { c = [0.62, 1, 0.22]; const b = Math.sin(t * 2.1 + s * 3); al = 1 + clamp(b * 1.4 - 0.1, 0, 1) * Math.min(1, a * 5); }
    else if (k === K.moth) { c = [0.92, 0.80, 0.58]; al = 1 + 0.62 * Math.min(1, a * 5, (1 - a) * 6) * (Math.sin(t * 34 + s) > -0.2 ? 1 : 0.45); }
    else if (k === K.snow) al = 0.85 * Math.min(1, a * 8, (1 - a) * 12);
    else if (k === K.sand) { c = DUNE; al = 0.42 * Math.sin(a * 3.14); }
    else if (k === K.leaf) { c = LEAF[Math.floor(s) % 3]; al = Math.min(1, a * 5); if (Math.sin(t * 5 + s) > 0.2) size = 1; }
    o[z] = d[e]; o[z + 1] = d[e + 1] - d[e + 2]; o[z + 2] = size; o[z + 3] = 0; o[z + 4] = c[0]; o[z + 5] = c[1]; o[z + 6] = c[2]; o[z + 7] = al * up;
    n++;
  }
  Bits.n = n;
}
