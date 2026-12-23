// How often Hearths fall, in whole matches of bots with the real rules (3 teams of 6, to the real points target):
//   - about twice a match between teams that all defend (Connor, 21 Dec 2026: twice is fine);
//   - a team without walls, doors, towers and turrets is farmed: its Hearth falls clearly more often than the others'.
//   node test/siege_check.mjs [matches] [teamSize]      (about a minute with 32 matches; fewer say little, it varies a lot)
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { removePiece } from '../src/shared/build.js';

function run({ seed, bare, pt }) {
  const m = createMatch({ seed, cfg: makeConfig(pt) }), downs = m.teams.map(() => 0);
  while (m.phase !== 'over' && m.time < 2000) {
    stepMatch(m, botInputs(m, {}));
    if (bare && m.tick % 120 === 0 && m.time > 100) for (const b of Object.values(m.builds)) if (b.team === 0 && ['wall', 'stone', 'door', 'tower', 'turret'].includes(b.kind)) removePiece(m, b);
    for (const e of m.events) if (e.type === 'hearthDown') downs[e.team]++;
  }
  const s = m.teams.map(t => t.score).sort((a, b) => b - a);
  return { bare, downs, min: m.time / 60, lead: s[0] - s[1] };
}
if (!isMainThread) parentPort.on('message', job => parentPort.postMessage(run(job)));
else {
  const n = +process.argv[2] || 32, size = +process.argv[3], pt = size ? { teamSize: size } : {}, jobs = [], res = [];
  for (let i = 0; i < n; i++) jobs.push({ seed: 9000 + i * 101, bare: false, pt });
  for (let i = 0; i < n / 2; i++) jobs.push({ seed: 7000 + i * 101, bare: true, pt });
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, () => new Promise(done => {
    const w = new Worker(new URL(import.meta.url)), next = () => { if (jobs.length) w.postMessage(jobs.shift()); else { w.terminate(); done(); } };
    w.on('message', r => { res.push(r); next(); }); w.on('error', e => { throw e; }); next();
  })));
  const avg = (a, f) => a.reduce((t, x) => t + f(x), 0) / a.length, sum = a => a.reduce((x, y) => x + y, 0);
  const fair = res.filter(r => !r.bare), bare = res.filter(r => r.bare);
  const falls = avg(fair, r => sum(r.downs)), open = avg(bare, r => r.downs[0]), rest = avg(bare, r => sum(r.downs.slice(1)) / (r.downs.length - 1));
  console.log(`${fair.length} matches: ${falls.toFixed(2)} Hearths out a match (by team ${fair[0].downs.map((_, t) => avg(fair, r => r.downs[t]).toFixed(2)).join(' ')}) · ${avg(fair, r => r.min).toFixed(1)} min · won by ${avg(fair, r => r.lead).toFixed(0)} points · none at all in ${fair.filter(r => !sum(r.downs)).length}`);
  console.log(`${bare.length} matches with one fort stripped bare: it fell ${open.toFixed(2)} times a match, the others ${rest.toFixed(2)} each · most in one match ${Math.max(...bare.map(r => r.downs[0]))}`);
  let problems = 0; const fail = s => { problems++; console.log('PROBLEM:', s); };
  if (falls < 1.2 || falls > 2.8) fail('a Hearth should fall about twice a match');
  if (open < rest * 1.7) fail('a fort without defences should be farmed');
  console.log(problems ? problems + ' problem(s)' : 'Hearths fall about as often as they should');
  process.exit(problems ? 1 : 0);
}
