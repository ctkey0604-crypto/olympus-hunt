// MOVING AND BUMPING. Fighters are circles; the map is a grid of square tiles, and built pieces sit on tiles too.
// A fighter moves, and if it ends up overlapping something solid it is pushed back out the shortest way.
// "team" matters for built pieces: your own doors let you through, your own arrow slits let your arrows through.

import { TILE_FLAGS, F, T } from './map.js';

export const S = { NONE: 0, WALL: 1, STONE: 2, DOOR: 3, SLIT: 4, HEARTH: 5 };

export const tileAt = (map, tx, ty) => (tx < 0 || ty < 0 || tx >= map.n || ty >= map.n ? T.TREE : map.tiles[ty * map.n + tx]);
export const flagsAtTile = (map, tx, ty) => TILE_FLAGS[tileAt(map, tx, ty)];
export const flagsAt = (map, x, y) => flagsAtTile(map, Math.floor(x / map.tile), Math.floor(y / map.tile));

// Can someone of this team walk into this tile? (no team = blocked by every door)
export function blocksMove(map, tx, ty, team = -1) {
  if (tx < 0 || ty < 0 || tx >= map.n || ty >= map.n) return true;
  const i = ty * map.n + tx;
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
  return k !== 0 && !(k === S.SLIT && map.sTeam[i] === team);
}
export const solidAt = (map, x, y, team) => blocksMove(map, Math.floor(x / map.tile), Math.floor(y / map.tile), team);
export const walkableTile = (map, tx, ty, team) => !blocksMove(map, tx, ty, team);

function pushOut(map, e, r, team) {
  const TS = map.tile;
  const x0 = Math.floor((e.x - r) / TS), x1 = Math.floor((e.x + r) / TS), y0 = Math.floor((e.y - r) / TS), y1 = Math.floor((e.y + r) / TS);
  let hit = false;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!blocksMove(map, tx, ty, team)) continue;
    const rx = tx * TS, ry = ty * TS;
    const cx = e.x < rx ? rx : e.x > rx + TS ? rx + TS : e.x, cy = e.y < ry ? ry : e.y > ry + TS ? ry + TS : e.y;
    const dx = e.x - cx, dy = e.y - cy, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) continue;
    hit = true;
    if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; e.x += dx * k; e.y += dy * k; }
    else {                                    // the centre is inside the tile: out through the nearest side
      const l = e.x - rx, rr = rx + TS - e.x, u = e.y - ry, b = ry + TS - e.y, m = Math.min(l, rr, u, b);
      if (m === l) e.x = rx - r; else if (m === rr) e.x = rx + TS + r; else if (m === u) e.y = ry - r; else e.y = ry + TS + r;
    }
  }
  return hit;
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
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    if (solidAt(map, x - r, y - r, team) || solidAt(map, x + r, y - r, team) || solidAt(map, x - r, y + r, team) || solidAt(map, x + r, y + r, team)) return false;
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
