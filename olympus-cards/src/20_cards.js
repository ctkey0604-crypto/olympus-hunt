/* ============================== CARD ART ==================================
   Cards, card backs, the pack and the room are all drawn in code, in art pixels, then scaled up K times so the pixels
   stay square. Sprites come from Olympus Hunt (SPR, built by its own art code above).
   ========================================================================== */
const K = 4;                          // canvas pixels per art pixel
const CW = 90, CH = 126;              // a card, in art pixels
const PW = 100, PH = 150, TY = 15;    // the pack, and the line it tears along
const PAD_X = 30, PAD_T = 60;         // room around the pack in its canvas, for the strip to peel up into
const INK = '#140d0b', PANEL = '#1d1411';
const ART = { x: 7, y: 18, w: 76, h: 54 };   // the art window on a card (the holo layer in 00_style.html is clipped to it)
const FD = '"Jersey 10","Pixelify Sans",monospace', FU = '"Inspirapixel Digits","Pixelify Sans",monospace';

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash(s) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
function pen(w, h, k = K) { const c = mkCanvas(w * k, h * k), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.scale(k, k); return [c, x]; }
function box(x, X, Y, W, H, col) { x.fillStyle = col; x.fillRect(X, Y, W, H); }
function disc(x, cx, cy, r, col) { x.fillStyle = col; for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(r * r - dy * dy)); x.fillRect(cx - w, cy + dy, w * 2 + 1, 1); } }
function ring(x, cx, cy, r, col, from = 0, to = Math.PI * 2) {
  x.fillStyle = col; const n = Math.ceil(r * 7);
  for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n; x.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1); }
}
// Bands of colour, top to bottom, with a dithered row between each pair (the pixel-art way to blend).
function bands(x, X, Y, W, H, cols) {
  const n = cols.length, bh = H / n;
  for (let i = 0; i < n; i++) box(x, X, Math.round(Y + i * bh), W, Math.ceil(bh) + 1, cols[i]);
  for (let i = 1; i < n; i++) {
    const yy = Math.round(Y + i * bh);
    x.fillStyle = cols[i]; for (let k = i & 1; k < W; k += 2) x.fillRect(X + k, yy - 1, 1, 1);
    x.fillStyle = cols[i - 1]; for (let k = 1 - (i & 1); k < W; k += 2) x.fillRect(X + k, yy, 1, 1);
  }
}
// A ridge line (hills, cliffs, treetops) filled down to yb.
function ridge(x, X, W, y0, amp, yb, col, seed, f = .15, saw = 0) {
  const r = rng(seed), p1 = r() * 6, p2 = r() * 6; x.fillStyle = col;
  for (let k = 0; k < W; k++) {
    let h = .6 * Math.sin(k * f + p1) + .4 * Math.sin(k * f * 2.3 + p2);
    if (saw) h = h * .4 + (1 - Math.abs(((k + p1 * 3) % saw) / saw * 2 - 1)) * 1.4 - .4;
    const y = Math.round(y0 - amp * h); x.fillRect(X + k, y, 1, yb - y);
  }
}
function stars(x, X, Y, W, H, n, seed, cols = ['#f0e4cc', '#b9a78b', '#85735d']) {
  const r = rng(seed); for (let i = 0; i < n; i++) box(x, X + Math.floor(r() * W), Y + Math.floor(r() * H), 1, 1, cols[i % cols.length]);
}
function cloud(x, cx, cy, w, col, shade) {
  const r = Math.max(2, Math.round(w / 5));
  disc(x, cx - r, cy + 1, r, shade); disc(x, cx + r, cy + 1, r, shade); disc(x, cx, cy, r + 1, shade);
  disc(x, cx - r, cy, r, col); disc(x, cx + r, cy, r, col); disc(x, cx, cy - 1, r + 1, col); box(x, cx - r * 2, cy + 1, r * 4, r - 1, col);
}
function column(x, cx, y0, y1, w, lit, mid, dark) {
  box(x, cx - w / 2 - 1, y0, w + 2, 2, lit); box(x, cx - w / 2 - 1, y0 + 2, w + 2, 1, dark);           // capital
  box(x, cx - w / 2, y0 + 3, w, y1 - y0 - 5, mid);                                                   // shaft
  box(x, cx - w / 2, y0 + 3, 1, y1 - y0 - 5, lit); box(x, cx + w / 2 - 1, y0 + 3, 1, y1 - y0 - 5, dark);
  for (let k = 2; k < w - 2; k += 2) box(x, cx - w / 2 + k, y0 + 4, 1, y1 - y0 - 7, dark + '66');   // fluting
  box(x, cx - w / 2 - 1, y1 - 2, w + 2, 2, lit);                                                     // base
}
function bolt(x, X, Y, s, col, hi) {   // a zig-zag lightning bolt, s pixels a step
  const pts = [[0, 0], [2, 0], [1, 3], [3, 3], [0, 8], [1, 4], [-1, 4]];
  x.fillStyle = col; x.beginPath(); pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](X + a * s, Y + b * s)); x.closePath(); x.fill();
  if (hi) box(x, X + s, Y, Math.max(1, s / 2), s * 2, hi);
}

