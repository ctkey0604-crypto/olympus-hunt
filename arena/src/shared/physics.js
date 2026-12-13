// MOVING AND BUMPING. Fighters are circles; the map is a grid of square tiles. A fighter moves, and if it ends up
// overlapping a solid tile it is pushed back out along the shortest way.

import { TILE_FLAGS, F, T } from './map.js';

export const tileAt = (map, tx, ty) => (tx < 0 || ty < 0 || tx >= map.n || ty >= map.n ? T.TREE : map.tiles[ty * map.n + tx]);
export const flagsAtTile = (map, tx, ty) => TILE_FLAGS[tileAt(map, tx, ty)];
export const flagsAt = (map, x, y) => flagsAtTile(map, Math.floor(x / map.tile), Math.floor(y / map.tile));
export const solidAt = (map, x, y) => (flagsAt(map, x, y) & F.SOLID) !== 0;
export const walkableTile = (map, tx, ty) => (flagsAtTile(map, tx, ty) & F.SOLID) === 0;

// Pushes a circle (e.x, e.y, radius r) out of any solid tile it overlaps.
function pushOut(map, e, r) {
  const TS = map.tile;
  const x0 = Math.floor((e.x - r) / TS), x1 = Math.floor((e.x + r) / TS), y0 = Math.floor((e.y - r) / TS), y1 = Math.floor((e.y + r) / TS);
  let hit = false;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!(flagsAtTile(map, tx, ty) & F.SOLID)) continue;
    const rx = tx * TS, ry = ty * TS;
    const cx = e.x < rx ? rx : e.x > rx + TS ? rx + TS : e.x, cy = e.y < ry ? ry : e.y > ry + TS ? ry + TS : e.y;
    let dx = e.x - cx, dy = e.y - cy, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) continue;
    hit = true;
    if (d2 > 1e-6) {
      const d = Math.sqrt(d2), k = (r - d) / d;
      e.x += dx * k; e.y += dy * k;
    } else {                                    // the centre is inside the tile: out through the nearest side
      const l = e.x - rx, rr = rx + TS - e.x, u = e.y - ry, b = ry + TS - e.y, m = Math.min(l, rr, u, b);
      if (m === l) e.x = rx - r; else if (m === rr) e.x = rx + TS + r; else if (m === u) e.y = ry - r; else e.y = ry + TS + r;
    }
  }
  return hit;
}

// Moves e by (dx, dy), sliding along walls. Big moves are split so nothing tunnels through a tile.
export function moveCircle(map, e, dx, dy, r) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (r * 0.9)));
  let hit = false;
  for (let i = 0; i < steps; i++) {
    e.x += dx / steps; if (pushOut(map, e, r)) hit = true;
    e.y += dy / steps; if (pushOut(map, e, r)) hit = true;
  }
  return hit;
}

// Walks the tiles a straight line crosses. Returns true if none of them has any of `mask`'s flags.
export function lineClear(map, x0, y0, x1, y1, mask = F.SHOT) {
  const TS = map.tile;
  let tx = Math.floor(x0 / TS), ty = Math.floor(y0 / TS);
  const ex = Math.floor(x1 / TS), ey = Math.floor(y1 / TS);
  const dx = x1 - x0, dy = y1 - y0, sx = Math.sign(dx), sy = Math.sign(dy);
  const tdx = dx ? Math.abs(TS / dx) : Infinity, tdy = dy ? Math.abs(TS / dy) : Infinity;
  let tmx = dx ? ((sx > 0 ? (tx + 1) * TS - x0 : x0 - tx * TS) / Math.abs(dx)) : Infinity;
  let tmy = dy ? ((sy > 0 ? (ty + 1) * TS - y0 : y0 - ty * TS) / Math.abs(dy)) : Infinity;
  for (let i = 0; i < 400; i++) {
    if (flagsAtTile(map, tx, ty) & mask) return false;
    if (tx === ex && ty === ey) return true;
    if (tmx < tmy) { tmx += tdx; tx += sx; } else { tmy += tdy; ty += sy; }
  }
  return true;
}

// Can a circle of radius r travel the straight line from a to b without touching a solid tile? (for bot routes)
export function pathClear(map, x0, y0, x1, y1, r) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / 5));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    if (solidAt(map, x - r, y - r) || solidAt(map, x + r, y - r) || solidAt(map, x - r, y + r) || solidAt(map, x + r, y + r)) return false;
  }
  return true;
}

// The nearest spot to (x, y) where a fighter can stand.
export function nearestOpen(map, x, y) {
  const TS = map.tile, tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  if (walkableTile(map, tx, ty)) return { x, y };
  for (let r = 1; r < 12; r++) for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
    if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
    if (walkableTile(map, tx + ox, ty + oy)) return { x: (tx + ox + 0.5) * TS, y: (ty + oy + 0.5) * TS };
  }
  return { x: map.cx, y: map.cy + TS * 2 };
}
