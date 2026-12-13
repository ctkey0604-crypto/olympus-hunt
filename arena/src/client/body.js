// THE FIGHTERS' BODIES, frame by frame, in Olympus Hunt's text-grid style (one letter = one pixel, '.' = empty,
// outline added automatically). Three directions: side (drawn facing right, flipped for left), front (facing you)
// and back (facing away). Attacks move the whole body: a punch winds up at the chin and then the arm shoots out.
//
// Letters: h/H hair, s/S skin, k eyes, a/A tunic (the team's colour), t belt and trim, f sandals.
// Each frame also says where the body's middle is (ox, for lining frames up) and where the weapon hand is.

import { PAL, makeSprite, flipCanvas, solidCanvas, rotCanvas } from './art.js';

const LEGS = {
  stand: ['...ss..ss...', '...sS..sS...', '...ff..ff...'],
  walk:  ['....ss.s....', '....sS.S....', '....ff.ff...'],
  runA:  ['..ss....ss..', '.sS......sS.', '.ff......ff.'],
  runB:  ['....ssss....', '....sSsS....', '....ffff....'],
  wide:  ['..ss....ss..', '..sS....sS..', '..ff....ff..'],
  frontA: ['...ss..ss...', '...ff..sS...', '.......ff...'],
  frontB: ['...ss..ss...', '...sS..ff...', '...ff.......'],
};
const pad = (rows, w) => rows.map(r => (r + '.'.repeat(w)).slice(0, w));
// The same frame seen in a mirror (for the other hand's punch when facing you).
const mirror = d => ({ rows: d.rows.map(r => [...r].reverse().join('')), ox: d.ox, hand: [d.rows[0].length - 1 - d.hand[0], d.hand[1]] });
const shift = (rows, n) => rows.map(r => (n > 0 ? '.'.repeat(n) + r : r.slice(-n) + '.'.repeat(-n)));

// ---- side, facing right ----
const SIDE_TOP = [
  '....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hHhhssss..', '..hHsssks...', '..hHsssss...', '...H.sss....',
  '..taaaaat...', '.saaAaaaas..', '.saaAaaaas..', '.s.aAaaa.s..', '...tttttt...', '...aAaaaa...',
];
const SIDE = {
  idle: { rows: [...SIDE_TOP, ...LEGS.stand], ox: 6, hand: [9, 10] },
  walk: { rows: [...SIDE_TOP, ...LEGS.walk], ox: 6, hand: [9, 10] },
  // Wind-up: leaning back, the fist pulled up to the chin.
  wind: { rows: [
    '...hhhh.....', '..hhhhhh....', '.hhhhhhhh...', '.hHhhssss...', '.hHsssks....', '.hHsssss....', '..H.sss.ss..',
    'ssaaaaatsS..', 'sSaaAaaa....', '..aaAaaa....', '..aAaaa.....', '..tttttt....', '..aAaaaa....', ...LEGS.stand], ox: 6, hand: [0, 7] },
  // The hit: leaning in, a wide stance, the arm straight out and the fist at the end of it.
  hit: { rows: pad([
    '.....hhhh.......', '....hhhhhh......', '...hhhhhhhh.....', '...hHhhssss.....', '...hHsssks......', '...hHsssss......', '....H.sss.......',
    '...taaaaatsssss.', '..saaAaaaa..sSS.', '..saaAaaaa......', '..s.aAaaa.......', '....tttttt......', '....aAaaaa......',
    '...ss....ss.....', '..sS......sS....', '..ff......ff....'], 16), ox: 6, hand: [14, 7] },
  // The other hand's punch: the same lunge, a little lower.
  hit2: { rows: pad([
    '.....hhhh.......', '....hhhhhh......', '...hhhhhhhh.....', '...hHhhssss.....', '...hHsssks......', '...hHsssss......', '....H.sss.......',
    '...taaaaat......', '..saaAaaaasssss.', '..saaAaaaa..sSS.', '..s.aAaaa.......', '....tttttt......', '....aAaaaa......',
    '...ss....ss.....', '..sS......sS....', '..ff......ff....'], 16), ox: 6, hand: [14, 8] },
  // Both arms over the head (a heavy swing winding up).
  over: { rows: [
    '.......ss...', '.......sS...', '......ss....', '....hhhs....', '...hhhhhs...', '..hhhhhhhs..', '..hHhhssss..', '..hHsssks...', '..hHsssss...',
    '...H.sss....', '..taaaaat...', '..aaAaaaa...', '..aaAaaaa...', '...aAaaa....', '...tttttt...', '...aAaaaa...', ...LEGS.wide], ox: 6, hand: [8, 1] },
  runA: { rows: [...shift(SIDE_TOP, 1).map(r => r.slice(0, 12)), ...LEGS.runA], ox: 6, hand: [10, 10] },
  runB: { rows: [...shift(SIDE_TOP, 1).map(r => r.slice(0, 12)), ...LEGS.runB], ox: 6, hand: [10, 10] },
  // Out of stamina: bent over, hands on the knees, catching breath.
  pant: { rows: [
    '............', '............', '.....hhhh...', '....hhhhhh..', '...hhhhhhhh.', '...hHhhssss.', '...hHsssks..', '..taaasss...',
    '.taaAaaaat..', '.aaAaaaaa...', '..aAaaaas...', '...ttttts...', '...aAaaass..', ...LEGS.stand], ox: 6, hand: [9, 12] },
};

