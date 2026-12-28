// SKINS on screen: what crates give you (the list: SKINS in shared/data.js). Golems and buildings are the same pictures with their
// stone, wood and crystal in other colours (made once each, then kept); a team's own colours are never touched, so you always see whose it is.
// Fireballs and spells are drawn from a few colours, hottest first, so a skin is another set of those.
import { SKINS, WEAPONS } from '../shared/data.js';
import { mkCanvas, pixelsOf, ellipse, pline, INK, OUTLINE, h2 } from './art.js';

const FIRE_PLAIN = ['#fff6d0', '#ffd463', '#ff9a3c', '#ff7a2b', '#d9493b', '#7a3326'];     // white-hot, then cooler and cooler
const SPELL_PLAIN = {                                            // [brightest, light, middle, deep]
  mend: ['#ffffff', '#d8ffd0', '#7ad66a', '#3f8a4a'], ward: ['#fff6d0', '#ffd463', '#ebc152', '#a8842a'],
  frost: ['#ffffff', '#e8f7ff', '#8fc6f0', '#4f86b8'], blink: ['#ffffff', '#d9c2ff', '#b68cff', '#7a4fd0'],
};
export const skinOf = (look, kind) => (look && look.skins && look.skins[Object.keys(SKINS).indexOf(kind)]) || 0;
// (a skin with several sets goes through them, three a second: faster, over a whole Frost ring, would be a strobe)
const turnOf = (sets, t) => sets[Math.floor(t * 3) % sets.length];
export const fireCols = (i, t = 0) => { const s = SKINS.fire[i]; return !i || !s ? FIRE_PLAIN : s.sets ? turnOf(s.sets, t) : s.cols; };
export const spellCols = (i, spell, t = 0) => { const s = SKINS.magic[i]; return !i || !s ? SPELL_PLAIN[spell] || SPELL_PLAIN.blink : s.sets ? turnOf(s.sets, t) : s.cols; };

