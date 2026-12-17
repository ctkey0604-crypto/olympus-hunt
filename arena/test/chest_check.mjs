// Chests are solid: nobody walks through one, bots still open them and nobody gets stuck on one.
//   node test/chest_check.mjs [seeds]   (about a minute)
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { PROP_BOX } from '../src/shared/physics.js';

const N = +(process.argv[2] || 4);
let fails = 0, opened = 0, stuck = 0, stuckByChest = 0, inside = 0;
const fail = msg => { fails++; console.log('  FAIL', msg); };
for (let i = 0; i < N; i++) {
  const pt = i % 2 ? { teams: 2, teamSize: 4 } : { teams: 3, teamSize: 6 };
  const seed = 1000 + i * 7919 + pt.teams * 31 + pt.teamSize;
  const cfg = makeConfig({ kills: 50, ...pt, skill: 'normal' }), m = createMatch({ seed, cfg });
  const TS = m.map.tile, seen = new Map();
  while (m.phase !== 'over' && m.time < cfg.match.timeLimit + 60) {
    stepMatch(m, botInputs(m, {}));
    for (const e of m.events) if (e.type === 'chest') opened++;
    if (m.tick % 15 === 0) for (const f of m.fighters) {
      if (!f.alive || f.rollT > 0) continue;
      for (const c of m.chests) {
        const tx = Math.floor(c.x / TS) * TS, ty = Math.floor(c.y / TS) * TS;
        const bx0 = tx + PROP_BOX[0], by0 = ty + PROP_BOX[1], bx1 = tx + PROP_BOX[2], by1 = ty + PROP_BOX[3];
        const cx = Math.max(bx0, Math.min(bx1, f.x)), cy = Math.max(by0, Math.min(by1, f.y));
        if (Math.hypot(f.x - cx, f.y - cy) < f.r - 0.75) { inside++; if (inside < 4) fail(`seed ${seed} t${m.time.toFixed(1)}: ${f.name} stands in a chest at ${c.x | 0},${c.y | 0}`); }
      }
    }
    if (m.tick % 60 === 0 && m.phase === 'live') for (const f of m.fighters) {
      const b = f.bot;
      if (!f.alive || !b || ['gather', 'build', 'heal'].includes(b.mode) || b.gkind === 'drop') { seen.delete(f.id); continue; }
      const s = seen.get(f.id);
      if (!s || Math.hypot(f.x - s.x, f.y - s.y) > 16) seen.set(f.id, { x: f.x, y: f.y, t: m.time });
      else if (m.time - s.t > 25 && !s.told) {
        s.told = true; stuck++;
        const c = m.chests.find(c2 => Math.hypot(c2.x - f.x, c2.y - f.y) < 24);
        if (c) stuckByChest++;
        console.log(`  stuck: seed ${seed} t${m.time.toFixed(0)} ${f.name} at ${f.x | 0},${f.y | 0} mode ${b.mode} goal ${b.gkind || '-'}${c ? ` (a chest ${Math.hypot(c.x - f.x, c.y - f.y).toFixed(0)} px away, ${c.opened ? 'open' : 'shut'})` : ''}`);
      }
    }
  }
}
console.log(`chests opened ${opened} · bots stuck ${stuck} (by a chest ${stuckByChest}) · times inside a chest ${inside}`);
if (stuckByChest) fail(`${stuckByChest} bots stuck by a chest`);
if (!opened) fail('no chest was opened');
console.log(fails ? `${fails} FAILED` : 'Chest checks passed');
process.exit(fails ? 1 : 0);