/* ---- scenes behind the art: one light from the upper left, far layers paler and nearer the sky ---- */
const SCENES = {
  road(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#2e2240', '#4e2c48', '#7e3c44', '#b8603e', '#e09a50']);
    disc(x, X + Math.round(W * .72), gy - 13, 6, '#ffd890'); disc(x, X + Math.round(W * .72), gy - 13, 4, '#fff0c0');
    ridge(x, X, W, gy - 8, 3, gy, '#7a4048', r(), .12); ridge(x, X, W, gy - 3, 2, gy, '#45283a', r(), .2);
    for (const t of [.12, .2, .86]) { const tx = X + Math.round(W * t), th = 9 + Math.round(r() * 5); box(x, tx, gy - th, 3, th, '#2a1a20'); box(x, tx - 1, gy - th + 2, 5, th - 4, '#2a1a20'); }
    box(x, X, gy, W, Y + H - gy, '#5a3c28'); box(x, X, gy + 2, W, 3, '#8a6a44'); for (let k = 0; k < W; k += 4) box(x, X + k, gy + 3, 2, 1, '#a8865a');
  },
  shore(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - 6 - Y, ['#4a86c0', '#6aa2d4', '#9cc6e6', '#cfe4f2']);
    cloud(x, X + Math.round(W * .25), Y + 8, 12, '#ffffff', '#d8e6f2');
    ridge(x, X + Math.round(W * .55), Math.round(W * .4), gy - 9, 2, gy - 6, '#7aa0b8', r(), .25);
    bands(x, X, gy - 6, W, 6, ['#3f9aa8', '#2c7a90']);
    for (let k = (r() * 3) | 0; k < W; k += 5) box(x, X + k, gy - 4, 2, 1, '#e6f2ff');
    box(x, X, gy, W, Y + H - gy, '#d8bc84'); for (let k = 0; k < W; k += 3) box(x, X + k, gy + 2 + (k % 2) * 2, 1, 1, '#b89a64');
    for (let k = 0; k < W; k += 2) box(x, X + k, gy, 1, 1, '#f0e4cc');
  },
  night(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#0b1022', '#141c38', '#1e2a4e', '#2c3a64']);
    stars(x, X, Y, W, gy - Y - 10, 26, r() * 1e9);
    disc(x, X + Math.round(W * .74), Y + 11, 5, '#f0ecd8'); box(x, X + Math.round(W * .74) + 1, Y + 9, 2, 2, '#cfc8b0'); box(x, X + Math.round(W * .74) - 2, Y + 13, 1, 1, '#cfc8b0');
    ridge(x, X, W, gy - 10, 4, gy, '#1e2a48', r(), .2, 7); ridge(x, X, W, gy - 4, 3, gy, '#101628', r(), .3, 5);
    box(x, X, gy, W, Y + H - gy, '#1a2418'); for (let k = 0; k < W; k += 2) box(x, X + k, gy - (k % 4 ? 0 : 1), 1, 1, '#2e3e28');
  },
  meadow(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#3f7fc0', '#5f9ed4', '#8fc0e4', '#bcdcef']);
    cloud(x, X + Math.round(W * .2), Y + 9, 10, '#ffffff', '#d8e6f2'); cloud(x, X + Math.round(W * .7), Y + 6, 8, '#ffffff', '#d8e6f2');
    ridge(x, X, W, gy - 10, 3, gy, '#a8c890', r(), .1); ridge(x, X, W, gy - 5, 3, gy, '#7fa858', r(), .16); ridge(x, X, W, gy - 1, 1, gy, '#5e8a34', r(), .3);
    box(x, X, gy, W, Y + H - gy, '#5e8a34'); const q = rng(r() * 1e9);
    for (let i = 0; i < 14; i++) box(x, X + Math.floor(q() * W), gy + 1 + Math.floor(q() * (Y + H - gy - 2)), 1, 1, i % 3 ? '#f0e4cc' : '#e9c04f');
  },
  sky(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, H, ['#3a74b8', '#5a94cc', '#86b6e0', '#b8d6ee']);
    cloud(x, X + Math.round(W * .15), Y + Math.round(H * .25), 12, '#ffffff', '#d8e6f2');
    cloud(x, X + Math.round(W * .85), Y + Math.round(H * .45), 14, '#ffffff', '#d8e6f2');
    for (let k = -4; k < W + 8; k += 10) cloud(x, X + k, Y + H - 3, 12, '#ffffff', '#c8d8ea');
  },
  underworld(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#0e0a14', '#1a1224', '#261a34', '#30223e']);
    ridge(x, X, W, gy - 14, 5, gy, '#3a2e4a', r(), .35, 6); ridge(x, X, W, gy - 7, 3, gy, '#221a2c', r(), .4, 4);
    bands(x, X, gy - 4, W, 4, ['#2a5a4a', '#1e3e34']); for (let k = 0; k < W; k += 3) box(x, X + k, gy - 3, 1, 1, '#7fe08a');
    box(x, X, gy, W, Y + H - gy, '#1e1a22'); const q = rng(r() * 1e9);
    for (let i = 0; i < 9; i++) { const fx = X + Math.floor(q() * W), fy = gy + 2 + Math.floor(q() * (Y + H - gy - 3)); box(x, fx, fy, 1, 2, '#3e5a3a'); box(x, fx, fy - 1, 1, 1, '#d8d0e8'); }
    for (let i = 0; i < 6; i++) box(x, X + Math.floor(q() * W), Y + 4 + Math.floor(q() * (gy - Y - 16)), 1, 1, '#7fe08a');
  },
  forge(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#1a0e0a', '#2e1410', '#4a1c12', '#7a2e14', '#b84a1a']);
    box(x, X + 4, gy - 9, 14, 3, '#140d0b'); box(x, X + 8, gy - 6, 6, 6, '#140d0b'); box(x, X + 4, gy - 9, 14, 1, '#6a4a3a');   // an anvil
    const q = rng(r() * 1e9); for (let i = 0; i < 12; i++) box(x, X + Math.floor(q() * W), Y + Math.floor(q() * (gy - Y)), 1, 1, i % 2 ? '#ffd463' : '#ff8a2b');
    box(x, X, gy, W, Y + H - gy, '#2a1a14'); for (let k = 0; k < W; k += 2) box(x, X + k, gy, 1, 1, '#ff8a2b');
  },
  garden(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#2a6a6a', '#3f8a80', '#6fb0a0', '#a0d0b8']);
    ridge(x, X, W, gy - 12, 3, gy, '#4e8a6a', r(), .3);
    for (let k = -2; k < W; k += 9) { disc(x, X + k + 4, gy - 5, 5, '#2e5a2a'); disc(x, X + k + 3, gy - 6, 3, '#3e7a3a'); }
    for (let k = 3; k < W; k += 9) { box(x, X + k, gy - 8, 1, 1, '#2c5684'); box(x, X + k + 1, gy - 4, 1, 1, '#e9c04f'); }
    box(x, X, gy, W, Y + H - gy, '#4e7a3a'); for (let k = 0; k < W; k += 3) box(x, X + k, gy + 2, 2, 1, '#6f9a3e');
  },
  temple(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#c9904a', '#e0b06a', '#efd09a', '#f6e4c0']);
    box(x, X, Y, W, 5, '#cfc9bc'); box(x, X, Y + 5, W, 1, '#a39d91'); for (let k = 1; k < W; k += 4) box(x, X + k, Y + 1, 2, 3, '#ebe6db');
    for (const t of [.1, .32, .68, .9]) column(x, X + Math.round(W * t), Y + 6, gy, 6, '#ffffff', '#ebe6db', '#a39d91');
    box(x, X, gy, W, Y + H - gy, '#cfc9bc'); for (let k = 0; k < W; k += 4) box(x, X + k + (gy & 1) * 2, gy + 2, 2, 2, '#b9b2a4'); box(x, X, gy, W, 1, '#ebe6db');
  },
  storm(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#141a30', '#1c2440', '#28324e', '#343f62', '#46527a']);
    for (let k = -6; k < W + 6; k += 14) cloud(x, X + k, Y + 6 + (k % 3), 14, '#28304a', '#1a2036');
    for (let k = 0; k < W; k += 14) box(x, X + k - 4, Y + 12, 10, 1, '#6a76a0');
    bolt(x, X + Math.round(W * .14), Y + 16, 3, '#ffd463', '#fff6d8'); bolt(x, X + Math.round(W * .8), Y + 20, 2, '#ffd463', '#fff6d8');
    for (let k = -4; k < W + 8; k += 10) cloud(x, X + k, gy + 2, 11, '#8a96b8', '#5a6688');
    box(x, X, gy + 4, W, Y + H - gy, '#5a6688');
  },
  void(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, H, ['#08070c', '#110e18', '#1c1626', '#2a2238']);
    stars(x, X, Y, W, H, 40, r() * 1e9, ['#f0e4cc', '#c8b8ff', '#85735d']);
    const cx = X + Math.round(W / 2), cy = Y + Math.round(H * .42);
    ring(x, cx, cy, Math.round(W * .44), '#5c4410'); ring(x, cx, cy, Math.round(W * .44) - 1, '#c9a032', -2.6, -.5); ring(x, cx, cy, Math.round(W * .3), '#8f6c1c', .3, 2.8);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; box(x, Math.round(cx + Math.cos(a) * W * .44) - 1, Math.round(cy + Math.sin(a) * W * .44) - 1, 2, 2, '#e9c04f'); }
    const q = rng(r() * 1e9); for (let i = 0; i < 18; i++) box(x, X + Math.floor(q() * W), Y + Math.floor(q() * H), 1, 1 + (i % 2), '#e9c04f');
    box(x, X + 6, gy, W - 12, 3, '#1f1a28'); box(x, X + 6, gy, W - 12, 1, '#c9a032');
  },
};

