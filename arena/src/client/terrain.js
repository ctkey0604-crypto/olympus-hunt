// THE GROUND. Painted pixel by pixel in Olympus Hunt's speckled style, one 256-pixel square ("chunk") at a time, the
// first time it comes into view, then kept. Borders between grass, dirt, sand and marble are roughened so the tile
// grid never shows.

import { T } from '../shared/map.js';
import { mkCanvas, ellipse, pline, INK } from './art.js';

const rgb = h => { const n = parseInt(h.slice(1), 16); return (255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | (n >> 16); };   // ABGR for the pixel buffer
const GROUNDS = {
  grass:  ['#64883a', '#59793a', '#759a42', '#4e6b2d'],
  meadow: ['#6f9440', '#65883a', '#7fa548', '#5c7d33'],
  forest: ['#3f5f2a', '#375425', '#4a6d30', '#30491f'],
  dirt:   ['#a8834f', '#9a774a', '#93703f', '#b8915a'],
  sand:   ['#d8c08a', '#c9ae74', '#e6d2a0', '#cdb47c'],
  water:  ['#2c6a8a', '#2a6383', '#3b82a3', '#2f7092'],
  rubble: ['#8f8677', '#7d7466', '#a39a8a', '#6f675a'],
  marble: ['#b4b0a6', '#a39f95', '#aca89e', '#97938a'],   // the stone plaza in the middle (grey flagstones)
  planks: ['#9a7448', '#8a6a42', '#a8834f', '#6b4f30'],
};
const G_IDX = Object.keys(GROUNDS), GC = G_IDX.map(k => GROUNDS[k].map(rgb));
const gi = k => G_IDX.indexOf(k);
const GROUND_OF = [];
GROUND_OF[T.GRASS] = gi('grass'); GROUND_OF[T.MEADOW] = gi('meadow'); GROUND_OF[T.DIRT] = gi('dirt'); GROUND_OF[T.MARBLE] = gi('marble');
GROUND_OF[T.BUSH] = gi('grass'); GROUND_OF[T.WATER] = gi('water'); GROUND_OF[T.TREE] = gi('forest'); GROUND_OF[T.ROCK] = gi('grass');
GROUND_OF[T.WALL] = gi('rubble'); GROUND_OF[T.FLOOR] = gi('planks'); GROUND_OF[T.FOREST] = gi('forest'); GROUND_OF[T.SAND] = gi('sand');
GROUND_OF[T.RUBBLE] = gi('rubble'); GROUND_OF[T.STUMP] = gi('grass'); GROUND_OF[T.PEBBLES] = gi('grass');   // a felled tree leaves no dark forest floor behind
const WATER = gi('water'), MARBLE = gi('marble'), SAND = gi('sand'), PLANKS = gi('planks');
const C_GROUT = rgb('#87837b'), C_FOAM = rgb('#5aa3c0'), C_WET = rgb('#b09a68'), C_RING = rgb('#d2cec3'), C_RING_D = rgb('#7c7870'), C_RING_IN = rgb('#c0bcb2'), C_INK = rgb('#1a1210');

export const MINI_COLORS = [];
Object.assign(MINI_COLORS, {
  [T.GRASS]: '#5b7832', [T.MEADOW]: '#6a8c3c', [T.DIRT]: '#a8834f', [T.MARBLE]: '#b4b0a6', [T.BUSH]: '#3b5a26', [T.WATER]: '#2c6a8a',
  [T.TREE]: '#2a3f1c', [T.ROCK]: '#77716a', [T.WALL]: '#8f8470', [T.FLOOR]: '#9a7448', [T.FOREST]: '#3f5f2a', [T.SAND]: '#d8c08a',
  [T.RUBBLE]: '#8f8677', [T.STUMP]: '#3f5f2a', [T.PEBBLES]: '#6b7550',
});

// A fast mix of three whole numbers into one (the ground is painted pixel by pixel, so this runs a lot).
function hash(a, b, c) { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return h >>> 0; }

export function makeTerrain(map) {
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
  // Which ground a pixel shows, with the borders jittered in 2-pixel steps.
  const groundAt = (px, py) => {
    const own = tileType(Math.floor(px / TS), Math.floor(py / TS));
    if (own === T.FLOOR) return PLANKS;
    const cx = px >> 1, cy = py >> 1, h = hash(seed, cx, cy);
    const jx = ((h & 7) - 3.5) * 0.9, jy = (((h >> 3) & 7) - 3.5) * 0.9;
    const g = GROUND_OF[tileType(Math.floor((px + jx) / TS), Math.floor((py + jy) / TS))];
    return g === PLANKS ? GROUND_OF[own] : g;
  };

  function paint(cx, cy) {
    const c = mkCanvas(CH, CH), x = c.getContext('2d'), img = x.createImageData(CH, CH), buf = new Uint32Array(img.data.buffer);
    const ox = cx * CH, oy = cy * CH, ringR = map.agoraR - 10;
    for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) {
      const px = ox + i, py = oy + j, g = groundAt(px, py), cols = GC[g], h = hash(seed + 5, px, py) & 255;
      let col;
      if (g === MARBLE) {
        const tx = Math.floor(px / TS), ty = Math.floor(py / TS), light = (tx + ty) % 2 === 0;
        col = px % TS === 0 || py % TS === 0 ? C_GROUT : h < 30 ? cols[light ? 2 : 3] : cols[light ? 0 : 1];
        const d = Math.hypot(px - map.cx, py - map.cy);
        if (Math.abs(d - ringR) < 1.7) col = C_RING;
        else if (Math.abs(d - ringR) < 2.7) col = C_RING_D;
        else if (Math.abs(d - (ringR - 20)) < 0.9 && (Math.floor(Math.atan2(py - map.cy, px - map.cx) * 24) & 1)) col = C_RING_IN;
      } else if (g === PLANKS) {                              // boards laid across the fort, joints staggered
        const row = Math.floor(py / 5), seamX = (px + row * 11) % 23 === 0;
        col = py % 5 === 0 || seamX ? cols[3] : h < 24 ? cols[2] : h < 60 ? cols[1] : cols[0];
      } else if (g === WATER) {
        const land = groundAt(px, py - 1) !== WATER || groundAt(px + 1, py) !== WATER || groundAt(px - 1, py) !== WATER || groundAt(px, py + 1) !== WATER;
        col = land ? C_FOAM : h < 20 ? cols[2] : h < 60 ? cols[1] : cols[0];
      } else {
        col = h < 22 ? cols[1] : h < 36 ? cols[2] : h < 40 ? cols[3] : cols[0];
        if (g === SAND && (groundAt(px, py - 1) === WATER || groundAt(px, py + 1) === WATER)) col = C_WET;
      }
      buf[j * CH + i] = col;
    }
    x.putImageData(img, 0, 0);
    // Details on top, tile by tile: tufts, flowers, pebbles, cracks, ripples.
    const t0x = Math.floor(ox / TS), t0y = Math.floor(oy / TS);
    for (let ty = t0y; ty < t0y + CH / TS; ty++) for (let tx = t0x; tx < t0x + CH / TS; tx++) {
      const t = tileType(tx, ty), R = rng(hash(seed + 9, tx, ty)), bx = tx * TS - ox, by = ty * TS - oy;
      const dot = (c2, px, py, w = 1, hh = 1) => { x.fillStyle = c2; x.fillRect(Math.round(bx + px), Math.round(by + py), w, hh); };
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
    return c;
  }

  return {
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
    // Paints one more square that isn't painted yet (called once a frame, so the whole map is ready before you get there).
    warmStep() { for (let cy = 0; cy * CH < map.h; cy++) for (let cx = 0; cx * CH < map.w; cx++) { const k = cx + ',' + cy; if (!chunks.has(k)) { chunks.set(k, paint(cx, cy)); return true; } } return false; },
    minimap() {
      const c = mkCanvas(n, n), x = c.getContext('2d');
      for (let ty = 0; ty < n; ty++) for (let tx = 0; tx < n; tx++) { x.fillStyle = MINI_COLORS[map.tiles[ty * n + tx]] || '#000'; x.fillRect(tx, ty, 1, 1); }
      return c;
    },
    // The ground round a tile changed (a tree fell or grew back): paint those squares again next time they're seen.
    refresh(tx, ty) {
      const R = SHADE_R + 1;                             // its own tile, the forest floor it shades, and the jittered edges
      for (let y = ty - SHADE_R; y <= ty + SHADE_R; y++) for (let x = tx - SHADE_R; x <= tx + SHADE_R; x++) if (x >= 0 && y >= 0 && x < n && y < n) shade[y * n + x] = -1;
      for (const [px, py] of [[tx - R, ty - R], [tx + R, ty - R], [tx - R, ty + R], [tx + R, ty + R]]) chunks.delete(Math.floor((px * TS) / CH) + ',' + Math.floor((py * TS) / CH));
    },
    // Repaints one tile of a minimap made above (a tree fell, a rock broke, one grew back).
    miniTile(c, tx, ty) { const x = c.getContext('2d'); x.fillStyle = MINI_COLORS[map.tiles[ty * n + tx]] || '#000'; x.fillRect(tx, ty, 1, 1); },
  };
}
function rng(s) { let t = s | 0; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
export { pline };
