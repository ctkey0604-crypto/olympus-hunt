// A tiny 3x5 pixel font, for name tags and damage numbers drawn inside the game picture (real text would blur at
// this size). Each letter is 15 ones and zeros, row by row.

import { mkCanvas } from './art.js';

const G = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001001010010', 8: '111101111101111', 9: '111101111001111',
  ' ': '000000000000000', '!': '010010010000010', '.': '000000000000010', ':': '000010000010000', '-': '000000111000000',
  '+': '000010111010000', '#': '101111101111101', '?': '110001010000010', "'": '010010000000000', '/': '001001010100100',
  '_': '000000000000111', '·': '000000010000000', '’': '010010000000000', ',': '000000000010100', '(': '010100100100010', ')': '010001001001010',
};
const CACHE = new Map();
// A picture of `str` in colour `col` with a dark outline. scale 1 = 3x5 letters.
export function textSprite(str, col, outline = '#140d0b') {
  str = String(str).toUpperCase();
  const key = str + '|' + col + '|' + outline;
  let c = CACHE.get(key);
  if (c) return c;
  if (CACHE.size > 600) CACHE.clear();
  const w = str.length * 4 - 1 + 2, h = 7;
  c = mkCanvas(Math.max(1, w), h);
  const x = c.getContext('2d');
  const plot = (col2, ox, oy) => {
    x.fillStyle = col2;
    [...str].forEach((ch, i) => {
      const g = G[ch] || G['?'];
      for (let k = 0; k < 15; k++) if (g[k] === '1') x.fillRect(1 + i * 4 + (k % 3) + ox, 1 + Math.floor(k / 3) + oy, 1, 1);
    });
  };
  if (outline) for (let oy = -1; oy < 2; oy++) for (let ox = -1; ox < 2; ox++) if (ox || oy) plot(outline, ox, oy);   // (corners too: without them the edge is a row of teeth)
  plot(col, 0, 0);
  CACHE.set(key, c);
  return c;
}
export function drawText(ctx, str, x, y, col, align = 'center', outline) {
  const s = textSprite(str, col, outline);
  const dx = align === 'center' ? Math.round(x - s.width / 2) : align === 'right' ? Math.round(x - s.width) : Math.round(x);
  ctx.drawImage(s, dx, Math.round(y));
  return s.width;
}
