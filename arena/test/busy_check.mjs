// A player's teammates get on with it (Connor, 26 Dec: "sometimes they don't do anything ... like set an armory down or work on getting more quarries or
// lumber yards out"), without a browser:  node test/busy_check.mjs
//   with a player who stands about at home or right by the fire, or wanders, their team has its first buildings about as soon as the others, and nobody stands still for long.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
const KINDS = ['armory', 'mill', 'quarry', 'tower'], END = 260;
if (isMainThread) {
  const R = (await Promise.all([0, 1, 2, 3].map(k => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: k }); w.on('message', ok); w.on('error', no); })))).flat();
  let bad = 0; const ok = (v, what) => { console.log(`${v ? 'ok  ' : 'FAIL'} ${what}`); if (!v) bad++; }, med = L => L.slice().sort((a, b) => a - b)[L.length >> 1];
  for (const who of ['stands at home', 'wanders', 'stands by the fire']) {
    const Q = R.filter(r => r.who === who), at = (k, mine) => Q.flatMap(r => mine ? [r.first.mate[k] ?? END] : r.first.foes.map(f => f[k] ?? END));
    ok(KINDS.every(k => med(at(k, true)) < med(at(k, false)) + 45), `the player ${who}; first ${KINDS.map(k => `${k} ${med(at(k, true)).toFixed(0)} s (others ${med(at(k, false)).toFixed(0)})`).join(', ')}`);
    const none = Q.reduce((a, r) => a + KINDS.filter(k => r.first.mate[k] === undefined).length, 0); ok(none <= 2, `of ${Q.length * KINDS.length} of those on their team, ${none} not up within ${END} s`);
    const still = 100 * Q.reduce((a, r) => a + r.still, 0) / Q.reduce((a, r) => a + r.up, 0); ok(still < 3.5, `their teammates stand still for over a second ${still.toFixed(1)}% of the time`);
  }
  // (every fort a full ring, with room inside for a tower: the posts it starts with counted as walls, and one in five came out too small for one)
  const forts = R.flatMap(r => [r.first.mate, ...r.first.foes]), bare = forts.filter(f => f.tower === undefined).length; ok(bare <= 3, `of ${forts.length} forts, ${bare} had no tower within ${END} s`);
  console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
} else {
  const out = [];
  for (let i = workerData; i < 24; i += 4) {
    const who = ['stands at home', 'wanders', 'stands by the fire'][(i >> 2) % 3], m = createMatch({ seed: 4000 + i * 17, cfg: makeConfig({}), people: [{ name: 'P' }] }), h = m.fighters.find(f => f.ctrl === 'human'), fo = m.map.forts[h.team], first = m.teams.map(() => ({})), at = new Map(); let still = 0, up = 0, g = null, gt = 0;
    while (m.phase !== 'over' && !(m.phase === 'live' && m.time - m.liveT > END)) {
      const inp = botInputs(m, {}); if (!g || m.time > gt) { g = who === 'wanders' ? { x: m.map.cx + ((m.tick * 7919) % 600) - 300, y: m.map.cy + ((m.tick * 104729) % 600) - 300 } : who === 'stands by the fire' ? { x: fo.x, y: fo.y + 16 } : { x: fo.x + 30, y: fo.y + 40 }; gt = m.time + 8; }
      const d = Math.hypot(g.x - h.x, g.y - h.y), a = Math.atan2(g.y - h.y, g.x - h.x); inp[h.id] = { mx: d > 6 ? Math.cos(a) : 0, my: d > 6 ? Math.sin(a) : 0, aim: a };
      stepMatch(m, inp); if (m.phase !== 'live') continue;
      for (const e of m.events) if (e.type === 'build' && first[e.team][e.kind] === undefined) first[e.team][e.kind] = m.time - m.liveT;
      if (m.tick % 15 === 0) for (const f of m.fighters) { if (f === h || f.team !== h.team || !f.alive) continue; up++; const s = at.get(f.id); if (!s || Math.hypot(f.x - s.x, f.y - s.y) > 6 || f.act || f.mech) at.set(f.id, { x: f.x, y: f.y, t: m.time }); else if (m.time - s.t > 1) still++; }
    }
    out.push({ who, first: { mate: first[h.team], foes: first.filter((_, t) => t !== h.team) }, still, up });
  }
  parentPort.postMessage(out);
}
