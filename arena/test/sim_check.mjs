// Plays bot-only matches with no screen, as fast as the computer can, and checks the rules hold.
// Then prints balance numbers: how long matches last, how close the scores are, which weapons get the kills,
// how much gets built and burned.
//
//   node test/sim_check.mjs           (25 matches, about a minute on 4 cores)
//   node test/sim_check.mjs quick     (a few matches, about 20 seconds)
//
// The matches run side by side, one on each core (worker threads), so the slowest tick reads higher than a match alone.

import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { blocksMove, legs } from '../src/shared/physics.js';
import { BUILDINGS, PIECES } from '../src/shared/data.js';
import { addPiece, damagePiece } from '../src/shared/build.js';
import { joinSeat, leaveSeat, humansOn, teamForPeople } from '../src/shared/seats.js';

const quick = process.argv.includes('quick');
// Tests use 50 kills to win so they run faster; the game's default is 100.
const SETS = quick
  ? [{ n: 2 }, { teams: 2, teamSize: 4, n: 1 }]
  : [{ n: 10 }, { skill: 'hard', n: 3 }, { skill: 'easy', n: 3 }, { teams: 2, n: 3 }, { teams: 4, teamSize: 4, n: 3 }, { teamSize: 2, n: 3 }];

let failures = 0;
const fails = [];                                          // (a worker hands these to the main thread)
const fail = msg => { failures++; if (isMainThread) console.log('  FAIL', msg); else fails.push(msg); };

function run(pt, seed, inspect = true) {
  const cfg = makeConfig({ kills: 50, ...pt }), m = createMatch({ seed, cfg });
  const ev = {}, sig = [], seen = new Map(), stuck = [];
  let worstTick = 0;
  while (m.phase !== 'over') {
    const t0 = performance.now();
    stepMatch(m, botInputs(m, {}));
    worstTick = Math.max(worstTick, performance.now() - t0);
    for (const e of m.events) {
      ev[e.type] = (ev[e.type] || 0) + 1;
      if (e.type === 'build' && PIECES[e.kind].size) ev.build_b = (ev.build_b || 0) + 1;
      if (e.type === 'pieceBreak' && PIECES[e.kind].size) ev.break_b = (ev.break_b || 0) + 1;
      if (e.type === 'death' || e.type === 'build' || e.type === 'pieceBreak') sig.push(`${m.tick}:${e.type}:${e.id || e.kind}`);
      if (e.type === 'death') ev['by_' + e.w] = (ev['by_' + e.w] || 0) + 1;
      if (e.type === 'crateOpen' && e.stolen) ev.stolen = (ev.stolen || 0) + 1;
    }
    if (inspect && m.tick % 30 === 0) {
      for (const f of m.fighters) {
        if (!f.alive) continue;
        if (!Number.isFinite(f.x) || !Number.isFinite(f.y)) { fail(`seed ${seed}: ${f.name}'s position is not a number`); return null; }
        if (blocksMove(m.map, Math.floor(f.x / 16), Math.floor(f.y / 16), legs(f))) fail(`seed ${seed} t${m.time.toFixed(1)}: ${f.name} stands inside something solid at ${f.x | 0},${f.y | 0}`);
        if (f.hp > f.maxHp + 0.01 || f.armor > cfg.fighter.maxArmor + 0.01 || f.stamina < 0 || f.stamina > f.maxStamina + 0.01) fail(`seed ${seed}: ${f.name} hp ${f.hp} armor ${f.armor} stamina ${f.stamina} out of range`);
      }
      // the map's quick lookup must agree with the pieces the match keeps
      const builds = Object.values(m.builds), covered = builds.reduce((a, b) => a + (PIECES[b.kind].size || 1) ** 2, 0);
      let marked = 0; for (const k of m.map.sKind) if (k) marked++;
      if (marked !== covered) fail(`seed ${seed}: ${marked} tiles marked built but the pieces cover ${covered}`);
      for (const b of builds) if (m.map.sKind[b.i] !== PIECES[b.kind].kind || m.map.sTeam[b.i] !== b.team) { fail(`seed ${seed}: piece ${b.kind} at ${b.tx},${b.ty} not on the map`); break; }
    }
    // A bot that hasn't moved 16 pixels in 25 seconds is stuck, unless it's chopping, building, at a mortar, healing or waiting for a crate to land.
    if (m.tick % 60 === 0 && m.phase === 'live') for (const f of m.fighters) {
      const b = f.bot;
      if (!f.alive || !b || (f.act && f.act.type === 'man') || ['gather', 'build', 'heal'].includes(b.mode) || b.gkind === 'drop') { seen.delete(f.id); continue; }
      const s = seen.get(f.id);
      if (!s || Math.hypot(f.x - s.x, f.y - s.y) > 16) seen.set(f.id, { x: f.x, y: f.y, t: m.time });
      else if (m.time - s.t > 25 && !s.told) { s.told = true; stuck.push(`seed ${seed}, ${(m.time / 60).toFixed(1)} min: ${f.name} (${f.team}) at ${f.x | 0},${f.y | 0}, ${b.mode} ${b.gkind || ''}`); }
    }
    if (m.time > cfg.match.timeLimit + 60) { fail(`seed ${seed}: match never ended`); return null; }
  }
  for (const t of m.teams) {
    const sum = m.fighters.filter(f => f.team === t.id).reduce((a, f) => a + f.kills, 0);
    if (sum !== t.kills) fail(`seed ${seed}: team ${t.name} shows ${t.kills} kills but its fighters have ${sum}`);
    const P = m.cfg.match.hearthPoints, want = t.kills + (P === 'win' ? 0 : P * t.hearths) + t.bpoints;
    if (t.score !== want) fail(`seed ${seed}: team ${t.name} has ${t.score} points but ${t.kills} kills, ${t.hearths} Hearths and ${t.bpoints} building points make ${want}`);
  }
  ev.looks = (m._looks || 0) / m.time;
  if (ev.looks > 20) fail(`seed ${seed}: bots looked for a route ${ev.looks.toFixed(0)} times a second (each one can cost milliseconds: a match that stutters on phones)`);
  if (m.winner === -1) fail(`seed ${seed}: the match ended with no result`);
  return { m, ev, sig: sig.join('|'), worstTick, stuck };
}

