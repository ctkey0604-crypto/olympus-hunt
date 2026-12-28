// HOW SPELLS LOOK. Each has its own way of starting, travelling and landing. Everything here goes by how far along the
// spell is (0 to 1): a handful of shapes and pictures drawn once, not hundreds of particles, so a phone keeps up.
//   fx.spells: { k: which, x, y, (tx, ty), life, max }
import { SPELLS } from '../shared/data.js';
import { INK, ellipse } from './art.js';
import { fireCols, spellCols, skinOf, bitOf } from './skins.js';
import { drawBit } from './auras.js';
import { bodyFrames, place } from './body.js';

const TAU = Math.PI * 2;
const px = (ctx, x, y, s, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s); };
const ringDots = (ctx, x, y, r, n, turn, s, flat = 0.72) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + turn; ctx.fillRect(Math.round(x + Math.cos(a) * r - s / 2), Math.round(y + Math.sin(a) * r * flat - s / 2), s, s); } };
const outEase = k => 1 - (1 - k) ** 3;
const pictures = new Map();
function picture(key, w, h, paint) { let c = pictures.get(key); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); pictures.set(key, c); } return c; }

// The ball of fire: ragged, white-hot in the middle, four pictures turning.
const fireOrb = (i, C) => picture('orb' + i + C[2], 19, 19, g => {
  for (const [r, col, wob, dx, dy] of [[8.3, INK, 0.8, 0, 0], [7.3, C[4], 0.8, 0, 0], [6, C[3], 0.9, 0, 0], [4.4, C[1], 0.8, i % 2, -1], [2.5, C[0], 0.4, i % 2 ? 0 : 1, -1]]) {
    g.fillStyle = col;
    for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) { const a = Math.atan2(y, x); if (Math.hypot(x, y) <= r + wob * Math.sin(a * 5 + i * 1.57) + wob * 0.5 * Math.sin(a * 3 - i * 1.57)) g.fillRect(9 + x + dx, 9 + y + dy, 1, 1); }
  }
});
// Fireball in flight: a comet. It swells as it leaves the hand, drags a long wagging tail, and two sparks spiral round it.
export function drawComet(ctx, p, x, y, t, skin = 0) {
  const C = fireCols(skin, t), S = SPELLS.fireball, sp = Math.hypot(p.vx, p.vy) || 1, c = p.vx / sp, s = p.vy / sp, gone = Math.max(0, S.range - p.life * sp), yy = y - 8, grow = Math.min(1, 0.55 + gone / 90), f = Math.floor(t * 24);
  ctx.globalAlpha = 0.22; ellipse(ctx, x, y, 21, 12, C[2]); ctx.globalAlpha = 0.35; ellipse(ctx, x, y, 6, 2, '#1c1512'); ctx.globalAlpha = 1;
  for (let i = 9; i >= 1; i--) {
    const back = i * 4.6; if (back > gone + 5) continue;
    const w = Math.max(2, Math.round((12 - i * 1.15) * grow)), wag = Math.sin(t * 36 + i * 1.6) * (0.5 + i * 0.42);
    px(ctx, x - c * back - s * wag, yy - s * back + c * wag - i * 0.4, w, C[Math.min(5, 1 + (i >> 1))]);
    if (i < 6) px(ctx, x - c * back - s * wag, yy - s * back + c * wag - i * 0.4, w >> 1, C[i >> 1]);
  }
  const b = fireOrb(f & 3, C), w = Math.round(19 * grow); ctx.drawImage(b, Math.round(x - w / 2), Math.round(yy - w / 2), w, w);
  for (const q of [0, Math.PI]) { const a = t * 17 + q, o = Math.cos(a) * 11 * grow; px(ctx, x - s * o - c * 3, yy + c * o - s * 3, Math.sin(a) > 0 ? 3 : 2, Math.sin(a) > 0 ? C[0] : C[1]); }
  const bit = bitOf('fire', skin); if (bit) for (let i = 0; i < 5; i++) { const q = (t * 1.9 + i * 0.2) % 1, back = 6 + q * 44; if (back > gone + 6) continue; ctx.globalAlpha = q > 0.75 ? 0.6 : 1; drawBit(ctx, bit, x - c * back - s * Math.sin(q * 7 + i * 2) * (5 + q * 8), yy - s * back + c * Math.sin(q * 7 + i * 2) * (5 + q * 8), C, Math.floor(t * 6 + i)); } ctx.globalAlpha = 1;
}
// Reading a Fireball scroll: fire is drawn in from all round to a ball growing over the hands.
export function drawGather(ctx, f, x, y, t) {
  const C = fireCols(skinOf(f.look, 'fire'), t), k = Math.min(1, f.act.t / SPELLS.fireball.windup), cx = x + Math.cos(f.aim) * 9, cy = y - 10 + Math.sin(f.aim) * 6, w = Math.round(4 + 11 * k);
  ctx.globalAlpha = 0.12 + 0.22 * k; ellipse(ctx, x, y, 14 + 10 * k, 7 + 5 * k, C[2]); ctx.globalAlpha = 1;
  for (let i = 0; i < 12; i++) { const q = (t * 3.4 + i * 0.37) % 1, d = 26 * (1 - q), a = i * 2.4 + q * 2.2; px(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, q > 0.6 ? 2 : 1, q > 0.6 ? C[0] : i % 2 ? C[1] : C[2]); }
  ctx.drawImage(fireOrb(Math.floor(t * 24) & 3, C), Math.round(cx - w / 2), Math.round(cy - w / 2), w, w);
}
// The ward: a dome of gold panes. It lights up when something hits it, and flickers in its last second.
const hexa = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
const dome = C => picture('dome' + C[2], 31, 33, g => {
  const inside = (x, y) => ((x - 15) / 14.5) ** 2 + ((y - 16) / 15.5) ** 2;
  for (let y = 0; y < 33; y++) for (let x = 0; x < 31; x++) {
    const d = inside(x, y); if (d > 1) continue;
    const rim = d > 0.86, u = x - 15 + (Math.floor(y / 6) % 2 ? 4 : 0), line = y % 6 === 0 || ((u % 8) + 8) % 8 === 0;
    g.fillStyle = rim ? C[0] : line ? hexa(C[1], 0.6) : hexa(C[2], (0.1 + 0.22 * d).toFixed(2)); g.fillRect(x, y, 1, 1);
  }
});
export function drawWard(ctx, x, y, t, left, struck, skin = 0) { const was = ctx.kind; if (was !== undefined) ctx.kind = 7; wardDome(ctx, x, y, t, left, struck, skin); if (was !== undefined) ctx.kind = was; }   // (Windows, working out shapes: it shines, softly)
function wardDome(ctx, x, y, t, left, struck, skin = 0) {
  const since = SPELLS.ward.time - left, open = Math.min(1, since / 0.22), k = open < 1 ? 1.7 - 0.7 * outEase(open) : 1, w = Math.round(31 * k), h = Math.round(33 * k), Y = Math.round(y - 8);
  ctx.globalAlpha = struck ? 1 : left < 1 && Math.floor(t * 12) % 2 ? 0.25 : 0.62 + 0.12 * Math.sin(t * 5);
  ctx.drawImage(dome(spellCols(skin, 'ward', t)), Math.round(x - w / 2), Math.round(Y - h / 2), w, h);
  ctx.globalAlpha = struck ? 1 : 0.9; ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) { const a = t * 2.4 + i * 0.12; ctx.fillRect(Math.round(x + Math.cos(a) * 13 * k), Math.round(Y + Math.sin(a) * 14 * k), i < 3 ? 2 : 1, i < 3 ? 2 : 1); }   // (a glint going round the edge)
  ctx.globalAlpha = 1;
  const bit = bitOf('magic', skin); if (bit) { const M = spellCols(skin, 'ward', t); ctx.globalAlpha = 1; for (let i = 0; i < 3; i++) { const a = t * 1.8 + i * 2.1; drawBit(ctx, bit, x + Math.cos(a) * 18, y - 9 + Math.sin(a) * 7, M, Math.floor(t * 3 + i)); } }
}
const spike = (i, C) => picture('ice' + i + C[2], 9, 18, g => {
  const h = [17, 13, 10][i], lean = [0, 1, -1][i];
  for (let y = 0; y < h; y++) { const w = Math.max(1, Math.round((y / h) * 6)), x = 4 - (w >> 1) + Math.round(lean * (1 - y / h) * 2), Y = 17 - h + y; g.fillStyle = INK; g.fillRect(x - 1, Y, w + 2, 1); g.fillStyle = C[2]; g.fillRect(x, Y, w, 1); g.fillStyle = C[1]; g.fillRect(x, Y, Math.max(1, w >> 1), 1); }
});
const flake = C => picture('flake' + C[1], 15, 15, g => { g.fillStyle = C[1]; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; for (let r = 0; r < 7; r++) g.fillRect(Math.round(7 + Math.cos(a) * r), Math.round(7 + Math.sin(a) * r), 1, 1); for (const q of [-0.5, 0.5]) g.fillRect(Math.round(7 + Math.cos(a + q) * 5), Math.round(7 + Math.sin(a + q) * 5), 1, 1); } });

