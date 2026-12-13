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

/* ---------------------------------- FIGHTERS ---------------------------------- */
// h/H hair, s/S skin, k eye, a/A tunic, t belt and trim, f sandals. A short chiton over bare legs.
const BODY = [
  '....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hHhhssss..', '..hHsssks...', '..hHsssss...', '...H.sss....',
  '..taaaaat...', '.saaAaaaas..', '.saaAaaaas..', '.s.aAaaa.s..', '...tttttt...', '...aAaaaa...',
  '...ss..ss...', '...sS..sS...', '...ff..ff...',
];
const WALK = ['....ss.s....', '....sS.S....', '....ff.ff...'];
const FRAMES = {};
// Every look gets: two frames (standing, walking), each facing right and left, plus white versions for hit flashes,
// and a fallen version lying down.
export function fighterFrames(look) {
  const key = look.skin[0] + look.hair[0] + look.tunic[0];
  if (FRAMES[key]) return FRAMES[key];
  const pal = Object.assign({}, PAL, {
    h: look.hair[0], H: look.hair[1], s: look.skin[0], S: look.skin[1], a: look.tunic[0], A: look.tunic[1],
    t: '#5a3a22', f: '#7a5232', k: '#1a1210',
  });
  const walk = BODY.slice(0, 13).concat(WALK);
  const out = [BODY, walk].map(rows => {
    const n = makeSprite(rows, pal), f = flipCanvas(n);
    return { n, f, wn: solidCanvas(n, '#ffffff'), wf: solidCanvas(f, '#ffffff') };
  });
  out.dead = rotCanvas(out[0].n);
  out.ghost = solidCanvas(out[0].n, look.tunic[0]);
  out.ghostF = flipCanvas(out.ghost);
  return (FRAMES[key] = out);
}

/* ---------------------------------- CHESTS, CRATES, ITEMS ---------------------------------- */
const CHEST = ['.NNNNNNNNNN.', 'NnnnnnnnnnnN', 'NyyyyyyyyyyN', 'NnnnnyynnnnN', 'NnnnnyynnnnN', 'NnnnnnnnnnnN', 'NyyyyyyyyyyN', 'NnnnnnnnnnnN', 'NNNNNNNNNNNN'];
const CHEST_OPEN = ['.NNNNNNNNNN.', 'NyyyyyyyyyyN', 'NNNNNNNNNNNN', 'NkkkkkkkkkkN', 'NyyyyyyyyyyN', 'NnnnnnnnnnnN', 'NyyyyyyyyyyN', 'NnnnnnnnnnnN', 'NNNNNNNNNNNN'];
const CHEST_PALS = {
  chest: {},
  big: { n: '#c9a032', N: '#8f6c1c', y: '#fff0b0' },
  feast: { n: '#7fa548', N: '#4e6e2b', y: '#e9c04f' },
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
  favor:  ['..y..', '.yyy.', 'yyWyy', '.yyy.', '..y..'],
};
const ICON_PAL = Object.assign({}, PAL, { h: '#c7ccd1', W: '#8f98a8' });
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
export function wallSprite(mask, v) {
  return cached('wall' + mask + '_' + (v % 4), 18, 30, 1, 27, (x, sx, sy) => {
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
  });
}
// The Cornucopia: a great bronze horn on its side, mouth to the south, the tip curling up behind.
export function hornSprite() {
  return cached('horn', 72, 64, 36, 52, (x, sx, sy) => {
    ellipse(x, sx + 3, sy + 1, 28, 6, 'rgba(0,0,0,.3)');
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const px = sx - 22 + t * 40 + Math.sin(t * Math.PI) * -4, py = sy - 30 + t * 18 - Math.sin(t * 3.2) * 8;
      pts.push([px, py, 3 + t * t * 15]);
    }
    for (const [px, py, r] of pts) ellipse(x, px, py, r + 1, r * 0.8 + 1, INK);
    const ramp = ['#5c4410', '#8f6c1c', '#c9a032', '#e9c04f', '#fff0b0'];
    for (const [px, py, r] of pts) { ellipse(x, px, py, r, r * 0.8, ramp[1]); ellipse(x, px - r * 0.2, py - r * 0.25, r * 0.7, r * 0.5, ramp[2]); }
    for (const [px, py, r] of pts) ellipse(x, px - r * 0.35, py - r * 0.45, Math.max(1, r * 0.3), Math.max(1, r * 0.15), ramp[3]);
    for (let i = 4; i < pts.length; i += 4) { const [px, py, r] = pts[i]; pline(x, px, py - r * 0.8, px + r * 0.3, py + r * 0.8, ramp[0]); }
    // the mouth, dark inside, with loot spilling out
    const [mx, my, mr] = pts[pts.length - 1];
    ellipse(x, mx + 2, my + 1, mr * 0.55, mr * 0.75, INK); ellipse(x, mx + 2, my + 1, mr * 0.4, mr * 0.6, '#2a1e19');
    x.fillStyle = ramp[4]; x.fillRect(Math.round(mx), Math.round(my - mr * 0.6), 2, 1);
    const spill = [['#c0412e', -2, 10], ['#e9c04f', 3, 12], ['#7fa548', 6, 9], ['#f3e9d4', 0, 14]];
    for (const [c, ox, oy] of spill) { x.fillStyle = INK; x.fillRect(Math.round(mx + ox - 1), Math.round(my + oy - 1), 4, 4); x.fillStyle = c; x.fillRect(Math.round(mx + ox), Math.round(my + oy), 2, 2); }
  });
}
