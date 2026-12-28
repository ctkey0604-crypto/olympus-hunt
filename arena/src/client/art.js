// PIXEL ART, drawn in code the Olympus Hunt way: sprites are text grids, one letter = one pixel, '.' = empty,
// and a dark outline is added around every sprite automatically. Swap any grid for your own art.

// (perf.js first of all: it may change how every canvas is made)
import { CPU_DRAW } from './perf.js';
import { Land, SNOW } from './land.js';
void CPU_DRAW;
export const OUTLINE = '#140d0b';
export const INK = '#1a1210';
export const PAL = {
  k: '#1a1210', K: '#3a2a22', s: '#e8b796', S: '#b97f5f', w: '#f3e9d4', W: '#c2b293',
  r: '#c0412e', R: '#7f2618', o: '#d9822b', O: '#9c5419', y: '#e9c04f', Y: '#a8842a',
  b: '#4f8fc7', B: '#2c5684', g: '#7fa548', G: '#4e6e2b', n: '#8a5a34', N: '#5a3a22',
  h: '#a7adb3', H: '#636a72', c: '#57c2b0', C: '#2c7a70', p: '#9a6bc0', P: '#5a3b78',
};

// A small hash of two numbers (where each tree's shadow sits, and the like): the same everywhere it's used.
export const h2 = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); return (h ^ (h >>> 15)) >>> 0; };
export function mkCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined' && !mkCanvas.dom) return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
mkCanvas.dom = true;    // plain canvases: some phones can't turn an OffscreenCanvas into an image for the HUD
const cx2 = c => c.getContext('2d');
// A sprite's pixels, read through a scratch canvas made for reading (so the sprite itself stays fast to draw, and the
// browser doesn't warn about repeated read-backs).
let readC = null;
export function pixelsOf(src) {
  const w = src.width, h = src.height;
  if (!readC) readC = mkCanvas(1, 1);
  if (readC.width < w || readC.height < h) { readC.width = Math.max(readC.width, w); readC.height = Math.max(readC.height, h); }
  const x = readC.getContext('2d', { willReadFrequently: true });
  x.clearRect(0, 0, w, h); x.drawImage(src, 0, 0);
  return x.getImageData(0, 0, w, h).data;
}

// A sprite's pixels, worked out in memory (one colour per character of its rows, an outline round it): far quicker than
// a canvas call per pixel, and the picture is the same. (A fighter is about 70 frames, each also flipped and in white.)
const RGBA = new Map(), probe = { x: null };
function rgba(col) {
  let v = RGBA.get(col);
  if (v !== undefined) return v;
  const m = /^#([0-9a-f]{6})$/i.exec(col) || /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(col);
  if (m && m[1].length === 6) { const n = parseInt(m[1], 16); v = (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | ((n >> 16) & 0xff)) >>> 0; }
  else if (m) { const r = parseInt(m[1] + m[1], 16), g = parseInt(m[2] + m[2], 16), b = parseInt(m[3] + m[3], 16); v = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0; }
  else {                                                   // anything else (a named colour, rgb()): let a canvas say
    const x = probe.x || (probe.x = cx2(mkCanvas(1, 1))); x.clearRect(0, 0, 1, 1); x.fillStyle = col; x.fillRect(0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data; v = ((d[3] << 24) | (d[2] << 16) | (d[1] << 8) | d[0]) >>> 0;
  }
  RGBA.set(col, v);
  return v;
}
export function spritePixels(rows, pal = PAL, outline = OUTLINE) {   // ('.': nothing there; '_': nothing, and no outline either)
  const h = rows.length, w = Math.max(...rows.map(r => r.length)), W = w + 2, H = h + 2, px = new Uint32Array(W * H);
  const filled = (i, j) => j >= 0 && j < h && i >= 0 && i < rows[j].length && rows[j][i] !== '.' && rows[j][i] !== '_';
  if (outline) {
    const o = rgba(outline);
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
      if (filled(i, j) || (rows[j] && rows[j][i] === '_')) continue;
      if (filled(i - 1, j) || filled(i + 1, j) || filled(i, j - 1) || filled(i, j + 1)) px[(j + 1) * W + i + 1] = o;
    }
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < rows[j].length; i++) {
    const ch = rows[j][i]; if (ch === '.' || ch === '_') continue;
    px[(j + 1) * W + i + 1] = rgba(pal[ch] || '#f0f');
  }
  return { w: W, h: H, px };
}
// A canvas from pixels; flip: mirrored left to right; white: every pixel that shows, white (a fighter's hit flash).
export function pixelCanvas(P, flip = false, white = false) {
  const c = mkCanvas(P.w, P.h), x = cx2(c), img = x.createImageData(P.w, P.h), out = new Uint32Array(img.data.buffer);
  for (let j = 0; j < P.h; j++) for (let i = 0; i < P.w; i++) {
    const v = P.px[j * P.w + (flip ? P.w - 1 - i : i)];
    out[j * P.w + i] = white && v >>> 24 ? (v & 0xff000000) | 0xffffff : v;
  }
  x.putImageData(img, 0, 0);
  return c;
}
export function makeSprite(rows, pal = PAL, outline = OUTLINE) { return pixelCanvas(spritePixels(rows, pal, outline)); }
export function flipCanvas(src) { const c = mkCanvas(src.width, src.height), x = cx2(c); x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); return c; }
export function solidCanvas(src, color) { const c = mkCanvas(src.width, src.height), x = cx2(c); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c; }
// A pixel sprite turned by any angle (nearest pixel, so it stays crisp), on a square canvas big enough for any turn,
// centred. The canvas turns it itself: reading the pixels back to turn them by hand was slow (24 of these per fighter).
export function rotPixels(src, ang) {
  const w = src.width, h = src.height, S = Math.ceil(Math.hypot(w, h)) | 1, c = mkCanvas(S, S), x = cx2(c);
  x.imageSmoothingEnabled = false;
  x.translate(S / 2, S / 2); x.rotate(ang); x.drawImage(src, -w / 2, -h / 2);
  return c;
}
export function rotCanvas(src) { const c = mkCanvas(src.height, src.width), x = cx2(c); x.translate(src.height, 0); x.rotate(Math.PI / 2); x.drawImage(src, 0, 0); return c; }

