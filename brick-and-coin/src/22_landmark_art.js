'use strict';
/* ============================================================================
   LANDMARK ART (v0.23; redrawn in v0.25 to match the town): the five great buildings north of town, drawn like every other
   building in Millbrook with Painter.box: a roof seen from above, a front wall facing down, dark outlines and a shadow
   down and to the right, standing on the grass. An open plot gets corner posts, a sign and a pile of materials; each stage
   raises a third of the building, with scaffolding over the rest until it's done. 52 x 72 px each, the ground along the bottom.
   ========================================================================== */
const LM_SPR = {};
const LM_GLASS = ['#7fb0d8', '#cdeeff', '#4f7fa8'], LM_GLASSWALL = ['#9fc3e0', '#cdeeff', '#5f86a8'], LM_TOWER = ['#4d5d70', '#6a7d93', '#2a3340'];
function lmClock(P, cx, cy, r) { P.ell(cx, cy, r + 1, r + 1, K); P.ell(cx, cy, r, r, '#f0e4cc'); P.r(cx, cy - r + 1, 1, r - 1, K); P.r(cx, cy, r - 1, 1, K); P.p(cx, cy, '#d9493b'); }
function lmSpire(P, cx, top, base, w, col, hi) {   // a pointed roof: a stepped triangle with an outline, lit on its left
  for (let y = top; y < base; y++) { const hw = Math.max(1, Math.round((y - top + 1) / (base - top) * w / 2)); P.r(cx - hw - 1, y, hw * 2 + 3, 1, K); P.r(cx - hw, y, hw * 2 + 1, 1, col); P.r(cx - hw, y, Math.max(1, hw), 1, hi); }
}
function lmFlag(P, x, y, col) { P.r(x, y, 1, 9, K); P.r(x + 1, y, 6, 4, K); P.r(x + 2, y + 1, 4, 2, col); }
const LM_ART = {
  clock(P) {   // a brick clock tower with a slate spire, rising behind a stone hall
    P.box(16, 14, 20, 44, 6, ROOF.darkslate, WALL.brick, { style: 'brick', doorW: 0 });
    lmClock(P, 26, 28, 6);
    P.win(24, 40, true);
    lmSpire(P, 26, 1, 15, 18, '#4d5d70', '#6b707a');
    P.r(25, -1, 3, 3, K); P.p(26, 0, '#ebc152');
    P.box(4, 46, 44, 24, 8, ROOF.slate, WALL.stone, { style: 'stone', win: [5, 34], lit: true, doorW: 8, doorH: 9 });
  },
  station(P) {   // a glass train shed behind a cream station front, a clock on its gable
    P.box(2, 20, 46, 32, 18, LM_GLASS, WALL.metal, { style: 'metal', flat: true, doorW: 0 });
    for (let x = 6; x < 46; x += 5) P.r(x, 21, 1, 17, '#4f7fa8');
    P.box(5, 40, 40, 30, 9, ROOF.clay, WALL.cream, { style: 'stone', win: [4, 31], doorW: 10, doorH: 11, doorC: '#3a2a1e' });
    P.box(18, 30, 14, 14, 4, ROOF.clay, WALL.cream, { style: 'stone', doorW: 0, noShadow: true });
    lmClock(P, 25, 38, 3);
    lmFlag(P, 24, 21, '#d9493b');
  },
  opera(P) {   // a green copper dome over a columned front
    P.ell(26, 30, 13, 12, K); P.ell(26, 30, 12, 11, '#4f9a84'); P.ell(22, 26, 5, 5, '#6fbaa4');
    for (const dx of [-6, 0, 6]) P.r(26 + dx, 20, 1, 12, '#3f7a68');
    P.r(25, 15, 3, 5, K); P.r(26, 16, 1, 4, '#ebc152');
    P.box(2, 34, 46, 36, 10, ROOF.teal, WALL.plaster, { style: 'stone', doorW: 0 });
    for (let y = 0; y < 6; y++) { const hw = 20 - y * 3; P.r(26 - hw - 1, 44 - y, hw * 2 + 3, 1, K); P.r(26 - hw, 44 - y, hw * 2 + 1, 1, y ? '#f6efe0' : '#b8ab92'); }
    for (let x = 6; x < 46; x += 6) { P.r(x, 46, 3, 20, '#f6efe0'); P.r(x + 2, 46, 1, 20, '#b8ab92'); }
    P.r(22, 56, 8, 10, K); P.r(23, 57, 6, 9, '#5a3a22');
    P.r(2, 66, 46, 3, '#b8ab92'); P.r(2, 66, 46, 1, '#f6efe0');
  },
  hall(P) {   // a glass exhibition hall with a raised lantern and flags
    P.box(2, 28, 46, 42, 16, LM_GLASS, LM_GLASSWALL, { style: 'plain', doorW: 10, doorH: 10, doorC: '#3a5a7a' });
    for (let x = 6; x < 46; x += 5) { P.r(x, 29, 1, 15, '#4f7fa8'); P.r(x, 45, 1, 23, '#5f86a8'); }
    for (const y of [52, 60]) P.r(3, y, 44, 1, '#5f86a8');
    P.box(17, 20, 18, 16, 6, LM_GLASS, WALL.white, { style: 'plain', doorW: 0, noShadow: true });
    for (const [x, col] of [[4, '#d9493b'], [24, '#ebc152'], [42, '#4f9a84']]) lmFlag(P, x, x === 24 ? 10 : 19, col);
  },
  tower(P) {   // a tall office tower, windows lit, a gold crown and a spire
    P.box(12, 8, 28, 62, 6, GOLD_ROOF, LM_TOWER, { style: 'plain', doorW: 8, doorH: 8, doorC: '#ffd463' });
    for (let y = 17; y < 58; y += 5) for (let x = 15; x < 37; x += 4) { P.r(x, y, 3, 3, K); P.r(x, y, 2, 2, (x * 7 + y * 3) % 5 ? '#ffd463' : '#3a5a7a'); }
    for (let x = 13; x < 39; x += 4) P.r(x, 5, 2, 3, '#ebc152');
    P.r(25, 0, 3, 8, K); P.r(26, 1, 1, 7, '#ebc152');
  },
};
// the sprite at a stage (0 = an open plot, 3 = finished): the bottom part of the building, scaffolding over the rest
function landmarkSprite(id, st) {
  const key = id + st; if (LM_SPR[key]) return LM_SPR[key];
  const full = document.createElement('canvas'); full.width = LM_W; full.height = LM_H; LM_ART[id](Painter(full.getContext('2d'), 0, 0));
  const c = document.createElement('canvas'); c.width = LM_W; c.height = LM_H; const x = c.getContext('2d'), P = Painter(x);
  if (st >= 3) x.drawImage(full, 0, 0);
  else if (st > 0) {
    const h = Math.round((LM_H - 14) * st / 3) + 14; x.drawImage(full, 0, LM_H - h, LM_W, h, 0, LM_H - h, LM_W, h);
    const top = Math.max(6, LM_H - h - 26);   // scaffolding round the part still to build: poles, boards and braces
    for (const px of [5, 25, 45]) { P.r(px, top, 2, LM_H - top - 2, K); P.r(px, top + 1, 1, LM_H - top - 3, '#a8834f'); }
    for (let y = top + 3; y < LM_H - h + 4; y += 8) { P.r(4, y, 44, 2, K); P.r(5, y, 42, 1, '#c09a63'); }
    for (let y = top + 3; y < LM_H - h - 4; y += 8) for (let k = 0; k < 7; k++) { P.p(7 + k * 2, y + 2 + k, '#7f6239'); P.p(27 + k * 2, y + 2 + k, '#7f6239'); }
  }
  return (LM_SPR[key] = c);
}
// a plot that's open but not finished: corner posts like an empty lot's, a sign, and (before any work) a pile of materials
function drawLandmarkSite(P, L, st, t) {
  const x = L.x, y = LM_Y;
  if (st < 3) for (const [dx, dy] of [[0, 24], [LM_W - 2, 24], [0, LM_H - 4], [LM_W - 2, LM_H - 4]]) { P.r(x + dx, y + dy, 2, 4, K); P.p(x + dx, y + dy, '#8a5a34'); }
  if (st === 0) { plankStack(P, x + 8, y + 54, 16); barrel(P, x + 30, y + 56); sack(P, x + 38, y + 58); }
  P.ctx.drawImage(landmarkSprite(L.id, st), P.ox + x, P.oy + y);
  if (st < 3) { const sx = x + LM_W - 8, sy = y + LM_H; P.r(sx, sy - 9, 1, 9, K); P.r(sx - 7, sy - 14, 14, 7, K); P.r(sx - 6, sy - 13, 12, 5, '#f0e4cc'); P.r(sx - 5, sy - 12, 10, 1, '#d9493b'); P.r(sx - 5, sy - 10, 6, 1, '#85735d'); }
}
