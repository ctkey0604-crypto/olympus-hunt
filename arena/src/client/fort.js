// THE LOBBY'S PLACE: your own fort in the evening, you by the Hearth, room round the fire for friends (the Fireside look Connor and their brother picked, 27 Dec).
// Drawn with the game's own pictures, every pixel the same size. What stands still is drawn once; only the fire, its light and the people move, on a canvas about 300
// pixels wide, 30 times a second at most. No match runs behind the lobby any more: on a cheap Chromebook that was most of the work.
// The view: 'home', 'look' (close to you: Customize), 'friends' (closer to the fire), 'far' (Rewards: the fort steps back into the dark).

import { treeSprite, rockSprite, palisadeTile, buildingSprite, hearthSprite, hearthFlag, ellipse, PANES } from './art.js';
import { bonfire } from './parts.js';
import { bodyFrames, place } from './body.js';
import { drawAura } from './auras.js';
import { Land, LAND_GROUNDS, SNOW } from './land.js';
import { TEAMS } from '../shared/data.js';

const $ = id => document.getElementById(id);
export const Fort = { px: 0, W: 0, H: 0, fx: 0, fy: 0, view: 'home', at: { x: 0, y: 0, s: 1 } };
const S = { key: '', still: null, front: null, lights: [], lit: [], last: 0, hs: null };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], TM = TEAMS[0];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Where people stand, from the fire: you first, then your friends as they come.
export const SEATS = [[-31, 9, 'fdiag', false], [44, -4, 'fdiag', true], [-54, -5, 'fdiag', false], [20, 22, 'back', false], [66, 13, 'side', true], [-10, 27, 'back', false]];

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function build() {
  const px = Math.max(2, Math.round(innerHeight / 168)), W = Math.ceil(innerWidth / px), H = Math.ceil(innerHeight / px), key = [px, W, H, Land.id].join(); if (key === S.key) return;
  S.key = key; const fx = Math.round(W * 0.56), fy = Math.round(H * 0.67); Object.assign(Fort, { px, W, H, fx, fy });
  const c = $('lobbyBg'); c.width = W; c.height = H; Object.assign(c.style, { width: W * px + 'px', height: H * px + 'px' });
  let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, pic = (q, s, X, Y) => q.drawImage(s.c, Math.round(X) - s.ax, Math.round(Y) - s.ay), G = LAND_GROUNDS[Land.id];
  const still = S.still = canvas(W, H), g = still.getContext('2d'), front = S.front = canvas(W, H), f = front.getContext('2d');
  // the ground, trodden bare round the fire
  g.fillStyle = G.grass[1]; g.fillRect(0, 0, W, H);
  for (let i = 0; i < W * H * 0.1; i++) { const X = (R() * W) | 0, Y = (R() * H) | 0; g.fillStyle = G.grass[(R() * 4) | 0]; g.fillRect(X, Y, 1 + (R() * 2 | 0), 1); }
  for (let Y = Math.max(0, fy - 40); Y < H; Y++) for (let X = Math.max(0, fx - 96); X < Math.min(W, fx + 90); X++) { const d = Math.hypot((X - fx + 6) / 78, (Y - fy - 4) / 30) + (R() - 0.5) * 0.16; if (d < 1) { const n = R(); g.fillStyle = d < 0.86 ? (n < 0.08 ? G.dirt[3] : n > 0.93 ? G.dirt[2] : G.dirt[1]) : G.dirt[2]; g.fillRect(X, Y, 1, 1); } }
  for (let i = 0; i < 90; i++) { const X = (R() * W) | 0, Y = (R() * H) | 0; if (Math.hypot((X - fx) / 90, (Y - fy) / 38) < 1) continue; g.fillStyle = G.forest[1]; g.fillRect(X, Y, 1, 2); g.fillRect(X + 2, Y - 1, 1, 3); if (i % 6 === 0 && Land.id === 'green') { g.fillStyle = ['#f0e4cc', '#ebc152', '#e88aa8'][i % 3]; g.fillRect(X + 1, Y - 2, 1, 1); } }
  // the forest behind the wall, the wall, what's built inside it
  const wall = Math.round(H * 0.36), trees = []; for (let X = -10; X < W + 16; X += 11 + R() * 9) trees.push([X, wall - 14 - R() * 9, (R() * 9) | 0], [X + 6, wall - 30 - R() * 10, (R() * 9) | 0]);
  trees.sort((a, b) => a[1] - b[1]); for (const [X, Y, v] of trees) pic(g, treeSprite(v), X, Y);
  for (let X = -4; X < W + 16; X += 16) { const s = palisadeTile(10, TM.color); g.drawImage(s.c, X - s.ax, wall - 16 - s.ay); }
  g.globalAlpha = 0.28; g.fillStyle = '#0c1410'; g.fillRect(0, wall, W, 3); g.globalAlpha = 1;
  const B = (k, X, Y, odds) => { pic(g, buildingSprite(k, TM.color, TM.shade, TM.light, 0, 0, odds), X, Y); return [Math.round(X), Math.round(Y), k]; };
  S.lit = [B('armory', fx + 44, wall + 22, 1), B('mill', fx - 82, wall + 18, 1), B('tower', fx + 92, wall + 26, 2)]; pic(g, rockSprite(1), fx - 104, wall + 34);
  for (const [X, Y, w] of [[fx - 52, fy - 13, 11], [fx + 44, fy - 12, 11]]) { ellipse(g, X + 1, Y + 2, w, 3, '#2a1d14'); for (const [a, b, q, h, col] of [[-w, -4, w * 2, 7, '#1c1512'], [1 - w, -3, w * 2 - 2, 5, '#6b4528'], [1 - w, -3, w * 2 - 2, 1, '#8a5a34'], [1 - w, -2, 2, 3, '#d8b98a']]) { g.fillStyle = col; g.fillRect(X + a, Y + b, q, h); } }
  // near the edges, dark leaves close to you
  for (const [X, Y, v] of [[-2, H + 6, 0], [16, H + 16, 5], [W + 2, H + 10, 6], [W - 20, H + 20, 2], [2, H * 0.62, 8]]) pic(f, treeSprite(v, false), X, Y); f.globalCompositeOperation = 'source-atop'; f.fillStyle = 'rgba(12,16,34,.72)'; f.fillRect(0, 0, W, H);
  // the fire's light, three sizes of it to flicker between, in eight steps with a pixel pattern where they meet
  S.lights = [0, 1, 2].map(k => {
    const l = canvas(W, H), n = l.getContext('2d'), D = n.createImageData(W, H);
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const q = (BAYER[(Y & 3) * 4 + (X & 3)] / 16 - 0.5) * 0.13; let a = Math.max(0, 1 - Math.hypot(X - fx, (Y - fy) * 1.5) / (92 + k * 5)); a = Math.max(0, Math.min(1, Math.round((a * a * 1.25 + q) * 8) / 8));
      for (const [lx, ly, kind] of S.lit) { const e = Math.hypot(X - lx - (kind === 'armory' ? 14 : 20), (Y - ly - 2) * 1.6) / 24; if (e < 1) a = Math.max(a, Math.round(((1 - e) * 0.45 + q) * 8) / 8); }
      const i = (Y * W + X) * 4; D.data[i] = 92 + 163 * a; D.data[i + 1] = 98 + 118 * a; D.data[i + 2] = 158 - 6 * a; D.data[i + 3] = 255;
    }
    n.putImageData(D, 0, 0); return l;
  });
  S.hs = hearthSprite(TM.color); Fort.fresh = true;
}
const SPARKS = Array.from({ length: 16 }, (_, i) => ({ p: i / 16, s: (i * 2.7) % 6 }));
// One person, feet at x, y.
function person(x, p, t) {
  const F = bodyFrames(p.look), set = F[p.dir] || F.front, fr = p.step ? (Math.floor(t * 6) % 2 ? set.walk : set.walk2 || set.idle) || set.idle : set.idle, img = p.flip ? fr.f : fr.n, q = place(fr, p.x, p.y, !!p.flip), b = Math.sin(t * 2.2 + p.x) > 0.3 && !p.step ? 1 : 0, hip = Math.max(4, fr.foot - 2);
  if (p.aura) drawAura(x, p.aura, p.x, p.y, t, true);
  x.drawImage(img, 0, hip, img.width, img.height - hip, q.dx, q.dy + hip, img.width, img.height - hip); x.drawImage(img, 0, 0, img.width, hip, q.dx, q.dy + b, img.width, hip);
  if (p.aura) drawAura(x, p.aura, p.x, p.y, t, false);
}
// people: [{ look, aura, seat, dir?, flip?, step? }]
export function drawFort(people, now = performance.now() / 1000) {
  build(); if (now - S.last < 0.03 && !Fort.fresh) return; S.last = now; Fort.fresh = false;
  const { W, H, fx, fy } = Fort, c = $('lobbyBg'), x = c.getContext('2d'), t = calm() ? 1 : now; x.imageSmoothingEnabled = false;
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.drawImage(S.still, 0, 0); x.drawImage(S.hs.c, fx - S.hs.ax, fy - S.hs.ay);
  const all = people.map(p => { const [a, b, dir, flip] = SEATS[p.seat % SEATS.length]; return { dir, flip, ...p, x: fx + a, y: fy + b }; }).sort((a, b) => a.y - b.y);
  for (const p of all) { const dx = p.x - fx, dy = (p.y - fy) * 1.3, L = Math.hypot(dx, dy) || 1; x.globalAlpha = 0.3; for (let i = 0; i < 12; i++) ellipse(x, Math.round(p.x + dx / L * i * 1.4), Math.round(p.y + dy / L * i * 0.8), Math.max(1, 5 - i * 0.2), 2, '#0b0d18'); x.globalAlpha = 1; if (p.y < fy + 2) person(x, p, t); }
  const near = all.filter(p => p.y >= fy + 2); for (const p of near) person(x, p, t);
  x.globalCompositeOperation = 'multiply'; x.drawImage(S.lights[[0, 1, 2, 1][Math.floor(t * 9) & 3]], 0, 0); x.globalCompositeOperation = 'source-over';
  for (const [lx, ly, k] of S.lit) for (const [a, b, w, h] of PANES[k] || []) { x.fillStyle = '#ff9a3c'; x.fillRect(lx + a, ly + b, w, h); x.fillStyle = '#ffd463'; x.fillRect(lx + a + 1, ly + b, Math.max(1, w - 2), Math.max(1, h - 1)); }
  bonfire(x, fx, fy - 6, 1, t, TM.flame, 1); hearthFlag(x, fx + 16, fy - 35, t, TM.color, TM.shade, TM.light);
  for (const s of SPARKS) { const p = (t * 0.32 + s.p) % 1; x.globalAlpha = 1 - p; x.fillStyle = p < 0.4 ? '#ffd463' : '#ff7a2b'; x.fillRect(Math.round(fx + Math.sin(s.s + t * 1.4 + p * 5) * (3 + p * 14)), Math.round(fy - 18 - p * 62), 1, 1); }
  x.globalAlpha = 1; for (const p of near) if (p.y > fy + 16) person(x, p, t);   // (in front of the fire: never behind its flames)
  // in the air: snow where it's snow, fireflies where it's green
  if (Land.snow) for (let i = 0; i < 46; i++) { const v = 9 + (i % 5) * 4; x.fillStyle = SNOW[i % 3]; x.globalAlpha = 0.75; x.fillRect(((i * 47.3 + Math.sin(t * 0.7 + i) * 6 + t * 4) % W + W) % W | 0, (i * 31.7 + t * v) % H | 0, 1, 1); }
  else if (!Land.desert) for (let i = 0; i < 9; i++) { const k = Math.sin(t * 1.3 + i * 2.1); if (k < 0.1) continue; x.globalAlpha = k; x.fillStyle = '#d8f06a'; x.fillRect(Math.round((i * 61 + 20) % W + Math.sin(t * 0.5 + i) * 9), Math.round(H * 0.42 + (i * 29) % (H * 0.5) + Math.cos(t * 0.7 + i * 3) * 6), 1, 1); }
  x.globalAlpha = 1; x.drawImage(S.front, 0, 0);
}
// The view: how much closer, and what goes where on the screen (shares of its width and height). The canvas is moved, not drawn anew.
const VIEWS = { home: null, look: [2, 0, 9, 0.2, 0.76], friends: [1.35, 31, 9, 0.29, 0.72], far: [1.06, 31, 9, 0.5, 0.67] };
export function fortView(name) { Fort.view = VIEWS[name] === undefined ? 'home' : name; aim(); }
export function aim() {
  if (!S.key) return; const c = $('lobbyBg'), v = VIEWS[Fort.view], small = innerHeight <= 500; if (!v) { c.style.transform = 'none'; Object.assign(Fort.at, { x: 0, y: 0, s: 1 }); return; }
  const [s, ax, ay, tx, ty] = v, X = (Fort.fx - 31 + ax) * Fort.px, Y = (Fort.fy + ay) * Fort.px, lim = (d, n) => Math.min(0, Math.max(n * (1 - s), d)), x = Math.round(lim(innerWidth * tx - s * X, innerWidth)), y = Math.round(lim(innerHeight * (small ? ty + 0.04 : ty) - s * Y, innerHeight));
  c.style.transform = `translate(${x}px, ${y}px) scale(${s})`; Object.assign(Fort.at, { x, y, s });
}
// Where a spot of the scene is on the screen (from the fire, in the scene's own pixels), in the view it's going to.
export const fortSpot = (dx, dy) => ({ x: (Fort.fx + dx) * Fort.px * Fort.at.s + Fort.at.x, y: (Fort.fy + dy) * Fort.px * Fort.at.s + Fort.at.y });
