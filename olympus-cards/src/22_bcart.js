/* ============================== BRICK & COIN CARD ART =====================
   Millbrook's cards are drawn from Brick & Coin's own art (BCART, copied in by build.py from brick-and-coin/src, so a
   building redrawn in the game changes on its card): product icons, buildings at their level, landmarks. The twelve rival
   tycoons get small portraits drawn here, in the same style: flat colours, a dark outline, light from the upper left.
   Also here: Millbrook's scenes, its card back, its pack and its room.
   ========================================================================== */
// a canvas cut down to the pixels that are drawn
function trimCv(src) {
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return src;
  const c = mkCanvas(x1 - x0 + 1, y1 - y0 + 1); c.getContext('2d').drawImage(src, -x0, -y0); return c;
}
// a drawing from a grid of colour letters (k = outline), outlined like Brick & Coin's icons
function gridCv(rows, pal) {
  const h = rows.length, w = Math.max(...rows.map(r => r.length)), c = mkCanvas(w + 2, h + 2), x = c.getContext('2d');
  const at = (i, j) => j >= 0 && j < h && i >= 0 && i < rows[j].length && rows[j][i] !== '.' && rows[j][i] !== ' ';
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    if (at(i, j)) { x.fillStyle = pal[rows[j][i]] || '#ff00ff'; x.fillRect(i + 1, j + 1, 1, 1); }
    else if (at(i + 1, j) || at(i - 1, j) || at(i, j + 1) || at(i, j - 1)) { x.fillStyle = INK; x.fillRect(i + 1, j + 1, 1, 1); }
  }
  return c;
}