const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const DRESSED = new WeakMap();                                   // the plain picture -> its skins
export function dressed(spr, kind, i, tm) {
  if (!i || !SKINS[kind][i]) return spr;
  let by = DRESSED.get(spr); if (!by) DRESSED.set(spr, by = []);
  return by[i] || (by[i] = Object.assign({}, spr, { c: repaint(spr.c, SKINS[kind][i], tm) }));
}
function inPattern(S, x, y) {
  switch (S.pat) {
    case 'stripes': return (x + y + ((y >> 2) % 2)) % 7 < 2;
    case 'check': return ((x >> 2) + (y >> 2)) % 2 === 0;
    case 'drip': return h2(x >> 1, 7) % 3 === 0 && (y + h2(x >> 1, 3)) % 17 < 5 + h2(x >> 1, 9) % 6;
    case 'spots': { const X = (x + ((y / 6) | 0) * 4) % 8, Y = y % 6; return X < 2 && Y < 2 && h2((x + ((y / 6) | 0) * 4) >> 3, (y / 6) | 0) % 4 > 0; }
    case 'patches': return Math.sin(x * 0.42 + Math.sin(y * 0.31) * 2) + Math.sin(y * 0.37 + x * 0.13) > 0.75;
    case 'shine': return (x + y) % 19 === 0 || (x + y) % 19 === 1;
    default: return h2(x, y) % S.every === 0;
  }
}
// The little shapes that fly with some skins: 1 the light colour, 2 the middle, 3 the deep one.
const BITS = {
  leaf: ['..11.', '.1221', '12231', '1231.', '31...'], petal: ['.11.', '1121', '1221', '.23.'], flake: ['1.1.1', '.111.', '11211', '.111.', '1.1.1'],
  star: ['..1..', '..1..', '11111', '.121.', '1...1'], heart: ['11.11', '12222', '12223', '.223.', '..3..'],
  bubble: ['.12.', '1..2', '2..2', '.22.'], clover: ['.1.1.', '11211', '.232.', '11211', '.1.13'], note: ['..11', '..1.', '..1.', '221.', '22..'],
  bat: ['2..1.1..2', '222222222', '.2.222.2.', '....2....'], ghost: ['.111.', '13131', '11111', '11121', '1.1.1'], butterfly: ['11.11', '12321', '.232.', '22.22'],
}, BIT_PICS = new Map();
export const bitOf = (kind, i) => (SKINS[kind][i] || {}).bit;
export function drawBit(ctx, bit, x, y, C, turn = 0) {
  const key = bit + C[1] + C[2] + C[3] + (turn & 1); let c = BIT_PICS.get(key);
  if (!c) { const G = BITS[bit]; c = mkCanvas(G[0].length, G.length); const g = c.getContext('2d'); G.forEach((r, j) => { for (let k = 0; k < r.length; k++) if (r[k] !== '.') { g.fillStyle = C[+r[k]]; g.fillRect(turn & 1 ? r.length - 1 - k : k, j, 1, 1); } }); BIT_PICS.set(key, c); }
  ctx.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2));
}
// An aura: under says which half, the glow on the ground and what passes behind you, or what passes in front.
const AURA_N = 7;
export function drawAura(ctx, i, x, y, t, under) {
  const A = SKINS.aura[i], all = A.sets, a0 = ctx.globalAlpha; let C = all ? all[Math.floor(t * 0.8) % all.length] : A.cols;   // (several sets: one for each thing that goes round, the ground slowly through them all)
  if (under) {
    ctx.globalAlpha = a0 * (0.24 + 0.05 * Math.sin(t * 2.4)); ellipse(ctx, x, y, 14, 7, C[2]);
    ctx.globalAlpha = a0 * 0.75; ctx.fillStyle = C[1]; for (let k = 0; k < 10; k++) { const a = k * 0.6283 + t * 0.7; ctx.fillRect(Math.round(x + Math.cos(a) * 13), Math.round(y + Math.sin(a) * 6), k % 2 ? 1 : 2, 1); }
  }
  for (let k = 0; k < AURA_N; k++) {
    let X, Y, z = 1, front; if (all) C = all[k % all.length];
    if (A.move === 'orbit') { const a = t * 1.7 + k * 0.8976; X = Math.cos(a) * 14; Y = -9 + Math.sin(a) * 5 + Math.sin(t * 2 + k * 2) * 4; front = Math.sin(a) > 0; }
    else if (A.move === 'bolt') { if (k > 2) break; const q = (t * 1.4 + k * 0.37) % 1; front = k !== 1; if (q > 0.3 || front === under) continue;   // (a short crackle now here, now there: a line, not a flash)
      const n = Math.floor(t * 1.4 + k * 0.37), px = ((h2(n, k) % 25) - 12); ctx.globalAlpha = a0 * (1 - q / 0.3); let bx = px; for (let j = 0; j < 8; j++) { const nx = bx + (h2(n * 9 + j, k) % 5) - 2; ctx.fillStyle = j % 3 ? C[1] : C[0]; ctx.fillRect(Math.round(x + Math.min(bx, nx)), Math.round(y - 23 + j * 3), Math.abs(nx - bx) + 1, 1); ctx.fillRect(Math.round(x + nx), Math.round(y - 23 + j * 3), 1, 3); bx = nx; } continue; }
    else { const q = (t * (A.move === 'rise' ? 0.65 : 0.45) + k * 0.391) % 1, a = k * 2.4; X = Math.cos(a) * (9 + (k % 3) * 3) + Math.sin(q * 6 + k) * 2; Y = A.move === 'rise' ? 3 - q * 27 : -26 + q * 28; z = q < 0.15 ? q / 0.15 : q > 0.7 ? (1 - q) / 0.3 : 1; front = Math.sin(a) > 0; }
    if (front === under) continue;
    ctx.globalAlpha = a0 * z;
    if (A.bit) drawBit(ctx, A.bit, x + X, y + Y, C, Math.floor(t * 3 + k)); else { ctx.fillStyle = C[3]; ctx.fillRect(Math.round(x + X) - 1, Math.round(y + Y) - 1, 3, 3); ctx.fillStyle = C[k % 2]; ctx.fillRect(Math.round(x + X) - (k % 2), Math.round(y + Y), 2, 2); }
  }
  ctx.globalAlpha = a0;
}
function repaint(src, S, tm) {
  const w = src.width, h = src.height, from = pixelsOf(src), c = mkCanvas(w, h), x = c.getContext('2d'), out = x.createImageData(w, h), D = out.data;
  const keep = new Set([INK, OUTLINE, tm.color, tm.shade, tm.light, ...tm.flame].map(k => rgb(k).join())), ramps = (S.bands || [S.cols]).map(c => c.map(rgb)), gem = S.gem.map(rgb), fleck = S.fleck && rgb(S.fleck);
  for (let p = 0; p < w * h; p++) {
    const o = p * 4, r = from[o], g = from[o + 1], b = from[o + 2], a = from[o + 3]; let to = [r, g, b];
    if (a > 200 && !keep.has(r + ',' + g + ',' + b)) {
      const hi = Math.max(r, g, b), lo = Math.min(r, g, b), sat = hi ? (hi - lo) / hi : 0, lum = 0.3 * r + 0.59 * g + 0.11 * b;
      if (lum > 34) {
        if (b > r + 25 && g > r + 15) to = gem[lum > 235 ? 0 : lum > 190 ? 1 : 2];                       // crystal
        else if (sat < 0.32 || (r >= g && g >= b && (g - b) < (r - b) * 0.72 && sat < 0.66 && r < 225)) {   // stone and wood
          const ramp = ramps[(((p % w) + ((p / w) | 0)) >> 3) % ramps.length];
          to = ramp[Math.min(ramp.length - 1, Math.floor(Math.max(0, lum - 34) / 200 * ramp.length))];
          if (fleck && inPattern(S, p % w, (p / w) | 0)) to = fleck;
        }
      }
    }
    D[o] = to[0]; D[o + 1] = to[1]; D[o + 2] = to[2]; D[o + 3] = a;
  }
  x.putImageData(out, 0, 0); return c;
}

