// PEOPLE BY THE FIRE: you and your friends in the lobby, each with a small life of their own (Connor, 28 Dec: friends should look as alive as you do). They walk in from the edge of the
// camp when they join and off again when they leave, take the next place when somebody goes, and in between breathe, warm their hands, look round, talk, stretch, wander a few steps
// off and back. When someone new comes, the others wave. Same bodies, strides and arms as in a match (body.js, gait.js). No canvas of its own: fort.js asks who is where, and draws.

import { bodyFrames, place, putArm } from './body.js';
import { VIEW, shoulderAt, swingArm, reachArm } from './gait.js';
import { drawAura } from './auras.js';

const ROUND = [['side', false], ['fdiag', false], ['front', false], ['fdiag', true], ['side', true], ['bdiag', true], ['back', false], ['bdiag', false]];   // (eighths of a turn from facing right)
const facing = (dx, dy) => ROUND[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8], R = Math.random, some = (a, b) => a + R() * (b - a);
const Life = new Map(); let seenAt = -99;
const ACTS = [['warm', 3, 5.5, 5], ['look', 1.3, 2.6, 4], ['talk', 1.8, 3.4, 4], ['stroll', 2.6, 4.2, 2], ['stretch', 1.5, 1.9, 0.5], ['wave', 1.3, 1.7, 0.8]];
function pick(q, alone, t) {
  let list = ACTS.filter(a => a[0] !== q.act && !(alone && (a[0] === 'talk' || a[0] === 'wave'))), sum = list.reduce((s, a) => s + a[3], 0) * R(), a = list[0]; for (a of list) if ((sum -= a[3]) <= 0) break;
  begin(q, a[0], t, some(a[1], a[2]));
}
function begin(q, act, t, secs) { q.act = act; q.from = t; q.until = t + secs; if (act === 'stroll') { const s = R() < 0.5 ? -1 : 1; q.off = [s * some(6, 12), some(-2, 5)]; } }
// Everybody's place this moment. people: [{ id, look, aura, seat, dir?, flip? (held so: Customize) }]; seats: [x, y, dir, flip] from the fire; edge: how far off the picture's sides are.
export function liven(people, seats, t, edge, still) {
  const fresh = still || t - seenAt > 1.5, dt = Math.min(0.1, Math.max(0, t - seenAt)); seenAt = t; if (fresh) Life.clear();
  const here = new Set(people.map(p => p.id)); let came = null;
  for (const p of people) { const [sx, sy] = seats[p.seat % seats.length]; let q = Life.get(p.id); if (!q || q.gone) { const was = q; q = { x: fresh ? sx : was ? was.x : Math.sign(sx) * edge, y: fresh ? sy : was ? was.y : sy + 16, walk: R(), act: '', from: t, until: t + some(0.4, 3), off: [0, 0], ph: R() * 6 }; Life.set(p.id, q); if (!fresh) came = q; } q.p = p; }
  for (const [id, q] of Life) if (!here.has(id) && !q.gone) { q.gone = true; q.act = ''; }
  if (came) for (const q of Life.values()) if (q !== came && !q.gone && !q.moving) { begin(q, 'wave', t + R() * 0.5, 2.2); q.at = came; }
  const out = [], all = [...Life.values()].filter(q => !q.gone);
  for (const [id, q] of Life) {
    const p = q.p, [sx, sy, d0, f0] = seats[p.seat % seats.length], held = p.dir !== undefined, away = q.act === 'stroll' && t < q.until - 1.1, gx = q.gone ? Math.sign(sx) * (edge + 12) : held ? sx : sx + (away ? q.off[0] : 0), gy = q.gone ? sy + 18 : held ? sy : sy + (away ? q.off[1] : 0);
    const dx = gx - q.x, dy = gy - q.y, far = Math.hypot(dx, dy), run = far > 46 || (q.run && far > 14), v = still ? 1e4 : run ? 66 : 27; q.run = run; q.moving = far > 0.6;
    if (q.moving) { const s = Math.min(far, v * dt); q.x += dx / far * s; q.y += dy / far * s; q.walk = (q.walk + s / (run ? 38 : 30)) % 1; } else { q.x = gx; q.y = gy; if (q.gone) { Life.delete(id); continue; } }
    if (!held && !q.moving && t > q.until) pick(q, all.length < 2, t);
    let dir = d0, flip = f0; const other = all.length > 1 ? (q.act === 'wave' && q.at) || all[(all.indexOf(q) + 1 + Math.floor(q.ph)) % all.length] : null;
    if (held) { dir = p.dir; flip = p.flip; } else if (q.moving) [dir, flip] = facing(dx, dy * 1.4);
    else if (q.act === 'warm') [dir, flip] = facing(-q.x, -q.y * 1.1); else if (q.act === 'look') { const k = ROUND.findIndex(r => r[0] === d0 && r[1] === f0); [dir, flip] = ROUND[(k + (q.ph * 10 & 1 ? 1 : 7)) % 8]; }
    else if (q.act === 'stretch') dir = 'front'; else if ((q.act === 'talk' || q.act === 'wave') && other && other !== q) [dir, flip] = facing(other.x - q.x, (other.y - q.y) * 1.3); else if (q.act === 'wave') dir = 'front';
    out.push({ ...p, x: q.x, y: q.y, dir, flip, moving: q.moving, run: q.run, walk: q.walk, act: held || q.moving || t < q.from ? '' : q.act, k: Math.max(0, Math.min(1, (t - q.from) * 5, (q.until - t) * 5)), ph: q.ph });
  }
  return out;
}
// One of them, feet at X, Y.
export function drawFolk(x, p, X, Y, t) {
  X = Math.round(X); Y = Math.round(Y); const F = bodyFrames(p.look), view = p.dir, V = VIEW[view], side = view === 'side', up = view === 'back' || view === 'bdiag', w = (s, sp = 1) => Math.sin(t * s + p.ph * sp);
  const fr = F[view].idle.go({ still: !p.moving, run: p.run, rel: 0, step: Math.min(7, Math.floor(p.walk * 8)) }), q = place(fr, X, Y, p.flip), img = p.flip ? fr.f : fr.n, b = !p.moving && w(2.1) > 0.25 ? 1 : 0, hip = Math.max(4, fr.foot - 2);
  const arms = [1, -1].map(s => {
    const sh = shoulderAt(view, s, fr.lean, fr.rise), out = Math.sign(sh[0]) || s, rest = swingArm(view, s, { p: p.walk, run: p.run, still: !p.moving }); let to = null; sh[1] += b;
    if (p.act === 'warm') to = [V.f[0] * 3.7 - (side ? 0 : out * 1.1) + w(5, s) * 0.35, 1 + V.f[1] * 1.3 + (s === 1 ? 0.5 : 0) + w(4.2, s) * 0.3];
    else if (p.act === 'stretch') to = [out * (0.8 + w(3) * 0.2), -4.4];
    else if (p.act === 'wave' && s === V.arm) to = [(side ? 3.2 : out * 1.8) + Math.sin(t * 11) * 1.1, side ? -2.9 : -3.7];
    else if (p.act === 'talk' && s === V.arm) to = [V.f[0] * 2.6 + out * 0.8, 1.3 + V.f[1] * 0.5 + (w(3.1) > 0 ? -1.6 * Math.max(0, w(7)) : 0)];
    const A = to ? reachArm(rest.h[0] + (to[0] - rest.h[0]) * p.k, rest.h[1] + (to[1] - rest.h[1]) * p.k, to[1] < -2 ? -1 : 1) : rest, z = side ? sh[2] : to ? V.f[1] : rest.z; return { A, sh, behind: z < (side ? 0 : -0.4) || (up && !!to && p.act !== 'stretch' && p.act !== 'wave') };
  });
  if (p.aura) drawAura(x, p.aura, X, Y, t, true);
  const arm = (a, k, al = 1) => { x.globalAlpha = al; putArm(x, F, a.A, a.sh, X, Y, p.flip, a.behind, k); x.globalAlpha = 1; };
  for (const a of arms) { if (a.behind) { arm(a, 'e'); arm(a, 'n'); } else arm(a, 'e'); }
  x.drawImage(img, 0, hip, img.width, img.height - hip, q.dx, q.dy + hip, img.width, img.height - hip); x.drawImage(img, 0, 0, img.width, hip, q.dx, q.dy + b, img.width, hip);
  for (const a of arms) if (!a.behind) { arm(a, 'e', 0.42); arm(a, 'n'); }
  if (p.aura) drawAura(x, p.aura, X, Y, t, false);
}
