// Spell scrolls (SPELLS in data.js, castSpell / fireballBurst in combat.js): each one does what it says, a fireball
// smashes stone, scrolls turn up as often as planned, and bots use them in a match.
//   node test/spell_check.mjs
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { addPiece, pieceAt } from '../src/shared/build.js';
import { hurt } from '../src/shared/combat.js';
import { rollItems, shipItems, oldPage } from '../src/shared/loot.js';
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
{ // a fireball at an enemy stone wall
  const { m, me } = fresh(); const TS = m.map.tile, foe = m.fighters.find(f => f.team !== me.team).team;
  const tx = Math.floor(me.x / TS) + 3, ty = Math.floor(me.y / TS);
  addPiece(m, tx, ty, 'stone', foe); const w = pieceAt(m, tx, ty), hp0 = w.hp;
  cast(m, me, 'fireball', 0);
  for (let i = 0; i < 60; i++) stepMatch(m, {});
  const now = pieceAt(m, tx, ty);
  console.log('fireball on a stone wall:', hp0, '->', now ? Math.round(now.hp) : 'down');
  expect(!now || hp0 - now.hp >= SPELLS.fireball.stone * 0.9, 'a fireball should smash stone');
}
{ // the mortar: it comes down on the spot, over a wall, a second later; hurts who is there, most in the middle, and nothing that's built
  const S = SPELLS.mortar, throwAt = (to, setup) => { const { m, me } = fresh(); me.x = me.px = m.map.cx; me.y = me.py = m.map.cy + 60; const foe = m.fighters.find(f => f.team !== me.team); if (setup) setup(m, me, foe); me.spell = 'mortar';
    let land = null, t = 0; stepMatch(m, { [me.id]: { cast: true, aim: 0, to: typeof to === 'function' ? to(me, foe) : to } }); const from = { x: me.x, y: me.y }, sh = m.projectiles.find(p => p.kind === 'mortar');
    for (let i = 1; i < 120 && !land; i++) { stepMatch(m, {}); t = i / 60; land = m.events.find(e => e.type === 'mortar') || null; } return { m, me, foe, land, t, from, sh }; };
  const at = (x, y) => (m, me, foe) => { Object.assign(foe, { x: me.x + x, y: me.y + y, px: me.x + x, py: me.y + y, hp: foe.maxHp, armor: 0, shieldT: 0 }); };
  const spot = (x, y) => me => ({ x: me.x + x, y: me.y + y });
  let r = throwAt(spot(90, -70), at(90, -70)); const mid = r.foe.maxHp - r.foe.hp;
  expect(r.land && Math.hypot(r.land.x - r.from.x - 90, r.land.y - r.from.y + 70) < 2, 'it should come down on the spot picked'); expect(Math.abs(r.t - S.air) < 0.06 && !r.me.spell, 'a second after it goes up, and the scroll is used up');
  expect(r.sh.tx === r.land.x && r.sh.ty === r.land.y, 'where it lands is known (and shown) from the start');
  r = throwAt(spot(90, -70), at(90 + 30, -70)); const rim = r.foe.maxHp - r.foe.hp; r = throwAt(spot(90, -70), at(90 + 60, -70)); const off = r.foe.maxHp - r.foe.hp;
  console.log(`mortar: ${mid} in the middle, ${rim} near the rim, ${off} outside it, ${r.t.toFixed(2)} s in the air`); expect(mid === S.dmg && rim < mid && rim >= S.edge && !off, 'most in the middle, less at the rim, nothing outside');
  r = throwAt(spot(400, 300)); expect(Math.abs(Math.hypot(r.land.x - r.from.x, r.land.y - r.from.y) - S.range) < 2 && Math.abs(Math.atan2(r.land.y - r.from.y, r.land.x - r.from.x) - Math.atan2(300, 400)) < 0.02, 'too far: as far as it goes, that way');
  // walls in between don't stop it, and it does nothing to them, a door or a Hearth
  let kinds; r = throwAt(spot(64, 0), (m, me, foe) => { const TS = m.map.tile, tx = Math.floor(me.x / TS), ty = Math.floor(me.y / TS); kinds = ['wall', 'stone', 'door'].map((k, i) => addPiece(m, tx + 2, ty - 1 + i, k, foe.team)); kinds.push(addPiece(m, tx + 4, ty - 1, 'wall', foe.team)); at(64, 0)(m, me, foe); });
  expect(r.foe.hp < r.foe.maxHp && kinds.every(b => b.hp === b.maxHp), 'over a wall, and not at the wall');
  // a player's page can send anything
  for (const bad of [undefined, null, 7, 'x', [], {}, { x: NaN, y: 1 }, { x: '5', y: '5' }, { x: 1e308, y: 1e308 }, { x: -1e308, y: 0 }, { x: Infinity, y: 0 }]) { r = throwAt(bad); expect(r.land && Number.isFinite(r.land.x) && Number.isFinite(r.land.y) && Math.hypot(r.land.x - r.from.x, r.land.y - r.from.y) <= S.range + 2, 'nonsense for a spot: still a fair throw (' + JSON.stringify(bad) + ')'); }
  // your own side is safe, you too
  r = throwAt(spot(0, 0), (m, me) => { me.hp = me.maxHp; }); expect(r.me.hp === r.me.maxHp, 'it never hurts whoever threw it');
}
{ // bots: how many shells thrown the way a tap throws them (half of the way they'll have gone by then) they get out from under, coming at you
  let hit = 0, n = 0;
  for (let k = 0; k < 60; k++) {
    const { m, me } = fresh(); me.x = me.px = m.map.cx; me.y = me.py = m.map.cy + 60; me.hp = me.maxHp = 1e6; const foe = m.fighters.filter(f => f.team !== me.team)[k % 12]; Object.assign(foe, { x: me.x + 110, y: me.y - 10 + k % 20, px: me.x + 110, py: me.y, hp: 1e6, maxHp: 1e6, shieldT: 0 }); foe.weapons[0] = { w: 'sword', r: 0 };
    for (let i = 0; i < 60 * 4; i++) { const I = botInputs(m, {}); I[me.id] = { aim: 0 }; if (i === 20) { me.spell = 'mortar'; const l = SPELLS.mortar.air * 30; I[me.id] = { cast: true, aim: 0, to: { x: foe.x + (foe.x - foe.px) * l, y: foe.y + (foe.y - foe.py) * l } }; } stepMatch(m, I); const e = m.events.find(v => v.type === 'mortar'); if (e) { n++; if (m.events.some(v => v.type === 'hit' && v.w === 'mortar' && v.id === foe.id)) hit++; break; } }
  }
  console.log(`a bot coming at you: ${hit} of ${n} hit it`); expect(n >= 50 && hit > n * 0.15 && hit < n * 0.9, 'bots should get out of the ring sometimes, not always');
}
{ // how often scrolls turn up
  const { m } = fresh(); const n = 4000, rate = f => { let k = 0; for (let i = 0; i < n; i++) if (f().some(it => it.k === 'spell')) k++; return k / n; };
  const big = rate(() => rollItems(m, 'big')), chest = rate(() => rollItems(m, 'chest')), ship = rate(() => shipItems(m));
  { const o = fresh(), it = m2 => { let k = 0; for (let i = 0; i < 400; i++) k += rollItems(m2, 'big').filter(x => x.k === 'spell' && x.s === 'mortar').length; return k; }, had = it(o.m); o.me.spell = 'mortar'; o.m.loot.push({ id: 1e6, x: 0, y: 0, item: { k: 'spell', s: 'mortar' }, t: 0 }); oldPage(o.m);
    expect(had > 0 && !it(o.m) && o.me.spell === 'fireball' && !o.m.loot.some(l => l.item.s === 'mortar'), 'with someone on an old page in the match, no Mortars'); }
  console.log(`scrolls: golden chests ${(big * 100).toFixed(0)}% · supply crates ${(ship * 100).toFixed(0)}% · chests ${(chest * 100).toFixed(1)}%`);
  expect(big > chest && ship > chest && big > ship, 'most at the middle, less in crates, rarely in chests');
}
{ // bots use them
  const m = createMatch({ seed: 9, cfg: makeConfig({}) }); let casts = {};
  for (const f of m.fighters) f.spell = ['mend', 'fireball', 'blink', 'ward', 'frost', 'mortar'][f.id % 6];
  for (let t = 0; t < 60 * 60 * 4; t++) { stepMatch(m, botInputs(m, {})); for (const e of m.events) if (e.type === 'cast') casts[e.s] = (casts[e.s] || 0) + 1; }
  console.log('bots cast:', JSON.stringify(casts));
  expect(casts.mortar && Object.keys(casts).length >= 3, 'bots should use their scrolls');
}
console.log(problems ? `${problems} problem(s)` : 'Spells work');
process.exit(problems ? 1 : 0);
