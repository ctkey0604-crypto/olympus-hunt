'use strict';
/* ============================================================================
   LANDMARK ART (v0.23): the five great buildings north of town, drawn like the rest of Millbrook (dark outlines, flat
   pixel shading). A site gets a paved plaza when it opens; each stage raises a third of the building, with scaffolding
   over the rest until it's done. 52 x 72 px each, ground along the bottom.
   ========================================================================== */
const LM_SPR = {};
function lmBox(P, x, y, w, h, fill, hi, lo) { P.r(x, y, w, h, K); P.r(x + 1, y + 1, w - 2, h - 2, fill); if (hi) P.r(x + 1, y + 1, w - 2, 1, hi); if (lo) P.r(x + 1, y + h - 2, w - 2, 1, lo); }
function lmWin(P, x, y, w, h, lit) { P.r(x, y, w, h, K); P.r(x + 1, y + 1, w - 2, h - 2, lit ? '#ffd463' : '#3a5a7a'); if (!lit && h > 3) P.r(x + 1, y + 1, 1, h - 3, '#6f9cc4'); }
const LM_ART = {
  clock(P) {   // a brick tower with a clock face, a slate spire and a gold tip
    lmBox(P, 14, 58, 24, 14, '#a9a294', '#cfc8b8', '#7f7868');                    // stone base
    P.r(23, 63, 6, 9, K); P.r(24, 64, 4, 8, '#5a3a22');                               // door
    lmBox(P, 17, 18, 18, 41, '#b4553b', '#cf6a4c', '#8a3b29');                        // brick shaft
    for (let y = 22; y < 56; y += 4) P.r(18, y, 16, 1, '#9a4532');
    lmWin(P, 23, 44, 6, 8, false);
    P.ell(26, 27, 7, 7, K); P.ell(26, 27, 6, 6, '#f0e4cc'); P.r(26, 22, 1, 5, K); P.r(26, 27, 4, 1, K);   // clock
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; P.p(26 + Math.round(Math.cos(a) * 5), 27 + Math.round(Math.sin(a) * 5), '#8a5a34'); }
    lmBox(P, 15, 16, 22, 4, '#7f7868', '#a9a294');                                    // cornice
    for (let y = 0; y < 15; y++) { const w = Math.max(2, Math.round(20 - y * 1.3)); P.r(26 - w / 2 - 1, 15 - y, w + 2, 1, K); P.r(26 - w / 2, 15 - y, w, 1, y < 2 ? '#3d4a5a' : '#4d5d70'); }   // spire
    P.r(25, 0, 3, 3, K); P.r(26, 1, 1, 2, '#ebc152'); P.p(26, 0, '#ffd463');
  },
  station(P) {   // a long hall with an arched glass train shed and a clock over the entrance
    lmBox(P, 2, 40, 48, 32, '#c9a77a', '#e0c49a', '#9a7a52');                         // front
    for (let x = 6; x < 48; x += 8) lmWin(P, x, 46, 5, 10, false);
    P.r(21, 56, 10, 16, K); P.r(22, 57, 8, 15, '#3a2a1e'); P.ell(26, 57, 5, 4, K); P.ell(26, 57, 4, 3, '#3a2a1e');   // arch door
    for (let y = 0; y < 18; y++) { const w = Math.round(44 * Math.sqrt(1 - Math.pow((17 - y) / 18, 2))); P.r(26 - w / 2 - 1, 22 + y, w + 2, 1, K); P.r(26 - w / 2, 22 + y, w, 1, y % 4 === 0 ? '#8a93a0' : '#9fc3e0'); }   // glass shed
    for (let x = 10; x < 44; x += 6) P.r(x, 24, 1, 16, '#6f7a88');
    lmBox(P, 20, 14, 12, 12, '#c9a77a', '#e0c49a'); P.ell(26, 20, 4, 4, K); P.ell(26, 20, 3, 3, '#f0e4cc'); P.r(26, 18, 1, 2, K); P.r(26, 20, 2, 1, K);
    P.r(25, 8, 3, 6, K); P.r(26, 9, 1, 5, '#8a93a0'); P.r(27, 9, 6, 4, K); P.r(28, 10, 4, 2, '#d9493b');   // flag
  },
  opera(P) {   // columns, a pediment and a green copper dome
    lmBox(P, 2, 44, 48, 28, '#e8dcc4', '#f6eedc', '#bfb39a');
    for (let x = 6; x < 48; x += 7) { P.r(x, 46, 3, 24, '#f6eedc'); P.r(x + 2, 46, 1, 24, '#bfb39a'); }
    P.r(1, 68, 50, 4, K); P.r(2, 69, 48, 3, '#bfb39a');                                // steps
    for (let y = 0; y < 10; y++) { const w = 50 - y * 5; P.r(26 - w / 2, 43 - y, w, 1, K); if (w > 2) P.r(26 - w / 2 + 1, 43 - y, w - 2, 1, y === 0 ? '#bfb39a' : '#f0e4cc'); }   // pediment
    P.ell(26, 38, 2, 2, '#ebc152');
    P.ell(26, 23, 11, 10, K); P.ell(26, 23, 10, 9, '#4f9a84'); P.ell(23, 19, 4, 4, '#6fbaa4');   // dome, then the drum cuts it in half
    lmBox(P, 16, 22, 20, 12, '#e8dcc4', '#f6eedc'); lmWin(P, 20, 25, 4, 6, true); lmWin(P, 28, 25, 4, 6, true);
    P.r(25, 9, 3, 5, K); P.r(26, 10, 1, 4, '#ebc152'); P.p(26, 9, '#ffd463');
  },
  hall(P) {   // a glass exhibition hall with an arched roof and flags
    lmBox(P, 2, 36, 48, 36, '#cfe3f0', '#e8f3fa', '#8fb3cc');
    for (let x = 3; x < 49; x += 5) P.r(x, 37, 1, 34, '#6f8ea6');
    for (let y = 44; y < 70; y += 6) P.r(3, y, 46, 1, '#6f8ea6');
    P.r(20, 58, 12, 14, K); P.r(21, 59, 10, 13, '#3a5a7a');
    for (let y = 0; y < 14; y++) { const w = Math.round(48 * Math.sqrt(1 - Math.pow((13 - y) / 14, 2))); P.r(26 - w / 2 - 1, 22 + y, w + 2, 1, K); P.r(26 - w / 2, 22 + y, w, 1, y % 3 ? '#b7d6ea' : '#8fb3cc'); }
    for (const [fx, col] of [[8, '#d9493b'], [26, '#ebc152'], [43, '#4f9a84']]) { P.r(fx, 10 + (fx === 26 ? -4 : 6), 1, 14 - (fx === 26 ? -4 : 6), K); P.r(fx + 1, 10 + (fx === 26 ? -4 : 6), 6, 4, K); P.r(fx + 2, 11 + (fx === 26 ? -4 : 6), 4, 2, col); }
  },
  tower(P) {   // a tall office tower, windows lit, a gold crown and a spire
    lmBox(P, 12, 56, 28, 16, '#3d4a5a', '#56667a', '#2a3340');
    P.r(22, 62, 8, 10, K); P.r(23, 63, 6, 9, '#ffd463');
    lmBox(P, 15, 14, 22, 43, '#4d5d70', '#6a7d93', '#2a3340');
    for (let y = 17; y < 54; y += 5) for (let x = 17; x < 35; x += 4) lmWin(P, x, y, 3, 3, (x * 7 + y * 3) % 5 !== 0);
    lmBox(P, 13, 10, 26, 5, '#ebc152', '#ffd463', '#b8862b');                         // gold crown
    for (let x = 14; x < 38; x += 4) P.r(x, 8, 2, 2, '#ebc152');
    P.r(25, 0, 3, 10, K); P.r(26, 1, 1, 9, '#ebc152'); P.p(26, 0, '#ffd463');
  },
};
// the sprite at a stage (0 = an open site, 3 = finished): the bottom part of the building, scaffolding over the rest
function landmarkSprite(id, st) {
  const key = id + st; if (LM_SPR[key]) return LM_SPR[key];
  const full = document.createElement('canvas'); full.width = LM_W; full.height = LM_H; LM_ART[id](Painter(full.getContext('2d')));
  const c = document.createElement('canvas'); c.width = LM_W; c.height = LM_H; const x = c.getContext('2d'), P = Painter(x);
  if (st >= 3) x.drawImage(full, 0, 0);
  else {
    const h = Math.round(LM_H * st / 3); if (h > 0) x.drawImage(full, 0, LM_H - h, LM_W, h, 0, LM_H - h, LM_W, h);
    const top = Math.round(LM_H * .12);   // scaffolding: poles, boards and a crane arm
    for (const px of [8, 26, 44]) { P.r(px, top, 2, LM_H - top, K); P.r(px, top + 1, 1, LM_H - top - 1, '#a8834f'); }
    for (let y = top + 4; y < LM_H - h - 2; y += 10) { P.r(6, y, 42, 2, K); P.r(7, y, 40, 1, '#c09a63'); }
    for (let y = top + 4; y < LM_H - h - 8; y += 10) for (let k = 0; k < 9; k++) { P.p(9 + k * 2, y + 2 + k, '#7f6239'); P.p(27 + k * 2, y + 2 + k, '#7f6239'); }
    P.r(25, 0, 2, top + 2, K); P.r(25, 0, 22, 2, K); P.r(26, 1, 20, 1, '#ebc152'); P.r(44, 2, 1, 10, K); P.r(42, 12, 5, 3, '#8a93a0');   // crane
  }
  return (LM_SPR[key] = c);
}
// a paved plaza under the site (drawn in town px with the map's own painter): covers the grass and trees there
// the ground of a site: a lawn behind a low hedge (it clears the trees there), and a paved forecourt
const LM_GROUND = {};
function landmarkGround(id) {
  if (LM_GROUND[id]) return LM_GROUND[id];
  const W = LM_W + 12, H = LM_H + 18, c = document.createElement('canvas'); c.width = W; c.height = H; const P = Painter(c.getContext('2d')), R = rng(id.length * 131 + id.charCodeAt(0));
  P.r(0, 0, W, H, K); P.r(1, 1, W - 2, H - 2, '#2e461b'); P.r(2, 2, W - 4, H - 4, '#395721');           // hedge
  for (let x = 2; x < W - 2; x += 3) { P.p(x, 2, '#4a6028'); P.p(x + 1, H - 3, '#4a6028'); }
  for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) { const v = R(); P.p(x, y, v < .05 ? '#465b26' : v < .12 ? '#597631' : v < .135 ? '#68883a' : '#5b7832'); }   // lawn
  P.r(3, H - 18, W - 6, 13, '#a39579'); P.r(4, H - 17, W - 8, 11, '#b9ab92');                          // forecourt
  for (let x = 4; x < W - 4; x += 6) P.r(x, H - 17, 1, 11, '#a39579');
  P.r(4, H - 12, W - 8, 1, '#a39579');
  return (LM_GROUND[id] = c);
}
function drawLandmarkSite(P, L, st, t) {
  const x = L.x, y = LM_Y;
  P.ctx.drawImage(landmarkGround(L.id), P.ox + x - 6, P.oy + y - 4);
  P.ctx.drawImage(landmarkSprite(L.id, st), P.ox + x, P.oy + y);
  if (st < 3) { const sx = x + LM_W - 6, sy = y + LM_H - 2; P.r(sx, sy - 9, 1, 9, K); P.r(sx - 7, sy - 14, 14, 7, K); P.r(sx - 6, sy - 13, 12, 5, '#f0e4cc'); P.r(sx - 5, sy - 12, 10, 1, '#d9493b'); P.r(sx - 5, sy - 10, 6, 1, '#85735d'); }
}
