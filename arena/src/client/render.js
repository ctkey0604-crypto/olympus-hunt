// DRAWING THE WORLD, every frame. Order: ground, things lying flat, then everything that stands up (trees, walls, chests,
// fighters) sorted top to bottom so people walk behind trees, then arrows and sparks, the shipment beams, and the fog.

import { T, F, TILE_FLAGS } from '../shared/map.js';
import { WEAPONS, RARITY } from '../shared/data.js';
import { hiddenFrom, weaponOf } from '../shared/combat.js';
import { lerp, clamp } from '../shared/util.js';
import { fighterFrames, treeSprite, rockSprite, bushSprite, wallSprite, hornSprite, CHESTS, CRATE_SPR, CRATE_OPEN, itemSprite, ellipse, pline, INK, mkCanvas } from './art.js';
import { drawText } from './font.js';

const h2 = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); return (h ^ (h >>> 15)) >>> 0; };

// ---------- the drawing surface: a small picture scaled up by a whole number, so every pixel is a sharp square ----------
export function createView(canvas) {
  const V = { canvas, ctx: canvas.getContext('2d'), w: 480, h: 270, scale: 1, dpr: 1 };
  V.resize = () => {
    const dpr = window.devicePixelRatio || 1, cw = innerWidth, ch = innerHeight;
    const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
    const target = ch < 520 ? 228 : 262;                         // phones see a little less, so fighters stay big enough
    let s = Math.max(1, Math.round(ph / target));
    if (ph / s < 215 && s > 1) s--;                              // keep the view between about 215 and 300 pixels tall
    if (ph / s > 300) s++;
    V.scale = s; V.dpr = dpr;
    V.w = Math.ceil(pw / s); V.h = Math.ceil(ph / s);
    canvas.width = V.w; canvas.height = V.h;
    canvas.style.width = (V.w * s) / dpr + 'px'; canvas.style.height = (V.h * s) / dpr + 'px';
    V.ctx.imageSmoothingEnabled = false;
  };
  V.resize();
  return V;
}

// ---------- the fog: drawn small and scaled up, so it's chunky pixels like everything else ----------
const FOG_PX = 3;
let fogC = null, fogImg = null;
const vgrid = new Float32Array(64 * 64).map((_, i) => (h2(i, 99) & 1023) / 1023);
function vn(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const g = (a, b) => vgrid[(((b & 63) * 64) + (a & 63))];
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(g(ix, iy), g(ix + 1, iy), sx), lerp(g(ix, iy + 1), g(ix + 1, iy + 1), sx), sy);
}
function drawFog(ctx, V, m, camX, camY, t) {
  const g = m.ring, fw = Math.ceil(V.w / FOG_PX) + 1, fh = Math.ceil(V.h / FOG_PX) + 1;
  // Nothing to draw if the whole view is inside the circle.
  const far = Math.max(Math.hypot(camX - g.x, camY - g.y), Math.hypot(camX + V.w - g.x, camY - g.y), Math.hypot(camX - g.x, camY + V.h - g.y), Math.hypot(camX + V.w - g.x, camY + V.h - g.y));
  if (far < g.r - 2) return;
  if (!fogC || fogC.width !== fw || fogC.height !== fh) { fogC = mkCanvas(fw, fh); fogImg = fogC.getContext('2d').createImageData(fw, fh); }
  const d = fogImg.data, ox = Math.floor(camX / FOG_PX), oy = Math.floor(camY / FOG_PX);
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
    const wx = (ox + i) * FOG_PX + 1.5, wy = (oy + j) * FOG_PX + 1.5, dd = Math.hypot(wx - g.x, wy - g.y) - g.r, k = (j * fw + i) * 4;
    if (dd < 0) { d[k + 3] = 0; continue; }
    const n = vn((wx + t * 9) / 34, (wy + t * 4) / 34) * 0.6 + vn((wx - t * 5) / 13, (wy + t * 6) / 13) * 0.4;
    if (dd < 4) { d[k] = 214; d[k + 1] = 226; d[k + 2] = 196; d[k + 3] = 200; continue; }
    const deep = clamp(dd / 140, 0, 1), q = n > 0.62 ? 1 : n > 0.42 ? 0.5 : 0;
    d[k] = 150 + q * 34 - deep * 30; d[k + 1] = 166 + q * 30 - deep * 30; d[k + 2] = 138 + q * 22 - deep * 22;
    d[k + 3] = 120 + deep * 70 + q * 25;
  }
  fogC.getContext('2d').putImageData(fogImg, 0, 0);
  ctx.drawImage(fogC, ox * FOG_PX - camX, oy * FOG_PX - camY, fw * FOG_PX, fh * FOG_PX);
}

