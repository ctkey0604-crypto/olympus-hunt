// ROUTE-FINDING for bots (the classic "A*" search over the tile grid), then straightened out so bots walk in
// straight lines wherever they can instead of zig-zagging tile by tile.

import { walkableTile, pathClear, propAt } from './physics.js';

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