if (!isMainThread) {
  parentPort.on('message', ({ id, pt, seed }) => {
    fails.length = 0;
    const r = run(pt, seed);
    parentPort.postMessage({ id, fails: fails.slice(), r: r && { time: r.m.time - r.m.cfg.match.countdown, scores: r.m.teams.map(t => t.score).sort((a, b) => b - a), ev: r.ev, worstTick: r.worstTick, stuck: r.stuck } });
  });
} else await main();

// Every match of every set, shared out over the cores. Results come back in the order the sets are listed.
async function playAll() {
  const jobs = [];
  for (const set of SETS) {
    set.pt = { teams: set.teams || 3, teamSize: set.teamSize || 6, skill: set.skill || 'normal' }; set.results = [];
    for (let i = 0; i < set.n; i++) jobs.push({ set, i, pt: set.pt, seed: 1000 + i * 7919 + set.pt.teams * 31 + set.pt.teamSize });
  }
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(1, availableParallelism())) }, () => new Promise((done, bad) => {
    const w = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) });
    const give = () => { if (next >= jobs.length) { w.terminate(); done(); return; } const id = next++; w.postMessage({ id, pt: jobs[id].pt, seed: jobs[id].seed }); };
    w.on('error', bad);
    w.on('message', ({ id, fails: list, r }) => { for (const f of list) fail(f); jobs[id].set.results[jobs[id].i] = r; give(); });
    give();
  })));
}

