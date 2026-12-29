// DRAWING THE WORLD, every frame. Order: ground, things lying flat, then everything that stands up (trees, walls,
// doors, Hearths, chests, fighters) sorted top to bottom so people walk behind things, then arrows, fire and sparks,
// incoming supply crates, the building preview, and markers at the screen's edge.

import { piecesOf } from './pieces.js';
import { Birds, drawBird, birdShadow, birdDepth } from './birds.js';
import { T } from '../shared/map.js';
import { VIEW, ARM, STRIDE, shoulderAt, swingArm, reachArm } from './gait.js';
import { WEAPONS, RARITY, TEAMS, PIECES, SPELLS, BUILDINGS } from '../shared/data.js';
import { firstBlock, bodies } from '../shared/physics.js';
import { hiddenFrom, weaponOf, spellOf, manning, blinkSpot, chargeOf } from '../shared/combat.js';
import { hearthSafe, sizeOf, isBuilding, claimOf, pieceAt } from '../shared/build.js';
import { lerp, clamp, angDiff } from '../shared/util.js';
import { mechSprite, mechShift, MECH_SLAM, dropSprites, spritesKept, solidCanvas, groundShadow, buildingSprite, mortarMouth, mortarFire, treeSprite, rockSprite, bushSprite, stumpSprite, pebblesSprite, fallenSprite, wallSprite, palisadeTile, battered, PANES, hearthFlag, doorTile, doorBlock, hearthSprite, tentSprite, CHESTS, CRATE_SPR, CRATE_OPEN, itemSprite, ellipse, pline, INK, ITEM_SPR, h2, pixelsOf, STARRY, mkCanvas, treeKind } from './art.js';
import { bodyFrames, place, putArm, putTop, dress, waistOf, hipsOf, Making, Straight, drawStrips } from './body.js';
import { Land, drawPrints, drawAir } from './land.js';
import { B as Budget, drawParts, motes, dust, smoke, flames, bonfire, EARTH } from './parts.js';
import { drawText, textSprite } from './font.js';
import { dressed, fireCols, spellCols, skinOf, drawSlash, drawStreak, swingEase, chopSide } from './skins.js';
import { drawAura } from './auras.js';
import { drawComet, drawGather, drawWard, drawSpellGround, drawSpell } from './spells.js';
import { mechWait } from '../shared/mech.js';

// (h2: a small hash of two numbers, in art.js: the ground painter uses it too)

// ---------- the drawing surface: a small picture scaled up by a whole number, so every pixel is a sharp square ----------
// One pixel of the picture is about 5 real ones on a phone, so a camera that moved by whole picture pixels went in jerks.
// The picture is one pixel bigger than the screen each way, and the whole canvas is moved by what's left over, in real
// pixels (put): as smooth as the screen can show, at the same cost and with every pixel as sharp.
//   mine   your own fighter, on a small canvas of its own: on the world's grid it would shake by up to one picture pixel
//          against the moving world, right in the middle of the screen. Feet at (MX, MY).
//   marks  the markers at the screen's edge (they stay put while the world moves); redrawn only when they change
const LIST = [];                                         // (what stands up this frame: the same array every time)
// how far each kind of thing reaches from its foot: to the side, and up
const REACH = { f: [26, 34], mech: [36, 72], [T.TREE]: [28, 60], [T.ROCK]: [14, 20], [T.BUSH]: [14, 18], [T.STUMP]: [12, 14], [T.PEBBLES]: [10, 8], [T.WALL]: [12, 34], piece: [24, 50], building: [34, 74], chest: [14, 20], crate: [16, 26], other: [80, 90] };
const MW = 128, MH = 112, MX = 64, MY = 84;
export const Extra = { make: null };                       // (the Windows version's own graphics hook in here: src/desktop/. On the web there's nothing)
export const HOP = 0.26;                                  // seconds climbing into a Golem takes, to look at
export function createView(canvas, mine, marks) {
  const V = { hour: 0, canvas, ctx: canvas.getContext('2d', { alpha: false }), mine, mctx: mine.getContext('2d'), marks, kctx: marks.getContext('2d'), marksKey: '', w: 480, h: 270, scale: 1, dpr: 1 };
  V.resize = () => {
    const dpr = window.devicePixelRatio || 1, cw = innerWidth, ch = innerHeight;
    const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
    const target = ch < 520 ? 236 : 266;                         // phones see a little less, so fighters stay big enough
    let s = Math.max(1, Math.round(ph / target));
    if (ph / s < 215 && s > 1) s--;                              // keep the view between about 215 and 300 pixels tall
    if (ph / s > 300) s++;
    V.narrow = s;
    if (V.wide) { const w = Math.max(1, Math.floor(ph / 290)); if (w < s && ph / w <= 420) s = w; }   // at a mortar: room for all of its reach (main.js widen)
    V.scale = s; V.dpr = dpr;
    V.w = Math.ceil(pw / s); V.h = Math.ceil(ph / s);
    for (const [c, w, h] of [[canvas, V.w + 1, V.h + 1], [mine, MW, MH], [marks, V.w, V.h]]) {
      c.width = w; c.height = h; c.style.width = (w * s) / dpr + 'px'; c.style.height = (h * s) / dpr + 'px';
      c.getContext('2d').imageSmoothingEnabled = false;
    }
    V.marksKey = '';
  };
  // Moves a canvas to a real pixel of the screen (only written when it changes).
  V.put = (c, x, y) => { if (c.atX === x && c.atY === y && c.atD === V.dpr) return; c.atX = x; c.atY = y; c.atD = V.dpr; c.style.transform = `translate3d(${x / V.dpr}px,${y / V.dpr}px,0)`; };
  V.show = (c, on) => { if (c.hidden === on) c.hidden = !on; };
  V.resize();
  V.gfx = Extra.make ? Extra.make(V) : null;
  return V;
}

// ---------- weapons in hand: drawn pixel by pixel, so they turn to any angle and stay sharp ----------
// A straight rod, filled row by row, so there can be no holes in it. (It was a few one-pixel lines side by side: at most angles
// they didn't quite meet, and the outline under a blade flickered through as it swayed.) A pixel's middle is its whole number.
const QX = [0, 0, 0, 0], QY = [0, 0, 0, 0];
function rod(ctx, x0, y0, x1, y1, col, w) {
  if (w < 2) { pline(ctx, x0, y0, x1, y1, col); return; }
  const l = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / l / 2, uy = (y1 - y0) / l / 2, px = -uy * w, py = ux * w, E = 1e-6;   // (half a pixel past each end, half its width to each side)
  QX[0] = x0 - ux + px; QY[0] = y0 - uy + py; QX[1] = x1 + ux + px; QY[1] = y1 + uy + py; QX[2] = x1 + ux - px; QY[2] = y1 + uy - py; QX[3] = x0 - ux - px; QY[3] = y0 - uy - py;
  ctx.fillStyle = col;
  for (let y = Math.ceil(Math.min(...QY) - E), end = Math.max(...QY) - E; y < end; y++) {
    let a = Infinity, b = -Infinity;
    for (let i = 0, k = 3; i < 4; k = i++) {
      const lo = Math.min(QY[i], QY[k]), hi = Math.max(QY[i], QY[k]); if (y < lo - E || y > hi + E) continue;
      if (hi - lo < E) { a = Math.min(a, QX[i], QX[k]); b = Math.max(b, QX[i], QX[k]); continue; }
      const X = QX[k] + ((y - QY[k]) / (QY[i] - QY[k])) * (QX[i] - QX[k]); if (X < a) a = X; if (X > b) b = X;
    }
    const from = Math.ceil(a - E), n = Math.ceil(b - E) - from; if (n > 0) ctx.fillRect(from, y, n, 1);
  }
}
function seg(ctx, hx, hy, a, from, to, col, w, ink = true) {
  const c = Math.cos(a), s = Math.sin(a);
  if (ink) rod(ctx, hx + c * (from - 1), hy + s * (from - 1), hx + c * (to + 1), hy + s * (to + 1), INK, w + 2);
  rod(ctx, hx + c * from, hy + s * from, hx + c * to, hy + s * to, col, w);
}
const BLADE = ['#d5dbe5', '#d5dbe5', '#cfe4ff', '#ffe28a'];
// A small filled shape, pixel by pixel (no blur): for the axe head, which has to read as a wedge at any angle.
function fillPoly(ctx, pts, col) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  ctx.fillStyle = col;
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
    const X = x + 0.5, Y = y + 0.5;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > Y) !== (yj > Y) && X < ((xj - xi) * (Y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) ctx.fillRect(x, y, 1, 1);
  }
}
// edge: which side of the handle the axe's blade is on (+1 or -1): the side it's moving toward in a swing.
// It turns in steps of a pixel at the tip and sits on whole pixels: swaying as you walk, its edges don't crawl.
const TURNS = 72 / (Math.PI * 2);
// So each way it can be held (not drawn back) is worked out once and kept: as strips of one color, and once it has come back a few times, as one picture. (Box by box it was over half of all the
// drawing in a fight. A picture at once, for every angle of every swing, was worse: making one costs a slow computer more than drawing the strips ten times.) What thrusts goes along by whole pixels.
const HELD = new Map(), KIND = { dagger: 0, sword: 1, spear: 2, axe: 3, bow: 4, mace: 5, scythe: 6 };
// Something to draw on that only remembers: rows of colors.
class Rows { constructor(w, h) { this.w = w; this.h = h; this.fillStyle = ''; this.px = new Array(w * h).fill(''); } fillRect(x, y, w, h) { for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) this.px[j * this.w + i] = this.fillStyle; }
  strips() { const by = new Map(); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w;) { const v = this.px[y * this.w + x]; let n = 1; while (x + n < this.w && this.px[y * this.w + x + n] === v) n++; if (v) { if (!by.has(v)) by.set(v, []); by.get(v).push(x, y, n); } x += n; } return [...by]; } }
export function drawWeapon(ctx, w, r, hx, hy, a, ext, drawFrac, edge = 1) {
  if (drawFrac || ctx.globalAlpha !== 1) return drawWeaponNow(ctx, w, r, hx, hy, a, ext, drawFrac, edge);
  const n = ((Math.round(a * TURNS) % 72) + 72) % 72, key = (KIND[w] * 8 + r) * 144 + n * 2 + (edge > 0 ? 1 : 0); let c = HELD.get(key); hx = Math.round(hx); hy = Math.round(hy);
  if (!c) {
    if (HELD.size > 3000) HELD.clear();
    const co = Math.abs(Math.cos(n / TURNS)), si = Math.abs(Math.sin(n / TURNS)), long = w === 'scythe' ? 21 : 18, wide = w === 'scythe' ? 14 : w === 'axe' ? 10 : w === 'mace' ? 7 : 5;   // (no bigger than it has to be)
    const W = w === 'bow' ? 11 : Math.ceil(co * long + si * wide), H = w === 'bow' ? 11 : Math.ceil(si * long + co * wide), R = new Rows(W * 2 + 1, H * 2 + 1);
    drawWeaponNow(R, w, r, W, H, n / TURNS, 0, 0, edge); HELD.set(key, c = { W, H, used: 0, strips: R.strips(), pic: null });
  }
  if (ext && (w === 'spear' || w === 'dagger')) { hx += Math.round(Math.cos(n / TURNS) * ext); hy += Math.round(Math.sin(n / TURNS) * ext); }
  if (Straight.on && c.used++ < 8) return drawStrips(ctx, c.strips, hx - c.W, hy - c.H, false, 0);
  if (!c.pic) { c.pic = mkCanvas(c.W * 2 + 1, c.H * 2 + 1); drawStrips(c.pic.getContext('2d'), c.strips, 0, 0, false, 0); } ctx.drawImage(c.pic, hx - c.W, hy - c.H);
}
export function drawWeaponNow(ctx, w, r, hx, hy, a, ext, drawFrac, edge = 1) {
  a = Math.round(a * TURNS) / TURNS; hx = Math.round(hx); hy = Math.round(hy);
  const rc = RARITY[r].color, bl = BLADE[r], c = Math.cos(a), s = Math.sin(a), px = -s * edge, py = c * edge;
  switch (w) {
    case 'dagger':
      seg(ctx, hx, hy, a, -1 + ext, 2 + ext, '#5a3a22', 1);
      seg(ctx, hx, hy, a, 3 + ext, 8 + ext, bl, 1);
      rod(ctx, hx + c * (2 + ext) + px * 1.5, hy + s * (2 + ext) + py * 1.5, hx + c * (2 + ext) - px * 1.5, hy + s * (2 + ext) - py * 1.5, rc, 1);
      break;
    case 'sword':
      seg(ctx, hx, hy, a, -2, 2, '#5a3a22', 1);
      seg(ctx, hx, hy, a, 3, 11, bl, 2);
      rod(ctx, hx + c * 2 + px * 2.5, hy + s * 2 + py * 2.5, hx + c * 2 - px * 2.5, hy + s * 2 - py * 2.5, rc, 1);
      break;
    case 'spear':
      seg(ctx, hx, hy, a, -5 + ext, 9 + ext, '#8a5a34', 1);     // (a bit taller than the fighter, not twice their height)
      seg(ctx, hx, hy, a, 9 + ext, 13 + ext, bl, 2);
      ctx.fillStyle = rc; ctx.fillRect(Math.round(hx + c * (8 + ext)), Math.round(hy + s * (8 + ext)), 1, 1);
      break;
    case 'axe': {
      seg(ctx, hx, hy, a, -3, 13, '#6b4528', 1);
      // the head: a wedge on one side of the handle, narrow where it meets the wood, flaring to a curved edge
      const at = (u, v) => [hx + c * u + px * v, hy + s * u + py * v];
      const head = [at(9.5, 0.5), at(12.5, 0.5), at(14.5, 5), at(11, 6.2), at(7.5, 5)];
      const ink = [at(8.5, -0.5), at(13.5, -0.5), at(15.8, 5.2), at(11, 7.4), at(6.2, 5.2)];
      fillPoly(ctx, ink, INK);
      fillPoly(ctx, head, '#a7adb3');
      fillPoly(ctx, [at(10, 1), at(12, 1), at(12.5, 3), at(9.5, 3)], '#c9ced4');           // a shine near the handle
      pline(ctx, ...at(14.4, 5.2), ...at(11, 6.3), bl); pline(ctx, ...at(11, 6.3), ...at(7.6, 5.2), bl);   // the cutting edge
      ctx.fillStyle = rc; ctx.fillRect(Math.round(hx + c * 8), Math.round(hy + s * 8), 1, 1);
      break;
    }
    case 'mace': {
      // a short thick handle and a flanged iron head, the same from every side
      seg(ctx, hx, hy, a, -2, 9, '#6b4528', 1);
      const at = (u, v) => [hx + c * u + px * v, hy + s * u + py * v], eight = R => [0, 1, 2, 3, 4, 5, 6, 7].map(i => at(11.5 + R * Math.cos((i + 0.5) * Math.PI / 4), R * Math.sin((i + 0.5) * Math.PI / 4)));
      fillPoly(ctx, eight(4.9), INK); fillPoly(ctx, eight(3.7), '#8b929a');
      for (const [u, v] of [[15.6, 0], [11.5, 4.1], [11.5, -4.1]]) { const [X, Y] = at(u, v); ctx.fillStyle = INK; ctx.fillRect(Math.round(X) - 1, Math.round(Y) - 1, 3, 3); }
      for (const [u, v] of [[15.2, 0], [11.5, 3.7], [11.5, -3.7]]) { const [X, Y] = at(u, v); ctx.fillStyle = bl; ctx.fillRect(Math.round(X), Math.round(Y), 1, 1); }
      ctx.fillStyle = bl; { const [X, Y] = at(11.5, 0); ctx.fillRect(Math.round(X) - 1, Math.round(Y) - 1, 2, 2); }
      ctx.fillStyle = rc; ctx.fillRect(Math.round(hx + c * 6), Math.round(hy + s * 6), 1, 1);
      break;
    }
    case 'scythe': {
      // a long handle, and at its end a blade that curves away to the side it's moving toward, down to a point
      seg(ctx, hx, hy, a, -5, 15, '#7a5232', 1);
      const at = (u, v) => [hx + c * u + px * v, hy + s * u + py * v];
      fillPoly(ctx, [at(17.3, -1.6), at(18, 3.5), at(16.4, 8.6), at(12, 12.6), at(11.4, 11.4), at(13, 7), at(13, 2.5), at(12.4, -1.6)], INK);
      fillPoly(ctx, [at(16.3, -0.6), at(16.9, 3.5), at(15.4, 8), at(12.5, 11.2), at(14.2, 7), at(14.2, 2.5), at(13.6, -0.6)], '#a7adb3');
      pline(ctx, ...at(14, 1.5), ...at(14.2, 6.5), bl); pline(ctx, ...at(14.2, 6.5), ...at(12.6, 11), bl);   // the cutting edge: the inside of the curve
      ctx.fillStyle = rc; ctx.fillRect(Math.round(hx + c * 11), Math.round(hy + s * 11), 1, 1);
      break;
    }
    case 'bow': {
      // A short hunting bow: about as tall as the fighter's chest, not the whole fighter.
      const H = 5, pull = Math.max(0, drawFrac) * 3.5, arc = (k) => 2.5 * (1 - (k / H) ** 2);
      const pts = [];
      for (let k = -H; k <= H; k += 0.5) pts.push([hx + c * (1 + arc(k)) + px * k, hy + s * (1 + arc(k)) + py * k]);
      ctx.fillStyle = INK; for (const [X, Y] of pts) { ctx.fillRect(Math.round(X) - 1, Math.round(Y), 3, 1); ctx.fillRect(Math.round(X), Math.round(Y) - 1, 1, 3); }
      ctx.fillStyle = '#8a5a34'; for (const [X, Y] of pts) ctx.fillRect(Math.round(X), Math.round(Y), 1, 1);
      const top = [hx + c * 1 + px * H, hy + s * 1 + py * H], bot = [hx + c * 1 - px * H, hy + s * 1 - py * H];
      const sx = hx + c * (1 - pull), sy = hy + s * (1 - pull);
      pline(ctx, top[0], top[1], sx, sy, '#f3e9d4'); pline(ctx, bot[0], bot[1], sx, sy, '#f3e9d4');
      ctx.fillStyle = rc; ctx.fillRect(Math.round(hx + c * 3.5), Math.round(hy + s * 3.5), 1, 1);
      if (drawFrac > 0) { seg(ctx, sx, sy, a, 0, 9, '#c09a63', 1, false); seg(ctx, sx, sy, a, 8, 10, '#d5dbe5', 1, false); }
      break;
    }
  }
}
// Which body frame a fighter shows, and where its weapon points.
const DOWN = Math.PI / 2;
const mixAngle = (a, b, k) => a + angDiff(a, b) * k;
// Each weapon's resting carry, and how far it leans from the aim toward it: the sword low and forward, the spear
// upright, the axe over the shoulder, the dagger down by the side, the bow lowered. It still follows where you aim.
function carryAngle(w, aim, dir, flip) {
  const side = dir === 'side' || dir === 'fdiag' || dir === 'bdiag', R = (right, left) => (flip ? left : right);   // (the diagonals carry like the side view)
  switch (w) {
    case 'sword':  return mixAngle(aim, side ? R(1.15, Math.PI - 1.15) : dir === 'front' ? DOWN - 0.35 : -DOWN + 0.5, 0.55);   // carried low, point down and forward
    case 'dagger': return mixAngle(aim, side ? R(1.2, Math.PI - 1.2) : dir === 'front' ? DOWN : -DOWN, 0.45);
    case 'spear':  return mixAngle(aim, side ? R(-0.9, -Math.PI + 0.9) : dir === 'front' ? DOWN - 0.45 : -DOWN - 0.35, 0.45);
    case 'axe':    return mixAngle(aim, side ? R(-2.3, -Math.PI + 2.3) : dir === 'front' ? DOWN - 0.8 : -DOWN + 0.6, 0.6);
    case 'mace':   return mixAngle(aim, side ? R(-2.1, -Math.PI + 2.1) : dir === 'front' ? DOWN - 0.7 : -DOWN + 0.6, 0.5);   // on the shoulder, like the axe
    case 'scythe': return mixAngle(aim, side ? R(-1.2, -Math.PI + 1.2) : dir === 'front' ? DOWN - 0.6 : -DOWN - 0.4, 0.55);
    case 'bow':    return mixAngle(aim, side ? R(0.6, Math.PI - 0.6) : dir === 'front' ? DOWN : -DOWN, 0.35);
  }
  return aim;
}
// How stiff each weapon's "spring" to the hand is: heavy ones lag and swing more, light ones snap round.
// (HEFT: how much its weight tells: how far it drags behind you as you set off and stop, swings with your steps, and overshoots.)
const HEFT = { dagger: 0.2, sword: 0.45, spear: 0.6, axe: 1, mace: 1, scythe: 0.95, bow: 0.3, fists: 0 };
const STIFF = { sword: 210, dagger: 340, spear: 150, axe: 95, mace: 110, scythe: 110, bow: 230, fists: 300 };
// Eight ways to face, by where you aim: east, south-east, south... (screen y points down). Each is a view and whether
// it's flipped (the views are drawn turned to the right).
const OCT = [['side', false], ['fdiag', false], ['front', false], ['fdiag', true], ['side', true], ['bdiag', true], ['back', false], ['bdiag', false]];
const OCT_STEP = Math.PI / 4;
// The nearest eighth to an angle, staying with the last one until it's well into the next (no flicker in between).
function eighth(was, a) { return was === undefined || was === null || Math.abs(angDiff(was * OCT_STEP, a)) > OCT_STEP / 2 + 0.14 ? ((Math.round(a / OCT_STEP) % 8) + 8) % 8 : was; }
// The legs, by the way you walk against the way the body is drawn, in eighths of a turn: ahead they walk, back they walk in reverse, sideways they sidestep (gait.js works each out).
// (st.walk: how far through the stride, 0 to 1, by the ground covered. st.way: 0 ahead, 1 aside, 2 back.)
function stride(f, st, out) {
  if (!f.moving || Math.hypot(f.mx, f.my) < 0.1) { st.way = null; st.rel = undefined; st.walk = 0.25; return out; }
  const { dir, flip } = out, a = angDiff(OCT.findIndex(o => o[0] === dir && o[1] === flip) * OCT_STEP, Math.atan2(f.my, f.mx)) * (flip ? -1 : 1);
  if (st.wayOf !== dir) st.rel = undefined; st.wayOf = dir; st.rel = eighth(st.rel, a); const off = Math.min(st.rel, 8 - st.rel); st.way = off < 2 ? 0 : off === 2 ? 1 : 2;
  out.go = true; out.run = !!f.sprinting; out.rel = st.rel; out.step = Math.min(7, Math.floor((st.walk || 0) * 8)); out.how = (out.run ? 8 : 0) + st.rel; return out;
}
// Which body frame a fighter shows, and where its weapon points. st remembers the last facing.
function poseOf(m, f, t, st) {
  const C = m.cfg.fighter, s = Math.sin(f.aim), c = Math.cos(f.aim), look = st.face;   // (look: the way the body has turned so far, on its way round to the aim)
  st.oct = eighth(st.oct, look);
  let [dir, flip] = OCT[st.oct];
  const a = f.act, W = weaponOf(f), D = WEAPONS[W.w];
  // A drawn bow turns to the nearest straight view (it's drawn side on, toward you and away).
  if (((a && a.type === 'draw') || (st.up > 0.3 && W.w === 'bow' && !(a && a.type === 'swing'))) && (dir === 'fdiag' || dir === 'bdiag')) { if (Math.abs(s) > 0.8) { dir = s > 0 ? 'front' : 'back'; flip = false; } else { dir = 'side'; flip = c < 0; } }
  const sway = f.moving ? Math.sin((st.walk || 0) * 6.2832) * (f.sprinting ? 0.26 : 0.13) * (0.6 + 0.8 * (HEFT[W.w] || 0)) : Math.sin(t * 2 + f.id) * 0.04;   // (in time with your steps)
  const out = { dir, flip, frame: 'idle', w: W.w, r: W.r, ang: carryAngle(W.w, look, dir, flip) + sway, ext: 0, draw: 0, roll: -1, k: STIFF[W.w] || 200, edge: 0, how: -1, step: 0, go: false, run: false, rel: 0 };
  // A roll: how far through it (0 to 1), on the screen's own clock so it's smooth between rules ticks (and between
  // updates online), held to the rules' own count when they part (a pause, a late update).
  if (f.rollT > 0) {
    const sim = 1 - f.rollT / C.rollTime;
    if (!st.rolling) { st.rolling = true; st.rollAt = t - sim * C.rollTime; }
    let p = (t - st.rollAt) / C.rollTime;
    if (Math.abs(p - sim) > 0.12) { p = sim; st.rollAt = t - sim * C.rollTime; }
    out.roll = clamp(p, 0, 1); out.rollDir = (f.rdx || 0) < -0.2 ? -1 : 1;
    return out;
  }
  st.rolling = false;
  if (a && a.type === 'swing') {
    const S = WEAPONS[a.w], thrust = a.w === 'spear' || a.w === 'dagger';
    out.w = a.w; out.r = a.r;
    let side = a.side ? -1 : 1;
    // The axe always chops from up high: it starts at whichever end of its sweep is nearer overhead and comes down
    // and across (swinging up from the hip looked like a scoop). Its blade leads, from the wind-up on.
    const over = a.w === 'axe' || a.w === 'mace', back = a.w === 'mace' ? 0.55 : 0;   // (back: the mace goes up further than its blow is wide)
    if (over) { const aim0 = a.t < S.windup ? f.aim : a.aim; side = chopSide(aim0, S.arc); }
    out.edge = side;
    if (a.t < S.windup) {
      const p0 = S.charge ? Math.min(1, a.t / (S.windup - S.charge.lash)) : a.t / S.windup, p = 1 - Math.pow(1 - p0, 2.2), up = chargeOf(a);   // (a mace is all the way up while it charges, drawn further back, and trembles once it's full)
      out.frame = over ? 'over' : 'wind'; out.k = 700;                       // winding up: follows quickly
      if (thrust) { out.ang = f.aim; out.ext = -4 * p; } else out.ang = over ? f.aim - side * (S.arc / 2 + (0.45 + back) * p + up * 0.3 + (up >= 1 && !a.off ? Math.sin(t * 42) * 0.05 : 0)) : f.aim - side * (S.arc / 2 + 0.4) * p;   // (the axe: raised and drawn back)
    } else {
      const p = clamp((a.t - S.windup) / S.active, 0, 1), e = swingEase(a.w, p), rec = clamp((a.t - S.windup - S.active) / S.recover, 0, 1);
      out.frame = rec < 0.6 ? (a.side ? 'hit2' : 'hit') : 'idle'; out.k = rec < 0.5 ? 0 : over || a.w === 'scythe' ? 130 : 240;   // the strike itself: exact
      if (thrust) { out.ang = a.aim; out.ext = (a.w === 'spear' ? 7 : 6) * e * (1 - rec); }
      else { out.ang = a.aim - side * (S.arc / 2 + back * (1 - e)) + side * S.arc * e + side * (over ? 0.16 : 0.42) * (1 - Math.exp(-rec * 9)); const far = (a.w === 'scythe' ? 3 : 2) * Math.sin(Math.PI * Math.min(1, 0.15 + p * 0.6)) * Math.max(0, 1 - rec * 2.5); out.hx = Math.cos(out.ang) * far; out.hy = Math.sin(out.ang) * far; }   // (it carries on past the blow, and the arm reaches out with it)
    }
    return stride(f, st, out);
  }
  if (a && a.type === 'draw') { stride(f, st, out); out.frame = 'hit'; out.w = 'bow'; out.r = a.r; out.ang = f.aim; out.k = 900; out.draw = clamp(a.t / D.drawTime, 0, 1); return out; }
  if (a && (a.type === 'use' || a.type === 'open')) { out.ang = Math.PI / 2 + (c < 0 ? 0.6 : -0.6); return stride(f, st, out); }
  if (f.exhausted && !f.moving) { out.frame = 'pant'; return out; }
  stride(f, st, out);
  return out;
}

