// SOMEBODY SHOOTING A BOW, drawn as whole poses. Five views, four moments each (0 an arrow on the string, 1 half drawn, 2 fully drawn, 3 just let go), every pixel of the arms, hands, bow, string and arrow set by hand
// on the body as it stands, the way good sprites this small are made. (It used to be worked out piece by piece, arms here, string there, for any angle: each rounded to a pixel of its own, so the arrow ran through the
// arms and the string over the face. Connor, 30 Dec: "The arrow still is clipping and doesn't look natural". The poses were studied on Tiny Questers' elf, a hooded archer in eight directions and an old RTS archer.)
// The rules they follow: the arrow lies on the bow hand and stays below the chin; the hand on the string ends at the jaw with the elbow out behind; the bow is held by its wood; nothing crosses the face.
//   x, y from the spot between the feet, facing right. u: behind the body, o: in front of it. A row: [y, x, pixels]. A bow: { b: its wood, tip to tip }, with a dark edge all round; the middle has its rarity's colour.
//   K dark edge   a A sleeve, in shade   s hand   w string (v where it runs over somebody: quieter)   t T arrow, its tip   b wood   r rarity
const row = (y, x, s) => [y, x, s], T = (n) => 't'.repeat(n) + 'TT', dn = (x, y0, s) => [...s].map((c, i) => [y0 + i, x, c]), slant = (x, y, s, up) => [...s].map((c, i) => [y + (up ? -i : i), x + i, c]);
const flat = (...L) => L.flatMap(q => (Array.isArray(q) && Array.isArray(q[0]) ? q : [q]));

