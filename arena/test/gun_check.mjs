// The Mortar you build (BUILDINGS.mortar in data.js; manMortar, useMortar, mortarBurst in combat.js): where it may stand, getting on and off,
// loading, where it lands and whom it hurts, and that nothing a page sends, or an old page in the match, breaks it.
//   node test/gun_check.mjs          (the real page: mortar_check.mjs)
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch, useTarget } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { addPiece, buildCheck, removePiece } from '../src/shared/build.js';
import { manMortar, manning } from '../src/shared/combat.js';
import { oldPage } from '../src/shared/loot.js';
import { BUILDINGS, PIECES } from '../src/shared/data.js';
let problems = 0; const S = BUILDINGS.mortar;
const expect = (ok, s) => { if (!ok) problems++; console.log(`${ok ? 'ok  ' : 'PROBLEM:'} ${s}`); };
function fresh(seed = 3) {
  const m = createMatch({ seed, cfg: makeConfig({}), people: [{ name: 'P' }] }); while (m.phase !== 'live') stepMatch(m, {});
  m.liveT = -999; const me = m.fighters.find(f => f.ctrl === 'human');
  for (const f of m.fighters) if (f !== me) { f.x = f.px = 50000; f.y = f.py = 50000; }
  return { m, me };
}
const at = (f, x, y) => { f.x = f.px = x; f.y = f.py = y; };
// a mortar of mine on open ground, me at it and loaded
function gun(seed) {
  const { m, me } = fresh(seed), TS = m.map.tile, tx = Math.floor(m.map.cx / TS) - 1, ty = Math.floor((m.map.cy + 60) / TS), b = addPiece(m, tx, ty, 'mortar', me.team, 1, me.id), c = { x: (tx + 1) * TS, y: (ty + 1) * TS };
  at(me, c.x, c.y + 23); stepMatch(m, {}); const step = (I = {}) => stepMatch(m, { [me.id]: { aim: 0, ...I } }); step({ use: true }); for (let i = 0; i < 40; i++) step();
  const foe = m.fighters.find(f => f.team !== me.team);
  const fire = (to, each) => { let land = null, t = 0, hits = []; step({ cast: true, to: typeof to === 'function' ? to(c) : to }); const sh = m.projectiles.find(p => p.kind === 'mortar'); for (let i = 1; sh && i < 90 && !land; i++) { if (each) each(); step(); t = i / 60; hits.push(...m.events.filter(e => e.type === 'hit')); land = m.events.find(e => e.type === 'mortar') || null; } return { sh, land, t, hits }; };
  return { m, me, b, c, foe, step, fire };
}
const put = (g, x, y) => () => { Object.assign(g.foe, { alive: true, hp: g.foe.maxHp, armor: 0, shieldT: 0, act: null }); at(g.foe, g.c.x + x, g.c.y + y); };
const spot = (x, y) => c => ({ x: c.x + x, y: c.y + y });

