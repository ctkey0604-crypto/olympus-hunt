// THE FIGHTERS' BODIES, frame by frame, in Olympus Hunt's text-grid style (one letter = one pixel, '.' = empty,
// outline added automatically). Five views, eight ways to face: side (drawn facing right, flipped for left), front
// (facing you), back (facing away), and the two three-quarter views for the diagonals: fdiag (toward you and to the
// right) and bdiag (away and to the right), each flipped for the left. Attacks move the whole body: a punch winds up at
// the chin and then the arm shoots out. (The diagonals stand, walk and run; a swing turns to the nearest straight view.)
//
// Letters: h/H hair, s/S skin, k eyes, a/A tunic (the team's colour), t belt and trim, f sandals.
// Each frame also says where the body's middle is (ox, for lining frames up) and where the weapon hand is.

import { strideBody, armRows } from './gait.js';
import { PAL, makeSprite, flipCanvas, solidCanvas, rotCanvas, rotPixels, spritePixels, pixelCanvas, rgba } from './art.js';

const LEGS = {
  stand: ['...ss..ss...', '...sS..sS...', '...ff..ff...'],
  walk:  ['....ss.s....', '....sS.S....', '....ff.ff...'],
  runA:  ['..ss....ss..', '.sS......sS.', '.ff......ff.'],
  runB:  ['....ssss....', '....sSsS....', '....ffff....'],
  wide:  ['..ss....ss..', '..sS....sS..', '..ff....ff..'],
  frontA: ['...ss..ss...', '...ff..sS...', '.......ff...'],
  frontB: ['...ss..ss...', '...sS..ff...', '...ff.......'],
  // walking on a diagonal: the stride opens toward the way you're going (the near leg reaches down and out)
  diagA: ['...ss..ss...', '...ff...sS..', '........ff..'],
  diagB: ['...ss..ss...', '..sS...ff...', '..ff........'],
};
// Legs on the move. The hips stay square to the body, as in other games where you walk one way and aim another (render.js,
// stride): ahead, they walk; back, the same walk in reverse; sideways, they SIDESTEP: feet apart, the trailing one lifted in,
// together, the leading one lifted out. (Legs drawn side on under a body facing you looked twisted at the waist.)
// [0 to 4, walking: side on, running side on, toward or away from you, running so, on a diagonal: four pictures a stride]
// [5 to 8, sidestepping: side on (toward you), facing you or away (to the right), running so, on a diagonal (up and right): six]
// S: the far leg, or the shaded side of one. A picture a row taller lifts the body a pixel. All 12 wide, like the bodies.
const CLOSE = [['....sSSs....', '....sSSs....', '....ffff....'], ['...ss.ss....', '...ss.Ss....', '...ss.ff....', '...ff.......'], ['...ss..ss...', '...ss...Ss..', '...ss...ff..', '...ff.......']];
const GAIT = [
  [['....SSss....', '...SS..ss...', '...ff..ff...'], ['....ssSS....', '....ss.Sf...', '....ss......', '....ff......'], ['....ssSS....', '...ss..SS...', '...ff..ff...'], ['....SSss....', '....SS.sf...', '....SS......', '....ff......']],
  [['...SS.sss...', '.fSS....ss..', '.f......ff..'], ['....ssSS....', '....ss..Sf..', '....ss......', '....ff......'], ['...ss.SSS...', '.fss....SS..', '.f......ff..'], ['....SSss....', '....SS..sf..', '....SS......', '....ff......']],
  [['...ss..ss...', '...sS..ss...', '...ff..sS...', '.......ff...'], LEGS.stand, ['...ss..ss...', '...ss..sS...', '...sS..ff...', '...ff.......'], LEGS.stand],
  [['...ss..ss...', '...ff..ss...', '.......sS...', '.......ff...'], LEGS.stand, ['...ss..ss...', '...ss..ff...', '...sS.......', '...ff.......'], LEGS.stand],
  [LEGS.diagA, ['...ss..ss...', '...sf..ss...', '.......sS...', '.......ff...'], LEGS.diagB, ['...ss..ss...', '...ss..sf...', '...sS.......', '...ff.......']],
  [['....ssSS....', '....ssff....', '....ff......'], ['....ssSS....', '....ssff....', '....ss......', '....ff......'], ['....ssSS....', '....ssSS....', '....ssff....', '....ff......'],
    ['....ssSS....', '....ssSS....', '....ffff....'], ['....ssSS....', '....ffSS....', '......SS....', '......ff....'], ['....ssSS....', '....ssSS....', '....ffSS....', '......ff....']],
  [['...ss..ss...', '..sS....Ss..', '..ff....ff..'], ['...ss..ss...', '..sS...ss...', '..ff...ss...', '.......ff...'], ['....ss.ss...', '....sS.ss...', '....ff.ss...', '.......ff...'], ...CLOSE],
  [['..ss....ss..', '.sS......Ss.', '.ff......ff.'], ['...ss..ss...', '..sS...ss...', '..ff...ss...', '.......ff...'], ['....ss.ss...', '....sS.ss...', '....ff.ss...', '.......ff...'], ...CLOSE],
  [['...ss..ss...', '..sS....ff..', '..ff........'], ['...ss..ss...', '..sS...ss...', '..ff...ss...', '.......ff...'], ['....ss.ss...', '....sS.ss...', '....ff.ss...', '.......ff...'],
    ['....sSss....', '....sSff....', '....ff......'], ['...ss.ss....', '...ss.ff....', '...ss.......', '...ff.......'], ['...ss..ss...', '...ss...ff..', '...ss.......', '...ff.......']],
];
export const strideOf = how => GAIT[how].length;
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

