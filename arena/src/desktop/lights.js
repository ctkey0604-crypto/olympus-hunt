// WHAT GIVES LIGHT, AND WHAT STANDS IN ITS WAY (Windows). Every frame, from the match itself: Hearths, firebombs, fireballs, bursts,
// spells, forges, Turrets, a Golem's fire. Then the footprint of everything solid, for shadows.

import { piecesOf } from '../client/pieces.js';
import { T } from '../shared/map.js';
import { TEAMS, RARITY, BUILDINGS, SKINS } from '../shared/data.js';
import { sizeOf, isBuilding } from '../shared/build.js';
import { hiddenFrom } from '../shared/combat.js';
import { lerp, clamp } from '../shared/util.js';
import { h2 } from '../client/art.js';
import { skinOf, fireCols, spellCols } from '../client/skins.js';
import { auraLight } from '../client/auras.js';
import { wornSkin } from '../client/render.js';

// The colour a skin's fire or magic throws on the ground (0: the usual one)
const fireOf = (i, t, usual) => (i ? rgb(fireCols(i, t)[2]) : usual), magicOf = (i, k, t, usual) => (i ? rgb(spellCols(i, k, t)[2]) : usual);
export const MOST = 28;                                  // lights at once (the brightest near you win)
const RGB = new Map();
export function rgb(h) { let c = RGB.get(h); if (!c) { const n = parseInt(h.slice(1), 16); RGB.set(h, c = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(v => v ** 2.2)); } return c; }
// A Hearth's light is warm whoever's it is, with its team's colour strong in it.
const HEARTH = TEAMS.map(t => { const c = rgb(t.flame[1]), w = [1, 0.5, 0.2]; return c.map((v, i) => v * 0.8 + w[i] * 0.35); });
const WARM = [1, 0.46, 0.14], HOT = [1, 0.6, 0.26], ICE = [0.35, 0.75, 1], MEND = [0.45, 1, 0.4], ARC = [0.62, 0.45, 1], HOLY = [1, 0.8, 0.36];
// how a flame wavers: a few slow waves that never line up, and now and then a dip
// (s: a number of its own for each fire. Online your own shot is a guess at first and its id is a word, 'g12': the light came out as "not a number", and the chip paints all a light like that reaches black: "the big black circle ... as soon as you press R", Connor, 29 Dec)
export const waver = (t, id) => { const s = Number.isFinite(id) ? id : 1; return 0.9 + 0.055 * Math.sin(t * 7.3 + s) + 0.04 * Math.sin(t * 12.7 + s * 2.1) + 0.03 * Math.sin(t * 23.1 + s * 3.7); };

