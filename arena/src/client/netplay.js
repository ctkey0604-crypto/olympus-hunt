// ONLINE, SMOOTHLY. The server runs the match and says what changed 20 times a second. On a real connection those
// updates come a tenth of a second late, unevenly, and now and then several at once. Two things hide that:
//
//   You: your own screen plays your buttons at once with the same rules (match.js guessTick): walking, rolling,
//   swinging, stamina, letting an arrow go. The server plays the same buttons in the same order (net.js), so it nearly
//   always agrees. Each update says how far into your buttons it had got: your fighter is set to the server's copy and
//   the buttons after that are played again. Where that moves you a little (someone bumped into you), it's eased in.
//
//   Everyone else is shown a moment in the past, so there's nearly always a next update to move towards. How long
//   depends on how unevenly the updates have been coming: 1/20 s on a good connection, up to 1/5 s on a bad one. If one
//   still comes too late, people and arrows carry on the way they were going for up to 1/10 s.
//
// Everything here counts in ticks (60 a second), the server's own clock.

import { apply, applyGrids, ticksOf } from '../shared/net.js';
import { guessTick } from '../shared/match.js';
import { moveCircle, firstBlock, legs } from '../shared/physics.js';

const EVERY = 3;                       // ticks between two updates
const LATE_MAX = 9, CARRY = 6;         // the most extra delay, and how long arrows carry on by themselves
const GLIDE = 9;                       // people carry on this many ticks' worth at most, slower and slower: they used to walk on for CARRY and stop dead, over and over on an uneven line
const glide = late => GLIDE * (1 - Math.exp(-late / GLIDE));
const SNAP = 72;                       // further off than this (px): no easing, straight there
const GUESS_MAX = 90;                  // no word from the server for this long: your fighter stops too
// What your own screen decides about your fighter; everything else (health, coins, what you carry) is the server's.
const MINE = ['vx', 'vy', 'wx', 'wy', 'aim', 'mx', 'my', 'act', 'rollT', 'rdx', 'rdy', 'rollCd', 'cd', 'swapCd', 'stamina', 'staminaT', 'exhausted', 'sprinting', 'slot', 'moving'];
// What you do is heard and seen at once; the server's word of the same thing, a moment later, is then skipped.
const OWN = new Set(['roll', 'swing', 'swap', 'draw', 'shoot', 'throw', 'cast', 'charge', 'charged', 'raise', 'exhausted', 'healStart', 'noHeal', 'healFull', 'noFire']);

const clone = o => JSON.parse(JSON.stringify(o));

// A match the server just sent. say(e, late): something happened (late: a while ago, and you missed it). me: your fighter in it.
export function newPlay(m, me, say) {
  const R = { m, id: me.id, say, raw: me, me: null, head: null, S: null, w: null, before: {},
    seq: 0, ack: 0, hist: [], turn: null, fresh: {}, ex: 0, ey: 0, lx: me.x, ly: me.y,
    q: [], late: [], base: null, delay: EVERY + 0.5, T: null, t1: m.tick, at: new Map(), shots: new Map(), ghosts: [], heard: [], stuck: 0, top: undefined, early: new Map(), wide: 0, shown: 0, guessed: 0 };      // (shown, guessed: seconds since the sign last asked, and how many of them somebody had to be drawn where they were probably going: line.js)
  R.head = clone(strip(me)); R.S = clone(R.head);
  R.me = Object.assign({}, me);
  R.w = { cfg: m.cfg, map: m.map, phase: m.phase, time: m.time, teams: m.teams, fighters: [R.S], golems: [], drops: [], projectiles: [], fires: [], builds: {}, events: [], nextId: 1, guess: true };
  for (const f of m.fighters) R.at.set(f.id, seen(f));
  swap(R, R.raw, R.me);
  return R;
}
const strip = f => { const o = Object.assign({}, f); delete o.prev; delete o.px; delete o.py; return o; };
const seen = f => ({ ax: f.x, ay: f.y, bx: f.x, by: f.y, ex: 0, ey: 0 });
function swap(R, from, to) { const i = R.m.fighters.indexOf(from); if (i >= 0) R.m.fighters[i] = to; }