// ---------- one frame ----------
// ---- trees and rocks wearing down, falling, crumbling, growing back ----
export const WOBBLE = 0.3;
export const FALL = 0.8;
export const LIE = 0.9;
export const FADE = 0.5;
export const CRUMBLE = 1.3;
export const GROW = 0.5;
const backOut = p => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;      // overshoots a touch, then settles
// The more a tree has been cut, the deeper the notch in its trunk; a rock cracks once, then again.
function wear(ctx, k, v, cx, by, frac, h) {
  if (!(frac > 0)) return;
  if (k === T.TREE) {
    const pine = treeKind(v) === 2, half = pine ? 2 : 3, d = Math.min(half + 1, 1 + Math.floor(frac * (half + 1))), right = h & 1;
    const x0 = right ? cx + half - d + 1 : cx - half, y = by - (pine ? 4 : 5);
    ctx.fillStyle = INK; ctx.fillRect(x0, y - 1, d, 1); ctx.fillRect(right ? x0 : x0 + d - 1, y - 1, 1, 3);
    ctx.fillStyle = '#d8b98a'; ctx.fillRect(x0, y, d - 1 || 1, 1);
    ctx.fillStyle = '#b58a5a'; ctx.fillRect(x0, y + 1, Math.max(1, d - 1), 1);
    return;
  }
  const small = v % 3 === 0, oy = small ? by - 4 : by - 6, col = '#2e2a26';
  const path = (pts) => { for (let n = 1; n < pts.length; n++) pline(ctx, cx + pts[n - 1][0], oy + pts[n - 1][1], cx + pts[n][0], oy + pts[n][1], col); };
  if (frac > 0.2) path(small ? [[1, -5], [-1, -3], [1, 0]] : [[1, -7], [-1, -4], [1, -1], [-1, 2]]);
  if (frac > 0.55) { path(small ? [[-4, -1], [-2, 1]] : [[-6, -2], [-3, 0], [-5, 3]]); path(small ? [[1, -3], [4, -2]] : [[-1, -4], [3, -3], [5, 0]]); }
}
// A felled tree tips over from its stump, slowly then fast, and lands as a log with its crown squashed on the
// ground; it bounces once, lies there a moment and fades.
function drawFall(ctx, map, fl, viewer) {
  const TS = map.tile, h = h2(fl.tx + map.seed, fl.ty), v = h % 9, cx = fl.tx * TS + 8 + ((h >> 8) % 7) - 3, by = (fl.ty + 1) * TS;
  const after = fl.a - FALL;
  let alpha = after > LIE ? clamp(1 - (after - LIE) / FADE, 0, 1) : 1;
  if (alpha <= 0) return;
  if (after < 0 && viewer && viewer.alive && Math.abs(viewer.y - by) < 40 && Math.abs(viewer.x - cx) < 48) alpha *= 0.6;   // don't hide whoever you're watching
  ctx.globalAlpha = alpha;
  if (after < 0) {
    const s = treeSprite(v, false), ang = (Math.PI / 2) * clamp(fl.a / FALL, 0, 1) ** 2.4;
    ctx.save(); ctx.translate(cx, by - 4); ctx.rotate(ang * fl.dir); ctx.drawImage(s.c, -s.ax, -s.ay + 4); ctx.restore();
  } else {
    const s = fallenSprite(v, fl.dir), hop = after < 0.18 ? Math.round(Math.sin((after / 0.18) * Math.PI) * 2) : 0;
    ctx.drawImage(s.c, Math.round(cx - s.ax), by - s.ay - hop);
  }
  ctx.globalAlpha = 1;
}
// A broken rock: it squashes for a blink, then bursts into solid chunks that tumble, settle and fade.
export function crumbleFx(map, tx, ty) {
  const TS = map.tile, h = h2(tx + map.seed, ty), x = tx * TS + 8 + ((h >> 8) % 7) - 3, y = (ty + 1) * TS - 2, chunks = [];
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2, sp = 25 + Math.random() * 55, big = i < 3;
    chunks.push({ x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 2, z: 4 + Math.random() * 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5, vz: 40 + Math.random() * 60,
      w: big ? 3 : 2, h: big ? 2 : 1 + (Math.random() < 0.5 ? 1 : 0), c: (Math.random() * 3) | 0 });
  }
  return { tx, ty, a: 0, chunks };
}
export function stepCrumble(cr, dt) {
  cr.a += dt;
  for (const c of cr.chunks) {
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.vz -= 260 * dt;
    if (c.z < 0) { c.z = 0; c.vz = Math.abs(c.vz) > 30 ? -c.vz * 0.35 : 0; c.vx *= 0.5; c.vy *= 0.5; }
  }
  return cr.a < CRUMBLE;
}
function drawCrumble(ctx, map, cr) {
  const TS = map.tile, h = h2(cr.tx + map.seed, cr.ty), v = h % 9, cx = cr.tx * TS + 8 + ((h >> 8) % 7) - 3, by = (cr.ty + 1) * TS;
  if (cr.a < 0.08) {                                  // the blink before it gives way: squashed and pale
    const s = rockSprite(v), q = 1 - cr.a / 0.08 * 0.35;
    ctx.save(); ctx.translate(cx, by); ctx.scale(1 + (1 - q) * 0.4, q); ctx.drawImage(s.c, -s.ax, -s.ay); ctx.restore();
    return;
  }
  const brown = v % 3 === 1, cols = brown ? ['#6d5d4b', '#857360', '#a08c74'] : ['#6f6a64', '#8d8780', '#aaa39a'];
  ctx.globalAlpha = clamp((CRUMBLE - cr.a) / 0.35, 0, 1);
  for (const c of cr.chunks) {
    const x = Math.round(c.x), y = Math.round(c.y - c.z);
    if (c.z > 0.5) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(Math.round(c.x), Math.round(c.y) + 1, c.w, 1); }
    ctx.fillStyle = INK; ctx.fillRect(x - 1, y - 1, c.w + 2, c.h + 2);
    ctx.fillStyle = cols[c.c]; ctx.fillRect(x, y, c.w, c.h);
    ctx.fillStyle = cols[2]; ctx.fillRect(x, y, 1, 1);
  }
  ctx.globalAlpha = 1;
}

