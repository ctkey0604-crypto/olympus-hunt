// Checks the online sync (shared/net.js): a copy of a match kept up only by the edits the server would send stays
// identical to the real thing, and measures how big the updates are.
//   node test/net_check.mjs
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { syncCopy, diff, apply, keyframe, fromKeyframe, gridEdits, applyGrids } from '../src/shared/net.js';

const m = createMatch({ seed: 77, cfg: makeConfig({}) });
for (let i = 0; i < 60 * 30; i++) stepMatch(m, botInputs(m, {}));
const kfText = JSON.stringify(keyframe(m)), kf = JSON.parse(kfText);   // what goes down the wire
const mirror = fromKeyframe(kf);
let last = syncCopy(m), seen = {}; gridEdits(m, seen);
let bytes = 0, n = 0, worst = 0, bad = 0;
for (let t = 0; t < 60 * 120; t++) {
  stepMatch(m, botInputs(m, {}));
  if (t % 3) continue;
  const cur = syncCopy(m), ops = diff(last, cur), grids = gridEdits(m, seen);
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
console.log(bad ? `${bad} mismatch(es)` : 'the copy stayed identical');
process.exit(bad ? 1 : 0);
