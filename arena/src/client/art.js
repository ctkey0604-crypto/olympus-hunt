// PIXEL ART, drawn in code the Olympus Hunt way: sprites are text grids, one letter = one pixel, '.' = empty,
// and a dark outline is added around every sprite automatically. Swap any grid for your own art.

export const OUTLINE = '#140d0b';
export const INK = '#1a1210';
export const PAL = {
  k: '#1a1210', K: '#3a2a22', s: '#e8b796', S: '#b97f5f', w: '#f3e9d4', W: '#c2b293',
  r: '#c0412e', R: '#7f2618', o: '#d9822b', O: '#9c5419', y: '#e9c04f', Y: '#a8842a',
  b: '#4f8fc7', B: '#2c5684', g: '#7fa548', G: '#4e6e2b', n: '#8a5a34', N: '#5a3a22',
  h: '#a7adb3', H: '#636a72', c: '#57c2b0', C: '#2c7a70', p: '#9a6bc0', P: '#5a3b78',
};

export function mkCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined' && !mkCanvas.dom) return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
mkCanvas.dom = true;    // plain canvases: some phones can't turn an OffscreenCanvas into an image for the HUD
const cx2 = c => c.getContext('2d');

export function makeSprite(rows, pal = PAL, outline = OUTLINE) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const c = mkCanvas(w + 2, h + 2), x = cx2(c);
  const filled = (i, j) => j >= 0 && j < h && i >= 0 && i < rows[j].length && rows[j][i] !== '.';
  if (outline) {
    x.fillStyle = outline;
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
      if (filled(i, j)) continue;
      if (filled(i - 1, j) || filled(i + 1, j) || filled(i, j - 1) || filled(i, j + 1)) x.fillRect(i + 1, j + 1, 1, 1);
    }
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < rows[j].length; i++) {
    const ch = rows[j][i]; if (ch === '.') continue;
    x.fillStyle = pal[ch] || '#f0f'; x.fillRect(i + 1, j + 1, 1, 1);
  }
  return c;
}
export function flipCanvas(src) { const c = mkCanvas(src.width, src.height), x = cx2(c); x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); return c; }
export function solidCanvas(src, color) { const c = mkCanvas(src.width, src.height), x = cx2(c); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c; }
export function rotCanvas(src) { const c = mkCanvas(src.height, src.width), x = cx2(c); x.translate(src.height, 0); x.rotate(Math.PI / 2); x.drawImage(src, 0, 0); return c; }

// ---- drawing helpers that keep pixels crisp ----
export function ellipse(x, cx, cy, rx, ry, col) {
  x.fillStyle = col;
  for (let dy = -ry; dy <= ry; dy++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)));
    x.fillRect(Math.round(cx - w), Math.round(cy + dy), w * 2 + 1, 1);
  }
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
const CRATE = ['.wwwwwwwwwwww.', 'wbbbbbbbbbbbbw', 'wBbbbbyybbbbBw', 'wBbbbyybbbbbBw', 'wBbbyyyyyybbBw', 'wBbbbbbyybbbBw', 'wBbbbbyybbbbBw', 'wbbbbbbbbbbbbw', 'wBBBBBBBBBBBBw', '.wwwwwwwwwwww.'];
export const CRATE_SPR = makeSprite(CRATE, Object.assign({}, PAL, { w: '#e9c04f', b: '#4f8fc7', B: '#2c5684', y: '#ffffff' }));
export const CRATE_OPEN = makeSprite(['.wwwwwwwwwwww.', 'wkkkkkkkkkkkkw', 'wkkkkkkkkkkkkw', 'wBbbbbbbbbbbBw', 'wBbbbbbbbbbbBw', 'wbbbbbbbbbbbbw', 'wBBBBBBBBBBBBw', '.wwwwwwwwwwww.'],
  Object.assign({}, PAL, { w: '#e9c04f', b: '#4f8fc7', B: '#2c5684' }));

