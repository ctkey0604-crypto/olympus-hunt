// HOW FIGHTERS MOVE: a small skeleton (hips, knees, shoulders, elbows) that draws the legs and arms of a stride into a body's picture rows (body.js), so they swing the way
// legs and arms do: eight pictures a stride, the arms against the legs, elbows bent in a run, the body rising over the standing leg. Worked out in the round (x to the side of the
// screen, z toward the camera, h up) and set down in whole pixels, for all five views and whatever way you walk under them. No screen, no canvas: rows of letters in, rows out.

export const STEPS = 8;                                      // pictures a stride (two steps)
const TAU = Math.PI * 2;
// each view: which way is ahead (f) and which way is your right hand (r), on the ground; arm: the hand that holds the weapon (1 right, -1 left: the one on the screen's right)
const VIEW = { side: { f: [1, 0], r: [0, 1], arm: 1 }, front: { f: [0, 1], r: [-1, 0], arm: -1 }, back: { f: [0, -1], r: [1, 0], arm: 1 }, fdiag: { f: [0.72, 0.7], r: [-0.7, 0.72], arm: -1 }, bdiag: { f: [0.72, -0.7], r: [0.7, 0.72], arm: 1 } };
const DEEP = 0.34, HIP = { side: 0.35, front: 2, back: 2, fdiag: 1.7, bdiag: 1.7 }, SHOULDER = { side: 0, front: 4, back: 4, fdiag: 3.4, bdiag: 3.4 };

// The foot through a stride (p: 0 the heel comes down ahead, then back along the ground, then lifted forward again): [how far ahead, how high].
function foot(p, reach, lift, stand) { p = ((p % 1) + 1) % 1; if (p < stand) return [reach * (1 - 2 * p / stand), 0]; const q = (p - stand) / (1 - stand), e = q * q * (3 - 2 * q); return [reach * (2 * e - 1), lift * Math.sin(Math.PI * Math.min(1, q * 1.08))]; }

