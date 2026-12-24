// ROUTE-FINDING for bots (the classic "A*" search over the tile grid), then straightened out so bots walk in
// straight lines wherever they can instead of zig-zagging tile by tile.

import { walkableTile, pathClear, propAt, legs } from './physics.js';
import { PIECES } from './data.js';

let cache = null;                       // working memory, kept between searches so nothing is re-allocated
function mem(n) {
  if (!cache || cache.n !== n) cache = { n, g: new Float32Array(n * n), from: new Int32Array(n * n), seen: new Uint32Array(n * n), shut: new Uint32Array(n * n), gen: 0, heap: [] };
  return cache;
}
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

// From pixel (sx, sy) to pixel (gx, gy). Returns a list of points to walk through, or null if there's no way.
export function findPath(map, sx, sy, gx, gy, r = 5, team = -1, maxNodes = 6000) {
  const n = map.n, TS = map.tile, M = mem(n);
  const s = Math.floor(sy / TS) * n + Math.floor(sx / TS);
  let gtx = Math.floor(gx / TS), gty = Math.floor(gy / TS);
  if (!walkableTile(map, gtx, gty, team)) {                     // aiming at a wall: go to the nearest open tile instead
    let found = false;
    for (let rr = 1; rr < 6 && !found; rr++) for (let oy = -rr; oy <= rr && !found; oy++) for (let ox = -rr; ox <= rr && !found; ox++)
      if (walkableTile(map, gtx + ox, gty + oy, team)) { gtx += ox; gty += oy; found = true; }
    if (!found) return null;
  }
  const goal = gty * n + gtx;
  const gen = ++M.gen, heap = M.heap;
  heap.length = 0;
  const h = i => { const dx = Math.abs((i % n) - gtx), dy = Math.abs(((i / n) | 0) - gty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r2 = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r2 < heap.length && heap[r2][0] < heap[m][0]) m = r2; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } }
    return top[1];
  };
  M.g[s] = 0; M.seen[s] = gen; M.from[s] = -1; push(s, h(s));
  let count = 0, found = false;
  while (heap.length && count++ < maxNodes) {
    const i = pop();
    if (M.shut[i] === gen) continue;
    M.shut[i] = gen;
    if (i === goal) { found = true; break; }
    const x = i % n, y = (i / n) | 0;
    for (const [dx, dy, c] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!walkableTile(map, nx, ny, team)) continue;
      if (dx && dy && (!walkableTile(map, x + dx, y, team) || !walkableTile(map, x, y + dy, team))) continue;   // no cutting corners
      const j = ny * n + nx;
      if (j !== goal && propAt(map, nx, ny)) continue;           // a chest is solid: never through its tile (one in a gap closes it)
      const ng = M.g[i] + c;
      if (M.seen[j] === gen && ng >= M.g[j]) continue;
      M.seen[j] = gen; M.g[j] = ng; M.from[j] = i;
      push(j, ng + h(j));
    }
  }
  if (!found) return null;
  const tiles = [];
  for (let i = goal; i !== -1; i = M.from[i]) tiles.push(i);
  tiles.reverse();
  const pts = tiles.map(i => ({ x: ((i % n) + 0.5) * TS, y: (((i / n) | 0) + 0.5) * TS }));
  if (Math.floor(gx / TS) === gtx && Math.floor(gy / TS) === gty) pts[pts.length - 1] = { x: gx, y: gy };
  // Straighten: from each point, jump to the furthest one in plain sight.
  const out = [];
  let cur = { x: sx, y: sy }, k = 0;
  while (k < pts.length) {
    let far = k;
    for (let j = Math.min(pts.length - 1, k + 12); j > k; j--) if (pathClear(map, cur.x, cur.y, pts[j].x, pts[j].y, r + 1, team)) { far = j; break; }
    out.push(pts[far]); cur = pts[far]; k = far + 1;
  }
  return out;
}