const ICONS = {
  dagger: ['.........', '.......w.', '......wW.', '.....wW..', '..y.wW...', '...yW....', '..ny.....', '.n.......', '.........'],
  sword:  ['........w', '.......wW', '......wW.', '.....wW..', '....wW...', '.y.wW....', '..yW.....', '.ny......', 'n.y......'],
  spear:  ['.......hw', '......hWh', '.......n.', '......n..', '.....n...', '....n....', '...n.....', '..n......', '.n.......'],
  axe:    ['...hhh...', '..hhhhh..', '..hWWn...', '...hn....', '...n.....', '..n......', '.n.......', 'n........'],
  bow:    ['..nnw...', '.n..w...', 'n...w...', 'n...w...', 'n...w...', 'n...w...', '.n..w...', '..nnw...'],
  fists:  ['.sss..', 'sSsSs.', 'sssssS', 'sSSSsS', '.ssss.'],
  herb:   ['..g.g..', '.gGgGg.', 'gGgggGg', '.ggGgg.', '..yny..', '...n...', '..n.n..'],
  elixir: ['..NN..', '..ww..', '..ww..', '.rrrr.', 'rrwrrr', 'rrrrRr', '.rrRR.'],
  scraps: ['.nnnn..', 'nnNnnn.', 'nNnnNnn', '.nnnnNn', '..nnnn.'],
  plate:  ['y.....y', 'yyy.yyy', 'yYyyyYy', 'yyYyYyy', '.yyyyy.', '.yYyYy.', '..yyy..'],
  coins:  ['.yyy.', 'yYyyy', 'yyYyy', 'yyyYy', '.yyy.'],
  fire:   ['..yo..', '..oy..', '.kkkk.', 'RooooR', 'RoyyoR', 'RooooR', '.RRRR.'],
  wood:   ['..nnnnnn', '.nyynnnN', '.nyynnnN', 'nnnnnnN.', 'NNNNNN..'],
  stone:  ['..hhh..', '.hhWhhh', 'hhWhhhH', 'hhhhhH.', '.HHHH..'],
  build:  ['.HHHHH', '.hhhhH', '...n..', '...n..', '...n..', '...n..'],
};
const ICON_PAL = Object.assign({}, PAL, { h: '#a7adb3', H: '#636a72', W: '#d5dbe5' });
export const ITEM_SPR = {};
for (const [k, rows] of Object.entries(ICONS)) ITEM_SPR[k] = makeSprite(rows, ICON_PAL);
export function itemSprite(item) { return ITEM_SPR[item.k === 'weapon' ? item.w : item.k]; }
const URLS = {};
// The same icons as pictures for the HUD (scaled up crisp by CSS).
export function iconURL(k) {
  if (URLS[k]) return URLS[k];
  const s = ITEM_SPR[k], c = document.createElement('canvas'); c.width = s.width; c.height = s.height;
  c.getContext('2d').drawImage(s, 0, 0);
  return (URLS[k] = c.toDataURL());
}