// ---- drawing helpers that keep pixels crisp ----
export function ellipse(x, cx, cy, rx, ry, col) {
  x.fillStyle = col;
  let was = -1, top = 0, n = 0;                         // (rows of the same width go down as one block)
  for (let dy = -ry; dy <= ry; dy++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)));
    if (w === was) { n++; continue; }
    if (n) x.fillRect(Math.round(cx - was), top, was * 2 + 1, n);
    was = w; top = Math.round(cy + dy); n = 1;
  }
  if (n) x.fillRect(Math.round(cx - was), top, was * 2 + 1, n);
}
// A one-pixel line (Bresenham), so lines at any angle stay pixel-sharp.
export function pline(x, x0, y0, x1, y1, col) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  x.fillStyle = col;
  for (let i = 0; i < 200; i++) {
    x.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
const hashi = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const seeded = s => { let t = s | 0; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };

/* ---------------------------------- CHESTS, CRATES, ITEMS ---------------------------------- */
const CHEST = ['.NNNNNNNNNN.', 'NnnnnnnnnnnN', 'NyyyyyyyyyyN', 'NnnnnyynnnnN', 'NnnnnyynnnnN', 'NnnnnnnnnnnN', 'NyyyyyyyyyyN', 'NnnnnnnnnnnN', 'NNNNNNNNNNNN'];
const CHEST_OPEN = ['.NNNNNNNNNN.', 'NyyyyyyyyyyN', 'NNNNNNNNNNNN', 'NkkkkkkkkkkN', 'NyyyyyyyyyyN', 'NnnnnnnnnnnN', 'NyyyyyyyyyyN', 'NnnnnnnnnnnN', 'NNNNNNNNNNNN'];
const CHEST_PALS = {
  chest: {},
  big: { n: '#c9a032', N: '#8f6c1c', y: '#fff0b0' },
};
export const CHESTS = {};
for (const [k, p] of Object.entries(CHEST_PALS)) {
  const pal = Object.assign({}, PAL, p);
  CHESTS[k] = { shut: makeSprite(CHEST, pal), open: makeSprite(CHEST_OPEN, pal) };
}
// The supply crate: planks, iron bands, a gold coin on the front (it was bought with coins).
// Bigger than a chest and braced with an X, so the two are never mixed up.
const CRATE = ['.wwwwwwwwwwwwww.', 'wBBBBBBBBBBBBBBw', 'wBBbbbbbbbbbbBBw', 'wBbBBbbbbbbBBbBw', 'wBbbbBByyBBbbbBw', 'wBbbbbyYYybbbbBw', 'wBbbbbyYyybbbbBw',
  'wBbbbBByyBBbbbBw', 'wBbBBbbbbbbBBbBw', 'wBBbbbbbbbbbbBBw', 'wBBBBBBBBBBBBBBw', '.wwwwwwwwwwwwww.'];
const CRATE_PAL = { w: '#7d8087', b: '#a87a48', B: '#6b4528', y: '#ebc152', Y: '#fff0b0' };
export const CRATE_SPR = makeSprite(CRATE, Object.assign({}, PAL, CRATE_PAL));
export const CRATE_OPEN = makeSprite(['.wwwwwwwwwwwwww.', 'wkkkkkkkkkkkkkkw', 'wkkkkkkkkkkkkkkw', 'wBBBBBBBBBBBBBBw', 'wBbBBbbbbbbBBbBw', 'wBbbbBBbbBBbbbBw', 'wBbBBbbbbbbBBbBw', 'wBBBBBBBBBBBBBBw', '.wwwwwwwwwwwwww.'],
  Object.assign({}, PAL, CRATE_PAL));

const ICONS = {
  dagger: ['.........', '.......w.', '......wW.', '.....wW..', '..y.wW...', '...yW....', '..ny.....', '.n.......', '.........'],
  sword:  ['........w', '.......wW', '......wW.', '.....wW..', '....wW...', '.y.wW....', '..yW.....', '.ny......', 'n.y......'],
  spear:  ['.......hw', '......hWh', '.......n.', '......n..', '.....n...', '....n....', '...n.....', '..n......', '.n.......'],
  axe:    ['...hhh...', '..hhhhh..', '..hWWn...', '...hn....', '...n.....', '..n......', '.n.......', 'n........'],
  bow:    ['..nnw...', '.n..w...', 'n...w...', 'n...w...', 'n...w...', 'n...w...', '.n..w...', '..nnw...'],
  mace:   ['....h.h..', '...hhhhh.', '....hWWhh', '...hhWhh.', '....hhhhh', '...n.h.h.', '..n......', '.n.......', 'n........'],
  scythe: ['..WWWWn..', '.hWhhhn..', 'hW...nn..', 'h....n...', '.....n...', '....n....', '....n....', '...n.....', '...n.....'],
  fists:  ['.s.s.s..', 'sssssss.', 'sSsSsSs.', 'sssssssS', 'SSSSsssS', '.ssSSssS', '..sssSS.', '..NnnN..', '..NnnN..'],   // a clenched fist and a leather cuff
  herb:   ['..g.g..', '.gGgGg.', 'gGgggGg', '.ggGgg.', '..yny..', '...n...', '..n.n..'],
  elixir: ['..NN..', '..ww..', '..ww..', '.rrrr.', 'rrwrrr', 'rrrrRr', '.rrRR.'],
  scraps: ['.nnnn..', 'nnNnnn.', 'nNnnNnn', '.nnnnNn', '..nnnn.'],
  plate:  ['y.....y', 'yyy.yyy', 'yYyyyYy', 'yyYyYyy', '.yyyyy.', '.yYyYy.', '..yyy..'],
  coins:  ['.yyy.', 'yYyyy', 'yyYyy', 'yyyYy', '.yyy.'],
  fire:   ['..yo..', '..oy..', '.kkkk.', 'RooooR', 'RoyyoR', 'RooooR', '.RRRR.'],
  wood:   ['..nnnnnn', '.nyynnnN', '.nyynnnN', 'nnnnnnN.', 'NNNNNN..'],
  stone:  ['..hhh..', '.hhWhhh', 'hhWhhhH', 'hhhhhH.', '.HHHH..'],
  build:  ['.HHHHH', '.hhhhH', '...n..', '...n..', '...n..', '...n..'],
  roll:   ['..hhhh....', '.h....h...', 'h......h..', 'h......h..', 'h....hhhhh', 'h.....hhh.', '.h.....h..', '..hhh.....'],   // round and over
};
const ICON_PAL = Object.assign({}, PAL, { h: '#a7adb3', H: '#636a72', W: '#d5dbe5' });
export const ITEM_SPR = {};
for (const [k, rows] of Object.entries(ICONS)) ITEM_SPR[k] = makeSprite(rows, ICON_PAL);
ITEM_SPR.ship = CRATE_SPR;
// Spell scrolls: a rolled parchment with a rune in the spell's colour.
export const SPELL_COL = { mend: '#7ad66a', fireball: '#ff7a2b', blink: '#b68cff', ward: '#ebc152', frost: '#8fd0ff', bolt: '#ff9a3c' };
export const STARRY = ['#fff6d0', '#ffd463', '#ff8a2b', '#d9493b'];   // the mortar's fire: the same as the turret's ember
for (const [s, col] of Object.entries(SPELL_COL)) ITEM_SPR['spell_' + s] = makeSprite(['.NnnnN.', 'Nwwwwwn', '.wcwcw.', '.wwcww.', '.wcwcw.', 'Nwwwwwn', '.NnnnN.'], Object.assign({}, ICON_PAL, { c: col, w: '#f0e4cc', n: '#b58a5a', N: '#6b4528' }));
// The Golem's own: its fist, its fire blast, and the giant itself, small.
ITEM_SPR.slam = makeSprite(['..aaaaaa..', '.aAaAaAaa.', 'aaAaAaAaaa', 'aaAaAaAaab', 'baaaaaaabb', 'bbaaaaabbb', '.bbbbbbbb.', '..nnnnnn..', '..nNnNnN..'], { a: '#c9bea6', A: '#8f8470', b: '#a99d86', n: '#ebc152', N: '#a8842a' });
ITEM_SPR.mortar = makeSprite(['......v..', '...v.vpv.', '..vpvpwv.', '.vpwpwpv.', '.vaaaapv.', '.ahhaaav.', '.ahaaaa..', '.aaaaab..', '..abbb...'], { v: '#d9493b', p: '#ff8a2b', w: '#ffd463', a: '#5a554f', h: '#aaa39a', b: '#3f3b37' });   // (its shell: iron, burning)
ITEM_SPR.spell_bolt = makeSprite(['....r....', '...rr....', '..rroo.r.', '.rroyorr.', '.royyoor.', 'rroywyorr', 'rroywyoor', '.rroyorr.', '..rrrrr..'], { r: '#d9493b', o: '#ff8a2b', y: '#ffd463', w: '#fff6d0' });
ITEM_SPR.mech = makeSprite(['...aaaa...', '...yaya...', '.aaaaaaaa.', 'aabbbbbbaa', 'ab.boob.ba', 'ab.byob.ba', 'ab.bbbb.ba', 'aa.a..a.aa', '..aa..aa..', '..aa..aa..'], { a: '#c9bea6', b: '#8f8470', y: '#ffd463', o: '#ff8a2b' });
export function itemSprite(item) { return ITEM_SPR[item.k === 'weapon' ? item.w : item.k === 'spell' ? 'spell_' + item.s : item.k]; }
const URLS = {};
// The same icons as pictures for the HUD (scaled up crisp by CSS).
export function iconURL(k) {
  if (URLS[k]) return URLS[k];
  const s = ITEM_SPR[k], c = document.createElement('canvas'); c.width = s.width; c.height = s.height;
  c.getContext('2d').drawImage(s, 0, 0);
  return (URLS[k] = c.toDataURL());
}

// The weapons for the menus and the match screen: the very same little pictures, each in the middle of a square of ICON pixels, so that one size fits them all. They're shown at a whole number
// of screen pixels to each of theirs, with hard edges (hud.js, sizeHud). (28 Dec: finer ones were tried; Connor wanted these, bigger and not blurry. Don't redraw them.)
export const ICON = 12;
export const ARMS_LIST = ['fists', 'dagger', 'sword', 'spear', 'axe', 'mace', 'scythe', 'bow'];
export function weaponURL(k) {
  const key = 'w:' + k; if (URLS[key]) return URLS[key]; const s = ITEM_SPR[k], c = document.createElement('canvas'); c.width = c.height = ICON;
  c.getContext('2d').drawImage(s, Math.floor((ICON - s.width) / 2), Math.floor((ICON - s.height) / 2)); return (URLS[key] = c.toDataURL());
}

/* ---------------------------------- THE WORLD'S TALL THINGS ---------------------------------- */
// In the snow most trees are pines, the rest bare birches (kind 1); each keeps its number, so its shadow, its stump and its fallen log match.
export const treeKind = v => (Land.snow ? (v % 3 === 1 ? 1 : 2) : Land.desert ? (v % 3 === 2 ? 2 : 1) : v % 3);   // (the desert: palms, and a cactus for each two of them)
const nature = k => (Land.id === 'green' ? '' : Land.id) + k;
// The same picture again, by its number: no name put together for every tree, every frame.
const QUICK = { green: {}, snow: {}, desert: {} };
const quick = (kind, v, make) => { const L = QUICK[Land.id], A = L[kind] || (L[kind] = []); return A[v] || (A[v] = make(v)); };
// Each is a small picture drawn once and reused, anchored at its base (ax, ay).
const SPR_CACHE = new Map();
function cached(key, w, h, ax, ay, draw) {
  let s = SPR_CACHE.get(key);
  if (!s) { const c = mkCanvas(w, h); draw(cx2(c), ax, ay); s = { c, ax, ay }; SPR_CACHE.set(key, s); }
  return s;
}
export const spritesKept = head => [...SPR_CACHE.keys()].filter(k => k.startsWith(head)).length;
export function dropSprites(head) { for (const k of SPR_CACHE.keys()) if (k.startsWith(head)) SPR_CACHE.delete(k); }
// A bare birch: pale bark with dark nicks, branches up and out, snow along the top of each.
function birch(x, sx, sy, R) {
  const arms = [[0, -14, -11, -27], [0, -17, 10, -30], [-1, -24, -7, -38], [1, -26, 6, -40], [-6, -21, -13, -22], [6, -24, 13, -25], [0, -30, 1, -43]];
  x.fillStyle = INK; x.fillRect(sx - 3, sy - 32, 6, 33);
  for (const [a, b, c, d] of arms) for (const [ox, oy] of [[-1, 0], [2, 0], [0, 1], [0, -2], [1, 1]]) pline(x, sx + a + ox, sy + b + oy, sx + c + ox, sy + d + oy, INK);
  for (const [a, b, c, d] of arms) { pline(x, sx + a, sy + b, sx + c, sy + d, '#a59d94'); pline(x, sx + a + 1, sy + b, sx + c + 1, sy + d, '#857c74'); pline(x, sx + a, sy + b - 1, sx + c, sy + d - 1, SNOW[0]); }
  x.fillStyle = '#cfc9c1'; x.fillRect(sx - 2, sy - 31, 4, 31); x.fillStyle = '#a59d94'; x.fillRect(sx + 1, sy - 31, 1, 31);
  for (let i = 0; i < 6; i++) { x.fillStyle = '#3d3632'; x.fillRect(sx - 2 + ((R() * 2) | 0), sy - 28 + i * 5, 2, 1); }
  x.fillStyle = SNOW[1]; x.fillRect(sx - 3, sy - 1, 6, 1);
}
// A palm: a leaning ringed trunk and a spray of fronds, lit from the top left; dates under some.
const FROND = ['#2f4a22', '#4a6a2c', '#6a8f3a', '#8fb04c'];
function frond(x, X, Y, dx, dy, droop) {                        // from the crown out, over and down
  for (const pass of [0, 1]) for (let i = 0; i <= 11; i++) {
    const k = i / 11, px = Math.round(X + dx * k), py = Math.round(Y + dy * k + droop * k * k), h = i < 2 ? 1 : i > 9 ? 2 : 3;
    if (!pass) { x.fillStyle = INK; x.fillRect(px - 1, py - 1, 3, h + 2); } else { x.fillStyle = dx < 0 || dy < -6 ? FROND[2] : FROND[1]; x.fillRect(px, py, 1, h); x.fillStyle = i % 3 ? FROND[3] : FROND[2]; x.fillRect(px, py, 1, 1); if (h > 2 && i % 2) { x.fillStyle = FROND[0]; x.fillRect(px, py + 2, 1, 1); } }
  }
}
function palm(x, sx, sy, v) {
  const lean = v % 2 ? 1 : -1, at = i => sx + Math.round(lean * 5 * (i / 28) ** 2), X = at(28), Y = sy - 29;
  for (let i = 0; i <= 28; i++) { x.fillStyle = INK; x.fillRect(at(i) - (i < 4 ? 4 : 3), sy - i, i < 4 ? 8 : 6, 1); }
  x.fillStyle = INK; x.fillRect(sx - 3, sy + 1, 6, 1);
  for (let i = 0; i <= 28; i++) { const w = i < 4 ? 6 : 4, l = at(i) - w / 2, ring = i % 4 === 0; x.fillStyle = ring ? '#6b4a2c' : '#a07848'; x.fillRect(l, sy - i, w, 1); x.fillStyle = ring ? '#8a6238' : '#c09a63'; x.fillRect(l, sy - i, 1, 1); x.fillStyle = '#6b4a2c'; x.fillRect(l + w - 1, sy - i, 1, 1); }
  for (const [a, b, c] of [[-5, -11, 6], [6, -11, 6], [-13, -7, 14], [13, -7, 14], [-14, 0, 13], [14, 0, 13], [-7, 3, 11], [8, 3, 11]]) frond(x, X, Y, a, b, c);
  ellipse(x, X, Y, 2, 2, FROND[1]); if (v % 3 === 0) for (const [a, b] of [[-3, 4], [2, 5], [0, 3]]) { ellipse(x, X + a, Y + b, 2, 2, INK); x.fillStyle = '#b5622c'; x.fillRect(X + a - 1, Y + b - 1, 2, 2); x.fillStyle = '#e09a4a'; x.fillRect(X + a - 1, Y + b - 1, 1, 1); }
}
// A cactus: a ribbed column and two arms, a flower on top of some.
function cactus(x, sx, sy, v) {
  const hi = v % 2, parts = [[-4, -34, 8, 35], [-12, hi ? -26 : -22, 5, 12], [-12, hi ? -17 : -13, 10, 5], [7, hi ? -20 : -28, 5, 12], [3, hi ? -11 : -19, 9, 5]];
  for (const [a, b, w, h] of parts) { x.fillStyle = INK; x.fillRect(sx + a - 1, sy + b, w + 2, h); x.fillRect(sx + a, sy + b - 1, w, h + 2); }
  for (const [a, b, w, h] of parts) { x.fillStyle = '#4c7a3c'; x.fillRect(sx + a, sy + b, w, h); }
  for (const [a, b, w, h] of parts) { if (h < 8) continue; x.fillStyle = '#6c9c4e'; x.fillRect(sx + a, sy + b + 1, 2, h - 2); x.fillStyle = '#8fbc66'; x.fillRect(sx + a, sy + b + 1, 1, h - 3); x.fillStyle = '#355a2c'; x.fillRect(sx + a + w - 2, sy + b + 1, 2, h - 1); if (w > 6) x.fillRect(sx, sy + b + 2, 1, h - 3); }
  for (let i = 0; i < 8; i++) { x.fillStyle = '#e6e0b8'; x.fillRect(sx + (i % 2 ? 1 : -2), sy - 31 + i * 4, 1, 1); }
  if (v % 4 < 2) { x.fillStyle = INK; x.fillRect(sx - 3, sy - 37, 6, 4); x.fillStyle = '#e0608a'; x.fillRect(sx - 2, sy - 36, 4, 2); x.fillStyle = '#ffd0dc'; x.fillRect(sx - 1, sy - 36, 1, 1); }
}
// shadow: false gives the tree with no shadow on the ground (for one that's falling over).
export const treeSprite = (v, shadow = true) => (shadow ? quick('tree', v, makeTree) : makeTree(v, false));
function makeTree(v, shadow = true) {
  return cached(nature('tree') + v + (shadow ? '' : 'ns'), 40, 52, 20, 47, (x, sx, sy) => {
    const kind = treeKind(v), R = seeded(v * 977 + 13);
    if (Land.desert) { (kind === 2 ? cactus : palm)(x, sx, sy, v); return; }
    if (kind === 2 && !Land.snow) { greenPine(x, sx, sy, v, R); return; }
    if (kind === 2) {                                 // pine
      /* (shadow: groundShadow) */
      x.fillStyle = INK; x.fillRect(sx - 2, sy - 6, 4, 7); x.fillStyle = '#5a3a22'; x.fillRect(sx - 1, sy - 6, 2, 6);
      for (let i = 0; i < 4; i++) {
        const y = sy - 6 - i * 7, w = 11 - i * 2;
        x.fillStyle = '#0e160a'; for (let k = 0; k < 9; k++) { const ww = Math.round((w * (k + 1)) / 9); x.fillRect(sx - ww - 1, y - 9 + k, ww * 2 + 2, 1); }
        for (let k = 0; k < 8; k++) { const ww = Math.round((w * (k + 1)) / 9); x.fillStyle = k < 2 ? '#3c6a30' : '#22391c'; x.fillRect(sx - ww, y - 8 + k, ww * 2, 1); x.fillStyle = '#2b4724'; x.fillRect(sx - ww, y - 8 + k, ww, 1); }
      }
      if (Land.snow) for (let i = 0; i < 4; i++) {        // snow lying on each tier: thick on the left, ragged below, the green showing under it
        const y = sy - 6 - i * 7, w = 11 - i * 2;
        for (let k = 0; k < 6 - (i < 1 ? 1 : 0); k++) { const ww = Math.round((w * (k + 1)) / 9), cut = k > 3 ? (R() * 3) | 0 : 0; x.fillStyle = SNOW[k < 2 ? 0 : 1]; x.fillRect(sx - ww + cut, y - 8 + k, ww + Math.round(ww * 0.45) - cut, 1); x.fillStyle = SNOW[2]; x.fillRect(sx + Math.round(ww * 0.45), y - 8 + k, Math.max(0, Math.ceil(ww * 0.3)), 1); }
      }
      return;
    }
    if (Land.snow) { birch(x, sx, sy, R); return; }
    leafy(x, sx, sy, GREENS[v % 9], R);
  });
}
// THE GREEN LAND'S TREES. Crowns are built out of clumps of leaves, back ones first, each round and lit from the top left with ragged edges, so no two kinds
// have the same outline: spreading oaks, tall airy birches with pale bark, a blossom tree now and then; and pines, spruces and firs (greenPine).
// c: shade, middle, light, brightest. at: the clumps (x, y from the crown's middle, how wide, how tall). bark: dark, middle, light.
const OAK = ['#2f4a1c', '#426628', '#568233', '#74a043'], BARK = ['#4e321d', '#6b4528', '#85603a'], PALE = ['#a39a8c', '#cfc8bb', '#e9e4da'];
const GREENS = {
  0: { c: OAK, cy: 23, bark: BARK, thick: 6, at: [[1, -8, 8, 6], [-8, -3, 6, 6], [8, -4, 6, 5], [-4, 3, 8, 5], [6, 3, 7, 5]] },
  3: { c: ['#33521f', '#4a7029', '#638d35', '#86ad4a'], cy: 25, bark: BARK, thick: 5, at: [[-2, -10, 6, 5], [5, -6, 7, 5], [-8, -2, 6, 5], [0, -1, 8, 6], [8, 3, 5, 4], [-5, 4, 6, 4]] },
  6: { c: ['#25472b', '#356238', '#4b7d45', '#6d9c55'], cy: 22, bark: BARK, thick: 6, at: [[0, -7, 10, 5], [-9, -1, 5, 5], [9, -1, 5, 5], [0, 2, 11, 6]] },
  1: { c: ['#59701f', '#7a942c', '#9db442', '#c6d266'], cy: 25, bark: PALE, thick: 4, pale: 1, at: [[0, -13, 5, 5], [-5, -7, 6, 5], [5, -6, 6, 5], [-3, 0, 7, 5], [5, 2, 6, 5]] },
  4: { c: ['#4d6b26', '#6a8c33', '#8bac45', '#b2cb63'], cy: 25, bark: PALE, thick: 4, pale: 1, at: [[1, -12, 6, 5], [-5, -5, 6, 6], [6, -3, 5, 6], [0, 2, 8, 5]] },
  7: { c: ['#8a4f66', '#c07f95', '#e6aebb', '#fbe3e6'], cy: 22, bark: ['#3d2a28', '#5c423c', '#7a5b50'], thick: 4, blossom: 1, at: [[0, -7, 8, 5], [-8, -2, 6, 5], [8, -3, 6, 5], [-3, 3, 7, 4], [6, 3, 6, 4]] },
};
function clump(x, X, Y, rx, ry, c, R) {
  ellipse(x, X, Y, rx, ry, c[0]); ellipse(x, X - 1, Y - 1, rx - 1, ry - 1, c[1]); ellipse(x, X - 2, Y - 2, Math.max(1, rx - 3), Math.max(1, ry - 3), c[2]);
  for (let i = 0, n = rx * ry * 0.55; i < n; i++) { const a = R() * 6.2832, d = Math.sqrt(R()), u = Math.cos(a) * d, w = Math.sin(a) * d, l = -u * 0.6 - w * 0.8 + (R() - 0.5) * 0.7; x.fillStyle = l > 0.55 ? c[3] : l > 0.15 ? c[2] : l > -0.3 ? c[1] : c[0]; x.fillRect(Math.round(X + u * rx), Math.round(Y + w * ry), R() < 0.4 ? 2 : 1, 1); }
}
function leafy(x, sx, sy, K, R) {
  const cy = sy - K.cy, t = K.thick, l = sx - (t >> 1), [bd, bm, bl] = K.bark, low = 18;
  x.fillStyle = INK; x.fillRect(l - 1, sy - low, t + 2, low + 1); x.fillRect(l - 2, sy - 2, t + 4, 3);                                         // the trunk, wider at the root
  x.fillStyle = bm; x.fillRect(l, sy - low, t, low); x.fillRect(l - 1, sy - 1, t + 2, 1); x.fillStyle = bl; x.fillRect(l, sy - low, 1, low); x.fillStyle = bd; x.fillRect(l + t - 1, sy - low, 1, low); if (t > 4) x.fillRect(l + 2, sy - 8, 1, 4);
  if (K.pale) for (let i = 0; i < 5; i++) { x.fillStyle = '#4a433d'; x.fillRect(l + ((R() * 3) | 0), sy - 3 - i * 3, 2, 1); }
  for (const [ox, oy, rx, ry] of K.at) ellipse(x, sx + ox, cy + oy, rx + 1, ry + 1, INK);
  for (const [ox, oy, rx, ry] of K.at) { x.globalAlpha = 0.45; ellipse(x, sx + ox + 1, cy + oy + 1, rx, ry, K.c[0]); x.globalAlpha = 1; clump(x, sx + ox, cy + oy, rx, ry, K.c, R); }     // (each clump shades the ones behind it)
  for (const [ox, oy, rx, ry] of K.at) for (let i = 0; i < 4; i++) { const an = 0.5 + R() * 2.2, X = Math.round(sx + ox + Math.cos(an) * (rx + 0.4)), Y = Math.round(cy + oy + Math.sin(an) * (ry + 0.4)); if (K.at.some(([a, b, c, d]) => ((X - sx - a) / (c + 1)) ** 2 + ((Y - cy - b) / (d + 1)) ** 2 < 0.98 && (a !== ox || b !== oy))) continue; x.fillStyle = INK; x.fillRect(X, Y, 1, 1); }   // ragged below
  if (K.blossom) for (let i = 0; i < 9; i++) { x.fillStyle = R() < 0.5 ? '#6d9a3e' : '#4f7a34'; const p = K.at[(R() * 5) | 0]; x.fillRect(Math.round(sx + p[0] + (R() - 0.5) * p[2] * 1.4), Math.round(cy + p[1] + (R() - 0.5) * p[3] * 1.4), 2, 1); }
}
function greenPine(x, sx, sy, v, R) {
  const n = v % 9, [tiers, wide, step, high, c] = n === 5 ? [5, 9, 6, 9, ['#1d3a30', '#285043', '#3a6a54', '#5a8a68']] : n === 8 ? [3, 13, 9, 13, ['#22391c', '#30502a', '#457038', '#6a934a']] : [4, 11, 7, 10, ['#1f351b', '#2b4a25', '#3d6532', '#5f8a43']];
  x.fillStyle = INK; x.fillRect(sx - 3, sy - 7, 6, 8); x.fillStyle = '#5a3a22'; x.fillRect(sx - 2, sy - 7, 4, 7); x.fillStyle = '#7a5232'; x.fillRect(sx - 2, sy - 7, 1, 7);
  for (let i = 0; i < tiers; i++) {
    const y = sy - 5 - i * step, w = Math.round(wide * (1 - i / (tiers + 0.9))) + 1, saw = k => ((k * 5 + i * 3 + n) % 4 === 0 ? 1 : (k * 3 + n) % 3 === 0 ? 0 : -1);
    for (let k = 0; k <= high; k++) { const ww = Math.max(1, Math.round((w * (k + 1)) / (high + 1)) + (k > 2 ? saw(k) : 0)); x.fillStyle = INK; x.fillRect(sx - ww - 1, y - high + k, ww * 2 + 2, 1); }
    for (let k = 0; k < high; k++) { const ww = Math.max(1, Math.round((w * (k + 1)) / (high + 1)) + (k > 2 ? saw(k) : 0)); x.fillStyle = c[0]; x.fillRect(sx - ww, y - high + k + 1, ww * 2, 1); x.fillStyle = c[1]; x.fillRect(sx - ww, y - high + k + 1, Math.round(ww * 1.3), 1); if (k > 1) { x.fillStyle = c[2]; x.fillRect(sx - ww, y - high + k + 1, Math.max(1, Math.round(ww * 0.55)), 1); } }
    for (let k = 0; k < w; k++) { const X = sx - w + 1 + ((R() * w * 1.7) | 0), Y = y - 1 - ((R() * (high - 3)) | 0); if (Math.abs(X - sx) < (w * (high - (y - Y))) / high) { x.fillStyle = X < sx ? c[3] : c[1]; x.fillRect(X, Y, 1, 2); } }      // needles catching the light
    x.fillStyle = INK; for (let k = -w + 2; k < w; k += 3) x.fillRect(sx + k, y, 1, 1);
  }
}
export const rockSprite = v => quick('rock', v, makeRockSprite);
function makeRockSprite(v) {
  return cached(nature('rock') + (v % 3), 32, 28, 16, 22, (x, sx, sy) => {
    if (Land.desert) { const b = v % 3 === 0, w = b ? 8 : 10, h = b ? 6 : 8, y = sy - (b ? 4 : 6); ellipse(x, sx, y, w + 1, h + 1, INK); ellipse(x, sx, y, w, h, '#8a5038'); ellipse(x, sx - 1, y - 1, w - 2, h - 2, '#a96a48'); ellipse(x, sx - 2, y - 3, w - 5, h - 5, '#c98a5e'); for (let i = 0; i < (b ? 2 : 3); i++) { x.fillStyle = '#744130'; x.fillRect(sx - w + 3 + i, y - 1 + i * 3, w * 2 - 6 - i * 2, 1); } x.fillStyle = '#e0ab7c'; x.fillRect(sx - (b ? 4 : 6), y - h + 2, b ? 4 : 6, 1); return; }
    if (v % 3 === 0) {
      /* (shadow: groundShadow) */
      ellipse(x, sx, sy - 4, 9, 7, INK); ellipse(x, sx, sy - 4, 8, 6, '#6f6a64'); ellipse(x, sx - 1, sy - 5, 6, 4, '#8d8780'); ellipse(x, sx - 2, sy - 7, 2, 1, '#aaa39a');
    } else {
      /* (shadow: groundShadow) */
      ellipse(x, sx, sy - 6, 11, 9, INK); ellipse(x, sx, sy - 6, 10, 8, v % 3 === 1 ? '#6d5d4b' : '#77716a'); ellipse(x, sx - 2, sy - 8, 7, 5, v % 3 === 1 ? '#857360' : '#a39d91');
      ellipse(x, sx - 4, sy - 11, 3, 1, v % 3 === 1 ? '#a08c74' : '#cfc9bc');
      pline(x, sx + 3, sy - 11, sx + 6, sy - 4, '#4e4235'); pline(x, sx - 6, sy - 3, sx - 1, sy - 2, '#4e4235');
    }
    if (Land.snow) { const b = v % 3 === 0, y = sy - (b ? 9 : 12), w = b ? 6 : 8; ellipse(x, sx, y + 1, w, 2, SNOW[2]); ellipse(x, sx - 1, y, w - 1, 2, SNOW[1]); ellipse(x, sx - 2, y - 1, w - 3, 1, SNOW[0]); x.fillStyle = SNOW[1]; x.fillRect(sx - w + 1, y + 2, 2, 2); x.fillRect(sx + 1, y + 2, 3, 1); }
  });
}
// A tree lying where it fell: a long log from the stump, its crown squashed flat on the ground at the far end.
// dir 1 lies to the right of the stump, -1 to the left. The anchor (ax, ay) is the stump end of the log.
export function fallenSprite(v, dir) {
  return cached(nature('fallen') + v + '_' + dir, 64, 30, dir > 0 ? 4 : 59, 22, (x, sx, sy) => {
    const kind = treeKind(v), G = !Land.snow && !Land.desert && GREENS[v % 9], olive = kind === 1 && !G, pine = kind === 2, R = seeded(v * 977 + 13);
    const X = (d) => sx + d * dir, len = pine ? 20 : 17, cx = X(len + 10), cy = sy - 4;
    if (Land.desert && pine) {                       // a cactus on its side
      ellipse(x, X(17), sy + 1, 19, 3, 'rgba(0,0,0,.28)'); const bar = (a, b, w, h) => { const l = Math.min(X(a), X(a + w)); x.fillStyle = INK; x.fillRect(l - 1, cy + b - 1, w + 2, h + 2); x.fillStyle = '#4c7a3c'; x.fillRect(l, cy + b, w, h); x.fillStyle = '#8fbc66'; x.fillRect(l, cy + b, w, 1); x.fillStyle = '#355a2c'; x.fillRect(l, cy + b + h - 1, w, 1); };
      bar(12, -9, 4, 7); bar(12, -9, 11, 4); bar(0, -3, 34, 7); return;
    }
    // shadow along the ground
    ellipse(x, X(len / 2 + 6), sy + 1, len / 2 + 14 | 0, 3, 'rgba(0,0,0,.28)');
    // the log
    const lo = Math.min(X(0), X(len)), hi = Math.max(X(0), X(len));
    x.fillStyle = INK; x.fillRect(lo, cy - 3, hi - lo + 1, 6);
    const bk = G ? G.bark : olive ? ['#5a4d3c', '#7a6a55', '#8f7f68'] : ['#4e321d', '#6b4528', '#8a5a34']; x.fillStyle = bk[1]; x.fillRect(lo, cy - 2, hi - lo + 1, 4);
    x.fillStyle = bk[0]; x.fillRect(lo, cy + 1, hi - lo + 1, 1);
    x.fillStyle = bk[2]; x.fillRect(lo, cy - 2, hi - lo + 1, 1);
    for (let i = 3; i < len; i += 5) { x.fillStyle = G && G.pale ? '#4a433d' : bk[0]; x.fillRect(X(i), cy - 1, 1, 1); }
    // the cut end, showing its rings
    x.fillStyle = INK; x.fillRect(X(0) - (dir > 0 ? 1 : 0), cy - 3, 2, 6);
    x.fillStyle = '#d8b98a'; x.fillRect(X(0) + (dir > 0 ? 0 : 0), cy - 2, 1, 4); x.fillStyle = '#b58a5a'; x.fillRect(X(0), cy - 1, 1, 2);
    // the crown, flattened
    if (pine) {
      for (let i = 0; i < 3; i++) { const px = X(len + 2 + i * 6); ellipse(x, px, cy, 6 - i, 5 - i, INK); }
      for (let i = 0; i < 3; i++) { const px = X(len + 2 + i * 6); ellipse(x, px, cy, 5 - i, 4 - i, i === 0 ? '#22391c' : '#2b4724'); x.fillStyle = '#3c6a30'; x.fillRect(px - 1, cy - 3 + i, 3, 1); if (Land.snow) { x.fillStyle = SNOW[0]; x.fillRect(px - 2, cy - 4 + i, 4, 1); x.fillStyle = SNOW[1]; x.fillRect(px - 3, cy - 3 + i, 5, 1); } }
    } else if (Land.desert) { for (const [a, b, c] of [[13, -9, 5], [16, -4, 5], [15, 1, 4], [5, -9, 3], [6, 3, 3]]) frond(x, X(len), cy, a * dir, b, c);
    } else if (Land.snow) {                          // a birch: its branches on the ground
      for (const [a, b] of [[14, -6], [16, 3], [9, -8], [18, -2]]) { pline(x, X(len - 2), cy + 1, X(len + a - 6), cy + b + 1, INK); pline(x, X(len - 2), cy, X(len + a - 6), cy + b, '#a59d94'); pline(x, X(len + 2), cy - 1, X(len + a - 6), cy + b - 1, SNOW[1]); }
    } else {
      const c = (G || GREENS[0]).c, at = [[-6, -3, 6, 4], [4, -4, 7, 4], [-4, 2, 7, 4], [6, 2, 6, 4]]; for (const [ox, oy, rx, ry] of at) ellipse(x, cx + ox, cy + oy, rx + 1, ry + 1, INK); for (const [ox, oy, rx, ry] of at) clump(x, cx + ox, cy + oy, rx, ry, c, R);
    }
  });
}
// What a felled tree leaves: a stump with its rings showing. Pines leave a thinner one.
export const stumpSprite = v => quick('stump', v, makeStumpSprite);
function makeStumpSprite(v) {
  return cached(nature('stump') + v % 9, 20, 16, 10, 12, (x, sx, sy) => {
    const kind = treeKind(v), olive = kind === 1, w = kind === 2 ? 2 : 3, birchy = !Land.snow && !Land.desert && v % 3 === 1 && v % 9 !== 7;
    /* (shadow: groundShadow) */
    x.fillStyle = INK; x.fillRect(sx - w - 1, sy - 5, w * 2 + 2, 6);
    x.fillStyle = birchy ? '#cfc8bb' : olive ? '#7a6a55' : '#6b4528'; x.fillRect(sx - w, sy - 3, w * 2, 3);
    x.fillStyle = birchy ? '#8a8175' : olive ? '#5a4d3c' : '#4e321d'; x.fillRect(sx + w - 1, sy - 3, 1, 3); x.fillRect(sx - w, sy - 1, w * 2, 1);
    ellipse(x, sx, sy - 5, w + 1, 1, INK); ellipse(x, sx, sy - 5, w, 1, '#d8b98a');
    x.fillStyle = '#b58a5a'; x.fillRect(sx - 1, sy - 5, 2, 1);
    x.fillStyle = Land.snow ? SNOW[0] : Land.desert ? '#8a8a45' : '#5a8634'; x.fillRect(sx - w - 2, sy, 1, 1); x.fillRect(sx + w + 1, sy - 1, 1, 2);   // a few shoots already
  });
}
// What a broken rock leaves: a little heap of stones you can walk over.
export const pebblesSprite = v => quick('pebbles', v, makePebblesSprite);
function makePebblesSprite(v) {
  return cached(nature('pebbles') + (v % 3), 24, 14, 12, 11, (x, sx, sy) => {
    const brown = v % 3 === 1, cols = Land.desert ? ['#8a5038', '#a96a48', '#c98a5e'] : brown ? ['#6d5d4b', '#857360', '#a08c74'] : ['#6f6a64', '#8d8780', '#aaa39a'];
    const stones = [[-5, -1, 2], [1, -2, 3], [5, 0, 2], [-1, 1, 2], [-3, -3, 1]];
    for (const [ox, oy] of stones) ellipse(x, sx + ox, sy + oy + 1, 2, 1, 'rgba(0,0,0,.25)');
    for (const [ox, oy, r] of stones) ellipse(x, sx + ox, sy + oy - 1, r + 1, Math.max(1, r - 1) + 1, INK);
    for (const [ox, oy, r] of stones) { ellipse(x, sx + ox, sy + oy - 1, r, Math.max(1, r - 1), cols[0]); x.fillStyle = cols[2]; x.fillRect(sx + ox - 1, sy + oy - 2, 1, 1); }
    x.fillStyle = cols[1]; x.fillRect(sx, sy - 3, 2, 1);
  });
}
export const bushSprite = v => quick('bush', v, makeBushSprite);
function makeBushSprite(v) {
  return cached(nature('bush') + (v % 4), 26, 22, 13, 17, (x, sx, sy) => {
    const R = seeded(v * 131 + 7), cols = Land.snow ? ['#23413a', '#2f5548', '#3f6a58', '#54826c'] : Land.desert ? ['#59602f', '#6f773a', '#8a9149', '#aeb064'] : ['#2f4720', '#3b5a26', '#4a6e2e', '#5f8a38'];
    /* (shadow: groundShadow) */
    const blobs = [[-5, -4, 6, 5], [4, -4, 6, 5], [0, -8, 7, 5], [-1, -2, 8, 4]];
    for (const [ox, oy, rx, ry] of blobs) ellipse(x, sx + ox, sy + oy, rx + 1, ry + 1, INK);
    for (const [ox, oy, rx, ry] of blobs) ellipse(x, sx + ox, sy + oy, rx, ry, cols[1]);
    for (const [ox, oy, rx, ry] of blobs) ellipse(x, sx + ox - 1, sy + oy - 1, rx - 2, ry - 2, cols[2]);
    for (let i = 0; i < 22; i++) { x.fillStyle = R() < 0.4 ? cols[3] : R() < 0.5 ? cols[0] : cols[2]; x.fillRect(Math.round(sx - 9 + R() * 18), Math.round(sy - 12 + R() * 11), 1, 1); }
    if (v % 4 === 3) for (let i = 0; i < 4; i++) { x.fillStyle = '#c0412e'; x.fillRect(Math.round(sx - 6 + R() * 12), Math.round(sy - 9 + R() * 6), 1, 1); }
    if (Land.snow) {                                      // a snowed-on holly: green below, snow on top, red berries
      for (const [ox, oy, rx] of [[-5, -8, 5], [4, -8, 5], [0, -12, 6]]) { ellipse(x, sx + ox, sy + oy + 1, rx - 1, 1, SNOW[2]); ellipse(x, sx + ox - 1, sy + oy, rx - 1, 1, SNOW[0]); }
      for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? '#d9493b' : '#a8322a'; x.fillRect(Math.round(sx - 8 + R() * 15), Math.round(sy - 6 + R() * 6), 1, 1); }
    }
  });
}
// A block of ruined wall. mask: which sides have more wall (1 north, 2 east, 4 south, 8 west).
export const WALL_H = 10;
export function wallSprite(mask, v, band = null, slit = false) {
  return cached((band ? '' : nature('')) + 'wall' + mask + '_' + (v % 4) + band + slit, 18, 30, 1, 27, (x, sx, sy) => {
    const top = sy - 16 - WALL_H, front = sy - WALL_H, R = seeded(v * 31 + mask);
    const L = '#bdb29b', M = '#a99d86', D = '#8f8470', E = '#77705f';
    const S = mask & 4;
    // top face
    x.fillStyle = M; x.fillRect(sx, top, 16, 16);
    x.fillStyle = L; for (let i = 0; i < 16; i += 8) x.fillRect(sx + ((i / 8) % 2) * 4, top + i + 1, 7, 6);
    x.fillStyle = '#c9bea6'; x.fillRect(sx + 9, top + 2, 5, 4);
    // the face toward you, unless more wall continues south
    if (!S) {
      x.fillStyle = D; x.fillRect(sx, front, 16, WALL_H);
      x.fillStyle = E; x.fillRect(sx, front + 4, 16, 1); x.fillRect(sx + 5, front, 1, 4); x.fillRect(sx + 11, front + 5, 1, 5);
      x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(sx, sy, 16, 2);
    }
    if (R() < 0.35) { x.fillStyle = '#6f8a3e'; for (let i = 0; i < 5; i++) x.fillRect(Math.round(sx + R() * 15), Math.round(top + R() * 15), 1, 1); }
    if (R() < 0.4) pline(x, sx + 3 + R() * 8, top + 2, sx + 5 + R() * 8, top + 9, '#8f8470');
    if (Land.snow && !band) { x.fillStyle = SNOW[1]; x.fillRect(sx, top + 1, 16, S ? 15 : 13); x.fillStyle = SNOW[0]; x.fillRect(sx + 1, top + 1, 11, 7); x.fillStyle = SNOW[2]; for (let i = 0; i < 16; i += 2) x.fillRect(sx + i, top + (S ? 15 : 13 + ((R() * 3) | 0)), 2, 1); if (!S) for (let i = 0; i < 4; i++) { x.fillStyle = SNOW[1]; x.fillRect(sx + 1 + i * 4, front, 2, 1 + ((R() * 3) | 0)); } }
    // outline on the open sides
    x.fillStyle = INK;
    if (!(mask & 1)) x.fillRect(sx, top - 1, 16, 1);
    if (!(mask & 2)) x.fillRect(sx + 16, top - 1, 1, (S ? 16 : 16 + WALL_H) + 1);
    if (!(mask & 8)) x.fillRect(sx - 1, top - 1, 1, (S ? 16 : 16 + WALL_H) + 1);
    if (!S) x.fillRect(sx - 1, sy, 18, 1); else x.fillRect(sx, sy - WALL_H, 0, 0);
    x.fillStyle = '#d4cab3'; if (!(mask & 1)) x.fillRect(sx, top, 16, 1);
    if (band && !S) { x.fillStyle = INK; x.fillRect(sx, front - 1, 16, 1); x.fillStyle = band; x.fillRect(sx, front, 16, 2); }
    if (slit) {                                         // an arrow slit: a dark slot through the stone
      x.fillStyle = INK; x.fillRect(sx + 7, top + 3, 2, 10);
      x.fillStyle = '#77705f'; x.fillRect(sx + 6, top + 3, 1, 10);
      if (!S) { x.fillStyle = INK; x.fillRect(sx + 7, front + 2, 2, WALL_H - 3); }
    }
  });
}
// WOODEN WALLS THAT JOIN UP, like Clash of Clans: each piece looks at its neighbours (mask: 1 north, 2 east, 4 south,
// 8 west) and draws one continuous palisade. Runs going left-right show their face of logs; runs going up-down show the
// tops of the logs as one line, with a post at each piece and the face only where the run ends. The canvas starts
// above the tile (walls stand taller than their tile): draw it at the tile's top-left minus (ax, ay).
export const PAL_H = 15;
const LOG = { seam: '#5a3a22', hi: '#a3713f', mid: '#8a5a34', tip: '#c09a63', top: '#6b4528', side: '#4e321d' };
function palFace(x, xa, xb, top, bl, band, inkL, inkR) {
  // a run of upright logs from xa to xb, standing on the line bl, their tips near top
  x.fillStyle = INK; x.fillRect(xa, bl, xb - xa, 1);
  for (let lx = xa; lx < xb; lx += 4) {
    const t = top - [0, 2, 1, 2][(lx >> 2) & 3], w = Math.min(4, xb - lx);
    x.fillStyle = INK; x.fillRect(lx, t - 1, w, bl - t + 1); if (w >= 3) { x.fillRect(lx + 1, t - 2, 2, 1); x.fillRect(lx + 2, t - 3, 1, 1); }
    x.fillStyle = LOG.mid; x.fillRect(lx + 1, t, Math.max(0, w - 1), bl - t);
    x.fillStyle = LOG.hi; x.fillRect(lx + 1, t, 1, bl - t);
    x.fillStyle = LOG.seam; x.fillRect(lx, t + 1, 1, bl - t - 1);
    if (w >= 3) { x.fillStyle = LOG.tip; x.fillRect(lx + 2, t - 2, 1, 2); x.fillRect(lx + 1, t - 1, 1, 1); }
  }
  if (inkL) { x.fillStyle = INK; x.fillRect(xa - 1, top - 3, 1, bl - top + 4); }
  if (inkR) { x.fillStyle = INK; x.fillRect(xb, top - 3, 1, bl - top + 4); }
  x.fillStyle = INK; x.fillRect(xa, bl - 10, xb - xa, 4); x.fillStyle = band; x.fillRect(xa, bl - 9, xb - xa, 2);
}
function palStrip(x, xa, xb, ya, yb, band) {
  // the tops of a north-south run of logs, seen from above
  x.fillStyle = INK; x.fillRect(xa - 1, ya, xb - xa + 2, yb - ya);
  x.fillStyle = LOG.top; x.fillRect(xa, ya, xb - xa, yb - ya);
  x.fillStyle = LOG.side; x.fillRect(xb - 2, ya, 2, yb - ya);
  for (let y = ya + ((3 - (ya % 3)) % 3); y < yb; y += 3) { x.fillStyle = LOG.hi; x.fillRect(xa + 1, y, xb - xa - 3, 1); x.fillStyle = LOG.tip; x.fillRect(xa + 3, y, 2, 1); }
}
export function palisadeTile(mask, band) {
  const H = PAL_H, oy = H + 16;
  return cached('pt' + mask + band, 18, oy + 18, 1, oy, (x, ax, ay) => {
    const bl = ay + 12, cx = ax + 8, N = mask & 1, E = mask & 2, S = mask & 4, W = mask & 8, lone = !(N || E || S || W);
    x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(ax + (W || lone ? 0 : 4), bl + 1, (E || lone ? 16 : 12) - (W || lone ? 0 : 4), 2);
    // An up-down run is one continuous line of log tops; posts stand only at corners, junctions and the near end.
    if (N) palStrip(x, cx - 4, cx + 4, bl - 16 - H + 1, bl - H + 1, band);
    if (W || lone) palFace(x, ax, cx - 4, bl - H + 1, bl, band, lone && !W, false);
    if (E || lone) palFace(x, cx + 4, ax + 16, bl - H + 1, bl, band, false, lone && !E);
    if (E || W || !S || lone) palFace(x, cx - 4, cx + 4, bl - H - 1, bl, band, !W && !lone, !E && !lone);   // the post, a little taller
    else if (!N) { palStrip(x, cx - 4, cx + 4, bl - H - 2, bl - H + 1, band); x.fillStyle = INK; x.fillRect(cx - 4, bl - H - 3, 8, 1); }   // the far end of a run: a rounded cap
  });
}
// A door in the palisade, turned to sit along its wall: a framed door facing you in a left-right wall, a hatch of
// planks seen from above in an up-down one. Open (a dark gap) while a teammate passes.
// turn: which way the wall runs, counting stone too (mask, for joining, only counts wood above and below).
export function doorTile(mask, open, band, turn = mask) {
  const H = PAL_H, oy = H + 16, upDown = !!((turn & 5) && !(turn & 10));
  return cached('dt' + mask + open + band + upDown + turn, 18, oy + 18, 1, oy, (x, ax, ay) => {
    const bl = ay + 12, cx = ax + 8;
    if (upDown) {
      // between stone blocks (drawn a little lower than logs), the hatch fills the gap down on the ground instead
      const stoneN = (turn & 1) && !(mask & 1), stoneS = (turn & 4) && !(mask & 4);
      if (mask & 1) palStrip(x, cx - 4, cx + 4, bl - 16 - H + 1, bl - 16 - H + 6, band);
      const ya = stoneN ? bl - 12 : bl - 16 - H + 6, yb = stoneS ? bl : bl - H + 1;
      if (open) { x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(cx - 4, ya, 8, yb - ya); }
      else {
        x.fillStyle = INK; x.fillRect(cx - 5, ya, 10, yb - ya);
        x.fillStyle = LOG.mid; x.fillRect(cx - 4, ya, 8, yb - ya);
        x.fillStyle = LOG.seam; x.fillRect(cx - 1, ya, 1, yb - ya);
        x.fillStyle = '#636a72'; x.fillRect(cx - 4, ya + 2, 8, 1); x.fillRect(cx - 4, yb - 3, 8, 1);
      }
      if (!(turn & 4)) palFace(x, cx - 4, cx + 4, bl - H - 1, bl, band, true, true);     // the post at the near end (none when the wall carries on)
      return;
    }
    const top = bl - H - 2;
    x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(ax, bl + 1, 16, 2);
    for (const px of [ax, ax + 13]) { x.fillStyle = INK; x.fillRect(px - (px === ax && !(mask & 8) ? 1 : 0), top - 2, 4, bl - top + 3); x.fillStyle = LOG.mid; x.fillRect(px + 1, top - 1, 2, bl - top + 1); x.fillStyle = LOG.hi; x.fillRect(px + 1, top - 1, 1, bl - top + 1); }
    x.fillStyle = INK; x.fillRect(ax, top - 1, 16, 4); x.fillStyle = band; x.fillRect(ax + 1, top, 14, 2);
    if (open) { x.fillStyle = '#2a1e19'; x.fillRect(ax + 4, top + 3, 9, bl - top - 3); x.fillStyle = '#6b4528'; x.fillRect(ax + 4, top + 3, 2, bl - top - 3); }
    else {
      x.fillStyle = INK; x.fillRect(ax + 3, top + 3, 11, bl - top - 2);
      x.fillStyle = LOG.mid; x.fillRect(ax + 4, top + 3, 9, bl - top - 3);
      x.fillStyle = '#6b4528'; x.fillRect(ax + 7, top + 3, 1, bl - top - 3); x.fillRect(ax + 10, top + 3, 1, bl - top - 3);
      x.fillStyle = '#636a72'; x.fillRect(ax + 4, top + 6, 9, 1); x.fillRect(ax + 4, bl - 4, 9, 1);
      x.fillStyle = '#c9a032'; x.fillRect(ax + 11, top + 9, 1, 2);
    }
  });
}
// BATTERED: any wall or building as it looks after a beating. lvl 1 to 3: logs snapped off short with raw pale wood at the break, stones cracked and
// knocked out, splinters and rubble at its foot; more the worse it is. char: how blackened by fire (0 to 3). Worked out from the whole one's own pixels
// the first time it's needed. through: more wall joins on above, so nothing is broken off its top there.
const HURT = new WeakMap();
let hurtMade = 0;
export function battered(s, lvl, seed, wood, char = 0, through = false, tall = 0) {
  let M = HURT.get(s.c); if (!M) HURT.set(s.c, M = new Map()); const key = lvl * 64 + (seed % 4) * 4 + char + (through ? 1024 : 0); const had = M.get(key); if (had) return (M.last = had);
  const now = performance.now(); if (now - hurtMade < 14) return M.last || s; hurtMade = now;          // (one new one a frame at most: a raid breaks a lot at once, and a Chromebook would stutter)
  const w = s.c.width, h = s.c.height, src = pixelsOf(s.c), px = new Uint8ClampedArray(src), R = seeded(seed % 4 * 977 + lvl * 13 + 5), at = (x, y) => (y * w + x) * 4;
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && px[at(x, y) + 3] > 200, set = (x, y, c) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = at(x, y), n = parseInt(c.slice(1), 16); px[i] = n >> 16; px[i + 1] = (n >> 8) & 255; px[i + 2] = n & 255; px[i + 3] = 255; }, gone = (x, y) => { if (on(x, y)) px[at(x, y) + 3] = 0; };
  const top = x => { for (let y = 0; y < h; y++) if (on(x, y)) return y; return -1; }, foot = x => { for (let y = h - 1; y >= 0; y--) if (on(x, y)) return y; return -1; };
  const raw = wood ? '#e6c48c' : '#d4cab3', dark = wood ? '#3a2416' : '#5d5648', cols = []; for (let x = 1; x < w - 1; x += wood ? 4 : 5) if (top(x + 1) >= 0) cols.push(x);
  // broken off at the top
  if (lvl && !tall) for (let n = [0, 1, 2, 4][lvl]; n > 0 && cols.length && !through; n--) {
    const x0 = cols.splice((R() * cols.length) | 0, 1)[0], t0 = top(x0 + 1), room = foot(x0 + 1) - t0, cut = Math.min(room - 7, Math.round(2 + lvl * 1.6 + R() * 3)); if (cut < 2) continue;
    for (let x = x0; x < x0 + (wood ? 4 : 5); x++) { const t = top(x); if (t < 0) continue; const e = t0 + cut + ((R() * 3) | 0) - 1; for (let y = t; y < e; y++) gone(x, y); if (on(x, e)) { set(x, e, INK); if (on(x, e + 1)) set(x, e + 1, raw); if (wood && R() < 0.6 && on(x, e + 2)) set(x, e + 2, raw); } }
  }
  if (lvl && !tall) for (let x = 0; x < w; x++) { const t = top(x); if (t < 0) continue; const a = top(x - 1), b = top(x + 1), n = Math.min(a < 0 ? 99 : a, b < 0 ? 99 : b); if (n < 99 && n > t + 2) for (let y = t; y < n - 1; y++) gone(x, y); }      // (no thin line left standing by a break)
  // a building: holes in its roof, dark inside, the rafters showing, tiles hanging at the edge
  if (tall && lvl) for (let n = lvl; n > 0; n--) {
    const X = (w * 0.24 + R() * w * 0.5) | 0, t = top(X); if (t < 0) continue; const Y = t + 4 + (R() * 7) | 0, rx = 2 + lvl * 0.8 + R() * 1.6, ry = 1.6 + lvl * 0.5 + R();
    for (let y = -6; y <= 6; y++) for (let x = -8; x <= 8; x++) { const d = (x / rx) ** 2 + (y / ry) ** 2 + (((x * 7 + y * 13 + n * 5) & 3) - 1.5) * 0.16; if (!on(X + x, Y + y) || !on(X + x, Y + y - 1) || !on(X + x - 1, Y + y) || !on(X + x + 1, Y + y)) continue; if (d < 1) set(X + x, Y + y, (x + 40) % 4 === 0 ? '#6b4528' : '#1c1512'); else if (d < 1.5 && R() < 0.6) set(X + x, Y + y, R() < 0.5 ? raw : dark); }
  }
  // splits and cracks down it, each with a lit edge
  for (let n = lvl + 1 + (tall ? 2 : 0); n > 0 && lvl; n--) { let x = 2 + (R() * (w - 4)) | 0, y = top(x); if (y < 0) continue; y += 2 + (R() * Math.max(1, foot(x) - y - 6)) | 0; for (let k = 3 + R() * (2 + lvl * 2); k > 0; k--) { if (on(x, y)) { set(x, y, dark); if (on(x + 1, y) && R() < 0.42) set(x + 1, y, raw); } y++; if (R() < (wood ? 0.25 : 0.6)) x += R() < 0.5 ? -1 : 1; } }
  // knocked right through, when it's nearly down
  if (lvl === 3) for (let n = tall ? 3 : 1; n > 0; n--) { const x = 4 + (R() * (w - 9)) | 0, t = top(x), f = foot(x); if (t < 0 || f - t < 12) continue; const y = t + 5 + (R() * (f - t - 11)) | 0; for (let a = -1; a <= 2; a++) for (let b = -1; b <= 2; b++) if (on(x + a, y + b)) set(x + a, y + b, a === -1 || b === -1 ? raw : '#1c1512'); }
  // splinters and rubble at the foot of it
  for (let n = lvl * 3; n > 0; n--) { const x = 1 + (R() * (w - 3)) | 0, f = foot(x); if (f > 2) { set(x, f, INK); set(x, f - 1, R() < 0.5 ? raw : wood ? '#a3713f' : '#a99d86'); if (wood) set(x + 1, f - 1, raw); } }
  if (char) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = at(x, y); if (!px[i + 3]) continue; const f = foot(x), k = Math.min(0.86, (0.22 + 0.2 * char) * (0.72 + 0.5 * R()) + (y < f - 9 ? 0.08 * char : 0)); for (let q = 0; q < 3; q++) px[i + q] = px[i + q] * (1 - k) + [30, 24, 24][q] * k; }
  const c = mkCanvas(w, h); cx2(c).putImageData(new ImageData(px, w, h), 0, 0); const out = { ...s, c }; M.set(key, out); return (M.last = out);
}
// A door in an up-down wall of stone: a stone block like its neighbours (same top and front as wallSprite), with a
// passage straight through it from side to side, stone posts north and south of it, and the wooden door standing in
// the passage (seen from above: its top edge, a thick plank with iron studs). Open (a teammate passing): the door
// swings back against the post and the passage shows. S: more stone south (no front face then). Drawn at the tile's
// bottom-left, like a stone wall.
export function doorBlock(open, band, S) {
  return cached('db2' + open + band + S, 18, 30, 1, 27, (x, sx, sy) => {
    const top = sy - 16 - WALL_H, front = sy - WALL_H;
    const L = '#bdb29b', M = '#a99d86', D = '#8f8470', E = '#77705f';
    x.fillStyle = INK; x.fillRect(sx - 1, top - 1, 18, (S ? 16 : 16 + WALL_H) + 2);
    // the stone around the passage: posts north and south
    x.fillStyle = M; x.fillRect(sx, top, 16, 16);
    x.fillStyle = L; x.fillRect(sx + 1, top + 1, 6, 3); x.fillRect(sx + 9, top + 1, 6, 3); x.fillRect(sx + 3, top + 12, 6, 3); x.fillRect(sx + 11, top + 12, 4, 3);
    x.fillStyle = '#c9bea6'; x.fillRect(sx, top, 16, 1);
    // the passage through the wall, side to side, in shadow
    const p0 = top + 5, p1 = top + 11;
    x.fillStyle = INK; x.fillRect(sx, p0 - 1, 16, 1); x.fillRect(sx, p1, 16, 1);
    x.fillStyle = '#3a2a22'; x.fillRect(sx, p0, 16, p1 - p0);
    x.fillStyle = '#2a1e19'; x.fillRect(sx, p0, 16, 2);                         // the lintel's shadow
    // the team's colour on the posts, so you can tell whose door it is
    x.fillStyle = band; x.fillRect(sx + 1, p0 - 3, 14, 1); x.fillRect(sx + 1, p1 + 1, 14, 1);
    if (open) {                                       // swung back against the north post
      x.fillStyle = INK; x.fillRect(sx + 2, p0, 2, p1 - p0);
      x.fillStyle = '#6b4528'; x.fillRect(sx + 2, p0, 1, p1 - p0);
    } else {                                          // standing across the passage
      x.fillStyle = INK; x.fillRect(sx + 6, p0, 5, p1 - p0);
      x.fillStyle = LOG.mid; x.fillRect(sx + 7, p0, 3, p1 - p0);
      x.fillStyle = LOG.hi; x.fillRect(sx + 7, p0, 1, p1 - p0);
      x.fillStyle = '#8a9098'; x.fillRect(sx + 8, p0 + 1, 1, 1); x.fillRect(sx + 8, p1 - 2, 1, 1);   // iron studs
    }
    if (!S) {                                         // the face toward you: stone, like the stone walls, with the band
      x.fillStyle = D; x.fillRect(sx, front, 16, WALL_H);
      x.fillStyle = E; x.fillRect(sx, front + 4, 16, 1); x.fillRect(sx + 5, front, 1, 4); x.fillRect(sx + 11, front + 5, 1, 5);
      x.fillStyle = INK; x.fillRect(sx, front - 1, 16, 1); x.fillStyle = band; x.fillRect(sx, front, 16, 2);
      x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(sx, sy + 1, 16, 2);
    }
  });
}
// The old single-piece names, for the build bar's pictures.
export const palisadeSprite = (v, band) => palisadeTile(10, band);
export const doorSprite = (open, band) => doorTile(10, open, band);
// The Hearth: a ring of stones under the team's banner. The fire in it is drawn every frame.
export function hearthSprite(band) {
  return cached('hearth' + band, 34, 46, 17, 40, (x, sx, sy) => {
    x.fillStyle = INK; x.fillRect(sx + 13, sy - 36, 3, 33); x.fillStyle = '#7a5232'; x.fillRect(sx + 14, sy - 35, 1, 31); x.fillStyle = '#ebc152'; x.fillRect(sx + 13, sy - 37, 3, 2);   // its flagpole, clear of the fire (the flag itself flies: hearthFlag)
    ellipse(x, sx, sy - 1, 14, 7, 'rgba(0,0,0,.3)'); ellipse(x, sx, sy - 3, 11, 6, '#2a1e19');                  // a bed of ash and coals
    const R = seeded(5), stone = i => { const a = (i / 13) * Math.PI * 2 + 0.24, X = Math.round(sx + Math.cos(a) * 11.5), Y = Math.round(sy - 3 + Math.sin(a) * 6), w = 5 + (R() * 2 | 0), big = Math.sin(a) > 0 ? 1 : 0; x.fillStyle = INK; x.fillRect(X - (w >> 1) - 1, Y - 2 - big, w + 2, 5 + big); x.fillStyle = R() < 0.5 ? '#8d8780' : '#77716a'; x.fillRect(X - (w >> 1), Y - 1 - big, w, 3 + big); x.fillStyle = '#b5aea2'; x.fillRect(X - (w >> 1), Y - 1 - big, w - 1, 1); x.fillStyle = '#5a554f'; x.fillRect(X - (w >> 1), Y + 1, w, 1); };
    const ring = [...Array(13).keys()].sort((a, b) => Math.sin(a / 13 * 6.2832 + 0.24) - Math.sin(b / 13 * 6.2832 + 0.24)); for (const i of ring.slice(0, 6)) stone(i);                      // big stones round it, the back ones first
    const log = (x0, y0, x1, y1) => { for (const [d, c] of [[-1, INK], [2, INK], [0, '#7a5232'], [1, '#4e321d']]) pline(x, sx + x0, sy + y0 + d, sx + x1, sy + y1 + d, c); };
    log(-9, -4, 2, -13); log(9, -4, -2, -13); log(-6, -2, 1, -12); log(6, -2, 0, -12); x.fillStyle = '#ff8a2b'; for (const [a, b] of [[-4, -4], [0, -3], [3, -5], [-1, -6], [5, -3]]) x.fillRect(sx + a, sy + b, 2, 1);   // logs leaning together, coals under them
    for (const i of ring.slice(6)) stone(i);
  });
}
// The team's flag, flying beside the fire and never behind it. x, y: the top of the cloth, at the pole. A loop of 12 pictures, each made once: one drawing call a frame.
export function hearthFlag(ctx, x, y, t, col, shade, light) {
  const f = ((Math.floor(t * 10.5) % 12) + 12) % 12, s = cached('hflag' + col + f, 16, 16, 0, 3, (g, X, Y) => {
    const n = 13, at = i => Math.round(Math.sin(f / 12 * 6.2832 - i * 0.55) * 1.3 * i / 12); g.fillStyle = INK; for (let i = 0; i <= n; i++) g.fillRect(X + i, Y + at(Math.min(i, n - 1)) - 1, 1, 11);
    for (let i = 0; i < n; i++) { const top = Y + at(i), cut = i > 9 ? i - 9 : 0; g.fillStyle = at(i) > at(i + 1) ? light : at(i) < at(i + 1) ? shade : col; g.fillRect(X + i, top, 1, 9); if (cut) { g.fillStyle = INK; g.fillRect(X + i, top + 5 - cut, 1, cut * 2 - 1); } }
  });
  ctx.drawImage(s.c, Math.round(x) - s.ax, Math.round(y) - s.ay);
}
// THE 2x2 BUILDINGS, seen a little from above like everything else. The canvas puts the footprint's left edge at
// x = 4 and its bottom edge at y = 61 (ax, ay), so it draws at the building's top-left tile like any piece.
// col / shade / light: the team's colours, on roofs, banners and trim.
function box(x, l, t, r, b, fill, ink = true) { if (ink) { x.fillStyle = INK; x.fillRect(l - 1, t - 1, r - l + 2, b - t + 2); } x.fillStyle = fill; x.fillRect(l, t, r - l, b - t); }
function roof(x, l, r, top, bot, col, shade, light) {   // a hipped roof: narrower at the ridge, tiled rows
  const h = bot - top;
  for (let k = 0; k <= h; k++) {
    const inset = Math.round(((h - k) / h) * 5), y = top + k;
    x.fillStyle = INK; x.fillRect(l + inset - 1, y, r - l - inset * 2 + 2, 1);
    x.fillStyle = k === 0 ? light : k % 3 === 2 ? shade : col; x.fillRect(l + inset, y, r - l - inset * 2, 1);
  }
  x.fillStyle = INK; x.fillRect(l - 1, bot + 1, r - l + 2, 1);
}
function planks(x, l, t, r, b, base, dark) {
  box(x, l, t, r, b, base);
  x.fillStyle = dark; for (let y = t + 3; y < b; y += 4) x.fillRect(l, y, r - l, 1);
  for (let y = t; y < b; y += 4) x.fillRect(l + ((y * 7) % (r - l - 2)) + 1, y, 1, 3);
}
function stones(x, l, t, r, b) {
  box(x, l, t, r, b, '#a99d86');
  x.fillStyle = '#8f8470'; for (let y = t + 4; y < b; y += 5) x.fillRect(l, y, r - l, 1);
  for (let y = t, row = 0; y < b; y += 5, row++) for (let xx = l + (row % 2 ? 3 : 6); xx < r; xx += 7) x.fillRect(xx, y, 1, Math.min(4, b - y));
  x.fillStyle = '#c9bea6'; x.fillRect(l, t, r - l, 1);
}
// The Mortar's barrel: short and fat, tilted up over its bed, to the side it's aimed at (-2 .. 2 steps; 0 stands a little steeper). `mortarMouth`:
// where its mouth is, from the building's bottom left.
const TILT = { '-2': -0.85, '-1': -0.62, 0: 0.45, 1: 0.62, 2: 0.85 }, BARREL = 15, BREECH = 11;
export const mortarMouth = lean => [16 + Math.round(Math.sin(TILT[lean]) * BARREL), -BREECH - Math.round(Math.cos(TILT[lean]) * BARREL)];
// u: how far along the barrel, v: how far across it; `e` 1 is the ink edge.
function barrelShape(lean) {
  const s = Math.sin(TILT[lean]), c = Math.cos(TILT[lean]), wide = u => (u > BARREL - 4 ? 9.4 : u < 0 ? Math.sqrt(Math.max(0, 64 - u * u)) : 8);
  return { at: (X, Y) => [X * s - Y * c, X * c + Y * s], hole: (u, v) => (v / 6.2) ** 2 + ((u - BARREL) / 2.6) ** 2,
    body: (u, v, e) => (u > -8 - e && u <= BARREL && Math.abs(v) <= wide(u) + e) || (v / (9.4 + e)) ** 2 + ((u - BARREL) / (4 + e)) ** 2 <= 1 };
}
// Where fire in the barrel can be seen, from the building's bottom left: inside the mouth and up out of it, never over the near lip or the iron's
// sides. `low`: how far down the mouth goes (the fire's foot).
const FIRE_IN = new Map();
export function mortarFire(lean) {
  let F = FIRE_IN.get(lean); if (F) return F;
  const { at, body, hole } = barrelShape(lean), path = new Path2D(), top = -34; let low = -99;
  for (let X = -24; X <= 24; X++) {
    let y = null, iron = null;                         // the lowest of the mouth in this column; where the iron starts
    for (let Y = -30; Y <= 12; Y++) { const [u, v] = at(X, Y); if (hole(u, v) <= 0.72) y = Y; if (iron === null && body(u, v, 1.1)) iron = Y; }
    const end = y !== null ? y + 1 : iron !== null ? iron : 0; if (y !== null) low = Math.max(low, y + 1);
    path.rect(16 + X, top - BREECH, 1, end - top);
  }
  FIRE_IN.set(lean, F = { path, low: low - BREECH }); return F;
}
const BORE = [['#1f1715', '#1f1715', '#1f1715'], ['#7a2a1a', '#4a1a12', '#1f1715'], ['#ffb03c', '#d9493b', '#7a2418']];   // (down the barrel, from the middle out: cold after a shot, warming, loaded and burning)
function barrel(x, mid, bot, lean, col, shade, light, hot) {
  const { at, body, hole: holeAt } = barrelShape(lean), put = (X, Y, k) => { x.fillStyle = k; x.fillRect(mid + X, bot - BREECH + Y, 1, 1); };
  for (let Y = -30; Y <= 12; Y++) for (let X = -24; X <= 24; X++) {
    const [u, v] = at(X, Y); if (!body(u, v, 1.1)) continue;
    const lip = (v / 9.4) ** 2 + ((u - BARREL) / 4) ** 2, hole = holeAt(u, v), team = u >= 3 && u < 8, band = u > BARREL - 4 || (u >= 0 && u < 2);
    put(X, Y, !body(u, v, 0) ? INK : hole <= 1 ? (hole > 0.72 ? INK : BORE[hot][hole < 0.16 ? 0 : hole < 0.42 ? 1 : 2]) : lip <= 1 ? '#8d8780' : team ? (v < -5 ? light : v < 3 ? col : shade) : v < -5 ? '#aaa39a' : v < 3 ? (band ? '#5a554f' : '#77716a') : band ? '#3f3b37' : '#5a554f');
  }
}
// lean, hot: a Mortar's (the way it's aimed; how far it has loaded, 0 to 2: BORE).
// odds: which of its three sets of odds and ends it has about it (by where it stands, so a fort isn't three copies of one house).
export function buildingSprite(kind, col, shade, light, lean = 0, hot = 0, odds = 0) {
  if (kind === 'mech') return { c: mechSprite('front', 0, 0, col, shade, light).c, ax: 14, ay: 60 };   // (the build bar and the preview)
  return cached('bld' + kind + col + (lean || '') + (hot ? 'hot' + hot : '') + (odds ? 'o' + odds : ''), 40, 64, 4, 61, (x, sx, sy) => {
    const L = sx, R = sx + 32, B = sy, mid = sx + 16;
    ellipse(x, mid + 1, B, 17, 4, 'rgba(0,0,0,.3)');
    if (kind === 'armory') {                           // a stone hall, team roof, crossed swords over the door
      stones(x, L + 2, B - 19, R - 2, B);
      roof(x, L, R, B - 38, B - 20, col, shade, light);
      box(x, mid - 4, B - 10, mid + 4, B, '#6b4528'); x.fillStyle = '#4e321d'; x.fillRect(mid, B - 10, 1, 10);
      pline(x, mid - 5, B - 17, mid + 3, B - 12, '#d5dbe5'); pline(x, mid + 5, B - 17, mid - 3, B - 12, '#d5dbe5');
      x.fillStyle = '#8a5a34'; x.fillRect(mid - 5, B - 17, 2, 2); x.fillRect(mid + 4, B - 17, 2, 2);
      box(x, L + 5, B - 14, L + 9, B - 10, '#2a1e19'); box(x, R - 9, B - 14, R - 5, B - 10, '#2a1e19');
    } else if (kind === 'mill') {                      // a plank shed with a saw wheel and a log pile
      planks(x, L + 6, B - 17, R - 2, B, '#8a5a34', '#6b4528');
      roof(x, L + 4, R, B - 32, B - 18, '#6b4528', '#4e321d', '#8a5a34');
      x.fillStyle = col; x.fillRect(L + 9, B - 19, R - L - 13, 2);
      box(x, mid + 2, B - 11, mid + 8, B, '#3a2618');
      ellipse(x, L + 6, B - 10, 7, 7, INK); ellipse(x, L + 6, B - 10, 6, 6, '#b8bec8'); ellipse(x, L + 6, B - 10, 2, 2, '#6b6f75');
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; x.fillStyle = '#e6eaf0'; x.fillRect(Math.round(L + 6 + Math.cos(a) * 6), Math.round(B - 10 + Math.sin(a) * 6), 1, 1); }
      for (const [ox, oy] of [[R - 12, B - 3], [R - 6, B - 3], [R - 9, B - 7]]) { ellipse(x, ox, oy, 3, 3, INK); ellipse(x, ox, oy, 2, 2, '#8a5a34'); x.fillStyle = '#d8b98a'; x.fillRect(ox, oy, 1, 1); }
    } else if (kind === 'quarry') {                    // a crane over a pile of cut stone
      for (const [ox, oy, w] of [[L + 3, B - 8, 9], [L + 13, B - 8, 9], [L + 23, B - 8, 7], [L + 7, B - 15, 9], [L + 17, B - 15, 8], [L + 11, B - 21, 8]]) stones(x, ox, oy, ox + w, oy + 7);
      box(x, R - 6, B - 40, R - 4, B, '#6b4528');
      box(x, L + 8, B - 40, R - 4, B - 38, '#6b4528');
      x.fillStyle = '#c8b48a'; x.fillRect(L + 11, B - 37, 1, 12);
      box(x, L + 9, B - 26, L + 14, B - 22, '#a99d86');
      x.fillStyle = col; x.fillRect(R - 4, B - 39, 7, 4); x.fillStyle = shade; x.fillRect(R - 4, B - 36, 7, 1);
      pline(x, L + 26, B - 3, L + 31, B - 9, '#6b4528'); pline(x, L + 29, B - 10, L + 33, B - 7, '#b8bec8');
    } else if (kind === 'tower') {                     // four posts up to a lookout under a peaked roof, banner hung
      for (const lx of [L + 4, L + 26]) box(x, lx, B - 34, lx + 3, B, '#6b4528');
      for (const lx of [L + 10, L + 20]) box(x, lx, B - 34, lx + 3, B - 3, '#5a3a22');
      pline(x, L + 6, B - 4, L + 27, B - 26, '#4e321d'); pline(x, L + 27, B - 4, L + 6, B - 26, '#4e321d');
      planks(x, L + 1, B - 44, R - 1, B - 33, '#8a5a34', '#6b4528');
      x.fillStyle = INK; x.fillRect(L + 3, B - 54, 1, 10); x.fillRect(R - 4, B - 54, 1, 10);
      roof(x, L - 1, R + 1, B - 62, B - 54, col, shade, light);
      box(x, mid - 3, B - 33, mid + 3, B - 22, col); x.fillStyle = shade; x.fillRect(mid - 3, B - 24, 6, 2); x.fillStyle = light; x.fillRect(mid - 1, B - 31, 2, 3);
      x.fillStyle = INK; x.fillRect(mid - 1, B - 50, 3, 6); x.fillStyle = '#d9a27a'; x.fillRect(mid, B - 51, 1, 2);   // the archer
    } else if (kind === 'turret') {                    // a stone plinth and pillar, a bowl in the team's colour, an ember floating over it
      stones(x, L + 3, B - 10, R - 3, B); stones(x, L + 8, B - 28, R - 8, B - 10);
      box(x, L + 8, B - 22, R - 8, B - 18, col); x.fillStyle = shade; x.fillRect(L + 8, B - 19, 16, 1);
      for (const lx of [L + 5, R - 8]) { box(x, lx, B - 15, lx + 3, B - 10, '#4cc9e8'); x.fillStyle = '#bdf6ff'; x.fillRect(lx, B - 15, 1, 4); }   // crystals at its foot
      box(x, L + 4, B - 35, R - 4, B - 29, '#5a554f'); x.fillStyle = '#77716a'; x.fillRect(L + 4, B - 35, 24, 1); box(x, L + 2, B - 38, L + 6, B - 30, col); box(x, R - 6, B - 38, R - 2, B - 30, col);
      if (hot) { x.fillStyle = INK; x.fillRect(mid - 7, B - 37, 14, 2); x.fillStyle = '#3a2420'; for (const [dx, w] of [[-6, 3], [-2, 4], [3, 3]]) x.fillRect(mid + dx, B - 38, w, 2); }   // hot: only the coals in its bowl, the fire over them is drawn live (turretFire)
      else { ellipse(x, mid, B - 44, 8, 8, INK); ellipse(x, mid, B - 44, 7, 7, '#d9493b'); ellipse(x, mid, B - 44, 5, 5, '#ff8a2b'); ellipse(x, mid, B - 45, 3, 3, '#ffd463'); x.fillStyle = '#fff6d0'; x.fillRect(mid - 1, B - 47, 2, 2); }
    } else if (kind === 'mortar') {                    // a regular mortar: a short fat iron barrel tilted up on a timber bed, two shells beside it
      barrel(x, mid, B, lean, col, shade, light, hot);
      planks(x, L + 2, B - 7, R - 2, B, '#8a5a34', '#6b4528'); x.fillStyle = '#5a554f'; x.fillRect(L + 5, B - 7, 2, 7); x.fillRect(R - 7, B - 7, 2, 7);
      for (let k = 0; k < 7; k++) { x.fillStyle = INK; x.fillRect(mid - 9 + k, B - 7 - k, 20 - k * 2, 1); } for (let k = 0; k < 6; k++) { x.fillStyle = k < 5 ? '#8a5a34' : '#a8744a'; x.fillRect(mid - 8 + k, B - 7 - k, 18 - k * 2, 1); }   // the cheek that holds it
      ellipse(x, mid + 1, B - 9, 3, 3, INK); ellipse(x, mid + 1, B - 9, 2, 2, '#ebc152');                      // and its pin
      for (const dx of [-15, -8]) { const X = lean < 0 ? -dx : dx; ellipse(x, mid + X, B - 2, 4, 4, INK); ellipse(x, mid + X, B - 2, 3, 3, '#5a554f'); x.fillStyle = '#aaa39a'; x.fillRect(mid + X - 2, B - 4, 2, 1); }
    } else if (kind === 'outpost') {                   // a small camp: a team tent, a banner pole and a brazier
      for (let k = 0; k <= 14; k++) {
        const w = Math.round(k * 0.95), y = B - 18 + k;
        x.fillStyle = INK; x.fillRect(L + 12 - w - 1, y, w * 2 + 3, 1);
        x.fillStyle = col; x.fillRect(L + 12 - w, y, w + 1, 1); x.fillStyle = shade; x.fillRect(L + 13, y, w, 1);
      }
      x.fillStyle = '#2a1e19'; for (let k = 6; k <= 14; k++) x.fillRect(L + 12 - Math.round((k - 6) * 0.4), B - 18 + k, Math.round((k - 6) * 0.8) + 1, 1);
      box(x, R - 6, B - 38, R - 4, B, '#6b4528');
      box(x, R - 4, B - 37, R + 4, B - 29, col); x.fillStyle = light; x.fillRect(R - 3, B - 36, 3, 2); x.fillStyle = shade; x.fillRect(R - 4, B - 31, 8, 2);
      box(x, R - 13, B - 6, R - 7, B - 2, '#5a554f');
    }
    if (odds) dress(x, kind, odds, L, R, B, mid, col, shade);
  });
}
function barrelAt(x, X, B) { box(x, X, B - 7, X + 5, B, '#8a5a34'); x.fillStyle = '#a3713f'; x.fillRect(X, B - 7, 1, 7); x.fillStyle = '#5a554f'; x.fillRect(X, B - 6, 5, 1); x.fillRect(X, B - 2, 5, 1); x.fillStyle = '#c09a63'; x.fillRect(X, B - 7, 5, 1); }
function crateAt(x, X, B) { box(x, X, B - 6, X + 6, B, '#a3713f'); x.fillStyle = '#6b4528'; x.fillRect(X, B - 4, 6, 1); pline(x, X, B - 1, X + 5, B - 6, '#6b4528'); x.fillStyle = '#c09a63'; x.fillRect(X, B - 6, 6, 1); }
function dress(x, kind, odds, L, R, B, mid, col, shade) {
  const one = odds === 1;
  if (kind === 'armory') {
    if (one) { box(x, R - 9, B - 43, R - 5, B - 33, '#8f8470'); x.fillStyle = '#bdb29b'; x.fillRect(R - 9, B - 43, 4, 2); x.fillStyle = '#5d5648'; x.fillRect(R - 8, B - 39, 2, 1); barrelAt(x, R - 6, B); }              // a chimney, a barrel
    else { x.fillStyle = '#3b5a26'; for (let i = 0; i < 26; i++) { const k = (i * 7) % 13; x.fillStyle = i % 3 ? '#4a6e2e' : '#5f8a38'; x.fillRect(L + 1 + ((i * 5) % 6), B - 1 - k - ((i * 3) % 6), 2, 1); } for (const [X, c] of [[R - 7, '#b8bec8'], [R - 4, '#d5dbe5'], [R - 1, '#b8bec8']]) { x.fillStyle = INK; x.fillRect(X - 1, B - 13, 3, 13); x.fillStyle = '#8a5a34'; x.fillRect(X, B - 8, 1, 8); x.fillStyle = c; x.fillRect(X, B - 12, 1, 5); } }   // ivy up one side, spears leaning on the other
  } else if (kind === 'mill') {
    if (one) for (let i = 0; i < 4; i++) { box(x, L + 13, B - 1 - i * 2, R - 3, B - i * 2, i % 2 ? '#c09a63' : '#a3713f', i === 0); }                                                                     // sawn planks, stacked
    else { ellipse(x, R - 3, B - 3, 4, 3, INK); ellipse(x, R - 3, B - 3, 3, 2, '#6b4528'); x.fillStyle = '#d8b98a'; x.fillRect(R - 5, B - 5, 5, 1); pline(x, R - 4, B - 6, R + 1, B - 13, '#8a5a34'); box(x, R, B - 15, R + 3, B - 11, '#b8bec8'); }         // an axe in a block
  } else if (kind === 'quarry') {
    if (one) { box(x, L + 1, B - 6, L + 10, B - 2, '#6b4528'); x.fillStyle = '#a99d86'; x.fillRect(L + 2, B - 8, 7, 2); ellipse(x, L + 11, B - 2, 2, 2, INK); x.fillStyle = '#8a5a34'; x.fillRect(L + 11, B - 2, 1, 1); }            // a barrow
    else { x.fillStyle = '#6f8a3e'; for (let i = 0; i < 14; i++) x.fillRect(L + 4 + ((i * 11) % 22), B - 21 + ((i * 7) % 20), 2, 1); barrelAt(x, L - 1, B); }                                                                          // mossy stone, a water barrel
  } else if (kind === 'tower') {
    if (one) { for (const X of [mid - 3, mid + 2]) { x.fillStyle = INK; x.fillRect(X - 1, B - 33, 3, 33); } for (let y = B - 31; y < B; y += 4) { x.fillStyle = '#a3713f'; x.fillRect(mid - 3, y, 6, 1); } for (const X of [mid - 3, mid + 2]) { x.fillStyle = '#8a5a34'; x.fillRect(X, B - 33, 1, 33); } crateAt(x, R - 7, B); }   // a ladder up, a crate
    else { for (const X of [L + 5, R - 6]) { ellipse(x, X, B - 38, 4, 4, INK); ellipse(x, X, B - 38, 3, 3, col); ellipse(x, X, B - 38, 1, 1, '#d5dbe5'); } barrelAt(x, L - 1, B); }                                             // shields along the rail
  } else if (kind === 'outpost') { if (one) { crateAt(x, R - 13, B); crateAt(x, R - 11, B - 6); } else { barrelAt(x, R - 1, B); ellipse(x, L + 1, B - 1, 4, 2, INK); ellipse(x, L + 1, B - 1, 3, 1, '#8a5a34'); x.fillStyle = shade; x.fillRect(L + 6, B - 8, 3, 3); } }   // stores; a bench and a patch on the tent
}
// Windows lit from inside once it's getting dark (the Windows version has evenings). [x from the left, y from the bottom, wide, tall]
export const PANES = { armory: [[5, -14, 4, 4], [23, -14, 4, 4]], mill: [[18, -11, 6, 7]], outpost: [[11, -10, 3, 7]], tower: [[4, -52, 23, 1]] };
// A little picture of a building or tool for the build bar.
export function removeIcon() {
  return cached('removeIcon', 18, 18, 0, 0, x => {
    pline(x, 4, 14, 12, 6, INK); pline(x, 5, 14, 13, 6, INK); pline(x, 4, 13, 12, 5, '#8a5a34');
    box(x, 10, 2, 16, 7, '#b8bec8');
    x.fillStyle = '#d9493b'; for (let k = 0; k < 6; k++) { x.fillRect(1 + k, 1 + k, 2, 1); x.fillRect(6 - k, 1 + k, 2, 1); }
  });
}