const L = { n: 0, pos: new Float32Array(MOST * 4), col: new Float32Array(MOST * 4) }, all = [];
export function findLights(m, fx, o, x0, y0, w, h, extra) {
  all.length = 0; const night = o.old ? 0 : clamp(((o.hour || 0) - 0.55) / 1.2, 0, 1), t = o.time, TS = m.map.tile, cx = x0 + w / 2, cy = y0 + h / 2;
  // x, y on the ground; up: how high it burns; r: how far it reaches; k: how strong; shade: does it throw shadows?
  const add = (x, y, up, r, col, k, shade = 1) => { if (!(k > 0.01) || !Number.isFinite(x + y + up + r + k + col[0] + col[1] + col[2]) || x + r < x0 || x - r > x0 + w || y + r < y0 || y - r > y0 + h) return; all.push({ x, y, up, r, col, k, shade, s: k * r - Math.hypot(x - cx, (y - cy) * 1.4) * 0.35 }); };
  for (const b of piecesOf(m)) {
    const sz = sizeOf(b.kind) * TS, x = b.tx * TS + sz / 2, y = b.ty * TS + sz;
    if (b.kind === 'hearth') { const k = 0.4 + 0.6 * (b.hp / b.maxHp), hit = t - b.hitT < 0.25 ? 0.5 : 0, v = waver(t, b.id); add(x + Math.sin(t * 9 + b.id) * 0.6, y - 6, 13 + 4 * k, (78 + 74 * k) * (1 + 0.22 * night), HEARTH[b.team], ((1.0 + 0.75 * k) * v - hit) * (1 + 0.7 * night)); }      // (the darker it gets, the more a fire is)
    else if (b.kind === 'armory') add(x + 1, y + 1, 7, 44, WARM, 0.75 * waver(t, b.id));
    else if (b.kind === 'outpost') add(x + 6, y - 4, 8, 46, HEARTH[b.team], 0.9 * waver(t * 1.3, b.id));
    else if (b.kind === 'turret') { const at = fx.lobbed.get(b.id), q = at === undefined ? 1 : clamp((t - at) / BUILDINGS.turret.every, 0, 1), wake = fx.wakes && fx.wakes.has(b.id) ? 0.7 : 0; add(x, y - 2, 40, 62 + 30 * wake, HEARTH[b.team], (0.15 + 0.7 * q * q + wake) * waver(t, b.id)); }
    else if (b.kind === 'tower') add(x, y - 2, 30, 50, WARM, 0.55 * waver(t, b.id));
    else if (isBuilding(b.kind) && b.kind !== 'mortar') add(x, y + 1, 9, 34, WARM, 0.4 * waver(t * 0.8, b.id));
  }
  for (const tm of m.teams) if (!tm.hearth) { const f = m.map.forts[tm.id]; add(f.x, f.y - 3, 4, 34, [0.8, 0.16, 0.05], 0.45 * waver(t * 0.6, tm.id)); }      // ashes
  for (const fi of m.fires) { const k = clamp(fi.t / 0.8, 0, 1) * clamp((fi.max + 0.1 - fi.t) * 5, 0.3, 1); add(fi.x, fi.y, 9, fi.r * 3.6 + 26, fireOf(wornSkin('fire', fi.owner), t, WARM), (fi.hot ? 0.7 : 1.7) * k * waver(t * 1.4, fi.id)); }
  if (fx.burn) for (const [id, q] of fx.burn) if (q.on > 0.05 && t - q.t < 0.2) add(q.x, q.y + 3, 12, q.big ? 74 : 46, WARM, q.on * (q.big ? 1.3 : 0.7) * waver(t * 1.4, id), q.big ? 1 : 0);
  for (const shots of [m.projectiles, o.extra]) if (shots) for (const p of shots) {
    if (p.hide || p.done || p.kind === 'arrow') continue; const x = lerp(p.px ?? p.x, p.x, o.alpha), y = lerp(p.py ?? p.y, p.y, o.alpha);
    if (p.kind === 'fireball' || p.s === 'bolt' || p.s === 'cinder') add(x, y, p.s === 'cinder' ? 5 : 11, p.s === 'cinder' ? 30 : p.s === 'bolt' ? 120 : 86, fireOf(wornSkin('fire', p.owner), t, HOT), (p.s === 'cinder' ? 0.7 : 1.7) * waver(t * 2, p.id || 1));
    else if (p.kind === 'jar') add(x, y, 14, 26, WARM, 0.6);
    else if (p.kind === 'mortar' && p.x !== undefined) add(x, y, 60, 60, HOT, 0.8);
  }
  for (const q of fx.clash) { const k = q.life / q.max; add(q.x + Math.cos(q.a) * 7, q.y + Math.sin(q.a) * 5 + 5, 9, 40, HOT, 0.85 * k * k, 0); }                                  // steel on stone
  for (const b of fx.booms) if (b.life <= b.max && b.r > 6) { const k = b.life / b.max; add(b.x, b.y + b.r * 0.4, 12, b.r * 5 + 24, b.cols ? rgb(b.cols(t)[2]) : b.arcane ? ARC : HOT, 2.6 * k * k, b.r > 11 ? 1 : 0); }
  for (const s of fx.spells) { if (s.k === 'scorch') { add(s.x, s.y, 3, 46, [0.9, 0.2, 0.05], 0.7 * clamp(s.life / s.max, 0, 1) ** 2, 0); continue; } const k = clamp(s.life / s.max, 0, 1); add(s.x, s.y, 12, 80, s.k === 'fireball' ? fireOf(s.skin, t, HOT) : magicOf(s.skin, s.k, t, s.k === 'mend' ? MEND : s.k === 'ward' ? HOLY : s.k === 'frost' ? ICE : ARC), 1.4 * k, 0); }
  for (const f of m.fighters) if (f.alive && !(o.viewer && f !== o.viewer && hiddenFrom(m, f, o.viewer))) {     // (nobody hiding from you is ever given away by a light)
    const x = lerp(f.px, f.x, o.alpha), y = lerp(f.py, f.y, o.alpha);
    if (f.mech) add(x + Math.cos(f.aim) * 6, y, 26, 66, HEARTH[f.team], 0.9 * waver(t, f.id), 0);
    else if (f.act && f.act.type === 'spell') add(x, y, 12, 48, magicOf(skinOf(f.look, 'magic'), 'blink', t, ARC), 1.1, 0);
    else if (m.time < f.wardT) add(x, y, 10, 38, magicOf(skinOf(f.look, 'magic'), 'ward', t, HOLY), 0.75, 0);
    const au = f.mech ? 0 : skinOf(f.look, 'aura'); if (au) { const q = auraLight(au, t); add(x, y + 2, 11, 46, rgb(q.col), q.k * (f.inBush ? 0.4 : 1), 0); }
    if (f.mech && f.mech.skin) { const g = SKINS.golem[f.mech.skin], b = Math.cos(f.aim) > 0 ? -1 : 1; if (g && g.gem) add(x + 12 * b, y, 30, 40, rgb(g.gem[2]), 0.55, 0); }
    if (fx.flashes.get(f.id) > 0) add(x, y + 3, 10, 34, [1, 0.86, 0.62], 1.1, 0);
  }
  for (const l of m.loot) if (l.item.k === 'weapon' && l.item.r >= 2) add(l.x, l.y + 1, 5, 24, rgb(RARITY[l.item.r].color), 0.55 + 0.15 * Math.sin(t * 3 + l.id), 0);
  if (extra) for (const e of extra) add(e.x, e.y, e.up, e.r, e.col, e.k, 0);
  if (all.length > MOST) { all.sort((a, b) => b.s - a.s); all.length = MOST; }
  L.n = all.length; all.forEach((a, i) => { L.pos.set([a.x, a.y, a.up, a.r], i * 4); L.col.set([a.col[0] * a.k, a.col[1] * a.k, a.col[2] * a.k, a.shade], i * 4); });
  return L;
}