function sprCanvas(id) { const f = SPR[id]; return f ? f[0].n : null; }
// Every creature is drawn at the same whole scale (SPR_K), so a Crab stays crab-sized next to a Cyclops, as in the game.
// The few the game draws twice as big (Cerberus, the Calydonian Boar: big in the card data) get one step more. Tall ones
// stand up into the top of the art window; one that still wouldn't fit steps down a whole scale (Talos, big but tall).
// Mythics are full art: they get FULL_K, their own fixed step.
const SPR_K = 2, FULL_K = 3;
const FULL = { gy: 82, panel: 84, top: 7 };   // a full-art card: where the figure stands, where the words start, how high it may reach
function spriteScale(id, maxW, maxH, k) {
  const s = sprCanvas(id); if (!s) return 0;
  while (k > 1 && (s.width * k > maxW || s.height * k > maxH)) k--;
  return k;
}
function artScale(c) {
  return c.r === 'M' ? spriteScale(c.spr, CW - 12, FULL.gy - FULL.top + 1, FULL_K) : spriteScale(c.spr, ART.w - 4, ART.h - 9, SPR_K + (c.big ? 1 : 0));
}
// What a card shows and at what whole scale: an Olympus Hunt sprite, or a Millbrook drawing (22_bcart.js), stepped down
// a whole scale if it wouldn't fit (full: the full-art layout).
function subject(c, full) {
  if (!c.art) return { cv: sprCanvas(c.spr), k: artScale(c) };
  // a portrait is a bust: it sits on the bottom edge of the art, with no ground or shadow, so it has the window's height
  const b = bcSubject(c), bust = c.art.k === 'rival', maxW = full ? CW - 12 : ART.w - 4, maxH = full ? FULL.gy - FULL.top + 1 : bust ? ART.h - 3 : ART.h - 9;
  let k = b.k; while (k > 1 && (b.cv.width * k > maxW || b.cv.height * k > maxH)) k--;
  return { cv: b.cv, k, bust };
}
const isFull = c => c.r === 'M' || c.r === 'D' || !!(c.art && c.art.k === 'lm');   // Mythics, Divines and landmarks are full art
function drawSprite(x, id, cx, gy, k, float) { drawCv(x, sprCanvas(id), cx, gy, k, float); }
function drawCv(x, s, cx, gy, k, float, noShadow) {
  if (!s || !k) return;
  const w = s.width * k, h = s.height * k, X = Math.round(cx - w / 2), Y = float ? Math.round(gy - h / 2) : gy - h + 1;
  if (!float && !noShadow) { x.fillStyle = '#00000059'; const sw = Math.round(w * .42); for (let dy = 0; dy < 3; dy++) { const ww = Math.round(sw * Math.sqrt(1 - ((dy - 1) / 1.6) ** 2)); x.fillRect(Math.round(cx) - ww, gy + dy - 1, ww * 2, 1); } }
  x.imageSmoothingEnabled = false; x.drawImage(s, X, Y, w, h);
}