// ---- front, facing you ----
const FRONT_TOP = [
  '....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hhsssshh..', '..hskssksh..', '..hssssssh..', '...SssssS...',
  '..taaaaaat..', '.saaaAAaaas.', '.saaaAAaaas.', '.s.aaAAaa.s.', '...tttttt...', '...aaAAaa...',
];
const FRONT = {
  idle: { rows: [...FRONT_TOP, ...LEGS.stand], ox: 6, hand: [10, 10] },
  walk: { rows: [...FRONT_TOP, ...LEGS.frontA], ox: 6, hand: [10, 10] },
  walk2: { rows: [...FRONT_TOP, ...LEGS.frontB], ox: 6, hand: [10, 10] },
  wind: { rows: pad([
    '....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hhsssshh..', '..hskssksh..', '..hssssssh..', '...SssssS.ss',
    '..taaaaaatsS', '.saaaAAaaa..', '.saaaAAaaa..', '.s.aaAAaa...', '...tttttt...', '...aaAAaa...', ...LEGS.stand], 12), ox: 6, hand: [10, 6] },
  // Punching toward you: a big fist comes at the camera, ringed dark so it stands out from the tunic; a wider stance.
  hit: { rows: pad([
    '....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hhsssshh..', '..hskssksh..', '..hssssssh..', '...SssssS...',
    '..taaaaaat..', '.saaaAAkkkk.', '.saaaAksssSk', '.s.aaksssSSk', '...ttkkkkkk.', '...aaAAaa...', ...LEGS.wide], 12), ox: 6, hand: [8, 9] },
};
FRONT.hit2 = mirror(FRONT.hit);
FRONT.over = FRONT.wind;