/* ---- the twelve rival tycoons: a head-and-shoulders portrait each, 20 px wide ---- */
// s skin, h hair, a hat, b band or second colour, c coat, t tie or trim, w white, e eye, g glasses
const RIVAL_LOOK = {
  ned:      { s: '#e8b796', h: '#8a5a34', c: '#f0e4cc', t: '#d9822b', hair: 'messy', apron: true },
  copper:   { s: '#d9a07a', h: '#c0412e', a: '#d9822b', b: '#8a4a1c', c: '#5b9bd5', t: '#f0e4cc', hair: 'cap' },
  pete:     { s: '#e8b796', h: '#8a5a34', a: '#4e8a3a', b: '#2e5a2a', c: '#a8432c', t: '#7f2618', hair: 'beanie', beard: true },
  oscar:    { s: '#c98a62', h: '#3a2a22', a: '#ebc152', b: '#8f6c1c', c: '#6a7d93', t: '#4d5d70', hair: 'hardhat' },
  gary:     { s: '#e8b796', h: '#c9a46b', a: '#e9c04f', b: '#a8842a', c: '#5e8a34', t: '#3e5a22', hair: 'straw' },
  chairman: { s: '#e8b796', h: '#3a2a22', c: '#2c3a64', t: '#c0412e', hair: 'slick', bow: true },
  pam:      { s: '#f0c8a8', h: '#7f2618', c: '#7a4f9c', t: '#f0e4cc', hair: 'bun', glasses: true },
  mike:     { s: '#e8b796', h: '#ebc152', c: '#3a3a40', t: '#b48cff', hair: 'spiky', shades: true },
  baron:    { s: '#e8b796', h: '#f0e4cc', a: '#ffffff', b: '#d8d0c0', c: '#f0e4cc', t: '#c0412e', hair: 'chef', tache: '#8a5a34' },
  rita:     { s: '#a87a5a', h: '#1f1f24', a: '#ff8a2b', b: '#57c2b0', c: '#57c2b0', t: '#2c7a70', hair: 'bob', goggles: true },
  tom:      { s: '#e8b796', h: '#5a3a22', a: '#1f1f24', b: '#c0412e', c: '#3a2a22', t: '#ebc152', hair: 'tophat', tache: '#5a3a22' },
  queen:    { s: '#f0c8a8', h: '#c7ccd1', a: '#ebc152', b: '#fff2b8', c: '#4d5a72', t: '#c7ccd1', hair: 'long', tiara: true },
};
const PORTRAITS = {};
function portrait(id) {
  if (PORTRAITS[id]) return PORTRAITS[id];
  const L = RIVAL_LOOK[id], W = 20, H = 22, g = [];
  for (let j = 0; j < H; j++) g.push(new Array(W).fill('.'));
  const put = (i, j, ch) => { if (i >= 0 && i < W && j >= 0 && j < H) g[j][i] = ch; };
  const rect = (i, j, w, h, ch) => { for (let y = j; y < j + h; y++) for (let x = i; x < i + w; x++) put(x, y, ch); };
  // shoulders and coat, the neck, then the head
  rect(2, 17, 16, 5, 'c'); rect(3, 16, 14, 1, 'c'); rect(1, 19, 18, 3, 'c');
  rect(8, 14, 4, 3, 's');
  rect(9, 16, 2, 4, L.bow ? 'w' : 't');                              // shirt front with a tie
  if (L.bow) { rect(8, 16, 4, 1, 't'); put(10, 17, 't'); }
  if (L.apron) rect(6, 17, 8, 5, 'w');
  rect(6, 5, 8, 10, 's'); rect(5, 7, 10, 6, 's'); put(5, 6, 's'); put(14, 6, 's');
  put(4, 9, 's'); put(15, 9, 's');                                    // ears
  // eyes, nose, mouth
  put(7, 9, 'e'); put(12, 9, 'e'); put(10, 11, 'n'); rect(8, 13, 4, 1, 'm');
  if (L.glasses) { rect(6, 8, 3, 3, 'g'); rect(11, 8, 3, 3, 'g'); put(7, 9, 'e'); put(12, 9, 'e'); rect(9, 9, 2, 1, 'g'); }
  if (L.shades) { rect(6, 8, 3, 2, 'q'); rect(11, 8, 3, 2, 'q'); rect(9, 8, 2, 1, 'q'); }
  if (L.goggles) { rect(5, 7, 10, 1, 'b'); rect(6, 8, 3, 2, 'a'); rect(11, 8, 3, 2, 'a'); }
  if (L.tache) { rect(7, 12, 6, 1, 'x'); put(6, 13, 'x'); put(13, 13, 'x'); }
  if (L.beard) { rect(5, 11, 10, 4, 'h'); rect(6, 15, 8, 1, 'h'); rect(8, 12, 4, 1, 'm'); put(7, 9, 'e'); }
  // hair and hats
  const hair = L.hair;
  if (hair === 'messy') { rect(5, 3, 10, 3, 'h'); put(4, 5, 'h'); put(15, 5, 'h'); put(6, 2, 'h'); put(9, 2, 'h'); put(13, 2, 'h'); put(5, 6, 'h'); put(14, 6, 'h'); }
  if (hair === 'cap') { rect(5, 3, 10, 3, 'a'); rect(4, 5, 12, 1, 'a'); rect(13, 4, 4, 2, 'b'); rect(5, 6, 1, 2, 'h'); rect(14, 6, 1, 2, 'h'); }
  if (hair === 'beanie') { rect(5, 2, 10, 4, 'a'); rect(4, 5, 12, 2, 'b'); put(9, 1, 'a'); put(10, 1, 'a'); }
  if (hair === 'hardhat') { rect(5, 2, 10, 4, 'a'); rect(3, 5, 14, 1, 'b'); rect(9, 3, 2, 2, 'w'); }
  if (hair === 'straw') { rect(6, 2, 8, 3, 'a'); rect(2, 5, 16, 1, 'a'); rect(6, 4, 8, 1, 'b'); rect(5, 6, 1, 2, 'h'); rect(14, 6, 1, 2, 'h'); }
  if (hair === 'slick') { rect(5, 3, 10, 3, 'h'); rect(5, 6, 1, 3, 'h'); rect(14, 6, 1, 2, 'h'); rect(6, 3, 5, 1, 'l'); }
  if (hair === 'bun') { rect(5, 3, 10, 3, 'h'); rect(8, 0, 4, 3, 'h'); rect(4, 6, 2, 6, 'h'); rect(14, 6, 2, 6, 'h'); }
  if (hair === 'spiky') { rect(5, 3, 10, 3, 'h'); for (const i of [5, 7, 9, 11, 13]) { put(i, 2, 'h'); put(i + 1, 1, 'h'); } rect(5, 6, 1, 1, 'h'); rect(14, 6, 1, 1, 'h'); }
  if (hair === 'chef') { rect(5, 4, 10, 2, 'b'); rect(5, 0, 10, 4, 'a'); put(4, 1, 'a'); put(15, 1, 'a'); rect(5, 6, 1, 2, 'h'); rect(14, 6, 1, 2, 'h'); }
  if (hair === 'bob') { rect(5, 3, 10, 4, 'h'); rect(4, 6, 2, 7, 'h'); rect(14, 6, 2, 7, 'h'); }
  if (hair === 'tophat') { rect(6, 0, 8, 4, 'a'); rect(6, 3, 8, 1, 'b'); rect(3, 4, 14, 1, 'a'); rect(5, 5, 1, 3, 'h'); rect(14, 5, 1, 3, 'h'); }
  if (hair === 'long') { rect(5, 3, 10, 3, 'h'); rect(4, 5, 2, 11, 'h'); rect(14, 5, 2, 11, 'h'); rect(3, 14, 2, 4, 'h'); rect(15, 14, 2, 4, 'h'); }
  if (L.tiara) { rect(7, 2, 6, 1, 'a'); put(8, 1, 'a'); put(10, 0, 'b'); put(10, 1, 'a'); put(12, 1, 'a'); }
  const pal = { s: L.s, h: L.h, a: L.a || L.h, b: L.b || L.h, c: L.c, t: L.t, w: '#f0e4cc', e: '#140d0b', n: shade(L.s), m: '#86391a', g: '#c8e0f0', q: '#1f1f24', x: L.tache || L.h, l: '#5a4a40' };
  return (PORTRAITS[id] = gridCv(g.map(r => r.join('')), pal));
}
function shade(hex) { const v = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.round(c * .78)).toString(16).padStart(2, '0'); return '#' + f(v >> 16) + f((v >> 8) & 255) + f(v & 255); }

