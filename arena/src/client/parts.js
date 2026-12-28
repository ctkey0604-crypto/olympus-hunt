// PARTICLES: small moving bits, drawn as pixels. Each kind moves and looks its own way:
//   chip    a sliver of wood or stone: tumbles, bounces, comes to rest
//   spark   a bright streak, gone in a blink
//   ember   floats up off a fire, swaying, and cools from yellow to red
//   smoke   a soft puff that swells and drifts off on the wind
//   dust    a low puff, kicked up from the ground
//   leaf    flutters down, side to side
//   mote    a glowing speck in a team's colour, rising
//   star    the flash where a blow lands
//   (none)  a plain bit that flies and falls
// How many there may be depends on the device, and on how smoothly the game is running (setBudget).

import { piecesOf } from './pieces.js';
import { Land, SNOW } from './land.js';
import { T } from '../shared/map.js';
import { PIECES, TEAMS } from '../shared/data.js';
import { sizeOf } from '../shared/build.js';

export const B = { max: 600, k: 1 };                            // the most at once, and how many of the ones asked for are made
// slow: a phone; fps: what it's managing. Fewer when it struggles, more again when it doesn't.
export function setBudget(slow, fps) {
  const top = slow ? 0.65 : 1, want = fps && fps < 38 ? 0.2 : fps && fps < 54 ? 0.4 : top;
  B.k += (Math.min(top, want) - B.k) * 0.3; B.max = Math.round((slow ? 300 : 600) * Math.max(0.4, B.k / top));
}
const R = Math.random, any = a => a[(R() * a.length) | 0];
const room = (P, n) => { const w = n * B.k, c = Math.floor(w) + (R() < w % 1 ? 1 : 0); return Math.max(0, Math.min(c, B.max - P.length)); };
export const WOOD = ['#8a5a34', '#c09a63', '#6b4528', '#d8b98a'];
export const STONE = ['#a39d91', '#77716a', '#cfc9bc'];
export const EARTH = ['#c8b48a', '#a8946a', '#b8a47c'];
export const LEAF = ['#5a8634', '#6d9a3e', '#35521f', '#8a9a3c'];
export const FIRE = ['#fff0b0', '#ffd463', '#ff9a3c', '#ff7a2b'];
export const SMOKE = ['#d3cbbd', '#b4aca0', '#958d83'];