// The camp behind each fort, where the team comes back while its Hearth is out.
export function tentSprite(band, shade) {
  return cached('tent' + band, 34, 28, 17, 24, (x, sx, sy) => {
    ellipse(x, sx + 1, sy + 1, 14, 3, 'rgba(0,0,0,.25)');
    for (let k = 0; k <= 16; k++) {
      const w = Math.round(k * 0.85), y = sy - 16 + k;
      x.fillStyle = INK; x.fillRect(sx - w - 1, y, w * 2 + 3, 1);
      x.fillStyle = band; x.fillRect(sx - w, y, w + 1, 1); x.fillStyle = shade; x.fillRect(sx + 1, y, w, 1);
    }
    x.fillStyle = '#2a1e19'; for (let k = 8; k <= 16; k++) x.fillRect(sx - Math.round((k - 8) * 0.4), sy - 16 + k, Math.round((k - 8) * 0.8) + 1, 1);
    x.fillStyle = INK; x.fillRect(sx, sy - 19, 1, 3);
  });
}

// GROUND SHADOWS, drawn in one layer under everything that stands up (render.js), so a shadow never falls across a
// trunk or a fighter behind it and two shadows never darken each other. The light comes from the top left (where the
// crowns and rocks have their highlights), so each shadow falls down and to the right, in the shape of what casts it:
// a round crown, a pine's point, a rock, a stump, a bush. Solid black here; the layer is drawn see-through once.
export const groundShadow = (kind, v) => { const L = QUICK[Land.id], K = L.shade || (L.shade = {}), A = K[kind] || (K[kind] = []); return A[v] || (A[v] = makeShadow(kind, v)); };
function makeShadow(kind, v) {
  return cached(nature('sh') + kind + (kind === 'tree' ? v % 3 : 0), 48, 18, 14, 8, (x, sx, sy) => {
    const ink = '#000';
    if (kind === 'tree' && treeKind(v) === 2) {                 // pine: a long narrow point
      x.fillStyle = ink; x.fillRect(sx - 2, sy - 1, 6, 2);
      ellipse(x, sx + 7, sy + 1, 8, 3, ink); ellipse(x, sx + 15, sy + 2, 4, 2, ink); x.fillRect(sx + 19, sy + 2, 3, 1);
    } else if (kind === 'tree') {                         // a round crown, thrown down and right, joined to the trunk
      x.fillStyle = ink; x.fillRect(sx - 3, sy - 1, 9, 2);
      ellipse(x, sx + 9, sy + 1, 12, 5, ink);
    } else if (kind === 'rock') ellipse(x, sx + 3, sy + 1, 10, 3, ink);
    else if (kind === 'stump') ellipse(x, sx + 2, sy + 1, 6, 2, ink);
    else if (kind === 'bush') ellipse(x, sx + 3, sy + 1, 9, 3, ink);
    else if (kind === 'fighter') ellipse(x, sx + 1, sy + 1, 5, 2, ink);
    else if (kind === 'mech') ellipse(x, sx + 2, sy + 1, 15, 5, ink);
  });
}

