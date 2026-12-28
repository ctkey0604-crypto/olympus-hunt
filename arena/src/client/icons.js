// THE WEAPONS' PICTURES for the menus and the match screen: drawn for it (Connor, 28 Dec), twice as fine as the ones that lie on the ground. Every one lies from the bottom
// left to the top right, lit from the top left. Worked out as shapes along that slant: s how far along it (0 to 31), d how far across (minus: the lit side). Proportions and
// shading were studied in the Dungeon Crawl tiles (CC0, OpenGameArt); nothing is copied.
// What lies on the ground in a match keeps its small sprite (art.js): there it has to match the size of everybody's pixels.

import { makeSprite } from './art.js';

const PALS = { 1: '#fbfdff', 2: '#d3dce8', 3: '#98a6ba', 4: '#5f6c84', 5: '#3d475c', a: '#fff0b4', b: '#ebc152', c: '#b88628', d: '#74501a', e: '#e0a865', f: '#a87040', g: '#754a28', h: '#4a2d1a',
  r: '#ff8a62', R: '#d9493b', q: '#8f2a22', s: '#ffdcbd', t: '#efbb95', u: '#cf9270', v: '#99614a', w: '#f3e9d4', W: '#c9b893', l: '#9b6a42', L: '#6d452a', m: '#45291a' };