/* ---------------------------------- THE WORLD'S TALL THINGS ---------------------------------- */
// Each is a small picture drawn once and reused, anchored at its base (ax, ay).
const SPR_CACHE = new Map();
function cached(key, w, h, ax, ay, draw) {
  let s = SPR_CACHE.get(key);
  if (!s) { const c = mkCanvas(w, h); draw(cx2(c), ax, ay); s = { c, ax, ay }; SPR_CACHE.set(key, s); }
  return s;
}
export function treeSprite(v) {
  return cached('tree' + v, 40, 52, 20, 47, (x, sx, sy) => {
    const kind = v % 3, R = seeded(v * 977 + 13);
    if (kind === 2) {                                 // pine
      ellipse(x, sx, sy + 1, 10, 3, 'rgba(0,0,0,.3)');
      x.fillStyle = INK; x.fillRect(sx - 2, sy - 6, 4, 7); x.fillStyle = '#5a3a22'; x.fillRect(sx - 1, sy - 6, 2, 6);
      for (let i = 0; i < 4; i++) {
        const y = sy - 6 - i * 7, w = 11 - i * 2;
        x.fillStyle = '#0e160a'; for (let k = 0; k < 9; k++) { const ww = Math.round((w * (k + 1)) / 9); x.fillRect(sx - ww - 1, y - 9 + k, ww * 2 + 2, 1); }
        for (let k = 0; k < 8; k++) { const ww = Math.round((w * (k + 1)) / 9); x.fillStyle = k < 2 ? '#3c6a30' : '#22391c'; x.fillRect(sx - ww, y - 8 + k, ww * 2, 1); x.fillStyle = '#2b4724'; x.fillRect(sx - ww, y - 8 + k, ww, 1); }
      }
      return;
    }
    const olive = kind === 1;
    ellipse(x, sx + 2, sy + 1, 12, 4, 'rgba(0,0,0,.3)');
    x.fillStyle = INK; x.fillRect(sx - 3, sy - 12, 6, 13);
    x.fillStyle = olive ? '#7a6a55' : '#6b4528'; x.fillRect(sx - 2, sy - 12, 4, 12); x.fillStyle = olive ? '#5a4d3c' : '#4e321d'; x.fillRect(sx + 1, sy - 12, 1, 12);
    const cy = sy - 22, c = olive ? ['#4e5a3a', '#6b7a52', '#8a9a6c', '#a9b88a'] : ['#35521f', '#446a28', '#5a8634', '#6d9a3e'];
    ellipse(x, sx, cy, 13, 11, INK); ellipse(x, sx, cy, 12, 10, c[0]); ellipse(x, sx - 2, cy - 2, 9, 7, c[1]); ellipse(x, sx - 4, cy - 4, 5, 3, c[2]);
    for (let i = 0; i < 14; i++) { x.fillStyle = R() < 0.5 ? c[3] : olive ? '#3e4a2c' : '#2c441a'; x.fillRect(Math.round(sx - 9 + R() * 18), Math.round(cy - 8 + R() * 14), 1, 1); }
    if (olive) for (let i = 0; i < 5; i++) { x.fillStyle = '#3a2f4a'; x.fillRect(Math.round(sx - 7 + R() * 14), Math.round(cy - 4 + R() * 8), 1, 1); }
  });
}
export function rockSprite(v) {
  return cached('rock' + (v % 3), 32, 28, 16, 22, (x, sx, sy) => {
    if (v % 3 === 0) {
      ellipse(x, sx + 1, sy + 1, 9, 3, 'rgba(0,0,0,.3)');
      ellipse(x, sx, sy - 4, 9, 7, INK); ellipse(x, sx, sy - 4, 8, 6, '#6f6a64'); ellipse(x, sx - 1, sy - 5, 6, 4, '#8d8780'); ellipse(x, sx - 2, sy - 7, 2, 1, '#aaa39a');
    } else {
      ellipse(x, sx + 1, sy + 1, 11, 4, 'rgba(0,0,0,.3)');
      ellipse(x, sx, sy - 6, 11, 9, INK); ellipse(x, sx, sy - 6, 10, 8, v % 3 === 1 ? '#6d5d4b' : '#77716a'); ellipse(x, sx - 2, sy - 8, 7, 5, v % 3 === 1 ? '#857360' : '#a39d91');
      ellipse(x, sx - 4, sy - 11, 3, 1, v % 3 === 1 ? '#a08c74' : '#cfc9bc');
      pline(x, sx + 3, sy - 11, sx + 6, sy - 4, '#4e4235'); pline(x, sx - 6, sy - 3, sx - 1, sy - 2, '#4e4235');
    }
  });
}
export function bushSprite(v) {
  return cached('bush' + (v % 4), 26, 22, 13, 17, (x, sx, sy) => {
    const R = seeded(v * 131 + 7), cols = ['#2f4720', '#3b5a26', '#4a6e2e', '#5f8a38'];
    ellipse(x, sx, sy + 1, 10, 3, 'rgba(0,0,0,.25)');
    const blobs = [[-5, -4, 6, 5], [4, -4, 6, 5], [0, -8, 7, 5], [-1, -2, 8, 4]];
    for (const [ox, oy, rx, ry] of blobs) ellipse(x, sx + ox, sy + oy, rx + 1, ry + 1, INK);
    for (const [ox, oy, rx, ry] of blobs) ellipse(x, sx + ox, sy + oy, rx, ry, cols[1]);
    for (const [ox, oy, rx, ry] of blobs) ellipse(x, sx + ox - 1, sy + oy - 1, rx - 2, ry - 2, cols[2]);
    for (let i = 0; i < 22; i++) { x.fillStyle = R() < 0.4 ? cols[3] : R() < 0.5 ? cols[0] : cols[2]; x.fillRect(Math.round(sx - 9 + R() * 18), Math.round(sy - 12 + R() * 11), 1, 1); }
    if (v % 4 === 3) for (let i = 0; i < 4; i++) { x.fillStyle = '#c0412e'; x.fillRect(Math.round(sx - 6 + R() * 12), Math.round(sy - 9 + R() * 6), 1, 1); }
  });
}
// A block of ruined wall. mask: which sides have more wall (1 north, 2 east, 4 south, 8 west).
export const WALL_H = 10;
export function wallSprite(mask, v, band = null, slit = false) {
  return cached('wall' + mask + '_' + (v % 4) + band + slit, 18, 30, 1, 27, (x, sx, sy) => {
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
// A wooden palisade: sharpened logs lashed together, with a strip of the team's cloth.
export function palisadeSprite(v, band) {
  return cached('pal' + (v % 3) + band, 18, 34, 0, 30, (x, sx, sy) => {
    const R = seeded(v * 17 + 3);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(sx + 1, sy, 16, 2);
    for (let i = 0; i < 4; i++) {
      const lx = sx + i * 4, h = 21 + ((R() * 3) | 0), ly = sy - h;
      x.fillStyle = INK; x.fillRect(lx, ly, 5, h + 1); x.fillRect(lx + 2, ly - 2, 1, 2); x.fillRect(lx + 1, ly - 1, 3, 1);
      x.fillStyle = '#8a5a34'; x.fillRect(lx + 1, ly + 1, 3, h - 1);
      x.fillStyle = '#a3713f'; x.fillRect(lx + 1, ly + 1, 1, h - 1);
      x.fillStyle = '#5a3a22'; x.fillRect(lx + 3, ly + 1, 1, h - 1);
      x.fillStyle = '#c09a63'; x.fillRect(lx + 2, ly - 1, 1, 2);
    }
    x.fillStyle = INK; x.fillRect(sx, sy - 14, 17, 4); x.fillStyle = band; x.fillRect(sx + 1, sy - 13, 15, 2);
  });
}
// A door in the palisade, in a frame with the team's colour on the lintel. Open while a teammate passes.
export function doorSprite(open, band) {
  return cached('door' + open + band, 18, 34, 0, 30, (x, sx, sy) => {
    const top = sy - 22;
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(sx + 1, sy, 16, 2);
    for (const px of [sx, sx + 13]) { x.fillStyle = INK; x.fillRect(px, top - 3, 4, 26); x.fillStyle = '#6b4528'; x.fillRect(px + 1, top - 2, 2, 24); }
    x.fillStyle = INK; x.fillRect(sx, top - 2, 17, 4); x.fillStyle = band; x.fillRect(sx + 1, top - 1, 15, 2);
    if (open) { x.fillStyle = '#2a1e19'; x.fillRect(sx + 4, top + 2, 9, 20); x.fillStyle = '#6b4528'; x.fillRect(sx + 4, top + 2, 2, 20); }
    else {
      x.fillStyle = INK; x.fillRect(sx + 3, top + 2, 11, 21);
      x.fillStyle = '#8a5a34'; x.fillRect(sx + 4, top + 2, 9, 20);
      x.fillStyle = '#6b4528'; x.fillRect(sx + 7, top + 2, 1, 20); x.fillRect(sx + 10, top + 2, 1, 20);
      x.fillStyle = '#636a72'; x.fillRect(sx + 4, top + 6, 9, 1); x.fillRect(sx + 4, top + 16, 9, 1);
      x.fillStyle = '#c9a032'; x.fillRect(sx + 11, top + 11, 1, 2);
    }
  });
}
// The Hearth: a ring of stones under the team's banner. The fire in it is drawn every frame.
export function hearthSprite(band) {
  return cached('hearth' + band, 34, 46, 17, 40, (x, sx, sy) => {
    x.fillStyle = INK; x.fillRect(sx + 6, sy - 38, 3, 34); x.fillStyle = '#6b4528'; x.fillRect(sx + 7, sy - 37, 1, 32);
    x.fillStyle = INK; x.fillRect(sx + 8, sy - 37, 11, 10); x.fillStyle = band; x.fillRect(sx + 9, sy - 36, 9, 8);
    x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(sx + 9, sy - 30, 9, 2);
    ellipse(x, sx, sy - 1, 11, 6, 'rgba(0,0,0,.3)');
    ellipse(x, sx, sy - 3, 10, 6, INK); ellipse(x, sx, sy - 3, 9, 5, '#77716a'); ellipse(x, sx, sy - 4, 6, 3, '#2a1e19');
    const R = seeded(5);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; x.fillStyle = R() < 0.5 ? '#a39d91' : '#8d8780'; x.fillRect(Math.round(sx + Math.cos(a) * 8), Math.round(sy - 3 + Math.sin(a) * 4.5), 2, 1); }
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
