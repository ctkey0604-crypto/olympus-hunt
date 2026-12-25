// What does a number do? Whole matches, bots only, with today's numbers and with yours, on the same maps, side by side.
//
//   node tools/try.mjs "BUILDINGS.mortar.dmg=120"                     48 matches each way, about 3 minutes on 4 cores
//   node tools/try.mjs "PIECES.hearth.hp=300; CFG.fighter.hp=140" --n 96 --team 2
//   node tools/try.mjs                                                today's numbers only
//
// Names: PIECES, BUILDINGS, WEAPONS, SPELLS (shared/data.js) and CFG (shared/config.js). ± is one standard error: a difference under twice that is
// chance. Bots aren't people: they say what breaks, how long things take and whether a team runs away with it, not whether it's fun.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';

if (isMainThread) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : +args.splice(i, 2)[1]; };
  const n = opt('n', 48), team = opt('team', 6), seed = opt('seed', 900), set = args.join(';'), W = Math.max(1, Math.min(4, availableParallelism()));
  const run = async s => { const all = (await Promise.all(Array.from({ length: W }, (_, k) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { s, n, team, seed, k, W } }); w.on('message', ok); w.on('error', no); })))).flat(); return all; };
  const sides = [['now', await run('')]]; if (set) sides.push(['yours', await run(set)]);
  const keys = [...new Set(sides.flatMap(([, l]) => l.flatMap(Object.keys)))].sort((a, b) => a.localeCompare(b)), stat = (l, k) => { const v = l.map(o => o[k] || 0), a = v.reduce((s, x) => s + x, 0) / v.length; return [a, Math.sqrt(v.reduce((s, x) => s + (x - a) ** 2, 0) / Math.max(1, v.length - 1) / v.length)]; };
  console.log(`${n} matches, teams of ${team}, a match:${set ? '   (' + set + ')' : ''}`);
  for (const k of keys) { const [a, b] = sides.map(([, l]) => stat(l, k)), far = b && Math.abs(b[0] - a[0]) > 2 * Math.hypot(a[1], b[1]); console.log(`  ${k.padEnd(28)} ${a[0].toFixed(2).padStart(9)} ± ${a[1].toFixed(2).padEnd(7)}${b ? `${b[0].toFixed(2).padStart(9)} ± ${b[1].toFixed(2).padEnd(7)}${far ? ' <' : ''}` : ''}`); }
  if (set) console.log('  < : more than chance, most likely (with this many rows, one or two are flukes)');
} else {
  const [data, { makeConfig }, { createMatch, stepMatch }, { botInputs }] = await Promise.all(['data', 'config', 'match', 'bots'].map(f => import(`../src/shared/${f}.js`)));
  const { s, n, team, seed, k, W } = workerData, sets = s.split(';').map(x => x.trim()).filter(Boolean).map(x => { const [p, v] = x.split('='), path = p.trim().split('.'); return [path, v.trim() === 'true' ? true : v.trim() === 'false' ? false : Number(v)]; }), out = [];
  const put = (root, path, v) => { const last = path[path.length - 1], o = path.slice(1, -1).reduce((q, x) => q && q[x], root); if (!o || !(last in o) || Number.isNaN(v)) throw new Error('No such number: ' + path.join('.')); o[last] = v; };
  for (const [p, v] of sets) if (p[0] !== 'CFG') put(data[p[0]], p, v);
  for (let i = k; i < n; i += W) {
    const cfg = makeConfig({ teamSize: team }); for (const [p, v] of sets) if (p[0] === 'CFG') put(cfg, p, v);
    const m = createMatch({ seed: seed + 13 * i, cfg, people: [] }), T = {}, add = (x, v = 1) => { T[x] = (T[x] || 0) + v; }, seen = new Set(); let live = 0;
    while (m.phase !== 'over' && m.phase !== 'results') {
      stepMatch(m, botInputs(m, {})); if (m.phase !== 'live') continue; live++;
      for (const e of m.events) {
        if (e.type === 'hearthDown') add('Hearths out'); else if (e.type === 'death') { add('takedowns'); add('  takedowns: ' + (e.w || 'other')); }
        else if (e.type === 'pieceHit') add('  damage to forts: ' + (e.cause || 'other'), e.amount); else if (e.type === 'pieceBreak') { add('pieces broken'); if (data.PIECES[e.kind].size) add('  broken: ' + e.kind); }
      }
      if (live % 60 === 0) for (const b of Object.values(m.builds)) if (!seen.has(b.id)) { seen.add(b.id); add('  built: ' + b.kind); }
    }
    const sc = m.teams.map(t => t.score).sort((a, b) => b - a); add('minutes', live / 3600); add('winner ahead by', sc[0] - sc[1]); add('last place, points', sc[sc.length - 1]); out.push(T);
  }
  parentPort.postMessage(out);
}