/* ---- a card's frame: the material says the rarity ---- */
const ICHOR = ['#ffd6e0', '#fff0b0', '#d8ffd0', '#c8f0ff', '#e0d0ff', '#fff6d8'];
function frame(x, r) {
  const m = RAR[r];
  box(x, 2, 0, CW - 4, CH, INK); box(x, 0, 2, CW, CH - 4, INK); box(x, 1, 1, CW - 2, CH - 2, INK);
  box(x, 2, 1, CW - 4, CH - 2, m.lo); box(x, 1, 2, CW - 2, CH - 4, m.lo);
  box(x, 2, 2, CW - 4, CH - 4, m.base);
  if (r === 'D') starlight(x);
  if (r === 'M') for (let i = 2; i < CW - 2; i++) for (let j = 2; j < CH - 2; j++) if (i < 6 || j < 6 || i >= CW - 6 || j >= CH - 6) box(x, i, j, 1, 1, ICHOR[((i + j) >> 2) % ICHOR.length]);
  box(x, 2, 2, CW - 4, 1, m.hi); box(x, 2, 2, 1, CH - 4, m.hi); box(x, 3, CH - 3, CW - 5, 1, m.lo); box(x, CW - 3, 3, 1, CH - 5, m.lo);
  box(x, 5, 5, CW - 10, CH - 10, m.lo); box(x, 6, 6, CW - 12, CH - 12, PANEL);
  if (r === 'C') {            // black-figure pottery: a row of dots around the clay
    for (let i = 6; i < CW - 6; i += 3) { box(x, i, 3, 1, 1, m.ink); box(x, i, CH - 4, 1, 1, m.ink); }
    for (let j = 6; j < CH - 6; j += 3) { box(x, 3, j, 1, 1, m.ink); box(x, CW - 4, j, 1, 1, m.ink); }
  } else if (r === 'U') {     // rivets
    for (const [i, j] of [[3, 3], [CW - 5, 3], [3, CH - 5], [CW - 5, CH - 5], [3, CH / 2 - 1], [CW - 5, CH / 2 - 1], [CW / 2 - 1, 3], [CW / 2 - 1, CH - 5]]) { box(x, i, j, 2, 2, m.lo); box(x, i, j, 1, 1, m.hi); }
  } else if (r === 'R') {     // a fine line of blue inside the silver
    box(x, 6, 6, CW - 12, 1, '#5b9bd5'); box(x, 6, CH - 7, CW - 12, 1, '#5b9bd5');
  } else if (r === 'E') {     // rosettes in the corners
    for (const [i, j] of [[3, 3], [CW - 6, 3], [3, CH - 6], [CW - 6, CH - 6]]) { box(x, i + 1, j, 1, 3, m.hi); box(x, i, j + 1, 3, 1, m.hi); box(x, i + 1, j + 1, 1, 1, m.lo); }
  } else if (r === 'D') {     // a prism of light around the art, and stars on the frame
    prismRing(x, 5, 5, CW - 10, CH - 10);
    for (const [i, j] of [[3, 3], [CW - 4, 3], [3, CH - 4], [CW - 4, CH - 4], [3, CH / 2], [CW - 4, CH / 2]]) sparkle(x, i, j, 1, '#c8b8ff');
  }
}
/* ---- Divine (12 Dec 2026): the starlight frame; and Gilded, gold leaf over any frame ---- */
const PRISM = ['#ff9a8a', '#ffd88a', '#e8ff9a', '#9af0b0', '#8ae0ff', '#9ab0ff', '#d09aff', '#ff9ae0'];
function starlight(x) {        // the frame's band: the night sky, full of stars
  const q = rng(7331);
  for (let i = 2; i < CW - 2; i++) for (let j = 2; j < CH - 2; j++) if (i < 5 || j < 5 || i >= CW - 5 || j >= CH - 5) {
    const v = q(); box(x, i, j, 1, 1, v < .07 ? '#ffffff' : v < .12 ? '#c8b8ff' : v < .14 ? '#ffe9a8' : (i * 3 + j) % 7 ? '#241e52' : '#2c2560');
  }
}
function prismRing(x, X, Y, W, H) {   // a 1px line of rainbow round a box, the colours walking round it
  let k = 0; const put = (i, j) => box(x, i, j, 1, 1, PRISM[(k++ >> 2) % PRISM.length]);
  for (let i = X; i < X + W; i++) put(i, Y); for (let j = Y + 1; j < Y + H; j++) put(X + W - 1, j);
  for (let i = X + W - 2; i >= X; i--) put(i, Y + H - 1); for (let j = Y + H - 2; j > Y; j--) put(X, j);
}
function sparkle(x, cx, cy, r, col, core = '#ffffff') { box(x, cx - r, cy, r * 2 + 1, 1, col); box(x, cx, cy - r, 1, r * 2 + 1, col); box(x, cx, cy, 1, 1, core); }
// Gilded: gold leaf over the frame's band, engraved in a diamond lattice. The rarity keeps a line of its colour inside it.
function gildFrame(x, r) {
  for (let i = 2; i < CW - 2; i++) for (let j = 2; j < CH - 2; j++) if (i < 5 || j < 5 || i >= CW - 5 || j >= CH - 5) {
    const d = ((i + j) & 3) === 0 || ((i - j + 512) & 3) === 0;
    box(x, i, j, 1, 1, d ? '#b8862a' : (i + j) & 1 ? '#f6d36b' : '#ebc152');
  }
  box(x, 2, 2, CW - 4, 1, '#fff2b8'); box(x, 2, 2, 1, CH - 4, '#fff2b8'); box(x, 3, CH - 3, CW - 5, 1, '#8f6c1c'); box(x, CW - 3, 3, 1, CH - 5, '#8f6c1c');
  if (r === 'D') prismRing(x, 5, 5, CW - 10, CH - 10);
  else { const m = RAR[r]; box(x, 5, 5, CW - 10, 1, m.base); box(x, 5, CH - 6, CW - 10, 1, m.base); box(x, 5, 5, 1, CH - 10, m.base); box(x, CW - 6, 5, 1, CH - 10, m.base); }
  for (const [i, j] of [[3, 3], [CW - 4, 3], [3, CH - 4], [CW - 4, CH - 4]]) sparkle(x, i, j, 1, '#fff2b8');
}
// A figure with a line of starlight round it, standing on gy (whole scale k)
function haloFig(x, id, cx, gy, k, col = '#e4ecff') {
  const s = sprCanvas(id); if (!s) return;
  const w = s.width * k, h = s.height * k, X0 = Math.round(cx - w / 2), Y0 = gy - h + 1, glow = solidCanvas(s, col);
  x.imageSmoothingEnabled = false;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) x.drawImage(glow, X0 + dx, Y0 + dy, w, h);
  x.drawImage(s, X0, Y0, w, h);
}
// The Divine paintings: each fills the whole card (x, X, Y, W, H, gy, r as a scene). Millbrook's are in 22_bcart.js.
const DIVINE_ART = {
  // the three sons of Cronus over the three realms they drew lots for: the sea, the sky and the underworld
  brothers(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#0a0820', '#141038', '#221a52', '#2e2464', '#3a2c70']);
    stars(x, X, Y, W, gy - Y - 16, 46, r() * 1e9, ['#ffffff', '#c8b8ff', '#ffe9a8', '#8a7ec8']);
    const q = rng(r() * 1e9); for (let i = 0; i < 70; i++) { const t = q(); box(x, X + Math.round(t * W), Y + 12 + Math.round(t * 20 + (q() - .5) * 9), 1, 1, i % 3 ? '#3e3478' : '#6a5eb0'); }   // the Milky Way
    const third = Math.round(W / 3), base = gy - 16;
    bands(x, X, base, third, Y + H - base, ['#2c7a90', '#1e5a74', '#163e58']);                           // the sea
    for (let j = base + 2; j < Y + H; j += 4) for (let k = (j >> 2) % 3; k < third; k += 5) box(x, X + k, j, 2, 1, '#bfe6ff');
    bands(x, X + W - third, base, third, Y + H - base, ['#2a1e3a', '#1c1428', '#120c1a']);               // the underworld
    for (let k = 2; k < third; k += 5) { box(x, X + W - third + k, base - 1, 1, 3, '#7fe08a'); box(x, X + W - third + k, base - 2, 1, 1, '#c8ffd0'); }
    box(x, X + third, base + 3, W - 2 * third, Y + H - base, '#f6f0ff');                                // the sky's clouds, between
    for (let k = third - 2; k <= W - third + 2; k += 7) cloud(x, X + k, base + 3, 9, '#f6f0ff', '#c8b8e8');
    bolt(x, X + Math.round(W / 2) - 3, Y + 15, 2, '#ffd463', '#fff6d8');
    haloFig(x, 'poseidon', X + 15, gy - 5, 2); haloFig(x, 'hades', X + W - 15, gy - 5, 2); haloFig(x, 'zeus', X + W / 2, gy, 2);
  },
  // Mount Olympus at night, above a sea of clouds, the gods' temple lit on its peak
  olympus(x, X, Y, W, H, gy, r) {
    bands(x, X, Y, W, gy - Y, ['#0a0820', '#161040', '#2a1c58', '#4a2a6a', '#7a3a6a', '#b85a6a']);
    stars(x, X, Y, W, 40, 50, r() * 1e9, ['#ffffff', '#c8b8ff', '#ffe9a8', '#8a7ec8']);
    sparkle(x, X + 12, Y + 22, 2, '#c8b8ff'); sparkle(x, X + W - 13, Y + 28, 1, '#ffe9a8');
    const px = X + Math.round(W / 2), py = Y + 38;
    x.fillStyle = '#ffe9a81c';
    for (let a = -3; a <= 3; a++) { x.beginPath(); x.moveTo(px, py - 8); x.lineTo(px + a * 15 - 4, Y); x.lineTo(px + a * 15 + 4, Y); x.closePath(); x.fill(); }   // its light
    for (let k = 0; k < W; k++) {                                                                       // the mountain, lit from the left
      const d = Math.abs(X + k - px), top = py + Math.round(d * 1.2 + (d > 5 ? Math.sin(k * .9) * 1.5 : 0)); if (top >= gy) continue;
      const lit = X + k < px, snow = Math.max(0, 11 - Math.round(d * .45));
      box(x, X + k, top, 1, gy - top, lit ? '#5a4e86' : '#3a3260');
      if (snow) box(x, X + k, top, 1, snow, lit ? '#f6f0ff' : '#b8b0d8');
    }
    disc(x, px, py - 8, 15, '#ffe9a814'); disc(x, px, py - 8, 10, '#ffe9a81c');
    const tx = px - 11, ty = py - 1;                                                                   // the temple: steps, columns, a gold roof
    box(x, tx - 1, ty, 24, 2, '#cfc9bc'); box(x, tx, ty - 1, 22, 1, '#ebe6db');
    for (let i = 0; i < 4; i++) { box(x, tx + 1 + i * 6, ty - 10, 3, 9, '#f6f0ff'); box(x, tx + 3 + i * 6, ty - 10, 1, 9, '#a39dc0'); }
    for (let i = 0; i < 3; i++) box(x, tx + 4 + i * 6, ty - 9, 3, 8, '#ffd46355');
    box(x, tx - 1, ty - 12, 24, 2, '#e6b844');
    for (let j = 0; j < 5; j++) box(x, tx + j * 2, ty - 13 - j, 22 - j * 4, 1, j % 2 ? '#fff2b8' : '#e6b844');
    for (let k = -6; k < W + 8; k += 9) cloud(x, X + k, gy - 7 + (k & 1), 11, '#f6f0ff', '#c8b8e8');   // the sea of clouds
    box(x, X, gy - 3, W, Y + H - gy + 3, '#f6f0ff');
  },
};
function text(x, s, X, Y, font, col, shadow = INK, align = 'left') {
  x.font = font; x.textAlign = align; x.textBaseline = 'alphabetic';
  if (shadow) { x.fillStyle = shadow; x.fillText(s, X + 1, Y + 1); }
  x.fillStyle = col; x.fillText(s, X, Y);
}
function wrap(x, s, font, w) {
  x.font = font; const out = []; let line = '';
  for (const word of s.split(' ')) { const t = line ? line + ' ' + word : word; if (x.measureText(t).width > w && line) { out.push(line); line = word; } else line = t; }
  if (line) out.push(line); return out;
}