/* ---- the market: a share chart going up or down ---- */
function chartCv(up) {
  const [c, x] = pen(32, 22, 1);
  box(x, 0, 0, 32, 22, INK); box(x, 1, 1, 30, 20, '#1d1411');
  for (let j = 5; j < 21; j += 5) for (let i = 2; i < 30; i += 2) box(x, i, j, 1, 1, '#3e2c24');
  const col = up ? '#9bbb55' : '#d9493b', hi = up ? '#d8ffd0' : '#ffd0c0';
  const pts = up ? [[2, 17], [7, 14], [11, 16], [16, 10], [20, 12], [25, 6], [29, 4]] : [[2, 4], [7, 7], [11, 5], [16, 11], [20, 9], [25, 15], [29, 18]];
  for (let k = 1; k < pts.length; k++) {
    const [a, b] = pts[k - 1], [cx, cy] = pts[k], n = Math.max(Math.abs(cx - a), Math.abs(cy - b));
    for (let t = 0; t <= n; t++) { const px = Math.round(a + (cx - a) * t / n), py = Math.round(b + (cy - b) * t / n); box(x, px, py, 1, 2, col); box(x, px, py, 1, 1, hi); }
  }
  const [ex, ey] = pts[pts.length - 1];                              // an arrowhead at the end
  if (up) { box(x, ex - 3, ey - 1, 4, 1, col); box(x, ex, ey - 1, 1, 4, col); } else { box(x, ex - 3, ey + 2, 4, 1, col); box(x, ex, ey - 1, 1, 4, col); }
  return c;
}
// a stretch of town: two of its buildings side by side
const ZONE_BLD = { 1: [['wood', 1], ['planks', 1]], 2: [['flour', 2], ['bread', 2]], 3: [['iron', 2], ['steel', 2]], 4: [['piano', 3], ['car', 3]] };
function zoneCv(lv) {
  const [a, b] = ZONE_BLD[lv].map(([t, l]) => trimCv(BCART.buildingSprite(t, l))), over = 8;
  const w = a.width + b.width - over, h = Math.max(a.height, b.height), c = mkCanvas(w, h), x = c.getContext('2d');
  x.drawImage(b, a.width - over, h - b.height); x.drawImage(a, 0, h - a.height);
  return c;
}
// What a Millbrook card shows, and how big: { cv, k }. Icons and portraits at 2x, buildings and landmarks as in the game.
const BC_SUBJECT = {};
function bcSubject(c) {
  if (BC_SUBJECT[c.id]) return BC_SUBJECT[c.id];
  const a = c.art; let cv, k = 2;
  if (a.k === 'icon') cv = BCART.iconCanvas(a.id);
  else if (a.k === 'pixcoin') cv = BCART.iconCanvas('pxc');
  else if (a.k === 'rival') cv = portrait(a.id);
  else if (a.k === 'boom' || a.k === 'slump') cv = chartCv(a.k === 'boom');
  else { k = 1; cv = a.k === 'bld' ? trimCv(BCART.buildingSprite(a.id, a.lv || 1)) : a.k === 'hq' ? trimCv(BCART.buildingSprite('hq', 2)) : a.k === 'zone' ? zoneCv(a.lv) : trimCv(BCART.landmarkSprite(a.id, 3)); }
  return (BC_SUBJECT[c.id] = { cv, k });
}

