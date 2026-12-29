// BIRDS. A few at a time: they fly in, land on open grass, peck and hop about, and scatter when somebody comes near or something bangs. Only a look:
// each player's own, never sent anywhere. They're never startled by anybody hidden from you, so they can't give a hiding fighter away, and none
// is ever in a team's colour.

import { T } from '../shared/map.js';
import { hiddenFrom } from '../shared/combat.js';
import { mkCanvas } from './art.js';

const R = Math.random, LOOK = {
  sparrow: { b: '#8a5f3c', d: '#5f3f28', w: '#e2cfae', y: '#d99a3c' }, finch: { b: '#6f7f4a', d: '#48552f', w: '#dcd49a', y: '#c98a3a' },
  dove: { b: '#cfc7ba', d: '#9a9187', w: '#f2ece0', y: '#c98a6a' }, crow: { b: '#3a3542', d: '#26222e', w: '#524b5e', y: '#8a8078' }, lark: { b: '#b98f5a', d: '#86643a', w: '#efdcb4', y: '#8a6236' },
};
const KINDS = { green: ['sparrow', 'finch', 'sparrow', 'dove', 'crow'], snow: ['crow', 'dove', 'sparrow'], desert: ['lark', 'lark', 'crow'] };
// (K outline, b body, d wing, w belly, e eye, y beak and feet)
const DRAWN = {
  stand: ['....KKK..', '...KbbbK.', '...KbebKy', 'KK.KbwwK.', 'KdKddwwK.', '.KdddbK..', '..KKKK...', '...y.y...'],
  look: ['...KKK...', '..KbbbK..', '..KbebKy.', 'KKKbwwK..', 'KdKddwwK.', '.KdddbK..', '..KKKK...', '...y.y...'],
  peck: ['.........', '.........', '.KKKKK...', 'KdddbbK..', '.KddbbbK.', '..KwwbebK', '...KKKbKy', '...y.yK..'],
  up: ['..K...K..', '.KdK.KdK.', '.KddKddKK', 'K.KddbbeK', 'KbbbbbwKy', '.KKKwwK..', '....KK...', '.........'],
  down: ['.........', '......KKK', 'KKKKKKbbeK', 'KbbbbbbwKy', '.KdddwwK.', '..KddKK..', '..KdK....', '...K.....'],
};
const made = {};
function sprite(kind, pose, flip) {
  const k = kind + pose + (flip ? 1 : 0); if (made[k]) return made[k];
  const rows = DRAWN[pose], w = Math.max(...rows.map(r => r.length)), c = mkCanvas(w, rows.length), x = c.getContext('2d'), L = LOOK[kind];
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const q = r[i]; if (q === '.') continue; x.fillStyle = q === 'K' ? '#1f1a1c' : q === 'e' ? '#120e10' : L[q]; x.fillRect(flip ? w - 1 - i : i, j, 1, 1); } });
  return made[k] = c;
}
// on: only in the Windows program (gfx.js). The web version has none, to stay light on a school laptop (Connor, 28 Dec: "you can get rid of birds in the optimized web version").
export const Birds = { on: false, list: [], m: null, next: 2, flew: 0 };    // (flew: when some last took off, and where: for their wings to be heard)
const open = (m, x, y) => { const TS = m.map.tile, tx = Math.floor(x / TS), ty = Math.floor(y / TS); if (tx < 1 || ty < 1 || tx >= m.map.n - 1 || ty >= m.map.n - 1) return false; const v = m.map.tiles[ty * m.map.n + tx]; return (v === T.GRASS || v === T.MEADOW || v === T.SAND || v === T.FOREST) && !m.map.sKind[ty * m.map.n + tx]; };
const seenBy = (m, f, viewer) => f.alive && !(viewer && f !== viewer && hiddenFrom(m, f, viewer));
function away(b, x, y) { b.s = 'fly'; const a = Math.atan2(b.y - y, b.x - x) + (R() - 0.5) * 0.9; b.vx = Math.cos(a) * (70 + R() * 40); b.vy = Math.sin(a) * (48 + R() * 26); b.vz = 34 + R() * 22; b.flip = b.vx < 0; b.wait = R() * 0.16; }
// view: what's on the screen; hour: 0 day to 2 night (birds go to roost)
export function stepBirds(m, view, dt, viewer, booms, hour, t) {
  const B = Birds; if (!B.on) return; if (B.m !== m) { B.m = m; B.list.length = 0; B.next = t + 2 + R() * 3; }
  const day = hour < 1.25;
  if (day && t > B.next && B.list.length < 9) {
    B.next = t + 5 + R() * 9; const kinds = KINDS[m.map.land || 'green'];
    for (let i = 0; i < 12; i++) {                      // somewhere open, on the screen, with nobody close
      const x = view.x + 30 + R() * (view.w - 60), y = view.y + 40 + R() * (view.h - 80);
      if (!open(m, x, y) || m.fighters.some(f => f.alive && Math.hypot(f.x - x, f.y - y) < 95)) continue;
      const kind = kinds[(R() * kinds.length) | 0], n = kind === 'crow' ? 1 + (R() * 2 | 0) : 2 + (R() * 3 | 0), side = R() < 0.5 ? -1 : 1;
      for (let j = 0; j < n; j++) { const gx = x + (R() - 0.5) * 38, gy = y + (R() - 0.5) * 22; if (!open(m, gx, gy)) continue; const z = 95 + R() * 25, far = 150 + R() * 40; B.list.push({ kind, x: gx + side * far, y: gy - 20 + R() * 10, z, gx, gy, s: 'land', t0: 0, dur: 1.7 + R() * 0.6, sx: gx + side * far, sy: gy - 14, sz: z, flip: side > 0, f: R() * 9, wait: j * 0.12, hop: 0, at: 0 }); }
      break;
    }
  }
  let fled = null;
  for (const b of B.list) {
    b.f += dt;
    if (b.s === 'land') { if (b.wait > 0) { b.wait -= dt; continue; } b.t0 += dt; const k = Math.min(1, b.t0 / b.dur), e = 1 - (1 - k) * (1 - k); b.x = b.sx + (b.gx - b.sx) * e; b.y = b.sy + (b.gy - b.sy) * e; b.z = b.sz * (1 - k) ** 1.5; if (k >= 1) { b.s = 'ground'; b.z = 0; b.at = t + 0.5; b.stay = t + 9 + R() * 16; } }
    else if (b.s === 'ground') {
      let who = null; for (const f of m.fighters) if (Math.abs(f.x - b.x) < 46 && Math.abs(f.y - b.y) < 40 && seenBy(m, f, viewer)) { who = f; break; }
      if (!who) for (const q of booms) if (q.life <= q.max && Math.hypot(q.x - b.x, q.y - b.y) < 150) { who = q; break; }
      if (who) { away(b, who.x, who.y); fled = b; continue; }
      if (t > b.stay || !day) { away(b, b.x + (b.flip ? 20 : -20), b.y + 10); fled = b; continue; }
      if (t > b.at) { const r = R(); if (r < 0.4) { b.pose = 'peck'; b.at = t + 0.12 + R() * 0.16; b.again = (R() * 3) | 0; } else if (r < 0.65) { b.pose = 'look'; b.at = t + 0.5 + R(); } else if (r < 0.82) { b.flip = !b.flip; b.pose = 'stand'; b.at = t + 0.4 + R() * 0.8; } else { const d = (b.flip ? -1 : 1) * (4 + R() * 5); if (open(m, b.x + d, b.y)) { b.hop = 0.22; b.hx = d / 0.22; } b.pose = 'stand'; b.at = t + 0.5 + R() * 0.6; } }
      if (b.hop > 0) { b.hop -= dt; b.x += b.hx * dt; b.z = Math.max(0, Math.sin(b.hop / 0.22 * Math.PI) * 3); } else b.z = 0;
    } else { if (b.wait > 0) { b.wait -= dt; continue; } b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= 1 + dt * 0.5; }
  }
  if (fled) { for (const b of B.list) if (b.s === 'ground' && Math.hypot(b.x - fled.x, b.y - fled.y) < 60) away(b, fled.x - fled.vx, fled.y - fled.vy); B.flew = { t, x: fled.x, y: fled.y }; }     // (one goes, they all go)
  if (B.list.length) B.list = B.list.filter(b => b.s !== 'fly' || (b.z < 190 && b.x > view.x - 40 && b.x < view.x + view.w + 40 && b.y - b.z > view.y - 60 && b.y - b.z < view.y + view.h + 40));
}
export const birdDepth = b => b.y + (b.z > 2 ? 600 : 0);   // (off the ground they're over everything and everybody: Connor, 28 Dec)
export function drawBird(ctx, b) {
  const pose = b.s === 'ground' ? (b.z > 0 ? 'stand' : b.pose || 'stand') : (b.f * 11 | 0) % 2 ? 'up' : 'down', s = sprite(b.kind, pose, b.flip);
  ctx.drawImage(s, Math.round(b.x - s.width / 2), Math.round(b.y - b.z - s.height + 1));
}
export function birdShadow(ctx, b) { const w = b.z > 40 ? 4 : 6; ctx.fillRect(Math.round(b.x - w / 2 + b.z * 0.25), Math.round(b.y - 1), w, 2); }
