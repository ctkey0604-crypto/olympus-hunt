// MOVING AND BUMPING. Fighters are circles; the map is a grid of square tiles, and built pieces sit on tiles too.
// A fighter moves, and if it ends up overlapping something solid it is pushed back out the shortest way.
// "team" matters for built pieces: your own doors let you through.

import { TILE_FLAGS, F, T } from './map.js';

export const S = { NONE: 0, WALL: 1, STONE: 2, DOOR: 3, HEARTH: 5 };   // 6-10: the 2x2 buildings

// Who's walking, for everything below that asks for a team: the team, or for someone driving a Golem, the team + BIG.
const BIG = 100;
export const legs = f => (f.mech ? BIG + f.team : f.team);
// Everyone standing about who can be hit or bumped into: the fighters, and the Golems nobody is in (mech.js).
export const bodies = m => (m.golems && m.golems.length ? m.fighters.concat(m.golems) : m.fighters);

export const tileAt = (map, tx, ty) => (tx < 0 || ty < 0 || tx >= map.n || ty >= map.n ? T.TREE : map.tiles[ty * map.n + tx]);
export const flagsAtTile = (map, tx, ty) => TILE_FLAGS[tileAt(map, tx, ty)];
export const flagsAt = (map, x, y) => flagsAtTile(map, Math.floor(x / map.tile), Math.floor(y / map.tile));

// Can someone of this team walk into this tile? (no team = blocked by every door)
export function blocksMove(map, tx, ty, team = -1) {
  if (tx < 0 || ty < 0 || tx >= map.n || ty >= map.n) return true;
  const i = ty * map.n + tx;
  if (team >= BIG) {                                      // a Golem: trees and rocks go down under it, and it steps over its own team's walls
    const v = map.tiles[i], k = map.sKind[i];
    if (TILE_FLAGS[v] & F.SOLID && !((v === T.TREE || v === T.ROCK) && Math.min(tx, ty, map.n - 1 - tx, map.n - 1 - ty) >= 2)) return true;
    return k !== 0 && !(k <= S.DOOR && map.sTeam[i] === team - BIG);
  }
  if (TILE_FLAGS[map.tiles[i]] & F.SOLID) return true;
  const k = map.sKind[i];
  return k !== 0 && !(k === S.DOOR && map.sTeam[i] === team);
}
// Does this tile stop this team's arrows and swings?
export function blocksShot(map, tx, ty, team = -1) {
  if (tx < 0 || ty < 0 || tx >= map.n || ty >= map.n) return true;
  const i = ty * map.n + tx;
  if (TILE_FLAGS[map.tiles[i]] & F.SHOT) return true;
  const k = map.sKind[i];
  return k !== 0;
}
export const solidAt = (map, x, y, team) => blocksMove(map, Math.floor(x / map.tile), Math.floor(y / map.tile), team);
export const walkableTile = (map, tx, ty, team) => !blocksMove(map, tx, ty, team);