const steel = (d, hw) => (d < -hw * 0.42 ? '1' : d < 0 ? '2' : d < hw * 0.5 ? '3' : '4');
const wood = d => (d < -0.4 ? 'e' : d < 0.6 ? 'f' : 'g');
const wrap = (s, d) => (Math.floor(s + d * 0.5) % 3 === 0 ? 'm' : d < -0.3 ? 'l' : 'L');
const ball = (s, d, s0, r, pal) => { const y = s - s0, q = Math.hypot(y, d) / r; if (q > 1) return ''; const k = (d * 0.75 - y * 0.35) / r; return k < -0.42 ? pal[0] : k < 0.1 ? pal[1] : k < 0.55 ? pal[2] : pal[3]; };
const GOLD = ['a', 'b', 'c', 'd'], IRON = ['1', '2', '3', '4'];
// a cross guard: w to each side, its ends turned toward the blade
const guard = (s, d, at, w, thick = 1.15) => { const bend = (Math.abs(d) / w) ** 2 * 1.5, y = s - at - bend; return Math.abs(d) <= w && Math.abs(y) <= thick ? (Math.abs(d) > w - 1.1 ? 'a' : y > thick * 0.2 ? 'b' : d < 0 ? 'b' : 'c') : ''; };
const DRAW = {
  sword(s, d) {
    const hw = s > 26 ? (30.2 - s) * 0.66 : 2.75; if (s >= 11 && s < 30.2 && Math.abs(d) <= hw) return s < 25 && d > -0.5 && d < 0.55 ? '4' : steel(d, hw);
    if (Math.hypot(s - 10.2, d) < 1.05) return d < 0 ? 'r' : 'R'; const g = guard(s, d, 10, 6.2); if (g) return g; if (s >= 4.2 && s < 9.4 && Math.abs(d) <= 1.45) return wrap(s, d); return ball(s, d, 3, 2.2, GOLD);
  },
  dagger(s, d) {
    const hw = s < 17 ? 2.3 + (s - 13) * 0.16 : 2.95 * Math.sqrt(Math.max(0, (27.5 - s) / 10.5)); if (s >= 13 && s < 27.5 && Math.abs(d) <= hw) return Math.abs(d - 0.1) < 0.55 && s < 23 ? '4' : steel(d, hw);
    const g = guard(s, d, 12, 4.6, 1.05); if (g) return g; if (s >= 6 && s < 11.4 && Math.abs(d) <= 1.6) return wrap(s, d); return ball(s, d, 4.9, 2.1, GOLD);
  },
  spear(s, d) {
    const hw = s < 23.5 ? (s - 20) * 0.95 : (31.4 - s) * 0.43; if (s >= 20.6 && s < 31.4 && Math.abs(d) <= hw) return Math.abs(d) < 0.5 ? (s < 29 ? '4' : '2') : steel(d, hw);
    if (s >= 17.2 && s < 21.2 && Math.abs(d) <= 1.7) return Math.floor(s * 1.01) % 2 ? (d < 0 ? 'r' : 'R') : d < 0 ? 'R' : 'q'; if (s >= 16 && s < 17.4 && Math.abs(d) <= 1.6) return d < 0 ? 'a' : 'c';
    if (s >= 2.4 && s < 17 && Math.abs(d) <= 1.1) return wood(d); return s >= 0.6 && s < 2.6 && Math.abs(d) <= 1.4 ? (d < 0 ? 'b' : 'd') : '';
  },
  axe(s, d) {
    // the blade on the shaded side, narrow at the wood and wide at its curved edge; a short beak behind it
    const y = s - 18.6, half = 2.3 + Math.max(0, d - 1) ** 1.5 * 0.27, edge = 10.4 - (y / 6.6) ** 2 * 3.4; if (d > 0.9 && d < edge && Math.abs(y) <= half) return d > edge - 1.5 ? '1' : d > edge - 2.7 ? '2' : y > half - 1.4 ? '2' : d < 2.4 ? '5' : y < -half + 1.3 ? '5' : '4';
    if (d < -0.9 && d > -5.4 && Math.abs(y) <= (5.6 + d) * 0.5) return y > 0.4 ? '2' : '4'; if (s >= 15.8 && s < 21.6 && Math.abs(d) <= 1.6) return d < -0.4 ? 'b' : 'c';
    if (s >= 3 && s < 8.4 && Math.abs(d) <= 1.45) return wrap(s, d); if (s >= 25.2 && s < 27 && Math.abs(d) <= 1.5) return d < 0 ? 'b' : 'd'; if (s >= 1.4 && s < 26 && Math.abs(d) <= 1.2) return wood(d); return '';
  },
  mace(s, d) {
    const r = Math.hypot(s - 20.6, d), a = Math.atan2(d, s - 20.6), near = Math.abs(((a / (Math.PI / 4)) % 1 + 1.5) % 1 - 0.5) * (Math.PI / 4) * r; if (r > 4.8 && r < 7.6 && near < (7.8 - r) * 0.52) return r > 6.5 ? '1' : d < 0 ? '2' : '3';
    if (r <= 5.6) { for (const [y, x] of [[0, 0], [2.7, -2.2], [-2.7, 2.2], [2.4, 2.6], [-2.4, -2.6]]) { const q = Math.hypot(s - 20.6 - y, d - x); if (q < 1) return d - x < 0 ? '1' : '2'; } return ball(s, d, 20.6, 5.7, ['2', '3', '4', '5']); }
    if (s >= 13 && s < 15.4 && Math.abs(d) <= 2) return d < -0.6 ? 'a' : d < 0.7 ? 'b' : 'c'; if (s >= 4 && s < 10 && Math.abs(d) <= 1.5) return wrap(s, d); if (s >= 4 && s < 16 && Math.abs(d) <= 1.15) return wood(d); return ball(s, d, 2.9, 2, GOLD);
  },
  scythe(s, d, x, y) {
    // the blade: between two arcs, from the head of the handle back over the top to its point
    const out = Math.hypot((x - 15.5) / 14.6, (y - 14.6) / 12.4), inn = Math.hypot((x - 16.8) / 13.4, (y - 17.4) / 11.4); if (y < 13.6 && x < 27.5 && out <= 1 && inn >= 1) return inn < 1.085 ? '1' : inn < 1.17 ? '2' : out > 0.95 ? '5' : '4';
    if (s >= 24.4 && s < 28 && Math.abs(d) <= 1.9) return d < 0 ? 'b' : 'c'; if (s >= 9 && s < 14 && Math.abs(d) <= 1.5) return wrap(s, d); return s >= 0.8 && s < 29 && Math.abs(d) <= 1.25 ? wood(d) : '';
  },
  bow(s, d) {
    // the bow across the slant, its belly toward the top right; an arrow on the string
    const k = Math.abs(d), limb = 23.4 - (k / 13) ** 2 * 8.4 + (k > 10.6 ? (k - 10.6) * 0.75 : 0), y = s - limb, th = k < 2.6 ? 1.75 : 1.5 - k * 0.045;
    if (Math.abs(d) < 0.74 && s >= 7.5 && s < 27) return 'e'; if (s >= 26.4 && s < 31 && k <= (31 - s) * 0.56) return d < 0 ? '1' : '3'; if (s >= 4.6 && s < 10 && k <= 2 && k >= 0.5 && s + k * 0.9 < 10.6 && s - k > 3.4) return d < 0 ? 'r' : 'q';
    if (k <= 13.2 && Math.abs(y) <= th) return k < 2.6 ? (Math.floor(d + 20) % 2 ? 'l' : 'm') : k > 11.8 ? 'a' : y > th * 0.15 ? 'e' : y > -th * 0.5 ? 'f' : 'g'; return k <= 12.6 && Math.abs(s - 15.4) < 0.72 ? 'w' : '';
  },
};
// The fist, knuckles up, by hand: four fingers curled in, the thumb over them, a leather wrap round the wrist.
const FIST = [
  '......................', '......................',
  '......sss..sss........', '..sss.sttusttt.sss....', '.ssttusttusttustttu...', '.stttusttusttusttuu...', '.sttuusttusttusttuu...', '.sttuuvttuvttuvttuuu..',
  '.sttuuvttuvttuvttuuv..', '.ttuuvvtuuvtuuvtuuvv..', '..vvvvvvvvvvvvvvvttuv.', '.sssssssssttvvvvvttuv.', 'ssttttttttttuuvtttuuv.', 'stttttttttttuuvtttuuv.', '.utttttttuuuvvtttuuuv.',
  '..uuuuuvvvvtttttttuuv.', '...vvtttttttttttuuuv..', '....vuutttttttuuuvv...', '....eeeeffffffffgg....', '....mmmmmmmmmmmmmm....', '....lllLLLLLLLLLmm....', '....mmmmmmmmmmmmmm....'];
// Set down on a coarser grid than they're thought out on: N pixels, so that in your hand each is as big on the screen as the game's own (Connor, 28 Dec: match the art, not too many pixels).
const N = 22, rowsOf = (k, n = N) => (k === 'fists' && n < 32 ? FIST : Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, i) => { const x = (i + 0.5) * 32 / n - 0.5, y = (j + 0.5) * 32 / n - 0.5; return DRAW[k]((x + 31 - y) / 2, (x - 31 + y) / 2, x, y) || '.'; }).join('')));
export const ICON = N + 2;                                    // (how wide they are, with the dark line round them)
export const BIG = Object.keys(DRAW).concat('fists');
export const iconPixels = k => [rowsOf(k), PALS];            // (for tools/looks/icon_sheet.mjs)
const KEPT = {};
export function weaponURL(k) { return KEPT[k] || (KEPT[k] = makeSprite(rowsOf(k), PALS).toDataURL()); }
