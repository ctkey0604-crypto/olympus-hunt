// A new player's first match (m.lesson, set by guide.js): enemies leave them alone until they're ready, their team leaves them a gap in the wall and, for a while, the
// Armory, and closes everything else. No browser, about 40 s: node test/lesson_check.mjs
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { createMatch, stepMatch } from '../src/shared/match.js'; import { makeConfig } from '../src/shared/config.js'; import { botInputs, sealJobs } from '../src/shared/bots.js'; import { pieceAt } from '../src/shared/build.js'; import { walkableTile } from '../src/shared/physics.js';
const N = 16, SECS = 170;
function play(seed, lesson) {
  const m = createMatch({ seed, cfg: makeConfig({ foes: 'gentle', land: 'green', teamSize: 6 }), people: [{ name: 'New', lv: 1 }] }), me = m.fighters.find(f => f.ctrl === 'human'), fo = m.map.forts[me.team], n = m.map.n, R = { lesson, hurt: 0, falls: 0, atGap: 0, closed: 0, armory: 0, later: 0, lead: 0 };
  const gap = [[-1, 0], [1, 0], [0, 1], [0, -1]].map(([ax, ay]) => [-1, 0, 1].map(k => [fo.tx + ax * 5 + ay * k, fo.ty + ay * 5 + ax * k])).find(L => L.every(([x, y]) => walkableTile(m.map, x, y) && !pieceAt(m, x, y))), ids = gap.map(([x, y]) => y * n + x), has = () => Object.values(m.builds).some(b => b.team === me.team && b.kind === 'armory'); let hp = me.hp, up = true, seen = false; const ang = (seed % 8) * Math.PI / 4;
  while (m.phase !== 'over' && (m.phase !== 'live' || m.time - m.liveT < SECS)) {
    const t = m.phase === 'live' ? m.time - m.liveT : 0, go = t > 8 && Math.hypot(me.x - fo.x, me.y - fo.y) < 210 ? 1 : 0; if (lesson && m.phase === 'live') m.lesson = { id: me.id, team: me.team, calm: true, gap: ids, armory: t < 75 };
    const I = botInputs(m, {}); I[me.id] = { mx: go * Math.cos(ang), my: go * Math.sin(ang), aim: ang };   // (walks out to where the trees begin, and stands there)
    stepMatch(m, I); if (me.hp < hp) R.hurt += hp - me.hp; hp = me.hp; if (up && !me.alive) R.falls++; up = me.alive;
    if (t > 70 && !seen) { seen = true; R.atGap = gap.filter(([x, y]) => pieceAt(m, x, y)).length; R.closed = sealJobs(m, me.team, 1, ids).sealed ? 1 : 0; R.armory = has() ? 1 : 0; }
  }
  const S = m.teams.map(t => t.score); R.later = has() ? 1 : 0; R.lead = S[me.team] - Math.max(...S.filter((_, i) => i !== me.team)); return R;
}
if (!isMainThread) { const L = []; for (let s = workerData; s < N; s += 4) { L.push(play(977 * (s + 1), true)); if (s < N / 2) L.push(play(977 * (s + 1), false)); } parentPort.postMessage(L); } else {
  let bad = 0; const ok = (v, t) => { console.log(v ? 'ok  ' : 'FAIL', t); if (!v) bad++; }, R = (await Promise.all([0, 1, 2, 3].map(k => new Promise((d, no) => { const w = new Worker(new URL(import.meta.url), { workerData: k }); w.on('message', d); w.on('error', no); })))).flat(), sum = (L, k) => L.reduce((a, r) => a + r[k], 0), T = R.filter(r => r.lesson), W = R.filter(r => !r.lesson);
  for (const [k, L] of [['an ordinary match', W], ['a first match', T]]) console.log(`     ${k}: ${L.length} played, the new player fell ${sum(L, 'falls')} times and lost ${Math.round(sum(L, 'hurt') / L.length)} health; their team ahead by ${(sum(L, 'lead') / L.length).toFixed(1)} after ${SECS} s`);
  ok(sum(T, 'falls') <= 1, 'somebody who only stands about isn’t taken down'); ok(!sum(T, 'atGap'), 'the team leaves the gap in the wall'); ok(sum(T, 'closed') >= N * 0.85, `and has closed the rest of it (${sum(T, 'closed')} of ${N})`); ok(!sum(T, 'armory') && sum(T, 'later') >= N * 0.85, `and the Armory, for a while: then they build it themselves (${sum(T, 'later')} of ${N})`); ok(sum(T, 'lead') / N > -7, 'and isn’t left far behind');
  console.log(bad ? `${bad} FAILED` : 'A first match is a gentle one'); process.exit(bad ? 1 : 0);
}
