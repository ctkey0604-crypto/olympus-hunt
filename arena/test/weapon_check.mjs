// The mace and the scythe (0.15.0), without a browser:  node test/weapon_check.mjs
//   the mace charges while you hold and swings as you let go, wide, and splashes whoever is beside the one it hits;
//   the scythe's outer half hooks: it hits softer and drags them in, where the next one lands in full; a match someone joins on an older page has neither.
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch, armoryWeapon } from '../src/shared/match.js';
import { oldPage, shipItems } from '../src/shared/loot.js';
import { WEAPONS } from '../src/shared/data.js';
let bad = 0; const ok = (v, what) => { console.log(`${v ? 'ok  ' : 'FAIL'} ${what}`); if (!v) bad++; };
const N = { mx: 0, my: 0, aim: 0 }, M = WEAPONS.mace, S = WEAPONS.scythe;
// me at the middle of open ground with weapon w; foes (and a mate) where they're put, [dx, dy, team], each holding still or running
function scene(w, others) {
  const m = createMatch({ seed: 9, cfg: makeConfig({}), people: [{ name: 'A' }] }), me = m.fighters.find(f => f.ctrl === 'human');
  m.phase = 'live'; m.countdown = 0; m.liveT = m.time; m.map.tiles.fill(0); m.map.sKind.fill(0); m.map.prop.fill(0); m.builds = {}; m.chests = []; m.loot = [];
  const rest = m.fighters.filter(f => f !== me); for (const f of rest) { f.alive = false; f.respawnT = 1e9; f.ctrl = 'none'; }
  const put = (f, x, y) => Object.assign(f, { alive: true, hp: 125, armor: 0, shieldT: 0, x, y, px: x, py: y, vx: 0, vy: 0, wx: 0, wy: 0, stamina: 100, exhausted: false, act: null });
  put(me, m.map.cx, m.map.cy); me.weapons = [{ w, r: 0 }, { w: 'dagger', r: 0 }]; me.slot = 0;
  const on = others.map(([dx, dy, mate]) => put(rest.splice(rest.findIndex(f => (f.team === me.team) === !!mate), 1)[0], me.x + dx, me.y + dy));
  return { m, me, on, step: (I = {}) => stepMatch(m, I), log: [] };
}
const swing = (s, foe = {}, n = 24) => { const ev = []; for (let k = 0; k < n; k++) { s.step({ [s.me.id]: { ...N, atk: k < 2 }, ...Object.fromEntries(s.on.map((f, i) => [f.id, { ...N, ...(i ? {} : foe) }])) }); ev.push(...s.m.events); } return ev; };
// hold for `held` seconds, let go, and watch it land
const hold = (s, held, foe = {}) => { const ev = []; let up = 0; for (let k = 0; k < 220 && !s.me.act?.struck; k++) { s.step({ [s.me.id]: { ...N, atk: k * (1 / 60) < held }, ...Object.fromEntries(s.on.map(f => [f.id, { ...N, ...foe }])) }); ev.push(...s.m.events); up = k / 60; } for (let k = 0; k < 6; k++) { s.step({ [s.me.id]: { ...N } }); ev.push(...s.m.events); } return { ev, up }; };
const FULL = Math.round(M.dmg * M.charge.mul);
{ const T = [0.03, 0.5, 0.9, 1.3, 9].map(h => { const s = scene('mace', [[20, 0]]), r = hold(s, h); return { dmg: 125 - s.on[0].hp, up: r.up, bell: r.ev.filter(e => e.type === 'charged').length }; });
  ok(T[0].dmg === M.dmg && T[1].dmg > M.dmg && T[1].dmg < FULL && T[2].dmg === FULL && T[3].dmg === FULL, `the mace: tapped ${T[0].dmg}, held half way ${T[1].dmg}, all the way ${T[2].dmg}, and longer no more (${T[3].dmg})`);
  ok(!T[0].bell && T[2].bell === 1 && T[3].bell === 1, 'it says once when it is all the way up'); ok(T[0].up < 0.35 && Math.abs(T[3].up - 1.4) < 0.05, `it lands ${T[0].up.toFixed(2)} s after a tap, and ${(T[3].up - 1.3).toFixed(2)} s after letting go`);
  ok(T[4].dmg === FULL && T[4].up < 2, `held for ever, it swings by itself after ${T[4].up.toFixed(2)} s`); }
{ const s = scene('mace', [[20, 0]]); for (let k = 0; k < 45; k++) s.step({ [s.me.id]: { ...N, atk: true } }); s.step({ [s.me.id]: { ...N, mx: -1, atk: true, roll: true } }); for (let k = 0; k < 40; k++) s.step({}); ok(s.on[0].hp === 125 && !s.me.act, 'a roll calls a charge off'); }
{ const run = scene('mace', [[20, 0]]), f = run.on[0]; hold(run, 0.03, { sprint: true, my: 0.31 }); let ran = 0; for (let k = 0; k < 6; k++) { run.step({ [f.id]: { ...N, mx: 1, sprint: true } }); ran = ran || f.sprinting; } ok(125 - f.hp === M.dmg && ran, 'someone sprinting takes the same as anyone, and can sprint on'); }
{ const s = scene('mace', [[10, 17]]), t = scene('mace', [[-10, 17]]); hold(s, 0.03); hold(t, 0.03); ok(s.on[0].hp < 125 && t.on[0].hp === 125, 'it swings wide: 60 degrees to the side is hit, behind you is not'); }
{ const s = scene('mace', [[20, 0], [40, 14], [36, -44], [28, -14, true]]); hold(s, 0.9); const [a, b, c, mate] = s.on.map(f => 125 - f.hp);
  ok(a === FULL && b === Math.round(FULL * M.splash.dmg) && c === 0 && mate === 0, `its splash from a full charge: the one hit ${a}, beside them ${b}, further off ${c}, your own side ${mate}`); }
{ const far = scene('scythe', [[32, 0]]), near = scene('scythe', [[14, 0]]); swing(far); swing(near); const a = 125 - far.on[0].hp, b = 125 - near.on[0].hp;
  ok(a === Math.round(S.dmg * S.far) && b === S.dmg && a < b, `the scythe: ${a} at the end of its blade, ${b} close in`);
  const d = far.on[0].x - far.me.x; ok(d < S.reach * S.tip + far.on[0].r, `the end of its blade drags them from 32 px to ${d.toFixed(0)}, into the close half`); ok(d > 12, 'and not onto you');
  ok(near.on[0].x >= near.m.map.cx + 14, 'close in, it pulls nobody'); far.on[0].hp = 125; far.me.cd = 0; for (let k = 0; k < 30; k++) far.step({ [far.me.id]: { ...N } }); swing(far); ok(125 - far.on[0].hp === S.dmg, `so the next one lands in full: ${125 - far.on[0].hp}`); }
