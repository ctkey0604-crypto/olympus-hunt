// BUILDS THE MAP FROM A SEED. The same seed always makes the same map, so online the server only has to send the seed.
// A square grid of tiles. Each team's fort sits in a wide open meadow (room to build) around the edge; roads lead to
// the Agora, a ruined marketplace in the middle with the best loot; ruins sit between the forts; forests grow in groves.

import { makeRng, hash } from './rng.js';
import { mapTiles } from './config.js';
import { lerp } from './util.js';
import { PIECES } from './data.js';

export const T = { GRASS: 0, MEADOW: 1, DIRT: 2, MARBLE: 3, BUSH: 4, WATER: 5, TREE: 6, ROCK: 7, WALL: 8, FLOOR: 9, FOREST: 10, SAND: 11, RUBBLE: 13, STUMP: 12, PEBBLES: 14 };   // STUMP and PEBBLES: what a felled tree and a broken rock leave
// What each tile does. SOLID: you can't walk through. SHOT: stops arrows. HIDE: hides whoever stands in it.
export const F = { SOLID: 1, SHOT: 2, HIDE: 4 };
export const TILE_FLAGS = new Uint8Array(16);
TILE_FLAGS[T.WATER] = F.SOLID;
TILE_FLAGS[T.TREE] = F.SOLID | F.SHOT;
TILE_FLAGS[T.ROCK] = F.SOLID | F.SHOT;
TILE_FLAGS[T.WALL] = F.SOLID | F.SHOT;
TILE_FLAGS[T.BUSH] = F.HIDE;

function vnoise(seed, x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const h = (a, b) => hash(seed, a, b) / 4294967296;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h(ix, iy), h(ix + 1, iy), sx), lerp(h(ix, iy + 1), h(ix + 1, iy + 1), sx), sy);
}
const fbm = (seed, x, y, s) => vnoise(seed, x / s, y / s) * 0.65 + vnoise(seed + 7, (x / s) * 2.1, (y / s) * 2.1) * 0.35;

// Where the forts go: evenly round the middle (corners when there are four).
export function fortAngles(teams) {
  if (teams === 4) return [-0.75, -0.25, 0.25, 0.75].map(k => k * Math.PI);
  if (teams === 2) return [-Math.PI / 2, Math.PI / 2];
  return Array.from({ length: teams }, (_, i) => -Math.PI / 2 + (i / teams) * Math.PI * 2);
}

