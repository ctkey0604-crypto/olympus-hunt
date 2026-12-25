// TEAMMATES IN A PUSH (shared/follow.js: who comes; push() in shared/bots.js: what they do). A stand-in player with a sword and 100 health
// goes for an enemy fort 4.5 minutes in, falls, comes back and goes again, for 90 s. Checked over many matches at once, because one match
// says nothing (the old check looked at four and was a coin flip): teammates come, at different moments; the builder stays home; they do
// real damage to that fort, more than the player does; and in Duos the one teammate there is comes too.
//   node test/follow_check.mjs [matches]      (24 matches, about a minute on 4 cores)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { findPath } from '../src/shared/path.js';
import { nearestOpen } from '../src/shared/physics.js';

// The stand-in: to the nearest piece of their fort, hitting whoever is right on them first.
function player(m, me, target) {
  const TS = m.map.tile, fo = m.map.forts[target]; let wall = null, path = null, pi = 0, pt = 0, t = 0;
  return () => {
    t++; if (!me.alive) return { aim: me.aim }; if (!me.weapons[0]) me.weapons[0] = { w: 'sword', r: 0 }; me.slot = 0;
    if (!wall || m.builds[wall.ty * m.map.n + wall.tx] !== wall || t % 240 === 0) { wall = null; pt = 0; let bd = 1e9; for (const p of Object.values(m.builds)) if (p.team === target && Math.hypot(p.tx - fo.tx, p.ty - fo.ty) < 9) { const d = Math.hypot((p.tx + 0.5) * TS - me.x, (p.ty + 0.5) * TS - me.y) + (p.kind === 'stone' ? 40 : 0); if (d < bd) { bd = d; wall = p; } } }
    if (!wall) return { aim: me.aim };
    const x = (wall.tx + 0.5) * TS, y = (wall.ty + 0.5) * TS, d = Math.hypot(x - me.x, y - me.y), foe = m.fighters.find(g => g.alive && g.team !== me.team && Math.hypot(g.x - me.x, g.y - me.y) < 34);
    if (foe || d < 27) return { aim: Math.atan2((foe ? foe.y : y + 4) - me.y, (foe ? foe.x : x) - me.x), mx: 0, my: 0, atk: t % 30 < 4 };
    if (--pt <= 0) { const a = Math.atan2(me.y - y, me.x - x), o = nearestOpen(m.map, x + Math.cos(a) * 14, y + Math.sin(a) * 14, me.team); path = findPath(m.map, me.x, me.y, o.x, o.y, me.r, me.team); pi = 0; pt = 90; }
    let to = { x, y }; if (path) { while (pi < path.length - 1 && Math.hypot(path[pi].x - me.x, path[pi].y - me.y) < 8) pi++; to = path[pi] || to; }
    const a = Math.atan2(to.y - me.y, to.x - me.x); return { aim: a, mx: Math.cos(a), my: Math.sin(a), sprint: d > 200 };
  };
}
function run({ seed, teamSize }) {
  const m = createMatch({ seed, cfg: makeConfig({ teamSize, kills: 400 }), people: [{ name: 'Player' }] }), me = m.fighters.find(f => f.ctrl === 'human');
  const tick = I => { const all = botInputs(m, {}); all[me.id] = I || {}; stepMatch(m, all); };
  me.hp = me.maxHp = 1e6; while (m.phase !== 'live' || m.time - m.liveT < m.cfg.match.safeTime + 150) tick();
  me.hp = me.maxHp = 100; const target = m.fighters.find(f => f.team !== me.team).team, fo = m.map.forts[target], home = m.map.forts[me.team], a = Math.atan2(home.y - fo.y, home.x - fo.x), go = player(m, me, target);
  me.x = me.px = fo.x + Math.cos(a) * 144; me.y = me.py = fo.y + Math.sin(a) * 144;
  const R = { seed, dmg: 0, mine: 0, broke: 0, out: 0, builder: 0, camp: 0, came: [] }, seen = new Set(), had = new Set(Object.values(m.builds).map(b => b.id));
  for (let t = 0; t < 90 * 60; t++) {
    tick(go());
    for (const e of m.events) {
      if (e.type === 'pieceHit' && e.team === target) { const q = m.fighters.find(f => f.id === e.by); if (q === me) R.mine += e.amount; else if (q && q.team === me.team) R.dmg += e.amount; }
      if (e.type === 'pieceBreak' && e.team === target && e.byTeam === me.team && e.by !== me.id) R.broke++;
      if (e.type === 'hearthDown' && e.team === target && e.byTeam === me.team) R.out = 1;
      if (e.type === 'built' || e.type === 'build') for (const b of Object.values(m.builds)) if (b.team === me.team && b.kind === 'outpost' && !had.has(b.id) && Math.hypot((b.tx + 1) * 16 - fo.x, (b.ty + 1) * 16 - fo.y) < 330) { had.add(b.id); R.camp = 1; }
    }
    if (t % 6 === 0) for (const g of m.fighters) if (g.team === me.team && g !== me && g.alive && !seen.has(g.id) && Math.hypot(g.x - fo.x, g.y - fo.y) < 200) { seen.add(g.id); R.came.push(t / 60); if (g.bot.role === 'builder') R.builder++; }
  }
  return R;
}
if (!isMainThread) { parentPort.on('message', j => parentPort.postMessage(run(j))); }
else {
  const N = Math.max(4, +process.argv[2] || 24), jobs = [...Array.from({ length: N }, (_, i) => ({ seed: 11 * (i + 1), teamSize: 6 })), ...Array.from({ length: 6 }, (_, i) => ({ seed: 11 * (i + 1), teamSize: 2 }))], out = []; let next = 0, problems = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () => new Promise((done, bad) => { const w = new Worker(new URL(import.meta.url)); const give = () => { if (next >= jobs.length) { w.terminate(); done(); return; } const id = next++; w.once('message', r => { out[id] = r; give(); }); w.postMessage(jobs[id]); }; w.on('error', bad); give(); })));
  const check = (ok, s) => { console.log((ok ? 'ok       ' : 'PROBLEM: ') + s); if (!ok) problems++; }, six = out.slice(0, N), duo = out.slice(N), avg = (L, f) => L.reduce((a, r) => a + f(r), 0) / L.length;
  const spread = six.filter(r => r.came.length > 1 && Math.max(...r.came) - Math.min(...r.came) > 1.5).length;
  check(avg(six, r => r.came.length) >= 2.5, `teammates come: ${avg(six, r => r.came.length).toFixed(1)} a push`);
  check(spread > N * 0.7, `not all at once: ${spread} of ${N} pushes`);
  check(avg(six, r => r.builder) < 0.25, `the builder stays home (went near in ${six.filter(r => r.builder).length} of ${N})`);
  check(avg(six, r => r.dmg) > 1900 && avg(six, r => r.dmg) > avg(six, r => r.mine) * 1.5, `they break it: ${Math.round(avg(six, r => r.dmg))} damage a push (the player ${Math.round(avg(six, r => r.mine))}; 1337 before 0.13), ${avg(six, r => r.broke).toFixed(1)} pieces, the Hearth out in ${Math.round(100 * avg(six, r => r.out))}%`);
  check(six.some(r => r.camp), `an Outpost outside the fort in ${six.filter(r => r.camp).length} of ${N}`);
  check(duo.filter(r => r.came.length).length >= 4, `in Duos your teammate comes: ${duo.filter(r => r.came.length).length} of ${duo.length}`);
  console.log(problems ? `${problems} problem(s)` : 'Teammates follow a push and break in'); process.exit(problems ? 1 : 0);
}