/* ---- Millbrook's scenes, in the same hand as Olympus Hunt's (SCENES in 20_cards.js) ---- */
function houses(x, X, W, base, cols, seed, lit) {
  const r = rng(seed); let k = X - 2;
  while (k < X + W) {
    const w = 8 + Math.floor(r() * 6), h = 7 + Math.floor(r() * 7), col = cols[Math.floor(r() * cols.length)];
    box(x, k, base - h, w, h, col); box(x, k - 1, base - h - 1, w + 2, 2, '#00000038');
    for (let wy = base - h + 2; wy < base - 2; wy += 3) for (let wx = k + 2; wx < k + w - 1; wx += 3) box(x, wx, wy, 1, 1, lit && r() < .55 ? '#ffd463' : '#00000055');
    k += w + 1;
  }
}
Object.assign(SCENES, {
  forest(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#5a94cc', '#7fb0dc', '#a8cde8', '#cfe4f2']);
    cloud(x, X + Math.round(W * .7), Y + 7, 10, '#ffffff', '#d8e6f2');
    for (const [k, h, col] of [[-3, 18, '#3e6e3a'], [7, 22, '#2e5a2a'], [56, 20, '#2e5a2a'], [66, 17, '#3e6e3a']]) {
      const tx = X + k; for (let j = 0; j < h; j++) { const w = Math.round(j * .45) + 1; box(x, tx + 5 - w, gy - h + j, w * 2, 1, col); }
      box(x, tx + 4, gy - 3, 2, 3, '#5a3a22');
    }
    ridge(x, X, W, gy - 4, 2, gy, '#6f9a3e', r(), .2);
    box(x, X, gy, W, Y + H - gy, '#5e8a34'); for (let k = 0; k < W; k += 3) box(x, X + k, gy + 2 + (k % 2), 2, 1, '#7fa548');
  },
  fields(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - 8 - Y, ['#3f7fc0', '#5f9ed4', '#8fc0e4', '#bcdcef']);
    cloud(x, X + Math.round(W * .25), Y + 8, 11, '#ffffff', '#d8e6f2');
    ridge(x, X, W, gy - 10, 2, gy - 6, '#a8c890', r(), .12);
    for (let j = gy - 6; j < gy; j++) box(x, X, j, W, 1, j % 2 ? '#e0b84a' : '#c9a032');
    box(x, X, gy, W, Y + H - gy, '#8a6a3a'); for (let k = 0; k < W; k += 4) box(x, X + k, gy + 2, 2, 1, '#6a4e2a');
  },
  works(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#3a2a3a', '#6a3a3a', '#a85a3a', '#e0904a']);
    const q = rng(r() * 1e9);
    for (const t of [.12, .3, .74, .9]) {
      const cx = X + Math.round(W * t), h = 14 + Math.floor(q() * 8);
      box(x, cx, gy - h, 3, h, '#2a1e1e'); box(x, cx, gy - h, 3, 1, '#7f4a3a');
      for (let k = 0; k < 4; k++) disc(x, cx + 2 + k * 2, gy - h - 3 - k * 3, 1 + (k >> 1), '#8a7a7a88');
    }
    box(x, X + 6, gy - 8, 20, 8, '#3a2a2a'); box(x, X + Math.round(W * .55), gy - 10, 22, 10, '#3a2a2a');
    for (let k = 0; k < 5; k++) box(x, X + Math.round(W * .55) + 2 + k * 4, gy - 7, 2, 2, '#ffd463');
    box(x, X, gy, W, Y + H - gy, '#4a3a34'); for (let k = 0; k < W; k += 6) box(x, X + k, gy + 3, 3, 1, '#6a5a4a');
  },
  street(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#6aa2d4', '#8fc0e4', '#b8daf0', '#dcecf6']);
    houses(x, X, W, gy - 1, ['#a8432c', '#c06a3a', '#d9a06a', '#8a5a44', '#b98a4a'], r() * 1e9, false);
    box(x, X, gy - 1, W, 2, '#8a8a8a'); box(x, X, gy + 1, W, Y + H - gy, '#5a5a62'); for (let k = 2; k < W; k += 8) box(x, X + k, gy + 4, 4, 1, '#c9c9c9');
  },
  hill(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#3a2a5a', '#8a4a6a', '#e0805a', '#ffc070', '#ffe0a0']);
    disc(x, X + Math.round(W * .78), gy - 16, 6, '#fff0c0');
    ridge(x, X, W, gy - 9, 5, gy, '#c9a032', r(), .1); ridge(x, X, W, gy - 4, 3, gy, '#a8842a', r(), .18);
    box(x, X, gy, W, Y + H - gy, '#8f6c1c'); for (let k = 0; k < W; k += 3) box(x, X + k, gy + 2 + (k % 3), 1, 1, '#ebc152');
  },
  board(x, X, Y, W, H, gy, r) {
    box(x, X, Y, W, H, '#140d0b'); const q = rng(r() * 1e9);
    for (let j = Y + 3; j < Y + H - 2; j += 6) for (let i = X + 2; i < X + W - 6; i += 9) {
      const up = q() < .5; box(x, i, j, 5, 2, up ? '#2e4a2a' : '#4a2420'); box(x, i + 6, j, 1, 2, up ? '#9bbb55' : '#d9493b');
    }
    box(x, X, gy, W, Y + H - gy, '#2a1e19'); box(x, X, gy, W, 1, '#ebc152');
  },
  nighttown(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#0b1022', '#141c38', '#1e2a4e', '#2c3a64']);
    stars(x, X, Y, W, Math.round((gy - Y) * .6), 22, r() * 1e9);
    disc(x, X + Math.round(W * .2), Y + 9, 4, '#f0ecd8');
    houses(x, X, W, gy, ['#1e2438', '#2a2440', '#24203a'], r() * 1e9, true);
    box(x, X, gy, W, Y + H - gy, '#1a1a24'); for (let k = 4; k < W; k += 18) { box(x, X + k, gy - 9, 1, 9, '#3a3a48'); box(x, X + k - 1, gy - 10, 3, 2, '#ffd463'); }
  },
});

