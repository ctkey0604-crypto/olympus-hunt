// Plays many bot-only matches with no screen, as fast as the computer can, and checks the rules hold.
// Then prints balance numbers: how long matches last, which weapons get the kills, how often the fog decides it.
//
//   node test/sim_check.mjs           (about half a minute)
//   node test/sim_check.mjs quick     (a few matches only)

import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { solidAt } from '../src/shared/physics.js';

const quick = process.argv.includes('quick');
const SETS = quick
  ? [{ players: 6, n: 4 }, { players: 12, mode: 'duo', n: 2 }, { players: 48, n: 1 }]
  : [{ players: 6, n: 40 }, { players: 6, skill: 'hard', n: 15 }, { players: 6, skill: 'easy', n: 15 }, { players: 12, n: 10 },
     { players: 12, mode: 'duo', n: 8 }, { players: 24, n: 5 }, { players: 48, n: 3 }, { players: 48, mode: 'duo', n: 2 }];

let failures = 0;
const fail = (msg) => { failures++; console.log('  FAIL', msg); };

function run(pt, seed, inspect = true) {
  const cfg = makeConfig(pt), m = createMatch({ seed, cfg, people: [] });
  const ev = {}, sig = [], seen = new Map();
  let worstTick = 0;
  while (m.phase !== 'over') {
    const t0 = performance.now();
    stepMatch(m, botInputs(m, {}));
    worstTick = Math.max(worstTick, performance.now() - t0);
    for (const e of m.events) {
      ev[e.type] = (ev[e.type] || 0) + 1;
      if (e.type === 'death' || e.type === 'chest' || e.type === 'beam') sig.push(`${m.tick}:${e.type}:${e.id}`);
      if (e.type === 'crateOpen' && e.stolen) ev.stolen = (ev.stolen || 0) + 1;
      if (e.type === 'death') { ev['by_' + e.w] = (ev['by_' + e.w] || 0) + 1; }
    }
    if (inspect && m.tick % 30 === 0) for (const f of m.fighters) {
      if (!f.alive) continue;
      if (!Number.isFinite(f.x) || !Number.isFinite(f.y)) { fail(`seed ${seed}: fighter ${f.name} position is not a number`); return null; }
      if (solidAt(m.map, f.x, f.y)) fail(`seed ${seed} t${m.time.toFixed(1)}: ${f.name} stands inside a wall at ${f.x | 0},${f.y | 0}`);
      if (f.hp > f.maxHp + 0.01 || f.armor > cfg.fighter.maxArmor + 0.01) fail(`seed ${seed}: ${f.name} hp ${f.hp} armor ${f.armor} over the cap`);
    }
    if (m.time > cfg.match.maxTime + 5) { fail(`seed ${seed}: match never ended`); return null; }
    // A bot that hasn't moved 16 pixels in 25 seconds is stuck (a brain bug), unless it's fighting right there.
    if (m.tick % 60 === 0 && m.phase === 'live') for (const f of m.fighters) {
      if (!f.alive || f.ctrl !== 'bot' || (f.bot && f.bot.gkind === 'drop')) continue;   // guarding a shipment beam is waiting on purpose
      const s = seen.get(f.id);
      if (!s || Math.hypot(f.x - s.x, f.y - s.y) > 16) seen.set(f.id, { x: f.x, y: f.y, t: m.time });
      else if (m.time - s.t > 25 && !s.told) { s.told = true; ev.stuck = (ev.stuck || 0) + 1; }
    }
  }
  // Places: every team has one, the winner is 1st, no two teams share a place.
  const teams = new Map();
  for (const f of m.fighters) teams.set(f.team, f.place);
  const places = [...teams.values()].sort((a, b) => a - b);
  if (places[0] !== 1) fail(`seed ${seed}: nobody placed 1st (${places})`);
  if (new Set(places).size !== places.length) fail(`seed ${seed}: teams share a place (${places})`);
  if (places.some(p => !p)) fail(`seed ${seed}: a team has no place (${places})`);
  return { m, ev, sig: sig.join('|'), worstTick };
}

// Same seed, same buttons: the same match, every time.
{
  const a = run({ players: 12 }, 777, false), b = run({ players: 12 }, 777, false);
  if (!a || !b || a.sig !== b.sig || a.m.tick !== b.m.tick) fail('the same seed played out two different matches');
  else console.log(`Determinism: the same seed gave the same match twice (${a.m.tick} ticks, ${a.sig.split('|').length} key events)`);
}

const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '-');
for (const set of SETS) {
  const pt = { players: set.players, mode: set.mode || 'solo', skill: set.skill || 'normal' };
  const all = { ev: {}, time: [], tick: 0, kills: 0 };
  for (let i = 0; i < set.n; i++) {
    const r = run(pt, 1000 + i * 7919 + set.players);
    if (!r) continue;
    all.time.push(r.m.time - r.m.cfg.match.countdown);
    all.tick = Math.max(all.tick, r.worstTick);
    for (const [k, v] of Object.entries(r.ev)) all.ev[k] = (all.ev[k] || 0) + v;
  }
  const E = all.ev, deaths = E.death || 0;
  const avg = all.time.reduce((a, b) => a + b, 0) / all.time.length;
  const sorted = all.time.slice().sort((a, b) => a - b);
  const weapons = ['fists', 'dagger', 'sword', 'spear', 'axe', 'bow', 'fog', 'strike'].map(w => `${w} ${pct(E['by_' + w] || 0, deaths)}`).join(' · ');
  console.log(`\n${set.players} players, ${pt.mode}, ${pt.skill} bots, ${set.n} matches`);
  console.log(`  match length: avg ${avg.toFixed(0)}s, shortest ${sorted[0].toFixed(0)}s, longest ${sorted[sorted.length - 1].toFixed(0)}s · slowest tick ${all.tick.toFixed(2)} ms`);
  console.log(`  deaths by: ${weapons}`);
  console.log(`  per match: chests ${(E.chest / set.n || 0).toFixed(1)} · shipments called ${((E.beam || 0) / set.n).toFixed(1)}, opened ${((E.crateOpen || 0) / set.n).toFixed(1)}, stolen ${((E.stolen || 0) / set.n).toFixed(1)} · feasts ${((E.feast || 0) / set.n).toFixed(1)} · dodges ${((E.dodge || 0) / set.n).toFixed(1)} · heals ${((E.heal || 0) / set.n).toFixed(1)} · stuck bots ${E.stuck || 0}`);
}
console.log(failures ? `\n${failures} problem(s) found` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
