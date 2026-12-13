// BUILDS THE MAP FROM A SEED. The same seed always makes the same map, so online the server only has to send the seed.
// The map is a square grid of tiles. Each tile has a type; the type says whether you can walk through it, shoot
// through it, or hide in it.

import { makeRng, hash } from './rng.js';
import { mapTiles } from './config.js';
import { lerp } from './util.js';

export const T = { GRASS: 0, MEADOW: 1, DIRT: 2, MARBLE: 3, BUSH: 4, WATER: 5, TREE: 6, ROCK: 7, WALL: 8, PEDESTAL: 9, FOREST: 10, SAND: 11, HORN: 12, RUBBLE: 13 };
// What each tile does. SOLID: you can't walk through. SHOT: stops arrows. HIDE: hides whoever stands in it.
export const F = { SOLID: 1, SHOT: 2, HIDE: 4 };
export const TILE_FLAGS = new Uint8Array(16);
TILE_FLAGS[T.WATER] = F.SOLID;
TILE_FLAGS[T.TREE] = F.SOLID | F.SHOT;
TILE_FLAGS[T.ROCK] = F.SOLID | F.SHOT;
TILE_FLAGS[T.WALL] = F.SOLID | F.SHOT;
TILE_FLAGS[T.HORN] = F.SOLID | F.SHOT;
TILE_FLAGS[T.BUSH] = F.HIDE;

// Smooth random hills, for deciding where forests, rocks and meadows go.
function vnoise(seed, x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const h = (a, b) => hash(seed, a, b) / 4294967296;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h(ix, iy), h(ix + 1, iy), sx), lerp(h(ix, iy + 1), h(ix + 1, iy + 1), sx), sy);
}
const fbm = (seed, x, y, s) => vnoise(seed, x / s, y / s) * 0.65 + vnoise(seed + 7, (x / s) * 2.1, (y / s) * 2.1) * 0.35;

