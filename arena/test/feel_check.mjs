// Three rules people feel at once (0.14.3), without a browser:  node test/feel_check.mjs
//   supply crates are solid once they've landed: nobody walks, sprints or rolls into one, it opens from beside it, and then it's out of the way;
//   sprinting out of a fight drains slowly, in one at the full rate; and a turret says which one fired and which way (its flash and its charge need it).
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { propAt } from '../src/shared/physics.js';
import { gridEdits, applyGrids } from '../src/shared/net.js';
let bad = 0; const ok = (v, what) => { console.log(`${v ? 'ok  ' : 'FAIL'} ${what}`); if (!v) bad++; };
const make = seed => { const m = createMatch({ seed, cfg: makeConfig({}), people: [{ name: 'A' }] }), me = m.fighters.find(f => f.ctrl === 'human'); m.phase = 'live'; m.countdown = 0; m.liveT = m.time; for (const f of m.fighters) if (f !== me) { f.alive = false; f.respawnT = 1e9; } me.shieldT = 0; return { m, me }; };
const N = { mx: 0, my: 0, aim: 0 };
let landed = 0, inside = 0, opened = 0, tight = 0, stuck = 0, netOK = true;
for (let seed = 1; seed <= 12; seed++) {
  const { m, me } = make(seed * 37), step = i => stepMatch(m, { [me.id]: { ...N, ...i } }), seen = {}; gridEdits(m, seen); const copy = m.map.prop.slice();
  me.coins = 500; step({ call: true }); const d = m.drops[0]; if (!d) { ok(false, `seed ${seed}: no crate`); continue; }
  for (let k = 0; k < 60 * 8 && d.state === 'flying'; k++) step({});
  const TS = m.map.tile, tx = Math.floor(d.x / TS), ty = Math.floor(d.y / TS); if (d.state === 'crate' && propAt(m.map, tx, ty)) landed++;
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if ((x || y) && m.map.sKind[(ty + y) * m.map.n + tx + x]) tight++;
  const fake = { map: { prop: copy } }; applyGrids(fake, { prop: gridEdits(m, seen).prop || [] }); if (!fake.map.prop[ty * m.map.n + tx]) netOK = false;
  for (let a = 0; a < 8; a++) for (const how of ['walk', 'sprint', 'roll']) {      // straight at it from every side
    const c = Math.cos(a * 0.785), s = Math.sin(a * 0.785); me.x = me.px = d.x - c * 20; me.y = me.py = d.y - s * 20; me.wx = me.wy = 0; me.stamina = 100; me.exhausted = false; me.rollT = 0; me.rollCd = -1; me.hp = 100; step({});
    for (let k = 0; k < 24; k++) { step({ mx: c, my: s, sprint: how === 'sprint', roll: how === 'roll' && k === 0 }); if (Math.abs(me.x - d.x) < 6 && me.y > d.y - 2 && me.y < d.y + 3) inside++; }
  }
  me.x = me.px = d.x; me.y = me.py = d.y + 10; me.rollT = 0; step({}); for (let k = 0; k < 60 * 4 && d.state === 'crate'; k++) step({ use: true });
  if (d.state === 'open' && !propAt(m.map, tx, ty)) opened++; else stuck++;
}
ok(landed === 12, `a crate that has landed is solid (${landed} of 12)`); ok(inside === 0, `nobody gets inside one, walking, sprinting or rolling at it from 8 sides (${inside})`);
ok(opened === 12, `it opens from beside it, and then you can walk there (${opened} of 12)`); ok(tight === 0, `it never lands against a wall or a building, where it could close a gap (${tight})`); ok(netOK, 'online, everyone is told');
{ const { m, me } = make(5), TS = m.map.tile; for (let i = 0; i < m.map.tiles.length; i++) m.map.tiles[i] = 0; m.map.prop.fill(0); me.x = me.px = m.map.cx - 300; me.y = me.py = m.map.cy;
  const run = secs => { me.stamina = 100; me.exhausted = false; for (let k = 0; k < secs * 60; k++) stepMatch(m, { [me.id]: { ...N, mx: Math.floor(k / 60) % 2 ? -1 : 1, sprint: true } }); return 100 - me.stamina; };
  m.time += 30; const calm = run(3); me.hurtT = m.time; const fight = run(3), F = m.cfg.fighter;
  ok(calm > 12 && calm < 30, `out of a fight, 3 s of sprinting takes ${calm.toFixed(0)} stamina`); ok(Math.abs(fight - F.sprintCost * 3) < 4, `in one, ${fight.toFixed(0)}`); }
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