// ---------- weapons in hand: drawn as pixel lines so they turn smoothly to any angle ----------
function stroke(ctx, x0, y0, x1, y1, col, w) {
  const a = Math.atan2(y1 - y0, x1 - x0), px = -Math.sin(a), py = Math.cos(a);
  for (let k = 0; k < w; k++) { const o = k - (w - 1) / 2; pline(ctx, x0 + px * o, y0 + py * o, x1 + px * o, y1 + py * o, col); }
}
function seg(ctx, hx, hy, a, from, to, col, w, ink = true) {
  const c = Math.cos(a), s = Math.sin(a);
  if (ink) stroke(ctx, hx + c * (from - 1), hy + s * (from - 1), hx + c * (to + 1), hy + s * (to + 1), INK, w + 2);
  stroke(ctx, hx + c * from, hy + s * from, hx + c * to, hy + s * to, col, w);
}
const BLADE = ['#d5dbe5', '#d5dbe5', '#cfe4ff', '#ffe28a'];
function drawWeapon(ctx, w, r, hx, hy, a, ext, drawFrac) {
  const rc = RARITY[r].color, bl = BLADE[r], c = Math.cos(a), s = Math.sin(a), px = -s, py = c;
  switch (w) {
    case 'fists':
      ctx.fillStyle = INK; ctx.fillRect(Math.round(hx + c * (2 + ext)) - 2, Math.round(hy + s * (2 + ext)) - 2, 4, 4);
      ctx.fillStyle = '#e8b796'; ctx.fillRect(Math.round(hx + c * (2 + ext)) - 1, Math.round(hy + s * (2 + ext)) - 1, 2, 2);
      break;
    case 'dagger':
      seg(ctx, hx, hy, a, -1 + ext, 2 + ext, '#5a3a22', 1);
      seg(ctx, hx, hy, a, 3 + ext, 8 + ext, bl, 1);
      stroke(ctx, hx + c * (2 + ext) + px * 1.5, hy + s * (2 + ext) + py * 1.5, hx + c * (2 + ext) - px * 1.5, hy + s * (2 + ext) - py * 1.5, rc, 1);
      break;
    case 'sword':
      seg(ctx, hx, hy, a, -2, 2, '#5a3a22', 1);
      seg(ctx, hx, hy, a, 3, 13, bl, 2);
      stroke(ctx, hx + c * 2 + px * 2.5, hy + s * 2 + py * 2.5, hx + c * 2 - px * 2.5, hy + s * 2 - py * 2.5, rc, 1);
      break;
    case 'spear':
      seg(ctx, hx, hy, a, -8 + ext, 12 + ext, '#8a5a34', 1);
      seg(ctx, hx, hy, a, 12 + ext, 17 + ext, bl, 2);
      ctx.fillStyle = rc; ctx.fillRect(Math.round(hx + c * (11 + ext)), Math.round(hy + s * (11 + ext)), 1, 1);
      break;
    case 'axe': {
      seg(ctx, hx, hy, a, -3, 12, '#6b4528', 1);
      const ex = hx + c * 11, ey = hy + s * 11;
      stroke(ctx, ex - px * 1, ey - py * 1, ex + px * 5 + c * 1, ey + py * 5 + s * 1, INK, 6);
      stroke(ctx, ex, ey, ex + px * 4 + c * 1, ey + py * 4 + s * 1, '#a7adb3', 4);
      stroke(ctx, ex + px * 4 + c * 2, ey + py * 4 + s * 2, ex + px * 4 - c * 2, ey + py * 4 - s * 2, bl, 1);
      ctx.fillStyle = rc; ctx.fillRect(Math.round(hx + c * 9), Math.round(hy + s * 9), 1, 1);
      break;
    }
    case 'bow': {
      const pull = drawFrac * 5;
      const top = [hx + c * 2 + px * 8, hy + s * 2 + py * 8], bot = [hx + c * 2 - px * 8, hy + s * 2 - py * 8], mid = [hx + c * 6, hy + s * 6];
      for (const col of [INK, '#8a5a34']) {
        const off = col === INK ? 1 : 0;
        ctx.fillStyle = col;
        for (let k = -8; k <= 8; k++) { const bend = 4 * (1 - (k / 8) ** 2); const X = hx + c * (2 + bend) + px * k, Y = hy + s * (2 + bend) + py * k; ctx.fillRect(Math.round(X) - off, Math.round(Y) - off, 1 + off * 2, 1 + off * 2); }
      }
      const sx = hx + c * (2 - pull), sy = hy + s * (2 - pull);
      pline(ctx, top[0], top[1], sx, sy, '#f3e9d4'); pline(ctx, bot[0], bot[1], sx, sy, '#f3e9d4');
      ctx.fillStyle = rc; ctx.fillRect(Math.round(mid[0] - c * 4), Math.round(mid[1] - s * 4), 1, 1);
      if (drawFrac > 0) { seg(ctx, sx, sy, a, 0, 13, '#c09a63', 1, false); seg(ctx, sx, sy, a, 12, 15, '#d5dbe5', 1, false); }
      break;
    }
  }
}
// Where a fighter's weapon points this frame: resting, wound back, mid-swing.
function weaponPose(f, side) {
  const a = f.act, W = weaponOf(f), D = WEAPONS[W.w];
  if (a && a.type === 'swing') {
    const S = WEAPONS[a.w], thrust = a.w === 'spear' || a.w === 'dagger' || a.w === 'fists';
    if (a.t < S.windup) { const p = a.t / S.windup; return thrust ? { w: a.w, r: a.r, ang: f.aim, ext: -4 * p } : { w: a.w, r: a.r, ang: f.aim - side * (S.arc / 2 + 0.4) * p, ext: 0 }; }
    const p = clamp((a.t - S.windup) / S.active, 0, 1), e = 1 - (1 - p) * (1 - p);
    const rec = clamp((a.t - S.windup - S.active) / S.recover, 0, 1);
    if (thrust) return { w: a.w, r: a.r, ang: a.aim, ext: (a.w === 'spear' ? 9 : 6) * e * (1 - rec) };
    return { w: a.w, r: a.r, ang: a.aim - side * (S.arc / 2) + side * S.arc * e - side * S.arc * 0.3 * rec, ext: 0 };
  }
  if (a && a.type === 'draw') return { w: 'bow', r: a.r, ang: f.aim, ext: 0, draw: clamp(a.t / D.drawTime, 0, 1) };
  if (a && (a.type === 'use' || a.type === 'open')) return { w: W.w, r: W.r, ang: Math.PI / 2 + (Math.cos(f.aim) < 0 ? 0.6 : -0.6), ext: 0 };
  return { w: W.w, r: W.r, ang: D.kind === 'bow' ? f.aim : f.aim + side * 0.5, ext: 0 };
}