/* ---- the front of a card ---- */
const FRONTS = {}, TIGHT = new Set();
// gild: a gilded copy's number (0 for none): gold leaf on the frame, its name in gold, and "Gilded No. 3" on it
function cardFront(id, foil, gild = 0) {
  gild = Math.max(0, Math.floor(Number(gild) || 0));
  const key = id + (gild ? '#' + gild : foil ? '*' : ''); if (FRONTS[key]) return FRONTS[key];
  const c = CARD[id], m = RAR[c.r], full = isFull(c), [cv, x] = pen(CW, CH), seed = rng(hash(id));
  frame(x, c.r);
  if (gild) gildFrame(x, c.r);
  if (c.paint) {              // Divines: a painting over the whole card
    x.save(); x.beginPath(); x.rect(6, 6, CW - 12, CH - 12); x.clip();
    DIVINE_ART[c.paint](x, 6, 6, CW - 12, CH - 12, FULL.gy, seed);
    x.restore();
    box(x, 6, 6, CW - 12, 12, '#0a0820b3');
    box(x, 6, FULL.panel, CW - 12, CH - 6 - FULL.panel, '#100c2af2'); prismRing(x, 6, FULL.panel, CW - 12, 1);
  } else if (full) {
    const sub = subject(c, full);                 // Mythics (and landmarks) are full art: the scene fills the card, the figure stands on the words' panel
    x.save(); x.beginPath(); x.rect(6, 6, CW - 12, CH - 12); x.clip();
    SCENES[c.bg](x, 6, 6, CW - 12, CH - 12, FULL.gy, seed);
    drawCv(x, sub.cv, CW / 2, FULL.gy, sub.k);
    x.restore();
    box(x, 6, 6, CW - 12, 12, '#140d0bb3');
    box(x, 6, FULL.panel, CW - 12, CH - 6 - FULL.panel, '#140d0bf0'); box(x, 6, FULL.panel, CW - 12, 1, m.lo);
  } else {
    const sub = subject(c, full);
    box(x, ART.x - 1, ART.y - 1, ART.w + 2, ART.h + 2, m.lo);
    x.save(); x.beginPath(); x.rect(ART.x, ART.y, ART.w, ART.h); x.clip();
    const gy = ART.y + ART.h - 8, float = c.bg === 'sky';
    SCENES[c.bg](x, ART.x, ART.y, ART.w, ART.h, gy, seed);
    drawCv(x, sub.cv, ART.x + ART.w / 2, sub.bust ? ART.y + ART.h - 1 : float ? ART.y + ART.h / 2 : gy, sub.k, float, sub.bust);
    box(x, ART.x, ART.y, ART.w, 1, '#00000040'); box(x, ART.x, ART.y, 1, ART.h, '#00000030');
    x.restore();
    box(x, ART.x - 1, ART.y - 1, ART.w + 2, 1, m.hi);
  }
  // name; a long one steps down a size to fit
  let ns = 11; x.font = `${ns}px ${FD}`; while (x.measureText(c.name).width > CW - 18 && ns > 8) x.font = `${--ns}px ${FD}`;
  text(x, c.name, 9, 15, `${ns}px ${FD}`, gild ? '#ffe08a' : '#f0e4cc');
  // type line: monster, god or Titan
  const ty = full ? FULL.panel + 8 : 81;
  text(x, c.kind, 9, ty, `500 6px ${FU}`, m.hi);
  if (gild) text(x, `Gilded No. ${gild}`, CW - 9, ty, `500 6px ${FU}`, '#ffe08a', null, 'right');
  // words: the title (gods and Titans), then the flavour text, at the largest size that fits
  const top = full ? FULL.panel + 10 : 85, room = (full ? 113 : 110) - top;
  let fs = 6, lines;
  for (; fs >= 4.5; fs -= .5) {
    const f = `${fs}px ${FU}`, tl = c.title ? wrap(x, c.title, `500 ${f}`, CW - 18) : [], fl = wrap(x, c.txt, f, CW - 18);
    lines = [...tl.map(t => [t, `500 ${f}`, m.hi]), ...fl.map(t => [t, f, '#b9a78b'])];
    if (lines.length * (fs + 1.5) <= room) break;
  }
  lines.forEach(([t, f, col], i) => text(x, t, 9, top + fs + i * (fs + 1.5), f, col, null));
  if (lines.length * (fs + 1.5) > room) TIGHT.add(id);   // (test/check.js: every card's words fit)
  // foot: series, rarity in words, number
  const fy = CH - 9;
  text(x, SETS[c.set].short, 9, fy + 1, `5px ${FU}`, '#85735d', null);
  text(x, m.name, CW / 2, fy + 1, `500 5px ${FU}`, m.hi, null, 'center');
  text(x, `${String(c.no).padStart(2, '0')}/${SETS[c.set].size}`, CW - 9, fy + 1, `5px ${FU}`, c.r === 'D' ? '#c8b8ff' : '#85735d', null, 'right');   // a Divine: 61/60
  return (FRONTS[key] = cv);
}