// ---- back, facing away ----
const BACK_TOP = [
  '....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hhhhhhhh..', '..hHhhhhHh..', '..hHHhhHHh..', '...SssssS...',
  '..taaaaaat..', '.saaaAAaaas.', '.saaaAAaaas.', '.s.aaAAaa.s.', '...tttttt...', '...aaAAaa...',
];
const BACK = {
  idle: { rows: [...BACK_TOP, ...LEGS.stand], ox: 6, hand: [10, 10] },
  walk: { rows: [...BACK_TOP, ...LEGS.frontA], ox: 6, hand: [10, 10] },
  walk2: { rows: [...BACK_TOP, ...LEGS.frontB], ox: 6, hand: [10, 10] },
  wind: { rows: pad([
    '....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hhhhhhhh..', '..hHhhhhHh..', '..hHHhhHHh..', '...SssssS.ss',
    '..taaaaaatsS', '.saaaAAaaa..', '.saaaAAaaa..', '.s.aaAAaa...', '...tttttt...', '...aaAAaa...', ...LEGS.stand], 12), ox: 6, hand: [10, 6] },
  // Punching away from you: a short jab forward, the fist ending beside the head, a wider stance.
  hit: { rows: pad([
    '....hhhh.ss.', '...hhhhhhsS.', '..hhhhhhhs..', '..hhhhhhhs..', '..hHhhhhHs..', '..hHHhhHHh..', '...SssssS...',
    '..taaaaaat..', '.saaaAAaaa..', '.saaaAAaaa..', '.s.aaAAaa...', '...tttttt...', '...aaAAaa...', ...LEGS.wide], 12), ox: 6, hand: [9, 0] },
};
BACK.hit2 = mirror(BACK.hit);
BACK.over = BACK.wind;
for (const D of [FRONT, BACK]) { D.runA = D.walk; D.runB = D.walk2; D.pant = D.idle; }
SIDE.walk2 = SIDE.walk;

// Tucked into a ball for the roll; turned a quarter each frame.
const ROLL = ['...hhhh...', '..hhhhhh..', '.hhhhhhaa.', '.aaaaaaaa.', 'aaaAaasaaa', 'aaAaasssaa', '.aaaaaaaa.', '..fttttf..', '...ffff...'];

function frame(def, pal) {
  const n = makeSprite(def.rows, pal), f = flipCanvas(n), gw = Math.max(...def.rows.map(r => r.length));
  return { n, f, wn: solidCanvas(n, '#ffffff'), wf: solidCanvas(f, '#ffffff'), ox: def.ox, gw, foot: def.rows.length - 1, hand: def.hand };
}
const CACHE = {};
export const DIRS = ['side', 'front', 'back'];
// Every frame for one look: { side: { idle, walk, wind, hit, hit2, over, runA, runB, pant }, front: {...}, back: {...}, roll: [4], dead, ghost }
export function bodyFrames(look) {
  const key = look.skin[0] + look.hair[0] + look.tunic[0];
  if (CACHE[key]) return CACHE[key];
  const pal = Object.assign({}, PAL, {
    h: look.hair[0], H: look.hair[1], s: look.skin[0], S: look.skin[1], a: look.tunic[0], A: look.tunic[1], t: '#5a3a22', f: '#7a5232', k: '#1a1210',
  });
  const out = {};
  for (const [name, D] of [['side', SIDE], ['front', FRONT], ['back', BACK]]) {
    out[name] = {};
    for (const [k, def] of Object.entries(D)) out[name][k] = frame(def, pal);
  }
  const r0 = makeSprite(ROLL, pal), r1 = rotCanvas(r0), r2 = rotCanvas(r1), r3 = rotCanvas(r2);
  out.roll = [r0, r1, r2, r3];
  out.dead = rotCanvas(out.side.idle.n);
  out.ghost = solidCanvas(r0, look.tunic[0]);
  return (CACHE[key] = out);
}
// Where to draw a frame so the feet land on (x, y), and where its weapon hand ends up.
export function place(fr, x, y, flip) {
  const top = y - fr.foot - 1;
  if (!flip) return { dx: x - fr.ox - 1, dy: top, hx: x + (fr.hand[0] - fr.ox), hy: y + (fr.hand[1] - fr.foot) };
  return { dx: x - (fr.gw - fr.ox), dy: top, hx: x - (fr.hand[0] - fr.ox), hy: y + (fr.hand[1] - fr.foot) };
}
export const FRAME_NAMES = ['idle', 'walk', 'walk2', 'wind', 'hit', 'hit2', 'over', 'runA', 'runB', 'pant'];