// top: the picture's upper 13 rows (12 wide), with its arms at its sides; step: 0 to 7; run; rel: the way you walk against the way you face (0 ahead, half a turn: backwards);
// holds: the weapon hand carries something; still: standing. Gives { rows, ox, foot, hand }: rows 18 wide, foot: the row the ground is at, hand: where the weapon hand is.
export function strideRows(top, view, { step = 0, run = false, rel = 0, holds = false, still = false } = {}) {
  const V = VIEW[view], W = 18, C = 9, p = step / STEPS, ahead = Math.cos(rel), aside = Math.sin(rel), across = Math.abs(aside) > 0.5;
  const reach = still ? 0 : (run ? 3.1 : 2.3) * (across ? 0.72 : 1), lift = still ? 0 : run ? 1.9 : 1.15, stand = run ? 0.42 : 0.58, way = [V.f[0] * ahead + V.r[0] * aside, V.f[1] * ahead + V.r[1] * aside];
  const F = [p, p + 0.5].map(q => (still ? [0, 0] : foot(q, reach, lift, stand)));
  const rise = still ? 0 : run ? (Math.cos(p * 2 * TAU + 2.2) > 0 ? 1 : 0) : (Math.cos(p * 2 * TAU + Math.PI) > 0.1 ? 1 : 0);   // (over the standing leg you're tallest)
  const base = 15 + 1, R = Array.from({ length: base + 2 }, () => Array(W).fill('.')), set = (x, y, c) => { if (y >= 0 && y < R.length && x >= 0 && x < W) R[y][x] = c; };
  const at = (x, z, h) => [C + x, base - h + z * DEEP];
  const limb = (a, b, ca, wide, from = 0, to = 1) => { const n = 12; for (let i = 0; i <= n; i++) { const t = from + (to - from) * i / n, x = Math.round(a[0] + (b[0] - a[0]) * t - wide / 2), y = Math.round(a[1] + (b[1] - a[1]) * t); for (let k = 0; k < wide; k++) set(x + k, y, typeof ca === 'function' ? ca(t, k) : ca); } };
  // legs: s -1 left, 1 right; the far one first, in shade
  const legs = [1, -1].map((s, i) => { const lat = HIP[view], hx = V.r[0] * s * lat, hz = V.r[1] * s * lat, [d, up] = F[i]; return { s, hx, hz, fx: hx + way[0] * d + (still && view === 'side' ? s * 1.7 : 0), fz: hz + way[1] * d, up, z: hz + way[1] * d * 0.2 }; }).sort((a, b) => a.z - b.z);
  legs.forEach((L, i) => {
    const far = i === 0 && view !== 'front' && view !== 'back', skin = far ? 'S' : 's', [hx, hy] = at(L.hx, 0, 3 + rise), [fx, fy] = at(L.fx, L.fz, L.up), foot0 = Math.round(fy), bend = L.up > 0.6 ? 0.7 : 0;
    const y0 = Math.round(hy), n = Math.max(1, foot0 - y0); for (let y = y0; y < foot0; y++) { const t = (y - y0) / n, x = Math.round(hx + (fx - hx) * t + way[0] * bend * Math.sin(Math.PI * t) - 1); set(x, y, skin); set(x + 1, y, t > 0.4 && !far ? 'S' : skin); }
    const toe = Math.round(fx - 1 + (L.up > 0.6 ? -way[0] * 0.4 : 0)); set(toe, foot0, 'f'); set(toe + 1, foot0, 'f');
  });
  // the body, its painted arms taken off; hair over the shoulders stays
  const y0 = base - 2 - 13 - rise, lean = run && !still ? Math.round(way[0] * 0.9) : 0; const bare = (r, j) => { if (j < 8 || j > 10) return r; const [l, q] = view === 'side' ? [3, 8] : [3, 8]; return [...r].map((c, x) => ((x < l || x > q) && /[sSaAt]/.test(c) ? '.' : c)).join(''); };
  const arms = [1, -1].map(s => {
    const mine = s === V.arm, armed = mine && holds, ph = p + (s === 1 ? 0.5 : 0), swing = still ? 0 : Math.cos(ph * TAU) * (Math.abs(ahead) > 0.3 ? Math.sign(ahead) : 0.45), amp = still ? 0 : run ? (armed ? 0.45 : 1.05) : armed ? 0.22 : 0.72, th = swing * amp + (armed ? 0.25 : still ? 0.05 : run ? -0.12 : 0), elbow = still ? 0.12 : run ? (armed ? 1.1 : 1.65) : 0.28 + 0.35 * Math.max(0, swing) + (armed ? 0.5 : 0);
    const lat = s * SHOULDER[view], sx = V.r[0] * lat + (view === 'side' ? 0 : 0), sz = V.r[1] * (view === 'side' ? s * 2.2 : lat), U = 2.1, L = 2.3, h = 7.6 + rise, ex = Math.sin(th) * U, eh = -Math.cos(th) * U, wx = ex + Math.sin(th + elbow) * L, wh = eh - Math.cos(th + elbow) * L;
    const P = (d, up) => at(sx + V.f[0] * d + lean, sz + V.f[1] * d, h + up); return { s, mine, A: P(0, 0), E: P(ex, eh), H: P(wx, wh), z: sz + V.f[1] * wx, far: view === 'side' ? s < 0 : sz + V.f[1] * wx < -0.6 };
  });
  const arm = a => { const wide = view === 'side' ? 2 : 2, sk = a.far ? 'S' : 's'; limb(a.A, a.E, (t, k) => (a.far ? 'A' : view === 'side' ? 'A' : k === (a.A[0] > C ? 1 : 0) ? 'a' : 'a'), wide); limb(a.E, a.H, sk, wide, 0.25); };
  for (const a of arms) if (a.far) arm(a);
  top.forEach((r, j) => [...bare(r, j)].forEach((c, x) => { if (c !== '.') set(x + 3 + (j < 11 ? lean : 0), y0 + j, c); }));
  for (const a of arms) if (!a.far) arm(a);
  const hand = arms.find(a => a.mine).H; return { rows: R.map(r => r.join('')), ox: C, foot: base, hand: [Math.round(hand[0] - 0.5), Math.round(hand[1])] };
}