/* ---- Millbrook's two Divines (12 Dec 2026): the gold brick and the lucky coin, over the town at night ---- */
function bcNight(x, X, Y, W, H, gy, r) {
  bands(x, X, Y, W, gy - Y, ['#0a0820', '#141038', '#221a52', '#2e2464', '#3a2c70']);
  stars(x, X, Y, W, gy - Y - 22, 44, r() * 1e9, ['#ffffff', '#c8b8ff', '#ffe9a8', '#8a7ec8']);
  houses(x, X, W, gy, ['#1e1838', '#241e44', '#1a1630'], r() * 1e9, true);
  box(x, X, gy, W, Y + H - gy, '#14101e');
}
function glowAt(x, cx, cy, R) { for (let i = R; i > 0; i -= 4) disc(x, cx, cy, i, '#ffe9a812'); }
Object.assign(DIVINE_ART, {
  brick(x, X, Y, W, H, gy, r) {
    bcNight(x, X, Y, W, H, gy, r);
    const cx = X + Math.round(W / 2), cy = Y + 44, w = 40, h = 14, d = 8, x0 = cx - Math.round((w + d) / 2), y0 = cy - Math.round(h / 2) + Math.round(d / 2);
    glowAt(x, cx, cy, 32);
    for (let j = 1; j <= d; j++) box(x, x0 + j, y0 - j, w, 1, j > d - 2 ? '#fff6d0' : '#fff2b8');        // its top
    for (let i = 1; i <= d; i++) box(x, x0 + w - 1 + i, y0 - i, 1, h, i === 1 ? '#c9a032' : '#a8842a');   // its end
    box(x, x0, y0, w, h, '#e6b844'); box(x, x0, y0 + h - 3, w, 3, '#c9a032'); box(x, x0, y0, w, 1, '#fff2b8'); box(x, x0, y0, 1, h, '#ffe08a');
    text(x, 'B&C', x0 + w / 2, y0 + h - 3, `11px ${FD}`, '#8f6c1c', null, 'center');
    sparkle(x, x0 - 3, y0 - d - 3, 2, '#fff2b8'); sparkle(x, x0 + w + d + 1, y0 + h, 1, '#ffe9a8'); sparkle(x, cx + 8, y0 - d - 9, 1, '#ffffff');
  },
  coin(x, X, Y, W, H, gy, r) {
    bcNight(x, X, Y, W, H, gy, r);
    const cx = X + Math.round(W / 2), cy = Y + 42, R = 19;
    glowAt(x, cx, cy, 34);
    disc(x, cx + 2, cy + 2, R, '#8f6c1c');                                         // its edge, turned a little
    disc(x, cx, cy, R, '#e6b844'); disc(x, cx - 1, cy - 1, R - 2, '#f6d36b');
    ring(x, cx, cy, R - 4, '#c9a032');
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; box(x, Math.round(cx + Math.cos(a) * (R - 2)), Math.round(cy + Math.sin(a) * (R - 2)), 1, 1, '#b8862a'); }
    ring(x, cx, cy, R, '#fff2b8', Math.PI * .9, Math.PI * 1.6);
    text(x, 'B&C', cx, cy + 4, `13px ${FD}`, '#8f6c1c', null, 'center');
    box(x, cx - 10, cy - 11, 3, 1, '#ffffff'); box(x, cx - 11, cy - 10, 1, 3, '#ffffff');
    sparkle(x, cx - R - 4, cy - 12, 2, '#fff2b8'); sparkle(x, cx + R + 3, cy + 8, 1, '#ffe9a8'); sparkle(x, cx + 12, cy - R - 5, 1, '#ffffff');
  },
});