// Plain bits thrown out all round.
export function burst(P, x, y, n, cols, speed = 60, z = 6, size = 1) {
  for (let i = room(P, n); i > 0; i--) {
    const a = R() * Math.PI * 2, s = speed * (0.3 + R() * 0.7);
    P.push({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 30 + R() * 60, g: 220, life: 0.35 + R() * 0.35, max: 0.7, col: any(cols), s: size + (R() < 0.3 ? 1 : 0) });
  }
}
// Chips, thrown towards dir (wide: how far to each side; 7 = all round).
export function chips(P, x, y, z, n, cols, dir = 0, wide = 7, speed = 70) {
  for (let i = room(P, n); i > 0; i--) {
    const a = dir + (R() - 0.5) * wide, s = speed * (0.35 + R() * 0.8), l = 0.5 + R() * 0.5;
    P.push({ k: 'chip', x, y, z: z + R() * 4, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 25 + R() * 65, g: 260, life: l, max: l, col: any(cols), s: R() < 0.5 ? 4 : 3, r: R() * 4, w: 8 + R() * 14 });
  }
}
export function sparks(P, x, y, z, n, dir = 0, wide = 7, speed = 130, cols = FIRE) {
  for (let i = room(P, n); i > 0; i--) { const a = dir + (R() - 0.5) * wide, s = speed * (0.4 + R() * 0.8), l = 0.12 + R() * 0.16; P.push({ k: 'spark', x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: 10 + R() * 50, g: 160, life: l, max: l, col: any(cols), s: 1 }); }
}
export function dust(P, x, y, n, speed = 26, cols = EARTH, size = 3) {
  if (Land.snow && cols === EARTH) cols = SNOW;
  for (let i = room(P, n); i > 0; i--) { const a = R() * Math.PI * 2, s = speed * (0.4 + R() * 0.7), l = 0.4 + R() * 0.35; P.push({ k: 'dust', x: x + Math.cos(a) * 2, y: y + Math.sin(a), z: 1, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.55, vz: 3 + R() * 5, g: 0, life: l, max: l, col: any(cols), s: size * (0.7 + R() * 0.6) }); }
}
export function smoke(P, x, y, z, n, size = 4, cols = SMOKE, spread = 3) {
  for (let i = room(P, n); i > 0; i--) { const l = 0.9 + R() * 1; P.push({ k: 'smoke', x: x + (R() - 0.5) * spread, y: y + (R() - 0.5) * 2, z, vx: 4 + R() * 6, vy: 0, vz: 13 + R() * 11, g: 0, life: l, max: l, col: any(cols), s: size * (0.7 + R() * 0.6), r: R() * 9 }); }
}
export function embers(P, x, y, z, n, cols = FIRE, spread = 8, up = 24) {
  for (let i = room(P, n); i > 0; i--) { const l = 0.7 + R() * 1.1; P.push({ k: 'ember', x: x + (R() - 0.5) * spread, y: y + (R() - 0.5) * 2, z, vx: (R() - 0.5) * 8, vy: 0, vz: up * (0.6 + R() * 0.7), g: 0, life: l, max: l, col: any(cols), s: R() < 0.45 ? 2 : 1, r: R() * 9 }); }
}
export function leaves(P, x, y, z, n, spread = 14, cols = LEAF) {
  if (Land.snow && cols === LEAF) { for (let i = room(P, n); i > 0; i--) P.push({ k: 'dust', x: x + (R() - 0.5) * spread, y, z: z * (0.6 + R() * 0.5), vx: (R() - 0.5) * 8, vy: 0, vz: -6, g: 60, life: 0.7, max: 0.7, col: SNOW[(R() * 2) | 0], s: 2 }); return; }   // (snow shaken off the branches)
  for (let i = room(P, n); i > 0; i--) { const l = 1.6 + R() * 1.4; P.push({ k: 'leaf', x: x + (R() - 0.5) * spread, y: y + (R() - 0.5) * 3, z: z * (0.7 + R() * 0.5), vx: 3 + R() * 5, vy: 0, vz: 4, g: 40, life: l, max: l, col: any(cols), s: 2, r: R() * 9 }); }
}
export function motes(P, x, y, n, cols, r = 6, up = 34) {
  for (let i = room(P, n); i > 0; i--) { const a = R() * Math.PI * 2, l = 0.6 + R() * 0.7; P.push({ k: 'mote', x: x + Math.cos(a) * r * R(), y: y + Math.sin(a) * r * 0.5 * R(), z: R() * 10, vx: Math.cos(a) * 5, vy: 0, vz: up * (0.6 + R() * 0.8), g: 0, life: l, max: l, col: any(cols), s: R() < 0.3 ? 2 : 1, r: R() * 9 }); }
}
export function star(P, x, y, z, col = '#ffffff', s = 4) { if (P.length < B.max) P.push({ k: 'star', x, y, z, vx: 0, vy: 0, vz: 0, g: 0, life: 0.1, max: 0.1, col, s }); }

// One frame of moving.
export function stepParts(P, dt) {
  let j = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i]; p.life -= dt; if (p.life <= 0) continue;
    P[j++] = p;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.g * dt;
    if (p.k === 'chip') p.r += p.w * dt;                // tumbling
    else if (p.k === 'smoke' || p.k === 'dust') { const d = Math.exp(-dt * (p.k === 'dust' ? 5 : 0.8)); p.vx = p.k === 'smoke' ? p.vx * d + 7 * (1 - d) : p.vx * d; p.vy *= d; }
    else if (p.k === 'ember' || p.k === 'mote') { p.r += dt; p.x += Math.sin(p.r * 5) * 7 * dt; }
    else if (p.k === 'leaf') { p.r += dt; if (p.z > 0) { p.x += Math.sin(p.r * 4.4) * 16 * dt; p.vz = Math.max(p.vz, -13); } }
    if (p.z < 0) { p.z = 0; if (p.k === 'leaf') p.vx = p.vz = p.g = 0; else { p.vz *= -0.35; p.vx *= 0.6; p.vy *= 0.6; if (p.w) p.w *= 0.4; } }
  }
  P.length = j;
}