export function generateMap(seed, cfg) {
  const n = mapTiles(cfg), TS = cfg.map.tile, P = cfg.match.players, R = makeRng(hash(seed, 77));
  const t = new Uint8Array(n * n).fill(T.GRASS);
  const inb = (x, y) => x >= 0 && y >= 0 && x < n && y < n;
  const get = (x, y) => (inb(x, y) ? t[y * n + x] : T.TREE);
  const set = (x, y, v) => { if (inb(x, y)) t[y * n + x] = v; };
  const solid = (x, y) => (TILE_FLAGS[get(x, y)] & F.SOLID) !== 0;
  const ct = Math.floor(n / 2);                                   // the centre tile
  const pedR = Math.max(6, (P * 2.0) / (2 * Math.PI));            // pedestal ring radius, in tiles
  const plazaR = pedR + 2.5, clearR = plazaR + 3;
  const dc = (x, y) => Math.hypot(x - ct, y - ct);

  // 1. Forests, rocks and meadows from the noise.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fN = fbm(seed + 1, x, y, 9), rN = fbm(seed + 2, x, y, 7), mN = fbm(seed + 3, x, y, 11);
    let v = T.GRASS;
    if (fN > 0.6) v = R() < 0.3 + (fN - 0.6) * 1.4 ? T.TREE : T.FOREST;
    else if (fN > 0.53 && R() < 0.07) v = T.TREE;
    else if (R() < 0.012) v = T.TREE;
    if (v !== T.TREE && ((rN > 0.7 && R() < 0.2) || R() < 0.004)) v = T.ROCK;
    if (v === T.GRASS && mN > 0.58) v = T.MEADOW;
    t[y * n + x] = v;
  }

  // 2. Ponds, with a sandy shore.
  const ponds = [];
  const pondCount = 1 + Math.floor(n / 45);
  for (let i = 0, tries = 0; i < pondCount && tries < 60; tries++) {
    const px = R.int(6, n - 7), py = R.int(6, n - 7), rx = R.range(2.5, 5), ry = R.range(2, 4);
    if (dc(px, py) < clearR + rx + 5) continue;
    if (ponds.some(p => Math.hypot(p.x - px, p.y - py) < p.rx + rx + 6)) continue;
    ponds.push({ x: px, y: py, rx, ry }); i++;
    for (let y = Math.floor(py - ry - 2); y <= py + ry + 2; y++) for (let x = Math.floor(px - rx - 2); x <= px + rx + 2; x++) {
      const e = ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2, wob = (vnoise(seed + 9, x * 0.7, y * 0.7) - 0.5) * 0.5;
      if (e + wob < 1) set(x, y, T.WATER);
      else if (e + wob < 1.7 && get(x, y) !== T.WATER) set(x, y, T.SAND);
    }
  }

  // 3. Bushes to hide in.
  const bushes = Math.round(n * n * cfg.map.bushPatchesPerTile);
  for (let i = 0; i < bushes; i++) {
    const bx = R.int(3, n - 4), by = R.int(3, n - 4), r = R.range(0.8, 2.2);
    if (dc(bx, by) < clearR + 1) continue;
    for (let y = Math.floor(by - r); y <= by + r; y++) for (let x = Math.floor(bx - r); x <= bx + r; x++) {
      if (Math.hypot(x - bx, y - by) > r + R() * 0.4) continue;
      const v = get(x, y);
      if (v === T.GRASS || v === T.MEADOW || v === T.FOREST) set(x, y, T.BUSH);
    }
  }

  // 4. Ruined buildings: broken walls around a rubble floor, a doorway or two, a chest inside.
  const ruins = [], chests = [];
  const ruinCount = Math.round(cfg.map.ruinsPerSqrtPlayer * Math.sqrt(P)) + 1;
  for (let i = 0, tries = 0; i < ruinCount && tries < 200; tries++) {
    const w = R.int(5, 8), h = R.int(5, 7), rx = R.int(4, n - w - 5), ry = R.int(4, n - h - 5);
    if (dc(rx + w / 2, ry + h / 2) < clearR + 5) continue;
    if (ruins.some(r => rx < r.x + r.w + 4 && rx + w + 4 > r.x && ry < r.y + r.h + 4 && ry + h + 4 > r.y)) continue;
    let wet = false;
    for (let y = ry - 1; y <= ry + h; y++) for (let x = rx - 1; x <= rx + w; x++) { const v = get(x, y); if (v === T.WATER || v === T.SAND) wet = true; }
    if (wet) continue;
    for (let y = ry - 1; y <= ry + h; y++) for (let x = rx - 1; x <= rx + w; x++) set(x, y, T.GRASS);
    for (let y = ry; y < ry + h; y++) for (let x = rx; x < rx + w; x++) {
      const edge = x === rx || y === ry || x === rx + w - 1 || y === ry + h - 1;
      const corner = (x === rx || x === rx + w - 1) && (y === ry || y === ry + h - 1);
      set(x, y, edge && (corner || R() > 0.16) ? T.WALL : T.RUBBLE);
    }
    // doorways: two gaps on different sides
    const sides = [0, 1, 2, 3].sort(() => R() - 0.5).slice(0, 2), doors = [];
    for (const s of sides) {
      const horiz = s < 2, len = horiz ? w : h, k = R.int(1, len - 3);
      for (let j = 0; j < 2; j++) {
        const x = horiz ? rx + k + j : s === 2 ? rx : rx + w - 1, y = horiz ? (s === 0 ? ry : ry + h - 1) : ry + k + j;
        set(x, y, T.RUBBLE);
      }
      doors.push(horiz ? { x: rx + k, y: s === 0 ? ry - 1 : ry + h } : { x: s === 2 ? rx - 1 : rx + w, y: ry + k });
    }
    const room = { x: rx, y: ry, w, h, doors };
    ruins.push(room); i++;
    chests.push({ tx: R.int(rx + 1, rx + w - 2), ty: R.int(ry + 1, ry + h - 2), kind: 'chest' });
    if (w * h >= 36 && R() < 0.5) chests.push({ tx: R.int(rx + 1, rx + w - 2), ty: R.int(ry + 1, ry + h - 2), kind: 'chest' });
  }

  // 5. Dirt paths from each ruin's door toward the middle.
  for (const r of ruins) {
    const d = r.doors[0];
    let x = d.x, y = d.y;
    for (let step = 0; step < n * 2; step++) {
      if (dc(x, y) < plazaR) break;
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1]]) {
        const v = get(x + ox, y + oy);
        if (v === T.TREE || v === T.ROCK || v === T.BUSH || v === T.GRASS || v === T.MEADOW || v === T.FOREST) set(x + ox, y + oy, T.DIRT);
      }
      const ax = ct - x, ay = ct - y, wob = (vnoise(seed + 11, x * 0.3, y * 0.3) - 0.5) * 2.2;
      const ang = Math.atan2(ay, ax) + wob;
      const nx = Math.round(x + Math.cos(ang)), ny = Math.round(y + Math.sin(ang));
      if (get(nx, ny) === T.WATER || get(nx, ny) === T.WALL) { x += Math.sign(ax); y += Math.sign(ay); } else { x = nx; y = ny; }
      if (get(x, y) === T.WATER || get(x, y) === T.WALL) break;
    }
  }

  // 6. The plaza: marble around the Cornucopia, and a clear meadow ring around that.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = dc(x, y);
    if (d <= plazaR) set(x, y, T.MARBLE);
    else if (d <= clearR) { const v = get(x, y); if (TILE_FLAGS[v] || v === T.SAND) set(x, y, d < clearR - 1 || R() < 0.6 ? T.GRASS : v === T.WATER ? T.GRASS : v); }
  }
  // The Cornucopia itself: a great bronze horn, its mouth to the south. Solid: it blocks walking and arrows.
  const horn = [];
  for (let y = ct - 1; y <= ct; y++) for (let x = ct - 1; x <= ct + 1; x++) { set(x, y, T.HORN); horn.push({ x, y }); }
  const bigCount = 3 + Math.floor(P / 8);
  for (let i = 0; i < bigCount; i++) {
    const a = Math.PI / 2 + (i - (bigCount - 1) / 2) * ((Math.PI * 2) / Math.max(bigCount, 5)) * 0.9;
    chests.push({ tx: Math.round(ct + Math.cos(a) * 2.6), ty: Math.round(ct - 0.5 + Math.sin(a) * 2.6), kind: 'big' });
  }

  // 7. The pedestals everyone starts on, evenly around the Cornucopia.
  const pedestals = [];
  for (let i = 0; i < P; i++) {
    const a = -Math.PI / 2 + (i / P) * Math.PI * 2;
    const x = (ct + 0.5 + Math.cos(a) * pedR) * TS, y = (ct + 0.5 + Math.sin(a) * pedR) * TS;
    pedestals.push({ x, y });
    set(Math.floor(x / TS), Math.floor(y / TS), T.PEDESTAL);
  }
  // Weapons lying between the pedestals and the horn: the rush at the start.
  const hornLoot = [];
  const lootCount = Math.round(P * cfg.map.hornLoot);
  for (let i = 0; i < lootCount; i++) {
    for (let k = 0; k < 20; k++) {
      const a = R() * Math.PI * 2, d = R.range(2.6, pedR - 1.2);
      const x = (ct + 0.5 + Math.cos(a) * d) * TS, y = (ct + Math.sin(a) * d) * TS;
      if (!solid(Math.floor(x / TS), Math.floor(y / TS))) { hornLoot.push({ x, y }); break; }
    }
  }

  // 8. The edge of the world: a wall of trees.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const e = Math.min(x, y, n - 1 - x, n - 1 - y);
    if (e < 2) set(x, y, T.TREE);
    else if (e === 2 && R() < 0.5 && get(x, y) !== T.MARBLE) set(x, y, T.TREE);
  }

  // 9. Anything walled off from the middle becomes forest, so nobody can be stuck where nobody can reach.
  const seen = new Uint8Array(n * n), stack = [ct * n + ct + n * 2];
  seen[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop(), x = i % n, y = (i - x) / n;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ox, ny = y + oy, j = ny * n + nx;
      if (inb(nx, ny) && !seen[j] && !solid(nx, ny)) { seen[j] = 1; stack.push(j); }
    }
  }
  for (let i = 0; i < n * n; i++) if (!seen[i] && !(TILE_FLAGS[t[i]] & F.SOLID)) t[i] = T.TREE;

  // 10. Chests around the map, tucked next to trees, rocks and walls where possible, never in a pile.
  const want = Math.round(P * cfg.map.chestsPerPlayer + cfg.map.extraChests);
  const placed = chests.filter(c => c.kind === 'chest').length;
  const far = (x, y, d) => chests.every(c => Math.hypot(c.tx - x, c.ty - y) >= d);
  for (let i = placed, tries = 0; i < want && tries < want * 80; tries++) {
    const x = R.int(3, n - 4), y = R.int(3, n - 4), v = get(x, y);
    if (TILE_FLAGS[v] & F.SOLID || v === T.MARBLE || v === T.PEDESTAL || !seen[y * n + x]) continue;
    if (dc(x, y) < clearR + 1 || !far(x, y, 6)) continue;
    const tucked = solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1);
    if (!tucked && R() < 0.65) continue;
    chests.push({ tx: x, ty: y, kind: 'chest' }); i++;
  }
  for (const c of chests) { if (solid(c.tx, c.ty)) set(c.tx, c.ty, T.RUBBLE); c.x = (c.tx + 0.5) * TS; c.y = (c.ty + 0.5) * TS; }

  return {
    seed, n, tile: TS, w: n * TS, h: n * TS, tiles: t, cx: (ct + 0.5) * TS, cy: ct * TS + TS / 2,
    pedR: pedR * TS, plazaR: plazaR * TS, horn, pedestals, hornLoot, chests, ruins, ponds,
  };
}
