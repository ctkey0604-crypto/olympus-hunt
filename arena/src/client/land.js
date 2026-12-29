// WHICH LAND THE MATCH IS ON: 'green', 'snow' or 'desert' (they have no names: Connor, 25 Dec). The map says (map.land, shared/map.js); this holds how each looks: the
// ground's colours, the details on it, and what drifts through the air. The trees and rocks are in art.js, which asks here.
// (No land on the map, from a server before 0.12: green.)

export const Land = { id: 'green', snow: false, desert: false, soft: false };   // soft: the ground takes footprints (and is pale: body.pale)
export function setLand(map) {
  Land.id = map.land === 'snow' || map.land === 'desert' ? map.land : 'green'; Land.snow = Land.id === 'snow'; Land.desert = Land.id === 'desert'; Land.soft = Land.snow || Land.desert;
  document.body.classList.toggle('pale', Land.soft);
}

// The ground: most of it, then the three speckles. (Snow isn't white: names, swings and snowflakes have to show on it.)
export const LAND_GROUNDS = {
  green: {
    grass:  ['#64883a', '#59793a', '#759a42', '#4e6b2d'],
    meadow: ['#6f9440', '#65883a', '#7fa548', '#5c7d33'],
    forest: ['#3f5f2a', '#375425', '#4a6d30', '#30491f'],
    dirt:   ['#a8834f', '#9a774a', '#93703f', '#b8915a'],
    sand:   ['#d8c08a', '#c9ae74', '#e6d2a0', '#cdb47c'],
    water:  ['#2c6a8a', '#2a6383', '#3b82a3', '#2f7092'],
    rubble: ['#8f8677', '#7d7466', '#a39a8a', '#6f675a'],
    marble: ['#b4b0a6', '#a39f95', '#aca89e', '#97938a'],   // the stone plaza in the middle (grey flagstones)
    planks: ['#9a7448', '#8a6a42', '#a8834f', '#6b4f30'],
  },
  snow: {
    grass:  ['#b9c7d6', '#b0bfcf', '#c6d2df', '#a6b6c8'],
    meadow: ['#c4d0dd', '#bbc8d7', '#d2dce7', '#b1c0d0'],
    forest: ['#8fa1b5', '#8697ac', '#9cadc0', '#7b8da3'],
    dirt:   ['#8d8078', '#81756e', '#9b8f88', '#a9a2a0'],   // trodden through to the mud
    sand:   ['#8fc0d6', '#86b7ce', '#9fcce0', '#a9d5e6'],   // (the ice round a pond's open water)
    water:  ['#24506c', '#214a64', '#2f6484', '#285874'],
    rubble: ['#8a8a8c', '#7a7b7f', '#a9b2bc', '#6c6d72'],
    marble: ['#a9aeb6', '#999ea7', '#b9c3ce', '#8c919a'],
    planks: ['#8f7560', '#80684f', '#a08873', '#5f4c3c'],
  },
  desert: {
    grass:  ['#c7a266', '#be995e', '#d2ae72', '#b58f56'],
    meadow: ['#cfab70', '#c6a267', '#dab97f', '#bd985d'],
    forest: ['#a9854e', '#a07c47', '#b48f57', '#957240'],
    dirt:   ['#8f6c49', '#866443', '#9a7753', '#a5825c'],   // the roads: trodden down to the red earth
    sand:   ['#7d9348', '#738940', '#8aa152', '#678038'],   // (the green round an oasis)
    water:  ['#23808a', '#207781', '#339aa2', '#298a93'],
    rubble: ['#9c8a70', '#8d7c64', '#b09d81', '#7d6e58'],
    marble: ['#bdaf97', '#ada088', '#c8bba4', '#9e917a'],
    planks: ['#9a7448', '#8a6a42', '#a8834f', '#6b4f30'],
  },
};
export const LAND_EDGES = {                                // grout, water's edge, wet sand, the plaza's rings
  green: ['#87837b', '#5aa3c0', '#b09a68', '#d2cec3', '#7c7870', '#c0bcb2'],
  desert: ['#8f8471', '#7fc9c4', '#5d7434', '#ddd1b9', '#83765f', '#cdbfa6'],
  snow:  ['#7f858e', '#d5ebf4', '#d5ebf4', '#d9e2ea', '#6f757e', '#c4ccd6'],
};
// The small map: grass, meadow, dirt, marble, bush, water, tree, rock, wall, floor, forest, sand, stump, rubble, pebbles (the tiles' own numbers).
export const LAND_MINI = {
  green: ['#5b7832', '#6a8c3c', '#a8834f', '#b4b0a6', '#3b5a26', '#2c6a8a', '#2a3f1c', '#77716a', '#8f8470', '#9a7448', '#3f5f2a', '#d8c08a', '#3f5f2a', '#8f8677', '#6b7550'],
  desert: ['#bd985e', '#c8a468', '#86643f', '#cbbfa8', '#74804a', '#23808a', '#4e6a35', '#8a5a40', '#8f8470', '#9a7448', '#a07c47', '#7d9348', '#a07c47', '#94836a', '#a5835a'],
  snow:  ['#a9b8c8', '#b5c3d1', '#857a74', '#d0d5da', '#5e7a6a', '#24506c', '#3b5a52', '#666a72', '#75706a', '#8f7560', '#8fa1b5', '#7fbbd6', '#8fa1b5', '#80848a', '#8b949e'],
};
export const SNOW = ['#eef4fa', '#dfe9f2', '#c9d6e4'];      // lit, plain, in shade

