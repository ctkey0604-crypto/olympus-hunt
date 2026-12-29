// Checks the online sync (shared/net.js): a copy of a match kept up only by the edits the server would send stays
// identical to the real thing, and measures how big the updates are.
//   node test/net_check.mjs
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { syncCopy, diff, follow, apply, keyframe, fromKeyframe, gridEdits, applyGrids } from '../src/shared/net.js';

const m = createMatch({ seed: 77, cfg: makeConfig({}) });
for (let i = 0; i < 60 * 30; i++) stepMatch(m, botInputs(m, {}));
const kfText = JSON.stringify(keyframe(m)), kf = JSON.parse(kfText);   // what goes down the wire
const mirror = fromKeyframe(kf);
let last = syncCopy(m), kept = syncCopy(m), tA = 0, tB = 0, seen = {}; gridEdits(m, seen);
const sortedAll = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);
let bytes = 0, n = 0, worst = 0, bad = 0;
for (let t = 0; t < 60 * 120; t++) {
  stepMatch(m, botInputs(m, {}));
  if (t % 3) continue;
  const t0 = performance.now(), cur = syncCopy(m), old = diff(last, cur), t1 = performance.now(), ops = follow(kept, m); tA += t1 - t0; tB += performance.now() - t1; const grids = gridEdits(m, seen);
  const flat = L => L.map(o => JSON.stringify(o[2] === 1 ? [o[0], Object.fromEntries(Object.entries(o[1]).sort()), 1] : o)).sort().join('\n'); if (flat(old) !== flat(ops)) { bad++; if (bad < 3) console.log('the walk says otherwise:', flat(old).slice(0, 300), '\n vs', flat(ops).slice(0, 300)); }
  const msg = JSON.stringify({ t: 'd', ops, grids });
  bytes += msg.length; n++; worst = Math.max(worst, msg.length);
  const got = JSON.parse(msg);
  apply(mirror, got.ops); applyGrids(mirror, got.grids);
  last = cur;
  if (t % 300 === 0) {
    const sorted = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);
    const a = sorted(syncCopy(mirror)), b = sorted(cur);
    if (a !== b) { bad++; if (bad < 3) { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { console.log('differs near:', a.slice(i - 80, i + 80), '\n vs', b.slice(i - 80, i + 80)); break; } } }
    for (const g of ['tiles', 'sKind', 'sTeam', 'worn']) if (mirror.map[g].some((v, i) => v !== m.map[g][i])) { bad++; console.log('grid differs', g); }
  }
}
console.log(`keyframe ${(kfText.length / 1024).toFixed(0)} KB · updates avg ${(bytes / n / 1024).toFixed(2)} KB, worst ${(worst / 1024).toFixed(1)} KB, ${(bytes / n * 20 / 1024).toFixed(0)} KB/s at 20 a second`);
console.log(`what changed, worked out: ${(tA / n).toFixed(3)} ms with a copy of everything, ${(tB / n).toFixed(3)} in one walk`); if (sortedAll(last) !== sortedAll(kept)) { bad++; console.log('what the walk keeps isn’t what there is'); }
console.log(bad ? `${bad} mismatch(es)` : 'the copy stayed identical');
process.exit(bad ? 1 : 0);