// ---- three-quarter views (the diagonals), drawn turned to the right ----
// Toward you: the face turned a step right (eyes and chin with it), hair round the back of the head on the left, the
// tunic's middle seam a step right.
const FDIAG_TOP = [
  '....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hhhssssh..', '..hHskssks..', '..hHssssss..', '...HSsssS...',
  '..taaaaaat..', '.saaaaAAaas.', '.saaaaAAaas.', '.s.aaaAAa.s.', '...tttttt...', '...aaaAAa...',
];
// Away from you: the back of the head, with a sliver of cheek and ear on the right; the seam a step left.
const BDIAG_TOP = [
  '....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hhhhhhhs..', '..hHhhhhss..', '..hHHhhhSs..', '...SssssS...',
  '..taaaaaat..', '.saaAAaaaas.', '.saaAAaaaas.', '.s.aAAaaa.s.', '...tttttt...', '...aAAaaa...',
];
const FDIAG = {
  idle: { rows: [...FDIAG_TOP, ...LEGS.stand], ox: 6, hand: [10, 10] },
  walk: { rows: [...FDIAG_TOP, ...LEGS.diagA], ox: 6, hand: [10, 10] },
  walk2: { rows: [...FDIAG_TOP, ...LEGS.diagB], ox: 6, hand: [10, 10] },
};
const BDIAG = {
  idle: { rows: [...BDIAG_TOP, ...LEGS.stand], ox: 6, hand: [10, 10] },
  walk: { rows: [...BDIAG_TOP, ...LEGS.diagA], ox: 6, hand: [10, 10] },
  walk2: { rows: [...BDIAG_TOP, ...LEGS.diagB], ox: 6, hand: [10, 10] },
};
for (const D of [FDIAG, BDIAG]) { D.runA = D.walk; D.runB = D.walk2; D.pant = D.idle; }

// Tucked into a ball for the roll. It turns through ROLL_STEPS angles (roll: one per step, a whole turn; rollL: the
// same, mirrored, for rolling left), so the turn reads as smooth, not in quarter jumps.
export const ROLL_STEPS = 12;
const ROLL = ['...hhhh...', '..hhhhhh..', '.hhhhhhaa.', '.aaaaaaaa.', 'aaaAaasaaa', 'aaAaasssaa', '.aaaaaaaa.', '..fttttf..', '...ffff...'];