// ---------- one frame ----------
export function drawWorld(V, m, cam, fx, o) {
  const ctx = V.ctx, W = V.w, H = V.h, t = o.time, alpha = o.alpha, map = m.map, TS = map.tile;
  const camX = Math.round(cam.x), camY = Math.round(cam.y);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1a2a12'; ctx.fillRect(0, 0, W, H);
  o.terrain.draw(ctx, camX, camY, W, H);
  ctx.setTransform(1, 0, 0, 1, -camX, -camY);

  const tx0 = Math.max(0, Math.floor(camX / TS) - 2), tx1 = Math.min(map.n - 1, Math.floor((camX + W) / TS) + 2);
  const ty0 = Math.max(0, Math.floor(camY / TS) - 1), ty1 = Math.min(map.n - 1, Math.floor((camY + H) / TS) + 4);
  // water glints
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (map.tiles[ty * map.n + tx] !== T.WATER) continue;
    const h = h2(tx, ty);
    if (((t * 2 + (h & 15)) | 0) % 5 === 0) { ctx.fillStyle = '#e6f2ff'; ctx.fillRect(tx * TS + (h % 12) + 2, ty * TS + ((h >> 4) % 12) + 2, 2, 1); }
  }
  // the next circle of the fog, dotted on the ground
  const g = m.ring;
  if (g.state === 'wait' && m.phase === 'live') {
    const steps = Math.max(40, Math.floor(g.tr * 2 * Math.PI / 7));
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2 + t * 0.05, x = g.tx + Math.cos(a) * g.tr, y = g.ty + Math.sin(a) * g.tr;
      if (x > camX - 4 && y > camY - 4 && x < camX + W + 4 && y < camY + H + 4) ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
  }
  // fallen fighters
  for (const c of fx.corpses) {
    const age = t - c.t; if (age > 30) continue;
    ctx.globalAlpha = age > 20 ? 1 - (age - 20) / 10 : 1;
    ctx.drawImage(c.spr, Math.round(c.x - c.spr.width / 2), Math.round(c.y - c.spr.height + 4));
    ctx.globalAlpha = 1;
  }
  // loot on the ground: a coloured glow by rarity, a light beam for Rare and Legendary
  for (const l of m.loot) {
    if (l.x < camX - 20 || l.x > camX + W + 20 || l.y < camY - 40 || l.y > camY + H + 20) continue;
    const age = m.time - l.t, p = l.t < 0 ? 1 : clamp(age / 0.3, 0, 1);
    const x = lerp(l.ox, l.x, p), y = lerp(l.oy, l.y, p) - Math.sin(p * Math.PI) * 10;
    const spr = itemSprite(l.item), rc = l.item.k === 'weapon' ? RARITY[l.item.r].color : null;
    ctx.globalAlpha = 0.45; ellipse(ctx, x, l.y + 1, 6, 2, rc || '#000'); ctx.globalAlpha = 1;
    if (rc && l.item.r >= 2) { ctx.globalAlpha = 0.25 + 0.1 * Math.sin(t * 4 + l.id); ctx.fillStyle = rc; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 30, 2, 26); ctx.globalAlpha = 1; }
    const bob = p >= 1 ? Math.round(Math.sin(t * 3 + l.id) * 1) : 0;
    ctx.drawImage(spr, Math.round(x - spr.width / 2), Math.round(y - spr.height - 1 + bob));
  }

  // ---- everything that stands up, sorted top to bottom ----
  const list = o.list || (o.list = []);
  list.length = 0;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const v = map.tiles[ty * map.n + tx];
    if (v === T.TREE || v === T.ROCK || v === T.WALL || v === T.BUSH) list.push({ y: (ty + 1) * TS - (v === T.BUSH ? 3 : 0), k: v, tx, ty });
  }
  const hornT = map.horn[map.horn.length - 1];
  if (hornT.x >= tx0 - 3 && hornT.x <= tx1 + 3 && hornT.y >= ty0 - 2 && hornT.y <= ty1 + 3) list.push({ y: (hornT.y + 1) * TS, k: 'horn' });
  for (const c of m.chests) if (c.x > camX - 20 && c.x < camX + W + 20 && c.y > camY - 20 && c.y < camY + H + 30) list.push({ y: c.y + 4, k: 'chest', o: c });
  for (const d of m.drops) if (d.state !== 'beam' && d.x > camX - 20 && d.x < camX + W + 20 && d.y > camY - 20 && d.y < camY + H + 30) list.push({ y: d.y + 4, k: 'crate', o: d });
  const viewer = o.viewer;
  for (const f of m.fighters) {
    if (!f.alive) continue;
    const x = lerp(f.px, f.x, alpha), y = lerp(f.py, f.y, alpha);
    if (x < camX - 30 || x > camX + W + 30 || y < camY - 30 || y > camY + H + 40) continue;
    if (viewer && f !== viewer && hiddenFrom(m, f, viewer)) continue;
    list.push({ y, k: 'f', o: f, x });
  }
  list.sort((a, b) => a.y - b.y);
  const tags = [];
  for (const e of list) {
    if (e.k === 'f') { drawFighter(ctx, m, e.o, e.x, e.y, fx, o, tags); continue; }
    if (e.k === 'chest') { const s = CHESTS[e.o.kind][e.o.opened ? 'open' : 'shut']; ctx.drawImage(s, Math.round(e.o.x - s.width / 2), Math.round(e.o.y - s.height + 4)); if (e.o.kind !== 'chest' && !e.o.opened && ((t * 3 + e.o.id) | 0) % 6 === 0) { ctx.fillStyle = '#fff6d8'; ctx.fillRect(Math.round(e.o.x - 4 + (e.o.id % 8)), Math.round(e.o.y - 9), 1, 1); } continue; }
    if (e.k === 'crate') { const d = e.o, s = d.state === 'open' ? CRATE_OPEN : CRATE_SPR; ctx.globalAlpha = d.state === 'open' ? clamp(1 - (d.t - 5) / 3, 0, 1) : 1; ctx.drawImage(s, Math.round(d.x - s.width / 2), Math.round(d.y - s.height + 4)); ctx.globalAlpha = 1; if (d.state === 'crate' && d.by) bar(ctx, d.x, d.y - 16, 16, progressOf(m, d.by), '#5b9bd5'); continue; }
    if (e.k === 'horn') { const s = hornSprite(); ctx.drawImage(s.c, Math.round(map.cx - s.ax + 2), Math.round((hornT.y + 1) * TS - s.ay + 4)); continue; }
    const h = h2(e.tx + map.seed, e.ty), bx = e.tx * TS + 8, by = (e.ty + 1) * TS;
    let s;
    if (e.k === T.TREE) s = treeSprite(h % 9);
    else if (e.k === T.ROCK) s = rockSprite(h % 9);
    else if (e.k === T.BUSH) s = bushSprite(h % 8);
    else {
      const wall = (x, y) => map.tiles[y * map.n + x] === T.WALL;
      const mask = (e.ty > 0 && wall(e.tx, e.ty - 1) ? 1 : 0) | (e.tx < map.n - 1 && wall(e.tx + 1, e.ty) ? 2 : 0) | (e.ty < map.n - 1 && wall(e.tx, e.ty + 1) ? 4 : 0) | (e.tx > 0 && wall(e.tx - 1, e.ty) ? 8 : 0);
      s = wallSprite(mask, h % 8);
      ctx.drawImage(s.c, e.tx * TS - s.ax, by - s.ay); continue;
    }
    // A tree's leaves go see-through when the one you're watching walks behind them.
    let fade = 1;
    if (e.k === T.TREE && viewer && viewer.alive && viewer.y < by - 2 && viewer.y > by - 40 && Math.abs(viewer.x - bx) < 14) fade = 0.45;
    if (fade < 1) ctx.globalAlpha = fade;
    ctx.drawImage(s.c, Math.round(bx - s.ax + ((h >> 8) % 3) - 1), by - s.ay);
    ctx.globalAlpha = 1;
  }
  // name tags and bars on top of everything that stands
  for (const tg of tags) tg();

  // ---- arrows ----
  for (const p of m.projectiles) {
    const x = lerp(p.px, p.x, alpha), y = lerp(p.py, p.y, alpha) - 7, a = Math.atan2(p.vy, p.vx);
    if (x < camX - 20 || x > camX + W + 20 || y < camY - 20 || y > camY + H + 20) continue;
    seg(ctx, x, y, a, -7, 0, '#c09a63', 1);
    seg(ctx, x, y, a, 0, 2, p.full ? '#ffe28a' : '#d5dbe5', 1, false);
    ctx.fillStyle = '#f3e9d4'; ctx.fillRect(Math.round(x - Math.cos(a) * 7), Math.round(y - Math.sin(a) * 7), 1, 1);
    ellipse(ctx, x, y + 7, 2, 0, 'rgba(0,0,0,.25)');
  }
  // ---- swing trails, sparks, numbers ----
  for (const s of fx.slashes) drawSlash(ctx, s, t);
  for (const p of fx.parts) {
    ctx.globalAlpha = clamp(p.life / p.max * 1.5, 0, 1);
    ctx.fillStyle = p.col; ctx.fillRect(Math.round(p.x - p.s / 2), Math.round(p.y - p.z - p.s / 2), p.s, p.s);
  }
  ctx.globalAlpha = 1;
  for (const r of fx.rings) {
    const k = 1 - r.life / r.max, rad = lerp(r.r0, r.r1, k), n = Math.max(10, Math.floor(rad * 1.2));
    ctx.globalAlpha = 1 - k; ctx.fillStyle = r.col;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ctx.fillRect(Math.round(r.x + Math.cos(a) * rad), Math.round(r.y + Math.sin(a) * rad * 0.6), 1, 1); }
    ctx.globalAlpha = 1;
  }
  for (const n of fx.nums) { const k = n.t / n.max; ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; drawText(ctx, n.text, n.x, n.y - 14 - k * 10, n.col); ctx.globalAlpha = 1; }

  // ---- shipment beams: a column of blue light from the sky ----
  for (const d of m.drops) if (d.state === 'beam') drawBeam(ctx, d, t, camY, m.time);

  // ---- the aim line for the person playing ----
  const me = o.me;
  if (me && me.alive && o.aimLine) drawAim(ctx, m, me, o.aimLine, alpha);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawFog(ctx, V, m, camX, camY, t);
  edgeMarkers(ctx, V, m, camX, camY, me, t);
  // screen flashes: white from a lightning strike, red when you're hurt
  if (fx.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(0.7, fx.flash)})`; ctx.fillRect(0, 0, W, H); }
  if (fx.hurt > 0) vignette(ctx, W, H, `rgba(217,73,59,${Math.min(0.55, fx.hurt * 1.4)})`);
  if (me && me.alive && me.hp < 30) vignette(ctx, W, H, `rgba(150,20,10,${0.3 + 0.15 * Math.sin(t * 6)})`);
}

// A soft red glow from the edges of the screen.
function vignette(ctx, W, H, col) {
  const r = Math.hypot(W, H) / 2, g = ctx.createRadialGradient(W / 2, H / 2, r * 0.55, W / 2, H / 2, r);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, col);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function bar(ctx, x, y, w, k, col) {
  x = Math.round(x - w / 2); y = Math.round(y);
  ctx.fillStyle = INK; ctx.fillRect(x - 1, y - 1, w + 2, 4);
  ctx.fillStyle = '#3a2a22'; ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * clamp(k, 0, 1)), 2);
}
function progressOf(m, id) { const f = m.fighters.find(g => g.id === id); return f && f.act && f.act.type === 'open' ? f.act.t / f.act.dur : 0; }

function drawFighter(ctx, m, f, x, y, fx, o, tags) {
  const frames = fighterFrames(f.look), t = o.time, flip = Math.cos(f.aim) < 0;
  const side = fx.side.get(f.id) || 1;
  const isMe = o.me && f.id === o.me.id, mine = o.me && o.me.alive ? o.me : null;
  const ally = !isMe && ((mine && f.team === mine.team) || (!mine && o.me && f.team === o.me.team && f.alive));   // your teammate (even while you watch someone else)
  // dash trail
  const trail = fx.trails.get(f.id);
  if (trail) for (const p of trail) { ctx.globalAlpha = p.a * 0.5; const gs = flip ? frames.ghostF : frames.ghost; ctx.drawImage(gs, Math.round(p.x - gs.width / 2), Math.round(p.y - gs.height + 1)); }
  ctx.globalAlpha = 1;
  const inBush = f.inBush;
  ellipse(ctx, x, y + 1, 5, 2, 'rgba(0,0,0,.3)');
  if (isMe) { ctx.globalAlpha = 0.55; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ctx.fillStyle = '#ebc152'; ctx.fillRect(Math.round(x + Math.cos(a) * 7), Math.round(y + 1 + Math.sin(a) * 3), 1, 1); } ctx.globalAlpha = 1; }
  if (inBush) ctx.globalAlpha = 0.6;
  const moving = f.moving && f.dashT <= 0, fi = moving ? (Math.floor(t * 8 + f.id) % 2) : 0;
  const fr = frames[fi], white = (fx.flashes.get(f.id) || 0) > 0;
  const spr = white ? (flip ? fr.wf : fr.wn) : flip ? fr.f : fr.n;
  const bob = moving && fi === 1 ? -1 : 0;
  const pose = weaponPose(f, side);
  const hx = x + Math.cos(f.aim) * 3, hy = y - 8 + bob + Math.sin(f.aim) * 2;
  const behind = Math.sin(pose.ang) < -0.35;
  if (behind) drawWeapon(ctx, pose.w, pose.r, hx, hy, pose.ang, pose.ext, pose.draw || 0);
  ctx.drawImage(spr, Math.round(x - spr.width / 2), Math.round(y - spr.height + 2 + bob));
  if (!behind) drawWeapon(ctx, pose.w, pose.r, hx, hy, pose.ang, pose.ext, pose.draw || 0);
  ctx.globalAlpha = 1;
  // a warning arc while a heavy swing winds up, so it can be dodged
  const a = f.act;
  if (a && a.type === 'swing' && !a.struck && WEAPONS[a.w].windup >= 0.09 && !isMe) {
    const S = WEAPONS[a.w], k = a.t / S.windup, n = 14;
    ctx.globalAlpha = 0.25 + 0.5 * k; ctx.fillStyle = '#ff7a5c';
    for (let i = 0; i <= n; i++) { const an = f.aim - S.arc / 2 + (S.arc * i) / n; ctx.fillRect(Math.round(x + Math.cos(an) * (S.reach + 3)), Math.round(y - 4 + Math.sin(an) * (S.reach + 3) * 0.8), 1, 1); }
    ctx.globalAlpha = 1;
  }
  if (a && a.type === 'use' && Math.floor(t * 10) % 3 === 0) fx.parts.push({ x: x - 5 + Math.random() * 10, y, z: 6 + Math.random() * 8, vx: 0, vy: 0, vz: 18, g: 0, life: 0.5, max: 0.5, col: '#9bbb55', s: 1 });

  tags.push(() => {
    const top = y - 21 + bob;
    if (a && (a.type === 'use' || a.type === 'open')) bar(ctx, x, top - 5, a.kind === 'drop' ? 18 : 12, a.t / a.dur, a.type === 'use' ? '#9bbb55' : a.kind === 'drop' ? '#5b9bd5' : '#ebc152');
    if (isMe) { if (f.bounty) crown(ctx, x, top - 4); return; }
    const near = o.viewer && Math.hypot(f.x - o.viewer.x, f.y - o.viewer.y) < 150;
    const recent = o.mtime - f.hurtT < 3;
    if (near || recent || ally || f.bounty) {
      const k = f.hp / f.maxHp;
      const bw = 14, bx = Math.round(x - bw / 2), by = Math.round(top);
      ctx.fillStyle = INK; ctx.fillRect(bx - 1, by - 1, bw + 2, f.armor > 0 ? 5 : 4);
      ctx.fillStyle = '#3a2a22'; ctx.fillRect(bx, by, bw, 2);
      ctx.fillStyle = ally ? '#5b9bd5' : k > 0.5 ? '#9bbb55' : k > 0.25 ? '#ebc152' : '#d9493b'; ctx.fillRect(bx, by, Math.round(bw * k), 2);
      if (f.armor > 0) { ctx.fillStyle = '#c9d6e3'; ctx.fillRect(bx, by + 2, Math.round(bw * Math.min(1, f.armor / 100)), 1); }
      if (near || ally) drawText(ctx, f.name, x, by - 8, ally ? '#9fc8ef' : f.bounty ? '#ebc152' : '#f0e4cc');
      if (f.bounty) crown(ctx, x, by - (near || ally ? 12 : 5));
    }
  });
}
function crown(ctx, x, y) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = INK; ctx.fillRect(x - 4, y - 4, 9, 5);
  ctx.fillStyle = '#ebc152'; ctx.fillRect(x - 3, y - 2, 7, 2); ctx.fillRect(x - 3, y - 3, 1, 1); ctx.fillRect(x, y - 3, 1, 1); ctx.fillRect(x + 3, y - 3, 1, 1);
}
function drawSlash(ctx, s, t) {
  const k = s.age / s.max, D = WEAPONS[s.w];
  ctx.globalAlpha = 1 - k;
  const col = s.col;
  if (s.w === 'spear' || s.w === 'dagger' || s.w === 'fists') {
    const r0 = D.reach * 0.35, r1 = D.reach + 2;
    for (let i = -1; i <= 1; i++) {
      const px = -Math.sin(s.aim) * i * 2, py = Math.cos(s.aim) * i * 2;
      pline(ctx, s.x + Math.cos(s.aim) * (r0 + k * 6) + px, s.y - 6 + Math.sin(s.aim) * (r0 + k * 6) + py, s.x + Math.cos(s.aim) * r1 + px, s.y - 6 + Math.sin(s.aim) * r1 + py, i === 0 ? '#ffffff' : col);
    }
  } else {
    const n = Math.ceil(D.arc * 12), sweep = Math.min(1, k * 3);
    for (let i = 0; i <= n * sweep; i++) {
      const an = s.aim - s.side * D.arc / 2 + s.side * (D.arc * i) / n;
      for (let r = D.reach * 0.55; r <= D.reach; r += 2) {
        ctx.fillStyle = r > D.reach - 3 ? '#ffffff' : col;
        ctx.fillRect(Math.round(s.x + Math.cos(an) * r), Math.round(s.y - 6 + Math.sin(an) * r * 0.85), 1, 1);
      }
    }
  }
  ctx.globalAlpha = 1;
}
function drawBeam(ctx, d, t, camY, mt) {
  const x = Math.round(d.x), y = Math.round(d.y), top = camY - 10, k = 1 - d.t / d.total;
  const pulse = 0.75 + 0.25 * Math.sin(t * 20);
  ctx.globalAlpha = 0.14 * pulse; ctx.fillStyle = '#5b9bd5'; ctx.fillRect(x - 7, top, 14, y - top);
  ctx.globalAlpha = 0.4 * pulse; ctx.fillRect(x - 3, top, 6, y - top);
  ctx.globalAlpha = 0.9; ctx.fillStyle = '#e6f2ff'; ctx.fillRect(x - 1, top, 2 + (k > 0.8 ? 1 : 0), y - top);
  // forks of lightning down the beam
  ctx.globalAlpha = 0.85;
  for (let b = 0; b < 2; b++) {
    let px = x, py = top;
    const seed = Math.floor(t * 14) + b * 77;
    while (py < y) { const ny = py + 10 + (h2(seed, py) % 14), nx = x + ((h2(seed + 1, py) % 13) - 6) * (0.4 + k * 0.6); pline(ctx, px, py, nx, Math.min(ny, y), '#c8e6ff'); px = nx; py = ny; }
  }
  ctx.globalAlpha = 1;
  // the ring on the ground where it will strike, and the seconds left
  const n = 24, rr = 18;
  ctx.fillStyle = '#9fc8ef';
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + t * 2; if (i % 2) continue; ctx.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr * 0.55), 2, 1); }
  drawText(ctx, String(Math.ceil(d.t)), x, y + 8, '#e6f2ff');
}
function drawAim(ctx, m, me, info, alpha) {
  const x = lerp(me.px, me.x, alpha), y = lerp(me.py, me.y, alpha) - 6, W = WEAPONS[weaponOf(me).w];
  const bow = W.kind === 'bow', a = info.angle;
  const draw = me.act && me.act.type === 'draw' ? clamp(me.act.t / W.drawTime, 0, 1) : 0;
  const len = bow ? lerp(W.minRange, W.maxRange, draw) * 0.45 : W.reach + 6;
  ctx.fillStyle = draw >= 1 ? '#ffe28a' : '#ffffff';
  ctx.globalAlpha = info.dragging ? 0.8 : 0.35;
  for (let r = 10; r < len; r += bow ? 5 : 4) ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1);
  ctx.globalAlpha = 1;
}
// Arrows at the edge of the screen for things that matter off-screen: shipments (blue), the Feast (gold), your teammate.
function edgeMarkers(ctx, V, m, camX, camY, me, t) {
  if (!me || m.phase === 'over') return;
  const W = V.w, H = V.h, cx = camX + W / 2, cy = camY + H / 2, used = [];
  const mark = (x, y, col, label) => {
    if (x > camX + 8 && x < camX + W - 8 && y > camY + 8 && y < camY + H - 8) return;
    const a = Math.atan2(y - cy, x - cx);
    let ex = clamp(W / 2 + Math.cos(a) * W, 12, W - 12), ey = clamp(H / 2 + Math.sin(a) * H, 30, H - 34);   // clear of the HUD's corners
    for (const u of used) if (Math.abs(u[0] - ex) < 16 && Math.abs(u[1] - ey) < 16) { if (ex < 20 || ex > W - 20) ey += 18; else ex += 18; }
    used.push([ex, ey]);
    ctx.fillStyle = INK; ctx.fillRect(Math.round(ex) - 3, Math.round(ey) - 3, 7, 7);
    ctx.fillStyle = col; ctx.fillRect(Math.round(ex) - 2, Math.round(ey) - 2, 5, 5);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(ex + Math.cos(a) * 2), Math.round(ey + Math.sin(a) * 2), 1, 1);
    if (label) drawText(ctx, label, ex, ey + (ey > H / 2 ? -11 : 5), col);
  };
  for (const d of m.drops) if (d.state !== 'open' && Math.floor(t * 3) % 4 !== 0) mark(d.x, d.y, '#5b9bd5', Math.round(Math.hypot(d.x - me.x, d.y - me.y) / 16) + '');
  if (m.feast.state === 'called' || (m.feast.state === 'spawned' && m.chests.some(c => c.kind === 'feast' && !c.opened))) mark(m.map.cx, m.map.cy, '#ebc152', 'FEAST');
  for (const f of m.fighters) if (f.alive && f.team === me.team && f !== me) mark(f.x, f.y, '#9fc8ef', '');
}