{ // where it may stand
  const { m, me } = fresh(), TS = m.map.tile; Object.assign(me, { wood: 999, stone: 999 }); let deep = 0, near = 0, plaza = 0; const n = m.map.n;
  for (const f of m.map.forts) if (f.team !== me.team) for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
    const tx = Math.floor(f.x / TS) + dx, ty = Math.floor(f.y / TS) + dy; at(me, (tx + 1) * TS, (ty + 3) * TS); const ok = buildCheck(m, me, 'mortar', tx, ty).ok, d = Math.max(Math.abs(dx + 0.5), Math.abs(dy + 0.5)); if (ok && d < 7) deep++; if (ok && d < 1.6) near++;
  }
  const px = Math.floor(m.map.cx / TS), py = Math.floor(m.map.cy / TS); at(me, m.map.cx, m.map.cy + 30); for (let d = -1; d <= 1; d++) if (buildCheck(m, me, 'mortar', px + d, py + d).ok) plaza++;
  expect(deep > 40, `it can stand in enemy territory (${deep} spots within 7 tiles of their Hearths)`); expect(!near, 'but never on a Hearth’s own spot'); expect(!plaza, 'and not on the middle plaza');
}
{ // getting on, off, one at a time, your team only
  const g = gun(); expect(g.me.act && g.me.act.type === 'man', 'you walk up to it and get on');
  const mate = g.m.fighters.find(f => f.team === g.me.team && f !== g.me); at(mate, g.c.x - 23, g.c.y); const t = useTarget(g.m, mate); expect(!t || t.kind !== 'mortar' || t.busy, 'one at a time'); at(mate, 50000, 50000);
  at(g.foe, g.c.x + 23, g.c.y); const e = useTarget(g.m, g.foe); expect(!e || e.kind !== 'mortar', 'an enemy can’t use yours'); at(g.foe, 50000, 50000);
  const x = g.me.x; for (let i = 0; i < 4; i++) g.step({ mx: 0.2 }); expect(g.me.act && Math.abs(g.me.x - x) < 0.5, 'a brush of the stick does nothing'); g.step({ my: 1 }); g.step({ my: 1 }); expect(!g.me.act, 'walking gets you off');
  const h = gun(); h.step({ use: true }); expect(!h.me.act, 'so does the button'); const k = gun(); k.step({ roll: true }); for (let i = 0; i < 5; i++) k.step(); expect(!k.me.act, 'so does a roll');
  const q = gun(); removePiece(q.m, q.b); q.step(); expect(!q.me.act && !manning(q.m, q.b), 'and when it’s broken you’re off it');
}
{ // where it lands, whom it hurts
  let g = gun(), r = g.fire(spot(150, -90), put(g, 150, -90)); const mid = g.foe.maxHp - g.foe.hp;
  expect(r.land && Math.hypot(r.land.x - g.c.x - 150, r.land.y - g.c.y + 90) < 1 && r.sh.tx === r.land.x && r.sh.ty === r.land.y, 'it lands on the spot picked, known from the start'); expect(Math.abs(r.t - S.air) < 0.06, `${r.t.toFixed(2)} s after it goes up`);
  g = gun(); g.fire(spot(150, -90), put(g, 180, -90)); const rim = g.foe.maxHp - g.foe.hp; g = gun(); g.fire(spot(150, -90), put(g, 210, -90)); const off = g.foe.maxHp - g.foe.hp; expect(mid === S.dmg && rim < mid && rim >= S.edge && !off, `${mid} in the middle, ${rim} near the rim, ${off} outside`); expect(S.dmg < g.foe.maxHp, 'and nobody at full health falls to one shell');
  g = gun(); r = g.fire(spot(900, 0)); expect(Math.abs(r.land.x - g.c.x - S.range) < 1.5, `too far: ${S.range} px, as far as it goes`); g = gun(); r = g.fire(spot(5, 0)); expect(Math.abs(Math.hypot(r.land.x - g.c.x, r.land.y - g.c.y) - S.near) < 1.5, `too near: ${S.near} px, as near as it goes`);
  g = gun(); r = g.fire(spot(100, 0), put(g, 20, 20)); expect(g.foe.hp === g.foe.maxHp, 'whoever stands right beside it is out of its reach');
  g = gun(); const T = g.m.map.tile, bx = g.b.tx + 6, foeT = g.foe.team, ks = ['wall', 'stone', 'door'].map((k, i) => addPiece(g.m, bx, g.b.ty - 1 + i, k, foeT)), hearth = addPiece(g.m, bx + 2, g.b.ty, 'hearth', foeT), tur = addPiece(g.m, bx, g.b.ty + 2, 'armory', foeT); r = g.fire(() => ({ x: bx * T, y: g.c.y }), put(g, 6 * T, 0));
  const lost = b => Math.round(b.maxHp - b.hp), mine = lost(g.b); expect(g.foe.hp < g.foe.maxHp && ks.every(b => lost(b) > 0) && lost(tur) > 0 && !lost(hearth) && !mine, `it hurts what's built: wooden wall ${lost(ks[0])}, stone ${lost(ks[1])}, door ${lost(ks[2])}, armory ${lost(tur)}, Hearth ${lost(hearth)}`);
  for (const [k, lo, hi] of [['wall', 2, 2], ['stone', 5, 5], ['tower', 6, 7], ['mortar', 4, 4], ['armory', 7, 8]]) { const q = gun(), w = addPiece(q.m, q.b.tx + 7, q.b.ty, k, q.foe.team), z = (PIECES[k].size || 1) * T / 2; let n = 0; while (q.m.builds[w.i] === w && n < 20) { q.me.act.ready = q.b.ready = 0; q.fire(() => ({ x: w.tx * T + z, y: w.ty * T + z })); n++; } expect(n >= lo && n <= hi, `${k}: down after ${n} shells right on it (${((n - 1) * S.every).toFixed(0)} s of one mortar)`); }
  { const q = gun(), h = Object.values(q.m.builds).find(b => b.kind === 'hearth' && b.team !== q.me.team); h.hp = 1; const H = { x: (h.tx + 0.5) * T, y: (h.ty + 0.5) * T }; q.m.projectiles.push({ id: q.m.nextId++, kind: 'mortar', x: H.x, y: H.y, px: H.x, py: H.y, vx: 0, vy: 0, high: true, owner: q.me.id, team: q.me.team, life: 0.05, max: 0.8, tx: H.x, ty: H.y, dodged: [] }); for (let i = 0; i < 10; i++) q.step(); expect(q.m.builds[h.i] === h && h.hp === 1, 'a Hearth with 1 health left: a shell right on it does nothing'); } 
  g = gun(); const hp = g.me.hp; at(g.foe, 50000, 50000); r = g.fire(spot(0, S.near)); expect(r.land && Math.hypot(r.land.x - g.me.x, r.land.y - g.me.y) < S.r && g.me.hp === hp && g.me.act, 'and never whoever fired it, even standing in the ring');
  g = gun(); g.foe.mech = { hp: 2000, max: 2600, boltT: 1e9, wakeT: 0 }; r = g.fire(spot(120, 0), () => { at(g.foe, g.c.x + 120, g.c.y); g.foe.alive = true; g.foe.shieldT = 0; }); expect(g.foe.mech && g.foe.mech.hp <= 2000 - S.mech * 0.5, `a Golem: ${g.foe.mech ? 2000 - Math.round(g.foe.mech.hp) : '-'} off`);
}
{ // loading
  const g = gun(); g.fire(spot(120, 0)); let n = 1, last = g.m.time - S.air; const gaps = []; for (let i = 0; i < 60 * 16; i++) { g.step({ cast: i % 2 === 0, to: { x: g.c.x + 120, y: g.c.y } }); if (g.m.events.some(e => e.type === 'cast')) { n++; gaps.push(g.m.time - last); last = g.m.time; } }
  expect(n === 1 + Math.floor((16 + S.air) / S.every) && gaps.every(v => v > S.every - 0.1), `mashing it: a shot every ${(gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(2)} s, no faster`);
  g.step({ use: true }); for (let i = 0; i < 12; i++) g.step(); g.step({ use: true }); for (let i = 0; i < 30; i++) g.step(); expect(g.me.act && g.me.act.ready === g.b.ready, 'getting off and on again doesn’t load it'); let own = 0; const q = gun(); for (let i = 0; i < 600; i++) { q.step(); if (q.m.projectiles.some(p => p.kind === 'mortar')) own++; } expect(!own, 'it never fires by itself');
}
{ // a player's page can send anything
  let bad = 0; for (const to of [undefined, null, 7, 'x', [], {}, { x: NaN, y: 1 }, { x: '5', y: '5' }, { x: 1e308, y: 1e308 }, { x: -1e308, y: 0 }, { x: Infinity, y: 0 }]) { const g = gun(), r = g.fire(to), d = r.land ? Math.hypot(r.land.x - g.c.x, r.land.y - g.c.y) : NaN; if (!(d <= S.range + 2)) bad++; } expect(!bad, 'nonsense from a page lands somewhere in reach');
}
{ // an old page joins: none in that match, their price back, nobody stuck at one
  const g = gun(); g.me.wood = g.me.stone = 0; g.fire(spot(120, 0)); oldPage(g.m); g.step(); expect(g.m.noMortar && !Object.values(g.m.builds).some(b => b.kind === 'mortar') && !g.me.act && g.me.wood === PIECES.mortar.cost.wood && g.me.stone === PIECES.mortar.cost.stone, 'an old page joins: mortars gone, paid back');
  Object.assign(g.me, { wood: 200, stone: 200 }); const v = buildCheck(g.m, g.me, 'mortar', g.b.tx, g.b.ty); expect(!v.ok && /old page/.test(v.why), 'and none can be built');
}
{ // bots coming at you, shot at the way a tap does it: some get out from under it, not all
  let hit = 0, n = 0;
  for (let k = 0; k < 48; k++) {
    const g = gun(3 + (k % 4)), { m, me } = g, foe = m.fighters.filter(f => f.team !== me.team)[k % 12]; me.hp = me.maxHp = 1e6; Object.assign(foe, { alive: true, hp: 1e6, maxHp: 1e6, shieldT: 0 }); at(foe, g.c.x + 150, g.c.y - 10 + k % 20); foe.weapons[0] = { w: 'sword', r: 0 };
    for (let i = 0; i < 240; i++) { const I = botInputs(m, {}); I[me.id] = { aim: 0 }; if (i === 20) { const l = S.air * 30; I[me.id] = { cast: true, aim: 0, to: { x: foe.x + (foe.x - foe.px) * l, y: foe.y + (foe.y - foe.py) * l } }; } stepMatch(m, I); if (m.events.some(v => v.type === 'mortar')) { n++; if (m.events.some(v => v.type === 'hit' && v.w === 'mortar' && v.id === foe.id)) hit++; break; } }
  }
  expect(n >= 40 && hit > n * 0.15 && hit < n * 0.9, `bots coming at you: ${hit} of ${n} hit`);
}
console.log(problems ? `${problems} problem(s)` : 'The mortar works'); process.exit(problems ? 1 : 0);