// What's in the air, snow falling or sand blowing across: two pictures (the near one bigger, faster, and sliding past a little quicker than the ground as you
// walk), repeated over the screen. Nothing to keep, nothing to move, and half a dozen drawing calls: a square for every flake was 80, a quarter of all a frame draws.
const STILL = matchMedia('(prefers-reduced-motion: reduce)');
const SHEET_W = 320, SHEET_H = 256, SHEETS = { snow: [], desert: [] };
const AIR = { snow: [[-8, 24], [-13, 40]], desert: [[46, 5], [84, 9]] };   // how fast each goes, far and near
function sheet(near) {
  const L = SHEETS[Land.id]; if (L[near]) return L[near];
  const c = L[near] = document.createElement('canvas'); c.width = SHEET_W; c.height = SHEET_H; const x = c.getContext('2d'), sand = Land.desert; x.fillStyle = sand ? '#f3dfb0' : '#ffffff';
  for (let i = 0, n = sand ? (near ? 7 : 16) : near ? 9 : 32; i < n; i++) {
    const u = k => Math.abs((Math.sin(i * 127.1 + k * 311.7 + near * 57) * 43758.5453) % 1), h = near && !sand ? 2 : 1, w = sand ? (near ? 7 : 3) + Math.floor(u(4) * 5) : h, X = Math.floor(u(1) * (SHEET_W - w)), Y = Math.floor(u(2) * (SHEET_H - h));
    x.globalAlpha = sand ? 0.45 + 0.25 * u(3) : 0.7 + 0.25 * u(3); x.fillRect(X, Y, w, h); if (sand) { x.globalAlpha *= 0.5; x.fillRect(X - 3, Y, 3, 1); }
  }
  return c;
}
export function drawAir(ctx, camX, camY, W, H, t, k) {
  if (STILL.matches || !AIR[Land.id]) return;
  for (let near = k < 0.6 ? 1 : 0; near < 2; near++) {        // (a struggling device: the near ones only)
    const c = sheet(near), [vx, vy] = AIR[Land.id][near], p = near ? 1.15 : 1, x0 = Math.round(vx * t + Math.sin(t * 0.7 + near) * 9 - camX * p), y0 = Math.round(vy * t - camY * p);
    const ox = ((x0 % SHEET_W) + SHEET_W) % SHEET_W - SHEET_W, oy = ((y0 % SHEET_H) + SHEET_H) % SHEET_H - SHEET_H;
    for (let y = oy; y < H; y += SHEET_H) for (let x = ox; x < W; x += SHEET_W) if (x + SHEET_W > 0 && y + SHEET_H > 0) ctx.drawImage(c, camX + x, camY + y);
  }
}
// Footprints: where people you could see have walked, for a few seconds. A ring of them, so there are never more than so many.
export const Prints = { list: Array.from({ length: 120 }, () => ({ x: 0, y: 0, t: -99, big: false })), at: 0, feet: new Map() };
export function clearPrints() { for (const p of Prints.list) p.t = -99; Prints.feet.clear(); }
export function stepPrint(id, x, y, now, big) {
  let s = Prints.feet.get(id); if (!s) Prints.feet.set(id, s = { x, y, side: 1 });
  const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy), gap = big ? 15 : 8; if (d < gap) return;
  s.x = x; s.y = y; if (d > gap * 3) return; s.side = -s.side;                                        // (thrown, or back at the Hearth: no trail)
  const p = Prints.list[Prints.at = (Prints.at + 1) % Prints.list.length], o = (big ? 7 : 2) * s.side; p.x = Math.round(x - (dy / d) * o); p.y = Math.round(y + 4 + (dx / d) * o * 0.7); p.t = now; p.big = big;
}
const DENTS = { snow: [], desert: [] };
function dent(big) {                                         // a dent, its far lip catching the light
  const L = DENTS[Land.id]; if (L[big]) return L[big];
  const w = big ? 8 : 3, h = big ? 4 : 2, c = L[big] = document.createElement('canvas'); c.width = w; c.height = h + 1; const x = c.getContext('2d'); x.fillStyle = Land.snow ? '#74879e' : '#94703f'; x.fillRect(0, 0, w, h); x.fillStyle = Land.snow ? '#e6eef6' : '#e6c88c'; x.fillRect(0, h, w, 1); return c;
}
const MUD = []; function mud(big) { let c = MUD[big]; if (!c) { c = MUD[big] = document.createElement('canvas'); const w = big ? 9 : 4, h = big ? 5 : 3, g = (c.width = w, c.height = h, c.getContext('2d')); g.fillStyle = 'rgba(38,26,16,.62)'; g.fillRect(1, 0, w - 2, h); g.fillRect(0, 1, w, h - 2); g.fillStyle = 'rgba(20,14,10,.5)'; g.fillRect(1, 1, w - 2, 1); } return c; }
export function drawPrints(ctx, now, see, wet = false) {
  for (const p of Prints.list) { const a = now - p.t; if (a > 6 || a < 0 || !see(p.x, p.y, 8)) continue; const c = wet ? mud(p.big ? 1 : 0) : dent(p.big ? 1 : 0); ctx.globalAlpha = 0.85 * Math.min(1, (6 - a) / 3); ctx.drawImage(c, p.x - (c.width >> 1), p.y - (c.height >> 1)); }
  ctx.globalAlpha = 1;
}