// A chest (or a supply crate that has landed) is a small solid box on its tile (its footprint on the ground, the lower part of the picture): the box's
// left, top, right and bottom, measured from the tile's top-left corner.
export const PROP_BOX = [2, 6, 14, 11];
export const propAt = (map, tx, ty) => !!(map.prop && tx >= 0 && ty >= 0 && tx < map.n && ty < map.n && map.prop[ty * map.n + tx]);
// Pushes a circle out of the box (bx0, by0)-(bx1, by1) the shortest way. True if they overlapped.
function pushOutBox(e, r, bx0, by0, bx1, by1) {
  const cx = e.x < bx0 ? bx0 : e.x > bx1 ? bx1 : e.x, cy = e.y < by0 ? by0 : e.y > by1 ? by1 : e.y;
  const dx = e.x - cx, dy = e.y - cy, d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return false;
  if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; e.x += dx * k; e.y += dy * k; }
  else {                                      // the centre is inside the box: out through the nearest side
    const l = e.x - bx0, rr = bx1 - e.x, u = e.y - by0, b = by1 - e.y, m = Math.min(l, rr, u, b);
    if (m === l) e.x = bx0 - r; else if (m === rr) e.x = bx1 + r; else if (m === u) e.y = by0 - r; else e.y = by1 + r;
  }
  return true;
}
function pushOut(map, e, r, team) {
  const TS = map.tile;
  const x0 = Math.floor((e.x - r) / TS), x1 = Math.floor((e.x + r) / TS), y0 = Math.floor((e.y - r) / TS), y1 = Math.floor((e.y + r) / TS);
  let hit = false;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const rx = tx * TS, ry = ty * TS;
    if (blocksMove(map, tx, ty, team)) { if (pushOutBox(e, r, rx, ry, rx + TS, ry + TS)) hit = true; }
    else if (propAt(map, tx, ty) && pushOutBox(e, r, rx + PROP_BOX[0], ry + PROP_BOX[1], rx + PROP_BOX[2], ry + PROP_BOX[3])) hit = true;
  }
  return hit;
}
// Moves a point (e.x, e.y) out of any chest it's within r of: the nearest spot a fighter of radius r can stand.
export function clearOfProps(map, e, r) {
  const TS = map.tile, x0 = Math.floor((e.x - r) / TS), x1 = Math.floor((e.x + r) / TS), y0 = Math.floor((e.y - r) / TS), y1 = Math.floor((e.y + r) / TS);
  let hit = false;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++)
    if (propAt(map, tx, ty) && pushOutBox(e, r, tx * TS + PROP_BOX[0], ty * TS + PROP_BOX[1], tx * TS + PROP_BOX[2], ty * TS + PROP_BOX[3])) hit = true;
  return hit;
}
// Does a circle at (x, y) touch a chest? (skip: a tile index to leave out, e.g. the chest you're walking to)
function propHit(map, x, y, r, skip = -1) {
  const TS = map.tile, x0 = Math.floor((x - r) / TS), x1 = Math.floor((x + r) / TS), y0 = Math.floor((y - r) / TS), y1 = Math.floor((y + r) / TS);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!propAt(map, tx, ty) || ty * map.n + tx === skip) continue;
    const bx0 = tx * TS + PROP_BOX[0], by0 = ty * TS + PROP_BOX[1], bx1 = tx * TS + PROP_BOX[2], by1 = ty * TS + PROP_BOX[3];
    const cx = x < bx0 ? bx0 : x > bx1 ? bx1 : x, cy = y < by0 ? by0 : y > by1 ? by1 : y;
    if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return true;
  }
  return false;
}
// Moves e by (dx, dy), sliding along walls. Big moves are split so nothing tunnels through a tile.
export function moveCircle(map, e, dx, dy, r, team) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (r * 0.9)));
  let hit = false;
  for (let i = 0; i < steps; i++) {
    e.x += dx / steps; if (pushOut(map, e, r, team)) hit = true;
    e.y += dy / steps; if (pushOut(map, e, r, team)) hit = true;
  }
  return hit;
}

// Walks the tiles a straight line crosses. Returns the first tile that stops this team's shots, or null.
export function firstBlock(map, x0, y0, x1, y1, team) {
  const TS = map.tile;
  let tx = Math.floor(x0 / TS), ty = Math.floor(y0 / TS);
  const ex = Math.floor(x1 / TS), ey = Math.floor(y1 / TS);
  const dx = x1 - x0, dy = y1 - y0, sx = Math.sign(dx), sy = Math.sign(dy);
  const tdx = dx ? Math.abs(TS / dx) : Infinity, tdy = dy ? Math.abs(TS / dy) : Infinity;
  let tmx = dx ? (sx > 0 ? (tx + 1) * TS - x0 : x0 - tx * TS) / Math.abs(dx) : Infinity;
  let tmy = dy ? (sy > 0 ? (ty + 1) * TS - y0 : y0 - ty * TS) / Math.abs(dy) : Infinity;
  for (let i = 0; i < 400; i++) {
    if (blocksShot(map, tx, ty, team)) return { tx, ty };
    if (tx === ex && ty === ey) return null;
    if (tmx < tmy) { tmx += tdx; tx += sx; } else { tmy += tdy; ty += sy; }
  }
  return null;
}
export const lineClear = (map, x0, y0, x1, y1, team) => !firstBlock(map, x0, y0, x1, y1, team);

// Can a circle of radius r travel the straight line from a to b without touching anything solid? (for bot routes)
export function pathClear(map, x0, y0, x1, y1, r, team) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / 5));
  const skip = Math.floor(y1 / map.tile) * map.n + Math.floor(x1 / map.tile);   // a chest at the end of the line is where you're going
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    if (solidAt(map, x - r, y - r, team) || solidAt(map, x + r, y - r, team) || solidAt(map, x - r, y + r, team) || solidAt(map, x + r, y + r, team)) return false;
    if (propHit(map, x, y, r, skip)) return false;
  }
  return true;
}

// The nearest spot to (x, y) where a fighter of this team can stand.
export function nearestOpen(map, x, y, team) {
  const TS = map.tile, tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  if (walkableTile(map, tx, ty, team)) return { x, y };
  for (let r = 1; r < 14; r++) for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
    if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
    if (walkableTile(map, tx + ox, ty + oy, team)) return { x: (tx + ox + 0.5) * TS, y: (ty + oy + 0.5) * TS };
  }
  return { x: map.cx, y: map.cy + TS * 2 };
}