// ---- an update from the server arrives ----
// Over one line, or over two (online.js, spareLine): whichever brings it first counts, the other's copy is skipped. Each says which one came before it (p), so nothing is
// played out of turn: one that's early waits for the ones in between, which are on their way over the slower line.
export function arrive(R, d, now) {
  if (R.top === undefined) R.top = R.t1; if (d.tick <= R.top) return;
  if (d.p !== undefined && d.p > R.top && R.early.size < 40) { R.early.set(d.p, d); return; }
  hear(R, d, now); R.top = d.tick; let next; while ((next = R.early.get(R.top))) { R.early.delete(R.top); hear(R, next, now); R.top = next.tick; } if (R.early.size) for (const k of R.early.keys()) if (k < R.top) R.early.delete(k);
}
// Do the updates come so unevenly that a spare line would help? (Over 65 ms between the quick ones and the slow ones, for a second and more.)
export function uneven(R, now) { const L = R.late; if (L.length < 40) return false; const a = L.map(l => l.a).sort((x, y) => x - y), wide = a[Math.floor((a.length - 1) * 0.95)] - a[0] > 4; if (!wide) R.wide = 0; else if (!R.wide) R.wide = now; return wide && now - R.wide > 1; }
export function hear(R, d, now) {
  // How late is it, next to the quickest of the last few seconds? Nearly all of them should be in time to be shown.
  const a = now * 60 - d.tick;
  // What comes after a silence is late once, not as a habit: no delay we'd allow could hide it, so it doesn't count (one blip of 0.7 s used to show everybody a fifth of a second late for the next 8 s). Unless it stays that way.
  if (R.late.length && (a - R.base > 20 || (a - R.base > 3 && now - (R.burst || -9) < 0.15))) { if (a - R.base > 20) R.burst = now; if (!R.odd) R.odd = now; if (now - R.odd < 1.5) { R.q.push(d); while (R.q.length > 40) play(R, R.q.shift(), now * 60 - R.base - R.delay); return; } R.late.length = 0; } R.odd = 0;
  R.late.push({ at: now, a });
  while (R.late.length && now - R.late[0].at > 8) R.late.shift();
  const all = R.late.map(l => l.a).sort((x, y) => x - y);
  R.base = all[0];
  const want = EVERY + 0.4 + Math.min(LATE_MAX, all[Math.floor((all.length - 1) * 0.95)] - all[0]);
  R.delay += (want - R.delay) * (want > R.delay ? 0.5 : 0.03);   // (more at once, less slowly)
  R.q.push(d);
  while (R.q.length > 40) play(R, R.q.shift(), now * 60 - R.base - R.delay);                // (a tab in the background: nothing is drawn, so nothing waits)
  // Your own fighter: the newest there is, with the buttons the server hasn't got to yet played again on top.
  for (const op of d.ops) if (op[0][0] === 'fighters' && op[0][1] === '#' + R.id) apply(R, [[['head', ...op[0].slice(2)], ...clone(op.slice(1))]]);
  const ack = d.acks ? d.acks[R.id] : undefined;
  if (ack !== undefined) { R.ack = ack; while (R.hist.length && R.hist[0].s <= ack) R.before = R.hist.shift().i; }
  if (!R.head.alive) { R.hist.length = 0; R.S.alive = false; return; }
  const S0 = R.S, x0 = S0.x + R.ex, y0 = S0.y + R.ey, was = S0.alive;
  const S = R.S = clone(R.head); R.w.fighters[0] = S; R.w.time = d.tick / 60;
  R.lx = S.x; R.ly = S.y; R.fresh = R.before;
  for (const h of R.hist) step(R, h.i);
  R.w.events.length = 0; R.w.projectiles.length = 0;          // (seen and heard the first time round)
  R.ex = x0 - S.x; R.ey = y0 - S.y;
  if (!was || Math.hypot(R.ex, R.ey) > SNAP) R.ex = R.ey = 0;
  own(R);
}
// One tick of your buttons on your own copy, with the same shove from anyone you're standing against as the server's.
function step(R, i) {
  const S = R.S, w = R.w, x = S.x, y = S.y;
  R.lx = x; R.ly = y; w.phase = R.m.phase; w.time += 1 / 60;
  guessTick(w, S, i, 1 / 60, R.fresh); R.fresh = null;
  if (S.rollT <= 0) for (const g of R.m.fighters) {
    if (g === R.me || !g.alive || g.rollT > 0) continue;
    const dx = S.x - g.px, dy = S.y - g.py, min = S.r + g.r, d = Math.hypot(dx, dy);
    const k = S.mech ? (g.mech ? 0.5 : 0) : g.mech ? 1 : 0.5;   // (nobody shoves a Golem: match.js)
    if (d > 0.01 && d < min) moveCircle(w.map, S, (dx / d) * (min - d) * k, (dy / d) * (min - d) * k, S.r, legs(S));
  }
  if (S.rollT <= 0) for (const g of R.m.golems) {            // (one nobody is in doesn't budge)
    const dx = S.x - g.x, dy = S.y - g.y, min = S.r + g.r, d = Math.hypot(dx, dy);
    if (d > 0.01 && d < min) moveCircle(w.map, S, (dx / d) * (min - d), (dy / d) * (min - d), S.r, legs(S));
  }
  S.moving = Math.hypot(S.x - x, S.y - y) > 0.2;
}
// Your fighter as the rest of the game sees it: the server's word, with your own moves on top.
function own(R) {
  if (!R.me.alive || !R.head.alive) return;
  for (const k of MINE) R.me[k] = R.S[k];
  R.me.x = R.S.x; R.me.y = R.S.y;
}