// What lies on the ground under everybody: frozen ground, scorched ground, light.
export function drawSpellGround(ctx, s, t = 0) {
  if (s.k === 'scorch') {                                  // where a mortar shell came down (or, smaller, g, a turret's ember): burnt earth, glowing for a moment, then gone
    const q = 1 - s.life / s.max, X = Math.round(s.x), Y = Math.round(s.y); ctx.globalAlpha = 0.5 * Math.min(1, (1 - q) * 2.5); const g = s.g || 1; ellipse(ctx, X, Y, 27 * g, 17 * g, '#2a1e19'); ellipse(ctx, X, Y + 1, 16 * g, 10 * g, '#120c0a');
    for (let i = 0; i < 12; i++) { const b = i * 2.4, d = (7 + ((i * 7) % 5) * 4) * g; ctx.globalAlpha = Math.max(0, 1 - q * 2.2) * (0.6 + 0.4 * Math.sin(t * 6 + i)); ctx.fillStyle = i % 3 ? '#ff8a2b' : '#ffd463'; ctx.fillRect(Math.round(X + Math.cos(b) * d), Math.round(Y + Math.sin(b) * d * 0.62), 2, 1); }
    ctx.globalAlpha = 1; return;
  }
  const C = fireCols(s.skin || 0, t), M = spellCols(s.skin || 0, s.k, t), k = 1 - s.life / s.max, { x, y } = s;
  if (s.k === 'frost') {
    const R = SPELLS.frost.r, r = R * outEase(Math.min(1, k * 4)), a = Math.min(1, (1 - k) * 2.5);
    ctx.globalAlpha = 0.34 * a; ellipse(ctx, x, y, r, r * 0.72, M[2]); ctx.globalAlpha = 0.3 * a; ellipse(ctx, x, y, r * 0.7, r * 0.5, M[1]);
    ctx.globalAlpha = 0.8 * a; ctx.fillStyle = '#ffffff';     // (cracks, out from the middle)
    for (let i = 0; i < 7; i++) { const b = (i / 7) * TAU + 0.3; for (let d = 8; d < r * 0.9; d += 3) ctx.fillRect(Math.round(x + Math.cos(b + Math.sin(d * 0.35 + i) * 0.09) * d), Math.round(y + Math.sin(b + Math.sin(d * 0.35 + i) * 0.09) * d * 0.72), 2, 1); }
  } else if (s.k === 'fireball') {
    ctx.globalAlpha = 0.45 * Math.min(1, (1 - k) * 2); ellipse(ctx, x, y, s.r * 0.75, s.r * 0.5, '#1c1512');
    if (k < 0.45) { for (const q of [1.9, 1.45]) { ctx.globalAlpha = 0.17 * (1 - k / 0.45); ellipse(ctx, x, y, s.r * q, s.r * q * 0.66, C[2]); } }
  } else if (s.k === 'mend') { ctx.globalAlpha = 0.35 * (1 - k); ellipse(ctx, x, y, 22, 12, M[2]); }
  ctx.globalAlpha = 1;
}
// And what stands over them.
export function drawSpell(ctx, s, t) {
  if (s.k === 'scorch') return;                            // (only on the ground)
  const C = fireCols(s.skin || 0, t), M = spellCols(s.skin || 0, s.k, t), k = 1 - s.life / s.max, { x, y } = s;
  const bit = s.k === 'launch' ? null : bitOf(s.k === 'fireball' ? 'fire' : 'magic', s.skin || 0);
  if (bit) { const B = s.k === 'fireball' ? C : M, R = s.k === 'mend' ? 16 : s.k === 'ward' ? 20 : (s.r || 40) * 0.95, q = 1 - (1 - k) ** 2; ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.4 + k, d = R * q * (0.6 + (i % 3) * 0.2); drawBit(ctx, bit, (s.tx || s.x) + Math.cos(a) * d, (s.ty || s.y) - 8 + Math.sin(a) * d * 0.7 - (s.k === 'mend' ? k * 30 : 0), B, Math.floor(t * 6 + i)); } ctx.globalAlpha = 1; }
  if (s.k === 'fireball') {
    const q = s.max * k;                                     // (in seconds: the burst is quick, its burning bits take longer)
    if (q < 0.07) { ctx.globalAlpha = 0.9; ellipse(ctx, x, y - 6, s.r * 1.15, s.r * 0.85, C[0]); }
    if (q < 0.42) { const e = outEase(q / 0.42); ctx.fillStyle = C[0]; ctx.globalAlpha = 1 - q / 0.42; ringDots(ctx, x, y - 2, s.r * (0.5 + 1.1 * e), 40, 0, 3); ctx.fillStyle = C[2]; ringDots(ctx, x, y - 2, s.r * (0.4 + 0.9 * e), 34, 0.1, 2); }
    if (q < 0.4) { const h = 60 * outEase(Math.min(1, q / 0.2)), w = 16 * (1 - q / 0.4); for (const [m, c, a] of [[1.6, C[3], 0.35], [1, C[1], 0.6], [0.45, C[0], 0.9]]) { ctx.globalAlpha = a; ctx.fillStyle = c; for (let i = 0; i < 6; i++) { const z = Math.max(1, Math.round(w * m * (1 - (i / 6) ** 2) * (0.85 + 0.15 * Math.sin(t * 40 + i * 2)))), H = Math.ceil(h / 6); ctx.fillRect(Math.round(x - z / 2 + Math.sin(t * 30 + i) * 1.2), Math.round(y - (i + 1) * H), z, H); } } }   // (a pillar of fire)
    for (let i = 0; i < 9; i++) {                            // burning bits, thrown up and out, each with a tail
      const T0 = 0.5 + ((i * 7) % 5) * 0.06, a = (i / 9) * TAU + s.turn, far = s.r * (0.9 + ((i * 5) % 4) * 0.28); if (q > T0) continue;
      for (let j = 4; j >= 0; j--) { const v = q / T0 - j * 0.055; if (v <= 0) continue; ctx.globalAlpha = 1 - j * 0.16; px(ctx, x + Math.cos(a) * far * v, y + Math.sin(a) * far * 0.72 * v - Math.sin(v * Math.PI) * (24 + (i % 3) * 9) - 4 * (1 - v), j ? 4 - (j >> 1) : 4, C[j + 1]); }
    }
  } else if (s.k === 'mend') {                               // a shaft of green light with a ring climbing it, and small crosses rising
    const a = Math.min(1, (1 - k) * 2.2), w = 20 * Math.min(1, k * 8) * (1 - k * 0.5);
    for (const [m, c, q] of [[1.3, M[2], 0.2], [0.8, M[1], 0.28], [0.3, '#ffffff', 0.2]]) { ctx.globalAlpha = q * a; ctx.fillStyle = c; ctx.fillRect(Math.round(x - (w * m) / 2), Math.round(y - 70), Math.round(w * m), 72); }
    ctx.fillStyle = M[1]; for (const o of [0, 0.18]) { const v = k * 1.6 - o; if (v > 0 && v < 1) { ctx.globalAlpha = 1 - v; ringDots(ctx, x, y - v * 44, 14 - v * 3, 22, t * 5, 2, 0.4); } }
    for (let i = 0; i < 7; i++) { const v = k * 1.5 - i * 0.07; if (v <= 0 || v >= 1) continue; const X = Math.round(x + Math.sin(i * 2.4) * 13), Y = Math.round(y - 2 - v * 46); ctx.globalAlpha = 1 - v; ctx.fillStyle = INK; ctx.fillRect(X - 4, Y - 1, 8, 4); ctx.fillRect(X - 2, Y - 3, 4, 8); ctx.fillStyle = i % 2 ? M[1] : M[2]; ctx.fillRect(X - 3, Y, 6, 2); ctx.fillRect(X - 1, Y - 2, 2, 6); }
  } else if (s.k === 'frost') {                              // spikes of ice burst up in two rings, and sink again
    const R = SPELLS.frost.r, q = s.max * k;
    for (let i = 0; i < 24; i++) {
      const out = i < 15, r = out ? R * 0.93 : R * 0.5, a = out ? (i / 15) * TAU : (i / 9) * TAU + 0.35, t0 = r / 420, up = Math.min(1, (q - t0) / 0.09) * Math.min(1, s.life / 0.35); if (up <= 0) continue;
      const c = spike((i * 7) % 3, M), h = Math.max(1, Math.round(18 * up)); ctx.drawImage(c, 0, 0, 9, h, Math.round(x + Math.cos(a) * r) - 4, Math.round(y + Math.sin(a) * r * 0.72) - h, 9, h);
    }
    if (q < 0.5) { const v = q / 0.5; ctx.globalAlpha = 1 - v; ctx.fillStyle = '#ffffff'; ringDots(ctx, x, y, R * outEase(v), 54, 0, 2); const w = Math.round(15 + 40 * outEase(v)); ctx.drawImage(flake(M), Math.round(x - w / 2), Math.round(y - 14 - w / 2), w, w); }
  } else if (s.k === 'ward') {                               // two gold rings closing in, one flash
    const v = outEase(k); ctx.fillStyle = M[1]; ctx.globalAlpha = k; ringDots(ctx, x, y - 8, 46 * (1 - v) + 14, 30, k * 3, 2, 1); ctx.fillStyle = M[0]; ringDots(ctx, x, y - 8, 66 * (1 - v) + 14, 30, -k * 3, 1, 1);
    if (k > 0.8) { ctx.globalAlpha = 0.5; ellipse(ctx, x, y - 8, 17, 18, M[0]); }
  } else if (s.k === 'blink') {                              // a rip in the air at each end, a streak between, and yourself left behind
    const g = s.look ? bodyFrames(s.look).side.idle : null, v = outEase(Math.min(1, k * 1.6)), dx = s.tx - x, dy = s.ty - y;
    if (g) for (let i = 0; i < 6; i++) { const u = i / 6, a = 0.75 * (1 - k) * (0.35 + 0.65 * u); if (u < k * 1.2 - 0.2) continue; ctx.globalAlpha = a; const P = place(g, x + dx * u, y + dy * u, dx < 0); ctx.drawImage(dx < 0 ? g.f : g.n, Math.round(P.dx), Math.round(P.dy)); }
    for (let i = 0; i < 16; i++) { const u = (i + 0.5) / 16; ctx.globalAlpha = (1 - k) * (u > k ? 1 : 0.25); px(ctx, x + dx * u, y + dy * u - 8 + Math.sin(i * 2.3 + t * 20) * 4, 3 - (i % 3), i % 2 ? '#ffffff' : M[2]); }
    for (const [X, Y, q] of [[x, y, v], [s.tx, s.ty, Math.max(0, k * 1.25 - 0.1)]]) { if (q >= 1) continue; const h = Math.round(30 * (1 - q)), w = Math.max(1, Math.round(9 * Math.sin(Math.min(1, q + 0.15) * Math.PI))); for (const [m, c, a] of [[2, M[3], 0.5], [1.2, M[2], 0.9], [0.5, '#ffffff', 1]]) { ctx.globalAlpha = a * (1 - q); ellipse(ctx, X, Y - 8, w * m, h * (0.5 + 0.1 * m), c); } }
  } else if (s.k === 'launch') {                             // the kick as a Fireball leaves the hands: a gout of flame forward and a ring
    const v = outEase(k), c = Math.cos(s.aim), n = Math.sin(s.aim);
    for (let i = 0; i < 9; i++) { const a = s.aim + (i - 4) * 0.16, d = (30 - Math.abs(i - 4) * 4) * v; ctx.globalAlpha = 1 - k; px(ctx, x + Math.cos(a) * d, y - 8 + Math.sin(a) * d, Math.max(1, Math.round(7 * (1 - k))), C[1 + (i % 3)]); }
    ctx.globalAlpha = 1 - k; ctx.fillStyle = C[1]; for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, u = Math.cos(a) * 17 * v, w = Math.sin(a) * 6 * v; ctx.fillRect(Math.round(x + c * (10 + w) - n * u), Math.round(y - 8 + n * (10 + w) + c * u), 2, 2); }
  }
  ctx.globalAlpha = 1;
}