export const LANDS = ['green', 'snow', 'desert'];
export function generateMap(seed, cfg) {
  const n = mapTiles(cfg), TS = cfg.map.tile, R = makeRng(hash(seed, 77)), teams = cfg.match.teams;
  const t = new Uint8Array(n * n).fill(T.GRASS);
  const inb = (x, y) => x >= 0 && y >= 0 && x < n && y < n;
  const get = (x, y) => (inb(x, y) ? t[y * n + x] : T.TREE);
  const set = (x, y, v) => { if (inb(x, y)) t[y * n + x] = v; };
  const solid = (x, y) => (TILE_FLAGS[get(x, y)] & F.SOLID) !== 0;
  const ct = Math.floor(n / 2), half = n / 2;
  const dc = (x, y) => Math.hypot(x - ct, y - ct);
  const AGORA = 7, CLEAR = cfg.map.fortClear;

  // The land: green, snow or desert (the same rules and the same ways round; in the snow a pond is frozen, all but a hole in the middle, so you can walk and build on
  // its ice, which is the SAND tile: a page from before there was snow gets the tiles from the server and draws sand there).
  const land = LANDS.includes(cfg.map.land) ? cfg.map.land : LANDS[hash(seed, 4242) % LANDS.length], open = land === 'snow' ? 0.22 : 1, shore = land === 'snow' ? 1.35 : 1.6;

  // 1. The forts' places, first, so nothing else lands on them.
  const forts = fortAngles(teams).map((a, team) => {
    const d = half * cfg.map.fortDistance;
    return { team, a, tx: Math.round(ct + Math.cos(a) * d), ty: Math.round(ct + Math.sin(a) * d) };
  });
  const nearFort = (x, y, pad = 0) => forts.some(f => Math.hypot(x - f.tx, y - f.ty) < CLEAR + pad);

  // 2. Groves of trees, a few rock outcrops, meadows. Kept sparse so the ground reads clearly.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fN = fbm(seed + 1, x, y, 10), rN = fbm(seed + 2, x, y, 8), mN = fbm(seed + 3, x, y, 12);
    let v = T.GRASS;
    if (fN > 0.64) v = R() < 0.42 + (fN - 0.64) * 1.6 ? T.TREE : T.FOREST;
    else if (fN > 0.58) v = R() < 0.06 ? T.TREE : T.FOREST;
    else if (R() < 0.0025) v = T.TREE;
    if (v !== T.TREE && ((rN > 0.74 && R() < 0.22) || R() < 0.0012)) v = T.ROCK;
    if (v === T.GRASS && mN > 0.6) v = T.MEADOW;
    t[y * n + x] = v;
  }

  // 3. Ponds with a sandy shore, away from the forts and the middle.
  const ponds = [];
  const pondCount = 2 + Math.floor(n / 80);
  for (let i = 0, tries = 0; i < pondCount && tries < 80; tries++) {
    const px = R.int(8, n - 9), py = R.int(8, n - 9), rx = R.range(3, 6), ry = R.range(2.5, 4.5);
    if (dc(px, py) < AGORA + rx + 8 || nearFort(px, py, rx + 4)) continue;
    if (ponds.some(p => Math.hypot(p.x - px, p.y - py) < p.rx + rx + 8)) continue;
    ponds.push({ x: px, y: py, rx, ry }); i++;
    for (let y = Math.floor(py - ry - 2); y <= py + ry + 2; y++) for (let x = Math.floor(px - rx - 2); x <= px + rx + 2; x++) {
      const e = ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2, wob = (vnoise(seed + 9, x * 0.7, y * 0.7) - 0.5) * 0.5;
      if (e + wob < open) set(x, y, T.WATER);
      else if (e + wob < shore && get(x, y) !== T.WATER) set(x, y, T.SAND);
    }
  }

  // 4. Bushes to hide in, mostly at the edges of the woods.
  for (let i = 0, want = Math.round(n * n * 0.0035); i < want; i++) {
    const bx = R.int(4, n - 5), by = R.int(4, n - 5);
    if (dc(bx, by) < AGORA + 2 || nearFort(bx, by, 1) || fbm(seed + 1, bx, by, 10) < 0.5) continue;
    const r = R.range(0.8, 2);
    for (let y = Math.floor(by - r); y <= by + r; y++) for (let x = Math.floor(bx - r); x <= bx + r; x++) {
      if (Math.hypot(x - bx, y - by) > r + R() * 0.4) continue;
      const v = get(x, y);
      if (v === T.GRASS || v === T.MEADOW || v === T.FOREST) set(x, y, T.BUSH);
    }
  }

  // 5. Ruined buildings with a chest inside: one between every two forts, plus a few more.
  const ruins = [], chests = [];
  const spots = forts.map((f, i) => f.a + Math.PI / teams);
  const ruinCount = teams + cfg.map.ruins;
  for (let i = 0, tries = 0; i < ruinCount && tries < 300; tries++) {
    const w = R.int(5, 8), h = R.int(5, 7);
    let rx, ry;
    if (i < spots.length) { const d = half * R.range(0.45, 0.6); rx = Math.round(ct + Math.cos(spots[i]) * d - w / 2); ry = Math.round(ct + Math.sin(spots[i]) * d - h / 2); }
    else { rx = R.int(6, n - w - 7); ry = R.int(6, n - h - 7); }
    if (dc(rx + w / 2, ry + h / 2) < AGORA + 8 || nearFort(rx + w / 2, ry + h / 2, 6)) { if (i < spots.length) spots[i] += R.range(-0.3, 0.3); continue; }
    if (ruins.some(r => rx < r.x + r.w + 5 && rx + w + 5 > r.x && ry < r.y + r.h + 5 && ry + h + 5 > r.y)) continue;
    let wet = false;
    for (let y = ry - 1; y <= ry + h; y++) for (let x = rx - 1; x <= rx + w; x++) { const v = get(x, y); if (v === T.WATER || v === T.SAND) wet = true; }
    if (wet) continue;
    for (let y = ry - 1; y <= ry + h; y++) for (let x = rx - 1; x <= rx + w; x++) set(x, y, T.GRASS);
    for (let y = ry; y < ry + h; y++) for (let x = rx; x < rx + w; x++) {
      const edge = x === rx || y === ry || x === rx + w - 1 || y === ry + h - 1;
      const corner = (x === rx || x === rx + w - 1) && (y === ry || y === ry + h - 1);
      set(x, y, edge && (corner || R() > 0.18) ? T.WALL : T.RUBBLE);
    }
    const sides = [0, 1, 2, 3].sort(() => R() - 0.5).slice(0, 2);
    for (const s of sides) {
      const horiz = s < 2, len = horiz ? w : h, k = R.int(1, len - 3);
      for (let j = 0; j < 2; j++) set(horiz ? rx + k + j : s === 2 ? rx : rx + w - 1, horiz ? (s === 0 ? ry : ry + h - 1) : ry + k + j, T.RUBBLE);
    }
    ruins.push({ x: rx, y: ry, w, h }); i++;
    chests.push({ tx: R.int(rx + 1, rx + w - 2), ty: R.int(ry + 1, ry + h - 2), kind: 'chest' });
    if (w * h >= 36) chests.push({ tx: R.int(rx + 1, rx + w - 2), ty: R.int(ry + 1, ry + h - 2), kind: 'chest' });
  }

  // 6. The Agora: a marble square in the middle with broken columns for cover and the golden chests.
  for (let y = ct - AGORA - 2; y <= ct + AGORA + 2; y++) for (let x = ct - AGORA - 2; x <= ct + AGORA + 2; x++) {
    const d = dc(x, y);
    if (d <= AGORA) set(x, y, T.MARBLE);
    else if (d <= AGORA + 2 && TILE_FLAGS[get(x, y)]) set(x, y, T.GRASS);
  }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; set(Math.round(ct + Math.cos(a) * 4.6), Math.round(ct + Math.sin(a) * 4.6), T.WALL); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 1.05; chests.push({ tx: Math.round(ct + Math.cos(a) * 2), ty: Math.round(ct + Math.sin(a) * 2), kind: 'big' }); }

  // 7. Roads from each fort's gate to the Agora.
  for (const f of forts) {
    let x = f.tx, y = f.ty;
    for (let step = 0; step < n * 2 && dc(x, y) > AGORA; step++) {
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1]]) {
        const v = get(x + ox, y + oy);
        if (v !== T.WATER && v !== T.WALL && v !== T.MARBLE) set(x + ox, y + oy, T.DIRT);
      }
      const wob = (vnoise(seed + 11 + f.team, x * 0.25, y * 0.25) - 0.5) * 1.6;
      const a = Math.atan2(ct - y, ct - x) + wob;
      const nx = Math.round(x + Math.cos(a)), ny = Math.round(y + Math.sin(a));
      if (get(nx, ny) === T.WATER || get(nx, ny) === T.WALL) { x += Math.sign(ct - x); y += Math.sign(ct - y); } else { x = nx; y = ny; }
    }
  }

  // 8. The forts: an open meadow all round (room to build), grass inside. Only four corner posts stand at the start;
  //    the team builds the rest, any shape it likes.
  for (const f of forts) {
    for (let y = f.ty - CLEAR - 1; y <= f.ty + CLEAR + 1; y++) for (let x = f.tx - CLEAR - 1; x <= f.tx + CLEAR + 1; x++) {
      const d = Math.hypot(x - f.tx, y - f.ty);
      if (d > CLEAR + 0.5) continue;
      const v = get(x, y);
      if (v !== T.DIRT) set(x, y, d < CLEAR - 1 || R() < 0.7 ? (fbm(seed + 3, x, y, 12) > 0.6 ? T.MEADOW : T.GRASS) : (TILE_FLAGS[v] || v === T.SAND ? T.GRASS : v));
    }
    // No floor: inside the walls is plain grass (the road stops at the gate).
    for (let y = f.ty - 4; y <= f.ty + 4; y++) for (let x = f.tx - 4; x <= f.tx + 4; x++) set(x, y, fbm(seed + 3, x, y, 12) > 0.6 ? T.MEADOW : T.GRASS);
    const dx = ct - f.tx, dy = ct - f.ty;                         // the front faces the middle
    const gate = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx) * 4, 0] : [0, Math.sign(dy) * 4];
    f.posts = [[-4, -4], [4, -4], [-4, 4], [4, 4]].map(([ox, oy]) => ({ tx: f.tx + ox, ty: f.ty + oy }));   // all that stands at the start
    f.gate = { tx: f.tx + gate[0], ty: f.ty + gate[1] };
    f.spawns = [];
    for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) if (Math.max(Math.abs(ox), Math.abs(oy)) === 2) f.spawns.push({ x: (f.tx + ox + 0.5) * TS, y: (f.ty + oy + 0.5) * TS });
    // The fallback camp, out behind the fort, for when the Hearth is out.
    const ax = Math.cos(f.a), ay = Math.sin(f.a);
    let cx = Math.round(f.tx + ax * 9), cy = Math.round(f.ty + ay * 9);
    cx = Math.max(5, Math.min(n - 6, cx)); cy = Math.max(5, Math.min(n - 6, cy));
    for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) set(x, y, T.DIRT);
    f.camp = { tx: cx, ty: cy, x: (cx + 0.5) * TS, y: (cy + 0.5) * TS };
    f.x = (f.tx + 0.5) * TS; f.y = (f.ty + 0.5) * TS;
  }

  // 9. The edge of the world: a wall of trees.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const e = Math.min(x, y, n - 1 - x, n - 1 - y);
    if (e < 2) set(x, y, T.TREE);
    else if (e === 2 && R() < 0.5 && !nearFort(x, y)) set(x, y, T.TREE);
  }

  // 10. Anything cut off from the middle becomes forest, so nobody can be stuck where nobody can reach.
  const seen = new Uint8Array(n * n), stack = [ct * n + ct];
  seen[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop(), x = i % n, y = (i - x) / n;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ox, ny = y + oy, j = ny * n + nx;
      if (inb(nx, ny) && !seen[j] && !solid(nx, ny)) { seen[j] = 1; stack.push(j); }
    }
  }
  for (let i = 0; i < n * n; i++) if (!seen[i] && !(TILE_FLAGS[t[i]] & F.SOLID)) t[i] = T.TREE;

  // 11. Chests out in the world (not in the forts: loot means leaving home), tucked by trees and rocks where possible.
  const players = cfg.match.teams * cfg.match.teamSize;
  const want = Math.round(players * cfg.map.chestsPerPlayer + cfg.map.extraChests);
  const far = (x, y, d) => chests.every(c => Math.hypot(c.tx - x, c.ty - y) >= d);
  // Fair shares: each team's side of the map (whichever fort is nearest) gets the same number of chests.
  const side = (x, y) => { let b = 0, bd = Infinity; forts.forEach((f, k) => { const d = Math.hypot(f.tx - x, f.ty - y); if (d < bd) { bd = d; b = k; } }); return b; };
  const share = Math.ceil(want / forts.length), perSide = forts.map(() => 0);
  for (let i = chests.filter(c => c.kind === 'chest').length, tries = 0; i < want && tries < want * 200; tries++) {
    const x = R.int(4, n - 5), y = R.int(4, n - 5), v = get(x, y);
    if (TILE_FLAGS[v] & F.SOLID || v === T.MARBLE || v === T.FLOOR || !seen[y * n + x]) continue;
    if (dc(x, y) < AGORA + 2 || nearFort(x, y, 2) || !far(x, y, 7)) continue;
    const sd = side(x, y);
    if (perSide[sd] >= share) continue;
    const tucked = solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1);
    if (!tucked && R() < 0.6) continue;
    if ((solid(x + 1, y) && solid(x - 1, y)) || (solid(x, y + 1) && solid(x, y - 1))) continue;   // never in a one-tile gap (a chest is solid: it would close it)
    chests.push({ tx: x, ty: y, kind: 'chest' }); i++; perSide[sd]++;
  }
  const prop = new Uint8Array(n * n);                  // tiles with a chest on them, or a landed supply crate (a small solid box: physics.js)
  for (const c of chests) { if (solid(c.tx, c.ty)) set(c.tx, c.ty, T.RUBBLE); c.x = (c.tx + 0.5) * TS; c.y = (c.ty + 0.5) * TS; prop[c.ty * n + c.tx] = 1; }

  return {
    seed, land, n, tile: TS, w: n * TS, h: n * TS, tiles: t, cx: (ct + 0.5) * TS, cy: (ct + 0.5) * TS, agoraR: AGORA * TS,
    forts, chests, ruins, ponds,
    // Pieces built on the map (walls, doors, Hearths): which kind and whose, tile by tile. The match keeps the pieces
    // themselves; these two arrays are a quick lookup for moving and shooting.
    sKind: new Uint8Array(n * n), sTeam: new Int8Array(n * n).fill(-1),
    worn: new Uint16Array(n * n),        // how much wood or stone each tree or rock has given (it goes at cfg.gather.tree/rock)
    prop,
  };
}
export { PIECES };