// ---- customizing: hair styles, headwear and the second body type, as small edits to each frame's grid ----
// Hair styles: short (as drawn), long, ponytail, bun, spiky, bald, mohawk. Body 'b': the tunic flares at the hem.
// Headwear (u/U its colour and shade, v a touch of something else): headband, hood, feather cap, iron helm, horned
// helm, crown. It goes on after the hair, so a hood or helm hides the hair under it.
// At the diagonals (fdiag, bdiag: turned to the right) the middle of the face and what's on the back of the head move with the head,
// and the nearer side (left in fdiag, right in bdiag) shows more than the far one. All of them, all views: tools/sprite_sheet.mjs.
const HAIRY = c => c === 'h' || c === 'H';
const COVERS = ['hood', 'cap', 'helm', 'horns', 'straw', 'party', 'witch', 'tophat', 'santa', 'plume'];      // these hide the hair on top (no spikes or bun poking through)
function styled(def, dir, style, body, hat) {
  if ((!style || style === 'short') && body !== 'b' && (!hat || hat === 'none')) return def;
  let rows = def.rows.map(r => [...r]), hand = [...def.hand];
  const W = Math.max(...rows.map(r => r.length)) + 2;  // a spare column each side for brims and horns
  rows = rows.map(r => { const o = ['.', ...r]; while (o.length < W) o.push('.'); return o; });
  const at = (y, x) => (rows[y] && x >= 0 && x < W ? rows[y][x] : null);
  const put = (y, x, c, over = '.') => { if (rows[y] && x >= 0 && x < W && over.includes(rows[y][x])) rows[y][x] = c; };
  let top = rows.findIndex(r => r.some(HAIRY));         // the top of the head (arms can be above it, swinging overhead)
  if (top < 0) return def;
  let L = W, R = -1;
  for (let y = top; y < top + 3; y++) for (let x = 0; x < W; x++) if (HAIRY(at(y, x))) { L = Math.min(L, x); R = Math.max(R, x); }
  const mid = Math.round((L + R) / 2);
  const addTop = n => { rows = [...Array.from({ length: n }, () => Array(W).fill('.')), ...rows]; hand[1] += n; top += n; };
  const facing = dir === 'front' || dir === 'fdiag', away = dir === 'back' || dir === 'bdiag', covered = COVERS.includes(hat);
  const y0 = top;                                     // the rows below are counted from the top of the head
  if (style === 'long') {
    if (dir === 'side') for (let y = y0 + 5; y <= y0 + 9; y++) { put(y, L, y % 2 ? 'H' : 'h', '.tsaA'); if (y < y0 + 8) put(y, L + 1, 'H', '.tsaA'); }
    else if (facing) for (let y = y0 + 5; y <= y0 + 8; y++) { put(y, L, 'h', '.sS'); put(y, R, 'h', '.sS'); }
    else for (let y = y0 + 6; y <= y0 + 8; y++) for (let x = L + 1; x < R; x++) put(y, x, (x + y) % 3 ? 'h' : 'H', 'sStaA');
  } else if (style === 'ponytail') {
    if (dir === 'side') { put(y0 + 2, L - 1, 'h'); put(y0 + 3, L - 1, 'h'); put(y0 + 3, L - 2, 'H'); put(y0 + 4, L - 2, 'h'); put(y0 + 5, L - 2, 'H'); put(y0 + 6, L - 2, 'h'); }
    else if (dir === 'fdiag') { put(y0 + 3, L - 1, 'h'); put(y0 + 4, L - 1, 'H'); put(y0 + 5, L - 1, 'h'); put(y0 + 6, L - 1, 'H'); }
    else if (away) for (let y = y0 + 6, x = dir === 'bdiag' ? mid - 2 : mid; y <= y0 + 9; y++) put(y, x, y % 2 ? 'H' : 'h', '.sStaA');
  }
  // bald and mohawk: shave the head (a mohawk keeps a ridge down the middle)
  const shave = (keep) => { for (let y = y0; y < y0 + 7; y++) for (let x = 0; x < W; x++) if (!keep(x, y)) { if (at(y, x) === 'h') rows[y][x] = 's'; else if (at(y, x) === 'H') rows[y][x] = 'S'; } };
  if (style === 'bald' && !covered) shave(() => false);
  if (style === 'mohawk' && !covered) {
    if (dir === 'side') shave((x, y) => y < y0 + 2);
    else if (dir === 'fdiag') shave((x, y) => (y < y0 + 2 && x >= mid - 2 && x <= mid + 1) || (y < y0 + 3 && (x === mid || x === mid + 1)));
    else if (dir === 'bdiag') shave((x, y) => (y < y0 + 2 && x >= mid - 2 && x <= mid + 1) || (y < y0 + 4 && (x === mid - 2 || x === mid - 1)));
    else shave((x, y) => y < y0 + 3 && (x === mid - 1 || x === mid));
  }
  if (!covered && !['crown', 'fox', 'bunny', 'antlers'].includes(hat) && (style === 'spiky' || style === 'bun' || style === 'mohawk')) {   // these stand up above the head
    const n = style === 'spiky' ? 1 : 2;
    addTop(n);
    if (style === 'spiky') for (let x = L + 1; x < R; x += 2) rows[0][x] = 'h';
    else if (style === 'bun') { const c = dir === 'side' ? mid - 2 : dir === 'front' || dir === 'back' ? mid : mid - 1; rows[0][c - 1] = 'h'; rows[0][c] = 'h'; rows[1][c - 1] = 'h'; rows[1][c] = 'H'; }
    else if (dir === 'side') { for (let x = L + 2; x <= R - 1; x++) { rows[1][x] = x % 2 ? 'h' : 'H'; if (x % 2) rows[0][x] = 'h'; } }
    else if (dir !== 'front' && dir !== 'back') { for (let x = mid - 2; x <= mid + 1; x++) { rows[1][x] = x % 2 ? 'h' : 'H'; if (x % 2) rows[0][x] = 'h'; } }
    else { rows[0][mid - 1] = 'h'; rows[0][mid] = 'H'; rows[1][mid - 1] = 'h'; rows[1][mid] = 'H'; }
  }
  // headwear (up: k rows above the top of the head, wherever that is: the arms can be higher)
  const t = top;
  const up = (k, x, c, over = '.') => put(top - k, x, c, over), wide = (k, a, b, c, over) => { for (let x = a; x <= b; x++) up(k, x, c, over); };
  const hairRows = (a, b, c) => { for (let y = t + a; y <= t + b; y++) for (let x = 0; x < W; x++) if (HAIRY(at(y, x)) || (c && 'sS'.includes(at(y, x)) && y < t + 3)) rows[y][x] = at(y, x) === 'H' ? 'U' : c || 'u'; };
  if (hat === 'band') {
    for (let x = L; x <= R; x++) put(t + 2, x, x % 3 ? 'u' : 'U', 'hHsS');
    if (dir === 'side') { put(t + 3, L - 1, 'u'); put(t + 4, L - 1, 'U'); }
    if (dir === 'fdiag') put(t + 3, L - 1, 'U');
    if (away) { const x = dir === 'bdiag' ? mid - 2 : mid; put(t + 3, x, 'u', 'hH'); put(t + 4, x, 'U', 'hH.sS'); }
  } else if (hat === 'hood') {
    for (let y = t; y < t + 7; y++) for (let x = 0; x < W; x++) { if (at(y, x) === 'h') rows[y][x] = 'u'; else if (at(y, x) === 'H') rows[y][x] = 'U'; }
    for (let y = t; y < t + 3; y++) for (let x = L; x <= R; x++) if ('sS'.includes(at(y, x)) && !facing) rows[y][x] = 'u';   // shaved heads too
    for (let y = t + 2; y < t + 6; y++) { put(y, L - 1, 'U'); if (dir === 'front' || dir === 'back') put(y, R + 1, 'U'); }
    if (dir === 'fdiag') for (let y = t + 2; y < t + 6; y++) { put(y, R, 'U', 'usS'); if (y > t + 2) put(y, L + 2, 'u', 'U'); }   // (deep on the near side, a thin edge past the face)
    if (dir === 'bdiag') { put(t + 3, R, 'U', 'usS'); put(t + 4, R - 1, 'U', 'usS'); put(t + 5, R - 1, 'U', 'usS'); }
    put(t + 6, dir === 'side' ? L : L, 'U', '.tsaA'); if (dir !== 'side') put(t + 6, R, 'U', '.tsaA');
  } else if (hat === 'cap') {
    hairRows(0, 1, 'u');
    for (let x = L - 1; x <= R + 1; x++) put(t + 2, x, 'U', '.hHsS');
    addTop(2);
    const fx = { front: R - 1, fdiag: R - 2, side: mid, bdiag: L + 2 }[dir] || L + 1;   // (round the head with it)
    rows[1][fx] = 'v'; rows[0][fx - 1] = 'v'; rows[2][fx] = 'v'; rows[1][fx + 1] = 'u';
  } else if (hat === 'helm' || hat === 'horns' || hat === 'plume') {
    hairRows(0, 2, 'u');
    for (let x = L - 1; x <= R + 1; x++) put(t + 2, x, 'U', '.hHsSu');
    if (dir === 'front') { put(t + 3, mid - 1, 'U', 'sSk'); put(t + 3, mid, 'U', 'sSk'); put(t + 4, mid - 1, 'U', 'sS'); put(t + 4, mid, 'U', 'sS'); for (let y = t + 3; y < t + 5; y++) { put(y, L, 'U', 'hHsS'); put(y, R, 'U', 'hHsS'); } }
    else if (dir === 'fdiag') { for (let y = t + 3; y < t + 5; y++) { put(y, mid, 'u', 'sS'); put(y, mid + 1, 'U', 'sS'); put(y, R, 'U', 'hHsS'); } for (let y = t + 3; y < t + 6; y++) { put(y, L, 'U', 'hH'); put(y, L + 1, 'u', 'hH'); } }   // the nose guard over the nose, between the eyes; the near cheek plate wide, the far one an edge
    else if (away) for (let y = t + 3; y < t + 6; y++) for (let x = L; x <= R; x++) put(y, x, (y + x) % 4 ? 'u' : 'U', 'hH');
    else { for (let y = t + 3; y < t + 6; y++) for (let x = L; x <= mid + 1; x++) put(y, x, x === mid + 1 || y === t + 5 ? 'U' : 'u', 'hH'); const n = Math.max(...rows[t + 3].map((c, x) => ('sSk'.includes(c) ? x : -1))); put(t + 3, n, 'U', 'sS'); put(t + 4, n, 'U', 'sS'); }   // (side on: steel down over the ear and the back of the head, the nose guard at the front)
    if (dir === 'bdiag') put(t + 3, R, 'U', 'sS');
    if (hat === 'plume') {                            // the crest: over the top and down the back, seen end on from the front
      addTop(3); const row = (k, a, b) => { for (let x = a; x <= b; x++) up(k, x, x === a ? 'V' : 'v'); };
      if (dir === 'side') { row(1, L, R - 2); row(2, L, R - 2); row(3, L + 2, R - 3); for (let y = 0; y < 6; y++) { up(-y, L - 1, 'v', '.uUhH'); if (y > 1) up(-y, L - 2, 'V'); } }
      else if (dir === 'fdiag') { row(1, mid - 2, mid + 1); row(2, mid - 2, mid + 1); row(3, mid - 1, mid); up(0, mid - 3, 'v', '.uU'); up(-1, mid - 4, 'v', '.uU'); }
      else if (dir === 'bdiag') { row(1, mid - 2, mid + 1); row(2, mid - 2, mid + 1); row(3, mid - 1, mid); for (let y = 0; y < 7; y++) { up(-y, mid - 2, 'V', '.uUhHsStaA'); up(-y, mid - 1, 'v', '.uUhHsStaA'); } }
      else { for (let k = 1; k < 4; k++) row(k, mid - 1, mid); if (away) for (let y = 0; y < 7; y++) { up(-y, mid - 1, 'V', '.uUhHsStaA'); up(-y, mid, 'v', '.uUhHsStaA'); } }
    }
    if (hat === 'horns') {
      addTop(2);
      if (dir === 'side') { rows[0][mid + 2] = 'v'; rows[1][mid + 2] = 'v'; rows[1][mid + 1] = 'v'; rows[2][mid + 1] = 'v'; rows[2][mid] = 'v'; rows[3][mid] = 'v'; rows[3][mid - 1] = 'v'; }   // (the near one, sweeping up and forward over the side of the helm; the far one is right behind it)
      else if (dir === 'fdiag') { rows[0][L - 1] = 'v'; rows[1][L - 1] = 'v'; rows[1][L] = 'v'; rows[2][L] = 'v'; rows[2][L + 1] = 'v'; rows[3][L + 2] = 'v'; rows[1][R] = 'v'; rows[2][R - 1] = 'v'; }   // (the near one whole and in front, the far one behind the helm)
      else if (dir === 'bdiag') { rows[0][R + 1] = 'v'; rows[1][R + 1] = 'v'; rows[1][R] = 'v'; rows[2][R] = 'v'; rows[2][R - 1] = 'v'; rows[3][R - 2] = 'v'; rows[1][L] = 'v'; rows[2][L + 1] = 'v'; }
      else { rows[0][L - 1] = 'v'; rows[1][L - 1] = 'v'; rows[1][L] = 'v'; rows[2][L + 1] = 'v'; rows[0][R + 1] = 'v'; rows[1][R + 1] = 'v'; rows[1][R] = 'v'; rows[2][R - 1] = 'v'; }
    }
  } else if (hat === 'crown') {
    addTop(2);
    for (let x = L + 1; x <= R - 1; x++) { rows[1][x] = 'u'; if ((x - L) % 2 === 1) rows[0][x] = 'u'; }
    rows[1][L + 1] = 'U'; rows[1][R - 1] = 'U';
    if (!away) rows[1][dir === 'side' ? R - 1 : dir === 'fdiag' ? mid + 1 : mid] = 'v';
    for (let x = L + 1; x <= R - 1; x++) put(2, x, 'U', 'hH');
  } else if (hat === 'straw') {
    addTop(1); wide(1, L + 2, R - 2, 'u'); wide(0, L + 1, R - 1, 'u', '.hHsS'); wide(-1, L + 1, R - 1, 'v', '.hHsS');
    for (let x = L - 2; x <= R + 2; x++) up(-2, x, x % 3 ? 'u' : 'U', '.hHsS'); up(0, L + 2, 'U', 'u');
  } else if (hat === 'laurel') {                      // leaves round the head, open at the brow
    const open = facing ? (dir === 'front' ? [mid - 1, mid] : [mid + 1, mid + 2]) : [99, 99];
    for (let x = L; x <= R; x++) { if (x >= open[0] && x <= open[1]) continue; up(-2, x, x % 2 ? 'u' : 'U', 'hHsS'); if (x % 2 && x > L && x < R) up(-1, x, 'u', 'hHsS'); }
    up(-1, L, 'u'); up(-1, R, 'u'); if (away) up(-3, dir === 'bdiag' ? mid - 2 : mid, 'v', 'hH');
  } else if (hat === 'flower') {
    for (let x = L; x <= R; x++) { const n = (x - L) % 3, c = n > 1 ? 'U' : 'uvq'[Math.floor((x - L) / 3)]; up(-2, x, c, 'hHsS'); up(-1, x, c, n > 1 ? 'hHsS' : '.hHsS'); }   // (three blossoms, leaves between)
  } else if (hat === 'fox') {
    addTop(3);
    if (dir === 'side') { up(3, mid - 1, 'U'); wide(2, mid - 1, mid, 'u'); wide(1, mid - 2, mid + 1, 'u'); up(1, mid, 'v', 'u'); up(1, mid - 1, 'v', 'u'); }
    else for (const [e, d] of [[L, 1], [R, -1]]) { up(2, e, 'U'); up(1, e, 'u'); up(1, e + d, 'u'); up(0, e, 'u'); up(0, e + d, away ? 'u' : 'v'); up(0, e + 2 * d, 'u', '.hHsS'); up(-1, e, 'u'); }
  } else if (hat === 'bunny') {
    addTop(6); const ear = (x, d, n) => { for (let k = 0; k <= n; k++) { up(k, x, 'u'); up(k, x + d, k === n || away ? (away ? 'U' : 'u') : 'v'); } };
    if (dir === 'side') { ear(mid - 3, 1, 4); ear(mid, 1, 6); } else if (dir === 'fdiag') { ear(L + 1, 1, 6); ear(R - 1, -1, 5); } else if (dir === 'bdiag') { ear(L + 1, 1, 5); ear(R - 1, -1, 6); } else { ear(L + 1, 1, 6); ear(R - 1, -1, 6); }
  } else if (hat === 'party') {
    addTop(6); wide(0, mid - 3, mid + 2, 'u', '.hHsS'); [[-3, 2], [-2, 1], [-2, 1], [-1, 0], [-1, 0]].forEach(([a, b], k) => { for (let x = mid + a; x <= mid + b; x++) up(k, x, (x + k) % 4 < 2 ? 'u' : 'U', k ? '.' : '.u'); });
    wide(5, mid - 1, mid, 'v'); up(6, mid - 1, 'v'); up(6, mid, 'v');
  } else if (hat === 'witch') {
    addTop(6); for (let x = L - 2; x <= R + 2; x++) up(-2, x, x < L ? 'U' : 'u', '.hHsS'); wide(-1, L + 1, R - 1, 'v', '.hHsS'); if (facing) up(-1, dir === 'front' ? mid : mid + 1, 'q', 'v');
    [[-3, 2], [-2, 1], [-2, 1], [-1, 1], [0, 1], [1, 2], [2, 3]].forEach(([a, b], k) => { for (let x = mid + a; x <= mid + b; x++) up(k, x, x === mid + a ? 'U' : 'u', '.hHsS'); });
  } else if (hat === 'tophat') {
    addTop(5); for (let x = L - 1; x <= R + 1; x++) up(-2, x, 'u', '.hHsS'); wide(-1, L + 1, R - 1, 'v', '.hHsS'); for (let k = 0; k < 5; k++) for (let x = L + 1; x < R; x++) up(k, x, x === L + 1 ? 'U' : x === R - 2 && k < 4 ? 'q' : 'u', '.hHsS'); wide(5, L + 1, R - 1, 'U');
  } else if (hat === 'santa') {
    addTop(3); for (let x = L - 1; x <= R + 1; x++) up(-2, x, 'q', '.hHsS'); wide(-1, L, R, 'u', '.hHsS'); wide(0, L + 1, R - 1, 'u', '.hHsS'); up(0, L + 1, 'U', 'u'); up(-1, L, 'U', 'u');
    const d = dir === 'side' || dir === 'fdiag' ? -1 : 1, e = d < 0 ? L : R; wide(1, L + 2, R - 1, 'u'); wide(2, mid - 1, mid + 2, 'u'); if (d < 0) { wide(1, L + 1, L + 1, 'u'); up(2, mid - 2, 'u'); }
    up(2, e - d, 'u'); up(1, e, 'u'); up(0, e, 'U'); for (const k of [1, 0]) for (const x of [1, 2]) up(k, e + d * x, 'q');       // (the end hangs over, with its bobble)
  } else if (hat === 'antlers') {
    addTop(5); const P = [[0, 1], [1, 1], [2, 1], [2, 0], [2, -1], [3, 1], [4, 1], [3, -2], [2, -2], [4, -2], [5, -2]];   // (a stem that forks: one point up, one out and up)
    if (dir === 'side') { for (const [k, x] of [[1, 2], [2, 2], [2, 3], [3, 3], [4, 3]]) up(k, mid + x, 'U'); for (const [k, x] of P) up(k, mid - 1 + x, k > 3 ? 'v' : 'u'); }
    else for (const [e, d] of [[L, 1], [R, -1]]) for (const [k, x] of P) up(k, e + d * x, k > 3 ? 'v' : 'u');
  } else if (hat === 'halo') {
    addTop(6); wide(6, L + 1, R - 1, 'U'); for (const k of [5, 4]) { up(k, L, 'u'); up(k, R, 'u'); wide(k, L + 1, R - 1, '_'); } wide(3, L + 1, R - 1, 'v'); up(3, L + 1, 'u'); up(3, R - 1, 'u');   // (_: see through, and no outline either)
  }
  if (body === 'b') {                                 // a flared hem: the last tunic row widens a pixel each side
    for (let y = rows.length - 1; y >= 0; y--) {
      const r = rows[y], xs = r.map((c, x) => (c === 'a' || c === 'A' ? x : -1)).filter(x => x >= 0);
      if (xs.length < 4) continue;
      const a = Math.min(...xs), b = Math.max(...xs);
      if (a > 0 && r[a - 1] === '.') r[a - 1] = 'a';
      if (b < W - 1 && r[b + 1] === '.') r[b + 1] = 'A';
      break;
    }
  }
  return { rows: rows.map(r => r.join('')), ox: def.ox + 1, hand: [hand[0] + 1, hand[1]] };
}
// The colours of each piece of headwear: u and U the piece, v its touch (a feather, horns, a gem).
const HAT_PAL = {
  band: null,                                         // your outfit colour
  hood: { u: '#3f5a3a', U: '#263a24' },
  cap: { u: '#6b4a2e', U: '#4a3220', v: null },       // the feather in your outfit colour
  helm: { u: '#a7adb3', U: '#636a72' },
  horns: { u: '#a7adb3', U: '#636a72', v: '#e8dcc4' },
  crown: { u: '#e9c04f', U: '#a8842a', v: '#c0392b' },
  // out of crates (SKINS.head in shared/data.js); q: a fourth colour
  straw: { u: '#ecc868', U: '#b8903a', v: '#b8403a' },
  laurel: { u: '#8cc04c', U: '#4c7a2e', v: '#ffd463' },
  flower: { u: '#ff8ab8', U: '#5c9a3c', v: '#ffd463', q: '#ffffff' },
  fox: { u: '#ec8a34', U: '#4a2a1c', v: '#ffe0c4' },
  party: { u: '#ff5aa8', U: '#46d0e0', v: '#ffe06a' },
  bunny: { u: '#fbf4ee', U: '#d8ccc8', v: '#ff9cb8' },
  witch: { u: '#5a3a90', U: '#3a2262', v: '#e08a2a', q: '#ffe06a' },
  tophat: { u: '#3e3a46', U: '#28252e', v: '#c0392b', q: '#6a6474' },
  santa: { u: '#d83a3a', U: '#9c2028', q: '#ffffff' },
  plume: { u: '#d8a044', U: '#946420' },              // the crest in your outfit colour
  antlers: { u: '#c08a54', U: '#8a5c34', v: '#ecd0a0' },
  halo: { u: '#ffe07a', U: '#e0a83a', v: '#fff6c8' },
};

