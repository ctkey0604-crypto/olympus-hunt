// HOW FIGHTERS MOVE: a small skeleton (hips, knees, shoulders, elbows) worked out in the round (x to the side of the screen, z toward the camera, h up) and set down in whole
// pixels, for all five views and whatever way you walk under them. The body is drawn with its legs, eight pictures a stride (strideBody: rows of letters in, rows out); the arms
// are apart, from the shoulder to wherever the hand is (swingArm, reachArm), so the same arm swings as you walk, goes with a blade through its blow and holds up a bow.
// No screen, no canvas here: body.js makes the pictures, render.js puts them together.

export const STEPS = 8;                                      // pictures a stride (two steps)
const TAU = Math.PI * 2;
// each view: which way is ahead (f) and which way is your right hand (r), on the ground; arm: the hand that holds the weapon (1 right, -1 left: the one on the screen's right)
export const VIEW = { side: { f: [1, 0], r: [0, 1], arm: 1 }, front: { f: [0, 1], r: [-1, 0], arm: -1 }, back: { f: [0, -1], r: [1, 0], arm: 1 }, fdiag: { f: [0.72, 0.7], r: [-0.7, 0.72], arm: -1 }, bdiag: { f: [0.72, -0.7], r: [0.7, 0.72], arm: 1 } };
const DEEP = 0.34, HIP = { side: 0.35, front: 2, back: 2, fdiag: 1.7, bdiag: 1.7 }, ACROSS = { side: 1.9, front: 3.9, back: 3.9, fdiag: 3.6, bdiag: 3.6 };
const UPPER = 2.2, FORE = 2.3;                              // (the two halves of an arm, in pixels)
export const ARM = 4.5;

// The foot through a stride (p: 0 the heel comes down ahead, then back along the ground, then lifted forward again): [how far ahead, how high].
function foot(p, reach, lift, stand) { p = ((p % 1) + 1) % 1; if (p < stand) return [reach * (1 - 2 * p / stand), 0]; const q = (p - stand) / (1 - stand), e = q * q * (3 - 2 * q); return [reach * (2 * e - 1), lift * Math.sin(Math.PI * Math.min(1, q * 1.08))]; }
// How much the body has risen, a pixel or none: over the standing leg when you walk, off the ground when you run.
export const riseOf = (p, run) => (run ? (Math.cos(p * 2 * TAU + 2.2) > 0 ? 1 : 0) : Math.cos(p * 2 * TAU + Math.PI) > 0.1 ? 1 : 0);

// The body on its legs. top: the picture's rows without the legs (any width, ox: where its middle is), its painted arms taken off if bare; step 0 to 7, or still (wide: braced for a
// blow); run; rel: the way you walk against the way you face (0 ahead, half a turn: backwards). Gives { rows, ox, foot }: foot is the row the ground is at.
export function strideBody(top, ox, view, { step = 0, run = false, rel = 0, still = false, wide = false, bare = true, hand = null } = {}) {
  const V = VIEW[view], C = Math.max(9, ox + 2), W = C + Math.max(9, top[0].length - ox + 2), n = top.length, p = step / STEPS, ahead = Math.cos(rel), aside = Math.sin(rel), across = Math.abs(aside) > 0.5;
  const reach = (run ? 3.1 : 2.3) * (across ? 0.72 : 1), lift = run ? 1.9 : 1.15, stand = run ? 0.42 : 0.58, way = [V.f[0] * ahead + V.r[0] * aside, V.f[1] * ahead + V.r[1] * aside], F = [p, p + 0.5].map(q => (still ? [0, 0] : foot(q, reach, lift, stand)));
  const rise = still ? 0 : riseOf(p, run), base = n + 3, R = Array.from({ length: base + 2 }, () => Array(W).fill('.')), set = (x, y, c) => { if (y >= 0 && y < R.length && x >= 0 && x < W) R[y][x] = c; }, at = (x, z, h) => [C + x, base - h + z * DEEP];
  // legs: s -1 left, 1 right; the far one first, in shade
  const legs = [1, -1].map((s, i) => { const lat = HIP[view] + (wide ? (view === 'side' ? 0 : 0.8) : 0), hx = V.r[0] * s * lat, hz = V.r[1] * s * lat, [d, up] = F[i], apart = still && view === 'side' ? s * (wide ? 2.7 : 1.7) : wide && view !== 'front' && view !== 'back' ? s * V.f[0] * -0.8 : 0; return { hx, fx: hx + way[0] * d + apart, fz: still ? 0 : hz + way[1] * d, up, z: hz + way[1] * d * 0.2 }; }).sort((a, b) => a.z - b.z);
  legs.forEach((L, i) => {
    const skin = i === 0 && view !== 'front' && view !== 'back' ? 'S' : 's', [hx, hy] = at(L.hx, 0, 3 + rise), [fx, fy] = at(L.fx, L.fz, L.up), foot0 = Math.round(fy), bend = L.up > 0.6 ? 0.7 : 0, y0 = Math.round(hy), m = Math.max(1, foot0 - y0);
    for (let y = y0; y < foot0; y++) { const t = (y - y0) / m, x = Math.round(hx + (fx - hx) * t + way[0] * bend * Math.sin(Math.PI * t) - 1); set(x, y, skin); set(x + 1, y, t > 0.4 && skin === 's' ? 'S' : skin); }
    const toe = Math.round(fx - 1 + (L.up > 0.6 ? -way[0] * 0.4 : 0)); set(toe, foot0, 'f'); set(toe + 1, foot0, 'f');
  });
  // the body over them; the arms painted at its sides come off (hair over the shoulders stays)
  const y0 = base - 2 - n - rise, lean = run && !still ? Math.round(way[0] * 0.9) : 0;
  top.forEach((r, j) => [...r].forEach((c, x) => { if (c === '.') return; const q = x - ox; if (bare && j >= n - 6 && j <= n - 3 && /[sSaAt]/.test(c) && (q < -3 || q > 2)) return; set(x - ox + C + (j < n - 2 ? lean : 0), y0 + j, c); }));
  return { rows: R.map(r => r.join('')), ox: C, foot: base, lean, rise, ...(hand ? { hand: [hand[0] - ox + C + lean, y0 + hand[1]] } : {}) };
}

