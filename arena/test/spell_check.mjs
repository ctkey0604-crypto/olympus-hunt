// Spell scrolls (SPELLS in data.js, castSpell / fireballBurst in combat.js): each one does what it says, a fireball
// smashes stone, scrolls turn up as often as planned, and bots use them in a match.
//   node test/spell_check.mjs
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { addPiece, pieceAt } from '../src/shared/build.js';
import { hurt } from '../src/shared/combat.js';
import { rollItems, shipItems } from '../src/shared/loot.js';
import { SPELLS } from '../src/shared/data.js';
let problems = 0;
const expect = (ok, s) => { if (!ok) { problems++; console.log('PROBLEM: ' + s); } };
function fresh() {
  const m = createMatch({ seed: 3, cfg: makeConfig({}), people: [{ name: 'P' }] });
  while (m.phase !== 'live') stepMatch(m, {});
  m.liveT = -999;                                         // (past the safe start)
  const me = m.fighters.find(f => f.ctrl === 'human');
  for (const f of m.fighters) if (f !== me) { f.x = 50000; f.y = 50000; }
  return { m, me };
}
const cast = (m, me, s, aim = 0) => { me.spell = s; me.aim = aim; stepMatch(m, { [me.id]: { cast: true, aim } }); stepMatch(m, { [me.id]: { aim } }); };
{ const { m, me } = fresh(); me.hp = 20; cast(m, me, 'mend'); console.log('mending: 20 ->', me.hp); expect(me.hp >= 85 && !me.spell, 'mending should heal a lot and be used up'); }
{ const { m, me } = fresh(); cast(m, me, 'ward'); const h = me.hp; hurt(m, me, 40, null, 'test'); console.log('ward: a 40 hit took', h - me.hp - 0, '(armor aside)'); expect(h - me.hp <= 21, 'a ward should halve damage'); }
{ const { m, me } = fresh(); const foe = m.fighters.find(f => f.team !== me.team); foe.x = me.x + 30; foe.y = me.y; cast(m, me, 'frost'); expect(m.time < foe.slowT, 'frost should slow an enemy close by'); console.log('frost: enemy slowed for', (foe.slowT - m.time).toFixed(1), 's'); }
{ const { m, me } = fresh(); const x0 = me.x; cast(m, me, 'blink', 0); console.log('blink: moved', Math.round(me.x - x0), 'px'); expect(me.x - x0 > 40, 'blink should jump forward'); }
{ // through a wall, onto somebody: they're hurt and thrown back
  const { m, me } = fresh(), TS = m.map.tile, foe = m.fighters.find(f => f.team !== me.team), n = m.map.n, tx = Math.floor(me.x / TS), ty = Math.floor(me.y / TS);
  for (let y = ty - 3; y <= ty + 3; y++) for (let x = tx - 1; x < tx + 13; x++) { m.map.tiles[y * n + x] = 0; if (m.map.prop) m.map.prop[y * n + x] = 0; }
  addPiece(m, tx + 3, ty, 'stone', foe.team); foe.x = me.x + 145; foe.y = me.y; const hp = foe.hp, x0 = me.x; cast(m, me, 'blink', 0);
  console.log('blink through a stone wall: moved', Math.round(me.x - x0), 'px; the enemy there lost', Math.round(hp - foe.hp)); expect(me.x - x0 > 120 && foe.hp < hp && pieceAt(m, tx + 3, ty), 'a blink goes through walls and hurts whoever is there');
  addPiece(m, Math.floor(me.x / TS) + 4, ty, 'stone', foe.team); m.map.tiles[ty * n + Math.floor(me.x / TS) + 2] = 8; const x1 = me.x; cast(m, me, 'blink', 0); expect(me.x - x1 < 32, 'but never past a cliff');
}
{ // a fireball at an enemy stone wall
  const { m, me } = fresh(); const TS = m.map.tile, foe = m.fighters.find(f => f.team !== me.team).team;
  const tx = Math.floor(me.x / TS) + 3, ty = Math.floor(me.y / TS);
  addPiece(m, tx, ty, 'stone', foe); const w = pieceAt(m, tx, ty), hp0 = w.hp;
  cast(m, me, 'fireball', 0);
  expect(me.spell === 'fireball' && me.act, 'a fireball gathers first'); for (let i = 0; i < 80; i++) stepMatch(m, {}); expect(!me.spell, 'and then the scroll is gone');
  const now = pieceAt(m, tx, ty);
  console.log('fireball on a stone wall:', hp0, '->', now ? Math.round(now.hp) : 'down');
  expect(!now || hp0 - now.hp >= SPELLS.fireball.stone * 0.9, 'a fireball should smash stone');
}
{ // it goes where you aimed when you pressed, wherever you turn while it gathers
  const { m, me } = fresh(); me.spell = 'fireball'; stepMatch(m, { [me.id]: { cast: true, aim: 1 } }); let p = null; for (let i = 0; i < 30 && !p; i++) { stepMatch(m, { [me.id]: { aim: -2 } }); p = m.projectiles.find(q => q.kind === 'fireball'); } expect(p && Math.abs(Math.atan2(p.vy, p.vx) - 1) < 0.01, 'a fireball goes where it was aimed');
}
{ // a roll calls it off, and the scroll is kept; it throws people back
  const { m, me } = fresh(); cast(m, me, 'fireball', 0); stepMatch(m, { [me.id]: { aim: 0, roll: true, mx: 1 } }); for (let i = 0; i < 40; i++) stepMatch(m, {}); expect(me.spell === 'fireball' && !me.act, 'a roll calls a fireball off and keeps the scroll');
}
{ // how often scrolls turn up
  const { m } = fresh(); const n = 4000, rate = f => { let k = 0; for (let i = 0; i < n; i++) if (f().some(it => it.k === 'spell')) k++; return k / n; };
  const big = rate(() => rollItems(m, 'big')), chest = rate(() => rollItems(m, 'chest')), ship = rate(() => shipItems(m));
  console.log(`scrolls: golden chests ${(big * 100).toFixed(0)}% · supply crates ${(ship * 100).toFixed(0)}% · chests ${(chest * 100).toFixed(1)}%`);
  expect(big > chest && ship > chest && big > ship, 'most at the middle, less in crates, rarely in chests');
}
{ // bots use them
  const m = createMatch({ seed: 9, cfg: makeConfig({}) }); let casts = {};
  for (const f of m.fighters) f.spell = ['mend', 'fireball', 'blink', 'ward', 'frost'][f.id % 5];
  for (let t = 0; t < 60 * 60 * 4; t++) { stepMatch(m, botInputs(m, {})); for (const e of m.events) if (e.type === 'cast') casts[e.s] = (casts[e.s] || 0) + 1; }
  console.log('bots cast:', JSON.stringify(casts));
  expect(casts.fireball && Object.keys(casts).length >= 3, 'bots should use their scrolls');
}
console.log(problems ? `${problems} problem(s)` : 'Spells work');
process.exit(problems ? 1 : 0);