// Footprints, for shadows: a picture of the ground seen from straight above, half size, with a margin so what's just off the screen
// still throws a shadow into it. Red: how tall what stands there is (times 4). Green: how far up a tree's crown begins. Blue: how tall the crown.
export const MARGIN = 72;
const OVALS = new Map();
export function drawFootprints(c, m, o, x0, y0, w, h, own) {
  const W = Math.ceil((w + MARGIN * 2) / 2), H = Math.ceil((h + MARGIN * 2) / 2); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext('2d'), map = m.map, TS = map.tile, n = map.n; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighten'; g.setTransform(0.5, 0, 0, 0.5, (MARGIN - x0) / 2, (MARGIN - y0) / 2);
  const tall = v => Math.min(255, v * 4), box = (x, y, bw, bh, up) => { g.fillStyle = `rgb(${tall(up)},0,0)`; g.fillRect(x, y, bw, bh); };
  // (each oval drawn once for its size, colour and place within a dot, to a quarter, then kept: some hundred of them fresh every picture took a tenth of all its time)
  const round = (x, y, rx, ry, col) => {
    const px = (x + MARGIN - x0) / 2, py = (y + MARGIN - y0) / 2, ix = Math.floor(px), iy = Math.floor(py), qx = Math.floor((px - ix) * 4), qy = Math.floor((py - iy) * 4), key = rx * 1e5 + ry * 1e3 + qx * 4 + qy; let k = OVALS.get(col); if (!k) OVALS.set(col, k = new Map()); let s = k.get(key);
    if (!s) { const w = Math.ceil(rx / 2) + 2, h = Math.ceil(ry / 2) + 2; s = document.createElement('canvas'); s.width = w * 2; s.height = h * 2; s.ox = w; s.oy = h; const c2 = s.getContext('2d'); c2.fillStyle = col; c2.beginPath(); c2.ellipse(w + qx / 4 + 0.125, h + qy / 4 + 0.125, rx / 2, ry / 2, 0, 0, 6.2832); c2.fill(); k.set(key, s); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(s, ix - s.ox, iy - s.oy); g.setTransform(0.5, 0, 0, 0.5, (MARGIN - x0) / 2, (MARGIN - y0) / 2);
  };
  const tx0 = Math.max(0, Math.floor((x0 - MARGIN) / TS)), tx1 = Math.min(n - 1, Math.floor((x0 + w + MARGIN) / TS)), ty0 = Math.max(0, Math.floor((y0 - MARGIN) / TS)), ty1 = Math.min(n - 1, Math.floor((y0 + h + MARGIN) / TS));
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const i = ty * n + tx, v = map.tiles[i], x = tx * TS, y = ty * TS;
    if (v === T.TREE) { const hh = h2(tx + map.seed, ty), cx = x + 8 + ((hh >> 8) % 7) - 3, bare = map.land === 'snow' && hh % 9 % 3 === 2; round(cx, y + 13, 3, 2.5, `rgb(${tall(22)},0,0)`); round(cx, y + 11, bare ? 7 : 12, bare ? 5 : 9, `rgb(0,${tall(bare ? 22 : 12)},${tall(bare ? 34 : 44)})`); }
    else if (v === T.ROCK) round(x + 8, y + 11, 8, 5, `rgb(${tall(11)},0,0)`);
    else if (v === T.WALL) box(x, y + 2, TS, TS - 3, 20);
    else if (v === T.BUSH) round(x + 8, y + 10, 7, 4, `rgb(${tall(8)},0,0)`);
    const k = map.sKind[i], b = k ? m.builds[i] : null; if (!b || b.kind === 'hearth') continue;
    if (isBuilding(b.kind)) box(b.tx * TS + 3, b.ty * TS + 12, TS * 2 - 6, TS * 2 - 14, b.kind === 'tower' ? 50 : b.kind === 'mortar' ? 16 : 30);
    else if (b.kind === 'door') { if (!m.fighters.some(f => f.alive && f.team === b.team && Math.abs(f.x - x - 8) < 14 && Math.abs(f.y - y - 8) < 14)) box(x + 1, y + 6, TS - 2, 6, 20); }      // (open: the light comes through)
    else { const j = (a, q) => { const z = map.sKind[q * n + a]; return z >= 1 && z <= 3; }, up = j(tx, ty - 1) || j(tx, ty + 1); box(up ? x + 4 : x, up ? y : y + 6, up ? 8 : TS, up ? TS : 7, 21); }
  }
  for (const c2 of m.chests) round(c2.x, c2.y + 1, 6, 3.5, `rgb(${tall(8)},0,0)`);
  for (const d of m.drops) if (d.state === 'crate') round(d.x, d.y + 1, 8, 5, `rgb(${tall(14)},0,0)`);
  const body = f => { if (o.viewer && f !== o.viewer && hiddenFrom(m, f, o.viewer)) return; const x = f === own ? lerp(f.px, f.x, o.alpha) : lerp(f.px ?? f.x, f.x, o.alpha), y = lerp(f.py ?? f.y, f.y, o.alpha); if (f.mech) round(x, y, 13, 7, `rgb(${tall(44)},0,0)`); else round(x, y, 4, 2.6, `rgb(${tall(17)},0,0)`); };
  for (const f of m.fighters) if (f.alive) body(f);
  for (const f of m.golems) body(f);
}
