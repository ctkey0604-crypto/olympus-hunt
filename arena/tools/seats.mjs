// What a match is like from one seat: how long a life lasts, how long until something happens, what each weapon does for the time it's held, what
// buildings give back, how worn the walls are, whether the team ahead halfway has already won. Whole matches, bots only.
//   node tools/seats.mjs [--n 48] [--team 6] [--seed 900] ["BUILDINGS.mortar.dmg=120; ..."]      (names as in try.mjs)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';

if (isMainThread) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : +args.splice(i, 2)[1]; };
  const n = opt('n', 48), team = opt('team', 6), seed = opt('seed', 900), s = args.join(';'), W = Math.max(1, Math.min(4, availableParallelism()));
  const all = (await Promise.all(Array.from({ length: W }, (_, k) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { s, n, team, seed, k, W } }); w.on('message', ok); w.on('error', no); })))).flat();
  const sum = {}, lists = {}; for (const r of all) { for (const [k, v] of Object.entries(r.n)) sum[k] = (sum[k] || 0) + v; for (const [k, v] of Object.entries(r.l)) (lists[k] || (lists[k] = [])).push(...v); }
  const med = (k, q = 0.5) => { const L = (lists[k] || []).slice().sort((a, b) => a - b); return L.length ? L[Math.floor((L.length - 1) * q)] : NaN; }, avg = k => { const L = lists[k] || []; return L.reduce((a, b) => a + b, 0) / (L.length || 1); }, f = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-'), per = k => (sum[k] || 0) / n, pct = (a, b) => f((100 * (sum[a] || 0)) / (sum[b] || 1), 0) + '%';
  const q = k => `${f(med(k, 0.1))} / ${f(med(k))} / ${f(med(k, 0.9))}  (${(lists[k] || []).length})`;
  console.log(`${n} matches, teams of ${team}${s ? '   ' + s : ''}\n(a / b / c: one in ten is under a, half under b, nine in ten under c)`);
  console.log(`minutes a match          ${q('minutes')}`);
  console.log(`a life, s                ${q('life')}\nback to first blow, s    ${q('toFight')}   (coming back at home, until they hit or are hit by a person)`);
  console.log(`a seat's time: fallen ${pct('t.dead', 't.all')}, within 90 px of an enemy ${pct('t.near', 't.all')}, gathering ${pct('t.gather', 't.all')}, walking with nobody near ${pct('t.walk', 't.all')}`);
  console.log(`points from: takedowns ${pct('pt.kill', 'pt')}, Hearths ${pct('pt.hearth', 'pt')}, buildings ${pct('pt.build', 'pt')}, Golems ${pct('pt.golem', 'pt')}`);
  console.log(`ahead halfway and won    ${pct('halfWon', 'half')} (even: ${f(100 / 3, 0)}%); lead at the end ${q('lead')}; changes of leader after 2 min ${f(per('leads'))}`);
  console.log('minute       ' + Array.from({ length: 10 }, (_, i) => String(i + 1).padStart(6)).join('') + '\n  takedowns  ' + Array.from({ length: 10 }, (_, i) => f((sum['min.kill' + i] || 0) / (sum['min.on' + i] || 1)).padStart(6)).join('') + '\n  Hearths out' + Array.from({ length: 10 }, (_, i) => f((sum['min.hearth' + i] || 0) / (sum['min.on' + i] || 1), 2).padStart(6)).join(''));
  console.log('weapon       share of time held   takedowns a minute held   damage to people a minute   taken down a minute');
  for (const w of ['fists', 'dagger', 'sword', 'spear', 'axe', 'bow', 'mace', 'scythe']) console.log(`  ${w.padEnd(10)} ${pct('held.' + w, 't.up').padStart(8)} ${f((60 * (sum['kill.' + w] || 0)) / (sum['heldNear.' + w] || 1), 2).padStart(22)} ${f((60 * (sum['dmg.' + w] || 0)) / (sum['heldNear.' + w] || 1), 0).padStart(25)} ${f((60 * (sum['fell.' + w] || 0)) / (sum['heldNear.' + w] || 1), 2).padStart(23)}   (only time with an enemy within 220 px)`);
  console.log('building   built a match   first at, s   stands, s (10/50/90%)    lost to enemies   takedowns a match');
  for (const k of ['wall', 'stone', 'door', 'armory', 'mill', 'quarry', 'tower', 'outpost', 'turret', 'mortar', 'mech']) console.log(`  ${k.padEnd(9)} ${f(per('b.' + k)).padStart(8)} ${f(med('first.' + k), 0).padStart(14)}   ${q('stood.' + k).padEnd(30)} ${pct('lost.' + k, 'b.' + k).padStart(5)} ${f(per('by.' + k), 2).padStart(14)}`);
  console.log(`walls standing at 3, 5 min and the end: worn (under 70%) ${['3', '5', 'end'].map(t => pct('worn' + t, 'walls' + t)).join(', ')}; average health ${['3', '5', 'end'].map(t => pct('whp' + t, 'walls' + t)).join(', ')}; buildings worn at the end ${pct('bwornend', 'bldsend')}`);
  console.log(`a team's coins: earned a seat ${f(avg('earned'), 0)}, left over at the end ${f(avg('left'), 0)}, lost by falling ${f(per('spilt') / (3 * team), 0)}; shipments a match ${f(per('ship'))}, armory at level 2 or 3 at the end ${pct('arm2', 'arm')}, ${pct('arm3', 'arm')}`);
  console.log(`Hearths: out a match ${f(per('hearth'), 2)}; at ${q('hearthAt')} s; the team that lost one won ${pct('lostWon', 'lostTeams')}; takedowns after a Hearth goes out, in 60 s: by them ${f((sum.afterMine || 0) / (sum.hearth || 1))}, of them ${f((sum.afterTheirs || 0) / (sum.hearth || 1))}`);
  console.log(`packs: wood ${q('wood')}, stone ${q('stone')}; heals drunk a life ${f((sum.heal || 0) / (lists.life || [1]).length, 2)}`);
} else {
  const R = new URL('../src/shared/', import.meta.url).href, [data, { makeConfig }, { createMatch, stepMatch }, { botInputs }] = await Promise.all(['data', 'config', 'match', 'bots'].map(f => import(`${R}${f}.js`)));
  const { s, n, team, seed, k, W } = workerData, sets = s.split(';').map(x => x.trim()).filter(Boolean).map(x => { const [p, v] = x.split('='); return [p.trim().split('.'), v.trim() === 'true' ? true : v.trim() === 'false' ? false : Number(v)]; }), out = [];
  const put = (root, path, v) => { const last = path[path.length - 1], o = path.slice(1, -1).reduce((q, x) => q && q[x], root); if (!o || !(last in o) || Number.isNaN(v)) throw new Error('No such number: ' + path.join('.')); o[last] = v; };
  for (const [p, v] of sets) if (p[0] !== 'CFG') put(data[p[0]], p, v);
  for (let i = k; i < n; i += W) {
    const cfg = makeConfig({ teamSize: team }); for (const [p, v] of sets) if (p[0] === 'CFG') put(cfg, p, v);
    const m = createMatch({ seed: seed + 13 * i, cfg, people: [] }), N = {}, L = {}, add = (x, v = 1) => { N[x] = (N[x] || 0) + v; }, push = (x, v) => { (L[x] || (L[x] = [])).push(v); };
    const born = new Map(m.fighters.map(f => [f.id, null])), wait = new Map(), had = new Map(), downs = []; let lead = -1, half = -1, holding = new Map();
    const walls = t => { for (const b of Object.values(m.builds)) { if (b.kind === 'hearth') continue; const h = b.hp / b.maxHp, big = data.PIECES[b.kind].size; if (!big) { add('walls' + t); add('whp' + t, h); if (h < 0.7) add('worn' + t); } else { add('blds' + t); if (h < 0.7) add('bworn' + t); } } };
    const F = id => m.fighters.find(f => f.id === id), wOf = f => { const w = f.weapons[f.slot]; return w ? w.w : 'fists'; };
    while (m.phase !== 'over' && m.phase !== 'results') {
      for (const f of m.fighters) holding.set(f.id, f.mech ? null : wOf(f));
      stepMatch(m, botInputs(m, {})); if (m.phase === 'countdown') continue;
      const T = m.time - m.liveT, min = Math.min(9, Math.floor(T / 60));
      for (const e of m.events) {
        if (e.type === 'start') for (const f of m.fighters) born.set(f.id, 0);
        if (e.type === 'respawn') { born.set(e.id, T); if (!e.outpost) wait.set(e.id, T); }
        if (e.type === 'hit' && e.by && F(e.by) && F(e.id) && F(e.by).team !== F(e.id).team) { for (const id of [e.id, e.by]) if (wait.has(id)) { push('toFight', T - wait.get(id)); wait.delete(id); } const w = e.cause === 'melee' ? e.w : e.cause === 'arrow' && holding.get(e.by) === 'bow' ? 'bow' : null; if (w) add('dmg.' + w, e.amount); }
        if (e.type === 'death') {
          push('life', T - (born.get(e.id) || 0)); wait.delete(e.id); add('min.kill' + min); add('spilt', e.coins || 0);
          const by = e.by && holding.get(e.by), w = e.w === 'bow' && by !== 'bow' ? 'tower' : e.w; add('kill.' + w); add('fell.' + holding.get(e.id)); if (w === 'tower') add('by.tower'); if (w === 'ember') add('by.turret'); if (w === 'mortar') add('by.mortar'); if (w === 'slam' || w === 'bolt') add('by.mech');
          if (e.by) { add('pt'); add('pt.kill'); } for (const d of downs) if (T - d.t < 60) { if (e.byTeam === d.team) add('afterMine'); if (e.team === d.team) add('afterTheirs'); }
        }
        if (e.type === 'pieceBreak') { if (e.points) { add('pt', e.points); add('pt.build', e.points); } }
        if (e.type === 'hearthDown') { add('hearth'); add('min.hearth' + min); push('hearthAt', T); downs.push({ t: T, team: e.team }); if (e.points) { add('pt', e.points); add('pt.hearth', e.points); } }
        if (e.type === 'shipCall') add('ship'); if (e.type === 'heal') add('heal'); if (e.type === 'mechDown' && e.points) { add('pt', e.points); add('pt.golem', e.points); }
      }
      if (m.tick % 60) continue;
      add('min.on' + Math.min(9, min), m.tick % 3600 === 0 || !N['min.on' + min] ? (N['min.on' + min] ? 0 : 1) : 0);
      const now = new Set(); for (const b of Object.values(m.builds)) { if (b.kind === 'hearth') continue; now.add(b.id); if (!had.has(b.id)) { had.set(b.id, { k: b.kind, t: T }); add('b.' + b.kind); const key = 'f' + b.team + b.kind; if (!N[key]) { N[key] = 1; push('first.' + b.kind, T); } } }
      for (const [id, h] of had) if (!now.has(id) && !h.gone) { h.gone = 1; push('stood.' + h.k, T - h.t); add('lost.' + h.k); }
      if (Math.round(T) === 180) walls('3'); if (Math.round(T) === 300) walls('5');
      const sc = m.teams.slice().sort((a, b) => b.score - a.score); if (T > 120 && sc[0].score > sc[1].score && sc[0].id !== lead) { if (lead >= 0) add('leads'); lead = sc[0].id; } if (half < 0 && sc[0].score >= cfg.match.killsToWin / 2) half = sc[0].id;
      for (const f of m.fighters) {
        add('t.all'); if (!f.alive) { add('t.dead'); continue; } if (f.mech) continue; add('t.up'); const w = wOf(f); add('held.' + w); let d = 1e9; for (const g of m.fighters) if (g.alive && g.team !== f.team) d = Math.min(d, Math.hypot(g.x - f.x, g.y - f.y));
        if (d < 220) add('heldNear.' + w); if (d < 90) add('t.near'); else if (f.act && f.act.type === 'swing') add('t.gather'); else if (f.moving) add('t.walk'); if (m.tick % 600 === 0) { push('wood', f.wood); push('stone', f.stone); }
      }
    }
    walls('end'); const T = m.time - m.liveT; push('minutes', T / 60); for (const h of had.values()) if (!h.gone) push('stood.' + h.k, T - h.t);
    const sc = m.teams.map(t => t.score).sort((a, b) => b - a); push('lead', sc[0] - sc[1]); if (half >= 0) { add('half'); if (half === m.winner) add('halfWon'); }
    for (const t of new Set(downs.map(d => d.team))) { add('lostTeams'); if (t === m.winner) add('lostWon'); }
    for (const f of m.fighters) { push('earned', f.coinsEarned); push('left', f.coins); } for (const t of m.teams) { const a = Object.values(m.builds).find(b => b.kind === 'armory' && b.team === t.id); add('arm'); if (a && (a.level || 1) === 2) add('arm2'); if (a && a.level === 3) add('arm3'); }
    out.push({ n: N, l: L });
  }
  parentPort.postMessage(out);
}
