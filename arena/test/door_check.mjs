// DOORS bots put in their forts (doorSpot in shared/bots.js): two in most closed rings, each leading from inside to outside with nothing
// in the way for two tiles in front and behind. Bot matches, looked at every minute from the end of the safe start.
//   node test/door_check.mjs [matches]      (12 matches, about 40 s on 4 cores)
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { pieceAt } from '../src/shared/build.js';
import { blocksMove, nearestOpen } from '../src/shared/physics.js';
import { findPath } from '../src/shared/path.js';

function look(m, team, T) {
  const map = m.map, N = map.n, fo = map.forts[team], add = (k, v = 1) => { T[k] = (T[k] || 0) + v; }, ring = b => Math.max(Math.abs(b.tx - fo.tx), Math.abs(b.ty - fo.ty));
  const mine = Object.values(m.builds).filter(b => b.team === team && ring(b) <= 8), doors = mine.filter(b => b.kind === 'door'), free = (x, y) => !blocksMove(map, x, y, -1);
  if (mine.filter(b => b.kind === 'wall' || b.kind === 'stone').length < 8) return;
  // outside: what an enemy can walk to from 14 tiles off with the doors shut
  let far = null; for (let r = 14; r < 20 && !far; r++) for (const [ox, oy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) { const x = fo.tx + ox, y = fo.ty + oy; if (x > 2 && y > 2 && x < N - 3 && y < N - 3 && free(x, y)) { far = [x, y]; break; } }
  if (!far) return; const out = new Uint8Array(N * N), q = [far[1] * N + far[0]]; out[q[0]] = 1;
  for (let h = 0; h < q.length; h++) { const i = q[h], x = i % N, y = (i - x) / N; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + ox, b = y + oy, j = b * N + a; if (a < 1 || b < 1 || a >= N - 1 || b >= N - 1 || out[j] || !free(a, b) || Math.max(Math.abs(a - fo.tx), Math.abs(b - fo.ty)) > 20) continue; out[j] = 1; q.push(j); } }
  if (out[(fo.ty + 2) * N + fo.tx] || out[(fo.ty - 2) * N + fo.tx]) return;          // not closed (yet, or just now)
  add('rings'); add('doors', doors.length);
  for (const d of doors) if ([[1, 0], [0, 1]].some(([x, y]) => free(d.tx + x, d.ty + y) && free(d.tx - x, d.ty - y) && out[(d.ty + y) * N + d.tx + x] !== out[(d.ty - y) * N + d.tx - x])) add('good');
  for (const d of doors) { const [x, y] = Math.abs(d.tx - fo.tx) >= Math.abs(d.ty - fo.ty) ? [1, 0] : [0, 1]; if ([-2, -1, 1, 2].every(k => free(d.tx + x * k, d.ty + y * k))) add('clear'); }
  const a = Math.atan2(map.cy - fo.y, map.cx - fo.x), g = nearestOpen(map, fo.x + Math.cos(a) * 176, fo.y + Math.sin(a) * 176, team), s = nearestOpen(map, fo.x, fo.y + 24, team), way = findPath(map, s.x, s.y, g.x, g.y, 5, team);
  if (!way) { add('shut in'); return; } let len = 0, c = s; for (const p of way) { len += Math.hypot(p.x - c.x, p.y - c.y); c = p; } add('ways'); add('detour', len / Math.hypot(g.x - s.x, g.y - s.y));
}
function run(seed) {
  const T = {}, m = createMatch({ seed, cfg: makeConfig({ kills: 400 }) });
  while (m.phase !== 'live' || m.time - m.liveT < 420) { stepMatch(m, botInputs(m, {})); if (m.phase === 'live' && m.tick % 3600 === 0 && m.time - m.liveT > 115) for (const t of m.teams) if (t.hearth) look(m, t.id, T); if (m.phase === 'over') break; }
  return T;
}
if (!isMainThread) parentPort.on('message', s => parentPort.postMessage(run(s)));
else {
  const N = +process.argv[2] || 12, T = {}; let next = 0, bad = 0;
  await Promise.all(Array.from({ length: Math.min(N, availableParallelism()) }, () => new Promise((done, no) => { const w = new Worker(new URL(import.meta.url)); const give = () => { if (next >= N) { w.terminate(); done(); return; } w.once('message', r => { for (const k in r) T[k] = (T[k] || 0) + r[k]; give(); }); w.postMessage(7 * (++next)); }; w.on('error', no); give(); })));
  const ok = (v, s) => { console.log((v ? 'ok       ' : 'PROBLEM: ') + s); if (!v) bad++; };
  ok(T.doors / T.rings >= 1.4, `${(T.doors / T.rings).toFixed(2)} doors in a closed ring (1.06 before 0.13), over ${T.rings} looks`);
  ok(T.good / T.doors > 0.85, `${Math.round(100 * T.good / T.doors)}% of them lead from inside to outside`);
  ok(T.clear / T.doors > 0.8, `${Math.round(100 * T.clear / T.doors)}% have nothing in the way for two tiles in front and behind`);
  ok(T.detour / T.ways < 1.6, `the way out is ${(T.detour / T.ways).toFixed(2)} times a straight line (1.86 before)`);
  ok((T['shut in'] || 0) / T.rings < 0.02, `a team shut in by its own walls in ${T['shut in'] || 0} looks`);
  console.log(bad ? `${bad} problem(s)` : 'Doors are where they help'); process.exit(bad ? 1 : 0);
}
