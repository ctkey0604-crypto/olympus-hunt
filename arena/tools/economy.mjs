// What things cost against what people have: whole bot matches, for each team size. What wood, stone and coins come in, what they go on, how long
// people stand about with full packs, and for every building how many go up, when the first one does, how long one lasts and what it pays back.
//   node tools/economy.mjs [matches each=12] ['{"mill":{"wood":80}}'] ['[6]']     (about a minute and a half; with other prices, tried and not kept; only these team sizes)
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { PIECES, BUILDINGS } from '../src/shared/data.js';
const RES = ['wood', 'stone', 'coins'];
function run({ seed, size, cost }) {
  for (const [k, c] of Object.entries(cost)) if (k === 'shipment') continue; else if (/^armory[23]$/.test(k)) BUILDINGS.armory.levels[k[6] - 1].cost = c; else PIECES[k].cost = c;
  const m = createMatch({ seed, cfg: makeConfig({ teamSize: size }) }), T = {}, S = cost.shipment && (m.cfg.shipment.cost = cost.shipment), up = new Map(), max = m.cfg.gather.max, add = (k, v = 1) => { T[k] = (T[k] || 0) + v; }, last = new Map();
  while (m.phase !== 'over' && m.time < 2400) {
    const had = m.fighters.map(f => RES.map(r => f[r]));
    stepMatch(m, botInputs(m, {}));
    for (const e of m.events) {
      if (e.type === 'gather') add('in.' + e.res + '.gathered', e.amount);
      if (e.type === 'coins') add('in.coins.' + e.why, e.amount);
      if (e.type === 'income') { const n = m.fighters.filter(f => f.team === e.team && f.alive).length; add('paid.' + e.res, n * e.n + (e.low || []).length * e.n); add('paydays.' + e.res); }
      if (e.type === 'shipCall') { add('out.coins.shipment', m.cfg.shipment.cost); add('n.shipment'); }
      if (e.type === 'death' && e.coins) add('out.coins.spilled', e.coins);
      if (e.type === 'mechUp') { for (const [r, n] of Object.entries(PIECES.mech.cost)) add(`out.${r}.mech`, n); add('n.mech'); if (T['first.mech'] === undefined) T['first.mech'] = m.time - m.liveT; }
      if (e.type === 'build') {
        const k = e.kind;
        for (const [r, n] of Object.entries(PIECES[k].cost || {})) add(`out.${r}.${k}`, n); add('n.' + k);
        if (T['first.' + k] === undefined) T['first.' + k] = m.time - m.liveT; up.set(e.pid, [k, m.time]);
      }
      if (e.type === 'armoryUp') { const k = 'armory' + e.level; for (const [r, n] of Object.entries(BUILDINGS.armory.levels[e.level - 1].cost)) add(`out.${r}.${k}`, n); add('n.' + k); if (T['first.' + k] === undefined) T['first.' + k] = m.time - m.liveT; }
      if (e.type === 'hearthDown') add('n.hearths'); if (e.type === 'mechDown' && !e.empty && e.byTeam >= 0) add('n.beaten');
      if (e.type === 'pieceBreak') add('broken.' + e.kind);
    }
    if (m.phase === 'live' && m.tick % 30 === 0) for (const f of m.fighters) { add('seen'); for (const r of ['wood', 'stone']) { if (f[r] >= max - 5) add('full.' + r); add('have.' + r, f[r]); } add('have.coins', f.coins); }
    if (m.tick % 30 === 0) for (const [id, [k, t]] of up) if (!Object.values(m.builds).some(b => b.id === id)) { add('life.' + k, m.time - t); add('ended.' + k); up.delete(id); }
  }
  for (const [, [k, t]] of up) { add('life.' + k, m.time - t); add('stood.' + k); }
  T.min = (m.time - m.liveT) / 60; { const q = m.teams.map(t => t.score).sort((a, b) => b - a); T.lead = q[0] - q[1]; } return { size, T };
}
if (!isMainThread) parentPort.on('message', j => parentPort.postMessage(run(j)));
else {
  const n = +process.argv[2] || 12, cost = JSON.parse(process.argv[3] || '{}'), sizes = JSON.parse(process.argv[4] || '[2,4,6]'), jobs = [], out = { 2: [], 4: [], 6: [] }; for (let i = 0; i < n; i++) for (const size of [...sizes].reverse()) jobs.push({ seed: 31000 + i * 71, size, cost });
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), jobs.length) }, () => new Promise(done => { const w = new Worker(new URL(import.meta.url)), next = () => { if (jobs.length) w.postMessage(jobs.shift()); else { w.terminate(); done(); } }; w.on('error', e => { throw e; }); w.on('message', r => { out[r.size].push(r.T); next(); }); next(); })));
  for (const size of sizes) {
    const L = out[size], sum = k => L.reduce((a, T) => a + (T[k] || 0), 0), min = sum('min'), teams = 3, keys = p => [...new Set(L.flatMap(T => Object.keys(T).filter(k => k.startsWith(p))))], pm = k => (sum(k) / min / teams / size).toFixed(1);
    console.log(`\n${size} a team, ${L.length} matches of ${(min / L.length).toFixed(1)} min, won by ${(sum('lead') / L.length).toFixed(0)} (give or take ${Math.sqrt(L.reduce((a, T) => a + (T.lead - sum('lead') / L.length) ** 2, 0) / Math.max(1, L.length - 1) / L.length).toFixed(0)}). Per person per minute:`);
    for (const r of RES) console.log(`  ${r.padEnd(5)} in: ${[...keys('in.' + r), ...(r === 'coins' ? [] : ['paid.' + r])].map(k => `${k.split('.').pop() === r ? 'mills, quarries' : k.split('.').pop()} ${pm(k)}`).join(', ')} | out: ${keys('out.' + r).sort((a, b) => sum(b) - sum(a)).map(k => `${k.split('.').pop()} ${pm(k)}`).join(', ')} | carried ${(sum('have.' + r) / sum('seen')).toFixed(0)}${r === 'coins' ? '' : `, full ${(100 * sum('full.' + r) / sum('seen')).toFixed(0)}% of the time`}`);
    for (const k of ['wall', 'stone', 'door', 'armory', 'armory2', 'armory3', 'mill', 'quarry', 'tower', 'outpost', 'turret', 'mortar', 'mech', 'shipment', 'hearths', 'beaten']) { const f = L.filter(T => T['first.' + k] !== undefined); console.log(`  ${k.padEnd(9)} ${(sum('n.' + k) / L.length / teams).toFixed(1).padStart(5)} a team a match · broken ${(sum('broken.' + k) / L.length / teams).toFixed(1)}${f.length ? ` · the first at ${(f.reduce((a, T) => a + T['first.' + k], 0) / f.length).toFixed(0)} s (${f.length} of ${L.length} matches)` : ''}${sum('life.' + k) ? ` · up ${(sum('life.' + k) / sum('n.' + k)).toFixed(0)} s` : ''}`); }
  }
}