/* ---- Brick & Coin's card back: a brick wall and a gold coin ---- */
let BACK_BC = null;
function cardBackBC() {
  if (BACK_BC) return BACK_BC;
  const [cv, x] = pen(CW, CH);
  box(x, 2, 0, CW - 4, CH, INK); box(x, 0, 2, CW, CH - 4, INK); box(x, 1, 1, CW - 2, CH - 2, INK);
  box(x, 2, 2, CW - 4, CH - 4, '#5a1e12'); box(x, 3, 3, CW - 6, CH - 6, '#7a2a19');
  for (let j = 3, row = 0; j < CH - 3; j += 5, row++) { box(x, 3, j + 4, CW - 6, 1, '#4a160c'); for (let i = 3 + (row % 2) * 6; i < CW - 3; i += 12) box(x, i, j, 1, 4, '#4a160c'); }
  box(x, 3, 3, CW - 6, 1, '#a8432c'); box(x, 3, 3, 1, CH - 6, '#a8432c');
  box(x, 8, 8, CW - 16, CH - 16, '#ebc152'); box(x, 9, 9, CW - 18, CH - 18, '#1d1411');
  const cx = CW / 2, cy = CH / 2 - 4;
  disc(x, cx, cy, 24, '#130d0b'); ring(x, cx, cy, 24, '#8f6c1c'); ring(x, cx, cy, 23, '#ebc152');
  const coin = BCART.iconCanvas('coin'); x.imageSmoothingEnabled = false; x.drawImage(coin, Math.round(cx - coin.width * 1.5), Math.round(cy - coin.height * 1.5), coin.width * 3, coin.height * 3);
  text(x, 'BRICK & COIN', cx, CH - 20, `9px ${FD}`, '#ebc152', INK, 'center');
  return (BACK_BC = cv);
}