/* ---- the back every card shares: a meander border and a wreathed thunderbolt ---- */
const MEANDER = ['1111111100', '1000000100', '1011110100', '1010010100', '1010000100', '1011111100', '1000000000', '1111111111'];
function meander(x, X, Y, W, col) {
  x.fillStyle = col;
  for (let i = 0; i < W; i++) for (let j = 0; j < MEANDER.length; j++) if (MEANDER[j][i % 10] === '1') x.fillRect(X + i, Y + j, 1, 1);
}
const gameOf = set => (SETS[set] || SETS[SET]).game;
function cardBack(game = CFG.game || 'oh') { return game === 'bc' ? cardBackBC() : cardBackOH(); }
let BACK = null;
function cardBackOH() {
  if (BACK) return BACK;
  const [cv, x] = pen(CW, CH);
  box(x, 2, 0, CW - 4, CH, INK); box(x, 0, 2, CW, CH - 4, INK); box(x, 1, 1, CW - 2, CH - 2, INK);
  box(x, 2, 2, CW - 4, CH - 4, '#86391a'); box(x, 3, 3, CW - 6, CH - 6, '#cf6a2f'); box(x, 3, 3, CW - 6, 1, '#f09a5a'); box(x, 3, 3, 1, CH - 6, '#f09a5a');
  box(x, 6, 6, CW - 12, CH - 12, '#86391a'); box(x, 7, 7, CW - 14, CH - 14, '#1d1411');
  meander(x, 9, 10, CW - 18, '#86391a'); meander(x, 9, CH - 18, CW - 18, '#86391a');
  const cx = CW / 2, cy = CH / 2 - 2;
  disc(x, cx, cy, 25, '#130d0b'); ring(x, cx, cy, 25, '#8f6c1c'); ring(x, cx, cy, 24, '#ebc152'); ring(x, cx, cy, 22, '#5c4410');
  for (let i = 0; i < 9; i++) for (const side of [-1, 1]) {      // a laurel wreath, two branches meeting at the bottom
    const a = Math.PI / 2 + side * (.45 + i * .27), lx = Math.round(cx + Math.cos(a) * 18), ly = Math.round(cy + Math.sin(a) * 18);
    box(x, lx - 1, ly, 3, 2, '#4e6e2b'); box(x, lx, ly - 1, 2, 2, '#9bbb55'); box(x, lx, ly - 1, 1, 1, '#c8e090');
  }
  bolt(x, cx - 4, cy - 15, 4, '#ebc152', '#fff6d8');
  text(x, 'OLYMPUS HUNT', cx, CH - 24, `9px ${FD}`, '#cf6a2f', INK, 'center');
  return (BACK = cv);
}