// ---- from the side ----
const S0 = { b: [[8, -12], [9, -11], [9, -10], [10, -9], [10, -8], [10, -7], [10, -6], [10, -5], [9, -4], [9, -3], [8, -2]] }, S2 = { b: [[7, -12], [8, -11], [9, -10], [10, -9], [10, -8], [10, -7], [10, -6], [10, -5], [9, -4], [8, -3], [7, -2]] };
const sGrip = [row(-7, 8, 'KssK'), row(-6, 8, 'KssK'), row(-5, 8, 'KK')], sArm = [row(-7, 4, 'AAAA'), row(-6, 4, 'AAAA'), row(-5, 4, 'KKKK')], sString = dn(8, -11, 'wwwwwwwww');
const side = [
  { o: flat(S0, sString, sGrip, row(-9, 6, 'KK'), row(-8, -3, 'KKKKKKKKKssw' + T(8)), row(-7, -4, 'Kaaaaaaaaass'), row(-6, -4, 'KAAAAAAAAAKK'), row(-5, -3, 'KKKKKKKKK')) },
  { o: flat(S0, row(-11, 7, 'w'), row(-10, 6, 'w'), row(-9, 5, 'w'), sArm, sGrip, row(-7, 5, 'w'), row(-6, 5, 'w'), row(-5, 6, 'w'), row(-4, 7, 'w'), row(-3, 7, 'w'),
    row(-9, 2, 'KK'), row(-8, -4, 'KKKKKKssw' + T(8)), row(-7, -5, 'KaaaaaassK'), row(-6, -5, 'KAAAAAAKK'), row(-5, -4, 'KKKKKK')) },
  { u: [row(-10, 3, 'w'), row(-9, 1, 'ww')], o: flat(S2, row(-11, 5, 'ww'), row(-10, 4, 'w'), sArm, sGrip, row(-7, 1, 'w'), row(-6, 2, 'ww'), row(-5, 4, 'w'), row(-4, 5, 'w'), row(-3, 6, 'w'),
    row(-9, -6, 'KKKKKK'), row(-8, -7, 'Kaaaassw' + T(10)), row(-7, -7, 'KAAAAssK'), row(-6, -6, 'KKKKKK')) },
  { o: flat(S0, sString, row(-8, 4, 'KKKK'), sArm, sGrip, row(-8, -7, 'KKKKK'), row(-7, -8, 'Kssaaa'), row(-6, -8, 'KssAAA'), row(-5, -7, 'KKKKK')) },
];
// ---- toward you ----
const arc = (L, y) => ({ b: [...L.map((v, i) => [-6 + i, y(v)]), ...L.slice().reverse().map((v, i) => [i, y(v)])] }), REST = [-4, -3, -2, -2, -1, -1], BENT = [-5, -4, -3, -2, -1, -1];
// (held level across the body, its ends out at both sides, the legs free below it)
const F0 = arc([-4, -3, -3, -2, -2, -2], v => v), F2 = arc([-5, -4, -3, -3, -2, -2], v => v), fString = row(-4, -5, 'wwwwwwwwww'), fGrip = [row(-4, 0, 'KK'), row(-3, 0, 'ssK'), row(-2, 0, 'ssK')];
const fArm = [row(-8, 4, 'KK'), row(-7, 4, 'aaK'), row(-6, 3, 'aaaK'), row(-5, 1, 'KaaaK'), row(-4, 1, 'KAAK'), row(-3, 2, 'AK')];
const front = [
  { o: flat(fArm, row(-8, -6, 'KK'), row(-7, -7, 'Kaa'), row(-6, -7, 'KaaaKK'), row(-5, -6, 'KAAssK'), F0, fString, row(-4, -4, 'Kss'), row(-3, -3, 'KK'), fGrip, dn(-1, -4, 'w' + T(6))) },
  { o: flat(fArm, row(-8, -7, 'KKKK'), row(-7, -8, 'KaaaaKK'), row(-6, -8, 'KAAAAss'), row(-5, -7, 'KKKKss'), F0, row(-4, -5, 'www'), row(-5, 0, 'wwwww'), row(-4, 4, 'w'), row(-4, -2, 'K'), fGrip, dn(-1, -5, 'w' + T(6))) },
  { o: flat(fArm, row(-8, -8, 'KKKKKKK'), row(-7, -9, 'Kaaaaass'), row(-6, -9, 'KAAAAAss'), row(-5, -8, 'KKKKKKK'), F2, row(-5, -5, 'ww'), row(-7, 0, 'ww'), row(-6, 2, 'ww'), row(-5, 4, 'w'), fGrip, dn(-1, -7, 'w' + T(8))) },
  { o: flat(fArm, row(-8, -9, 'KKKKK'), row(-7, -10, 'Kssaaa'), row(-6, -10, 'KssAAA'), row(-5, -9, 'KKKKK'), F0, fString, fGrip) },
];
// ---- away from you: the bow is beyond the head ----
const B0 = arc(REST, v => -18 - v), B2 = arc(BENT, v => -18 - v), bArm = [row(-12, 5, 'KK'), row(-11, 5, 'aaK'), row(-10, 5, 'aaK'), row(-9, 4, 'aaaK'), row(-8, 4, 'aAK'), row(-7, 4, 'KK')], up = (y, n) => dn(-1, y, 'TT' + 't'.repeat(n));
const back = [
  { u: flat(B0, row(-14, -5, 'wwwwwwwwww'), up(-24, 7), bArm, row(-12, -7, 'KK'), row(-11, -8, 'Kaa'), row(-10, -8, 'Kaa'), row(-9, -8, 'Kaaa'), row(-8, -7, 'KAa'), row(-7, -6, 'KK')) },
  { u: flat(B0, up(-23, 6), bArm, row(-11, -8, 'KKK'), row(-10, -9, 'Kaaa'), row(-9, -9, 'Kaaaa'), row(-8, -8, 'KAAA'), row(-7, -7, 'KKK')) },
  { u: flat(B2, up(-21, 4), bArm, row(-10, -8, 'KKKK'), row(-9, -9, 'Kaaaa'), row(-8, -9, 'KAAAA'), row(-7, -8, 'KKKK')) },
  { u: flat(B0, row(-14, -5, 'wwwwwwwwww'), bArm, row(-10, -10, 'KKKKKK'), row(-9, -11, 'Kssaaaa'), row(-8, -11, 'KssAAAA'), row(-7, -10, 'KKKKKK')) },
];
// ---- toward you and to the side ----
const D0 = { b: [[10, -5], [10, -4], [10, -3], [10, -2], [9, -1], [8, 0], [7, 1], [6, 2], [5, 2], [4, 2], [3, 2]] }, D2 = { b: [[9, -6], [10, -5], [10, -4], [10, -3], [10, -2], [9, -1], [8, 0], [7, 1], [6, 2], [5, 2], [4, 2], [3, 2], [2, 1]] };
const dArm = [row(-8, 4, 'KK'), row(-7, 4, 'aaK'), row(-6, 4, 'aaaK'), row(-5, 4, 'KaaaK'), row(-4, 5, 'KaaAK'), row(-3, 6, 'KAss'), row(-2, 7, 'Kss'), row(-1, 8, 'K')], dString = slant(4, 1, 'wwwwww', true);
const fdiag = [
  { o: flat(D0, dString, dArm, row(-8, -5, 'KKK'), row(-7, -6, 'KaaaKKK'), row(-6, -6, 'KAAaaaaKK'), row(-5, -5, 'KKAAaaaKK'), row(-4, -3, 'KKAAaaKKK'), row(-3, -1, 'KKAAass'), row(-2, 1, 'KKKss'), row(-1, 4, 'KK'), slant(6, -2, 'w' + T(6))) },
  { o: flat(D0, dn(3, -4, 'vvvvvv'), dArm, row(-8, -5, 'KKKK'), row(-7, -6, 'KaaaaKKKK'), row(-6, -6, 'KAAaaaassK'), row(-5, -5, 'KKAAAAss'), row(-4, -3, 'KKKKKK'), slant(3, -5, 'w' + T(6))) },
  { o: flat(D2, row(-7, 2, 'vv'), row(-6, 7, 'ww'), dn(1, -6, 'vvvv'), dn(2, -2, 'vvv'), dArm, row(-6, 8, 'w'), row(-10, -7, 'KK'), row(-9, -8, 'KaaKK'), row(-8, -8, 'KAaaaKKKK'), row(-7, -7, 'KAAaaass'), row(-6, -6, 'KKAAAss'), row(-5, -4, 'KKKKK'), slant(1, -7, 'w' + T(6))) },
  { o: flat(D0, dString, dArm, row(-10, -10, 'KKKK'), row(-9, -11, 'KssaaK'), row(-8, -11, 'KssAaaaK'), row(-7, -10, 'KKKAAA'), row(-6, -7, 'KKK')) },
];
// ---- away from you and to the side ----
const U0 = { b: [[9, -8], [9, -9], [9, -10], [9, -11], [8, -12], [7, -13], [6, -14], [5, -15], [4, -15], [3, -15], [2, -15]] }, U2 = { b: [[8, -7], [9, -8], [9, -9], [9, -10], [9, -11], [8, -12], [7, -13], [6, -14], [5, -15], [4, -15], [3, -15], [2, -15], [1, -14]] };
const uArm = [row(-7, 4, 'KK'), row(-8, 4, 'aAK'), row(-9, 4, 'aaaK'), row(-10, 5, 'aaKK'), row(-11, 6, 'ass'), row(-12, 7, 'ss')], uString = slant(3, -14, 'wwwwww');
const bdiag = [
  { u: flat(U0, uString, uArm, slant(5, -11, 'w' + T(6), true)), o: [row(-9, -6, 'KK'), row(-8, -7, 'Kaa'), row(-7, -7, 'KaA'), row(-6, -7, 'KAA'), row(-5, -6, 'KK')] },
  { u: flat(U0, row(-8, 6, 'ww'), uArm, slant(3, -9, 'w' + T(6), true)), o: [row(-8, -7, 'KKK'), row(-7, -8, 'Kaaaa'), row(-6, -8, 'KAAAA'), row(-5, -7, 'KKKK')] },
  { u: flat(U2, row(-7, 6, 'w'), uArm, slant(1, -7, 'w' + T(6), true)), o: [row(-8, -8, 'KKKK'), row(-7, -9, 'Kaaaaa'), row(-6, -9, 'KAAAAA'), row(-5, -8, 'KKKKK')] },
  { u: flat(U0, uString, uArm), o: [row(-8, -10, 'KKKKKK'), row(-7, -11, 'Kssaaaaa'), row(-6, -11, 'KssAAAAA'), row(-5, -10, 'KKKKKKK')] },
];
export const ARCHER = { side, front, back, fdiag, bdiag };
// One layer of a pose as pixels: { x, y, w, h, px: letters }, or null when there's nothing in it.
export function posePixels(ops) {
  if (!ops || !ops.length) return null; const M = new Map(), set = (x, y, c) => M.set(x + ',' + y, [x, y, c]);
  for (const q of ops) { if (q.b) { for (const [x, y] of q.b) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(x + i, y + j, 'K'); q.b.forEach(([x, y], i) => set(x, y, i === (q.b.length >> 1) + 2 ? 'r' : 'b')); } else [...q[2]].forEach((c, i) => { if (c !== '.') set(q[1] + i, q[0], c); }); }
  const L = [...M.values()], x0 = Math.min(...L.map(p => p[0])), y0 = Math.min(...L.map(p => p[1])), w = Math.max(...L.map(p => p[0])) - x0 + 1, h = Math.max(...L.map(p => p[1])) - y0 + 1, px = new Array(w * h).fill('.'); for (const [x, y, c] of L) px[(y - y0) * w + x - x0] = c; return { x: x0, y: y0, w, h, px };
}