// Where a shoulder is, from the spot between the feet (s: 1 right, -1 left): [x, y, how near the camera].
export function shoulderAt(view, s, lean = 0, rise = 0) { const V = VIEW[view], lat = s * ACROSS[view]; return [V.r[0] * lat + lean, -(7.7 + rise) + V.r[1] * lat * DEEP, V.r[1] * lat]; }
// An arm swinging as you go: { e, h } elbow and hand from the shoulder, z how far toward the camera the hand is. p: how far through the stride (0 to 1); amount: how much of it.
export function swingArm(view, s, { p = 0, run = false, rel = 0, still = false, holds = false, breath = 0 } = {}) {
  const V = VIEW[view], ahead = Math.cos(rel), swing = still ? 0 : Math.cos((p + (s === 1 ? 0.5 : 0)) * TAU) * (Math.abs(ahead) > 0.3 ? Math.sign(ahead) : 0.4), amp = run ? (holds ? 0.5 : 1.05) : holds ? 0.3 : 0.72;
  const th = swing * amp * (V.f[0] && V.f[1] ? 0.8 : 1) + (holds ? (run ? 0 : 0.08) : run && !still ? -0.12 : 0.05), bend = still ? (holds ? 0.4 : 0.12) : run ? (holds ? 0.95 : 1.6) : 0.28 + 0.35 * Math.max(0, swing) + (holds ? 0.12 : 0);
  const ed = Math.sin(th) * UPPER, eh = Math.cos(th) * UPPER, hd = ed + Math.sin(th + bend) * FORE, hh = eh + Math.cos(th + bend) * FORE - breath; return { e: [V.f[0] * ed, eh + V.f[1] * ed * DEEP], h: [V.f[0] * hd, hh + V.f[1] * hd * DEEP], z: V.f[1] * hd };
}
// An arm reaching for a spot (from the shoulder): the elbow drops to where two bones put it. Farther than it can: straight at it.
export function reachArm(x, y, down = 1) { const d = Math.hypot(x, y) || 0.01, k = Math.min(d, ARM * 0.995), X = x / d * k, Y = y / d * k, a = (UPPER * UPPER - FORE * FORE + k * k) / (2 * k), h = Math.sqrt(Math.max(0, UPPER * UPPER - a * a)), nx = -Y / k, ny = X / k, side = ny * down >= 0 ? 1 : -1; return { e: [X * a / k + nx * h * side, Y * a / k + ny * h * side], h: [X, Y] }; }
// The picture of an arm: rows of letters round the shoulder (at ox, oy): the sleeve, then the forearm and the hand. Elbow and hand in half pixels, so each is drawn once.
export function armRows(ex, ey, hx, hy, far) {
  const O = 7, R = Array.from({ length: 15 }, () => Array(15).fill('.')), set = (x, y, c) => { if (x >= 0 && y >= 0 && x < 15 && y < 15) R[y][x] = c; }, line = (x0, y0, x1, y1, c, from) => { for (let i = 0; i <= 10; i++) { const t = from + (1 - from) * i / 10, x = Math.round(O + x0 + (x1 - x0) * t - 1), y = Math.round(O + y0 + (y1 - y0) * t - 0.5); set(x, y, c); set(x + 1, y, c); } };
  line(0, 0, ex, ey, far ? 'A' : 'a', 0); line(ex, ey, hx, hy, far ? 'S' : 's', 0.3); return { rows: R.map(r => r.join('')), o: O };
}