// THE GOLEM: a giant of cut stone with the team's fire in its chest and its colours on its shoulders. Five views (front,
// back, side facing right, and the two between: 'fdiag' to the lower right, 'bdiag' to the upper right), three leg positions (standing, one, the
// other), and its slam as MECH_SLAM pictures in a row. The crystal on its back is its weak spot, so it's drawn big and bright, and its tips show
// from the front too. Its feet stand at 30, 56 (74 in the taller pictures of a slam). The fire and the crystal's glow are drawn over it every frame (render.js).
//
// Its arms are two solid pieces and a fist, on a shoulder and an elbow, and they are ALWAYS as long as they are: seen from the front they can look
// shorter, never longer (Connor: "it just pops up with their arms having like an extra length on them"). What gets the fists to the ground is the
// body: it crouches, leans in and hunches over them.
// A pose: which way the upper arm and the forearm point (0 straight down, 90 ahead, 180 straight up), how far in the fists come together, how far the
// body leans ahead, sinks at the knees, and how far its shoulders hunch below that.
const POSE = [ // upper, fore, in, lean, sink, hunch
  [4, 9, 0, 0, 0, 0],                                      // 0 at rest
  [28, 84, 0, -1, 1, 0], [66, 128, 0, -2, 0, 0], [108, 160, 0, -2, 0, 0], [146, 182, 0, -3, -1, 0],   // 1 to 4 the fists go up
  [170, 186, 0, -3, -1, 0],                                // 5 held up there
  [118, 138, 0.1, 1, 0, 0], [78, 74, 0.2, 5, 3, 2],        // 6, 7 they come down
  [36, 16, 0.32, 7, 6, 5],                                 // 8 in the ground
  [30, 20, 0.2, 5, 4, 3], [20, 18, 0.1, 3, 2, 2], [10, 14, 0, 1, 1, 0],   // 9 to 11 it gets up
];
export const MECH_SLAM = POSE.length;
export const MECH_ARM = [10, 11];                        // upper arm, forearm
const AHEAD = { side: [1, 0], fdiag: [0.75, 0.4], front: [0, 0.5], bdiag: [0.75, -0.4], back: [0, -0.5] };   // where "ahead" goes on the screen
// How far a pose moves its head and shoulders (hx, hy) and its body (bx, by) from where they are at rest.
export function mechShift(view, pose) { const [, , , lean, sink, hunch] = POSE[pose], [fx, fy] = AHEAD[view]; return { hx: Math.round(fx * lean), hy: Math.round(fy * lean) + sink + hunch, bx: Math.round(fx * lean * 0.5), by: Math.round(fy * lean * 0.5) + sink }; }
// One arm on the screen: shoulder, elbow, fist. s: which side of its body, -1 or 1 (0: seen from the side, nothing to bring together).
export function mechArm(view, pose, s, sx, sy) {
  const P = POSE[pose], [fx, fy] = AHEAD[view], out = [[sx, sy]];
  for (const i of [0, 1]) {
    const a = P[i] * Math.PI / 180; let X = Math.sin(a) * fx - s * P[2] * (view === 'side' ? 0 : 1) * (i ? 1.3 : 0.7), Y = Math.cos(a) + Math.sin(a) * fy; const n = Math.max(1, Math.hypot(X, Y)); X /= n; Y /= n;
    const [px, py] = out[i]; out.push([px + X * MECH_ARM[i], py + Y * MECH_ARM[i]]);
  }
  return out;
}
export const MECH_AX = 30, MECH_AY = 56;
export function mechSprite(view, pose, leg, col, shade, light) {
  const tall = pose > 0;                                   // (room for its fists over its head and out in front)
  return cached('mech' + view + pose + '.' + leg + col, tall ? 76 : 60, tall ? 82 : 62, tall ? 38 : MECH_AX, tall ? 74 : MECH_AY, (x, cx, by) => {
    const MID = '#a99d86', DARK = '#8f8470', HI = '#c9bea6', DEEP = '#6f6554', { hx, hy, bx, by: bd } = mechShift(view, pose);
    const slab = (l, t, r, b, fill = MID) => { box(x, l, t, r, b, fill); x.fillStyle = HI; x.fillRect(l, t, r - l, 1); x.fillRect(l, t, 1, b - t); x.fillStyle = fill === MID ? DARK : DEEP; x.fillRect(r - 2, t + 1, 2, b - t - 1); x.fillRect(l + 1, b - 2, r - l - 1, 2); };
    const crystal = (px, py, w, h) => {                   // a tall cut gem, light on its left
      for (let k = 0; k <= h; k++) { const q = Math.round(w * (k < h * 0.35 ? k / (h * 0.35) : 1 - (k - h * 0.35) / (h * 0.65))); x.fillStyle = INK; x.fillRect(px - q - 1, py + k - (k < h / 2 ? 1 : 0), q * 2 + 3, 2); }
      for (let k = 0; k <= h; k++) { const q = Math.round(w * (k < h * 0.35 ? k / (h * 0.35) : 1 - (k - h * 0.35) / (h * 0.65))); x.fillStyle = '#bdf6ff'; x.fillRect(px - q, py + k, q, 1); x.fillStyle = '#4cc9e8'; x.fillRect(px, py + k, q + 1, 1); }
      x.fillStyle = '#ffffff'; x.fillRect(px - 1, py + Math.round(h * 0.2), 1, Math.round(h * 0.3));
    };
    // An arm: a slab of stone from shoulder to elbow, another from elbow to wrist, turned whichever way they point, and the fist.
    const bone = ([x0, y0], [x1, y1], ink) => {
      const n = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / n, uy = (y1 - y0) / n, R = ink ? 5 : 4;
      const X0 = Math.floor(Math.min(x0, x1) - 6), X1 = Math.max(x0, x1) + 6;
      for (let Y = Math.floor(Math.min(y0, y1) - 6); Y <= Math.max(y0, y1) + 6; Y++) {
        let was = null, from = 0;                            // (a row at a time, in runs of one colour: a slam is eleven of these pictures in a row)
        for (let X = X0; ; X++) {
          const dx = X + 0.5 - x0, dy = Y + 0.5 - y0, along = dx * ux + dy * uy, off = dy * ux - dx * uy, lit = off * (ux - uy) * -0.71;   // lit: how far this pixel is out towards the light, up on the left
          const c = X > X1 || Math.abs(off) > R || along < (ink ? -4 : -3) || along > n + (ink ? 4 : 3) ? null : ink ? INK : lit > 2.4 ? HI : lit < -2 ? DEEP : DARK;
          if (c !== was) { if (was) { x.fillStyle = was; x.fillRect(from, Y, X - from, 1); } was = c; from = X; }
          if (X > X1) break;
        }
      }
    };
    const fist = (X, Y) => { const l = Math.round(X - 5.5), t = Math.round(Y - 5); slab(l, t, l + 11, t + 10); x.fillStyle = INK; for (let k = 3; k < 10; k += 3) x.fillRect(l + k, t + 6, 1, 3); };
    const arm = (s, sx, sy) => { const [a, b, c] = mechArm(view, pose, s, cx + sx + hx, by + sy + hy); bone(a, b, true); bone(b, c, true); bone(a, b); bone(b, c); fist(c[0], c[1]); };
    const pad = (l, t, w, h) => { l += cx + hx; t += by + hy; box(x, l, t, l + w, t + h, col); x.fillStyle = light; x.fillRect(l, t, w, 1); x.fillStyle = shade; x.fillRect(l, t + h - 2, w, 2); };   // a shoulder, in its team's colour
    const Cx = cx + bx, By = by + bd, Hx = cx + hx, Hy = by + hy, top = Hy - 42, raised = pose > 0 && pose < 9;   // body, head, the top edge of its body (lower when it hunches)
    const up = [0, 3, 0][leg], up2 = [0, 0, 3][leg];
    if (view === 'side') {
      const fwd = [0, 4, -3][leg];
      slab(cx - 4 - fwd, by - 16 - up2, cx + 6 - fwd, by - up2, DARK);                                // the far leg
      crystal(Cx - 16, By - 45, 7, 26);
      if (raised) arm(0, 5, -38);                                                                      // (at rest its far arm is behind it)
      slab(Hx + 3, Hy - 53, Hx + 15, Hy - 41); x.fillStyle = INK; x.fillRect(Hx + 9, Hy - 49, 6, 3);    // head, looking right
      slab(Cx - 12, top, Cx + 12, By - 14);
      x.fillStyle = DARK; x.fillRect(Cx - 9, By - 27, 7, 1); x.fillRect(Cx + 5, By - 31, 1, 6);
      box(x, Cx - 12, By - 20, Cx + 12, By - 16, col); x.fillStyle = shade; x.fillRect(Cx - 12, By - 17, 24, 1);
      slab(cx - 7 + fwd, by - 16 - up, cx + 4 + fwd, by - up);                                         // the near leg
      arm(0, -Math.round(fwd / 3), -38);
      pad(-9, -45, 16, 9);
      return;
    }
    if (view === 'fdiag') {                               // its front, turned to the right; one flank on the left
      const f = [0, 2, -2][leg], over = pose > 6 && pose < 11;                                         // (over: both arms are in front of it)
      crystal(Cx - 14, By - 51, 4, 16);                                                                // the crystal, over the near shoulder
      if (!over) arm(1, 15, -39);
      slab(cx + 1 + f, by - 18 - up2, cx + 11 + f, by - 2 - up2, DARK);                                // the far leg
      slab(Hx - 1, Hy - 53, Hx + 11, Hy - 41);                                                         // head
      slab(Cx - 13, top, Cx + 14, By - 14);
      x.fillStyle = DARK; x.fillRect(Cx - 12, top + 1, 7, By - 15 - top); x.fillStyle = DEEP; x.fillRect(Cx - 5, top + 1, 1, By - 15 - top); x.fillRect(Cx - 11, By - 30, 5, 1); x.fillStyle = DARK; x.fillRect(Cx + 8, By - 22, 5, 1);
      box(x, Cx - 13, By - 20, Cx + 14, By - 16, col); x.fillStyle = shade; x.fillRect(Cx - 13, By - 17, 27, 1); x.fillRect(Cx - 13, By - 20, 8, 4);
      x.fillStyle = INK; x.fillRect(Hx + 3, Hy - 48, 3, 3); x.fillRect(Hx + 8, Hy - 48, 2, 3);
      box(x, Cx - 2, Math.max(top + 3, By - 36), Cx + 9, By - 24, '#2a1e19'); x.fillStyle = DEEP; x.fillRect(Cx - 2, Math.max(top + 3, By - 36), 11, 1);
      slab(cx - 11 - f, by - 15 - up, cx - f, by + 1 - up);                                            // the near leg
      if (over) arm(1, 15, -39);
      pad(8, -45, 11, 8);
      arm(-1, -14, -38);
      pad(-21, -43, 14, 9);
      return;
    }
    if (view === 'bdiag') {                               // its back, turned to the right: the crystal in full; one flank on the right
      const f = [0, 2, -2][leg];
      arm(-1, -15, -39);
      if (raised) arm(1, 15, -38);                                                                     // (out in front of it: behind, from here)
      slab(cx - 11 - f, by - 17 - up2, cx - 1 - f, by - 1 - up2, DARK);                                // the far leg
      slab(Hx + 1, Hy - 52, Hx + 13, Hy - 42, DARK);                                                       // the back of its head
      slab(Cx - 14, top, Cx + 13, By - 14);
      x.fillStyle = DARK; x.fillRect(Cx + 3, top + 1, 9, By - 15 - top); x.fillStyle = DEEP; x.fillRect(Cx + 2, top + 1, 1, By - 15 - top); x.fillRect(Cx + 5, By - 28, 5, 1);
      box(x, Cx - 14, By - 20, Cx + 13, By - 16, col); x.fillStyle = shade; x.fillRect(Cx - 14, By - 17, 27, 1); x.fillRect(Cx + 2, By - 20, 11, 4);
      slab(cx + f, by - 15 - up, cx + 11 + f, by + 1 - up);                                            // the near leg
      pad(-21, -45, 11, 8);
      box(x, Cx - 14, Math.max(top + 2, By - 40), Cx, By - 20, DEEP); crystal(Cx - 8, By - 46, 7, 27);
      if (!raised) arm(1, 15, -38);
      pad(7, -43, 14, 9);
      return;
    }
    const back = view === 'back';
    if (!back) { crystal(Cx - 9, By - 50, 3, 10); crystal(Cx + 9, By - 50, 3, 10); }                  // the crystal's tips, over its shoulders
    slab(cx - 11, by - 16 - up, cx - 1, by - up); slab(cx + 1, by - 16 - up2, cx + 11, by - up2);
    if (back && raised) { arm(-1, -19, -38); arm(1, 19, -38); }
    if (!back) slab(Hx - 6, Hy - 52, Hx + 6, Hy - 41);
    slab(Cx - 14, top, Cx + 14, By - 14);
    if (back) slab(Hx - 5, Hy - 50, Hx + 5, Hy - 42, DARK);
    x.fillStyle = DARK; x.fillRect(Cx - 13, By - 30, 6, 1); x.fillRect(Cx + 7, By - 33, 6, 1); x.fillRect(Cx - 9, By - 24, 1, 5);
    box(x, Cx - 14, By - 20, Cx + 14, By - 16, col); x.fillStyle = shade; x.fillRect(Cx - 14, By - 17, 28, 1);
    if (!back) {
      x.fillStyle = INK; x.fillRect(Hx - 4, Hy - 48, 3, 3); x.fillRect(Hx + 1, Hy - 48, 3, 3);
      box(x, Cx - 6, Math.max(top + 3, By - 36), Cx + 6, By - 24, '#2a1e19'); x.fillStyle = DEEP; x.fillRect(Cx - 6, Math.max(top + 3, By - 36), 12, 1);
    } else { box(x, Cx - 8, Math.max(top + 2, By - 40), Cx + 8, By - 20, DEEP); crystal(Cx, By - 45, 8, 26); }
    if (!(back && raised)) { arm(-1, -19, -38); arm(1, 19, -38); }
    pad(-24, -43, 12, 8); pad(12, -43, 12, 8);
  });
}

// ---- small pictures of the Fireside look (style.css): a flame in a team's colors (out: only embers and smoke), and a heart ----
const FLAME = ['....a....', '...aa....', '...aaa...', '..aaba.a.', '.aabbaaa.', '.abbbbaa.', 'aabbdbbaa', 'abbddbbba', 'abbdddbba', 'abbdddbba', '.abbdbba.', '..aaaaa..'], EMBERS = ['....s....', '...s.....', '....s....', '.....s...', '....ss...', '...s.....', '....s....', '.........', '..a...a..', '.aba.aba.', 'abbbabbba', '.aaaaaaa.'];
const HEART = ['.rr...rr.', 'rppr.rrrr', 'rprrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '..rrrrr..', '...rrr...', '....r....'];
const smallPic = (rows, cols) => 'url(' + makeSprite(rows, cols).toDataURL() + ')';
export const flameURL = (dark, mid, light) => smallPic(FLAME, { a: dark, b: mid, d: light });
export const embersURL = () => smallPic(EMBERS, { a: '#4a403a', b: '#8a4a30', s: '#8f8a84' });
export const heartURL = () => smallPic(HEART, { r: '#d9493b', p: '#ffb3a6' });