// A round-ish puff, s pixels across, each size and colour drawn once.
const puffArt = new Map();
function puff(s, col) {
  const key = s + col; let c = puffArt.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), q = Math.max(1, Math.round(s * 0.3));
  g.fillStyle = col; g.fillRect(0, q, s, s - q * 2); g.fillRect(q, 0, s - q * 2, s);
  puffArt.set(key, c); return c;
}

// Drawing. (smoke and dust are soft: a cross of three boxes reads as round at this size)
export function drawParts(ctx, P, seen) {
  for (const p of P) {
    const x = Math.round(p.x), y = Math.round(p.y - p.z);
    if (!seen(p.x, p.y - p.z, 12)) continue;
    const a = p.life / p.max; ctx.fillStyle = p.col;
    if (p.k === 'smoke' || p.k === 'dust') {
      const s = Math.max(1, Math.round(p.k === 'smoke' ? p.s * (0.7 + (1 - a) * 1.4) : p.s * (0.5 + (1 - a))));
      ctx.globalAlpha = (p.k === 'smoke' ? 0.5 : 0.6) * Math.min(1, a * 1.5);
      if (s < 3) ctx.fillRect(x, y, s, s); else { const c = puff(s, p.col); ctx.drawImage(c, x - (s >> 1), y - (s >> 1)); }
    } else if (p.k === 'chip') {
      const f = Math.floor(p.r) & 3; ctx.globalAlpha = Math.min(1, a * 3);
      const bit = d => { if (f === 0) ctx.fillRect(x - 1, y + d, p.s, d ? 1 : 2); else if (f === 2) ctx.fillRect(x + d, y - 1, d ? 1 : 2, p.s); else { ctx.fillRect(x, y + d, 2, 2); ctx.fillRect(x + (f === 1 ? 1 : -1), y - 1 + d, 2, 2); } };
      if (B.k > 0.5) { const al = ctx.globalAlpha; ctx.fillStyle = '#1c1512'; ctx.globalAlpha = al * 0.55; bit(2); ctx.globalAlpha = al; ctx.fillStyle = p.col; } bit(0);   // (a dark edge under it, so it shows on grass)
    } else if (p.k === 'spark') {
      ctx.globalAlpha = Math.min(1, a * 2);
      for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(p.x - p.vx * 0.011 * i), Math.round(p.y - p.z - (p.vy - p.vz) * 0.011 * i), i < 2 ? 2 : 1, 1);
    } else if (p.k === 'ember') {
      ctx.globalAlpha = Math.min(1, a * 2) * (Math.sin(p.r * 23) > -0.6 ? 1 : 0.35);
      if (a < 0.35 && p.col[1] === 'f') ctx.fillStyle = '#d9493b';
      ctx.fillRect(x, y, p.s, p.s);
    } else if (p.k === 'leaf') {
      ctx.globalAlpha = Math.min(1, a * 4); if (Math.sin(p.r * 4.4) > 0) ctx.fillRect(x - 1, y, 3, 2); else { ctx.fillRect(x, y, 2, 1); ctx.fillRect(x + 1, y - 1, 2, 1); }
    } else if (p.k === 'mote') {
      ctx.globalAlpha = Math.min(1, a * 1.8); ctx.fillRect(x, y, p.s, p.s); ctx.globalAlpha *= 0.25; ctx.fillRect(x - 1, y - 1, p.s + 2, p.s + 2);
    } else if (p.k === 'star') {
      const s = Math.round(p.s * (0.5 + a * 0.5)); ctx.globalAlpha = Math.min(1, a * 2);
      ctx.fillRect(x - s, y, s * 2 + 1, 1); ctx.fillRect(x, y - s, 1, s * 2 + 1); ctx.fillRect(x - 1, y - 1, 3, 3);
    } else { ctx.globalAlpha = Math.min(1, Math.max(0, a * 1.5)); ctx.fillRect(Math.round(p.x - p.s / 2), Math.round(p.y - p.z - p.s / 2), p.s, p.s); }
  }
  ctx.globalAlpha = 1;
}

