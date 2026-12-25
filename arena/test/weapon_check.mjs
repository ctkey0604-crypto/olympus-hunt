// The mace and the scythe (0.15.0), without a browser:  node test/weapon_check.mjs
//   the mace stops a sprint and hits harder for it, splashes whoever is beside the one it hits, and swapping after it wins nothing extra;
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
{ const s = scene('mace', [[20, 0]]), still = (swing(s), 125 - s.on[0].hp); ok(still === M.dmg, `the mace on someone standing: ${still}`); }
{ const s = scene('mace', [[24, -30]]), ev = [];
  // running past, in front of you
  for (let k = 0; k < 60; k++) { s.step({ [s.me.id]: { ...N, atk: k < 2 }, [s.on[0].id]: { ...N, my: k < 22 ? 1 : 0, sprint: true, mx: 0 } }); ev.push(...s.m.events); if (s.on[0].tripT > s.m.time) break; }
  const f = s.on[0], took = 125 - f.hp; ok(took === Math.round(M.dmg * M.smash) && ev.some(e => e.type === 'smash' && e.run), `on someone sprinting: ${took}`);
  let ran = 0, t = 0; const at = s.m.time; while (s.m.time < at + 2 && !ran) { s.step({ [f.id]: { ...N, mx: 1, sprint: true } }); if (f.sprinting) ran = s.m.time - at; t++; }
  ok(Math.abs(ran - M.trip) < 0.05, `they can't sprint for ${ran.toFixed(2)} s, then they can`);
  const g = scene('mace', [[24, 0]]), h = g.on[0]; h.tripT = g.m.time + 5; h.rollCd = -1; g.step({ [h.id]: { ...N, mx: 1, roll: true } }); ok(h.rollT > 0 && !h.exhausted, 'but they can still roll away'); }
{ // hit the runner, swap to the dagger at once: how much more than the mace's own next swing by the time they can run again?
  const c = M.recover + 0.2, D = WEAPONS.dagger, n = Math.max(0, Math.floor((M.trip - c - D.windup) / (D.windup + D.active + D.recover)) + 1); ok(n <= 1, `swapping weapons after it fits ${n} dagger hit in before they can run`); }
{ const s = scene('mace', [[20, 0], [36, 14], [36, -40], [28, -14, true]]); swing(s); const [a, b, c, mate] = s.on.map(f => 125 - f.hp);
  ok(a === M.dmg && b === Math.round(M.dmg * M.splash.dmg) && c === 0 && mate === 0, `its splash: the one hit ${a}, beside them ${b}, further off ${c}, your own side ${mate}`); }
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