// ---- one tick (60 a second): your buttons ----
// Every other tick they're read (read()) and sent for two ticks; both are played here straight away.
export function press(R, read, send) {
  if (!R.turn || !R.turn.length) {
    const i = read(); R.seq += 2; i.v = Math.round(R.T === null ? R.t1 : R.T);   // (v: the moment everybody else is shown at: combat.js, sawAt)
    send({ t: 'in', i, s: R.seq, n: 2 });
    R.turn = ticksOf(i, R.seq, 2);
  }
  const t = R.turn.shift();
  if (!R.me.alive || !R.head.alive || t.s <= R.ack) return;
  R.stuck = R.hist.length >= GUESS_MAX ? R.stuck + 1 : 0;
  if (R.stuck) return;
  R.hist.push(t);
  R.w.events.length = 0;
  step(R, t.i);
  own(R);
  for (const e of R.w.events.slice()) if (OWN.has(e.type)) { R.heard.push({ type: e.type, T: R.w.time }); R.say(e); }
  // an arrow, jar or fireball you let go: yours is drawn until the server's shows up
  for (const p of R.w.projectiles) R.ghosts.push({ ...p, id: 'g' + R.seq, px: p.x, py: p.y, t: 0, done: false });
  R.w.projectiles.length = 0;
}
// Paused: stand still.
export function rest(R, send) { R.seq += 2; R.turn = null; send({ t: 'in', i: { mx: 0, my: 0, atk: false, use: false, sprint: false }, s: R.seq, n: 2 }); }

// ---- the match moves on to the next update ----
// now: the moment everybody is shown at. What happened longer before it than LATE was missed (the internet was gone, or the page was in the background): say is told, so it changes what it changes, but
// isn't played as if it happened now. (After 3 s of nothing up to 38 swings, bursts and falling trees went off in one picture, some 2.4 s old, where nobody was any more: Connor, 30 Dec, "random effects appearing".)
const LATE = 20;
function play(R, d, now = R.T) {
  const m = R.m, late = now !== null && now - d.tick > LATE;
  swap(R, R.me, R.raw);                                        // (updates change the server's copy, never yours)
  apply(m, d.ops); applyGrids(m, d.g);
  R.raw = m.fighters.find(f => f.id === R.id) || R.raw;
  const was = R.me.alive;
  Object.assign(R.me, strip(R.raw));
  own(R);
  if (R.me.alive && !was) { R.ex = R.ey = 0; R.lx = R.me.x; R.ly = R.me.y; }
  swap(R, R.raw, R.me);
  for (const f of m.fighters) {
    const k = R.at.get(f.id);
    if (!k) { R.at.set(f.id, seen(f)); if (!f.prev) f.prev = {}; continue; }
    k.ax = k.bx; k.ay = k.by; k.bx = f.x; k.by = f.y;
    if (Math.hypot(k.bx - k.ax, k.by - k.ay) > 40) { k.ax = k.bx; k.ay = k.by; k.ex = k.ey = 0; k.jump = true; }   // (came back somewhere else)
  }
  R.t0 = R.t1; R.t1 = d.tick;
  for (const [id] of R.shots) if (!m.projectiles.some(p => p.id === id)) R.shots.delete(id);
  for (const p of m.projectiles) if (!R.shots.has(p.id)) {
    const k = { from: d.tick, ex: 0, ey: 0, hide: false };
    const g = p.owner === R.id && (!p.high || p.kind === 'mortar') ? R.ghosts.find(o => o.kind === p.kind) : null;
    if (g) { R.ghosts.splice(R.ghosts.indexOf(g), 1); k.ex = g.x - p.x; k.ey = g.y - p.y; k.el = g.life - p.life; k.hide = g.done; }
    R.shots.set(p.id, k);
  }
  m.events = d.ev || [];
  R.heard = R.heard.filter(h => R.w.time - h.T < 2);
  for (const e of m.events) {
    if (e.id === R.id && OWN.has(e.type)) { const i = R.heard.findIndex(h => h.type === e.type); if (i >= 0) { R.heard.splice(i, 1); continue; } }
    R.say(e, late);
  }
}
// Where someone is at tick T, going by the last two updates.
function along(R, k, f, T, out) {
  const n = Math.max(1, R.t1 - R.t0);
  if (T <= R.t1) { const a = Math.max(0, (T - R.t0) / n); out.x = k.ax + (k.bx - k.ax) * a; out.y = k.ay + (k.by - k.ay) * a; return; }
  out.x = k.bx; out.y = k.by;
  const more = glide(T - R.t1), vx = (k.bx - k.ax) / n, vy = (k.by - k.ay) / n;
  if (f.alive && (vx || vy)) moveCircle(R.m.map, out, vx * more, vy * more, f.r, legs(f));   // (carrying on, but not through walls)
}