// A picture made the first time it's asked for, then kept. Those not asked for yet are also made in the browser's spare
// moments (between frames, a few at a time), so a fight seldom has to make one mid-frame. (soon false: only when it's asked for. Most of those are never seen: a body or an arm by itself, now that
// the two are one picture on the move. Making them all took a school laptop's first seconds of a match.)
const SPARE = [];
// How long, in ms, making pictures may still take in this frame (render.js, drawWorld and shown). When it's used up, others' fighters keep the picture they had for a moment longer.
export const Making = { most: 1, left: 1 };
const timed = fn => { const t = performance.now(), v = fn(); Making.left -= performance.now() - t; return v; };
const lazy = (o, k, make, soon = true) => {
  Object.defineProperty(o, k, { configurable: true, enumerable: true, get() { const v = timed(make); Object.defineProperty(o, k, { value: v, enumerable: true }); return v; } });
  if (soon) { SPARE.push([o, k]); spare(); }
};
let spareOn = false, spareOff = false;
// Another match: what the last one's people still had to come is forgotten (it's made if it's ever drawn). off: the match behind the lobby,
// where 18 new faces turn up every 16 s and only a few pictures of each are ever seen.
export function newFaces(off) { SPARE.length = 0; spareOff = off; }
// Some of them now, for about ms milliseconds: before a match begins, while everyone stands still. A slow device has no spare
// moments then, and was left making them in its first fight. True if there are more to come.
export function makeFaces(ms) { const till = performance.now() + ms; while (SPARE.length && performance.now() < till) { const [o, k] = SPARE.pop(); void o[k]; } return SPARE.length > 0; }
function spare() {
  if (spareOn || spareOff || typeof requestIdleCallback !== 'function') return;
  spareOn = true;
  requestIdleCallback(function step(dl) {
    while (SPARE.length && dl.timeRemaining() > 2) { const [o, k] = SPARE.pop(); void o[k]; }   // (reading it makes it, once)
    if (SPARE.length) requestIdleCallback(step, { timeout: 2000 }); else spareOn = false;
  }, { timeout: 2000 });
}
// One frame: its pixels are worked out now; its four pictures (n, f flipped, wn and wf white for a hit) are made the first
// time each is drawn. A fighter has about 70 frames: making all ~300 pictures at once stalled the game for a moment
// each time someone new came on screen (about 60 ms on a slow laptop), and most are seldom or never drawn.
function frame(def, pal, view, soon = true) {
  const P = spritePixels(def.rows, pal), fr = { ox: def.ox, gw: Math.max(...def.rows.map(r => r.length)), foot: def.foot ?? def.rows.length - 1, hand: def.hand || [def.ox, 10], P, dressed: [] };
  lazy(fr, 'n', () => pixelCanvas(P), soon); lazy(fr, 'f', () => pixelCanvas(P, true), soon);
  lazy(fr, 'wn', () => pixelCanvas(P, false, true), false); lazy(fr, 'wf', () => pixelCanvas(P, true, true), false);
  // This body without its painted arms, on the legs of a stride (gait.js): step 0 to 7, run, rel: which way it walks under itself, in eighths; still, or braced (wide); painted: with the arms left on.
  const strides = [], nth = o => (o.still ? (o.wide ? 129 : 128) : (o.painted ? 256 : 0) + (o.run ? 64 : 0) + o.rel * 8 + o.step); fr.had = o => strides[nth(o)]; fr.go = o => strides[nth(o)] || timed(() => { const i = nth(o), d = strideBody(def.rows.slice(0, -3), def.ox, view, { ...o, bare: !o.painted, hand: def.hand, rel: (o.rel || 0) * Math.PI / 4 }), g = frame(d, pal, view, false); g.lean = d.lean; g.rise = d.rise; return (strides[i] = g); });
  // This body on legs that step their own way: how = which of GAIT, step = which picture of it, other = drawn the other way round.
  const on = [];
  fr.on = (how, step, other) => {
    const i = how * 12 + step * 2 + (other ? 1 : 0); if (on[i]) return on[i];
    const w = def.rows[0].length, legs = GAIT[how][step].map(r => ('.'.repeat(def.ox - 6) + (other ? [...r].reverse().join('') : r) + '.'.repeat(w)).slice(0, w));
    return (on[i] = frame({ rows: [...def.rows.slice(0, -3), ...legs], ox: def.ox, hand: def.hand }, pal));
  };
  return fr;
}
// The looks seen last are kept (a match has 18 people), not every look there ever was: at up to 300 pictures each, with new faces behind the
// lobby every 16 s, a tab left open filled up with hundreds of thousands of them and got slower and slower (found 25 Dec, in 0.12.0 to 0.12.2).
const CACHE = new Map(), KEEP = 40, BY_LOOK = new WeakMap();
export const looksKept = () => CACHE.size;               // (for panel_check)
export const DIRS = ['side', 'front', 'back', 'fdiag', 'bdiag'];
// Every frame for one look: { side: { idle, walk, wind, hit, hit2, over, runA, runB, pant }, front, back, fdiag, bdiag (stand, walk
// and run only), roll: [4], dead, ghost }
// look: { skin, hair, tunic: [colour, shade], eyes, trim, style (hair), body }. Only skin, hair and tunic are needed.
export function bodyFrames(look) {
  let F = BY_LOOK.get(look);                           // (asked several times a fighter a frame: no need to spell the look out each time)
  if (!F) BY_LOOK.set(look, F = framesOf(look));
  return F;
}
function framesOf(look) {
  const hat = look.hat || 'none', key = [look.skin[0], look.hair[0], look.tunic[0], look.eyes, look.trim, look.style, look.body, hat].join('|');
  const had = CACHE.get(key); if (had) { CACHE.delete(key); CACHE.set(key, had); return had; }   // (to the back of the line)
  if (CACHE.size >= KEEP) CACHE.delete(CACHE.keys().next().value);
  const own = look.outfit || [look.trim || '#5a3a22', '#3a2416'], hp = HAT_PAL[hat] || {};
  const pal = Object.assign({}, PAL, {
    h: look.hair[0], H: look.hair[1], s: look.skin[0], S: look.skin[1], a: look.tunic[0], A: look.tunic[1], t: look.trim || '#5a3a22', f: '#7a5232', k: look.eyes || '#1a1210',
    u: hp.u || own[0], U: hp.U || own[1], v: hp.v || own[0], V: own[1], q: hp.q || '#ffffff',
  });
  const out = { arm: armsOf(pal), skin: [pal.s, pal.S], cloth: [pal.a, pal.A], hand: spritePixels(['S'], pal, CLEAR).px[4] };
  for (const [name, D] of [['side', SIDE], ['front', FRONT], ['back', BACK], ['fdiag', FDIAG], ['bdiag', BDIAG]]) {
    out[name] = {};
    for (const [k, def] of Object.entries(D)) out[name][k] = frame(styled(def, name, look.style, look.body, hat), pal, name, !/^(walk|run|pant)/.test(k));
  }
  // (the roll's turns, the fallen body and the white roll: made the first time they're drawn, like the frames)
  lazy(out, 'ball', () => makeSprite(ROLL, pal));
  // (each turn of the roll by itself: all 24 at once, the first time somebody rolled, held up a frame in the middle of a fight)
  const turns = (ball, way) => { const L = new Array(ROLL_STEPS); for (let i = 0; i < ROLL_STEPS; i++) lazy(L, i, () => rotPixels(ball(), way * (i / ROLL_STEPS) * Math.PI * 2)); return L; };
  let left = null; out.roll = turns(() => out.ball, 1); out.rollL = turns(() => left || (left = flipCanvas(out.ball)), -1);
  lazy(out, 'dead', () => rotCanvas(out.side.idle.n));
  lazy(out, 'ghost', () => solidCanvas(out.ball, look.tunic[0]));
  CACHE.set(key, out); return out;
}
// A picture without the empty space round it: { w, h, px } and where its corner was. (A slow computer pays for every pixel it's asked to draw, empty or not.)
function trim(M) {
  let x0 = M.w, x1 = -1, y0 = M.h, y1 = -1; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (M.px[y * M.w + x] >>> 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  if (x1 < 0) { x0 = x1 = y0 = y1 = 0; } return cutTo(M, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}
function cutTo(M, x, y, w, h) { const px = new Uint32Array(w * h); for (let j = 0; j < h; j++) px.set(M.px.subarray((y + j) * M.w + x, (y + j) * M.w + x + w), j * w); return { w, h, px, x, y }; }
// An arm from the shoulder to the hand (gait.js), in this look's sleeve and skin, kept by where the elbow and hand are, in half pixels, and shared by everyone with the same sleeve and
// skin. Its pictures: b with its dark edge, s with that edge faint (over the body), e the edge alone (under it); then the same flipped (…f) and in white for a hit (w…).
// (Asked for four times a fighter, every frame: the key is a number, and an arm is one picture, not an edge and a filling. As text and in three goes it cost a Chromebook a third of a frame.)
// (The shape of an arm is worked out once for everybody, SHAPES; who it belongs to is only colors. Each look had its own, and a raid's first minute went to working them out again.)
const CLEAR = 'rgba(0,0,0,0)', ARMS = new Map(), SHAPES = new Map(), LETTERS = ['a', 'A', 's', 'S'];
const css = v => '#' + [v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24].map(q => q.toString(16).padStart(2, '0')).join('');
// The box it's in (x, y from the shoulder), and in it 0 nothing, 1 the edge round it, 2 and on: sleeve and skin (LETTERS); runs: the same as strips, one list for each.
function shapeOf(ex, ey, hx, hy, far) {
  const { rows, o } = armRows(ex, ey, hx, hy, far), w = rows[0].length + 2, h = rows.length + 2, is = new Uint8Array(w * h); let x0 = w, y0 = 1e9, x1 = 0, y1 = 0;
  for (let j = 0; j < h - 2; j++) for (let i = 0; i < w - 2; i++) if (rows[j][i] !== '.') { const q = (j + 1) * w + i + 1; is[q] = 2 + LETTERS.indexOf(rows[j][i]); for (const n of [q - 1, q + 1, q - w, q + w]) if (!is[n]) is[n] = 1; x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i + 2); y1 = Math.max(y1, j + 2); }
  const some = y1 > 0, x = some ? x0 : 0, y = some ? y0 : 0, W = some ? x1 - x + 1 : 1, H = some ? y1 - y + 1 : 1, at = new Uint8Array(W * H), runs = [[], [], [], [], [], []];
  for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) at[j * W + i] = is[(y + j) * w + x + i]; for (let i = 0; i < W;) { const v = at[j * W + i]; let n = 1; while (i + n < W && at[j * W + i + n] === v) n++; if (v) runs[v].push(i, j, n); i += n; } }
  return { w: W, h: H, at, runs, l: x - o - 1, lf: 2 + o - x - W, t: y - o - 1 };
}
// One look's arm in one shape. e, s, b, w and their flipped ones (ef ...): its pictures, made when first asked for.
class Arm {
  constructor(shape, look) { this.shape = shape; this.look = look; this.l = shape.l; this.lf = shape.lf; this.t = shape.t; this.wide = shape.w; this.used = {}; this.made = {}; this.pics = {}; this.drawn = {}; }
  mix(k) { const m = this.made; return m[k] || (m[k] = this.fit(k === 's' ? 0x6b0b0d14 : k === 'w' ? 0 : 0xff0b0d14, k !== 'e')); }
  fit(edge, fill) { const { w, h, at } = this.shape, C = this.look.px, px = new Uint32Array(w * h); for (let q = 0; q < px.length; q++) { const v = at[q]; if (v) px[q] = v === 1 ? edge : fill ? C[v] : 0; } return { w, h, px, x: 0, y: 0 }; }
  strips(k) {
    const had = this.drawn[k]; if (had) return had; const R = this.shape.runs, C = this.look.css, out = []; if (k !== 'w' && R[1].length) out.push([k === 's' ? '#140d0b6b' : '#140d0bff', R[1]]);
    if (k !== 'e') for (let v = 2; v < 6; v++) if (R[v].length) out.push([k === 'w' ? '#ffffff' : C[v], R[v]]); return (this.drawn[k] = out);
  }
  pic(name) { const P = this.pics; return P[name] || (P[name] = timed(() => pixelCanvas(this.mix(name[0]), name.length > 1, name[0] === 'w'))); }
}
for (const k of ['e', 's', 'b', 'w']) for (const f of ['', 'f']) Object.defineProperty(Arm.prototype, k + f, { get() { return this.pic(k + f); } });
function armsOf(pal) {
  const who = pal.a + pal.A + pal.s + pal.S; let kept = ARMS.get(who); if (!kept) { if (ARMS.size > 90) ARMS.clear(); ARMS.set(who, kept = new Map()); }
  if (!kept.look) { const px = [0, 0, ...LETTERS.map(k => rgba(pal[k] || '#f0f'))]; kept.look = { px, css: px.map(css) }; }
  return (e, h, far, whole) => {                       // (whole: to the nearest whole pixel. In a swing the arm is somewhere else every picture, and to the half pixel each one was a new drawing: a raid on a school laptop ran at half the speed)
    const m = whole ? 1 : 2, ex = Math.round(e[0] * m) * 2 / m, ey = Math.round(e[1] * m) * 2 / m, hx = Math.round(h[0] * m) * 2 / m, hy = Math.round(h[1] * m) * 2 / m, key = ((((ex + 32) * 64 + ey + 32) * 64 + hx + 32) * 64 + hy + 32) * 8 + (+far || 0); let p = kept.get(key); if (p) return p; if (kept.size > 1500) kept.clear();
    let S = SHAPES.get(key); if (!S) { if (SHAPES.size > 4000) SHAPES.clear(); SHAPES.set(key, S = shapeOf(ex / 2, ey / 2, hx / 2, hy / 2, far)); }
    kept.set(key, p = new Arm(S, kept.look)); return p;
  };
}
// A picture as strips of one color: [color, [x, y, how long, x, y, how long, ...]], ...
function stripsOf(M, white) { const by = new Map(); for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w;) { const v = M.px[y * M.w + x]; let n = 1; while (x + n < M.w && M.px[y * M.w + x + n] === v) n++; if (v >>> 24) { const c = white ? '#ffffff' : '#' + [v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24].map(q => q.toString(16).padStart(2, '0')).join(''); if (!by.has(c)) by.set(c, []); by.get(c).push(x, y, n); } x += n; } return [...by]; }
export function drawStrips(ctx, strips, x, y, flip, wide) { for (const [c, L] of strips) { ctx.fillStyle = c; for (let n = 0; n < L.length; n += 3) ctx.fillRect(flip ? x + wide - L[n] - L[n + 2] : x + L[n], y + L[n + 1], L[n + 2], 1); } }
// What a hand on a weapon's grip looks like over it (dress, top), at the corner x, y.
export function putTop(ctx, u, x, y, flip) { if (Straight.on && u.used++ < 6) drawStrips(ctx, u.strips || (u.strips = stripsOf(u.M, false)), x, y, flip, u.M.w); else ctx.drawImage(flip ? u.f : u.n, x, y); }
// Draws an arm (gait.js: elbow and hand from the shoulder B) for a fighter standing at X, Y. k: which of its pictures.
// (Straight: an arm in a pose hardly seen yet is drawn as strips; only one that keeps coming back gets a picture of its own. A picture costs a slow computer as much as ten arms drawn in strips. Not in the
// Windows program, which reads the pictures for their shapes: geo.js.)
export const Straight = { on: true };
export function putArm(ctx, F, A, B, X, Y, flip, far, k) {
  const s = F.arm(A.e, A.h, far, true), i = Math.round(B[0]), x = flip ? X - i + s.lf : X + i + s.l, y = Y + Math.round(B[1]) + s.t, name = flip ? k + 'f' : k;
  if (!Straight.on || (s.used[name] = (s.used[name] || 0) + 1) > 10) { ctx.drawImage(s.pic(name), x, y); return; }
  drawStrips(ctx, s.strips(k), x, y, flip, s.wide);
}
// Where a body bends: the rows its belt and its legs begin at. The hips go along with the chest, a pixel at most (left behind, they stuck out: Connor, 28 Dec: "with their butts sticking out").
export const waistOf = fr => { const n = Math.max(4, Math.min(fr.P.h - 3, fr.foot - 3 - (fr.rise || 0))); return [n, n + 2]; };
export const hipsOf = u => Math.sign(u);
// A body leaning by ux, uy (chest and head; the hips a little, the feet not at all) with arms on it, as ONE picture: parts, under: [arm, shoulder, far, which] behind it, over: in front. Made once for each step of
// a stride and kept with it (render.js, drawStanding). One drawing call where there would be six.
const ROOM = 8, EDGE = 0xff0b0d14;
// (apart: what goes over a weapon held in front is a picture of its own, top. dab: a far hand on the grip, just the hand: [x, y])
export function dress(...a) { return timed(() => dressed(...a)); }
function dressed(F, fr, under, over, ux, uy, apart = false, dab = null) {
  const { P } = fr, w = P.w + ROOM * 2, h = P.h + ROOM * 2, px = new Uint32Array(w * h), q = place(fr, 0, 0, false), put = (S, x, y, from = 0, to = S.h) => { for (let j = from; j < to; j++) for (let i = 0; i < S.w; i++) { const v = S.px[j * S.w + i], a = v >>> 24; if (!a) continue; const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const n = Y * w + X, b = px[n]; if (a === 255 || !b) { px[n] = v; continue; } const k = a / 255, m = c => Math.round(((v >>> c) & 255) * k + ((b >>> c) & 255) * (1 - k)); px[n] = ((b & 0xff000000) | (m(16) << 16) | (m(8) << 8) | m(0)) >>> 0; } };
  const arm = ([A, B, far, k]) => { const p = F.arm(A.e, A.h, far); put(p.mix(k), ROOM - q.dx + Math.round(B[0]) + p.l, ROOM - q.dy + Math.round(B[1]) + p.t); }, [waist, seat] = waistOf(fr);
  const back = under.filter(a => a[3] !== 'e'), rims = under.filter(a => a[3] === 'e'); back.forEach(arm); const bare = back.length ? px.slice() : null; put(P, ROOM, ROOM, seat); put(P, ROOM + hipsOf(ux), ROOM + hipsOf(uy), waist, seat); put(P, ROOM + ux, ROOM + uy, 0, waist);
  if (bare) for (let n = w; n < px.length - w; n++) if (px[n] === EDGE && bare[n] === EDGE && ![n - 1, n + 1, n - w, n + w].some(q => px[q] === bare[q] && px[q] && px[q] !== EDGE)) px[n] = 0;   // (an arm behind the body: its dark edge only where some arm shows, or it doubled the body's own)
  if (rims.length) { const all = px.slice(); px.fill(0); rims.forEach(arm); for (let n = 0; n < px.length; n++) if (all[n]) px[n] = all[n]; }
  const keep = apart ? px.slice() : null; if (apart) px.fill(0); over.forEach(arm); if (dab) { const c = F.hand; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const n = (ROOM - q.dy + Math.round(dab[1]) - 1 + j) * w + ROOM - q.dx + Math.round(dab[0]) - 1 + i; if (!px[n]) px[n] = c; } }
  let top = null; if (apart) { const K = trim({ w, h, px: px.slice() }); top = { x: q.dx - ROOM + K.x, xf: 1 + ROOM - q.dx - K.x - K.w, y: q.dy - ROOM + K.y, M: K, used: 0 }; lazy(top, 'n', () => pixelCanvas(K), false); lazy(top, 'f', () => pixelCanvas(K, true), false); px.set(keep); }
  const M = trim({ w, h, px }), out = { top, x: q.dx - ROOM + M.x, xf: 1 + ROOM - q.dx - M.x - M.w, y: q.dy - ROOM + M.y }; lazy(out, 'n', () => pixelCanvas(M), false); lazy(out, 'f', () => pixelCanvas(M, true), false); return out;
}
// Where to draw a frame so the feet land on (x, y), and where its weapon hand ends up.
export function place(fr, x, y, flip) {
  const top = y - fr.foot - 1;
  if (!flip) return { dx: x - fr.ox - 1, dy: top, hx: x + (fr.hand[0] - fr.ox), hy: y + (fr.hand[1] - fr.foot) };
  return { dx: x - (fr.gw - fr.ox), dy: top, hx: x - (fr.hand[0] - fr.ox), hy: y + (fr.hand[1] - fr.foot) };
}
export const FRAME_NAMES = ['idle', 'walk', 'walk2', 'wind', 'hit', 'hit2', 'over', 'runA', 'runB', 'pant'];