// Lapping flames, w pixels wide and up to h tall, standing at (cx, y): dark edge, then deep, bright and pale.
// Each size and colour is drawn once, as a loop of 14 pictures; after that a flame costs one drawImage.
const LOOP = 14, flameArt = new Map();
// A flame's pictures, one per step of its flicker: each made the first time it's shown, then kept. (A fire's height
// follows how big it's grown, or a Hearth's health, so new sizes come up mid-match: making all 14 at once was a stall.)
function flamePics(w, h, cols) {
  let byCols = flameArt.get(cols);                     // (by the colours list itself, then a number: no string built per flame per frame)
  if (!byCols) { if (flameArt.size > 32) flameArt.clear(); flameArt.set(cols, byCols = new Map()); }   // (online, a colours list can arrive anew: never let it pile up)
  const key = w * 1000 + h; let F = byCols.get(key); if (F) return F;
  F = new Array(LOOP).fill(null); F.w = w; F.h = h; F.cols = cols;
  byCols.set(key, F); return F;
}
function flamePic(F, f) {
  if (F[f]) return F[f];
  const { w, h, cols } = F, half = (w - 1) / 2, top = Math.ceil(h * 1.2) + 1, turn = Math.PI * 2 / LOOP;
  const c = document.createElement('canvas'); c.width = w + 2; c.height = top; const g = c.getContext('2d'), H = [];
  for (let i = 0; i < w; i++) {
    const u = (i - half) / (half + 0.6), lick = 0.62 + 0.23 * Math.sin(f * turn * 2 + i * 1.15) + 0.2 * Math.sin(f * turn * 3 - i * 1.9) + 0.1 * Math.sin(f * turn * 5 + i * 3.1);
    H.push(Math.max(1, Math.round(h * Math.max(0.1, 1 - u * u) * lick)));
  }
  g.fillStyle = '#1c1512'; for (let i = 0; i < w; i++) g.fillRect(i, top - H[i] - 1, 3, H[i] + 1);
  [[1, 0], [0.68, 1], [0.36, 2]].forEach(([k, q]) => { g.fillStyle = cols[q]; for (let i = q; i < w - q; i++) { const n = Math.round(H[i] * k); if (n > 0) g.fillRect(i + 1, top - n, 1, n); } });
  return (F[f] = c);
}
export function flames(ctx, cx, y, w, h, t, cols, seed = 0) {
  const F = flamePics(w, Math.max(2, Math.round(h)), cols), c = flamePic(F, Math.floor(t * 18 + seed * 5) % LOOP);
  ctx.drawImage(c, Math.round(cx - w / 2) - 1, Math.round(y) - c.height);
}

// A HEARTH'S FIRE: a bonfire, not a candle. Tongues of flame climb, sway, thin out and tear loose at the top; a pale heart at the bottom. k: how
// big it burns (0 to 1: how whole the Hearth is). Worked out once for each colour and size, as a loop of 18 pictures, each made the first time it's shown.
const BON = 18, BW = 27, BH = 44, bonArt = new Map();
const lat = (x, y, s) => { let n = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const smoothNoise = (x, y, per, s) => { const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), w = q => ((q % per) + per) % per; const p = (i, j) => lat(xi + i, w(yi + j), s); return (p(0, 0) * (1 - a) + p(1, 0) * a) * (1 - b) + (p(0, 1) * (1 - a) + p(1, 1) * a) * b; };
const darker = (h, k) => { const n = parseInt(h.slice(1), 16); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v * k).toString(16).padStart(2, '0')).join(''); };
function bonPic(cols, lvl, f) {
  let L = bonArt.get(cols); if (!L) { if (bonArt.size > 16) bonArt.clear(); bonArt.set(cols, L = []); } const F = L[lvl] || (L[lvl] = []); if (F[f]) return F[f];
  const c = document.createElement('canvas'); c.width = BW; c.height = BH; const g = c.getContext('2d'), tall = 11 + lvl * 2.1, wide = 5.6 + lvl * 0.45, mid = (BW - 1) / 2, q = f / BON, I = new Float32Array(BW * BH);
  for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) {
    const up = BH - 2 - j, v = up / tall; if (up < 0 || v > 1.3) continue;
    const sway = Math.sin(q * 6.2832 + v * 3.1) * 1.9 * v + Math.sin(q * 12.5664 - v * 5) * 0.8 * v, x = i - mid - sway;
    const w = wide * (v < 0.16 ? 0.72 + v * 1.75 : Math.pow(Math.max(0, 1.16 - v) / 1.0, 0.72)), n = smoothNoise(x * 0.27 + 40, up * 0.17 - q * 6, 6, 3) * 0.62 + smoothNoise(x * 0.55 + 90, up * 0.36 - q * 12, 12, 8) * 0.38;   // (each goes a whole number of turns: the loop has no seam)
    I[j * BW + i] = 0.78 * (1 - Math.abs(x) / Math.max(0.5, w)) + (n - 0.5) * (0.5 + 1.7 * v) - v * 0.30 + 0.12;
  }
  const at = (i, j) => (i < 0 || j < 0 || i >= BW || j >= BH ? 0 : I[j * BW + i]), rim = darker(cols[0], 0.42);
  for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) { const a = at(i, j); let col = null; if (a > 0.72) col = '#fff6d0'; else if (a > 0.47) col = cols[2]; else if (a > 0.22) col = cols[1]; else if (a > 0.02) col = cols[0]; else if (at(i - 1, j) > 0.02 || at(i + 1, j) > 0.02 || at(i, j - 1) > 0.02) col = rim; if (col) { g.fillStyle = col; g.fillRect(i, j, 1, 1); } }
  return (F[f] = c);
}
export function bonfire(ctx, cx, y, k, t, cols, seed = 0) { ctx.drawImage(bonPic(cols, Math.max(0, Math.min(7, Math.round(k * 7))), Math.floor(t * 20 + seed * 5) % BON), Math.round(cx - BW / 2), Math.round(y) - BH + 2); }