// ---- every frame: where everyone is on screen ----
// They're drawn at px, py (the drawing's "between two ticks" is 0 online). part: how far into the current tick (0 to 1).
const P0 = { x: 0, y: 0 }, P1 = { x: 0, y: 0 };
export function show(R, now, dt, part) {
  const m = R.m;
  if (R.base !== null) {
    const want = now * 60 - R.base - R.delay;
    const leap = R.T === null || Math.abs(want - R.T) > 30;
    if (leap) R.T = want;
    else R.T += dt * 60 + Math.max(-dt * 9, Math.min(dt * 9, want - (R.T + dt * 60)));   // (catching up or falling back, gently)
    R.shown += dt; if (!R.q.length && R.T > R.t1 + 2) R.guessed += dt;
    const last = R.t1;
    if (R.q.length && R.T > last) {
      const was = new Map();
      for (const f of m.fighters) { const k = R.at.get(f.id); if (k && f !== R.me) { if (leap) { P0.x = f.px; P0.y = f.py; } else along(R, k, f, R.T, P0); was.set(f.id, { x: P0.x, y: P0.y }); } }
      while (R.q.length && R.T > R.t1) play(R, R.q.shift());
      for (const f of m.fighters) {
        const k = R.at.get(f.id), o = was.get(f.id); if (!k || !o) continue;
        if (k.jump) { k.jump = false; continue; }
        along(R, k, f, R.T, P1); k.ex += o.x - P1.x; k.ey += o.y - P1.y;
        if (Math.hypot(k.ex, k.ey) > SNAP) k.ex = k.ey = 0;
      }
    }
  }
  const T = R.T === null ? R.t1 : R.T, ease = Math.exp(-dt * 11);
  if (R.t0 === undefined) R.t0 = R.t1 - EVERY;
  for (const f of m.fighters) {
    if (f === R.me) continue;
    const k = R.at.get(f.id); if (!k) { f.px = f.x; f.py = f.y; continue; }
    along(R, k, f, T, P0); k.ex *= ease; k.ey *= ease;
    f.px = P0.x + k.ex; f.py = P0.y + k.ey;
  }
  // you
  R.ex *= ease; R.ey *= ease;
  if (R.me.alive && R.head.alive) { R.me.px = R.lx + (R.S.x - R.lx) * part + R.ex; R.me.py = R.ly + (R.S.y - R.ly) * part + R.ey; }
  else { R.me.px = R.me.x; R.me.py = R.me.y; }
  // arrows, jars and fireballs fly straight
  const slow = Math.exp(-dt * 4);
  for (const p of m.projectiles) {
    const k = R.shots.get(p.id); if (!k) { p.px = p.x; p.py = p.y; continue; }
    const t = Math.max(k.from === R.t1 ? 0 : -EVERY, Math.min(CARRY, T - R.t1)) / 60;
    k.ex *= slow; k.ey *= slow;
    p.px = p.x + p.vx * t + k.ex; p.py = p.y + p.vy * t + k.ey; p.hide = k.hide;
    if (p.kind === 'mortar') { k.el = (k.el || 0) * slow; p.left = Math.max(0, p.life - t + k.el); }   // (left: how long it still has to go, as drawn: yours was already on its way)
  }
  for (const g of R.ghosts) {
    g.t += dt; g.life -= dt;
    if (g.done) continue;
    const nx = g.x + g.vx * dt, ny = g.y + g.vy * dt;
    if (g.life <= 0 || (g.kind !== 'jar' && g.kind !== 'mortar' && firstBlock(m.map, g.x, g.y, nx, ny, g.team))) { g.done = true; continue; }
    g.px = g.x = nx; g.py = g.y = ny;
  }
  R.ghosts = R.ghosts.filter(g => g.t < 1.5);
}
// Seconds between something happening on screen and your answer to it reaching the server (auto-aim leads by this).
export const viewLag = (R, ping) => Math.min(0.35, ping / 1000 + R.delay / 60);