export function drawWorld(V, m, cam, fx, o) {
  const ctx = V.ctx, t = o.time, alpha = o.alpha, map = m.map, TS = map.tile, S = V.scale;
  Making.left = Making.most; o.fx = fx; o.lit = !!(V.gfx && V.gfx.on); o.hour = V.hour; lookUpSkins(m);
  const X = V.gfx && V.gfx.on ? V.gfx : null, ui = X ? X.ui : ctx;   // (ui: names, bars, numbers, aiming: over the light, on a layer of their own)
  // (Windows draws a strip more than the screen shows, all round: what stands just off it casts its whole shadow into it, and nothing pops in at the edges. vx, vy: where the screen itself begins.)
  const vx = Math.floor(cam.x), vy = Math.floor(cam.y), room = X ? X.room(vx, vy, V.w + 1, V.h + 1) : null, camX = room ? room.x : vx, camY = room ? room.y : vy, W = room ? room.w : V.w + 1, H = room ? room.h : V.h + 1;
  if (V.canvas.width !== W || V.canvas.height !== H) { V.canvas.width = W; V.canvas.height = H; ctx.imageSmoothingEnabled = false; }
  V.put(V.canvas, -Math.round((cam.x - vx) * S), -Math.round((cam.y - vy) * S));
  // Your own fighter's canvas (mc), while you're playing and up: at whole picture pixels on it, the canvas itself at its
  // exact place. Whatever is drawn after the fighter is drawn there again, only onto what's already there (source-atop),
  // so what covers the fighter covers it all the same.
  const own = o.own && o.me && o.me.alive && o.viewer === o.me ? o.me : null, mc = own ? V.mctx : null;
  let mx = 0, my = 0, near = null;
  const big = own && own.mech ? 16 : 0;                 // (driving a Golem, there's more of you for things to stand in front of)
  V.show(V.mine, !!own);
  if (own) {
    const ex = lerp(own.px, own.x, alpha), ey = lerp(own.py, own.y, alpha);
    mx = Math.round(ex); my = Math.round(ey);
    V.put(V.mine, Math.round((ex - cam.x) * S) - MX * S, Math.round((ey - cam.y) * S) - MY * S);
    mc.setTransform(1, 0, 0, 1, 0, 0); mc.globalAlpha = 1; mc.globalCompositeOperation = 'source-over'; mc.clearRect(0, 0, MW, MH);
    mc.setTransform(1, 0, 0, 1, MX - mx, MY - my);
    near = (x, y, pad = 30, up = pad) => x > mx - 30 - big - pad && x < mx + 30 + big + pad && y > my - 40 - big * 2 - up && y < my + 24 + up;   // could it touch the fighter (its weapon, its bar)?
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = Land.snow ? '#4a5a6c' : Land.desert ? '#5c4a2a' : '#1a2a12'; ctx.fillRect(0, 0, W, H);
  o.terrain.setBare(!!(X && X.shades)); o.terrain.draw(ctx, camX, camY, W, H);
  ctx.setTransform(1, 0, 0, 1, -camX, -camY);
  if (X) X.begin(m, cam, camX, camY, W, H, o, own, mx, my);
  const inView = (x, y, pad = 30, up = pad) => x > camX - pad && x < camX + W + pad && y > camY - up && y < camY + H + up + 20;

  const tx0 = Math.max(0, Math.floor(camX / TS) - 2), tx1 = Math.min(map.n - 1, Math.floor((camX + W) / TS) + 2);
  const ty0 = Math.max(0, Math.floor(camY / TS) - 1), ty1 = Math.min(map.n - 1, Math.floor((camY + H) / TS) + 4);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {          // water glints
    if (map.tiles[ty * map.n + tx] !== T.WATER) continue;
    const h = h2(tx, ty);
    if (((t * 2 + (h & 15)) | 0) % 5 === 0) { ctx.fillStyle = '#e6f2ff'; ctx.fillRect(tx * TS + (h % 12) + 2, ty * TS + ((h >> 4) % 12) + 2, 2, 1); }
  }
  // where you may build, while you're building: the edge of your territory (near your Hearth or your buildings), dotted
  if (o.ghost && o.me) {
    // your ground: a light wash of your colour, edged with a solid line (and a dark one just outside it, so it reads on
    // grass, dirt or snow alike)
    const team = o.me.team, in_ = new Map(), claim = (x, y) => { const k = y * map.n + x; if (!in_.has(k)) in_.set(k, claimOf(m, team, x, y)); return in_.get(k); };
    const col = TEAMS[team].light;
    ctx.globalAlpha = 0.09; ctx.fillStyle = col;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (claim(tx, ty)) ctx.fillRect(tx * TS, ty * TS, TS, TS);
    for (const [a, c, w] of [[0.35, '#000', 1], [0.85, col, 0]]) {
      ctx.globalAlpha = a; ctx.fillStyle = c;
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        if (!claim(tx, ty)) continue;
        const x0 = tx * TS, y0 = ty * TS;
        if (!claim(tx, ty - 1)) ctx.fillRect(x0, y0 - w, TS, 1);
        if (!claim(tx, ty + 1)) ctx.fillRect(x0, y0 + TS - 1 + w, TS, 1);
        if (!claim(tx - 1, ty)) ctx.fillRect(x0 - w, y0, 1, TS);
        if (!claim(tx + 1, ty)) ctx.fillRect(x0 + TS - 1 + w, y0, 1, TS);
      }
    }
    ctx.globalAlpha = 1;
    // how far you can reach: a faint ring of dots round you
    if (o.me.alive) {
      const R = m.cfg.fighter.buildReach, n = Math.round(R * 0.5), mx = o.me.x, my = o.me.y;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + t * 0.2; ctx.globalAlpha = 0.22 + 0.1 * Math.sin(t * 3 + i * 0.7); ctx.fillRect(Math.round(mx + Math.cos(a) * R), Math.round(my + Math.sin(a) * R), 1, 1); }
      ctx.globalAlpha = 1;
    }
  }
  if (Land.soft) drawPrints(ctx, t, inView);
  // the ashes of a Hearth that's out, with the time until it lights again
  for (const tm of m.teams) if (!tm.hearth) {
    const f = map.forts[tm.id];
    if (!inView(f.x, f.y)) continue;
    disc(ctx, f.x, f.y - 2, 9, 5, '#2a1e19');
    for (let i = 0; i < 6; i++) { const h = h2(i, Math.floor(t * 3)); if (h & 1) { ctx.fillStyle = h & 2 ? '#ff7a2b' : '#d9493b'; ctx.fillRect(Math.round(f.x - 6 + (h % 12)), Math.round(f.y - 5 + ((h >> 4) % 5)), 1, 1); } }
    drawText(ctx, String(Math.max(0, Math.ceil(tm.hearthBackT - m.time))), f.x, f.y - 16, TEAMS[tm.id].light);
  }
  // fallen fighters
  for (const c of fx.corpses) {
    const age = t - c.t; if (age > 14) continue;
    ctx.globalAlpha = age > 9 ? 1 - (age - 9) / 5 : 1;
    ctx.drawImage(c.spr, Math.round(c.x - c.spr.width / 2), Math.round(c.y - c.spr.height + 4));
    ctx.globalAlpha = 1;
  }
  // scorch marks and the ground under fires
  for (const fi of m.fires) if (inView(fi.x, fi.y)) { ctx.globalAlpha = 0.45; disc(ctx, fi.x, fi.y, fi.r, fi.r * 0.55, '#2a1e19'); ctx.globalAlpha = 1; }
  for (const s of fx.spells) if (inView(s.x, s.y, 90)) drawSpellGround(ctx, s, t);
  // where a supply crate is about to land: its shadow, growing as it comes
  for (const d of m.drops) if (d.state === 'flying' && inView(d.x, d.y, 30)) drawLanding(ctx, m, d, t);
  // where a mortar shell is about to come down (yours too, online, before the server's shows up)
  for (const shots of [m.projectiles, o.extra]) if (shots) for (const p of shots) if (p.kind === 'mortar' && !p.hide && !p.done && inView(p.tx, p.ty, 50)) drawStrike(ctx, p, alpha, t, !o.me || p.team !== o.me.team);
  // loot on the ground: a coloured glow by rarity; Rare and Legendary twinkle
  for (const l of m.loot) {
    if (!inView(l.x, l.y, 20)) continue;
    const age = m.time - l.t, p = l.t < 0 ? 1 : clamp(age / 0.3, 0, 1);
    const x = lerp(l.ox, l.x, p), y = lerp(l.oy, l.y, p) - Math.sin(p * Math.PI) * 10;
    const spr = itemSprite(l.item), rc = l.item.k === 'weapon' ? RARITY[l.item.r].color : null;
    const fade = age > m.cfg.loot.despawn - 5 && l.t >= 0 ? (Math.floor(t * 6) % 2 ? 0.4 : 1) : 1;
    ctx.globalAlpha = 0.4 * fade; disc(ctx, x, l.y + 1, 5, 2, rc || '#000'); ctx.globalAlpha = fade;
    const bob = p >= 1 ? Math.round(Math.sin(t * 3 + l.id)) : 0;
    ctx.drawImage(spr, Math.round(x - spr.width / 2), Math.round(y - spr.height - 1 + bob)); if (X && fade === 1) X.item({ k: 'loot', y: l.y }, c => c.drawImage(spr, Math.round(x - spr.width / 2), Math.round(y - spr.height - 1 + bob)));   // (it shines a little: never lost in the dark)
    if (rc && l.item.r >= 2) {                          // Rare and Legendary twinkle now and then
      const ph = (t * 0.8 + l.id * 0.37) % 1;
      if (ph < 0.18) {
        const sx = Math.round(x + spr.width / 2 - 2), sy = Math.round(y - spr.height - 2 + bob), big = ph > 0.05 && ph < 0.13;
        ctx.fillStyle = '#ffffff'; ctx.fillRect(sx, sy, 1, 1);
        ctx.fillStyle = rc; ctx.fillRect(sx - 1, sy, 1, 1); ctx.fillRect(sx + 1, sy, 1, 1); ctx.fillRect(sx, sy - 1, 1, 1); ctx.fillRect(sx, sy + 1, 1, 1);
        if (big) { ctx.fillRect(sx - 2, sy, 1, 1); ctx.fillRect(sx + 2, sy, 1, 1); ctx.fillRect(sx, sy - 2, 1, 1); ctx.fillRect(sx, sy + 2, 1, 1); }
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---- ground shadows: trees, rocks, stumps and bushes are painted into the ground itself (terrain.js: they only change
  // when a tree falls or grows back), so only the fighters' are drawn each frame (groundShadow in art.js) ----
  {
    const small = groundShadow('fighter', 0), wide = groundShadow('mech', 0);
    ctx.globalAlpha = X && X.shades ? 0.16 : 0.3;          // (the Windows version casts real shadows: this stays as the dark spot under your feet)
    for (const [i, g] of fx.grows) {                     // a tree or rock growing back: its shadow grows with it
      const v = map.tiles[i];
      if (v !== T.TREE && v !== T.ROCK) continue;
      const tx = i % map.n, ty = Math.floor(i / map.n), hh = h2(tx + map.seed, ty), cx = tx * TS + 8 + ((hh >> 8) % 7) - 3, by = (ty + 1) * TS;
      if (!inView(cx, by)) continue;
      const s = groundShadow(v === T.TREE ? 'tree' : 'rock', hh % 9), k = backOut(clamp(g / GROW, 0, 1));
      ctx.drawImage(s.c, cx - s.ax * k, by - s.ay * k, s.c.width * k, s.c.height * k);
    }
    for (const f of m.fighters) {
      if (!f.alive || f === own) continue;
      const x = lerp(f.px, f.x, alpha), y = lerp(f.py, f.y, alpha);
      if (!inView(x, y) || (o.viewer && f !== o.viewer && hiddenFrom(m, f, o.viewer))) continue;
      fighterShadow(ctx, map, f.mech ? wide : small, x, y, fx.grows);
    }
    for (const g of m.golems) if (inView(g.x, g.y)) fighterShadow(ctx, map, wide, g.x, g.y, fx.grows);
    if (!o.lobby) { ctx.fillStyle = '#0c0a10'; for (const b of Birds.list) if (b.s !== 'land' || b.wait <= 0) { ctx.globalAlpha = 0.3 * clamp(1 - b.z / 160, 0.25, 1); birdShadow(ctx, b); } }
    if (own) { mc.globalAlpha = 0.3; fighterShadow(mc, map, own.mech ? wide : small, mx, my, fx.grows); mc.globalAlpha = 1; }
    ctx.globalAlpha = 1;
  }

  // ---- everything that stands up, sorted top to bottom ----
  const list = LIST; list.length = 0;
  o.x0 = camX; o.x1 = camX + W; o.y1 = camY + H;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const i = ty * map.n + tx, v = map.tiles[i];
    if (v === T.TREE || v === T.ROCK || v === T.WALL || v === T.BUSH || v === T.STUMP) list.push({ y: (ty + 1) * TS - (v === T.BUSH ? 3 : 0), k: v, tx, ty });
    else if (v === T.PEBBLES) list.push({ y: (ty + 1) * TS - 8, k: v, tx, ty });
    if (map.sKind[i] && m.builds[i]) { const b = m.builds[i]; list.push({ y: (ty + sizeOf(b.kind)) * TS, k: 'piece', o: b, tx, ty }); }   // a building once, by its bottom row
  }
  for (const f2 of map.forts) if (inView(f2.camp.x, f2.camp.y, 40)) list.push({ y: f2.camp.y + 6, k: 'tent', o: f2 });
  for (const fl of fx.falls) if (inView((fl.tx + 0.5) * TS, (fl.ty + 1) * TS, 60)) list.push({ y: (fl.ty + 1) * TS + (fl.a < FALL ? 0.5 : -6), k: 'fall', o: fl });   // once down, people stand over it
  for (const cr of fx.crumbles) if (inView((cr.tx + 0.5) * TS, (cr.ty + 1) * TS)) list.push({ y: (cr.ty + 1) * TS + 0.5, k: 'crumble', o: cr });
  for (const c of m.chests) if (inView(c.x, c.y, 20)) list.push({ y: c.y + 4, k: 'chest', o: c });
  for (const d of m.drops) if (d.state !== 'flying' && inView(d.x, d.y, 20)) list.push({ y: d.y + 4, k: 'crate', o: d });
  const viewer = o.viewer;
  for (const f of m.fighters) {
    if (!f.alive) continue;
    const x = lerp(f.px, f.x, alpha), y = lerp(f.py, f.y, alpha);
    if (!inView(x, y, 30, f.mech ? 50 : 30)) continue;
    if (viewer && f !== viewer && hiddenFrom(m, f, viewer)) continue;
    list.push({ y, k: 'f', o: f, x });
  }
  for (const g of m.golems) if (inView(g.x, g.y, 30, 50)) list.push({ y: g.y, k: 'f', o: g, x: g.x });   // (nobody in it: drawMech)
  if (!o.lobby) for (const b of Birds.list) if (b.wait <= 0 || b.s !== 'land') list.push({ y: birdDepth(b), k: 'bird', o: b, x: b.x });
  list.sort((a, b) => a.y - b.y);
  const tags = [];                                     // names and bars, over everybody: { x, y, own, draw(ctx) }
  let past = false;                                    // (past your own fighter in the list: what comes now is in front of it)
  for (const e of list) {
    if (own && e.o === own) {
      drawTrail(ctx, own, fx);
      mc.globalCompositeOperation = 'source-over'; drawFighter(mc, m, own, mx, my, fx, o, tags); past = true;
      if (X) X.own(my, c => drawFighter(c, m, own, mx, my, fx, o, null));
      continue;
    }
    if (e.k === 'f' && !e.o.empty) drawTrail(ctx, e.o, fx);
    drawItem(ctx, m, e, fx, o, tags); if (X) X.item(e, c => drawItem(c, m, e, fx, o, null));
    if (!own) continue;
    // (only what reaches the fighter: how far each kind goes to the side and up, a little more than it does)
    const ex = e.x !== undefined ? e.x : e.k === 'piece' ? e.tx * TS + sizeOf(e.o.kind) * 8 : e.tx !== undefined ? e.tx * TS + 8 : e.o.x !== undefined ? e.o.x : mx, dx = Math.abs(ex - mx);
    const R = REACH[e.k === 'piece' && sizeOf(e.o.kind) > 1 ? 'building' : e.k === 'f' && e.o.mech ? 'mech' : e.k] || REACH.other;
    if (past) { if (dx < R[0] + 28 + big && (e.k === 'bird' ? Math.abs(e.o.y - e.o.z - my + 8) < 44 + big : e.y - R[1] < my + 20)) { mc.globalCompositeOperation = 'source-atop'; if (e.k === 'f') drawTrail(mc, e.o, fx); drawItem(mc, m, e, fx, o, null); if (X) X.cover(e, c => drawItem(c, m, e, fx, o, null)); } }
    else if (dx < R[0] + 8 + big && my - e.y < 8 + big) { mc.globalCompositeOperation = 'destination-out'; drawItem(mc, m, e, fx, o, null); }   // behind you: it stands on top of your shadow
  }
  if (!o.lobby) for (const tg of tags) {              // (behind the lobby: no names or bars, just the world)
    if (tg.own && own) { mc.globalCompositeOperation = 'source-over'; tg.draw(X ? X.myUi : mc); continue; }
    tg.draw(ui);
    if (!X && own && near(tg.x, tg.y, 34, 10)) { mc.globalCompositeOperation = 'source-atop'; tg.draw(mc); }
  }
  o.ui = X ? ui : null; drawOver(X ? X.over : ctx, m, fx, o, inView); if (!X) drawAir(ctx, camX, camY, W, H, t, Budget.k);
  const me = o.me, aim = me && me.alive && o.aimLine && !o.ghost;
  if (aim) drawAim(ui, m, me, o.aimLine, alpha, own ? [mx, my, false] : null);
  if (own) {
    if (!X) { mc.globalCompositeOperation = 'source-atop'; drawOver(mc, m, fx, o, near); }
    if (aim) { mc.globalCompositeOperation = 'source-over'; drawAim(X ? X.myUi : mc, m, me, o.aimLine, alpha, [mx, my, true]); }
    mc.globalCompositeOperation = 'source-atop';
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (own) mc.setTransform(1, 0, 0, 1, vx + MX - mx, vy + MY - my);   // (the same place on the screen)
  if (X) ui.setTransform(1, 0, 0, 1, vx - camX, vy - camY);
  for (const c of X ? [ui] : own ? [ctx, mc] : [ctx]) {
    if (fx.flash > 0) { c.fillStyle = `rgba(255,255,255,${Math.min(0.7, fx.flash)})`; c.fillRect(0, 0, V.w + 1, V.h + 1); }
    if (fx.hurt > 0) vignette(c, V.w, V.h, `rgba(217,73,59,${Math.min(0.55, fx.hurt * 1.4)})`);
    if (me && me.alive && me.hp < 30 && !me.mech) vignette(c, V.w, V.h, `rgba(150,20,10,${0.3 + 0.15 * Math.sin(t * 6)})`);
  }
  edgeMarkers(V, m, cam.x, cam.y, o.lobby ? null : me, t, o.guide);
  if (X) X.end();
}

// One thing that stands up, from the sorted list. (tags: where names and bars go; null the second time round, on your
// fighter's own canvas: nothing may move on or be added then.)
function drawItem(ctx, m, e, fx, o, tags) {
  const t = o.time, map = m.map, TS = map.tile, viewer = o.viewer;
  if (e.k === 'f') { drawFighter(ctx, m, e.o, e.x, e.y, fx, o, tags); return; }
  if (e.k === 'chest') { const s = CHESTS[e.o.kind][e.o.opened ? 'open' : 'shut']; ctx.drawImage(s, Math.round(e.o.x - s.width / 2), Math.round(e.o.y - s.height + 4)); return; }
  if (e.k === 'crate') { const d = e.o, s = d.state === 'open' ? CRATE_OPEN : CRATE_SPR; ctx.globalAlpha = d.state === 'open' ? clamp(1 - (d.t - 5) / 3, 0, 1) : 1; ctx.drawImage(s, Math.round(d.x - s.width / 2), Math.round(d.y - s.height + 4)); ctx.globalAlpha = 1; if (d.state === 'crate' && d.by) bar(ctx, d.x, d.y - 16, 16, progressOf(m, d.by), '#5b9bd5'); return; }
  if (e.k === 'tent') { const tm = TEAMS[e.o.team], s = tentSprite(tm.color, tm.shade); ctx.drawImage(s.c, Math.round(e.o.camp.x - s.ax), Math.round(e.o.camp.y + 6 - s.ay)); return; }
  if (e.k === 'piece') { drawPiece(ctx, m, e.o, t, o, tags); return; }
  if (e.k === 'fall') { drawFall(ctx, map, e.o, viewer); return; }
  if (e.k === 'crumble') { drawCrumble(ctx, map, e.o); return; }
  if (e.k === 'bird') { drawBird(ctx, e.o); return; }
  const h = h2(e.tx + map.seed, e.ty), bx = e.tx * TS + 8, by = (e.ty + 1) * TS, i = e.ty * map.n + e.tx;
  let s;
  if (e.k === T.TREE) s = treeSprite(h % 9);
  else if (e.k === T.ROCK) s = rockSprite(h % 9);
  else if (e.k === T.BUSH) s = bushSprite(h % 8);
  else if (e.k === T.STUMP) s = stumpSprite(h % 9);
  else if (e.k === T.PEBBLES) s = pebblesSprite(h % 9);
  else {
    const wall = (x, y) => map.tiles[y * map.n + x] === T.WALL;
    const mask = (e.ty > 0 && wall(e.tx, e.ty - 1) ? 1 : 0) | (e.tx < map.n - 1 && wall(e.tx + 1, e.ty) ? 2 : 0) | (e.ty < map.n - 1 && wall(e.tx, e.ty + 1) ? 4 : 0) | (e.tx > 0 && wall(e.tx - 1, e.ty) ? 8 : 0);
    s = wallSprite(mask, h % 8);
    ctx.drawImage(s.c, e.tx * TS - s.ax, by - s.ay); return;
  }
  if (bx + 60 < o.x0 || bx - 60 > o.x1 || by - s.ay > o.y1) return;   // (off the screen: the rows below it are only looked at for the tall trees in them)
  let fade = 1;      // a tree's leaves go see-through when the one you're watching walks behind them
  if (e.k === T.TREE && viewer && viewer.alive && viewer.y < by - 2 && viewer.y > by - 40 && Math.abs(viewer.x - bx) < 14) fade = 0.45;
  if (fade < 1) ctx.globalAlpha = fade;
  // A hit makes a tree or rock shiver for a moment; one growing back swells up from the ground.
  const wob = fx.wobble.get(i), shake = wob ? Math.round(Math.sin(wob.a * 60) * 1.5 * (1 - wob.a / WOBBLE)) * wob.dir : 0;
  const cx = bx + ((h >> 8) % 7) - 3 + shake, grow = fx.grows.get(i);
  if (grow !== undefined && (e.k === T.TREE || e.k === T.ROCK)) {
    const k = backOut(clamp(grow / GROW, 0, 1));
    ctx.save(); ctx.translate(cx, by); ctx.scale(k, k); ctx.drawImage(s.c, -s.ax, -s.ay); ctx.restore();
  } else {
    ctx.drawImage(s.c, Math.round(cx - s.ax), by - s.ay);
    if (fade < 1) { ctx.globalAlpha = 1; ctx.drawImage(s.c, 0, s.ay - 8, s.c.width, 10, Math.round(cx - s.ax), by - 8, s.c.width, 10); }   // only the leaves go see-through
    if (e.k === T.TREE || e.k === T.ROCK) wear(ctx, e.k, h % 9, Math.round(cx), by, map.worn[i] / (e.k === T.TREE ? m.cfg.gather.tree : m.cfg.gather.rock), h);
  }
  ctx.globalAlpha = 1;
}

// Everything over the fighters: arrows, fires, sparks, numbers, crates coming in, the building preview, the aim lock.
// see(x, y, pad): is it anywhere it could show?
function drawOver(ctx, m, fx, o, see) {
  const t = o.time, alpha = o.alpha, me = o.me, ui = o.ui || ctx;
  for (const h of fx.hops) {                               // climbing into a Golem: up and in, in a quarter of a second
    const k = clamp((t - h.t) / HOP, 0, 1), fr = bodyFrames(h.look).back.idle, x = Math.round(lerp(h.x0, h.x1, k)), p = place(fr, x, Math.round(lerp(h.y0, h.y1 - 26, k) - Math.sin(k * Math.PI) * 12), false);
    if (k < 1 && see(x, h.y1, 30)) ctx.drawImage(fr.n, p.dx, p.dy);
  }
  // ---- arrows and thrown jars ----
  for (const shots of [m.projectiles, o.extra]) if (shots) for (const p of shots) {   // (extra: online, yours, before the server's shows up)
    if (p.kind === 'mortar') { if (!p.hide && !p.done) drawShell(ctx, p, alpha, t, see); continue; }
    const x = lerp(p.px, p.x, alpha), y = lerp(p.py, p.y, alpha);
    if (p.hide || p.done || !see(x, y, 20)) continue;
    if (p.s === 'bolt') { drawBlast(ctx, p, x, y, t, fireSkin(p.owner)); continue; }
    if (p.s === 'cinder') {                                // a cinder, thrown up out of the burst and coming down
      const k = clamp(p.life / SPELLS.bolt.cinder.time, 0, 1), up = Math.sin(k * Math.PI) * 20 + 3, C = fireCols(fireSkin(p.owner), t), X = Math.round(x), Y = Math.round(y - up);
      disc(ctx, x, y, 2, 1, 'rgba(0,0,0,.3)');
      ctx.fillStyle = C[4]; ctx.fillRect(Math.round(x - p.vx * 0.05) - 1, Y + (k > 0.5 ? 4 : -4), 2, 2); ctx.fillStyle = C[3]; ctx.fillRect(Math.round(x - p.vx * 0.025) - 1, Y + (k > 0.5 ? 2 : -2), 3, 3);
      ctx.fillStyle = INK; ctx.fillRect(X - 3, Y - 2, 6, 4); ctx.fillRect(X - 2, Y - 3, 4, 6); ctx.fillStyle = C[2]; ctx.fillRect(X - 2, Y - 2, 4, 4); ctx.fillStyle = C[0]; ctx.fillRect(X - 1, Y - 1, 2, 2);
      continue;
    }
    if (p.kind === 'fireball') {                           // a ball of fire, low over the ground, with a flickering tail
      if (!p.s || p.s === 'fireball') { drawComet(ctx, p, x, y, t, fireSkin(p.owner)); continue; }
      const a = Math.atan2(p.vy, p.vx), yy = y - 6;
      disc(ctx, x, y, 3, 1, 'rgba(0,0,0,.3)');
      if (p.s === 'ember') {                             // a turret's: a ball of flame with a long tail that waves, thrown high and coming down on its mark
        const far = Math.hypot(p.vx, p.vy) || 1, up = 24 * clamp(p.life / 0.35, 0, 1), Y = yy - up, ca = p.vx / far, sa = p.vy / far;
        ctx.globalAlpha = 0.3; disc(ctx, x, Y, 12, 11, '#ff8a2b'); ctx.globalAlpha = 1;
        for (let i = 11; i >= 1; i--) { const w = Math.sin(t * 22 + i * 1.1) * i * 0.4, s = i > 8 ? 2 : i > 4 ? 3 : 5; ctx.fillStyle = i > 6 ? '#8a3a2a' : i > 3 ? '#d9493b' : '#ff7a2b'; ctx.fillRect(Math.round(x - ca * i * 3 - sa * w) - (s >> 1), Math.round(Y - sa * i * 3 + ca * w) - (s >> 1), s, s); }
        disc(ctx, x, Y, 8, 8, INK); disc(ctx, x, Y, 7, 7, '#d9493b'); disc(ctx, x, Y, 5, 5, '#ff8a2b'); disc(ctx, x, Y, 3, 3, '#ffd463'); ctx.fillStyle = '#fff6d0'; ctx.fillRect(Math.round(x) - 1, Math.round(Y) - 1, 2, 2);
        continue;
      }
      for (let i = 4; i >= 1; i--) { ctx.fillStyle = i > 2 ? '#d9493b' : '#ff7a2b'; ctx.fillRect(Math.round(x - Math.cos(a) * i * 2.5) - 1, Math.round(yy - Math.sin(a) * i * 2.5) - 1, 2, 2); }
      ctx.fillStyle = INK; ctx.fillRect(Math.round(x) - 3, Math.round(yy) - 2, 6, 5); ctx.fillRect(Math.round(x) - 2, Math.round(yy) - 3, 4, 7);
      ctx.fillStyle = '#ff7a2b'; ctx.fillRect(Math.round(x) - 2, Math.round(yy) - 2, 4, 4);
      ctx.fillStyle = '#ffd463'; ctx.fillRect(Math.round(x) - 1, Math.round(yy) - 1, 2, 2);
      continue;
    }
    if (p.kind === 'jar') {
      const k = 1 - p.life / p.max, lift = Math.sin(k * Math.PI) * 14 + 6, s = ITEM_SPR.fire;
      disc(ctx, x, y, 3, 1, 'rgba(0,0,0,.3)');
      ctx.drawImage(s, Math.round(x - s.width / 2), Math.round(y - lift - s.height / 2));
      continue;
    }
    const a = Math.atan2(p.vy, p.vx), yy = y - 7, trail = WORN.trail.get(p.owner); if (trail) drawStreak(ctx, trail, x, yy, a, t);
    seg(ctx, x, yy, a, -7, 0, '#c09a63', 1);
    seg(ctx, x, yy, a, 0, 2, p.full ? '#ffe28a' : '#d5dbe5', 1, false);
    ctx.fillStyle = '#f3e9d4'; ctx.fillRect(Math.round(x - Math.cos(a) * 7), Math.round(yy - Math.sin(a) * 7), 1, 1);
    ellipse(ctx, x, y, 2, 0, 'rgba(0,0,0,.25)');
  }
  // ---- firebombs burning ----
  for (const fi of m.fires) {
    if (!see(fi.x, fi.y, fi.r * 1.4, fi.r + 12)) continue;
    const k = clamp(fi.t / 0.8, 0, 1) * clamp((fi.max + 0.1 - fi.t) * 5, 0.3, 1), n = fi.hot ? 3 : 8;   // (it catches quickly, and dies down at the end)
    const F = fireArt(fi, n);
    if (!o.lit) { ctx.globalAlpha = 0.16 + 0.05 * Math.sin(t * 11 + fi.id); disc(ctx, fi.x, fi.y, fi.r * 1.35, fi.r * 0.8, '#ffb347'); ctx.globalAlpha = 1; }
    for (const [x, y, i] of F.at) if (see(x, y, 14)) flames(ctx, x, y + 2, 7 - (i % 3), (8 + (i * 5) % 6) * k, t + i, flameCols(fireSkin(fi.owner)), i * 3 + fi.id);
  }
  // ---- swing trails, sparks, numbers ----
  for (const s of fx.slashes) { const st = s.id !== undefined && s.age < 0.12 ? fx.pose.get(s.id) : null; if (st && st.x !== undefined) { s.x = st.x; s.y = st.y; const P = st.pose; if (P && P.atX !== undefined) { const c = Math.cos(s.aim), n = Math.sin(s.aim), off = (P.atY + 7) * c - P.atX * n; s.ox = -n * off; s.oy = c * off; } } if (see(s.x, s.y, 60)) drawSlash(ctx, s, o.lit ? 0.66 : 0.92); }   // (it goes with whoever swings)
  drawParts(ctx, fx.parts, see);
  for (const b of fx.booms) if (b.life <= b.max && see(b.x, b.y, b.r + 8)) {     // (longer to live than it lasts: not yet)
    const c = boomPic(b.r, Math.min(BOOM_N - 1, Math.floor((1 - b.life / b.max) * BOOM_N)), b.arcane, b.cols && b.cols(t)); ctx.drawImage(c, Math.round(b.x) - (c.width >> 1), Math.round(b.y) - (c.height >> 1)); }
  for (const s of fx.spells) if (see(s.x, s.y, 130)) drawSpell(ctx, s, t);
  for (const r of fx.rings) {
    if (!see(r.x, r.y, r.r1 + 4)) continue;
    const k = 1 - r.life / r.max, rad = lerp(r.r0, r.r1, k), n = Math.max(10, Math.floor(rad * 1.2));
    ctx.globalAlpha = 1 - k; ctx.fillStyle = r.col;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ctx.fillRect(Math.round(r.x + Math.cos(a) * rad), Math.round(r.y + Math.sin(a) * rad * 0.6), 1, 1); }
    ctx.globalAlpha = 1;
  }
  for (const n of fx.nums) { if (!see(n.x, n.y - 27, 40, 14)) continue; const k = n.t / n.max; ui.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; drawText(ui, n.text, n.x + (n.dx || 0) * k, n.y - 22 - k * 10, n.col); ui.globalAlpha = 1; }

  for (const d of m.drops) if (d.state === 'flying' && d.t < FLY) drawFlyingCrate(ctx, m, d);
  if (o.ghost) drawGhost(ui, m, o.ghost, t);
  if (me && me.alive && o.targetId && !o.ghost) drawLock(ui, m, o.targetId, alpha, t);
  if (me && me.alive && o.guide && o.guide.at && !o.ghost) drawGuide(ui, me, o.guide, alpha, t);
}
// The tutorial: a gold arrow bobbing over what the line is about, and a trail of dots from you to it.
function drawGuide(ctx, me, g, alpha, t) {
  const { x, y, up } = g.at, mx = lerp(me.px, me.x, alpha), my = lerp(me.py, me.y, alpha), d = Math.hypot(x - mx, y - my);
  if (g.way && d > 60) for (let r = 22 + (t * 26) % 15, n = Math.min(d - 26, 190); r < n; r += 15) { const X = Math.round(mx + (x - mx) * r / d), Y = Math.round(my + (y - my) * r / d); ctx.globalAlpha = 0.85 * Math.min(1, (n - r) / 40); ctx.fillStyle = INK; ctx.fillRect(X - 2, Y - 1, 4, 3); ctx.fillStyle = '#ffd463'; ctx.fillRect(X - 1, Y, 2, 1); }
  ctx.globalAlpha = 1; const X = Math.round(x), Y = Math.round(y - up - 4 + Math.sin(t * 5) * 2.4);
  for (const [col, o] of [[INK, 1], ['#ffd463', 0]]) { ctx.fillStyle = col; ctx.fillRect(X - 1 - o, Y - 6 - o, 3 + 2 * o, 5 + o); for (let k = 0; k < 5; k++) ctx.fillRect(X - 4 + k - o, Y - 1 + k, 9 - 2 * k + 2 * o, 1 + o); }
  ctx.fillStyle = '#fff3cf'; ctx.fillRect(X - 1, Y - 6, 1, 5);
}

// A fighter's shadow. Standing in a tree's (rock's, bush's) shadow, the overlap is left out of theirs: shadows were
// always one layer, so where two overlap it's no darker. (Only for someone near one, row by row; everyone else, straight
// on. Cutting it out on a canvas meant changing and copying one for every such fighter, every frame.)
function fighterShadow(ctx, map, sh, x, y, grows) {
  const fx0 = Math.round(x - sh.ax), fy0 = Math.round(y - sh.ay), M = shadeMask(sh.c), w = sh.c.width;
  const near = shadeNear(map, fx0 + M.x0, fy0 + M.y0, M.x1 - M.x0, M.y1 - M.y0, grows);
  if (!near.length) { ctx.drawImage(sh.c, fx0, fy0); return; }
  const taken = (px, py) => { for (const s of near) { const c = s.c, a = px - s.x, b = py - s.y; if (a >= 0 && b >= 0 && a < c.width && b < c.height && shadeMask(c).on[b * c.width + a]) return true; } return false; };
  ctx.fillStyle = '#000';
  for (let j = M.y0; j < M.y1; j++) for (let i = M.x0, from = -1; i <= M.x1; i++) {
    const on = i < M.x1 && M.on[j * w + i] && !taken(fx0 + i, fy0 + j);
    if (on && from < 0) from = i; else if (!on && from >= 0) { ctx.fillRect(fx0 + from, fy0 + j, i - from, 1); from = -1; }
  }
}
// Which pixels of a shadow's picture are filled (they're all solid black), and the box round them.
const MASKS = new Map();
function shadeMask(c) {
  let M = MASKS.get(c); if (M) return M;
  const px = pixelsOf(c), w = c.width, h = c.height, on = new Uint8Array(w * h);
  M = { on, x0: w, y0: h, x1: 0, y1: 0 };
  for (let i = 0; i < on.length; i++) if (px[i * 4 + 3] > 127) { const x = i % w, y = (i / w) | 0; on[i] = 1; M.x0 = Math.min(M.x0, x); M.x1 = Math.max(M.x1, x + 1); M.y0 = Math.min(M.y0, y); M.y1 = Math.max(M.y1, y + 1); }
  MASKS.set(c, M); return M;
}
// The shadows painted into the ground (terrain.js, shadows) that overlap a box: the same shapes, in the same places.
const SHADOW_OF = { [T.TREE]: 'tree', [T.ROCK]: 'rock', [T.STUMP]: 'stump', [T.BUSH]: 'bush' };
function shadeNear(map, bx, by, bw, bh, growing) {
  const TS = map.tile, n = map.n, out = [];
  const tx0 = Math.max(0, Math.floor((bx - 40) / TS)), tx1 = Math.min(n - 1, Math.floor((bx + bw + 16) / TS));
  const ty0 = Math.max(0, Math.floor((by - 12) / TS)), ty1 = Math.min(n - 1, Math.floor((by + bh + 10) / TS));
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const v = map.tiles[ty * n + tx], kind = SHADOW_OF[v];
    if (!kind || (growing && growing.has(ty * n + tx))) continue;   // (growing back: not in the ground yet)
    const hh = h2(tx + map.seed, ty), sh = groundShadow(kind, hh % 9);
    const sx = Math.round(tx * TS + 8 + ((hh >> 8) % 7) - 3 - sh.ax), sy = Math.round((ty + 1) * TS - (v === T.BUSH ? 3 : 0) - sh.ay);
    if (sx < bx + bw && sx + sh.c.width > bx && sy < by + bh && sy + sh.c.height > by) out.push({ c: sh.c, x: sx, y: sy });
  }
  return out;
}

// Where a burning firebomb's flames stand, back to front: worked out once, since a fire doesn't move (it was worked out
// and sorted again every frame). (Its glow and scorch stay drawn a row at a time: a picture of them, drawn see-through,
// rounds a shade differently.)
const FIRE_COLS = ['#d9493b', '#ff8a2b', '#ffe07a'], FIRE_ART = new Map();
// Whose skins are in this match: looked up once a frame, by the fighter's number.
const WORN = { fire: new Map(), trail: new Map() }, FLAMES = new Map();
export const wornSkin = (kind, id) => (WORN[kind] && WORN[kind].get(id)) || 0;
function lookUpSkins(m) { for (const k in WORN) { WORN[k].clear(); for (const f of m.fighters) { const i = skinOf(f.look, k); if (i) WORN[k].set(f.id, i); } } }
const fireSkin = id => WORN.fire.get(id) || 0;
const flameCols = i => { if (!i) return FIRE_COLS; let c = FLAMES.get(i); if (!c) { const C = fireCols(i, 0.6); FLAMES.set(i, c = [C[4], C[2], C[1]]); } return c; };
// An ellipse of a size that's drawn a lot (the ground under a fire): its picture, made once. (ellipse() draws it row by row)
const DISCS = new Map();
function disc(ctx, x, y, rx, ry, col) {
  const key = col + rx + ',' + ry; let c = DISCS.get(key);
  if (!c) { if (DISCS.size > 120) DISCS.clear(); c = document.createElement('canvas'); c.width = Math.ceil(rx) * 2 + 3; c.height = Math.ceil(ry) * 2 + 3; ellipse(c.getContext('2d'), c.width >> 1, c.height >> 1, rx, ry, col); DISCS.set(key, c); }
  ctx.drawImage(c, Math.round(x) - (c.width >> 1), Math.round(y) - (c.height >> 1));
}
function fireArt(fi, n = 8) {
  let F = FIRE_ART.get(fi.id);
  if (F && F.x === fi.x && F.y === fi.y && F.r === fi.r) return F;
  if (FIRE_ART.size > 64) FIRE_ART.clear();
  const at = [];
  for (let i = 0; i < n; i++) { const a = i * 2.4 + fi.id, d = fi.r * 0.85 * Math.sqrt((i + 0.4) / n); at.push([fi.x + Math.cos(a) * d, fi.y + Math.sin(a) * d * 0.55, i]); }
  at.sort((p, q) => p[1] - q[1]);
  F = { x: fi.x, y: fi.y, r: fi.r, at };
  FIRE_ART.set(fi.id, F);
  return F;
}

// The aim lock: red corners round the enemy your attack button goes for (they tighten in a little now and then, like the
// gold ones on a locked building spot).
function drawLock(ctx, m, id, alpha, t) {
  const f = bodies(m).find(g => g.id === id);
  if (!f || !f.alive) return;
  const x = Math.round(lerp(f.px ?? f.x, f.x, alpha)), y = Math.round(lerp(f.py ?? f.y, f.y, alpha)), p = Math.round((Math.sin(t * 6) + 1) * 0.75);
  const G2 = f.mech ? 12 : 0, x0 = x - 10 - G2 - p, x1 = x + 9 + G2 + p, y0 = y - 25 - G2 * 2.5 - p, y1 = y + 3 + G2 / 3 + p, L = 4;
  const corners = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]];
  for (const [pass, col] of [[1, '#140d0b'], [0, '#ff5a45']])
    for (const [cx, cy, sx, sy] of corners) {
      ctx.fillStyle = col;
      ctx.fillRect(Math.min(cx, cx + sx * (L - 1)) - pass, cy - pass, L + 2 * pass, 1 + 2 * pass);
      ctx.fillRect(cx - pass, Math.min(cy, cy + sy * (L - 1)) - pass, 1 + 2 * pass, L + 2 * pass);
    }
}

