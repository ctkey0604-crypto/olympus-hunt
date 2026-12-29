// Online play on bad connections, without a browser: the server's side (net.js, match.js) and a player's side
// (client/netplay.js) with a made-up connection between them, always the same for the same numbers. Checks that
//   - your own fighter does what you press at once, and the server agrees (nothing pulls you back);
//   - everyone else moves smoothly: few stops, no jumps;
//   - nobody plays faster than the clock, and old buttons don't pile up after a long gap;
//   - an arrow you let go is on your screen at once, and becomes the server's.
//   node test/lag_check.mjs          (about 15 s)
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { syncCopy, diff, keyframe, fromKeyframe, gridEdits, newLine, pushInput, takeInputs, lastInput } from '../src/shared/net.js';
import { addPiece, removePiece, pieceAt } from '../src/shared/build.js';
import { callMech, raiseMech } from '../src/shared/mech.js';
import { newPlay, arrive, press, show } from '../src/client/netplay.js';

let problems = 0;
const fail = s => { problems++; console.log('  PROBLEM:', s); };
const WAYS = {
  good: { rtt: 40, jitter: 4 },
  ok: { rtt: 90, jitter: 30 },
  bad: { rtt: 130, jitter: 60, stall: 220, every: 3000 },
  awful: { rtt: 180, jitter: 90, stall: 700, every: 5000 },
  mech: { rtt: 90, jitter: 30, mech: true },                      // the ok connection, driving a Golem
  mortar: { rtt: 130, jitter: 60, mortar: 5300 },                 // at a mortar: got on, fired every 5.3 s at a spot, and walked off at the end
  spell: { rtt: 130, jitter: 60, spell: 2600 },                   // walking about, a Fireball every 2.6 s
  mace: { rtt: 130, jitter: 60, mace: 2600 },                     // walking about, a mace charged for 0.1 to 1.8 s and let go, every 2.6 s
  climb: { rtt: 130, jitter: 60, mech: true, climb: 8000 },       // pushing against your own empty Golem from all sides, then climbing in
  lossy: { rtt: 60, jitter: 10, loss: 0.03 },                     // crowded Wi-Fi: 3 in 100 get lost, and all behind them wait until they've been sent again
  spare: { rtt: 60, jitter: 10, loss: 0.03, two: true },          // the same, with the second line (online.js, spareLine)
  away: { rtt: 60, jitter: 10, away: [15000, 23000] },            // another tab for 8 s, then back
};
function run(name, W, secs = 40, seed = 11) {
  let r = 1234 + seed; const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const pipe = () => { let last = 0; const q = []; return { put(t, o) { let at = Math.max(t, stuck(t)) + W.rtt / 2 + -Math.log(1 - R() * 0.98) * W.jitter / 2; if (W.loss && R() < W.loss) at += 200 + W.rtt; last = Math.max(last, at); q.push({ at: last, o: JSON.stringify(o) }); }, get(t) { const out = []; while (q.length && q[0].at <= t) out.push(JSON.parse(q.shift().o)); return out; } }; };
  const stops = []; if (W.stall) for (let t = 9000; t < 1e6; t += W.every * (0.6 + R())) stops.push([t, t + W.stall * (0.6 + 0.8 * R())]);
  const stuck = t => { const s = stops.find(([a, b]) => t >= a && t < b); return s ? s[1] : 0; };
  // the server
  const m = createMatch({ seed, cfg: makeConfig({ teamSize: 6 }), people: [{ name: 'Ann' }] }), me = m.fighters.find(f => f.ctrl === 'human');
  for (let i = 0; i < 60 * 7; i++) stepMatch(m, botInputs(m, {}));      // (past the countdown)
  me.weapons[0] = { w: 'sword', r: 0 }; me.weapons[1] = { w: 'bow', r: 0 };
  if (W.mortar) { const T = m.map.tile, tx = Math.round(me.x / T) - 1, ty = Math.floor((me.y - 20) / T) - 1; for (let y = ty; y < ty + 2; y++) for (let x = tx; x < tx + 2; x++) { const o = pieceAt(m, x, y); if (o) removePiece(m, o); m.map.tiles[y * m.map.n + x] = 0; } addPiece(m, tx, ty, 'mortar', me.team, 1, me.id); }
  const golem = W.climb ? raiseMech(m, me, me.x + 26, me.y) : null; if (W.mech && !golem) callMech(m, me, me.x, me.y);
  const L = newLine(); let sent = syncCopy(m), seen = {}, ev = []; gridEdits(m, seen);
  const down = pipe(), up = pipe(), down2 = W.two ? pipe() : null, up2 = W.two ? pipe() : null, bundle = [], t0 = m.tick; let lastTick = m.tick;
  const copy = fromKeyframe(JSON.parse(JSON.stringify(keyframe(m)))), heard = [];
  const G = newPlay(copy, copy.fighters.find(f => f.id === me.id), e => heard.push(e));
  const out = { back: 0, worst: 0, steps: 0, stop: 0, seenMove: 0, jump: 0, jumpMax: 0, roll: [], swing: [], ran: 0, fix: [], shots: 0, shotGap: [], late: 0 };
  const prev = new Map(); let plan = { mx: 0, my: 0 }, planT = 0, tap = null, clientTicks = 0, lastAt = 0, asked = null, shotT = 0;
  const server = Math.round(secs * 60);
  let done = 0, frame = 0;
  for (let t = 0; t < secs * 1000; t += 1000 / 60, frame++) {
    // server: every 50 ms, three ticks
    for (const msg of up.get(t)) pushInput(L, msg); if (up2) for (const msg of up2.get(t)) for (const i of msg.a) pushInput(L, i);
    while (done < Math.floor(t / 50) * 3) {
      const inp = botInputs(m, {});
      const given = me.alive ? takeInputs(L) : { spawn: 0, ...(lastInput(L) && {}) };
      if (Array.isArray(given)) out.ran += given.length;
      me.hp = me.maxHp; if (me.mech) me.mech.hp = me.mech.max; if (golem) golem.mech.hp = golem.mech.max;                                             // (never falls: this is about moving)
      if (W.spell && !me.act) me.spell = 'fireball'; if (W.mace) { me.weapons[0] = { w: 'mace', r: 0 }; me.slot = 0; }
      inp[me.id] = given; stepMatch(m, inp); if (W.mace) { const a = me.act; if (a && a.struck && a !== out.sAct) { out.sAct = a; (out.sCh = out.sCh || []).push(a.ch || 0); } } if (W.spell) for (const e of m.events) if (e.type === 'cast' && e.id === me.id) out.cast = (out.cast || 0) + 1; ev.push(...m.events.map(e => ({ ...e }))); done++;
      if (done % 3 === 0) { const cur = syncCopy(m); const upd = { t: 'd', ops: diff(sent, cur), g: gridEdits(m, seen), ev, tick: m.tick, p: lastTick, acks: L.seq === undefined ? {} : { [me.id]: L.seq } }; lastTick = m.tick; down.put(t, upd); if (down2) down2.put(t, upd); sent = cur; ev = []; }
    }
    const off = W.away && t >= W.away[0] && t < W.away[1];          // (nothing is drawn or pressed; updates still arrive)
    // the player: a random walk with rolls, swings, and an arrow now and then
    const now = t / 1000 + 5;
    for (const d of down2 ? [...down.get(t), ...down2.get(t)] : down.get(t)) { const x = G.S.x + G.ex, y = G.S.y + G.ey; arrive(G, d, now); if (t > 3000 && !(W.away && t >= W.away[0] && t < W.away[1] + 500)) out.fix.push(Math.hypot(G.S.x - x, G.S.y - y)); }
    if (off) { if (G.q.length > 41) fail('updates pile up while the page is in the background'); prev.clear(); planT = t; tap = asked = null; continue; }
    if (W.away && t >= W.away[1] && t < W.away[1] + 1000) prev.clear();
    if (t > planT) { const a = R() * 7; plan = { mx: Math.cos(a), my: Math.sin(a), aim: a, sprint: R() < 0.3 }; planT = t + 300 + R() * 900; const k = R(); tap = k < 0.25 ? 'roll' : k < 0.55 ? 'atk' : k < 0.62 && G.me.slot === 0 ? 'swap' : null; if (G.me.slot === 1 && k > 0.7) { shotT = t + 900; } else if (G.me.slot === 1 && k > 0.62) tap = 'swap'; }
    if (golem && !out.in) {                                 // round and round it, always leaning on it; then use
      if (t < 3000 + W.climb) { const a = Math.atan2(golem.y - G.me.y, golem.x - G.me.x) + Math.sin(t / 700) * 0.9; plan = { mx: Math.cos(a), my: Math.sin(a), aim: a }; tap = null; planT = t; const d = Math.hypot(G.me.x - golem.x, G.me.y - golem.y); if (t > 1500 && d < golem.r + G.me.r - 2) out.through = Math.max(out.through || 0, golem.r + G.me.r - d); }
      else { plan = { mx: 0, my: 0, aim: 0 }; planT = t + 50; if (!out.asked) { tap = 'use'; out.asked = t; } if (G.me.mech) { out.in = t - out.asked; if (copy.golems.length || Math.hypot(G.me.x - golem.x, G.me.y - golem.y) > 6) fail('in it, but it still stands there, or you are somewhere else'); } }
    }
    if (W.mortar) {                                         // your shell: up at once, never back or gone a while, down on the spot when the server says so
      const M = out.mort || (out.mort = { n: 0, at: -1e9, up: [], back: 0, gone: 0, off: 0, late: [], land: 0, to: null });
      const at = G.me.act && G.me.act.type === 'man' ? G.me.act : null, end = t > secs * 1000 - 3000;
      if (!end) { plan = { mx: 0, my: 0, aim: 0 }; planT = t + 60; shotT = 0; tap = !at && t > 3200 && t - (M.ask || 0) > 700 ? 'use' : null; if (tap) { M.ask = t; M.on = (M.on || 0) + 1; } }
      else if (!M.off0) { M.off0 = t; M.x0 = G.me.x; plan = { mx: 1, my: 0.6, aim: 0 }; planT = t + 3000; tap = null; M.was = !!at; } else { tap = null; shotT = 0; if (at) M.stuck = Math.max(M.stuck || 0, t - M.off0); else if (M.was) M.was = false; }
      if (!end && at && t - M.at > W.mortar && t < secs * 1000 - 5000 && G.me.alive) { const a = R() * 7, d = 60 + R() * 150; M.to = { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d }; M.go = true; M.at = t; tap = null; }
      const mine = [...G.ghosts, ...copy.projectiles].filter(p => p.kind === 'mortar' && (p.owner === me.id || String(p.id)[0] === 'g') && !p.hide && !p.done), s = mine[0];
      if (mine.length > 1) fail('one shell, shown twice');
      if (t - M.at < 2500 && !M.go) { if (s) { const left = s.left !== undefined ? s.left : s.life; if (!M.seen) { M.seen = t; M.n++; M.up.push(t - M.at); } else if (left > M.left + 0.004) M.back = Math.max(M.back, left - M.left); if (M.lost && !M.landed) M.gone = Math.max(M.gone, t - M.lost); M.lost = 0; M.left = left; M.off = Math.max(M.off, Math.hypot(s.tx - M.to.x, s.ty - M.to.y)); } else if (M.seen && !M.lost) M.lost = t; }
      for (; M.h < heard.length; M.h++) if (heard[M.h].type === 'mortar' && M.seen && !M.landed && Math.hypot(heard[M.h].x - M.to.x, heard[M.h].y - M.to.y) < 12) { M.landed = true; M.land++; M.late.push(t - M.at); M.end = Math.max(M.end || 0, M.left); }
      if (M.h === undefined) M.h = heard.length; if (M.go) { M.seen = 0; M.lost = 0; M.landed = false; M.left = 9; }
    }
    if (W.spell) {
      const Q = out.sp || (out.sp = { at: 3000, asked: 0, heard: 0, wait: [], aim: 0 });
      shotT = 0; if (tap === 'roll' || tap === 'swap' || tap === 'atk') tap = null;
      if (t > Q.at + W.spell && t < secs * 1000 - 3000 && G.me.alive && G.me.spell && !G.me.act && G.me.rollT <= 0) { Q.at = t; Q.asked++; tap = 'cast'; }
      const mine = [...G.ghosts, ...copy.projectiles].filter(p => p.kind === 'fireball' && !p.s0 && (p.owner === me.id || String(p.id)[0] === 'g') && !p.hide && !p.done); if (mine.length > 1) Q.twice = (Q.twice || 0) + 1;
    }
    if (W.mace) {
      const Q = out.mc || (out.mc = { at: 3000, till: 0, n: 0, ch: [], land: [], back: 0, last: 0, act: null });
      shotT = 0; tap = null; if (t > Q.at + W.mace && t < secs * 1000 - 3500 && G.me.alive && G.me.weapons[0] && G.me.weapons[0].w === 'mace' && !G.me.act && G.me.rollT <= 0 && G.me.cd <= 0) { Q.at = t; Q.till = t + 100 + R() * 1700; Q.n++; Q.wait = true; }
      const a = G.me.act; if (Q.wait && a && a.type === 'swing') { if ((a.ch || 0) < Q.last - 0.02) Q.back++; Q.last = a.ch || 0; if (a.struck) { Q.wait = false; Q.ch.push(a.ch || 0); Q.land.push(t - Math.max(Q.at + 300, Math.min(Q.till, Q.at + 1700))); Q.last = 0; } } else if (Q.wait && t - Q.at > 500) { Q.gone = (Q.gone || 0) + 1; Q.wait = false; Q.last = 0; }
    }
    const before = heard.length;
    press(G, () => { const b = { atk: false, roll: false, swap: false, use: false, ...plan }; if (W.mortar && out.mort && out.mort.go) { out.mort.go = false; b.cast = true; b.to = out.mort.to; return b; } if (W.mace && out.mc && t < out.mc.till) { b.atk = true; return b; } if (t < shotT) { b.atk = true; b.sprint = false; } else if (tap) { b[tap] = true; if (tap !== 'atk' || !asked) asked = { tap, t, ok: G.me.rollT <= 0 && !G.me.act && G.me.cd <= 0 && G.me.rollCd <= -0.04 && G.me.stamina > 5 && !G.me.exhausted && G.me.slot === 0 }; tap = null; } return b; }, o => { up.put(t, o); if (up2 && o.t === 'in') { bundle.push(o); if (bundle.length >= 3) up2.put(t, { a: bundle.splice(0) }); } });
    for (const e of heard.slice(before)) { if (e.id === me.id && asked && asked.ok && ((e.type === 'roll' && asked.tap === 'roll') || (e.type === 'swing' && asked.tap === 'atk'))) { out[e.type === 'roll' ? 'roll' : 'swing'].push(t - asked.t); asked = null; } if (e.type === 'shoot' && e.id === me.id) { out.shots++; if (!G.ghosts.length) fail('an arrow of yours should be on screen at once'); } }
    if (W.spell) for (const e of heard.slice(before)) if (e.type === 'cast' && e.id === me.id) out.sp.wait.push(t - out.sp.at);
    if (asked && t - asked.t > 700) asked = null;
    show(G, now, 1 / 60, 1);
    if (t < 3000) continue;
    for (const f of copy.fighters) {
      if (!f.alive) { prev.delete(f.id); continue; }
      const p = prev.get(f.id), d = p ? Math.hypot(f.px - p.x, f.py - p.y) : 0;
      const rolling = f.rollT > 0 || (p && p.roll > 0);
      if (p && f === G.me) { out.steps++; if (!rolling && d > 4.5) { out.back++; out.worst = Math.max(out.worst, d); } }
      else if (p) {
        p.v = p.v * 0.9 + d * 0.1;
        if (p.v > 0.6) { out.seenMove++; if (d < 0.05) p.still++; else { if (p.still >= 4) out.stop++; p.still = 0; } }
        if (!rolling && d > 6 && Math.abs(f.vx) + Math.abs(f.vy) < 1) { out.jump++; out.jumpMax = Math.max(out.jumpMax, d); }
      }
      prev.set(f.id, { x: f.px, y: f.py, v: p ? p.v : 0, still: p ? p.still : 0, roll: f.rollT > 0 ? 8 : Math.max(0, (p ? p.roll || 0 : 0) - 1) });
    }
  }
  const q = (a, p) => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * p)] : NaN);
  const big = out.fix.filter(v => v > 3).length / out.fix.length * 100, min = secs / 60;
  console.log(`${name.padEnd(6)} delay ${(G.delay * 16.7).toFixed(0)} ms · you: corrections p95 ${q(out.fix, 0.95).toFixed(2)} px, over 3 px ${big.toFixed(1)}%, worst ${q(out.fix, 1).toFixed(0)}, sudden steps ${out.back} · roll after ${q(out.roll, 0.5).toFixed(0)} ms (${out.roll.length}), swing after ${q(out.swing, 0.5).toFixed(0)} ms (${out.swing.length}), arrows ${out.shots} · others: stops ${(out.stop / min / copy.fighters.length).toFixed(1)} a minute each, jumps ${out.jump} (most ${out.jumpMax.toFixed(0)} px) · waiting buttons ${L.q.length}, played ${(out.ran / server * 100).toFixed(1)}% of the clock`);
  if (W.spell) { const Q = out.sp; let n = 0; for (const e of heard) if (e.type === 'cast' && e.id === me.id) n++; console.log(`       Fireballs: pressed ${Q.asked}, the server let go ${out.cast}, seen leaving ${n}, ${q(Q.wait, 0.5).toFixed(0)} ms after the press (it gathers for 260) · two at once on screen in ${Q.twice || 0} frames`); if (n !== out.cast || out.cast < Q.asked - 1 || Q.twice) fail('every Fireball should leave once, and show once'); }
  if (W.mace) { const Q = out.mc, S = out.sCh || [], off = Q.ch.map((c, i) => Math.abs(c - (S[i] ?? 9)) * 1000); console.log(`       mace: held ${Q.n} times, landed ${Q.ch.length} here and ${S.length} on the server · charge of ${(Math.min(...Q.ch) * 1000).toFixed(0)} to ${(Math.max(...Q.ch) * 1000).toFixed(0)} ms, apart by ${q(off, 0.5).toFixed(0)} (worst ${q(off, 1).toFixed(0)}) · lands ${q(Q.land, 0.5).toFixed(0)} ms after letting go (worst ${q(Q.land, 1).toFixed(0)}) · charge jumped back ${Q.back} times, swing lost ${Q.gone || 0}`);
    if (Q.n < 8 || Q.ch.length !== Q.n || S.length !== Q.n || Q.gone) fail('every held mace should swing once, here and on the server'); if (q(off, 1) > 60) fail('the server should give it the charge you saw'); if (q(Q.land, 0.5) > 160 || Q.back) fail('it should come down as you let go, and never lose charge while you hold'); return { ...out, big, stops: out.stop / min / copy.fighters.length, p95: q(out.fix, 0.95) }; }
  if (W.mortar) { const M = out.mort; console.log(`       got on ${M.on} time(s) · walking gets you off after ${(M.stuck || 0).toFixed(0)} ms, ${Math.abs(G.me.x - M.x0).toFixed(0)} px away 3 s later`); if (!M.on || M.on > 4) fail('one press should get you on'); const wall = [[1, 0], [1, 1], [1, -1]].some(([ox, oy]) => pieceAt(G.m || m, Math.floor((G.me.x + ox * 8) / 16), Math.floor((G.me.y + oy * 8) / 16)));   // (its team may have built across the way since: then it only has to be clear of the mortar)
    if (M.stuck > 60 || Math.abs(G.me.x - M.x0) < (wall ? 20 : 60)) fail('walking should get you off at once'); }
  else if (W.spell) return { ...out, big, stops: out.stop / min / copy.fighters.length, p95: q(out.fix, 0.95) };
  else if (W.loss ? false : W.mech ? !me.mech || out.swing.length < 3 || out.roll.length : out.roll.length < 3 || out.swing.length < 3 || !out.shots) fail('the test should roll, swing and shoot');
  if (W.climb) { console.log(`       in it ${(out.in || NaN).toFixed(0)} ms after pressing, at worst ${(out.through || 0).toFixed(1)} px into it before`); if (!(out.in < 450)) fail('you should be in it a moment after pressing'); if (out.through > 4) fail('nobody walks into it'); }
  if (W.mortar) {
    const M = out.mort; console.log(`       ${M.n} shells: up after ${q(M.up, 0.5).toFixed(0)} ms (worst ${q(M.up, 1).toFixed(0)}) · at most ${M.off.toFixed(1)} px from the spot · goes back by at most ${(M.back * 1000).toFixed(0)} ms · out of sight for ${M.gone.toFixed(0)} ms · ${M.land} landed, after ${(q(M.late, 0.5) / 1000).toFixed(2)} s, with ${((M.end || 0) * 1000).toFixed(0)} ms still to go`);
    if (M.n < 6 || M.land < M.n - 1) fail('every shell should go up and come down'); if (q(M.up, 1) > 60) fail('your shell should go up at once'); if (M.off > 8) fail('it should come down where you aimed'); if (M.back > 0.05 || M.gone > 40 || M.end > 0.12) fail('your shell should fly on evenly when the server’s takes over');
  }
  if (W.mortar) { return { ...out, big, stops: out.stop / min / copy.fighters.length, p95: q(out.fix, 0.95) }; }
  if (q(out.roll, 0.5) > 40) fail('a roll should start at once');
  if (q(out.swing, 0.5) > (W.mech ? 700 : 260)) fail('a swing should start at once');   // (counted when it lands: a Golem's windup is 550 ms)
  if (out.ran > server + 30) fail('nobody should play faster than the clock');
  if (L.q.length > 12) fail('old buttons pile up');
  return { ...out, big, stops: out.stop / min / copy.fighters.length, p95: q(out.fix, 0.95) };
}
const pick = process.argv[2];
for (const [n, W] of Object.entries(WAYS)) {
  if (pick && pick !== n) continue;
  const o = run(n, W, n === 'mortar' ? 50 : 40);
  const lim = { good: [2, 0, 1], ok: [4, 0, 2], mech: [4, 0, 2], climb: [4, 0, 4], mortar: [9, 4, 8], spell: [9, 4, 8], mace: [9, 4, 8], bad: [8, 4, 8], awful: [25, 60, 3], lossy: [9, 6, 3], spare: [3, 1, 1], away: [4, 0, 2] }[n];
  if (o.big > lim[0]) fail(`${n}: your fighter is corrected too often`);
  if (o.jump > lim[1]) fail(`${n}: other people jump`);
  if (o.stops > lim[2]) fail(`${n}: other people keep stopping`);
}
console.log(problems ? problems + ' problem(s)' : 'Smooth on good and bad connections');
process.exit(problems ? 1 : 0);