// What the world gives off by itself, where you can see it: Hearths, firebombs, badly damaged pieces, leaves in the wind.
export function worldParts(P, m, view, dt) {
  const seen = (x, y, pad = 20) => x > view.x - pad && x < view.x + view.w + pad && y > view.y - pad && y < view.y + view.h + pad;
  const often = rate => R() < rate * dt, TS = m.map.tile;
  for (const b of piecesOf(m)) {
    const h = (sizeOf(b.kind) * TS) / 2, x = b.tx * TS + h, y = b.ty * TS + h * 2;
    if (!seen(x, y)) continue;
    if (b.kind === 'hearth') { const fl = TEAMS[b.team].flame; if (often(6)) embers(P, x, y, 14, 1, [fl[1], fl[2], fl[2]], 9, 30); if (often(2.6)) smoke(P, x, y, 24, 1, 5); }
    else if (b.hp < b.maxHp * 0.4 && often(sizeOf(b.kind) > 1 ? 3 : 0.7)) smoke(P, x, y - 2, h + 2, 1, sizeOf(b.kind) > 1 ? 5 : 3, SMOKE, h);
  }
  for (const f of m.fires) if (seen(f.x, f.y)) { const k = f.hot ? 0.16 : 1; if (often(14 * k)) embers(P, f.x, f.y, 5, 1, FIRE, f.r * 1.5, 34); if (often(7 * k)) smoke(P, f.x, f.y, 14, 1, 6, SMOKE, f.r); }
  for (const p of m.projectiles) if (p.s === 'ember' && seen(p.x, p.y)) { const z = 6 + 24 * Math.min(1, p.life / 0.35); if (often(34)) embers(P, p.x, p.y, z, 1, FIRE, 9, 12); if (often(14)) smoke(P, p.x, p.y, z, 1, 5, SMOKE, 6); }   // (a turret's, up where it flies)
  for (const p of m.projectiles) if (p.s === 'bolt' && seen(p.x, p.y)) { if (often(30)) embers(P, p.x, p.y, 10, 1, FIRE, 10, 16); if (often(16)) smoke(P, p.x, p.y, 11, 1, 5, SMOKE, 6); }   // (a Golem's ball of fire)
  if (often(1.6)) {                                       // a leaf comes loose somewhere in view
    const tx = Math.floor((view.x + R() * view.w) / TS), ty = Math.floor((view.y + R() * view.h * 1.1) / TS);
    if (tx >= 0 && ty >= 0 && tx < m.map.n && ty < m.map.n && m.map.tiles[ty * m.map.n + tx] === T.TREE) leaves(P, (tx + 0.5) * TS, (ty + 1) * TS, 26, 1);
  }
}
export const isWood = kind => { const p = PIECES[kind]; return !!p && p.mat === 'wood'; };