/* ---- a card you haven't found yet, for the library: its shadow and its number ---- */
const MISS = {};
function cardMissing(id) {
  if (MISS[id]) return MISS[id];
  const c = CARD[id], [cv, x] = pen(CW, CH, 2);
  box(x, 1, 1, CW - 2, CH - 2, '#1a1210'); box(x, 2, 2, CW - 4, CH - 4, '#231915');
  for (let i = 4; i < CW - 4; i += 4) { box(x, i, 2, 2, 1, '#3e2c24'); box(x, i, CH - 3, 2, 1, '#3e2c24'); }
  for (let j = 4; j < CH - 4; j += 4) { box(x, 2, j, 1, 2, '#3e2c24'); box(x, CW - 3, j, 1, 2, '#3e2c24'); }
  if (c.r === 'D') { stars(x, 3, 3, CW - 6, CH - 6, 34, hash(id), ['#3a3070', '#2c2560', '#4a3e88']); prismRing(x, 2, 2, CW - 4, CH - 4); }
  const s = c.paint ? null : c.art ? bcSubject(c).cv : sprCanvas(c.spr), sh = s && solidCanvas(s, '#2e221c');
  if (sh) { let k = c.art ? bcSubject(c).k : spriteScale(c.spr, 70, 56, SPR_K); while (k > 1 && (sh.width * k > 70 || sh.height * k > 56)) k--; x.drawImage(sh, Math.round(CW / 2 - sh.width * k / 2), Math.round(68 - sh.height * k), sh.width * k, sh.height * k); }
  const dv = c.r === 'D';
  if (dv) text(x, '?', CW / 2, 62, `40px ${FD}`, '#3a3070', null, 'center');
  text(x, String(c.no).padStart(2, '0'), CW / 2, 98, `16px ${FD}`, dv ? '#5a4e98' : '#4a382e', null, 'center');
  text(x, RAR[c.r].name, CW / 2, 109, `500 6px ${FU}`, dv ? '#8a7ec8' : '#5e483b', null, 'center');
  return (MISS[id] = cv);
}

/* ---- the pack: terracotta foil, a red-figure Zeus in a gold medallion, crimped ends ---- */
function packImage(set = G.set, kind = G.kind) {
  const base = gameOf(set) === 'bc' ? packImageBC() : packImageOH();
  return kind === 'grand' ? grandImage(gameOf(set), base) : base;
}
// A grand pack (13 Dec 2026): the same pack in gold, with gold rails down its sides and a gold plate: GRAND · 8 cards
const GRAND_IMG = {};
function grandImage(game, base) {
  if (GRAND_IMG[game]) return GRAND_IMG[game];
  const [cv, x] = pen(PW, PH), med = game === 'bc' ? [PW / 2, 84, 32] : [PW / 2, 89, 34];
  x.drawImage(base, 0, 0, PW, PH);
  x.save(); x.beginPath(); x.rect(1, 1, PW - 2, PH - 2); x.arc(med[0], med[1], med[2], 0, Math.PI * 2); x.clip('evenodd');
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#ffd46366'; x.fillRect(0, 0, PW, PH); x.restore();   // the foil turns gold
  for (let j = 9; j < PH - 9; j++) for (const i of [1, PW - 4]) { box(x, i, j, 3, 1, j % 6 < 3 ? '#fff2b8' : '#e6b844'); box(x, i + (i > 2 ? 0 : 2), j, 1, 1, '#8f6c1c'); }
  const cx = PW / 2;
  box(x, cx - 31, PH - 23, 62, 12, INK); box(x, cx - 30, PH - 22, 60, 10, '#e6b844'); box(x, cx - 30, PH - 22, 60, 1, '#fff2b8'); box(x, cx - 30, PH - 13, 60, 1, '#8f6c1c');
  text(x, 'GRAND · 8 cards', cx, PH - 14.5, `500 7px ${FU}`, '#2a1e08', null, 'center');
  for (const [i, j, r] of [[9, 62, 2], [PW - 10, 112, 2], [14, 120, 1], [PW - 15, 58, 1]]) sparkle(x, i, j, r, '#fff2b8');
  return (GRAND_IMG[game] = cv);
}
let PACK_IMG = null;
function packImageOH() {
  if (PACK_IMG) return PACK_IMG;
  const [cv, x] = pen(PW, PH);
  const crimp = (y0, h) => { for (let i = 0; i < PW; i++) for (let j = 0; j < h; j++) box(x, i, y0 + j, 1, 1, (i >> 1) % 2 ? '#e8874a' : (j % 3 ? '#b85a2a' : '#cf6a2f')); };
  box(x, 0, 0, PW, PH, INK);
  for (let i = 1; i < PW - 1; i++) {                       // foil: vertical bands of light
    const l = .5 + .5 * Math.sin(i * .19) * Math.sin(i * .05 + 1);
    box(x, i, 1, 1, PH - 2, l > .72 ? '#d9743a' : l > .42 ? '#c4602c' : l > .2 ? '#b0532a' : '#9c4824');
  }
  crimp(1, 7); crimp(PH - 8, 7);
  for (let i = 0; i < PW; i += 2) { x.clearRect(i, 0, 1, 1); x.clearRect(i + 1, PH - 1, 1, 1); }   // crimped teeth
  box(x, 1, 8, PW - 2, 1, '#86391a'); box(x, 1, PH - 9, PW - 2, 1, '#86391a');
  for (let i = 2; i < PW - 2; i += 3) box(x, i, TY, 2, 1, '#86391a');                  // the dotted tear line
  for (const nx of [1, PW - 4]) { box(x, nx, TY - 1, 3, 1, INK); box(x, nx + 1, TY, 1, 1, INK); }   // notches
  meander(x, 6, 19, PW - 12, '#1a1210');
  text(x, 'OLYMPUS HUNT', PW / 2, 42, `15px ${FD}`, '#f0e4cc', INK, 'center');
  text(x, SETS[SET].name, PW / 2, 51, `500 6px ${FU}`, '#1a1210', null, 'center');
  const cx = PW / 2, cy = 89, R0 = 32;
  disc(x, cx, cy, R0 + 2, '#5c4410'); disc(x, cx, cy, R0 + 1, '#ebc152'); disc(x, cx, cy, R0, '#1a1210');
  ring(x, cx, cy, R0 - 2, '#3a2416');
  const z = sprCanvas('zeus');
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; box(x, Math.round(cx + Math.cos(a) * (R0 - 6)), Math.round(cy + Math.sin(a) * (R0 - 6)), 1, 1, '#3a2416'); }
  bolt(x, cx + 9, cy - 24, 3, '#ebc152', '#fff6d8'); bolt(x, cx - 22, cy - 14, 2, '#8f6c1c');
  if (z) { const k = 3; x.drawImage(z, Math.round(cx - z.width * k / 2) - 2, cy + R0 - 3 - z.height * k, z.width * k, z.height * k); }
  for (let i = 0; i < 7; i++) { const a = -2.6 + i * .25; box(x, Math.round(cx + Math.cos(a) * (R0 - 5)), Math.round(cy + Math.sin(a) * (R0 - 5)), 1, 1, '#ebc152'); }
  box(x, cx - 17, PH - 22, 34, 10, INK); box(x, cx - 16, PH - 21, 32, 8, '#1a1210');
  text(x, '5 cards', cx, PH - 15, `500 7px ${FU}`, '#ebc152', null, 'center');
  return (PACK_IMG = cv);
}