// A soft red glow from the edges of the screen.
function vignette(ctx, W, H, col) {
  const r = Math.hypot(W, H) / 2, g = ctx.createRadialGradient(W / 2, H / 2, r * 0.55, W / 2, H / 2, r);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, col);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W + 1, H + 1);
}
const tag = (tags, x, y, draw, own = false) => { if (tags) tags.push({ x, y, draw, own }); };
function bar(ctx, x, y, w, k, col) {
  x = Math.round(x - w / 2); y = Math.round(y);
  ctx.fillStyle = INK; ctx.fillRect(x - 1, y - 1, w + 2, 4);
  ctx.fillStyle = '#3a2a22'; ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * clamp(k, 0, 1)), 2);
}
function progressOf(m, id) { const f = m.fighters.find(g => g.id === id); return f && f.act && f.act.type === 'open' ? f.act.t / f.act.dur : 0; }

// Which neighbours a wall joins (1 north, 2 east, 4 south, 8 west): any wall or door next to it.
// (Up and down, a wooden run only joins more wood: against stone it ends in a post of its own instead of drawing
// its log tops over the stone's face or leaving a gap above it.)
const kindAt = (map, x, y) => (x < 0 || y < 0 || x >= map.n || y >= map.n ? 0 : map.sKind[y * map.n + x]);
const woodAt = (map, x, y) => { const v = kindAt(map, x, y); return v === 1 || (v === 3 && kindAt(map, x, y - 1) !== 2 && kindAt(map, x, y + 1) !== 2); };   // (a door between stones is drawn as a block, like them)
function joinMask(map, tx, ty) { const r = kindAt(map, tx + 1, ty), l = kindAt(map, tx - 1, ty); return (woodAt(map, tx, ty - 1) ? 1 : 0) | (r >= 1 && r <= 3 ? 2 : 0) | (woodAt(map, tx, ty + 1) ? 4 : 0) | (l >= 1 && l <= 3 ? 8 : 0); }
// Walls remember their picture: looked up again only when something about them changed (their neighbours, how battered or burnt they are, the land).
const Walls = new Map(); let wallsLand = '', wallsSeed = 0;
function wallPic(m, b, v, stone, mask, hurt, char, col) {
  if (wallsLand !== Land.id || wallsSeed !== m.seed) { Walls.clear(); wallsLand = Land.id; wallsSeed = m.seed; } const sig = mask | (stone ? 16 : 0) | (hurt << 5) | (char << 8) | (b.team << 11); let k = Walls.get(b.id); if (k && k.sig === sig) return k.s;
  const s = stone ? wallSprite(mask, v % 8, col) : palisadeTile(mask, col), r = hurt || (char && !stone) ? battered(s, hurt, v, !stone, stone ? 0 : char, !!(mask & 1)) : s; if (r !== s || !(hurt || (char && !stone))) { if (!k) Walls.set(b.id, k = {}); k.sig = sig; k.s = r; } return r;
}
// A turret's fire, k of the way from a shot (0) to the next (1). The shot takes all of it: coals are left glowing in the bowl, an ember grows out
// of them and rises, and only as it's ready does the flame stand up on it, sparks drawn in. (Connor: "still a bright little fire on top of it while it dims")
// wake: an enemy Golem is near (0 to 1): the flame stands up tall and the bowl glows, before the first shot and between them.
export function turretFire(ctx, X, bot, k, t, flame, seed = 0, wake = 0) {
  if (wake) { ctx.globalAlpha = wake * (0.16 + 0.07 * Math.sin(t * 9 + seed)); disc(ctx, X, bot - 42, 17, 15, '#ff8a2b'); ctx.globalAlpha = 1; }
  const grow = clamp((k - 0.12) / 0.8, 0, 1), last = clamp((k - 0.78) / 0.22, 0, 1), r = Math.round(7 * Math.sqrt(grow)), Y = Math.round(bot - 38 - 6 * grow);
  const heat = 0.5 + 0.5 * Math.sin(t * 5 + seed); ctx.globalAlpha = 0.35 + 0.35 * heat; ctx.fillStyle = k < 0.5 ? '#b8392b' : '#ff8a2b'; ctx.fillRect(X - 5, bot - 38, 2, 1); ctx.fillRect(X + 4, bot - 38, 2, 1); ctx.fillRect(X - 1, bot - 37, 2, 1); ctx.globalAlpha = 1;
  if (k < 0.3) for (let i = 0; i < 2; i++) { const p = (t * 0.9 + i / 2) % 1; ctx.globalAlpha = 0.45 * (1 - p) * (1 - k / 0.3); ctx.fillStyle = '#8d867d'; ctx.fillRect(Math.round(X - 1 + Math.sin(p * 5 + i * 3) * 3), Math.round(bot - 41 - p * 14), 2, 2); ctx.globalAlpha = 1; }   // a wisp off the coals
  if (r < 2) return;
  if (last && k < 1) { ctx.globalAlpha = 0.25 * last; disc(ctx, X, Y, 12, 11, '#ffb347'); ctx.globalAlpha = 1; }
  const [rim, mid, core] = k < 0.45 ? ['#7a2a20', '#b8392b', null] : k < 0.78 ? ['#b8392b', '#e0662a', '#ff8a2b'] : ['#d9493b', '#ff8a2b', '#ffd463'];   // dull red, orange, gold
  disc(ctx, X, Y, r + 1, r + 1, INK); disc(ctx, X, Y, r, r, rim); if (r > 2) disc(ctx, X, Y, r - 2, r - 2, mid); if (core && r > 4) disc(ctx, X, Y - 1, r - 4, r - 4, core);
  if (last) { ctx.fillStyle = '#fff6d0'; ctx.fillRect(X - 1, Y - 3, 2, 2); } if (last > 0.35) { flames(ctx, X, Y - 3, wake > 0.5 ? 9 : 6, (2 + 5 * last) * (1 + 1.1 * wake), t, flame, seed); }
  if (last && k < 1) for (let i = 0; i < 8; i++) { const p = (last * 1.6 + i / 8) % 1, w = i * 0.785 + last * 2, R = 15 * (1 - p), n = p < 0.6 ? 2 : 1; ctx.fillStyle = i & 1 ? '#ffd463' : flame[1]; ctx.fillRect(Math.round(X + Math.cos(w) * R), Math.round(Y + Math.sin(w) * R), n, n); }
  if (k === 1) { const ph = (t * 0.8 + (seed % 5) * 0.2) % 1; ctx.globalAlpha = 1 - ph; ctx.fillStyle = '#ffd463'; ctx.fillRect(Math.round(X + Math.sin(ph * 7 + seed) * 5), Math.round(bot - 52 - ph * 12), 1, 1); ctx.globalAlpha = 1; }
}
// A piece just built rises out of the ground: short and wide, then up past its height and settling (a quarter second).
const RISE = 0.28;
function drawPiece(ctx, m, b, t, o, tags) {
  if (!b) return;
  const born = o.fx && o.fx.born && o.fx.born.get(b.id), age = born === undefined ? 9 : t - born;
  if (age >= RISE) return drawPieceNow(ctx, m, b, t, o, tags);
  const TS = m.map.tile, sz = sizeOf(b.kind), k = Math.max(0, age / RISE);
  const up = 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;     // ease out, with a little overshoot
  const sy = 0.15 + 0.85 * up, sx = 1 + (1 - sy) * 0.35, cx = (b.tx + sz / 2) * TS, base = (b.ty + sz) * TS;
  ctx.save(); ctx.translate(cx, base); ctx.scale(sx, sy); ctx.translate(-cx, -base);
  drawPieceNow(ctx, m, b, t, o, tags);
  ctx.restore();
}
// A built piece: palisade, stone wall, door, Hearth or a 2x2 building, in its team's colour, shaking when hit.
// The shimmering ring round a safe Hearth: 22 dots going round, as a loop of pictures (22 small squares a frame, for two minutes of every match, was a tenth of all the drawing).
const RING_N = 12, RINGS = new Map();
function safeRing(col, k) {
  let F = RINGS.get(col); if (!F) RINGS.set(col, F = []); if (F[k]) return F[k];
  const c = F[k] = mkCanvas(35, 21), x = c.getContext('2d'), n = 22, r = 15, q = k / RING_N;
  for (let i = 0; i < n; i++) { const a = ((i + q * 2) / n) * Math.PI * 2; x.globalAlpha = 0.45 + 0.35 * Math.sin((i - q * 9) * Math.PI * 2 / 11 * 3); x.fillStyle = i % 2 ? '#ffffff' : col; x.fillRect(Math.round(17 + Math.cos(a) * r), Math.round(10 + Math.sin(a) * r * 0.55), 1, 1); }
  return c;
}
// How beaten up it looks: whole, chipped, broken, or nearly down.
const hurtOf = b => { const k = b.hp / b.maxHp; return k > 0.8 ? 0 : k > 0.55 ? 1 : k > 0.28 ? 2 : 3; };
// Fire takes hold of whatever wood it's burning against, and leaves it black. (Only a look: what the fire does to it is the match's own business.)
// k: how blackened (stays); on: how strongly it's burning just now (dies down a few seconds after the fire's gone).
export function burnOf(m, b, x, y, t, o) {
  const B = o.fx && o.fx.burn; if (!B) return null; let q = B.get(b.id); const big = isBuilding(b.kind) ? 12 : 4;
  if (!m.fires.length && !q) return null; if (q && q.t === t) return q;
  let near = 0; for (const f of m.fires) if (!f.hot && f.team !== b.team && Math.hypot(f.x - x, (f.y - y) * 1.3) < f.r + big + 6) { near = 1; break; }
  if (!q) { if (!near) return null; B.set(b.id, q = { k: 0, on: 0, t }); }
  const dt = Math.min(0.1, t - q.t); q.t = t; if (near) { q.k = Math.min(1, q.k + dt * 0.42); q.on = Math.min(1, q.on + dt * 2.2); } else q.on = Math.max(0, q.on - dt * 0.3); q.x = x; q.y = y; q.big = big > 4; return q;
}
function wallFire(ctx, cx, foot, size, q, t, seed) {
  const wide = size > 1 ? 13 : 5, n = size > 1 ? 4 : 2; for (let i = 0; i < n; i++) { const h = h2(seed, i * 7 + 3), x = cx - wide + (h % (wide * 2 + 1)), y = foot - 3 - ((h >> 5) % (size > 1 ? 24 : 13)), s = (0.55 + ((h >> 9) % 50) / 100) * q.on; if (s > 0.12) flames(ctx, x, y, size > 1 ? 9 : 7, 3 + 9 * s, t * (0.9 + (h % 3) * 0.1), FIRE_COLS, h % 19); }
}
function drawPieceNow(ctx, m, b, t, o, tags) {
  const map = m.map, TS = map.tile, tm = TEAMS[b.team], x0 = b.tx * TS, by = (b.ty + 1) * TS, cx = x0 + TS / 2;
  const shake = t - b.hitT < 0.15 ? (Math.floor(t * 60) % 2 ? 1 : -1) : 0;
  const v = h2(b.tx, b.ty);
  if (b.kind === 'wall' || b.kind === 'stone') {           // (most of what stands on a late map: kept quick)
    const X = b.tx, Y = b.ty, st = b.kind === 'stone', join = st ? (kindAt(map, X, Y - 1) === 2 ? 1 : 0) | (kindAt(map, X + 1, Y) === 2 ? 2 : 0) | (kindAt(map, X, Y + 1) === 2 ? 4 : 0) | (kindAt(map, X - 1, Y) === 2 ? 8 : 0) : joinMask(map, X, Y);
    const burn = burnOf(m, b, cx, by - 6, t, o), s = wallPic(m, b, v, st, join, hurtOf(b), burn ? Math.round(burn.k * 3) : 0, tm.color); ctx.drawImage(s.c, x0 - s.ax + shake, (st ? by : b.ty * TS) - s.ay); if (burn && burn.on > 0 && !st) wallFire(ctx, cx, by, 1, burn, t, b.id);
    if (t - b.hitT < 3) tag(tags, cx, by - 32, c => bar(c, cx, by - 32, 14, b.hp / b.maxHp, tm.light)); return;
  }
  const stoneish = (x, y) => map.sKind[y * map.n + x] === 2;
  const y0 = b.ty * TS, mask = joinMask(map, b.tx, b.ty);
  if (isBuilding(b.kind)) {
    const gun = b.kind === 'mortar' ? manning(m, b) : null, lean = gun ? Math.round(Math.cos(gun.aim) * 2) : 0, left = b.kind === 'mortar' ? (b.ready || 0) - m.time : 0;   // (a mortar leans the way it's aimed; left: until it's loaded)
    const hurt = b.kind === 'mortar' || b.kind === 'turret' ? 0 : hurtOf(b), burn = burnOf(m, b, x0 + TS, by + 6, t, o), char = burn ? Math.round(burn.k * 3) : 0, whole = buildingSprite(b.kind, tm.color, tm.shade, tm.light, lean, b.kind === 'turret' ? 1 : b.kind !== 'mortar' ? 0 : left <= 0 ? 2 : left < SHELL.every * 0.55 ? 1 : 0, v % 3), s = hurt || (char && b.kind !== 'mortar' && b.kind !== 'turret') ? battered(whole, hurt, v, true, char, false, 1) : whole, bot = (b.ty + 2) * TS, pa = o.fx && o.fx.pulse.get(b.id);
    if (pa !== undefined) {                            // a payout: a little squash and stretch
      const k = Math.sin((pa / 0.4) * Math.PI);
      ctx.save(); ctx.translate(x0 + TS, bot); ctx.scale(1 + 0.07 * k, 1 - 0.1 * k); ctx.drawImage(s.c, -TS - s.ax, -s.ay); ctx.restore();
    } else ctx.drawImage(s.c, x0 - s.ax + shake, bot - s.ay);
    if (b.kind === 'armory') for (let k = 0; k < 3; k++) {   // smoke from the forge
      const ph = (t * 0.45 + k / 3 + (b.id % 7) * 0.13) % 1;
      ctx.globalAlpha = (1 - ph) * 0.45; ctx.fillStyle = '#c8c0b8';
      const r = 1 + Math.round(ph * 2); ctx.fillRect(Math.round(x0 + 24 + Math.sin(ph * 6 + k) * 2) - r, Math.round(bot - 40 - ph * 18) - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }
    if (b.kind === 'mill') {                           // the saw wheel turns
      const wx = x0 - s.ax + 10 + shake, wy = bot - 10, a = t * 7;
      for (let k = 0; k < 2; k++) { const aa = a + k * Math.PI / 2; pline(ctx, Math.round(wx - Math.cos(aa) * 4), Math.round(wy - Math.sin(aa) * 4), Math.round(wx + Math.cos(aa) * 4), Math.round(wy + Math.sin(aa) * 4), '#6b6f75'); }
    }
    if (b.kind === 'armory') for (let k = 0; k < (b.level || 1); k++) { ctx.fillStyle = INK; ctx.fillRect(x0 + 11 + k * 4, bot - 22, 4, 4); ctx.fillStyle = '#ebc152'; ctx.fillRect(x0 + 12 + k * 4, bot - 21, 2, 2); }   // its level, in gold pips
    if (b.kind === 'outpost' && Math.floor(t * 8 + b.id) % 3) { ctx.fillStyle = tm.flame[1]; ctx.fillRect(x0 + 21 + (Math.floor(t * 9) % 3), bot - 9, 2, 2); ctx.fillStyle = tm.flame[2]; ctx.fillRect(x0 + 22, bot - 10, 1, 1); }   // the brazier
    if (b.kind === 'turret') {
      const at = o.fx && o.fx.lobbed.get(b.id);
      turretFire(ctx, x0 + TS, bot, at === undefined ? 1 : clamp((t - at) / BUILDINGS.turret.every, 0, 1), t, tm.flame, b.id, o.fx && o.fx.wakes && o.fx.wakes.has(b.id) ? clamp((t - o.fx.wakes.get(b.id).at) / 0.5, 0, 1) : 0);
    }
    if (b.kind === 'mortar' && left < 0.45) {          // a mortar: all but loaded, a shell hops from the pile into its mouth; then it catches, and burns down there until it's fired
      const [mx, my] = mortarMouth(lean), X = x0 + mx, Y = bot + my, lit = clamp(-left / 0.25, 0, 1);
      if (left > 0) {
        const k = 1 - left / 0.45, sx = x0 + 16 + (lean < 0 ? 8 : -8), sy = bot - 4, x = Math.round(sx + (X - sx) * k), y = Math.round(sy + (Y - sy) * k - 52 * k * (1 - k)), r = k > 0.9 ? 3 : 4;
        disc(ctx, x, y, r, r, INK); disc(ctx, x, y, r - 1, r - 1, '#5a554f'); ctx.fillStyle = '#aaa39a'; ctx.fillRect(x - 2, y - 2, 2, 1);
      } else {
        const F = mortarFire(lean); ctx.save(); ctx.translate(x0, bot); ctx.clip(F.path);   // (behind the near lip: the fire is in the barrel)
        flames(ctx, mx, F.low, 9, 5 + 9 * lit, t, EMBER, b.id); ctx.restore();
      }
    }
    if (b.hp < b.maxHp * 0.5 && !hurt) { pline(ctx, x0 + 8, bot - 16, x0 + 13, bot - 9, INK); pline(ctx, x0 + 13, bot - 9, x0 + 11, bot - 4, INK); }
    if (burn && burn.on > 0) wallFire(ctx, x0 + TS, bot, 2, burn, t, b.id);
    if (o.hour > 0.65 && PANES[b.kind] && pa === undefined) for (const [px, py, w, h] of PANES[b.kind]) { ctx.fillStyle = '#ff9a3c'; ctx.fillRect(x0 + px + shake, bot + py, w, h); ctx.fillStyle = '#ffd463'; ctx.fillRect(x0 + px + shake + 1, bot + py, Math.max(1, w - 2), Math.max(1, h - 1 - (Math.floor(t * 5 + b.id) % 7 === 0 ? 1 : 0))); }
    if (t - b.hitT < 3) tag(tags, x0 + TS, bot - 42, c => bar(c, x0 + TS, bot - (b.kind === 'tower' ? 66 : b.kind === 'turret' ? 62 : 42), 22, b.hp / b.maxHp, tm.light));
    return;
  }
  const hurt = b.kind === 'hearth' ? 0 : hurtOf(b), burn = b.kind === 'hearth' ? null : burnOf(m, b, x0 + TS / 2, by - 6, t, o), char = burn ? Math.round(burn.k * 3) : 0, worn = (s, wood, through) => (hurt || (char && wood) ? battered(s, hurt, v, wood, wood ? char : 0, through) : s);
  if (b.kind === 'door') {
    const open = m.fighters.some(f => f.alive && f.team === b.team && Math.abs(f.x - cx) < 14 && Math.abs(f.y - (by - 8)) < 14);
    const wallish = (x, y) => { const v = map.sKind[y * map.n + x]; return v >= 1 && v <= 3; };   // a door turns along its wall, stone included
    const turn = (wallish(b.tx, b.ty - 1) ? 1 : 0) | (wallish(b.tx + 1, b.ty) ? 2 : 0) | (wallish(b.tx, b.ty + 1) ? 4 : 0) | (wallish(b.tx - 1, b.ty) ? 8 : 0);
    if ((turn & 5) && !(turn & 10) && (stoneish(b.tx, b.ty - 1) || stoneish(b.tx, b.ty + 1))) {   // in an up-down stone run: a block like the stones
      const s = worn(doorBlock(open, tm.color, stoneish(b.tx, b.ty + 1)), false, true); ctx.drawImage(s.c, x0 - s.ax + shake, by - s.ay);
    } else { const s = worn(doorTile(mask, open, tm.color, turn), true, !!(mask & 1)); ctx.drawImage(s.c, x0 - s.ax + shake, y0 - s.ay); }
  } else if (b.kind === 'hearth') {
    const s = hearthSprite(tm.color), fl = tm.flame; ctx.drawImage(s.c, Math.round(cx - s.ax) + shake, by - s.ay - 4);
    const k = 0.4 + 0.6 * (b.hp / b.maxHp), fy = by - 9;
    if (!o.lit) { ctx.globalAlpha = 0.13 + 0.04 * Math.sin(t * 9 + b.id); disc(ctx, cx, by - 6, 26, 13, fl[1]); ctx.globalAlpha = 1; }   // its glow on the ground (the Windows version has real light)
    bonfire(ctx, cx, fy + 3, b.hp / b.maxHp, t, fl, b.id);       // the fire, in the team's colour, lower as it's beaten down
    hearthFlag(ctx, Math.round(cx) + 16 + shake, by - 39, t + b.id, tm.color, tm.shade, tm.light);
    if (hearthSafe(m)) {                                   // safe start: a shimmering ring nobody can get through
      const c = safeRing(tm.light, Math.floor(t * 32) % RING_N); ctx.drawImage(c, Math.round(cx) - 17, Math.round(by - 7) - 10);
    }
    if (h2(b.id, Math.floor(t * 4)) % 3 === 0) { ctx.fillStyle = fl[2]; ctx.fillRect(cx - 3 + (h2(9, Math.floor(t * 4)) % 7), fy - 12 - Math.floor((t * 20) % 6), 1, 1); }
  }
  if (burn && burn.on > 0 && b.kind !== 'stone') wallFire(ctx, cx, by, 1, burn, t, b.id);
  // a bar when recently hit
  if (t - b.hitT < 3 || (b.kind === 'hearth' && b.hp < b.maxHp)) {
    const top = b.kind === 'hearth' ? by - 48 : by - 32;
    tag(tags, cx, top, c => bar(c, cx, top, b.kind === 'hearth' ? 22 : 14, b.hp / b.maxHp, b.kind === 'hearth' ? tm.flame[1] : tm.light));
  }
}

// Where a roll has just been: a fading trail behind it.
function drawTrail(ctx, f, fx) {
  const trail = fx.trails.get(f.id); if (!trail) return;
  const s = bodyFrames(f.look).ghost;
  for (const p of trail) { ctx.globalAlpha = p.a * 0.4; ctx.drawImage(s, Math.round(p.x - s.width / 2), Math.round(p.y - s.height)); }
  ctx.globalAlpha = 1;
}
// The gold ring at your feet, drawn once.
let ringArt = null;
function ring() {
  if (ringArt) return ringArt;
  const c = ringArt = document.createElement('canvas'), g = c.getContext('2d'); c.width = 17; c.height = 9;
  g.globalAlpha = 0.55; g.fillStyle = '#ebc152';
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.fillRect(Math.round(8 + Math.cos(a) * 7), Math.round(4 + Math.sin(a) * 3), 1, 1); }
  return c;
}
// How a fighter stands this frame. The weapon hangs on a damped spring from the hand: it follows the target angle with a
// little weight and overshoot. (Once a frame: this moves it on.)
// Sun on a blade, as it turns through the light (the Windows version).
const SHINE = { dagger: [4, 7], sword: [4, 10], spear: [10, 13], axe: [12, 14], mace: [11, 14], scythe: [13, 15] };
function glint(ctx, pose, p) { if (!SHINE[pose.w]) return; const v = Math.pow(Math.abs(Math.cos(pose.ang * 1.5 - 0.6)), 26); if (v < 0.25) return; const [r0, r1] = SHINE[pose.w], c = Math.cos(pose.ang), s = Math.sin(pose.ang), a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * v; ctx.fillStyle = '#ffffff'; for (let r = r0; r <= r1; r++) ctx.fillRect(Math.round(p.hx + c * (r + pose.ext)), Math.round(p.hy + s * (r + pose.ext)), 1, 1); ctx.globalAlpha = a0; }
const TURN = 24;                                         // how quickly the body follows the aim (higher: quicker)
function nextPose(m, f, fx, o, x, y) {
  let st = fx.pose.get(f.id);
  if (!st) { st = { dir: null, flip: null, ang: null, vel: 0, pose: null }; fx.pose.set(f.id, st); }
  const dt = Math.min(0.05, o.dt || 1 / 60), a = f.act;
  // Turning: the body comes round to where you aim in about a tenth of a second (straight there for a blow or a shot);
  // right about, it comes round facing you. The aim itself is always at once: this is only what you see.
  if (st.face === undefined || f.rollT > 0) st.face = f.aim;
  const off = angDiff(st.face, f.aim), far = Math.abs(off) > 2.7;
  if (far && !st.round) st.round = angDiff(st.face, DOWN) >= 0 ? 1 : -1; else if (Math.abs(off) < 1.2) st.round = 0;
  const left = st.round && Math.sign(off) !== st.round ? off + st.round * Math.PI * 2 : off, k = 1 - Math.exp(-dt * (a && (a.type === 'swing' || a.type === 'draw') ? 60 : TURN));
  st.face = angDiff(0, st.face + left * k);
  // How far the feet have come (gait.js; two steps a stride, heard as they land: main.js, footsteps).
  if (st.x !== undefined) { const d = Math.hypot(x - st.x, y - st.y); if (d < 12) st.walk = ((st.walk || 0) + d / (f.sprinting ? STRIDE.run : STRIDE.walk)) % 1; }
  const vx = st.x === undefined || dt <= 0 ? 0 : clamp((x - st.x) / dt, -260, 260), vy = st.x === undefined || dt <= 0 ? 0 : clamp((y - st.y) / dt, -260, 260);
  st.x = x; st.y = y;
  const pose = poseOf(m, f, o.time, st); weight(m, f, st, pose, vx, vy, dt, o.time);
  st.dir = pose.dir; st.flip = pose.flip;
  const H = HEFT[pose.w] || 0, L = st.lean; if (st.held !== pose.w) { if (st.held !== undefined && st.ang !== null) { st.ang = pose.ang + (pose.flip ? -1 : 1) * 1.3; st.vel = 0; } st.held = pose.w; }   // (a weapon just taken out comes up from the hip)
  if (st.ang === null || pose.k === 0 || pose.roll >= 0) { st.ang = pose.ang; st.vel = 0; }
  else {
    const k = pose.k, damp = 2 * Math.sqrt(k) * (0.84 - 0.34 * H), diff = angDiff(st.ang, pose.ang);
    st.vel += (Math.sin(st.ang) * (L.vx - (L.wx || 0)) - Math.cos(st.ang) * (L.vy - (L.wy || 0))) * 0.07 * H;      // (its far end stays behind when you set off, and swings on when you stop)
    st.vel += (k * diff - damp * st.vel) * dt; st.ang += st.vel * dt;
    if (Math.abs(diff) > 2.6) { st.ang = pose.ang - Math.sign(diff) * 2.6; }        // never trails more than a turn behind
  }
  // how far the hands have come from carrying it to using it (a blow, a drawn bow; the bow stays up a moment after the shot)
  st.up = clamp((st.up || 0) + dt * ((a && (a.type === 'swing' || a.type === 'draw')) || (pose.w === 'bow' && st.twang > 0.12) ? 15 : -6), 0, 1); pose.up = st.up * st.up * (3 - 2 * st.up);
  if (pose.draw > 0) st.drew = pose.draw; pose.loose = pose.w === 'bow' && !pose.draw && pose.up > 0 ? st.drew || 0 : 0;
  L.wx = L.vx; L.wy = L.vy; pose.ang = st.ang; recoil(f, st, pose, dt, o.time, H);
  return (st.pose = pose);
}
// Out of breath: bent over, hands on the knees (a picture of its own).
function drawPant(ctx, F, pose, x, y, white) { const fr = F[pose.dir].pant, p = place(fr, Math.round(x), Math.round(y), pose.flip); ctx.drawImage(white ? (pose.flip ? fr.wf : fr.wn) : pose.flip ? fr.f : fr.n, p.dx, p.dy); pose.atX = p.hx - Math.round(x); pose.atY = p.hy - Math.round(y); return p; }
// Someone with a bow. The bow itself, its angles and where it's held are as they always were (Connor, 28 Dec: "revert back to the original"); the arms are new: one holds it (side on, the
// far one), the other swings as you go, then takes the string, draws it back with the elbow behind, and lets go (Connor: "use both arms that require it... especially the bow").
const away = view => view === 'back' || view === 'bdiag', lerp2 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
function drawArcher(ctx, F, f, pose, st, x, y, white) {
  const X = Math.round(x), Y = Math.round(y), view = pose.dir, flip = pose.flip, fl = flip ? -1 : 1, V = VIEW[view], up = pose.up || 0, still = !pose.go, side = view === 'side', uy = pose.uy || 0, ux = clamp((pose.ux || 0) * fl + (side ? Math.round(up) : 0), -2, 2);
  const fr = bodyOf(F, st, view, { still, wide: still && up > 0.3, run: pose.run, rel: pose.rel, step: pose.step }), p = place(fr, X, Y, flip), ang = flip ? Math.PI - pose.ang : pose.ang, ca = Math.cos(ang), sa = Math.sin(ang), hit = (F[view].hit || F.side.hit), lean = fr.lean, rise = fr.rise;
  const bs = side ? -1 : V.arm, S = s => { const q = shoulderAt(view, s, lean, rise); return [q[0] + ux, q[1] + uy]; }, A = S(bs), B = S(-bs), low = [fr.hand[0] - fr.ox + ux, fr.hand[1] - fr.foot + uy], high = [hit.hand[0] - hit.ox + lean + (pose.ux || 0) * fl, hit.hand[1] - hit.foot - rise + uy], H = up ? lerp2(low, high, up) : low;
  p.hx = X + fl * H[0]; p.hy = Y + H[1]; pose.atX = p.hx - X; pose.atY = p.hy - Y;
  const reach = 1.2 * (1 - up), behind = view === 'back' || ((side || view === 'fdiag') && sa < -0.35) || (view === 'bdiag' && sa < 0.3), bow = () => drawWeapon(ctx, 'bow', pose.r, p.hx + fl * ca * reach, p.hy + sa * reach, pose.ang, 0, Math.max(0, pose.draw), sa < 0 ? -1 : 1);
  const holding = reachArm(H[0] - A[0], H[1] - A[1], 1, 7.5), rest = swingArm(view, -bs, { p: still ? 0 : (pose.step + 0.5) / 8, run: pose.run, rel: pose.rel * Math.PI / 4, still });
  if (!up && !white) {                                    // carrying it: body and arms are one picture, made once a step
    const n = bowKey(ux, uy); let R = fr.dressed[n];
    if (!R) { const mine = [holding, A, side], theirs = [rest, B, view === 'bdiag'], under = [], over = []; for (const m of [mine, theirs]) { (m[2] ? under : over).push([...m, m[2] ? 'b' : 's']); if (!m[2]) under.push([...m, 'e']); } R = fr.dressed[n] = { pic: dress(F, fr, under, over, ux, uy) }; }
    if (behind) bow(); ctx.drawImage(flip ? R.pic.f : R.pic.n, X + (flip ? R.pic.xf : R.pic.x), Y + R.pic.y); if (!behind) bow(); return p;
  }
  // the hand on the string: with it as it's drawn; let go, it springs back past the cheek; then down to your side
  const drawn = Math.max(0, pose.draw), gone = pose.loose, k = gone || drawn, nock = [H[0] + ca * (0.6 - drawn * 3.5) - B[0], H[1] + sa * (0.6 - drawn * 3.5) - B[1]], elbow = side ? [-ca * (0.8 + 3.2 * k), -sa * (0.8 + 2 * k) - 0.4 * k] : [Math.sign(B[0]) * (0.7 + 1.3 * k), away(view) ? -0.7 * k : 0.6]; if (view === 'front') nock[1] = Math.max(nock[1], -0.3);
  const flung = [side ? -ca * 2.6 * gone : Math.sign(B[0]) * 1.6 * gone, -1.6], to = gone ? { e: elbow, h: flung } : { e: elbow, h: nock }, pull = { e: lerp2(rest.e, to.e, up), h: lerp2(rest.h, to.h, up) }, top = white ? 'w' : 's', hidden = away(view);
  const put = (arm, at, k) => putArm(ctx, F, arm, at, X, Y, flip, false, k);
  if (behind) bow(); put(pull, B, hidden ? (white ? 'w' : 'b') : 'e'); put(holding, A, side ? (white ? 'w' : 'b') : 'e');
  drawBody(ctx, white ? (flip ? fr.wf : fr.wn) : flip ? fr.f : fr.n, p.dx, p.dy, fr, ux * fl, uy);
  if (!side) put(holding, A, top); if (!behind) bow(); if (!hidden) put(pull, B, top); return p;
}
// Two hands on a heavy weapon, carried and all the way through its blow: held across you, a hand at the end of the handle and one farther up. (HOLD: where, from the spot between your feet.)
const BOTH = { axe: 2.8, mace: 2.2, scythe: 4, spear: 4.2 }, NTH = { axe: 0, mace: 1, scythe: 2, spear: 3 }, FIFTEEN = Math.PI / 12;  // (how far apart the hands are)
const HOLD = { side: [4, -5], front: [1.4, -4.2], fdiag: [2.9, -4.8], back: [1.8, -5.4], bdiag: [3.6, -5.2] };
// The body for a pose, legs and all: ready made, or made now if there's time; else, for a moment, the one this fighter had last (see shown).
function bodyOf(F, st, view, go) {
  const V = F[view].idle, L = st.body; if (!st.own && Making.left <= 0 && L && L.F === F && L.view === view && L.waited < 6 && !V.had(go)) { L.waited++; return L.fr; }
  const fr = V.go(go); if (L) { L.F = F; L.view = view; L.fr = fr; L.waited = 0; } else st.body = { F, view, fr, waited: 0 }; return fr;
}
const heavyKey = (w, turn, ux, uy) => 72 + ((((Math.round(turn / FIFTEEN) % 24) + 24) % 24) * 4 + NTH[w]) * 18 + (ux + 2) * 3 + uy, standKey = (w, ux, uy) => (ux + 2) * 6 + uy * 2 + (w === 'fists' ? 1 : 0), bowKey = (ux, uy) => 36 + (ux + 2) * 6 + uy * 2;
// The pose to draw somebody in who's only walking, running or standing: the one they're in, if its picture is there or there's time to make it; else the one they were last drawn in, for up to
// six pictures. (In a raid a dozen people need a new one at once. All made on the spot, a school laptop dropped to half its speed.)
function shown(F, f, pose, st, white) {
  if (white || pose.up || pose.roll >= 0 || pose.frame === 'pant' || (f.act && f.act.type !== 'spell')) { st.last = null; return pose; }
  const flip = pose.flip, ux = (pose.ux || 0) * (flip ? -1 : 1), uy = pose.uy || 0, w = pose.w, fr = F[pose.dir].idle.had({ still: !pose.go, wide: false, run: pose.run, rel: pose.rel, step: pose.step }), R = fr && fr.dressed[w === 'bow' ? bowKey(ux, uy) : BOTH[w] ? heavyKey(w, flip ? Math.PI - pose.ang : pose.ang, ux, uy) : standKey(w, ux, uy)], L = st.last;
  if (!R && Making.left <= 0 && L && L.F === F && L.pose.dir === pose.dir && L.pose.flip === flip && L.pose.w === w && L.waited < 6) { L.waited++; const q = L.pose; return { ...pose, go: q.go, run: q.run, rel: q.rel, step: q.step, ux: q.ux, uy: q.uy, ang: BOTH[w] ? q.ang : pose.ang }; }
  const K = L || (st.last = { pose: {} }), q = K.pose; K.F = F; K.waited = 0; q.dir = pose.dir; q.flip = flip; q.w = w; q.go = pose.go; q.run = pose.run; q.rel = pose.rel; q.step = pose.step; q.ux = pose.ux; q.uy = pose.uy; q.ang = pose.ang; return pose;
}
function drawHeavy(ctx, F, f, pose, st, x, y, white, o) {
  const X = Math.round(x), Y = Math.round(y), view = pose.dir, flip = pose.flip, fl = flip ? -1 : 1, V = VIEW[view], a = f.act, swing = a && a.type === 'swing', up = pose.up || 0, still = !pose.go, side = view === 'side', ux = (pose.ux || 0) * fl, uy = pose.uy || 0;
  const fr = bodyOf(F, st, view, { still, wide: still && !!swing, run: pose.run, rel: pose.rel, step: pose.step }), p = place(fr, X, Y, flip), quiet = !up && !white, turn = flip ? Math.PI - pose.ang : pose.ang, ang = quiet ? Math.round(turn / FIFTEEN) * FIFTEEN : turn, ca = Math.cos(ang), sa = Math.sin(ang), gap = BOTH[pose.w];
  const weapon = ext => { drawWeapon(ctx, pose.w, pose.r, p.hx, p.hy, pose.ang, ext, 0, pose.edge || (Math.sin(f.aim - pose.ang) < 0 ? -1 : 1)); if (o.lit && o.hour < 1.4) glint(ctx, pose, p); }, key = quiet ? heavyKey(pose.w, turn, ux, uy) : 0;
  // just carried: body and arms are ready-made pictures, one for each step and each fifteen degrees it's held at (a slow computer pays for every arm drawn by itself)
  const worn = R => { p.hx = X + fl * R.M[0]; p.hy = Y + R.M[1]; pose.atX = p.hx - X; pose.atY = p.hy - Y; const q = R.pic, u = q.top; if (R.back) weapon(0); ctx.drawImage(flip ? q.f : q.n, X + (flip ? q.xf : q.x), Y + q.y); if (!R.back) { weapon(0); putTop(ctx, u, X + (flip ? u.xf : u.x), Y + u.y, flip); } return p; };
  if (quiet && fr.dressed[key]) return worn(fr.dressed[key]);
  const S = s => { const q = shoulderAt(view, s, fr.lean, fr.rise); return [(q[0] - fr.lean) * (view === 'front' ? 0.82 : 1) + fr.lean + ux, q[1] + uy]; }, W = S(V.arm), O = S(-V.arm), mid = fr.lean + ux, G = HOLD[view], bob = still ? 0 : Math.sin((pose.step + 0.5) / 8 * 6.2832) * (pose.run ? 0.8 : 0.5);
  // the hand nearer the head of it: carried, and in a blow (round the middle of the chest, a level one below the face)
  const thrust = pose.w === 'spear', low = view === 'front' ? 1.9 : 0.9, r = thrust ? clamp(2.6 + pose.ext * 0.34, 0.6, 5) : 4.4 + Math.hypot(pose.hx || 0, pose.hy || 0) * 0.5, ext = up ? Math.max(0, pose.ext) * 0.55 : 0;
  const carry = [mid + G[0] + bob * V.f[0] + ca * gap * 0.45, G[1] - fr.rise + uy + sa * gap * 0.45], blow = [mid + W[0] * 0.12 + ca * r, -7.2 - fr.rise + uy + sa * r * 0.88 + low * (1 - Math.abs(sa)) + (thrust && (view === 'front' || view === 'fdiag') ? 2.6 * Math.max(0, sa) : 0)], M = up ? lerp2(carry, blow, up) : carry, E = [M[0] - ca * (gap - ext), M[1] - sa * (gap - ext)];
  p.hx = X + fl * M[0]; p.hy = Y + M[1]; pose.atX = p.hx - X; pose.atY = p.hy - Y;
  // side on, the far arm takes the upper grip; else each hand goes to the arm on its own side
  const [wh, oh] = side || M[0] < E[0] ? [E, M] : [M, E], arm = reachArm(wh[0] - W[0], wh[1] - W[1], 1, 6.4), other = reachArm(oh[0] - O[0], oh[1] - O[1], 1, 6.4);
  const back = view === 'front' ? false : away(view) ? sa < 0.3 : sa < (view === 'side' ? -0.45 : -0.6), wBack = view === 'back' && back, oBack = side || (away(view) && back), top = white ? 'w' : 's', put = (A, at, far, k) => putArm(ctx, F, A, at, X, Y, flip, far, k);
  if (wBack) for (const [A, at] of [[arm, W], [other, O]]) A.e = [Math.sign(at[0] - mid) * 0.6, sa < -0.8 && up > 0.5 ? -1.8 : 2];   // (from behind, only the sleeves show, elbows out)
  if (quiet) {
    const under = [], over = []; for (const [A, at, far, hid] of [[other, O, side, oBack], [arm, W, false, wBack]]) { (hid ? under : over).push([A, at, far, hid ? 'b' : 's']); if (!hid) under.push([A, at, far, 'e']); }
    return worn(fr.dressed[key] = { M, back, pic: dress(F, fr, under, over, ux, uy, !back, side && !back ? [O[0] + other.h[0], O[1] + other.h[1]] : null) });
  }
  if (back) weapon(ext); put(other, O, side, oBack ? (white ? 'w' : 'b') : 'e'); put(arm, W, false, wBack ? (white ? 'w' : 'b') : 'e');
  drawBody(ctx, white ? (flip ? fr.wf : fr.wn) : flip ? fr.f : fr.n, p.dx, p.dy, fr, ux * fl, uy);
  if (!back) weapon(ext); if (!oBack) put(other, O, false, top); else if (side && !back) { ctx.fillStyle = white ? '#ffffff' : F.skin[1]; ctx.fillRect(Math.round(X + fl * (O[0] + other.h[0])) - 1, Math.round(Y + O[1] + other.h[1]) - 1, 2, 2); }
  if (!wBack) put(arm, W, false, top); return p;
}
// A fighter on their feet: the body on its legs, and two arms from the shoulders to wherever the hands are: swinging as you go, round the grip of what you hold, all the way
// through a blow. What's behind goes first; a hand closes over its grip. (A bow: drawArcher; what takes two hands: drawHeavy.)
function drawStanding(ctx, F, f, pose, st, x, y, white, o) {
  const X = Math.round(x), Y = Math.round(y), view = pose.dir, flip = pose.flip, fl = flip ? -1 : 1, a = f.act, swing = a && a.type === 'swing', busy = a && (a.type === 'use' || a.type === 'open'), still = !pose.go, fists = pose.w === 'fists', ux = (pose.ux || 0) * fl, uy = pose.uy || 0;
  const fr = bodyOf(F, st, view, { still, wide: still && !!swing, run: pose.run, rel: pose.rel, step: pose.step }), p = place(fr, X, Y, flip);
  const weapon = () => { if (fists) return; drawWeapon(ctx, pose.w, pose.r, p.hx, p.hy, pose.ang, !swing ? pose.ext : Math.max(0, pose.ext) * 0.55, pose.draw, pose.edge || (Math.sin(f.aim - pose.ang) < 0 ? -1 : 1)); if (o.lit && o.hour < 1.4) glint(ctx, pose, p); };
  const at = (hx, hy) => { p.hx = X + fl * hx; p.hy = Y + hy; pose.atX = p.hx - X; pose.atY = p.hy - Y; };
  if (!swing && !busy && !white) {                        // just walking, standing, running: the arms go with the step, so body and arms are one picture, made once
    const n = standKey(pose.w, ux, uy); let R = fr.dressed[n];
    if (!R) {
      const L = limbs(fr, pose, ux, uy, { still, fists, p: still ? 0 : (pose.step + 0.5) / 8 }), mine = [L.arm, L.W, L.wBack], theirs = [L.other, L.O, L.oBack], under = [], over = []; (L.oBack ? under : over).push([...theirs, L.oBack ? 'b' : 's']); if (!L.oBack) under.push([...theirs, 'e']);
      if (fists) { (L.wBack ? under : over).push([...mine, L.wBack ? 'b' : 's']); if (!L.wBack) under.push([...mine, 'e']); } else if (!L.wBack) under.push([...mine, 'e']);
      const s = F.arm(L.arm.e, L.arm.h, L.wBack), i = Math.round(L.W[0]); R = fr.dressed[n] = { L, pic: dress(F, fr, under, over, ux, uy), s, sx: i + s.l, sf: s.lf - i, sy: Math.round(L.W[1]) + s.t };
    }
    const { L, pic, s } = R, sx = X + (flip ? R.sf : R.sx), sy = Y + R.sy; at(L.hx, L.hy); if (L.wBack && !fists) { ctx.drawImage(flip ? s.ef : s.e, sx, sy); weapon(); ctx.drawImage(flip ? s.sf : s.s, sx, sy); }
    ctx.drawImage(flip ? pic.f : pic.n, X + (flip ? pic.xf : pic.x), Y + pic.y); if (!L.wBack && !fists) { weapon(); ctx.drawImage(flip ? s.sf : s.s, sx, sy); } return p;
  }
  const { arm, other, W, O, wBack, oBack, hx, hy } = limbs(fr, pose, ux, uy, { still, fists, p: st.walk || 0, swing: swing && a, busy }), top = white ? 'w' : 's'; at(hx, hy);
  putArm(ctx, F, other, O, X, Y, flip, oBack, oBack ? (white ? 'w' : 'b') : 'e');
  if (wBack) { if (!fists) { putArm(ctx, F, arm, W, X, Y, flip, true, 'e'); weapon(); } putArm(ctx, F, arm, W, X, Y, flip, true, white ? 'w' : fists ? 'b' : 's'); } else putArm(ctx, F, arm, W, X, Y, flip, false, 'e');
  drawBody(ctx, white ? (flip ? fr.wf : fr.wn) : flip ? fr.f : fr.n, p.dx, p.dy, fr, ux * fl, uy);
  if (!oBack) putArm(ctx, F, other, O, X, Y, flip, false, top); if (!wBack) { weapon(); putArm(ctx, F, arm, W, X, Y, flip, false, top); }
  return p;
}
// Where the two arms are, from their shoulders (in the view's own left and right), and which of them are behind the body. swing: the blow being struck; busy: hands full (healing, opening).
function limbs(fr, pose, ux, uy, { still, fists, p, swing = null, busy = false }) {
  const view = pose.dir, ang = pose.flip ? Math.PI - pose.ang : pose.ang, ca = Math.cos(ang), sa = Math.sin(ang), s1 = VIEW[view].arm, S = s => { const q = shoulderAt(view, s, fr.lean, fr.rise); return [q[0] + ux, q[1] + uy, q[2]]; }, W = S(s1), O = S(-s1), go = s => swingArm(view, s, { p, run: pose.run, rel: pose.rel * Math.PI / 4, still, holds: s === s1 && !fists });
  let arm, other = null; const low = view === 'front' ? 1.7 : view === 'side' ? 0.7 : 0.3, to = (r, d = 0.86) => reachArm(ca * r, sa * r * d + low * (1 - Math.abs(sa)));   // (a level blow goes across the chest, not the face)
  if (swing) { const thrust = swing.w === 'spear' || swing.w === 'dagger' || fists; arm = thrust ? to(clamp((fists ? 2.6 : 2.4) + pose.ext * (fists ? 0.5 : 0.34), 0.8, ARM)) : to(clamp(ARM * 0.86 + Math.hypot(pose.hx || 0, pose.hy || 0), 1, ARM)); }
  else if (busy) { arm = reachArm(view === 'side' ? 2.6 : -W[0] * 0.4, 2.6); other = reachArm(view === 'side' ? 3 : -O[0] * 0.4, 2.4); }
  else arm = go(s1);
  const hx = W[0] + arm.h[0], hy = W[1] + arm.h[1]; if (!other) other = go(-s1);
  // behind the body: side on, the far shoulder's arm; from behind you, what reaches ahead; and whatever points up the screen
  const up = view === 'back' || view === 'bdiag', wBack = swing || busy ? (up ? sa < 0.3 : sa < -0.45 && view !== 'front') : false, oBack = view === 'side' ? O[2] < 0 : view === 'bdiag' ? (other.z ?? 0) < 0.2 : false;
  return { arm, other, W, O, wBack, oBack, hx, hy };
}
// What a blow does to the weapon that struck it. Wood and bodies hold the blade a moment; stone throws it back. A bowstring hums after the shot. (st.bite
// and st.twang are set as it happens: main.js, onEvent.)
function recoil(f, st, pose, dt, t, H) {
  const a = f.act, S = a && a.type === 'swing' ? WEAPONS[a.w] : null, thrust = S && (a.w === 'spear' || a.w === 'dagger' || a.w === 'fists');
  if (st.bite && !S) st.bite = 0;
  if (st.bite && a.t >= S.windup + S.active * 0.35) { st.hard = st.bite > 1; st.bite = 0; if (thrust) st.jab = 0.16; else { st.hold = st.hard ? 0.035 : 0.045 + 0.035 * H; st.holdA = pose.ang; } }
  if (st.jab > 0) { st.jab -= dt; pose.ext -= (st.hard ? 5 : 2.5) * Math.max(0, st.jab / 0.16); pose.ang += Math.sin(t * 95) * (st.hard ? 0.09 : 0.03) * Math.max(0, st.jab / 0.16); if (Math.abs(pose.ext) < 0.4) pose.ext = 0; }
  if (st.hold > 0) { st.hold -= dt; st.kick = angDiff(pose.ang, st.holdA) + Math.sin(t * 110) * 0.03; st.kickV = st.hard ? -(pose.edge || 1) * (11 - 3 * H) : 0; }
  else if (st.kick || st.kickV) { st.kickV += (-300 * st.kick - 15.6 * st.kickV) * dt; st.kick += st.kickV * dt; if (Math.abs(st.kick) < 0.01 && Math.abs(st.kickV) < 0.2) st.kick = st.kickV = 0; }
  if (st.kick) pose.ang += clamp(st.kick, -2.4, 2.4);
  if (st.twang > 0) { st.twang -= dt; if (pose.w === 'bow' && !pose.draw) { const q = Math.max(0, st.twang / 0.28); pose.draw = -0.02 - Math.abs(Math.sin(t * 75)) * 0.4 * q; pose.ang -= (pose.flip ? -1 : 1) * 0.18 * q * q; } }
}
// A body with some weight to it: the chest and head move a pixel or two on the hips. They lean into a run and lag behind a sudden turn, draw back before a
// blow and go through with it, rock away from a hit, dip on landing out of a roll, and breathe. (Only a look: where you are and what you hit never move.)
function weight(m, f, st, pose, vx, vy, dt, t) {
  const L = st.lean || (st.lean = { x: 0, y: 0, vx: 0, vy: 0, dip: 0 }), k = 1 - Math.exp(-dt * 9), a = f.act; L.vx += (vx - L.vx) * k; L.vy += (vy - L.vy) * k;
  if (pose.roll >= 0) { L.x = L.y = 0; L.dip = 1; pose.ux = pose.uy = 0; return; } L.dip = Math.max(0, L.dip - dt * 5.5);
  let tx = (L.vx - vx) / 240, ty = 0, fast = 16;   // (a steady run's lean is in its strides: gait.js)
  if (a && a.type === 'swing') { const S = WEAPONS[a.w], heavy = a.w === 'axe' || a.w === 'mace' ? 1.35 : 1; fast = 38; if (a.t < S.windup) { const p = a.t / S.windup; tx = -Math.cos(f.aim) * 1.5 * p * heavy; ty = heavy > 1 ? p : 0.55 * p; } else { const q = clamp((a.t - S.windup) / (S.active + S.recover), 0, 1); tx = Math.cos(a.aim) * 2.1 * heavy * (1 - q); ty = Math.max(0, Math.sin(a.aim)) * 1.4 * (1 - q); } }
  else if (a && a.type === 'draw') { fast = 24; tx = -Math.cos(f.aim) * 1.2; }
  const since = m.time - (f.hurtT ?? -9); if (since >= 0 && since < 0.2) { const n = Math.hypot(L.vx, L.vy) || 1; fast = 45; tx = (Math.hypot(vx, vy) > 40 ? L.vx / n : -Math.cos(f.aim)) * 2 * (1 - since / 0.2); ty = 0.8; }
  L.x += (clamp(tx, -2, 2) - L.x) * (1 - Math.exp(-dt * fast)); L.y += (ty - L.y) * (1 - Math.exp(-dt * fast));
  const still = !f.moving && !a && Math.abs(L.x) < 0.5, breath = still && pose.frame === 'idle' && Math.sin(t * 2.3 + f.id * 1.7) > 0.25 ? 1 : 0;
  pose.ux = Math.round(L.x); pose.uy = clamp(Math.round(L.y + L.dip * 1.2) + breath, 0, 2);
}
// the body in three slices: legs where they are, hips along a little, chest and head moved (three drawing calls while it leans, one while it doesn't)
function drawBody(ctx, img, dx, dy, fr, ux, uy) {
  if (!ux && !uy) { ctx.drawImage(img, dx, dy); return; }
  const w = img.width, h = img.height, [waist, seat] = waistOf(fr); if (ux === hipsOf(ux) && uy === hipsOf(uy)) { ctx.drawImage(img, 0, seat, w, h - seat, dx, dy + seat, w, h - seat); ctx.drawImage(img, 0, 0, w, seat, dx + ux, dy + uy, w, seat); return; }
  ctx.drawImage(img, 0, seat, w, h - seat, dx, dy + seat, w, h - seat); ctx.drawImage(img, 0, waist, w, seat - waist, dx + hipsOf(ux), dy + waist + hipsOf(uy), w, seat - waist); ctx.drawImage(img, 0, 0, w, waist, dx + ux, dy + uy, w, waist);
}
// A Golem's ball of fire: a boiling ball out of its chest, coming down to run low over the ground, flames streaming off it
// and its light on the grass. Four pictures of the ball, each drawn once.
const BLAST = new Map();
function blastBall(i, C) {
  const key = i + C[2]; if (BLAST.has(key)) return BLAST.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 21; const g = c.getContext('2d');
  const blob = (r, col, wob, dx = 0, dy = 0) => { g.fillStyle = col; for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) { const a = Math.atan2(y, x), q = r + wob * Math.sin(a * 5 + i * 1.57) + wob * 0.6 * Math.sin(a * 3 - i * 1.57); if (Math.hypot(x, y) <= q) g.fillRect(10 + x + dx, 10 + y + dy, 1, 1); } };
  blob(9.2, INK, 0.7); blob(8.1, C[4], 0.7); blob(6.7, C[3], 0.8); blob(4.8, C[1], 0.8, i % 2 ? 1 : 0, -1); blob(2.6, C[0], 0.5, i % 2 ? 0 : 1, -1);
  BLAST.set(key, c); return c;
}
// A burst: seven pictures, white-hot, then a ragged bloom of fire that tears apart and goes dark. Each size drawn once.
// THE MORTAR. Its shell is an iron ball on a tail of fire: up out of the mortar, over the top, and down on the spot. Everything about it goes
// by how far along it is, so it's as smooth on any screen, and the ring it lands in is the true size of what it hits.
const EMBER = ['#d9493b', '#ff8a2b', '#ffe08a'];             // (the fire in a loaded mortar: outer, middle, core)
const SHELL = BUILDINGS.mortar, MOUTH = 18;                // (MOUTH: how high over the ground the shell leaves the building)
const lobK = (p, alpha) => clamp(1 - (p.left !== undefined ? p.left : p.life + (1 - alpha) / 60) / p.max, 0, 1);
const lobH = d => 62 + d * 0.3;                          // how high it goes, for how far
const roundDots = (ctx, x, y, r, n, turn, s, skip = 1) => { for (let i = 0; i < n; i += skip) { const a = (i / n) * 6.2832 + turn; ctx.fillRect(Math.round(x + Math.cos(a) * r - s / 2), Math.round(y + Math.sin(a) * r - s / 2), s, s); } };
function drawStrike(ctx, p, alpha, t, foe) {
  const k = lobK(p, alpha), R = SHELL.r, X = p.tx, Y = p.ty, last = k > 0.72 && Math.floor(t * 16) % 2, col = foe ? '#ff4b3e' : '#ffd463';
  ctx.globalAlpha = 0.1 + 0.16 * k; disc(ctx, X, Y, R, R, foe ? '#d9203b' : '#c8862a');
  ctx.globalAlpha = 0.2 + 0.25 * k; ellipse(ctx, X, Y, Math.round(3 + 8 * k), Math.round(2 + 4 * k), '#000');
  ctx.globalAlpha = 0.95; ctx.fillStyle = last ? '#ffffff' : col; roundDots(ctx, X, Y, R, 44, t * 0.9, 2, 1);
  ctx.globalAlpha = 0.8; ctx.fillStyle = last ? '#ffffff' : foe ? '#ffb0a0' : '#fff0c0'; roundDots(ctx, X, Y, Math.max(2, R * (1 - k)), 24, -t * 1.6, 1, 1);   // (closing in: when it gets to the middle, it lands)
  ctx.globalAlpha = 1;
}
function drawShell(ctx, p, alpha, t, see) {
  const k = lobK(p, alpha), x0 = p.tx - p.vx * p.max, y0 = p.ty - p.vy * p.max, H = lobH(Math.hypot(p.tx - x0, p.ty - y0));
  const at = q => [Math.round(x0 + (p.tx - x0) * q), Math.round(y0 + (p.ty - y0) * q - MOUTH * (1 - q) - H * 4 * q * (1 - q))], [X, Y] = at(k);
  if (!see(X, Y, 40)) return;
  for (let i = 9; i >= 1; i--) {                         // its tail: every step where it was a moment ago
    const q = k - i * 0.022; if (q < 0) continue;
    const [x, y] = at(q), s = i < 3 ? 5 : i < 6 ? 3 : 2; ctx.globalAlpha = 0.95 - i * 0.09; ctx.fillStyle = STARRY[i < 3 ? 1 : i < 6 ? 2 : 3]; ctx.fillRect(x - (s >> 1), y - (s >> 1), s, s);
    if (i % 3 === (Math.floor(t * 30) % 3)) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + ((i * 5) % 7) - 3, y + ((i * 3) % 7) - 3, 1, 1); }
  }
  ctx.globalAlpha = 0.3; disc(ctx, X, Y, 9, 9, '#ff8a2b'); ctx.globalAlpha = 1;
  disc(ctx, X, Y, 5, 5, INK); disc(ctx, X, Y, 4, 4, '#5a554f'); ctx.fillStyle = '#aaa39a'; ctx.fillRect(X - 2, Y - 2, 2, 1);   // the shell: an iron ball, its back end burning
  const [bx, by] = at(Math.max(0, k - 0.02)), ux = Math.sign(bx - X), uy = Math.sign(by - Y), f = Math.floor(t * 20) % 2; ctx.fillStyle = '#ff8a2b'; ctx.fillRect(X + ux * 3 - 2, Y + uy * 3 - 2, 4, 4); ctx.fillStyle = f ? '#fff6d0' : '#ffd463'; ctx.fillRect(X + ux * 4 - 1, Y + uy * 4 - 1, 2, 2);
}
const BOOM_N = 7, BOOMS = new Map();
function boomPic(r, i, arcane, C) {
  const key = r * 10 + i + (C ? C[2] + C[3] : arcane ? 'arcane' : ''); let c = BOOMS.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = Math.ceil(r * 2.5) | 1; c.height = Math.ceil(r * 1.9) | 1; const g = c.getContext('2d'), cx = c.width >> 1, cy = c.height >> 1, n = r > 20 ? 11 : 7;
  const out = [0.3, 0.52, 0.66, 0.76, 0.84, 0.9, 0.95][i], big = [0.42, 0.44, 0.38, 0.31, 0.23, 0.15, 0.08][i];
  // [how much bigger than the bloom, its colour]: the ink edge first, the hottest last
  const L = C ? [[1.5 / r, INK], [0, i < 4 ? C[4] : C[5]], [-0.05, i < 5 ? C[3] : C[4]], [-0.12, i < 4 ? C[1] : C[2]], [-0.2, C[0]]] : arcane ? [[1.5 / r, INK], [0, i < 4 ? '#4f2fa8' : '#2c1f5e'], [-0.05, i < 5 ? '#7a4fd0' : '#4f2fa8'], [-0.12, i < 4 ? '#b68cff' : '#7a4fd0'], [-0.2, '#ffffff']]
    : [[1.5 / r, INK], [0, i < 4 ? '#d9493b' : '#7a3326'], [-0.05, i < 5 ? '#ff7a2b' : '#d9493b'], [-0.12, i < 4 ? '#ffd463' : '#ff9a3c'], [-0.2, '#fff6d0']];
  for (const [k, col] of L) {
    if (i > 2 && ((C ? col === C[0] : col === '#fff6d0') || col === '#ffffff' || (r < 20 && (col === INK || col === '#7a3326')))) continue;   // (small ones: no dark bits, too fussy)
    if (i < 3) ellipse(g, cx, cy, r * (out + 0.1 + k), r * (out + 0.1 + k) * 0.72, col);   // (whole in the middle, until it tears)
    for (let q = 0; q < n; q++) {
      const a = (q / n) * Math.PI * 2 + 0.35 * Math.sin(q * 5.1 + r), d = r * out * (0.8 + 0.25 * Math.sin(q * 2.7 + 1)), w = r * (big * (0.8 + 0.3 * Math.sin(q * 3.9)) + k); if (w <= 0.6) continue;
      ellipse(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.72 - i * r * 0.02, w, w * 0.9, col);
    }
  }
  BOOMS.set(key, c); return c;
}
const BLAST_TAIL = [1, 2, 3, 3, 4, 4, 5];               // (which of the fire's colours, from the ball back)
function drawBlast(ctx, p, x, y, t, skin) {
  const C = fireCols(skin, t), S = SPELLS.bolt, sp = Math.hypot(p.vx, p.vy) || 1, c = p.vx / sp, s = p.vy / sp, gone = S.range - p.life * sp, yy = y - 8 - 14 * clamp(1 - gone / 70, 0, 1), f = Math.floor(t * 24);
  ctx.globalAlpha = 0.2; disc(ctx, x, y, 24, 14, '#ff8a3c'); ctx.globalAlpha = 0.35; disc(ctx, x, y, 8, 3, '#1c1512'); ctx.globalAlpha = 1;
  for (let i = BLAST_TAIL.length; i >= 1; i--) {
    const back = i * 5.2, w = Math.max(2, 14 - i * 1.7), wag = Math.sin(t * 34 + i * 1.7) * (0.6 + i * 0.45); if (back > gone + 6) continue;
    const X = Math.round(x - c * back - s * wag - w / 2), Y = Math.round(yy - s * back + c * wag - w / 2 - i * 0.4), q = Math.max(1, Math.round(w * 0.25)), W = Math.round(w);
    ctx.fillStyle = C[BLAST_TAIL[i - 1]]; ctx.fillRect(X + q, Y, W - q * 2, W); ctx.fillRect(X, Y + q, W, W - q * 2);
  }
  ctx.drawImage(blastBall(f & 3, C), Math.round(x) - 10, Math.round(yy) - 10);
}
// The Golem: the picture for the way it faces, its fire (lower as it burns down), cracks as it's beaten, and the crystal
// glinting. Coming to life it rises out of the ground, then its eyes catch.
// Which picture of its slam: up in the first part of the wind-up and held there (that's the warning), down fast at the end of it so the fists are in
// the ground just as it hits, a moment there, and up again.
const slamPose = (t, S) => { const q = t / S.windup, r = (t - S.windup) / S.recover; return q < 0.06 ? 0 : q < 0.42 ? 1 + Math.min(3, Math.floor((q - 0.06) / 0.09)) : q < 0.84 ? 5 : q < 0.92 ? 6 : q < 1 ? 7 : r < 0.5 ? 8 : r < 0.64 ? 9 : r < 0.78 ? 10 : r < 0.92 ? 11 : 0; };
const MECH_WHITE = new Map(), MECH_VIEW = ['side', 'fdiag', 'front', 'fdiag', 'side', 'bdiag', 'back', 'bdiag'];
// A Golem on the field: every picture of its slam made ahead, while it's still rising, a little each frame (ms: what this one has left over).
// Its first blow needs eleven new ones in a row, right in a fight.
const MECH_SOON = [], MECH_KEPT = new Set(); let soonT = 0;
function mechSoon(g) {
  const skin = g.mech.skin || 0, key = g.team * 100 + skin; if (MECH_KEPT.has(key)) return; MECH_KEPT.add(key);
  for (const leg of [1, 2, 0]) for (const view of ['back', 'bdiag', 'side', 'fdiag', 'front']) for (let pose = leg ? 7 : MECH_SLAM - 1; pose >= 0; pose--) MECH_SOON.push([g.team, skin, view, pose, leg]);   // (the last in is made first: standing, then with a foot forward, which it only is on the way down)
}
// Another match: the last one's Golems are let go (some 140 pictures each, 25 KB apiece: over an evening, with other skins every time, a phone would run out).
export function newMechs() { MECH_SOON.length = 0; MECH_KEPT.clear(); MECH_WHITE.clear(); dropSprites('mech'); }
export const mechsKept = () => spritesKept('mech');          // (for mech_play_check)
export function makeMechs(m, ms) {
  for (const g of m.golems) mechSoon(g);
  for (const f of m.fighters) if (f.mech) mechSoon(f);
  if (!MECH_SOON.length || (ms < 2 && ++soonT % 3)) return;   // (no time to spare: one every third frame)
  const till = performance.now() + ms - 1;
  do { const [team, skin, view, pose, leg] = MECH_SOON.pop(), tm = TEAMS[team]; dressed(mechSprite(view, pose, leg, tm.color, tm.shade, tm.light), 'golem', skin, tm); } while (MECH_SOON.length && performance.now() < till);
}
function drawMech(ctx, m, f, x, y, fx, o, tags) {
  const t = o.time, M = m.cfg.mech, tm = TEAMS[f.team], isMe = o.me && f.id === o.me.id, a = f.act, k = clamp(f.mech.hp / f.mech.max, 0, 1);
  const way = Math.round(f.aim / (Math.PI / 4)) & 7, view = MECH_VIEW[way], flip = way > 2 && way < 6;   // (one of eight: right, lower right, down, …)
  const S = WEAPONS.slam, pose = a && a.type === 'swing' ? slamPose(a.t, S) : 0, { hx, hy, bx, by: bd } = mechShift(view, pose);
  const leg = f.moving && !(a && a.t > S.windup) ? [1, 0, 2, 0][Math.floor(t * 5 + f.id) % 4] : 0;
  const waking = f.mech.wakeT - m.time, up = clamp((M.wake - waking) / 1.2, 0.05, 1), lit = waking < 1.2 && !f.empty;   // (its eyes and its fire wake with someone in it)
  const spr = dressed(mechSprite(view, pose, leg, tm.color, tm.shade, tm.light), 'golem', f.mech.skin || 0, tm); let img = spr.c;
  if ((fx.flashes.get(f.id) || 0) > 0) { img = MECH_WHITE.get(spr.c); if (!img) {                       // (half white: something this big, hit this often, would strobe the screen)
      img = document.createElement('canvas'); img.width = spr.c.width; img.height = spr.c.height;
      const g = img.getContext('2d'); g.drawImage(spr.c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(0, 0, img.width, img.height); MECH_WHITE.set(spr.c, img);
    } }
  // The fire blast: its chest fills with light while it charges (it shudders at the end), and it rocks back as it lets go.
  const bl = a && a.type === 'blast' ? a : null, q0 = bl && !bl.struck ? clamp(bl.t / SPELLS.bolt.windup, 0.05, 1) : 0, rock = bl && bl.struck ? 1 - clamp((bl.t - SPELLS.bolt.windup) / SPELLS.bolt.recover, 0, 1) : 0;
  x = Math.round(x - Math.cos(f.aim) * 4 * rock) + ((waking > 0 && up < 1) || q0 > 0.55 ? Math.floor(t * 30) % 2 : 0); y = Math.round(y - Math.sin(f.aim) * 3 * rock);
  const h = Math.max(1, Math.round(img.height * up)), feet = y + 5, d = flip ? -1 : 1;
  ctx.globalAlpha = 1;
  if (isMe) { ctx.globalAlpha = 0.55; ctx.fillStyle = '#ebc152'; for (let i = 0; i < 28; i++) { const q = (i / 28) * Math.PI * 2; ctx.fillRect(Math.round(x + Math.cos(q) * 17), Math.round(y + 2 + Math.sin(q) * 7), 1, 1); } ctx.globalAlpha = 1; }
  if (flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, img.width, h, -spr.ax, feet - Math.min(h, spr.ay), img.width, h); ctx.restore(); }
  else ctx.drawImage(img, 0, 0, img.width, h, x - spr.ax, feet - Math.min(h, spr.ay), img.width, h);
  if (q0) {                                               // light on the ground, and sparks drawn in to its chest from all round
    const cx = x + Math.round(Math.cos(f.aim) * 9), cy = feet - 28;
    ctx.globalAlpha = 0.12 + 0.2 * q0; ellipse(ctx, x + Math.cos(f.aim) * 12, feet - 4 + Math.sin(f.aim) * 8, 18 + 14 * q0, 9 + 7 * q0, '#ff8a3c');
    if (view !== 'back' && view !== 'bdiag') { ctx.globalAlpha = 0.25 + 0.45 * q0; ellipse(ctx, cx, cy, 5 + 7 * q0, 5 + 7 * q0, '#ff9a3c'); ctx.globalAlpha = 0.5 + 0.5 * q0; ellipse(ctx, cx, cy, 2 + 5 * q0, 2 + 5 * q0, '#ffd463'); ellipse(ctx, cx, cy, 1 + 2.5 * q0, 1 + 2.5 * q0, '#fff6d0'); }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 14; i++) { const an = i * 2.4 + f.id, d = 34 * (1 - ((t * 2.6 + i * 0.37) % 1)); ctx.fillStyle = d < 12 ? '#fff0b0' : i % 2 ? '#ffd463' : '#ff9a3c'; ctx.fillRect(Math.round(cx + Math.cos(an) * d), Math.round(cy + Math.sin(an) * d * 0.8), 2, d < 20 ? 2 : 1); }
  }
  if (up >= 1) {
    const fl = tm.flame, eye = lit ? fl[2] : '#4a3a30';
    const ex = x + hx * d, ey = feet + hy, mx = x + bx * d, my = feet + bd, held = pose > 6 && pose < 11;   // (held: its arms are across its chest)
    ctx.fillStyle = eye;
    if (view === 'front') { ctx.fillRect(ex - 4, ey - 47, 3, 1); ctx.fillRect(ex + 1, ey - 47, 3, 1); if (lit && !held) flames(ctx, mx, my - 25, 7, 3 + 6 * k, t, fl, f.id); }
    else if (view === 'fdiag') { ctx.fillRect(flip ? ex - 6 : ex + 3, ey - 47, 3, 1); ctx.fillRect(flip ? ex - 10 : ex + 8, ey - 47, 2, 1); if (lit && !held) flames(ctx, mx + 3 * d, my - 25, 6, 3 + 6 * k, t, fl, f.id); }
    else if (view === 'side') ctx.fillRect(flip ? ex - 14 : ex + 12, ey - 48, 2, 1);
    if (view !== 'front' && view !== 'fdiag') {            // the crystal: a glow that breathes, brighter glints
      const gx = view === 'back' ? mx : mx - (view === 'side' ? 16 : 8) * d, gy = my - 33, p = 0.5 + 0.5 * Math.sin(t * 4 + f.id);
      ctx.globalAlpha = 0.10 + 0.10 * p; ellipse(ctx, gx, gy, 11, 13, '#7fe9ff'); ctx.globalAlpha = 1;
      if (p > 0.8) { ctx.fillStyle = '#ffffff'; ctx.fillRect(gx - 3, gy - 4, 1, 3); ctx.fillRect(gx - 4, gy - 3, 3, 1); }
    }
    if (k < 0.66 && !held) { pline(ctx, mx - 7 * d, my - 40, mx - 4 * d, my - 34, INK); pline(ctx, mx - 4 * d, my - 34, mx - 7 * d, my - 29, INK); }
    if (k < 0.33 && !held) { pline(ctx, mx + 7 * d, my - 41, mx + 5 * d, my - 33, INK); pline(ctx, mx + 5 * d, my - 33, mx + 8 * d, my - 22, INK); }
  }
  if (m.time < f.slowT && Math.floor(t * 6 + f.id) % 3 === 0) { ctx.fillStyle = '#cfefff'; ctx.fillRect(Math.round(x - 12 + ((t * 13 + f.id) % 24)), Math.round(y - 34 + ((t * 7) % 30)), 1, 1); }
  if (a && a.type === 'swing' && !a.struck) {              // where its fists are coming down, for everyone: get out of there
    const q = clamp(a.t / S.windup, 0, 1), n = 18, mine = o.me && f.team === o.me.team;
    ctx.globalAlpha = 0.2 + 0.5 * q; ctx.fillStyle = mine ? '#ffffff' : '#ff7a5c';
    for (let i = 0; i <= n; i++) { const an = f.aim - S.arc / 2 + (S.arc * i) / n; ctx.fillRect(Math.round(x + Math.cos(an) * S.reach), Math.round(y - 3 + Math.sin(an) * S.reach * 0.85), mine ? 1 : 2, mine ? 1 : 2); }
    ctx.globalAlpha = 1;
  }
  if (!tags) return;
  if (k < 0.3 && Math.floor(t * 8 + f.id) % 4 === 0) smoke(fx.parts, x, feet - 40, 4, 1, 5, undefined, 24);
  tag(tags, x, feet - 60, c2 => {
    if (!isMe && (!f.empty || k < 0.99)) bar(c2, x, feet - 60, 34, k, tm.light);
    if (f.empty) {                                         // there to be climbed into: an arrow over it for whoever may, whose it is for the rest of the team
      const wait = up >= 1 && o.me && o.me.alive ? mechWait(m, o.me, f) : Infinity, ay = feet - 71 + Math.round(Math.sin(t * 5) * 2);
      if (!wait) for (const [col, w] of [[INK, 1], ['#ebc152', 0]]) { c2.fillStyle = col; c2.fillRect(x - 1 - w, ay - 5 - w, 3 + w * 2, 5 + w * 2); for (let i = 0; i < 4; i++) c2.fillRect(x - 3 + i - w, ay + i - w, 7 - i * 2 + w * 2, 1 + w * 2); }
      else if (wait < Infinity) { const by = m.fighters.find(g => g.id === f.by); if (by) drawText(c2, `${by.name} ${Math.ceil(wait)}s`, x, feet - 69, tm.light); }
      return;
    }
    if (!isMe && o.me && f.team === o.me.team) drawText(c2, f.name, x, feet - 69, tm.light);
  }, isMe);
}
// (tags null: drawn a second time this frame, just as the first time)
function drawFighter(ctx, m, f, x, y, fx, o, tags) {
  if (f.mech) { drawMech(ctx, m, f, x, y, fx, o, tags); return; }
  const t = o.time, F = bodyFrames(f.look), first = tags || !fx.pose.has(f.id), real = first ? nextPose(m, f, fx, o, x, y) : null, seen = fx.pose.get(f.id);
  const isMe = o.me && f.id === o.me.id, myTeam = o.me ? o.me.team : -1, ally = !isMe && f.team === myTeam;
  if (first) seen.own = isMe; if (first) seen.show = isMe ? real : shown(F, f, real, seen, (fx.flashes.get(f.id) || 0) > 0); const pose = seen.show || seen.pose;   // (the same one on both canvases)
  ctx.globalAlpha = 1;
  if (isMe) ctx.drawImage(ring(), Math.round(x) - 8, Math.round(y) - 3);
  if (f.inBush) ctx.globalAlpha = 0.6;
  const aura = skinOf(f.look, 'aura'); if (aura) drawAura(ctx, aura, x, y, t, true);
  if (f.act && f.act.type === 'spell') drawGather(ctx, f, x, y, t);
  if (m.time < f.slowT && Math.floor(t * 6 + f.id) % 3 === 0) { ctx.fillStyle = '#cfefff'; ctx.fillRect(Math.round(x - 5 + ((t * 13 + f.id) % 10)), Math.round(y - 14 + ((t * 7) % 12)), 1, 1); }   // frost: ice glints
  if (m.time < f.shieldT && Math.floor(t * 10) % 2) ctx.globalAlpha = 0.5;          // the shield after coming back: a blink
  const white = (fx.flashes.get(f.id) || 0) > 0;
  let topY = y - 20;
  if (pose.roll >= 0) {
    // One whole turn, fast at first and slowing with the roll itself (it slows to a stop), so it ends upright as you
    // stand; turned the way you roll; a little hop; while it's fast, a faint trail behind.
    const p = pose.roll, turn = 1 - (1 - p) * (1 - p), n = F.roll.length, i = Math.round(turn * n) % n;
    const set = pose.rollDir < 0 ? F.rollL : F.roll, s = white ? F.ghost : set[i], hop = Math.round(Math.sin(Math.PI * p) * 2);
    const bx = Math.round(x - s.width / 2), by = Math.round(y - s.height + 2 - hop);
    if (!white && p < 0.6) {
      const k = (1 - p / 0.6), rdx = f.rdx || 0, rdy = f.rdy || 0, a0 = ctx.globalAlpha;
      for (const [d, a] of [[7, 0.14], [4, 0.24]]) { ctx.globalAlpha = a0 * a * k; ctx.drawImage(set[(i + n - 1) % n], Math.round(bx - rdx * d * k), Math.round(by - rdy * d * k * 0.8)); }
      ctx.globalAlpha = a0;
    }
    ctx.drawImage(s, bx, by);
    topY = by - 1;
  } else {
    const p = pose.frame === 'pant' ? drawPant(ctx, F, pose, x, y, white) : pose.w === 'bow' && !(f.act && (f.act.type === 'use' || f.act.type === 'open')) ? drawArcher(ctx, F, f, pose, seen, x, y, white) : BOTH[pose.w] && !(f.act && (f.act.type === 'use' || f.act.type === 'open')) ? drawHeavy(ctx, F, f, pose, seen, x, y, white, o) : drawStanding(ctx, F, f, pose, seen, x, y, white, o); if (pose !== seen.pose) { seen.pose.atX = pose.atX; seen.pose.atY = pose.atY; }
    topY = p.dy - 2;
  }
  ctx.globalAlpha = 1;
  // a warning arc while a heavy swing winds up, so it can be rolled away from
  const a = f.act;
  if (a && a.type === 'swing' && !a.struck && WEAPONS[a.w].windup >= 0.14 && !isMe && !ally) {
    const S = WEAPONS[a.w], up = chargeOf(a), k = Math.max(up, a.t / S.windup), n = 12;
    ctx.globalAlpha = 0.2 + 0.4 * k; ctx.fillStyle = '#ff7a5c';
    for (let i = 0; i <= n; i++) { const an = f.aim - S.arc / 2 + (S.arc * i) / n; ctx.fillRect(Math.round(x + Math.cos(an) * (S.reach + 3)), Math.round(y - 4 + Math.sin(an) * (S.reach + 3) * 0.8), 1, 1); }
    ctx.globalAlpha = 1;
  }
  if (aura) { ctx.globalAlpha = f.inBush ? 0.6 : 1; drawAura(ctx, aura, x, y, t, false); ctx.globalAlpha = 1; }
  if (m.time < f.wardT) drawWard(ctx, x, y, t, f.wardT - m.time, white, skinOf(f.look, 'magic'));
  if (!tags) return;
  if (a && a.type === 'use' && Math.floor(t * 10) % 3 === 0) motes(fx.parts, x, y, 1, ['#9bbb55', '#cfe08a'], 7, 22);
  if (f.sprinting && f.moving && Math.floor(t * 12 + f.id) % 4 === 0) dust(fx.parts, x - f.mx * 4, y, 1, 10, EARTH, 2);

  let ny = null;                                       // (where the name went: worked out once, for both canvases)
  tag(tags, x, topY - 8, ctx => {
    const top = Math.round(topY - 3);
    if (a && (a.type === 'use' || a.type === 'open')) bar(ctx, x, top - 5, a.kind === 'drop' ? 18 : 12, a.t / a.dur, a.type === 'use' ? '#9bbb55' : a.kind === 'drop' ? '#5b9bd5' : '#ebc152');
    if (isMe) return;
    const tc = TEAMS[f.team];
    if (ally) {                                           // teammates: their name above them, a bar if hurt; your party in gold
      const party = !!(o.viewer && f.party && f.party === o.viewer.party);
      if (f.hp < f.maxHp) bar(ctx, x, top - 4, 12, f.hp / f.maxHp, tc.light);
      const w = textSprite(f.name, party ? '#ebc152' : tc.light).width, boxes = tags.boxes || (tags.boxes = []);
            const lx = x + (party ? 3 : 0) - w / 2 - (party ? 7 : 1), rx = x + (party ? 3 : 0) + w / 2 + 1;
      if (ny === null) {
        ny = top - (f.hp < f.maxHp ? 11 : 8);
        for (let i = 0; i < 4 && boxes.some(b => lx < b[1] && rx > b[0] && Math.abs(ny - b[2]) < 7); i++) ny -= 7;   // teammates side by side: names stack instead of running together
        boxes.push([lx, rx, ny]);
      }
      drawText(ctx, f.name, x + (party ? 3 : 0), ny, party ? '#ebc152' : tc.light);
      if (party) {                                       // a little gold diamond: in your party
        const px = Math.round(x + 3 - w / 2 - 5), py = Math.round(ny + 2);
        ctx.fillStyle = INK; ctx.fillRect(px - 2, py - 1, 5, 3); ctx.fillRect(px - 1, py - 2, 3, 5);
        ctx.fillStyle = '#ebc152'; ctx.fillRect(px - 1, py, 3, 1); ctx.fillRect(px, py - 1, 1, 3);
      }
      return;
    }
    const near = o.viewer && Math.hypot(f.x - o.viewer.x, f.y - o.viewer.y) < 90;
    const target = o.targetId === f.id, recent = o.mtime - f.hurtT < 3;
    if (near || target || recent) {
      const k = f.hp / f.maxHp, bw = 14, bx = Math.round(x - bw / 2), by2 = top;
      ctx.fillStyle = INK; ctx.fillRect(bx - 1, by2 - 1, bw + 2, f.armor > 0 ? 5 : 4);
      ctx.fillStyle = '#3a2a22'; ctx.fillRect(bx, by2, bw, 2);
      ctx.fillStyle = k > 0.5 ? '#9bbb55' : k > 0.25 ? '#ebc152' : '#d9493b'; ctx.fillRect(bx, by2, Math.round(bw * k), 2);
      if (f.armor > 0) { ctx.fillStyle = '#c9d6e3'; ctx.fillRect(bx, by2 + 2, Math.round(bw * Math.min(1, f.armor / 100)), 1); }
      if (target) drawText(ctx, f.name, x, by2 - 8, tc.light);        // just the one you're after: a crowd of names is clutter
    }
  }, isMe);
}
// A supply crate on its way: a dashed ring where it will land (stand clear!) and its shadow, which grows and darkens as
// the crate comes in. Then the crate itself, flung by a catapult from home's side of the map, tumbling as it comes.
export const FLY = 1.1;
function drawLanding(ctx, m, d, t) {
  const k = clamp(1 - d.t / d.total, 0, 1), near = d.t < FLY ? 1 - d.t / FLY : 0, R = m.cfg.shipment.crushRadius;
  ctx.globalAlpha = 0.12 + 0.3 * near; ellipse(ctx, d.x, d.y + 2, Math.round(4 + 7 * near), Math.round(2 + 3 * near), '#000'); ctx.globalAlpha = 1;
  const blink = d.t < 2 && Math.floor(t * 8) % 2;
  ctx.fillStyle = blink ? '#ffffff' : '#ebc152';
  const n = 16;
  for (let i = 0; i < n; i += 2) {                // the dashes creep round
    const a = (i / n) * Math.PI * 2 + t * 0.8;
    ctx.fillRect(Math.round(d.x + Math.cos(a) * R), Math.round(d.y + 2 + Math.sin(a) * R * 0.55), 2, 1);
  }
  if (k < 1) drawText(ctx, String(Math.ceil(d.t)), d.x, d.y + R * 0.55 + 6, '#ebc152');
}
function drawFlyingCrate(ctx, m, d) {
  // It comes in from the side your fort is on (from straight above it would be off the top of the screen).
  const side = Math.cos(d.from) >= 0 ? 1 : -1, p = clamp(1 - d.t / FLY, 0, 1);
  const x = d.x + side * 160 * (1 - p), y = d.y - 80 * (1 - p * p);
  const s = CRATE_SPR, spin = -side * (1 - p) * 5;
  ctx.globalAlpha = 0.5; ctx.fillStyle = '#d8d0c0';                    // a few streaks behind it
  for (let i = 1; i <= 3; i++) ctx.fillRect(Math.round(x + side * i * 6), Math.round(y - s.height / 2 - i * 2), 2, 1);
  ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(Math.round(x), Math.round(y - s.height / 2)); ctx.rotate(spin); ctx.drawImage(s, -Math.round(s.width / 2), -Math.round(s.height / 2)); ctx.restore();
}
// The building preview: the piece itself, see-through, on green ground where it fits or red where it doesn't. The
// remove tool outlines the piece it would take down.
function drawGhost(ctx, m, g, t) {
  const TS = m.map.tile, tm = TEAMS[g.team];
  if (g.kind === 'remove' || g.kind === 'select') {         // one of yours under the pointer: outlined, ready to tap
    const sel = g.kind === 'select', b = pieceAt(m, g.tx, g.ty), x0 = (b ? b.tx : g.tx) * TS, y0 = (b ? b.ty : g.ty) * TS, w = (b ? sizeOf(b.kind) : 1) * TS;
    ctx.globalAlpha = sel ? 0.18 + 0.08 * Math.sin(t * 6) : 0.3; ctx.fillStyle = sel ? '#ebc152' : g.ok ? '#d9493b' : '#777'; ctx.fillRect(x0, y0, w, w);
    ctx.globalAlpha = 1; ctx.fillStyle = sel ? '#ffe28a' : g.ok ? '#ff8a6c' : '#aaa';
    for (let i = 0; i < w; i += 2) { ctx.fillRect(x0 + i, y0, 1, 1); ctx.fillRect(x0 + i, y0 + w - 1, 1, 1); ctx.fillRect(x0, y0 + i, 1, 1); ctx.fillRect(x0 + w - 1, y0 + i, 1, 1); }
    return;
  }
  if (g.line) {                                               // a line to fill in: every spot, then what it comes to
    if (g.from) { const [fx2, fy2] = g.from; ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffffff'; frame(ctx, fx2 * TS, fy2 * TS, TS, TS); ctx.globalAlpha = 1; }
    for (const l of g.line) {
      if (l.have) continue;
      oneGhost(ctx, m, { kind: g.kind, tx: l.tx, ty: l.ty, ok: l.ok, team: g.team }, t, 0.55);
    }
    const end = g.line[g.line.length - 1], name = g.kind === 'stone' ? 'stone wall' : 'wall';
    const label = g.count ? `${g.count} ${name}${g.count > 1 ? 's' : ''} · ${g.cost}` : g.short ? 'Not enough to build' : 'Nothing fits here';
    const sub = g.count && g.short ? 'not enough for all' : g.count && g.blocked ? `${g.blocked} spot${g.blocked > 1 ? 's' : ''} skipped` : g.touch ? 'let go to build' : 'click to build';
    tagText(ctx, label, (end.tx + 0.5) * TS, end.ty * TS - 22, g.count ? '#d8f0a8' : '#ff8a6c');
    tagText(ctx, sub, (end.tx + 0.5) * TS, end.ty * TS - 14, '#c8bca4');
    return;
  }
  oneGhost(ctx, m, g, t, 1);
  if (g.locked) {                                             // auto-locked: gold corners that breathe, "the game picked this"
    const sz = sizeOf(g.kind), on = g.piece && g.kind === 'armory' ? g.piece : null, W = sz * TS;
    const x0 = (on ? on.tx : g.tx) * TS, y0 = (on ? on.ty : g.ty) * TS, p = 2 + Math.round((Math.sin(t * 5) + 1) * 1), L = 4;
    ctx.fillStyle = '#140d0b';
    for (const [cx, cy, sx, sy] of [[x0 - p, y0 - p, 1, 1], [x0 + W + p - 1, y0 - p, -1, 1], [x0 - p, y0 + W + p - 1, 1, -1], [x0 + W + p - 1, y0 + W + p - 1, -1, -1]]) {
      ctx.fillRect(Math.min(cx, cx + sx * (L - 1)) - 1, cy - 1, L + 2, 3); ctx.fillRect(cx - 1, Math.min(cy, cy + sy * (L - 1)) - 1, 3, L + 2);
    }
    ctx.fillStyle = '#ebc152';
    for (const [cx, cy, sx, sy] of [[x0 - p, y0 - p, 1, 1], [x0 + W + p - 1, y0 - p, -1, 1], [x0 - p, y0 + W + p - 1, 1, -1], [x0 + W + p - 1, y0 + W + p - 1, -1, -1]]) {
      ctx.fillRect(Math.min(cx, cx + sx * (L - 1)), cy, L, 1); ctx.fillRect(cx, Math.min(cy, cy + sy * (L - 1)), 1, L);
    }
  }
  if (!g.ok && g.why) {                                       // why not, right where you're looking
    const sz = sizeOf(g.kind), on = g.piece && g.kind === 'armory' ? g.piece : null;
    const x = ((on ? on.tx : g.tx) + sz / 2) * TS, y = (on ? on.ty : g.ty) * TS - (sz > 1 ? 34 : 18);
    tagText(ctx, g.why.replace(/\s*\(.*\)$/, ''), x, y, '#ff8a6c');
  }
}
// A solid outline, one pixel wide.
function frame(ctx, x, y, w, h) { ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h); }
// A little label on a dark backing, above the building preview.
function tagText(ctx, text, x, y, col) {
  const w = text.length * 4 + 3;
  ctx.globalAlpha = 0.7; ctx.fillStyle = '#140d0b'; ctx.fillRect(Math.round(x - w / 2) - 1, Math.round(y) - 2, w + 2, 11); ctx.globalAlpha = 1;
  drawText(ctx, text, x, y, col);
}
// One piece of the preview: its footprint lit green (fits) or red (doesn't), and the piece itself, see-through.
function oneGhost(ctx, m, g, t, a) {
  const TS = m.map.tile, tm = TEAMS[g.team];
  const sz = sizeOf(g.kind), on = g.piece && g.kind === 'armory' ? g.piece : null;          // an armory upgrade shows on the armory
  const x0 = (on ? on.tx : g.tx) * TS, y0 = (on ? on.ty : g.ty) * TS, W = sz * TS, by = y0 + W;
  ctx.globalAlpha = 0.3 * a; ctx.fillStyle = g.ok ? '#9bbb55' : '#d9493b'; ctx.fillRect(x0, y0, W, W);
  ctx.globalAlpha = 0.9 * a; ctx.fillStyle = g.ok ? '#d8f0a8' : '#ff8a6c'; frame(ctx, x0, y0, W, W);
  ctx.globalAlpha = (g.ok ? 0.62 + 0.12 * Math.sin(t * 6) : 0.35) * a;
  let s;
  if (sz > 1) { s = buildingSprite(g.kind, tm.color, tm.shade, tm.light); ctx.drawImage(s.c, x0 - s.ax, by - s.ay); }
  else if (g.kind === 'wall' || g.kind === 'door') {
    const mask = joinMask(m.map, g.tx, g.ty);                       // shows how it will join the walls next to it
    s = g.kind === 'wall' ? palisadeTile(mask, tm.color) : doorTile(mask, false, tm.color); ctx.drawImage(s.c, x0 - s.ax, y0 - s.ay);
  } else { s = wallSprite(0, 1, tm.color); ctx.drawImage(s.c, x0 - s.ax, by - s.ay); }
  ctx.globalAlpha = 1;
}
// part: [x, y, mine] of your fighter's own canvas. The dots that fit on it are drawn there (they hold still against the
// fighter), the rest on the world.
function drawAim(ctx, m, me, info, alpha, part) {
  const mine = part && part[2], x = mine ? part[0] : lerp(me.px, me.x, alpha), y = (mine ? part[1] : lerp(me.py, me.y, alpha)) - 6, W = WEAPONS[weaponOf(me).w];
  const bow = W.kind === 'bow', a = me.mech && !info.toss ? me.aim : info.angle;   // (a Golem turns after your aim, slowly: the way it really faces)
  const draw = me.act && me.act.type === 'draw' ? clamp(me.act.t / W.drawTime, 0, 1) : 0;
  const dot = (dx, dy, s) => {
    if (part && (Math.abs(dx) < MX - 3 && dy > 9 - MY && dy < MH - MY + 3) !== mine) return;
    ctx.fillRect(Math.round(x + dx), Math.round(y + dy), s, s);
  };
  const Z = info.toss;
  if (Z && Z.spot) {                                       // a mortar: how far it reaches, the way it will go, and the ring it lands in (gold with an enemy in it, dull while it loads)
    const wx = lerp(me.px, me.x, alpha), wy = lerp(me.py, me.y, alpha), gx = Z.from.x - wx, gy = Z.from.y - wy, lx = Z.spot.x - Z.from.x, ly = Z.spot.y - Z.from.y, dx = gx + lx, dy = gy + ly, H = lobH(Math.hypot(lx, ly)), R = SHELL.r, t = performance.now() / 1000;
    const left = Math.max(0, Z.from.ready - m.time), on = m.fighters.some(g => g.alive && g.team !== me.team && Math.hypot(g.x - Z.spot.x, g.y - Z.spot.y) < R + g.r && !hiddenFrom(m, g, me)), col = left > 0 ? '#a39d91' : on ? '#ffd463' : '#f0e4cc';
    if (!mine) {
      ctx.globalAlpha = 0.16; disc(ctx, Math.round(Z.spot.x), Math.round(Z.spot.y), R, R, col);
      if (left > 0) { ctx.globalAlpha = 0.22; disc(ctx, Math.round(Z.spot.x), Math.round(Z.spot.y), Math.round(R * (1 - left / SHELL.every)), Math.round(R * (1 - left / SHELL.every)), '#ff8a2b'); }   // (it fills up as it loads)
      ctx.globalAlpha = 0.6; ctx.fillStyle = '#f0e4cc'; roundDots(ctx, Z.from.x, Z.from.y, SHELL.range, 110, 0, 2); ctx.globalAlpha = 0.4; roundDots(ctx, Z.from.x, Z.from.y, SHELL.near, 32, 0, 1);
    }
    for (let i = 0; i < 14; i++) { const q = (i + (t * 2.2) % 1) / 14, X = gx + lx * q, Y = 6 + gy + ly * q - MOUTH * (1 - q) - H * 4 * q * (1 - q); if (q < 0.05) continue; ctx.globalAlpha = 0.45; ctx.fillStyle = INK; dot(X - 1, Y - 1, 4); ctx.globalAlpha = 1; ctx.fillStyle = col; dot(X, Y, 2); }
    ctx.fillStyle = col;
    for (let i = 0; i < 44; i++) { const b = (i / 44) * 6.2832 + t * 0.7; dot(dx + Math.cos(b) * R - 1, 6 + dy + Math.sin(b) * R - 1, 2); }
    ctx.fillStyle = '#ffffff'; for (const [a, b, w, h] of [[-4, 0, 3, 1], [2, 0, 3, 1], [0, -4, 1, 3], [0, 2, 1, 3]]) for (let i = 0; i < w * h; i++) dot(dx + a + (w > 1 ? i : 0), 6 + dy + b + (h > 1 ? i : 0), 1);
    return;
  }
  if (Z) {                                                 // a firebomb or spell being aimed: how far it goes, and what it catches there
    const F = m.cfg.build.fire, s = Z.act === 'fire' ? 'fire' : spellOf(me), B = SPELLS[s === 'bolt' ? 'bolt' : 'fireball'], far = s === 'fire' ? F.throw : s === 'blink' ? SPELLS.blink.dist : B.range, r = s === 'fire' ? F.radius : s === 'blink' ? SPELLS.blink.r : B.r, jump = s === 'blink' ? blinkSpot(m, me, a) : null;
    const c = Math.cos(a), sn = Math.sin(a), hit = s === 'fire' || s === 'fireball' || s === 'bolt' ? firstBlock(m.map, me.x, me.y, me.x + c * far, me.y + sn * far, me.team) : null;
    const end = jump ? Math.hypot(jump.x - me.x, jump.y - me.y) : hit ? Math.min(far, Math.max(0, Math.hypot((hit.tx + 0.5) * m.map.tile - me.x, (hit.ty + 0.5) * m.map.tile - me.y) - 6)) : far;
    ctx.fillStyle = s === 'blink' ? '#9fd8ff' : '#ffd463'; ctx.globalAlpha = 0.85;
    for (let d = 12; d < end - r * 0.6; d += 6) dot(c * d, 6 + sn * d, 2);
    const ex = c * end, ey = 6 + sn * end, n = Math.max(12, Math.round(r * 1.6));
    for (let i = 0; i < n; i++) dot(ex + Math.cos((i / n) * Math.PI * 2) * r, ey + Math.sin((i / n) * Math.PI * 2) * r, 2);
    ctx.globalAlpha = 1;
    return;
  }
  const len = bow ? lerp(W.minRange, W.maxRange, draw) * 0.45 : W.reach + 6;
  ctx.fillStyle = draw >= 1 ? '#ffe28a' : '#ffffff';
  ctx.globalAlpha = info.dragging ? 0.8 : 0.3;
  for (let r = 10; r < len; r += bow ? 5 : 4) dot(Math.cos(a) * r, Math.sin(a) * r, 1);
  ctx.globalAlpha = 1;
}
// Markers at the edge of the screen for what matters off-screen: shipments (blue), teammates, and your Hearth when
// it's under attack (red).
function edgeMarkers(V, m, camX, camY, me, t, guide) {
  const W = V.w, H = V.h, cx = camX + W / 2, cy = camY + H / 2, used = [];
  const mark = (x, y, col, label) => {
    if (x > camX + 8 && x < camX + W - 8 && y > camY + 8 && y < camY + H - 8) return;
    const a = Math.atan2(y - cy, x - cx);
    let ex = clamp(W / 2 + Math.cos(a) * W, 12, W - 12), ey = clamp(H / 2 + Math.sin(a) * H, 30, H - 34);
    for (const u of used) if (Math.abs(u[0] - ex) < 16 && Math.abs(u[1] - ey) < 16) { if (ex < 20 || ex > W - 20) ey += 18; else ex += 18; }
    used.push([Math.round(ex), Math.round(ey), Math.round(ex + Math.cos(a) * 2), Math.round(ey + Math.sin(a) * 2), col, label, label ? Math.round(ex - (label.length * 4 + 1) / 2) : 0]);
  };
  if (me && m.phase !== 'over') {
    if (guide && guide.at && me.alive && Math.floor(t * 3) % 4) mark(guide.at.x, guide.at.y, '#ffd463', guide.at.say || '');   // (what the tutorial's line is about)
    for (const d of m.drops) if (d.state !== 'open' && d.team === me.team && Math.floor(t * 3) % 4 !== 0) mark(d.x, d.y, '#ebc152', Math.round(Math.hypot(d.x - me.x, d.y - me.y) / 16) + '');   // your team's crates only: the rest is clutter
    for (const g of m.golems) if (g.by === me.id && !me.mech) mark(g.x, g.y - 20, '#ebc152', 'GOLEM');   // yours, standing there waiting for you
    const hearth = piecesOf(m).find(b => b.kind === 'hearth' && b.team === me.team);
    if (hearth && m.time - hearth.hitT < 4 && Math.floor(t * 4) % 2) { const f = m.map.forts[me.team]; mark(f.x, f.y, '#d9493b', 'HEARTH'); }
  }
  V.show(V.marks, used.length > 0);
  const key = used.join(';');
  if (key === V.marksKey || !used.length) return;
  V.marksKey = key;
  const c = V.kctx; c.clearRect(0, 0, W, H);
  for (const [x, y, dx, dy, col, label, lx] of used) {
    c.fillStyle = INK; c.fillRect(x - 3, y - 3, 7, 7);
    c.fillStyle = col; c.fillRect(x - 2, y - 2, 5, 5);
    c.fillStyle = '#ffffff'; c.fillRect(dx, dy, 1, 1);
    if (label) drawText(c, label, lx, y + (y > H / 2 ? -11 : 5), col, 'left');
  }
}
export { PIECES };
