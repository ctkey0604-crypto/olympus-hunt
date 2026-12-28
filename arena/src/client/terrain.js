// THE GROUND. Painted pixel by pixel in Olympus Hunt's speckled style, one 256-pixel square ("chunk") at a time, the
// first time it comes into view, then kept. Borders between grass, dirt, sand and marble are roughened so the tile
// grid never shows.

import { LAND_GROUNDS, LAND_EDGES, LAND_MINI } from './land.js';
import { T } from '../shared/map.js';
import { mkCanvas, ellipse, pline, INK, groundShadow, h2 } from './art.js';

const rgb = h => { const n = parseInt(h.slice(1), 16); return (255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | (n >> 16); };   // ABGR for the pixel buffer
const G_IDX = Object.keys(LAND_GROUNDS.green);
const LAND_GC = Object.fromEntries(Object.entries(LAND_GROUNDS).map(([k, G]) => [k, G_IDX.map(g => G[g].map(rgb))]));
const LAND_EC = Object.fromEntries(Object.entries(LAND_EDGES).map(([k, E]) => [k, E.map(rgb)]));
const gi = k => G_IDX.indexOf(k);
const GROUND_OF = [];
GROUND_OF[T.GRASS] = gi('grass'); GROUND_OF[T.MEADOW] = gi('meadow'); GROUND_OF[T.DIRT] = gi('dirt'); GROUND_OF[T.MARBLE] = gi('marble');
GROUND_OF[T.BUSH] = gi('grass'); GROUND_OF[T.WATER] = gi('water'); GROUND_OF[T.TREE] = gi('forest'); GROUND_OF[T.ROCK] = gi('grass');
GROUND_OF[T.WALL] = gi('rubble'); GROUND_OF[T.FLOOR] = gi('planks'); GROUND_OF[T.FOREST] = gi('forest'); GROUND_OF[T.SAND] = gi('sand');
GROUND_OF[T.RUBBLE] = gi('rubble'); GROUND_OF[T.STUMP] = gi('grass'); GROUND_OF[T.PEBBLES] = gi('grass');   // a felled tree leaves no dark forest floor behind
const WATER = gi('water'), MARBLE = gi('marble'), SAND = gi('sand'), PLANKS = gi('planks');

// A fast mix of three whole numbers into one (the ground is painted pixel by pixel, so this runs a lot).
function hash(a, b, c) { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return h >>> 0; }

export function makeTerrain(map) {
  const land = LAND_GROUNDS[map.land] ? map.land : 'green', bits = { snow: snowBits, desert: sandBits }[land], GC = LAND_GC[land], [C_GROUT, C_FOAM, C_WET, C_RING, C_RING_D, C_RING_IN] = LAND_EC[land], MINI_COLORS = LAND_MINI[land];
  const TS = map.tile, n = map.n, CH = 256, chunks = new Map(), seed = map.seed;
  const rawType = (tx, ty) => (tx < 0 || ty < 0 || tx >= n || ty >= n ? T.TREE : map.tiles[ty * n + tx]);
  // The dark forest floor only lies under living trees: within 2 tiles of one. Where the trees are cut down (or there
  // never were any), it's grass, so no dark patch is left behind (Connor, 20 Dec). Worked out per tile and kept;
  // refresh() forgets it round a tree that falls or grows back.
  const SHADE_R = 2, shade = new Int8Array(n * n).fill(-1);
  const underTrees = (tx, ty) => {
    const i = ty * n + tx;
    if (shade[i] < 0) { let on = 0; for (let y = ty - SHADE_R; y <= ty + SHADE_R && !on; y++) for (let x = tx - SHADE_R; x <= tx + SHADE_R; x++) if (rawType(x, y) === T.TREE) { on = 1; break; } shade[i] = on; }
    return shade[i] === 1;
  };
  const tileType = (tx, ty) => { const t = rawType(tx, ty); return t === T.FOREST && tx >= 0 && ty >= 0 && tx < n && ty < n && !underTrees(tx, ty) ? T.GRASS : t; };
  // Each tile's ground, kept (one tile past the edge too): asked for several times a pixel. refresh() forgets it with the shade.
  const N2 = n + 4, kept = new Uint8Array(N2 * N2).fill(255);
  const groundOf = (tx, ty) => {
    if (tx < -2 || ty < -2 || tx > n + 1 || ty > n + 1) return GROUND_OF[T.TREE];
    const i = (ty + 2) * N2 + tx + 2; let g = kept[i];
    if (g === 255) g = kept[i] = GROUND_OF[tileType(tx, ty)];
    return g;
  };
  // Nothing but its own ground for a tile each way: the jitter (3 pixels) can't change a pixel of it.
  const plain = (tx, ty) => { const g = groundOf(tx, ty); for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) if (groundOf(x, y) !== g) return false; return true; };
  // The Windows version (bare): the woods' floor isn't their shadow any more, so it's only a hint darker than the grass, and its edge wanders instead of following the squares.
  let api = null; const soft = new Set([GROUND_OF[T.GRASS], GROUND_OF[T.FOREST], GROUND_OF[T.MEADOW]]), blend = (a, b, k) => { let o = 0; for (let s = 0; s < 32; s += 8) o |= Math.round(((a >>> s) & 255) * (1 - k) + ((b >>> s) & 255) * k) << s; return o >>> 0; }, SOFT = GC.map((c, g) => (g === GROUND_OF[T.FOREST] ? c.map((v, i) => blend(GC[GROUND_OF[T.GRASS]][i], v, land === 'snow' ? 0.22 : land === 'desert' ? 0.4 : 0.55)) : c));
  const wave = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p, r) => (hash(seed + s, p, r) & 255) / 255; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b - 0.5; };
  // Which ground a pixel shows, with the borders jittered in 2-pixel steps.
  const groundAt = (px, py) => {
    const own = groundOf(Math.floor(px / TS), Math.floor(py / TS));
    if (own === PLANKS) return PLANKS;
    const h = hash(seed, px >> 1, py >> 1), jx = ((h & 7) - 3.5) * 0.9, jy = (((h >> 3) & 7) - 3.5) * 0.9;
    const g = groundOf(Math.floor((px + jx) / TS), Math.floor((py + jy) / TS));
    if (api.bare && soft.has(own) && soft.has(g)) { const far = groundOf(Math.floor((px + jx + wave(px * 0.055, py * 0.055, 71) * 26) / TS), Math.floor((py + jy + wave(px * 0.055, py * 0.055, 72) * 26) / TS)); if (soft.has(far)) return far; }
    return g === PLANKS ? own : g;
  };

  function paint(cx, cy) {
    const c = mkCanvas(CH, CH);
    paintArea(c, cx * CH, cy * CH, 0, 0, CH, CH);
    return c;
  }
  // Paints the part of a square from (ax, ay) to (bx2, by2) (its own pixels): the ground, its details and the shadows
  // on it. A whole square when it's first needed; after a change, just the patch round it, in place.
  function paintArea(c, ox, oy, ax, ay, bx2, by2) {
    const W = bx2 - ax, H = by2 - ay, x = c.getContext('2d'), img = x.createImageData(W, H), buf = new Uint32Array(img.data.buffer);
    for (let y = oy + ay; y < oy + by2; y = (Math.floor(y / TS) + 1) * TS) tileRow(buf, W, ox + ax, oy + ay, oy + by2, y);
    x.putImageData(img, ax, ay);
    finish(c, ox, oy, ax, ay, bx2, by2);
  }
  // The pixels of one row of tiles, from y down to the row's end (or Y1): buf is W wide and starts at (X0, Y0) in the world.
  function tileRow(buf, W, X0, Y0, Y1, y) {
    const ty = Math.floor(y / TS), ye = Math.min(Y1, (ty + 1) * TS), ringR = map.agoraR - 10, hA = Math.imul((seed + 5) ^ 0x9e3779b9, 0x85ebca6b);
    for (let xs = X0; xs < X0 + W; xs = (Math.floor(xs / TS) + 1) * TS) {
      const tx = Math.floor(xs / TS), xe = Math.min(X0 + W, (tx + 1) * TS), own = groundOf(tx, ty), same = plain(tx, ty), light = (tx + ty) % 2 === 0;
      const easy = same && own !== MARBLE && own !== PLANKS && own !== WATER && own !== SAND, GX = api.bare ? SOFT : GC, [c0, c1, c2, c3] = GX[own];
      for (let py = y; py < ye; py++) {
        const hB = hA ^ Math.imul(py + 0x165667b1, 0x27d4eb2f);
        let at = (py - Y0) * W + xs - X0;
        for (let px = xs; px < xe; px++) {
          let h = hB ^ Math.imul(px + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h = (h ^ (h >>> 12)) & 255;   // (hash(seed + 5, px, py), taken apart)
          if (easy) { buf[at++] = h < 22 ? c1 : h < 36 ? c2 : h < 40 ? c3 : c0; continue; }
          const g = same ? own : groundAt(px, py), cols = GX[g];
          let col;
          if (g === MARBLE) {
            col = px % TS === 0 || py % TS === 0 ? C_GROUT : h < 30 ? cols[light ? 2 : 3] : cols[light ? 0 : 1];
            const d = Math.hypot(px - map.cx, py - map.cy);
            if (Math.abs(d - ringR) < 1.7) col = C_RING;
            else if (Math.abs(d - ringR) < 2.7) col = C_RING_D;
            else if (Math.abs(d - (ringR - 20)) < 0.9 && (Math.floor(Math.atan2(py - map.cy, px - map.cx) * 24) & 1)) col = C_RING_IN;
          } else if (g === PLANKS) {                          // boards laid across the fort, joints staggered
            const row = Math.floor(py / 5), seamX = (px + row * 11) % 23 === 0;
            col = py % 5 === 0 || seamX ? cols[3] : h < 24 ? cols[2] : h < 60 ? cols[1] : cols[0];
          } else if (g === WATER) {
            const land = groundAt(px, py - 1) !== WATER || groundAt(px + 1, py) !== WATER || groundAt(px - 1, py) !== WATER || groundAt(px, py + 1) !== WATER;
            col = land ? C_FOAM : h < 20 ? cols[2] : h < 60 ? cols[1] : cols[0];
          } else {
            col = h < 22 ? cols[1] : h < 36 ? cols[2] : h < 40 ? cols[3] : cols[0];
            if (g === SAND && (groundAt(px, py - 1) === WATER || groundAt(px, py + 1) === WATER)) col = C_WET;
          }
          buf[at++] = col;
        }
      }
    }
  }
  // What goes over the ground's pixels: its details, then the shadows.
  function finish(c, ox, oy, ax, ay, bx2, by2) {
    const W = bx2 - ax, H = by2 - ay, x = c.getContext('2d');
    const part = W < CH || H < CH;
    if (part) { x.save(); x.beginPath(); x.rect(ax, ay, W, H); x.clip(); }
    // Details on top, tile by tile: tufts, flowers, pebbles, cracks, ripples. (A detail can reach a pixel or two past its
    // tile, so a patch also does the tiles just round it, clipped.)
    const t0x = Math.floor(ox / TS), t0y = Math.floor(oy / TS);
    const dx0 = Math.max(t0x, Math.floor((ox + ax) / TS) - 1), dx1 = Math.min(t0x + CH / TS - 1, Math.floor((ox + bx2 - 1) / TS) + 1);
    const dy0 = Math.max(t0y, Math.floor((oy + ay) / TS) - 1), dy1 = Math.min(t0y + CH / TS - 1, Math.floor((oy + by2 - 1) / TS) + 1);
    for (let ty = dy0; ty <= dy1; ty++) for (let tx = dx0; tx <= dx1; tx++) {
      const t = tileType(tx, ty), R = rng(hash(seed + 9, tx, ty)), bx = tx * TS - ox, by = ty * TS - oy;
      const dot = (c2, px, py, w = 1, hh = 1) => { x.fillStyle = c2; x.fillRect(Math.round(bx + px), Math.round(by + py), w, hh); };
      if (bits && bits(t, R, dot)) continue;
      if (t === T.GRASS || t === T.MEADOW || t === T.BUSH || t === T.ROCK || t === T.PEBBLES || t === T.STUMP) {
        if (R() < 0.22) { const px = R() * 13, py = 2 + R() * 12, cc = R() < 0.5 ? '#759a42' : '#4e6b2d'; dot(cc, px, py, 1, 2); dot(cc, px + 2, py, 1, 2); dot(cc, px + 1, py - 1, 1, 2); }
        const fl = t === T.MEADOW ? 2 : R() < 0.06 ? 1 : 0;
        for (let k = 0; k < fl; k++) if (R() < 0.7) { const cc = ['#f0e4cc', '#ebc152', '#d9493b', '#b58fd6'][(R() * 4) | 0], px = R() * 15, py = R() * 15; dot(cc, px, py); if (R() < 0.3) dot(cc, px + 1, py + 1); }
      } else if (t === T.FOREST || t === T.TREE) {
        if (R() < 0.5) dot(R() < 0.5 ? '#5a4630' : '#2b4724', R() * 15, R() * 15, 2, 1);
        if (R() < 0.3) { const px = R() * 13, py = 2 + R() * 12; dot('#30491f', px, py, 1, 2); dot('#30491f', px + 2, py, 1, 2); }
      } else if (t === T.DIRT) {
        for (let k = 0; k < 2; k++) if (R() < 0.6) { const px = R() * 14, py = R() * 14; dot('#c09a63', px, py, 2, 1); dot('#7c5f3a', px, py + 1, 2, 1); }
      } else if (t === T.RUBBLE || t === T.WALL) {
        if (R() < 0.4) { let px = R() * 16, py = R() * 16; for (let k = 0; k < 8; k++) { dot('#6f675a', px, py); px += R() * 2 - 0.6; py += R() * 2 - 1; } }
        if (R() < 0.5) { dot('#a39a8a', R() * 14, R() * 14, 2, 2); }
        if (R() < 0.2) dot('#6f8a3e', R() * 15, R() * 15);
      } else if (t === T.WATER) {
        if (R() < 0.5) dot('#3b82a3', 2 + R() * 9, 3 + R() * 10, 3 + ((R() * 3) | 0), 1);
      } else if (t === T.MARBLE && R() < 0.1) {
        let px = R() * 16, py = R() * 16; for (let k = 0; k < 8; k++) { dot('#8c887f', px, py); px += R() * 2 - 0.7; py += R() * 2 - 1; }
      }
    }
    shadows(x, ox, oy, ax, ay, bx2, by2);
    if (part) x.restore();
  }
  // The shadows of what stands on the ground (trees, rocks, stumps, bushes; groundShadow in art.js), painted in with it.
  // A square's shadows (its own tiles' and its neighbours' that reach into it) go on one layer, then onto the ground at
  // 30%, so where two overlap it's no darker.
  // (A tree or rock growing back isn't painted in until it's grown: the screen draws its shadow growing with it.)
  let layer = null;
  const SHADOW_OF = { [T.TREE]: 'tree', [T.ROCK]: 'rock', [T.STUMP]: 'stump', [T.BUSH]: 'bush' };
  api = { growing: null, bare: false };             // (bare: no painted shadows. The Windows version casts real ones.)
  function shadows(x, ox, oy, ax, ay, bx2, by2) {
    if (api.bare) return;
    const L = layer || (layer = mkCanvas(CH, CH)), lx = L.getContext('2d');
    lx.clearRect(ax, ay, bx2 - ax, by2 - ay);
    let any = false;
    const tx0 = Math.max(0, Math.floor((ox + ax - 44) / TS)), tx1 = Math.min(n - 1, Math.floor((ox + bx2 + 16) / TS));
    const ty0 = Math.max(0, Math.floor((oy + ay - 12) / TS)), ty1 = Math.min(n - 1, Math.floor((oy + by2 + 10) / TS));
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const v = map.tiles[ty * n + tx], kind = SHADOW_OF[v];
      if (!kind || (api.growing && api.growing.has(ty * n + tx))) continue;
      const hh = h2(tx + seed, ty), sx = tx * TS + 8 + ((hh >> 8) % 7) - 3, sy = (ty + 1) * TS - (v === T.BUSH ? 3 : 0), sh = groundShadow(kind, hh % 9);
      lx.drawImage(sh.c, Math.round(sx - sh.ax - ox), Math.round(sy - sh.ay - oy)); any = true;
    }
    if (any) { x.globalAlpha = 0.3; x.drawImage(L, ax, ay, bx2 - ax, by2 - ay, ax, ay, bx2 - ax, by2 - ay); x.globalAlpha = 1; }
  }
  // Squares to paint ahead of time (warmStep: a little each frame).
  const order = [];
  for (let cy = 0; cy * CH < map.h; cy++) for (let cx = 0; cx * CH < map.w; cx++) order.push([cx, cy]);
  let job = null;                                        // the square being painted a little at a time: { cx, cy, img, buf, y }

  return Object.assign(api, {
    // Draws the ground under a camera at (camX, camY) onto ctx, w x h pixels.
    draw(ctx, camX, camY, w, h) {
      const c0 = Math.floor(camX / CH), c1 = Math.floor((camX + w) / CH), r0 = Math.floor(camY / CH), r1 = Math.floor((camY + h) / CH);
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
        if (cx < 0 || cy < 0 || cx * CH >= map.w || cy * CH >= map.h) continue;
        const k = cx + ',' + cy;
        let c = chunks.get(k);
        if (!c) { c = paint(cx, cy); chunks.set(k, c); }
        ctx.drawImage(c, cx * CH - camX, cy * CH - camY);
      }
    },
    // Paints every chunk now (a loading screen can call this so play never stutters).
    warm() { for (let cy = 0; cy * CH < map.h; cy++) for (let cx = 0; cx * CH < map.w; cx++) { const k = cx + ',' + cy; if (!chunks.has(k)) chunks.set(k, paint(cx, cy)); } },
    // Paints ahead, the squares nearest (x, y) first, for about ms milliseconds: a row of tiles at a time, so no frame is
    // held up. (It was a whole square every frame: on a cheap Chromebook the first seconds of a match ran at 15 to 20 frames a second.)
    warmStep(x, y, ms) {
      if (!order.length) return false;
      const till = performance.now() + ms;
      do {
        if (!job) {
          let best = -1, bd = Infinity;
          for (let i = order.length - 1; i >= 0; i--) {
            const [cx, cy] = order[i]; if (chunks.has(cx + ',' + cy)) { order.splice(i, 1); if (best > i) best--; continue; }
            const d = Math.hypot((cx + 0.5) * CH - x, (cy + 0.5) * CH - y); if (d < bd) { bd = d; best = i; }
          }
          if (best < 0) return false;
          const img = new ImageData(CH, CH);
          job = { cx: order[best][0], cy: order[best][1], img, buf: new Uint32Array(img.data.buffer), y: 0 };
        }
        const J = job, ox = J.cx * CH, oy = J.cy * CH;
        if (chunks.has(J.cx + ',' + J.cy)) { job = null; continue; }   // (it came into view meanwhile, and was painted whole)
        if (J.y < CH) { tileRow(J.buf, CH, ox, oy, oy + CH, oy + J.y); J.y += TS; }
        else { const c = mkCanvas(CH, CH); c.getContext('2d').putImageData(J.img, 0, 0); finish(c, ox, oy, 0, 0, CH, CH); chunks.set(J.cx + ',' + J.cy, c); job = null; }
      } while (performance.now() < till);
      return true;
    },
    minimap() {
      const c = mkCanvas(n, n), x = c.getContext('2d');
      for (let ty = 0; ty < n; ty++) for (let tx = 0; tx < n; tx++) { x.fillStyle = MINI_COLORS[map.tiles[ty * n + tx]] || '#000'; x.fillRect(tx, ty, 1, 1); }
      return c;
    },
    // The ground round a tile changed (a tree fell or grew back, a rock broke or came back): paints just that patch again,
    // in place, at once (its own tile, the forest floor it shades, the jittered edges, its shadow: a few tiles each way).
    // A small patch, not whole squares: repainting those, the moment a tree fell nearby, made a frame stall.
    refresh(tx, ty) {
      const R = SHADE_R + 1;
      for (let y = ty - SHADE_R; y <= ty + SHADE_R; y++) for (let x = tx - SHADE_R; x <= tx + SHADE_R; x++) if (x >= 0 && y >= 0 && x < n && y < n) shade[y * n + x] = -1;
      for (let y = ty - SHADE_R; y <= ty + SHADE_R; y++) for (let x = tx - SHADE_R; x <= tx + SHADE_R; x++) if (x >= -2 && y >= -2 && x < n + 2 && y < n + 2) kept[(y + 2) * N2 + x + 2] = 255;
      job = null;                                       // (a square half painted: from the start again)
      const X0 = Math.max(0, (tx - R) * TS), Y0 = Math.max(0, (ty - R) * TS), X1 = Math.min(map.w, (tx + R + 1) * TS), Y1 = Math.min(map.h, (ty + R + 1) * TS);
      for (let cy = Math.floor(Y0 / CH); cy * CH < Y1; cy++) for (let cx = Math.floor(X0 / CH); cx * CH < X1; cx++) {
        const c = chunks.get(cx + ',' + cy);
        if (!c) continue;                               // (not painted yet: it will be, fresh)
        const ox = cx * CH, oy = cy * CH;
        paintArea(c, ox, oy, Math.max(0, X0 - ox), Math.max(0, Y0 - oy), Math.min(CH, X1 - ox), Math.min(CH, Y1 - oy));
      }
    },
    // Painted shadows on or off: the ground is painted anew, a square at a time as it's needed.
    setBare(on) { if (api.bare === on) return; api.bare = on; for (const k of chunks.keys()) { const [cx, cy] = k.split(',').map(Number); if (!order.some(o => o[0] === cx && o[1] === cy)) order.push([cx, cy]); } chunks.clear(); job = null; },
    // Repaints one tile of a minimap made above (a tree fell, a rock broke, one grew back).
    miniTile(c, tx, ty) { const x = c.getContext('2d'); x.fillStyle = MINI_COLORS[map.tiles[ty * n + tx]] || '#000'; x.fillRect(tx, ty, 1, 1); },
  });
}
// What lies on the snow: small drifts (lit above, shaded below), dead grass poking through, twigs in the woods, cracks and swept streaks on the ice.
function snowBits(t, R, dot) {
  if (t === T.WATER) { if (R() < 0.5) dot('#3f7a9c', 2 + R() * 9, 3 + R() * 10, 3 + ((R() * 3) | 0), 1); return true; }
  if (t === T.SAND) {
    if (R() < 0.35) { let px = 2 + R() * 10, py = 2 + R() * 10; const dx = R() < 0.5 ? 1 : -1; for (let k = 0; k < 7; k++) { dot('#d9eef6', px, py); px += dx; py += R() < 0.5 ? 1 : 0; } }
    if (R() < 0.3) { const px = R() * 9, py = R() * 14; dot('#c3e2ee', px, py, 5, 1); dot('#c3e2ee', px + 2, py + 1, 4, 1); }
    return true;
  }
  if (t === T.DIRT) { for (let k = 0; k < 2; k++) if (R() < 0.5) { const px = R() * 12, py = R() * 14; dot('#c6d2df', px, py, 3, 1); dot('#a9b4c0', px, py + 1, 3, 1); } return true; }
  if (t === T.MARBLE || t === T.RUBBLE || t === T.WALL) { if (R() < 0.3) { const px = R() * 11, py = R() * 13; dot('#cfdae5', px, py, 4, 1); dot('#cfdae5', px - 1, py + 1, 6, 1); dot('#8e99a6', px, py + 2, 4, 1); } return true; }
  const wood = t === T.FOREST || t === T.TREE;
  if (R() < (t === T.MEADOW ? 0.34 : 0.2)) { const px = 1 + R() * 9, py = 1 + R() * 12, w = 4 + ((R() * 3) | 0); dot(wood ? '#aebccc' : '#dce5ee', px, py, w, 1); dot(wood ? '#74869b' : '#9dafc2', px + 1, py + 1, w, 1); }
  if (R() < (wood ? 0.12 : 0.07)) { const px = R() * 13, py = 2 + R() * 12, c = R() < 0.5 ? '#8d7f5e' : '#776a4f'; dot(c, px, py, 1, 2); dot(c, px + 2, py, 1, 2); dot(c, px + 1, py - 1, 1, 3); }
  if (wood && R() < 0.3) dot('#5f5148', R() * 14, R() * 15, 3, 1);
  if (R() < 0.06) dot('#ffffff', R() * 15, R() * 15);
  return true;
}
// What lies on the desert: ripples the wind leaves, dry tufts, small stones, now and then a bone; reeds and flowers round an oasis.
function sandBits(t, R, dot) {
  if (t === T.WATER) { if (R() < 0.5) dot('#5cb8bc', 2 + R() * 9, 3 + R() * 10, 3 + ((R() * 3) | 0), 1); return true; }
  if (t === T.SAND) {
    if (R() < 0.55) { const px = R() * 12, py = 3 + R() * 10, c = R() < 0.5 ? '#a3ba66' : '#4f682b'; dot(c, px, py, 1, 3); dot(c, px + 2, py - 1, 1, 4); dot(c, px + 4, py + 1, 1, 2); }
    if (R() < 0.12) dot(R() < 0.5 ? '#f0e4cc' : '#e58aa0', R() * 15, R() * 15); return true;
  }
  if (t === T.DIRT) { if (R() < 0.45) { const px = R() * 13, py = R() * 14; dot('#b8925f', px, py, 2, 1); dot('#6b4e33', px, py + 1, 2, 1); } return true; }
  if (t === T.MARBLE || t === T.RUBBLE || t === T.WALL) { if (R() < 0.3) { const px = R() * 11, py = R() * 13; dot('#d2ae72', px, py, 4, 1); dot('#d2ae72', px - 1, py + 1, 6, 1); dot('#8a795f', px, py + 2, 4, 1); } return true; }
  const wood = t === T.FOREST || t === T.TREE;
  if (R() < (t === T.MEADOW ? 0.3 : 0.2)) { const px = R() * 8, py = 1 + R() * 12; dot('#dfbf85', px, py, 5, 1); dot('#dfbf85', px + 4, py + 1, 4, 1); dot('#a8844d', px + 1, py + 1, 3, 1); dot('#a8844d', px + 5, py + 2, 3, 1); }
  if (R() < (wood ? 0.16 : 0.05)) { const px = R() * 12, py = 3 + R() * 11, c = R() < 0.5 ? '#8a8a45' : '#7a6a38'; dot(c, px, py, 1, 2); dot(c, px + 1, py - 1, 1, 3); dot(c, px + 3, py, 1, 2); }
  if (R() < 0.05) { const px = R() * 13, py = R() * 14; dot('#8a6a48', px, py, 2, 1); dot('#7a5c3c', px, py + 1, 2, 1); }
  if (R() < 0.004) { const px = 2 + R() * 9, py = 4 + R() * 8; dot('#efe6d2', px, py, 5, 1); dot('#efe6d2', px, py - 1); dot('#efe6d2', px + 4, py - 1); dot('#b3a58a', px, py + 1, 5, 1); }
  return true;
}
function rng(s) { let t = s | 0; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
export { pline };