async function main() {

// Same seed, same buttons: the same match, every time.
{
  const a = run({}, 777, false), b = run({}, 777, false);
  if (!a || !b || a.sig !== b.sig || a.m.tick !== b.m.tick) fail('the same seed played out two different matches');
  else console.log(`Determinism: the same seed gave the same match twice (${a.m.tick} ticks, ${a.sig.split('|').length} key events)`);
}

// Seats: real players go together, overflow goes to the team with the fewest, leaving hands the seat to a bot.
{
  const m = createMatch({ seed: 5, cfg: makeConfig({}) });
  const placed = [];
  for (let i = 0; i < 9; i++) placed.push(joinSeat(m, 'P' + i).team);
  const first = placed.slice(0, 6), rest = placed.slice(6);
  if (new Set(first).size !== 1) fail(`seats: the first six people were split across teams (${first})`);
  if (rest.some(t => t === first[0])) fail('seats: a seventh person joined a full team');
  if (new Set(rest).size !== 1) fail(`seats: people 7-9 were split instead of filling the next team together (${rest})`);
  const someone = m.fighters.find(f => f.ctrl === 'human');
  leaveSeat(m, someone);
  if (someone.ctrl !== 'bot' || humansOn(m, someone.team) !== (someone.team === first[0] ? 5 : 2)) fail('seats: leaving did not hand the seat to a bot');
  if (teamForPeople(m) !== someone.team) fail('seats: the next person should take the seat that just opened on the busiest team');
  if (!failures) console.log(`Seats: 9 people joined as ${first.length} on one team and ${rest.length} on the next; leaving handed the seat to a bot`);
}

// Mills and quarries: a payday gives every living teammate what the building's own words say, nobody else, and never past a full pack.
{
  const B = BUILDINGS.income, was = failures, m = createMatch({ seed: 11, cfg: makeConfig({}) }), max = m.cfg.gather.max;
  for (const [kind, res] of [['mill', 'wood'], ['quarry', 'stone']]) if (!PIECES[kind].blurb.startsWith(`${B[res]} ${res} `) || !PIECES[kind].blurb.includes(`every ${B.every} s, double under ${B.low}.`) || B.more !== 2) fail(`${kind}: it says "${PIECES[kind].blurb}" but pays ${B[res]} ${res} every ${B.every} s`);
  while (m.phase !== 'live') stepMatch(m, {});
  const c = Math.floor(m.map.cx / m.map.tile); addPiece(m, c - 4, c, 'mill', 0); addPiece(m, c + 3, c, 'quarry', 0);
  const mates = m.fighters.filter(f => f.team === 0), foes = m.fighters.filter(f => f.team !== 0);
  for (const f of m.fighters) f.wood = f.stone = 100;
  mates[1].wood = mates[1].stone = max - 1; mates[2].alive = false; mates[2].respawnT = 99; mates[3].wood = B.low - 1; mates[3].stone = 0;
  let paid = 0; for (let i = 0; i < B.every * m.cfg.tickRate; i++) { stepMatch(m, {}); for (const e of m.events) if (e.type === 'income') { paid++; if (e.low.join() !== String(mates[3].id)) fail(`income: double for ${e.low}, not just ${mates[3].id}`); } }
  if (paid !== 2) fail(`income: ${paid} payouts in ${B.every} s from one mill and one quarry`);
  if (mates[0].wood !== 100 + B.wood || mates[0].stone !== 100 + B.stone) fail(`income: a teammate got ${mates[0].wood - 100} wood and ${mates[0].stone - 100} stone`);
  if (mates[3].wood !== B.low - 1 + B.wood * 2 || mates[3].stone !== B.stone * 2) fail(`income: someone short of it got ${mates[3].wood - B.low + 1} wood and ${mates[3].stone} stone`);
  if (mates[1].wood !== max || mates[1].stone !== max) fail('income: a nearly full pack did not stop at full');
  if (mates[2].wood !== 100 || foes.some(f => f.wood !== 100 || f.stone !== 100)) fail('income: someone down, or an enemy, was paid');
  if (failures === was) console.log(`Mills and quarries: ${B.wood} wood and ${B.stone} stone to each living teammate every ${B.every} s, double under ${B.low}, nobody else, never past ${max}`);
}

// Hearths: putting out an enemy Hearth scores its points (or wins the match, if set to), and only for the other team.
for (const worth of [25, 'win']) {
  const m = createMatch({ seed: 9, cfg: makeConfig({ hearth: worth }) });
  m.phase = 'live'; m.liveT = -(m.cfg.match.safeTime + 5);   // just past the safe start
  const attacker = m.fighters.find(f => f.team === 1), hearth = Object.values(m.builds).find(b => b.kind === 'hearth' && b.team === 0);
  damagePiece(m, hearth, 1e6, attacker, 'melee');
  stepMatch(m, {});
  const t1 = m.teams[1];
  if (m.teams[0].hearth) fail(`Hearth (${worth}): the Hearth did not go out`);
  if (worth === 'win' && !(m.phase === 'over' && m.winner === 1)) fail(`Hearth (win): putting out a Hearth did not win the match (phase ${m.phase}, winner ${m.winner})`);
  if (worth !== 'win' && (t1.score !== 25 || m.phase === 'over')) fail(`Hearth (25): the attackers have ${t1.score} points, not 25`);
}
{
  const m = createMatch({ seed: 9, cfg: makeConfig({}) });
  m.phase = 'live'; m.liveT = -(m.cfg.match.safeTime + 5);
  const own = m.fighters.find(f => f.team === 0), hearth = Object.values(m.builds).find(b => b.kind === 'hearth' && b.team === 0);
  damagePiece(m, hearth, 1e6, own, 'fire');
  if (m.teams.some(t => t.score)) fail('Hearth: burning your own Hearth gave someone points');
}
{
  const m = createMatch({ seed: 9, cfg: makeConfig({}) });
  m.phase = 'live'; m.liveT = 0; m.time = 30;
  const attacker = m.fighters.find(f => f.team === 1), hearth = Object.values(m.builds).find(b => b.kind === 'hearth' && b.team === 0);
  damagePiece(m, hearth, 1e6, attacker, 'melee');
  if (!m.teams[0].hearth || hearth.hp < hearth.maxHp) fail('Hearth: it took damage during the safe start');
  const posts = Object.values(m.builds).filter(b => b.team === 0 && b.kind !== 'hearth').length;
  if (posts !== 4) fail(`Forts: a fort should start with its 4 corner posts, not ${posts} pieces`);
}
if (!failures) console.log('Hearths: safe for the first 2 minutes; then putting one out scores 25 for the other team, or wins the match when set to. Forts start as 4 posts');

const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '-');
await playAll();
for (const set of SETS) {
  const pt = set.pt, all = { ev: {}, time: [], tick: 0, margin: [], stuck: [] };
  for (const r of set.results) {
    if (!r) continue;
    all.time.push(r.time);
    all.tick = Math.max(all.tick, r.worstTick);
    all.margin.push(r.scores[0] - r.scores[1]);
    all.stuck.push(...r.stuck);
    for (const [key, v] of Object.entries(r.ev)) all.ev[key] = (all.ev[key] || 0) + v;
  }
  const E = all.ev, deaths = E.death || 0, n = set.n;
  const avg = all.time.reduce((a, b) => a + b, 0) / all.time.length, sorted = all.time.slice().sort((a, b) => a - b);
  const weapons = ['fists', 'dagger', 'sword', 'spear', 'axe', 'bow', 'mace', 'scythe', 'fire'].map(w => `${w} ${pct(E['by_' + w] || 0, deaths)}`).join(' · ');
  console.log(`\n${pt.teams} teams of ${pt.teamSize}, ${pt.skill} bots, ${n} matches to 50 kills`);
  console.log(`  length: avg ${(avg / 60).toFixed(1)} min (${(sorted[0] / 60).toFixed(1)}-${(sorted[sorted.length - 1] / 60).toFixed(1)}) · winning margin avg ${(all.margin.reduce((a, b) => a + b, 0) / n).toFixed(1)} kills · slowest tick ${all.tick.toFixed(2)} ms`);
  console.log(`  kills by: ${weapons}`);
  console.log(`  per match: built ${((E.build || 0) / n).toFixed(0)} · broken ${((E.pieceBreak || 0) / n).toFixed(1)} · Hearths out ${((E.hearthDown || 0) / n).toFixed(1)} · fire thrown ${((E.throw || 0) / n).toFixed(1)} · gathers ${((E.gather || 0) / n).toFixed(0)} · buildings ${((E.build_b || 0) / n).toFixed(1)} (broken ${((E.break_b || 0) / n).toFixed(1)}) · trees felled ${((E.treeFall || 0) / n).toFixed(0)} · rocks broken ${((E.rockBreak || 0) / n).toFixed(0)} · grew back ${((E.regrow || 0) / n).toFixed(0)}`);
  console.log(`  per match: rolls ${((E.roll || 0) / n).toFixed(0)} (dodged ${((E.dodge || 0) / n).toFixed(0)}) · out of breath ${((E.exhausted || 0) / n).toFixed(0)} · shipments ${((E.shipCall || 0) / n).toFixed(1)} (stolen ${((E.stolen || 0) / n).toFixed(1)}) · chests ${((E.chest || 0) / n).toFixed(0)} · route searches ${((E.looks || 0) / n).toFixed(1)} a second · stuck bots ${all.stuck.length}`);
  for (const x of all.stuck) console.log('    stuck: ' + x);
}
// One bot standing about in all of these matches can be a raider waiting for its team; more is a bug.
const stuckAll = SETS.reduce((a, s) => a + s.results.reduce((x, r) => x + (r ? r.stuck.length : 0), 0), 0);
if (stuckAll > 2) fail(`${stuckAll} bots got stuck (listed above)`);
console.log(failures ? `\n${failures} problem(s) found` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
}