// A Golem's way there (map, from, to, its team). It's wider than a tile, so it goes by the corners where four tiles meet, all four
// of them open: over trees, rocks and its own walls, round its own buildings, chests and water. What the others have built it
// breaks, so that only counts as further to go. No way at all: as near as it can get. (By single tiles, round enemy walls, it
// found none to a walled fort, went straight for it, and stood pushing at its own buildings.)
const BREAK = 2.5, BREAK_STONE = 6;                      // how much further each enemy tile in the way counts, in tiles; a stone wall holds four slams, so a door nearby is quicker
export function golemPath(map, sx, sy, gx, gy, own, maxNodes = 7000) {
  const team = legs({ mech: true, team: own }), n = map.n, TS = map.tile, M = mem(n), gen = ++M.gen, heap = M.heap; heap.length = 0;
  const tile = (x, y) => {                               // 0 open, -1 never, else what it costs to break
    if (x < 0 || y < 0 || x >= n || y >= n || propAt(map, x, y)) return -1;
    if (walkableTile(map, x, y, team)) return 0;
    const i = y * n + x; return map.sKind[i] && map.sTeam[i] !== own ? (map.sKind[i] === PIECES.stone.kind ? BREAK_STONE : BREAK) : -1;
  };
  const corner = (x, y) => { let c = 0; for (let k = 0; k < 4; k++) { const t = tile(x - (k & 1), y - (k >> 1)); if (t < 0) return -1; c += t; } return c; };
  const ex = Math.round(gx / TS), ey = Math.round(gy / TS), h = (x, y) => { const dx = Math.abs(x - ex), dy = Math.abs(y - ey); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let k = 0; ;) { const l = 2 * k + 1, q = l + 1; let a = k; if (l < heap.length && heap[l][0] < heap[a][0]) a = l; if (q < heap.length && heap[q][0] < heap[a][0]) a = q; if (a === k) break; [heap[a], heap[k]] = [heap[k], heap[a]]; k = a; } } return top[1]; };
  const x0 = Math.floor(sx / TS), y0 = Math.floor(sy / TS);
  for (let r = 0; r < 3 && !heap.length; r++) for (let y = y0 - r; y <= y0 + 1 + r; y++) for (let x = x0 - r; x <= x0 + 1 + r; x++) {   // the open corners round it (it may be squeezed up against something)
    const i = y * n + x; if (x < 1 || y < 1 || x >= n || y >= n || M.seen[i] === gen || corner(x, y) < 0) continue;
    M.seen[i] = gen; M.g[i] = Math.hypot(x * TS - sx, y * TS - sy) / TS; M.from[i] = -1; push(i, M.g[i] + h(x, y));
  }
  let near = -1, nd = Infinity;
  for (let count = 0; heap.length && count < maxNodes; count++) {
    const i = pop(); if (M.shut[i] === gen) continue; M.shut[i] = gen;
    const x = i % n, y = (i / n) | 0, d = h(x, y); if (d < nd) { nd = d; near = i; if (d <= 2.5) break; }
    for (const [dx, dy, c] of DIRS) {
      const X = x + dx, Y = y + dy, j = Y * n + X; if (X < 1 || Y < 1 || X >= n || Y >= n || M.shut[j] === gen) continue;
      const w = corner(X, Y); if (w < 0) continue;
      const g = M.g[i] + c + w; if (M.seen[j] === gen && g >= M.g[j]) continue;
      M.seen[j] = gen; M.g[j] = g; M.from[j] = i; push(j, g + h(X, Y));
    }
  }
  if (near < 0) return null;
  const pts = []; for (let i = near; i !== -1; i = M.from[i]) pts.push({ x: (i % n) * TS, y: ((i / n) | 0) * TS });
  const out = []; let cur = { x: sx, y: sy }; pts.reverse();
  for (let k = 0; k < pts.length;) {                     // straighten it: on to the furthest corner in plain sight
    let far = k; for (let j = Math.min(pts.length - 1, k + 12); j > k; j--) if (pathClear(map, cur.x, cur.y, pts[j].x, pts[j].y, 12, team)) { far = j; break; }
    out.push(pts[far]); cur = pts[far]; k = far + 1;
  }
  out.reached = nd <= 2.5; return out;
}