/* ---- Brick & Coin's pack: brick-red foil, a gold coin, Millbrook's skyline ---- */
let PACK_BC = null;
function packImageBC() {
  if (PACK_BC) return PACK_BC;
  const [cv, x] = pen(PW, PH);
  const crimp = (y0, h) => { for (let i = 0; i < PW; i++) for (let j = 0; j < h; j++) box(x, i, y0 + j, 1, 1, (i >> 1) % 2 ? '#ebc152' : (j % 3 ? '#a8842a' : '#c9a032')); };
  box(x, 0, 0, PW, PH, INK);
  for (let i = 1; i < PW - 1; i++) { const l = .5 + .5 * Math.sin(i * .21) * Math.sin(i * .06 + 2); box(x, i, 1, 1, PH - 2, l > .72 ? '#a8432c' : l > .42 ? '#94381f' : l > .2 ? '#86321c' : '#7a2a19'); }
  for (let j = 10, row = 0; j < PH - 10; j += 6, row++) { box(x, 1, j, PW - 2, 1, '#00000030'); for (let i = 1 + (row % 2) * 7; i < PW - 1; i += 14) box(x, i, j - 5, 1, 5, '#00000026'); }
  crimp(1, 7); crimp(PH - 8, 7);
  for (let i = 0; i < PW; i += 2) { x.clearRect(i, 0, 1, 1); x.clearRect(i + 1, PH - 1, 1, 1); }
  box(x, 1, 8, PW - 2, 1, '#5a1e12'); box(x, 1, PH - 9, PW - 2, 1, '#5a1e12');
  for (let i = 2; i < PW - 2; i += 3) box(x, i, TY, 2, 1, '#5a1e12');
  for (const nx of [1, PW - 4]) { box(x, nx, TY - 1, 3, 1, INK); box(x, nx + 1, TY, 1, 1, INK); }
  text(x, 'BRICK & COIN', PW / 2, 34, `14px ${FD}`, '#ebc152', INK, 'center');
  text(x, SETS.bc1.name, PW / 2, 43, `500 6px ${FU}`, '#f0e4cc', null, 'center');
  const cx = PW / 2, cy = 84, R0 = 30;
  disc(x, cx, cy, R0 + 2, '#5c4410'); disc(x, cx, cy, R0 + 1, '#ebc152'); disc(x, cx, cy, R0, '#1d2440');
  stars(x, cx - R0 + 4, cy - R0 + 4, R0 * 2 - 8, R0 - 6, 18, 9);
  x.save(); x.beginPath(); x.arc(cx, cy, R0, 0, Math.PI * 2); x.clip(); houses(x, cx - R0, R0 * 2, cy + 18, ['#2a2440', '#24203a', '#1e2438'], 77, true); box(x, cx - R0, cy + 18, R0 * 2, 14, '#140d0b'); x.restore();
  const coin = BCART.iconCanvas('coin'); x.imageSmoothingEnabled = false; x.drawImage(coin, Math.round(cx - coin.width), cy - 26, coin.width * 2, coin.height * 2);
  box(x, cx - 17, PH - 22, 34, 10, INK); box(x, cx - 16, PH - 21, 32, 8, '#1a1210');
  text(x, '5 cards', cx, PH - 15, `500 7px ${FU}`, '#ebc152', null, 'center');
  return (PACK_BC = cv);
}

/* ---- the room for Brick & Coin: Millbrook at night, from across the street ---- */
function drawRoomBC(cv, W, H) {
  const S = 4, w = Math.ceil(W / S), h = Math.ceil(H / S); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
  const fy = Math.round(h * .7);
  bands(x, 0, 0, w, fy, ['#07080f', '#0b0e1a', '#101526', '#161c30', '#1c2034']);
  stars(x, 0, 0, w, Math.round(fy * .5), Math.round(w * h / 180), 7, ['#85735d', '#4a3a30', '#b9a78b']);
  houses(x, -4, w + 8, Math.round(fy * .86), ['#161a2a', '#1a1828', '#141826'], 31, true);
  houses(x, -10, w + 20, fy, ['#221a1c', '#2a1e1c', '#1e1818'], 57, true);
  box(x, 0, fy, w, h - fy, '#1a1414'); box(x, 0, fy, w, 1, '#3e2c24');
  for (let j = fy + 3; j < h; j += 5) box(x, 0, j, w, 1, '#141010');
  for (let k = 6; k < w; k += Math.max(30, Math.round(w / 5))) { box(x, k, fy - 18, 1, 18, '#2a2a34'); box(x, k - 1, fy - 20, 3, 2, '#ffd463'); }
}