// Swinging out of a run (Connor: "sprinting and then hitting doesn't work very well"): it reaches someone running away from about a blade's length, only forwards, and not swing after swing.
{ const RUN = { ...N, sprint: true }, start = (w, gap) => { const s = scene(w, [[60, 0]]), g = s.on[0], y = s.me.y; s.me.x = s.me.px = s.m.map.cx - 200; g.x = g.px = s.me.x + 60; s.me.stamina = g.stamina = 100; for (let k = 0; k < 20; k++) s.step({ [s.me.id]: { ...RUN, mx: 1, aim: 0 }, [g.id]: { ...RUN, mx: 1, aim: 0 } }); g.x = g.px = s.me.x + gap; g.y = s.me.y = y; g.hp = 125; return { ...s, g }; };
  const R = Object.keys(WEAPONS).filter(w => WEAPONS[w].kind === 'melee' && w !== 'slam').map(w => { let far = 0; for (let gap = 12; gap < 60; gap++) { const s = start(w, gap); for (let k = 0; k < 70 && s.g.hp === 125; k++) s.step({ [s.me.id]: { ...RUN, mx: 1, aim: 0, atk: k < 3 }, [s.g.id]: { ...RUN, mx: 1, aim: 0 } }); if (s.g.hp < 125) far = gap; } return [w, far, WEAPONS[w].reach + 5]; });
  ok(R.every(([, far, blade]) => far >= blade - 4 && far <= blade + 6), `chasing someone who runs, it lands from: ${R.map(([w, far, blade]) => `${w} ${far} px (blade ${blade})`).join(', ')}`);
  const went = (mx, aim, held) => { const s = start('axe', 300), x = s.me.x; let k = 0; for (; k < (held ? 150 : 25); k++) s.step({ [s.me.id]: { ...RUN, mx, aim, atk: held || k < 3 } }); return Math.abs(s.me.x - x) / k * 60; };
  const fwd = went(1, 0), away = went(1, Math.PI), chain = went(1, 0, true); ok(fwd > 80 && away < fwd * 0.75 && chain < 65, `running into a swing: ${fwd.toFixed(0)} px a second; swinging behind you as you run off ${away.toFixed(0)}; swing after swing ${chain.toFixed(0)} (walking is 70)`); }
{ const s = scene('mace', []), { m, me } = s; me.weapons = [{ w: 'mace', r: 1 }, { w: 'scythe', r: 2 }]; m.loot = [{ id: 1, x: 0, y: 0, item: { k: 'weapon', w: 'scythe', r: 0 } }]; me.pick = 'mace'; m.builds = { 9: { id: 9, team: me.team, kind: 'armory', level: 1 } };
  oldPage(m, 2); const seen = new Set(); for (let i = 0; i < 300; i++) for (const it of shipItems(m)) if (it.k === 'weapon') seen.add(it.w);
  ok(!m.noMortar && me.weapons.map(w => w.w).join() === 'axe,spear' && m.loot[0].item.w === 'spear' && armoryWeapon(m, me).w === 'axe' && !seen.has('mace') && !seen.has('scythe'), 'someone joins on an older page: an axe and a spear instead, in hands, on the ground, from crates and the armory; its mortars stay'); }
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