// ---- weapon trails ----
// The sweep behind a swing (s: where, which way, with what, how old). In the weapon's rarity's colour, or in your trail's: a light edge and two
// deeper colours inward, and with some of them little shapes that ride the end of the blade and stay hanging a moment.
export const trailCols = (i, k = 0) => { const T = SKINS.trail[i]; return T.sets ? T.sets[k % T.sets.length] : T.cols; };
// It's a crescent: full and sharp at the blade, thinning out and breaking up behind it, and it keeps pace with the blade (swingEase). Each picture of it
// is drawn once and kept, so a swing costs one drawing call a frame (it used to be some 160 little boxes).
const SWEEPS = new Map(), SWEEP_N = 7, SWEEP_T = 0.18, SWEEP_AIMS = 48, SPECK = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const swingEase = (w, p) => (w === 'axe' || w === 'mace' ? Math.pow(p, 1.5) : 1 - (1 - p) * (1 - p));      // (heavy ones gather speed into the blow, light ones are quick at once)
// An axe or a mace comes down from whichever end of its sweep is nearer overhead (1: clockwise, -1: the other way round).
export const chopSide = (aim, arc) => { const off = a => { const d = a + Math.PI / 2; return Math.abs(d - Math.round(d / 6.2831853) * 6.2831853); }; return off(aim - arc / 2) <= off(aim + arc / 2) ? 1 : -1; };
const sweepLong = lv => SWEEP_T + lv * 0.1, sweepNum = lv => (lv ? 11 : SWEEP_N);
function sweepPic(w, n, side, f, pow, sets, key) {
  let c = SWEEPS.get(key); if (c) return c; if (SWEEPS.size > 500) SWEEPS.clear();
  const D = WEAPONS[w], thrust = w === 'spear' || w === 'dagger' || w === 'fists', RR = D.reach + pow * 2 + (thrust ? 2 : 0), aim = (n / SWEEP_AIMS) * 6.2832, W2 = Math.ceil(RR) + 2, H2 = Math.ceil(RR * (thrust ? 1 : 0.85)) + 2, ca = Math.cos(aim), sa = Math.sin(aim);
  c = mkCanvas(W2 * 2 + 1, H2 * 2 + 1); const g = c.getContext('2d'), k = (f + 0.5) / sweepNum(pow), T = (f + 0.35) / sweepNum(pow) * sweepLong(pow), inner = (D.tip || 0.55) - pow * 0.15;
  const lead = thrust ? Math.min(1, 0.45 + k * 2.2) : swingEase(w, Math.min(1, T / D.active)), tail = Math.max(0, (k - 0.16) * (thrust ? 1.1 : 1.2)), thin = k > 0.5 ? 1 - (k - 0.5) * 1.5 : 1;
  for (let y = -H2; y <= H2; y++) for (let x = -W2; x <= W2; x++) {
    const sp = (SPECK[(y & 3) * 4 + (x & 3)] + 0.5) / 16; let p, depth, wide;                                       // p: how far along the sweep this spot is
    if (thrust) { const r0 = D.reach * 0.35; p = (x * ca + y * sa - r0) / (RR - r0); if (p > lead || p < tail) continue; const u = (p - tail) / Math.max(0.01, lead - tail); wide = (w === 'fists' ? 3.6 : 3.2) * thin * Math.pow(u, 0.6) * Math.min(1, (lead - p) * (RR - r0) / 5 + 0.25); depth = Math.abs(-x * sa + y * ca); if (depth > wide || sp > u * 1.5 + 0.3 - k * 0.5) continue; g.fillStyle = sets[0][depth < 0.8 ? 0 : depth < 1.8 ? 1 : 2]; }
    else {
      const Y = y / 0.85, r = Math.hypot(x, Y); if (r > RR + 0.4 || r < RR * inner * 0.85) continue; let q = Math.atan2(Y, x) - aim; q -= Math.round(q / 6.28318) * 6.28318; p = (q * side) / D.arc + 0.5; if (p > lead || p < tail) continue;
      const u = (p - tail) / Math.max(0.01, lead - tail); wide = Math.max(1.2, (1 - inner) * RR * thin * (0.10 + 0.90 * Math.pow(u, 0.8))); depth = RR - r; if (depth > wide || sp > 0.38 + u * 1.25 - k * 0.55 - (depth / wide) * 0.35) continue;
      const C = sets[Math.min(sets.length - 1, Math.floor(p * sets.length))]; g.fillStyle = C[depth < 1.3 ? 0 : depth < wide * 0.5 ? 1 : 2];
    }
    g.fillRect(x + W2, y + H2, 1, 1);
  }
  SWEEPS.set(key, c); return c;
}
export function drawSlash(ctx, s, see = 0.92) {       // (see: how solid it is. Windows draws it over your weapon, so there it lets the blade show.)
  const D = WEAPONS[s.w], T = SKINS.trail[s.skin || 0], skin = T && T.tier ? s.skin : 0, pow = s.pow || 0, lv = Math.round(pow * 2) / 2, k = s.age / sweepLong(lv), a0 = ctx.globalAlpha;
  const thrust = s.w === 'spear' || s.w === 'dagger' || s.w === 'fists';
  if (k < 1) {
    const n = ((Math.round(s.aim / 6.2832 * SWEEP_AIMS) % SWEEP_AIMS) + SWEEP_AIMS) % SWEEP_AIMS, f = Math.floor(k * sweepNum(lv)), side = s.side < 0 ? -1 : 1, sets = skin ? (T.sets || [T.cols]) : [['#ffffff', '#f3f0ea', s.col]];
    const c = sweepPic(s.w, n, side, f, lv, sets, s.w + n + (thrust ? 't' : side > 0 ? 'r' : 'l') + f + '|' + lv + '|' + (skin || s.col)); ctx.globalAlpha = a0 * (see - 0.3 * k); const X = thrust && s.ox !== undefined ? s.ox : 0, Y = thrust && s.ox !== undefined ? s.oy : 0;      // (a thrust goes out along the weapon, from the hand)
    ctx.drawImage(c, Math.round(s.x + X) - (c.width >> 1), Math.round(s.y + Y) - (thrust ? 7 : 6) - (c.height >> 1));
  }
  // A charged mace throws short streaks off the end of its sweep, in the trail's own colours (pow: how far it was charged).
  if (pow > 0.3 && !thrust) for (let i = 0, n = Math.round(4 + pow * 5); i < n; i++) {
    const q = (i + 0.5) / n, v = (s.age - q * 0.05) / (s.max - 0.05); if (v < 0 || v >= 1) continue;
    const an = s.aim + s.side * D.arc * (q - 0.5), r = D.reach + 1 + v * (7 + (i * 5) % 4 * 2) * pow, C = skin ? trailCols(skin, i) : null, l = 4 * (1 - v);
    ctx.globalAlpha = a0 * (1 - v) * 0.9; ctx.fillStyle = C ? C[i % 3] : i % 2 ? '#ffffff' : s.col;
    for (let j = 0; j < l; j++) ctx.fillRect(Math.round(s.x + Math.cos(an - s.side * j * 0.035) * (r - j * 0.6)), Math.round(s.y - 6 + Math.sin(an - s.side * j * 0.035) * (r - j * 0.6) * 0.85), 1, 1);
  }
  if (skin && T.bit) for (let i = 0; i < 4; i++) {
    const v = (s.age - i * 0.03) / (s.max - 0.1); if (v < 0 || v >= 1) continue;
    const an = thrust ? s.aim : s.aim + s.side * D.arc * ((i + 0.5) / 4 - 0.5), r = thrust ? D.reach * (0.45 + i * 0.2) : D.reach - 1 + v * 4;
    ctx.globalAlpha = a0 * Math.min(1, (1 - v) * 1.8); drawBit(ctx, T.bit, s.x + Math.cos(an) * r + (thrust ? -Math.sin(an) * (i % 2 ? 3 : -3) : 0), s.y - 6 + Math.sin(an) * r * 0.85 + v * 3, T.cols, i + Math.floor(s.age * 8));
  }
  ctx.globalAlpha = a0;
}
export const slashTime = (skin, pow = 0) => Math.max((SKINS.trail[skin || 0] || {}).bit ? 0.42 : SWEEP_T, pow ? SWEEP_T + pow * 0.14 : 0);
// The streak behind an arrow in flight: x, y its middle, a the way it's going.
export function drawStreak(ctx, i, x, y, a, t) {
  const T = SKINS.trail[i], ca = Math.cos(a), sa = Math.sin(a), a0 = ctx.globalAlpha; if (!T || !T.tier) return;
  for (let k = 11; k >= 0; k--) { const d = 8 + k * 2, C = trailCols(i, k >> 1); ctx.globalAlpha = a0 * (0.9 - k * 0.07); ctx.fillStyle = C[T.sets ? 2 : k < 3 ? 1 : k < 8 ? 2 : 3]; ctx.fillRect(Math.round(x - ca * d) - (k < 6 ? 1 : 0), Math.round(y - sa * d), k < 6 ? 2 : 1, k < 6 ? 2 : 1); }
  if (T.bit) for (let k = 0; k < 3; k++) { const v = (t * 3 + k / 3) % 1, d = 10 + v * 24; ctx.globalAlpha = a0 * (1 - v); drawBit(ctx, T.bit, x - ca * d - sa * Math.sin(t * 9 + k * 2) * 3, y - sa * d + ca * Math.sin(t * 9 + k * 2) * 3, T.cols, k); }
  ctx.globalAlpha = a0;
}