// Draws the pack as it is now: s = { t: how far it's torn (art px), dir: 1 left-to-right or -1, jag, gone: the strip has
// come off, glow: colour of the light inside (the best card's), gi: how bright, sheen: -1..1 where the foil catches light }
function drawPack(cv, s) {
  const x = cv.getContext('2d'), img = packImage();
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.imageSmoothingEnabled = false; x.scale(K, K); x.translate(PAD_X, PAD_T);
  if (!s.t) x.drawImage(img, 0, 0, PW, PH);
  else {
    const fx = s.dir > 0 ? s.t : PW - s.t, a = s.dir > 0 ? 0 : PW;
    const tearPath = () => { for (let k = 0; k <= s.t; k++) { const px = a + s.dir * k; x.lineTo(px, TY + s.jag[Math.round(px)]); } };
    x.save(); x.beginPath(); x.moveTo(a, PH); x.lineTo(a, TY + s.jag[a]); tearPath(); x.lineTo(fx, -2); x.lineTo(PW - a, -2); x.lineTo(PW - a, PH); x.closePath(); x.clip();
    x.drawImage(img, 0, 0, PW, PH); x.restore();
    // the light inside, spilling out of the opened part
    if (s.gi > 0) {
      x.save(); x.globalCompositeOperation = 'lighter';
      const g = x.createLinearGradient(0, TY - 9, 0, TY + 2), gi = Math.min(1, s.gi), hex = v => Math.round(v).toString(16).padStart(2, '0');
      g.addColorStop(0, s.glow + '00'); g.addColorStop(.7, s.glow + hex(gi * 150)); g.addColorStop(1, s.glow + hex(gi * 255));
      x.fillStyle = g; x.fillRect(Math.min(a, fx), TY - 9, Math.abs(fx - a), 11);
      x.restore();
      box(x, Math.min(a, fx) + 1, TY + 1, Math.max(0, Math.abs(fx - a) - 2), 1, '#f0e4cc');     // the top edge of the cards inside
    }
    if (!s.gone && s.t < PW) {         // the strip, peeling up around the end of the tear
      x.save(); x.translate(fx, TY); x.rotate(s.dir * s.peel); x.translate(-fx, -TY);
      x.beginPath(); x.moveTo(a, -2); x.lineTo(fx, -2); for (let k = s.t; k >= 0; k--) { const px = a + s.dir * k; x.lineTo(px, TY + s.jag[Math.round(px)]); } x.closePath(); x.clip();
      x.imageSmoothingEnabled = true; x.drawImage(img, 0, 0, PW, PH);
      x.fillStyle = `rgba(20,13,11,${Math.min(.45, s.peel * .5)})`; x.fillRect(0, -2, PW, TY + 4);
      x.restore();
    }
  }
  if (s.sheen !== undefined) {         // foil catching the light, wherever the pack is tilted
    x.save(); x.globalCompositeOperation = 'source-atop';
    const sx = PW / 2 + s.sheen * PW * .9, g = x.createLinearGradient(sx - 34, 0, sx + 34, PH * .55);
    g.addColorStop(0, '#fff0c000'); g.addColorStop(.45, '#fff0c033'); g.addColorStop(.5, '#fff6d866'); g.addColorStop(.55, '#fff0c033'); g.addColorStop(1, '#fff0c000');
    x.fillStyle = g; x.fillRect(0, 0, PW, PH); x.restore();
  }
}
// The torn-off strip as its own picture, to send flying.
function stripImage(s) {
  const img = packImage(), [cv, x] = pen(PW, TY + 3);
  x.beginPath(); x.moveTo(0, 0); x.lineTo(PW, 0); for (let k = PW; k >= 0; k--) x.lineTo(k, TY + s.jag[k]); x.closePath(); x.clip();
  x.drawImage(img, 0, 0, PW, PH); return cv;
}
function jagLine(seed) { const r = rng(seed), j = new Int8Array(PW + 1); let v = 0; for (let k = 0; k <= PW; k++) { v = Math.max(-1, Math.min(1, v + (r() < .33 ? -1 : r() < .5 ? 1 : 0))); j[k] = v; } return j; }

/* ---- the room: a temple on Olympus at night, lamplit ---- */
function drawRoom(cv, W, H) { if (CFG.game === 'bc') drawRoomBC(cv, W, H); else drawRoomOH(cv, W, H); }
function drawRoomOH(cv, W, H) {
  const S = 4, w = Math.ceil(W / S), h = Math.ceil(H / S); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
  const fy = Math.round(h * .66);
  bands(x, 0, 0, w, fy, ['#0a070c', '#0e0a10', '#130d12', '#1a1114', '#221614']);
  stars(x, 0, 0, w, Math.round(fy * .6), Math.round(w * h / 160), 7, ['#85735d', '#4a3a30', '#b9a78b']);
  ridge(x, 0, w, Math.round(fy * .78), Math.max(4, h * .05), fy, '#2a1c1c', 11, .05); ridge(x, 0, w, Math.round(fy * .86), Math.max(3, h * .03), fy, '#1f1514', 12, .09);
  // the floor: big stone slabs, lit in the middle by the lamp
  box(x, 0, fy, w, h - fy, '#1d1411');
  for (let j = fy; j < h; j++) { const t = (j - fy) / (h - fy); if (((j - fy) % Math.max(4, Math.round(6 + t * 10))) === 0) box(x, 0, j, w, 1, '#150e0c'); }
  box(x, 0, fy, w, 1, '#3e2c24');
  // columns at both edges, lit from the middle of the room
  const cwid = Math.max(8, Math.round(w * .07));
  for (const side of [0, 1]) {
    for (const [off, k] of [[0, 1], [cwid * 1.9, .55]]) {
      const cw = Math.round(cwid * k), cx = side ? w - off - cw / 2 - 2 : off + cw / 2 + 2, top = 0, bot = fy + Math.round((1 - k) * 6);
      box(x, cx - cw / 2, top, cw, bot - top, k < 1 ? '#1a1210' : '#241a16');
      for (let i = 2; i < cw - 2; i += 3) box(x, cx - cw / 2 + i, top, 1, bot - top - 2, '#00000040');
      box(x, side ? cx - cw / 2 : cx + cw / 2 - 2, top, 2, bot - top, k < 1 ? '#2e221c' : '#4a3a30');
      box(x, cx - cw / 2 - 2, bot - 3, cw + 4, 3, '#2a1e19');
    }
  }
}
