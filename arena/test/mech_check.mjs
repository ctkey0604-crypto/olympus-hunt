// THE GOLEM: its rules, one by one, and then whole matches of bots with and without it (3 teams of 6, to the real points
// target), for its balance: when it comes, how long it stands, what it breaks, who brings it down, and whether it only
// helps the team that is already ahead. Bots show part of that: people will use it, and fight it, better.
//   node test/mech_check.mjs [matches]      (12 take about 50 s; more say more)
//   node test/mech_check.mjs 12 '{"hp":2000}' only      other numbers, and only the matches with Golems
//   node test/mech_check.mjs 12 '{}' only 12                called up 12 tiles from an enemy Hearth, as if from an outpost there    rules: only the rules
//   node test/mech_check.mjs turrets [charges] ['{"mech":120}']   the same charge at the same fort with 0, 1 and 2 Turrets (other numbers for the Turret)
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch, useTarget } from '../src/shared/match.js';
import { botInputs, findSpot } from '../src/shared/bots.js';
import { addPiece, buildCheck, pieceAt, removePiece } from '../src/shared/build.js';
import { BUILDINGS } from '../src/shared/data.js';
import { callMech } from '../src/shared/mech.js';
import { hurt } from '../src/shared/combat.js';
import { joinSeat } from '../src/shared/seats.js';

function run({ seed, on, mech, near }) {
  const cfg = makeConfig({}); Object.assign(cfg.mech, mech, { on });
  const m = createMatch({ seed, cfg }), out = { on, seed, ups: [], downs: 0, breaks: { mech: 0, all: 0 }, kills: 0, late: 0 }, live = new Map();
  let at5 = false;
  while (m.phase !== 'over' && m.time < 2000) {
    stepMatch(m, botInputs(m, {}));
    if (near) for (const e of m.events) if (e.type === 'mechUp') {      // as if from an outpost at their gates: `near` tiles from the nearest lit enemy Hearth
      const f = m.fighters.find(g => g.id === e.id), o = m.map.forts.filter(o => o.team !== e.team && m.teams[o.team].hearth).sort((p, q) => Math.hypot(p.x - f.x, p.y - f.y) - Math.hypot(q.x - f.x, q.y - f.y))[0];
      if (o) { const a = Math.atan2(f.y - o.y, f.x - o.x); f.x = f.px = o.x + Math.cos(a) * near * 16; f.y = f.py = o.y + Math.sin(a) * near * 16; if (f.bot) { f.bot.siege = null; f.bot.path = null; f.bot.path2T = 0; } }
    }
    if (!at5 && m.phase === 'live' && m.time - m.liveT > 270) { at5 = true; out.fund = m.teams.map(t => Object.keys(cfg.mech.cost).map(k => t.mech[k] / cfg.mech.cost[k])); }
    for (const e of m.events) {
      if (e.type === 'mechUp') { const s = m.teams.map(t => t.score), mine = s[e.team], others = Math.max(...s.filter((_, i) => i !== e.team)); const u = { t: m.time - m.liveT, ahead: mine - others, rank: s.filter(v => v > mine).length, gain0: mine - s.filter((_, i) => i !== e.team).reduce((a, v) => a + v, 0) / 2, hearth: 0, walls: 0, kills: 0, back: 0, hits: 0, near: 1e9 }; live.set(e.team, u); out.ups.push(u); u.team = e.team; }
      if (e.type === 'mechDown') { const u = live.get(e.team); u.stood = m.time - m.liveT - u.t; u.killed = e.byTeam >= 0; live.delete(e.team); if (u.killed) out.downs++; }
      if (e.type === 'hit' && e.mech) { const g = m.fighters.find(f => f.id === e.id), u = g && live.get(g.team); if (u) { u.hits += e.amount; if (e.back) u.back += e.amount; } }
      if (e.type === 'death' && e.w === 'slam' || e.type === 'death' && e.w === 'bolt') { out.kills++; const u = live.get(e.byTeam); if (u) u.kills++; }
      const by = e.by && m.fighters.find(f => f.id === e.by);
      if (e.type === 'hearthDown') { out.all = (out.all || 0) + 1; if (by && by.mech && live.get(by.team)) live.get(by.team).hearth++; }
      if (e.type === 'pieceBreak') { out.breaks.all++; if (by && by.mech) { out.breaks.mech++; const u = live.get(by.team); if (u) u.walls++; } }
    }
    for (const f of m.fighters) if (f.mech) { const u = live.get(f.team); for (const o of m.map.forts) if (o.team !== f.team) u.near = Math.min(u.near, Math.hypot(o.x - f.x, o.y - f.y)); }
    for (const u of out.ups) if (u.gain === undefined && m.time - m.liveT > u.t + 75) { const s = m.teams.map(t => t.score); u.gain = s[u.team] - s.filter((_, i) => i !== u.team).reduce((a, v) => a + v, 0) / 2 - u.gain0; }
  }
  const s = m.teams.map(t => t.score).sort((a, b) => b - a);
  return Object.assign(out, { min: (m.time - m.liveT) / 60, lead: s[0] - s[1], hearths: out.all || 0, winner: m.winner });
}
// One charge: a match of bots plays five minutes (so there are real forts), then a Golem sets out from 14 tiles away at a fort
// that has just this many Turrets. The same matches for each number of them, so the Turrets are the only difference.
function charge({ seed, turrets, tune }) {
  Object.assign(BUILDINGS.turret, tune);
  const cfg = makeConfig({}), M = cfg.mech; cfg.match.killsToWin = 1e6; M.cost = { wood: 1e6, stone: 1e6, coins: 1e6 };   // (no other Golems, and nobody wins meanwhile)
  const m = createMatch({ seed, cfg }), V = 0;
  const turretsOf = () => Object.values(m.builds).filter(b => b.kind === 'turret');
  while (m.phase !== 'live' || m.time - m.liveT < 300) { stepMatch(m, botInputs(m, {})); for (const b of turretsOf()) removePiece(m, b); }
  const fo = m.map.forts[V], from = m.map.forts[1], f = m.fighters.find(g => g.team === 1);
  if (!m.teams[V].hearth) return null;
  let put = 0; for (; put < turrets; put++) { const at = findSpot(m, V, 'turret', 8, new Set()); if (!at) break; addPiece(m, at.tx, at.ty, 'turret', V, 1, m.fighters.find(g => g.team === V).id); }
  if (put < turrets) return null;
  const ids = new Set(turretsOf().map(b => b.id)), a = Math.atan2(from.y - fo.y, from.x - fo.x);
  if (!f.alive) { f.alive = true; f.hp = f.maxHp; }
  callMech(m, f, fo.x + Math.cos(a) * 14 * 16, fo.y + Math.sin(a) * 14 * 16);
  const t0 = m.time, out = { seed, turrets, hearth: false, killed: false, ember: 0, other: 0, lost: 0, stood: 0 };
  while (f.mech && m.time < t0 + M.life + 5) {
    stepMatch(m, botInputs(m, {}));
    for (const b of turretsOf()) if (!ids.has(b.id)) removePiece(m, b);     // (nobody builds more)
    for (const e of m.events) {
      if (e.type === 'hit' && e.mech) { if (e.w === 'ember') out.ember += e.amount; else out.other += e.amount; }
      if (e.type === 'mechDown') out.killed = e.byTeam >= 0;
      if (e.type === 'hearthDown' && e.team === V) out.hearth = true;
    }
    if (out.hearth) break;
  }
  out.stood = m.time - t0; out.lost = put - turretsOf().length;
  return out;
}
if (!isMainThread) parentPort.on('message', job => parentPort.postMessage(job.turrets === undefined ? run(job) : charge(job)));
else {
  let problems = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) problems++; };
  rules(check);
  if (process.argv[2] === 'turrets') await turretTest(check); else if (process.argv[2] !== 'rules') await balance();
  console.log(problems ? problems + ' problem(s)' : 'The Golem works');
  process.exit(problems ? 1 : 0);
}

function rules(check) {
  const fresh = () => { const m = createMatch({ seed: 21, cfg: makeConfig({}) }); m.phase = 'live'; m.time = 500; m.liveT = 0; for (const f of m.fighters) if (f.team !== 0 || f !== m.fighters[0]) { f.alive = false; f.respawnT = 1e9; } return m; };
  const step = (m, f, i, n = 1) => { const seen = []; for (let k = 0; k < n; k++) { stepMatch(m, { [f.id]: i }); seen.push(...m.events); } return seen; };
  let m = fresh(), f = m.fighters[0], M = m.cfg.mech; const fo = m.map.forts[0], T = m.teams[0];
  const spot = kind => { for (let r = 2; r < 7; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (buildCheck(m, f, kind, fo.tx + x, fo.ty + y).ok) return [fo.tx + x, fo.ty + y]; return null; };
  f.x = fo.x; f.y = fo.y + 24; f.wood = 300; f.stone = 300; f.coins = 40;
  check(!spot('mech') && buildCheck(m, f, 'mech', fo.tx + 3, fo.ty + 3).why.includes('Pay'), 'not paid for: nobody can call it');
  check(useTarget(m, f).kind === 'mech', 'at your Hearth with something to give: Use puts it in');
  step(m, f, { use: true }); step(m, f, {});
  check(f.wood === 200 && f.stone === 200 && f.coins === 0 && T.mech.wood === 100 && T.mech.coins === 40, 'one press: up to 100 of each, out of your pocket');
  for (let i = 0; i < 40 && !T.mech.ready; i++) { f.wood = f.stone = 300; f.coins = 300; step(m, f, { use: true }); step(m, f, {}); }
  check(T.mech.ready && T.mech.wood === M.cost.wood && T.mech.coins === M.cost.coins, 'paid up: ready, and it never takes more than it costs');
  check(!m.fighters.some(g => g.mech), 'paying does not make it appear');
  m.liveT = m.time - 10; check(buildCheck(m, f, 'mech', fo.tx + 3, fo.ty + 3).why.includes('safe'), 'not while the Hearths are safe'); m.liveT = 0;
  const ef = m.map.forts[1], hx = f.x, hy = f.y; f.x = ef.x + 60; f.y = ef.y; check(!buildCheck(m, f, 'mech', ef.tx + 4, ef.ty + 1).ok, 'not on their ground');
  { let any = 0; for (const e of m.map.forts) if (e.team) { const b = addPiece(m, e.tx + 6, e.ty, 'outpost', 0); f.x = e.x + 96; f.y = e.y + 40; for (let y = -8; y <= 8; y++) for (let x = -2; x <= 14; x++) if (buildCheck(m, f, 'mech', e.tx + x, e.ty + y).ok && Math.max(Math.abs(x), Math.abs(y)) <= M.away) any++; delete m.builds[b.ty * m.map.n + b.tx]; } check(!any, 'not even from an outpost, right by their Hearth'); }
  f.x = m.map.cx; f.y = m.map.cy + 200; check(/territory/.test(buildCheck(m, f, 'mech', Math.floor(f.x / 16) + 1, Math.floor(f.y / 16)).why), 'not in the open'); f.x = hx; f.y = hy;
  {                                                       // an outpost's ground is yours too
    let at = null; const n = m.map.n;
    for (let k = 0; k < 4000 && !at; k++) { const tx = 10 + (k * 37) % (n - 20), ty = 10 + (k * 53) % (n - 20); if (Math.hypot(tx - fo.tx, ty - fo.ty) < 26) continue; f.x = tx * 16 + 8; f.y = ty * 16 + 40; f.wood = f.stone = 300; if (buildCheck(m, f, 'outpost', tx, ty).ok) at = [tx, ty]; }
    const b = addPiece(m, at[0], at[1], 'outpost', 0); let ok = false;
    for (let y = -4; y <= 4 && !ok; y++) for (let x = -4; x <= 4 && !ok; x++) if (buildCheck(m, f, 'mech', at[0] + x, at[1] + y).ok) ok = true;
    check(!!b && ok, 'on an outpost’s ground: yes'); f.x = hx; f.y = hy;
  }
  const s = spot('mech'); f.wood = 10;
  const ev = step(m, f, { build: { kind: 'mech', tx: s[0], ty: s[1] } });
  check(f.mech && f.r === M.r && ev.some(e => e.type === 'mechUp') && !T.mech.ready && T.mech.wood === 0, 'called up: you are driving it, and the next one has to be paid for');
  check(!buildCheck(m, f, 'wall', fo.tx + 5, fo.ty + 5).ok, 'nothing to build with those hands');
  { const y0 = f.y; step(m, f, { my: 1, atk: true, cast: true }, 60); check(Math.abs(f.y - y0) < 1 && !f.act, 'it stands there coming to life first'); step(m, f, {}, M.wake * 60); }
  // walking: slow, over your own walls, through trees
  { const wx = Math.floor(f.x / 16), wy = Math.floor(f.y / 16); for (let i = -3; i <= 3; i++) { const t = m.map.tiles[(wy + 2) * m.map.n + wx + i]; if (!pieceAt(m, wx + i, wy + 2) && t !== undefined) addPiece(m, wx + i, wy + 2, 'stone', 0); }
    const y0 = f.y; step(m, f, { my: 1, aim: Math.PI / 2 }, 120); check(f.y - y0 > 60 && f.y - y0 < 2 * M.speed + 3, `it steps over its own team’s walls, slowly (${(f.y - y0).toFixed(0)} px in 2 s)`); }
  { f.x = m.map.cx; f.y = m.map.cy + 40; const a0 = f.aim; step(m, f, { aim: a0 + Math.PI }, 30); check(Math.abs(f.aim - a0) < M.turn * 0.52, `it turns slowly (${(Math.abs(f.aim - a0)).toFixed(2)} radians in half a second)`); }
  // hits
  const foe = m.fighters.find(g => g.team === 1); foe.alive = true; f.aim = 0;
  const hit = (kx, ky) => { const h = f.mech.hp; hurt(m, f, 100, foe, 'melee', 'sword', kx, ky); return h - (f.mech ? f.mech.hp : 0); };
  const front = hit(-100, 0), side = hit(0, 100), back = hit(100, 0);
  check(front === 40 && side === 40 && back === 100 * M.back && f.hp === f.maxHp && !f.vx, `in front ${front}, from the side ${side}, on the crystal ${back} of a 100 blow; the driver isn't hurt`);
  // a slam: stone wall and people
  foe.x = f.x + 34; foe.y = f.y; foe.hp = foe.maxHp; foe.shieldT = 0; f.shieldT = 0; f.cd = 0;
  step(m, f, { atk: true, aim: 0 }, 60); check(foe.hp < foe.maxHp - 30, `its fists hurt (${foe.maxHp - foe.hp})`);
  { const m2 = fresh(), g = m2.fighters[0]; g.mech = { hp: M.hp, max: M.hp, boltT: 0 }; g.r = M.r; g.x = m2.map.cx; g.y = m2.map.cy + 40; g.aim = 0; const tx = Math.floor((g.x + 30) / 16), ty = Math.floor((g.y - 4) / 16), w = addPiece(m2, tx, ty, 'stone', 1); let n = 0; while (pieceAt(m2, tx, ty) && n++ < 12) { const k = g.swings; while (g.swings === k) stepMatch(m2, { [g.id]: { atk: true, aim: 0 } }); } check(w.hp <= 0 && n >= 2 && n <= 4, `a stone wall takes ${n} slams`); }
  step(m, f, {}, 90);
  { const e2 = step(m, f, { cast: true, aim: 0 }); step(m, f, {}); const e3 = step(m, f, { cast: true, aim: 0 }); check(e2.some(e => e.type === 'cast' && e.s === 'bolt') && !e3.some(e => e.type === 'cast'), 'an ember bolt, then a wait for the next'); }
  { // a turret: an ember over the walls, at the Golem first; it hurts people and Golems, and nothing built
    const m2 = fresh(), g = m2.fighters[0], TS = 16, tx = Math.floor(m2.map.cx / TS), ty = Math.floor(m2.map.cy / TS) + 12, [e1, e2] = m2.fighters.filter(q => q.team === 1);
    const t = addPiece(m2, tx, ty, 'turret', 0), near = addPiece(m2, tx + 5, ty, 'stone', 1); m2.liveT = 499;
    Object.assign(e1, { alive: true, x: (tx + 4) * TS, y: (ty + 1) * TS, shieldT: 0 }); Object.assign(e2, { alive: true, x: (tx + 6) * TS + 8, y: (ty + 1) * TS, shieldT: 0, r: M.r, mech: { hp: M.hp, max: M.hp, boltT: 1e9, wakeT: 0 } });
    const w0 = near.hp, h0 = e1.hp; let mechFirst = null; for (let i = 0; i < 420; i++) { stepMatch(m2, { [g.id]: {} }); for (const e of m2.events) if (e.type === 'hit' && mechFirst === null) mechFirst = e.id === e2.id || e.id === e1.id; }
    const lost = M.hp - e2.mech.hp - (M.hp / M.life) * 7;
    check(t && mechFirst && lost > 100 && near.hp === w0, `a turret's embers: ${Math.round(lost)} off a Golem in 7 s, a wall beside it unhurt`);
    e2.alive = false; e2.mech = null; e1.x = (tx + 4) * TS; e1.y = (ty + 1) * TS; e1.hp = h0; e1.shieldT = 0; for (let i = 0; i < 240; i++) stepMatch(m2, {}); check(e1.hp < h0 && e1.hp > h0 - 60, `and ${Math.round(h0 - e1.hp)} off someone standing by it in 4 s`);
  }
  // the end
  { const c0 = foe.coins, s0 = m.teams[1].score; f.hp = 77; f.mech.hp = 5; hit(100, 0); check(!f.mech && f.alive && f.hp === 77 && f.r === m.cfg.fighter.radius && m.teams[1].score === s0 + M.points && foe.coins === c0 + M.coins, 'brought down: the driver climbs out alive, the other team gets the points'); }
  { const m2 = fresh(), g = m2.fighters[0]; g.mech = { hp: M.hp, max: M.hp, boltT: 0 }; g.r = M.r; const e = step(m2, g, {}, M.life * 60 + 5); const d = e.find(x => x.type === 'mechDown'); check(!g.mech && d && d.byTeam === -1 && !m2.teams[1].score, `left alone, its fire is out after ${M.life} s, and nobody scores`); }
  { const m2 = fresh(); for (const g of m2.fighters) if (g.team === 0) g.alive = true; const d = m2.fighters[0]; d.mech = { hp: 9, max: 9, boltT: 0 }; const j = joinSeat(m2, 'Pat', 0); check(j !== d && d.mech, 'someone joining does not take the driver’s seat'); }
}

// jobs, over every core
async function spread(jobs) {
  const res = [];
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, () => new Promise(done => {
    const w = new Worker(new URL(import.meta.url)), next = () => { if (jobs.length) w.postMessage(jobs.shift()); else { w.terminate(); done(); } };
    w.on('message', r => { res.push(r); next(); }); w.on('error', e => { throw e; }); next();
  })));
  return res;
}
async function turretTest(check) {
  const out = [];
  const n = +process.argv[3] || 24, jobs = [], tune = JSON.parse(process.argv[4] || '{}');
  for (let i = 0; i < n; i++) for (const turrets of [0, 1, 2]) jobs.push({ seed: 7000 + i * 97, turrets, tune });
  const res = (await spread(jobs)).filter(Boolean), whole = new Set(res.map(r => r.seed).filter(s => res.filter(r => r.seed === s).length === 3));   // (only forts where all three could be tried)
  for (const t of [0, 1, 2]) {
    const L = res.filter(r => r.turrets === t && whole.has(r.seed)), avg = g => L.reduce((a, r) => a + g(r), 0) / L.length; out.push(avg(r => +r.hearth));
    console.log(`${t} Turrets, ${L.length} charges: the Hearth went out in ${Math.round(100 * avg(r => +r.hearth))}% · the Golem was brought down in ${Math.round(100 * avg(r => +r.killed))}% · over after ${avg(r => r.stood).toFixed(0)} s · embers did ${avg(r => r.ember).toFixed(0)}, everyone else ${avg(r => r.other).toFixed(0)} · ${avg(r => r.lost).toFixed(1)} Turrets broken`);
  }
  if (!process.argv[4]) { check(out[2] <= out[0] * 0.45, 'two Turrets are the answer to a Golem: most charges fail'); check(out[1] >= out[0] * 0.3 && out[1] <= out[0] * 0.8, 'one Turret helps, and does not make Golems pointless'); }
}
async function balance() {
  const n = +process.argv[2] || 24, jobs = [], res = [];
  for (let i = 0; i < n; i++) for (const on of [true, false]) jobs.push({ seed: 9000 + i * 101, on, mech: JSON.parse(process.argv[3] || '{}'), near: +process.argv[5] || 0 });
  if (process.argv[4]) for (let i = jobs.length - 1; i >= 0; i--) if (!jobs[i].on) jobs.splice(i, 1);
  res.push(...await spread(jobs));
  const avg = (a, g) => (a.length ? a.reduce((t, x) => t + g(x), 0) / a.length : 0), yes = res.filter(r => r.on), no = res.filter(r => !r.on), U = yes.flatMap(r => r.ups), D = U.filter(u => u.stood);
  const pct = (a, g) => (a.length ? Math.round((100 * a.filter(g).length) / a.length) : 0) + '%', line = (t, L) => console.log(`${t}: ${avg(L, r => r.min).toFixed(1)} min · won by ${avg(L, r => r.lead).toFixed(1)} points · ${avg(L, r => r.hearths).toFixed(2)} Hearths out · ${avg(L, r => r.breaks.all).toFixed(0)} pieces broken a match`);
  line(`${n} matches with Golems   `, yes); line(`${n} the same without them`, no);
  console.log(`${avg(yes, r => r.ups.length).toFixed(2)} Golems a match · the first after ${(avg(yes.filter(r => r.ups.length), r => r.ups[0].t) / 60).toFixed(1)} min · none in ${yes.filter(r => !r.ups.length).length} matches`);
  const Fu = yes.filter(r => r.fund).flatMap(r => r.fund); console.log(`after 4.5 min a fund that isn't spent holds ${[0, 1, 2].map(i => Math.round(100 * avg(Fu, x => x[i])) + '% of its ' + ['wood', 'stone', 'coins'][i]).join(', ')}`);
  console.log(`each stands ${avg(D, u => u.stood).toFixed(0)} s · brought down ${pct(D, u => u.killed)} · ${pct(D, u => u.hearth)} put a Hearth out · breaks ${avg(D, u => u.walls).toFixed(1)} pieces · ${avg(D, u => u.kills).toFixed(1)} takedowns · ${Math.round(100 * D.reduce((a, u) => a + u.back, 0) / Math.max(1, D.reduce((a, u) => a + u.hits, 0)))}% of its damage taken from behind · got within ${avg(D, u => u.near).toFixed(0)} px of a Hearth`);
  for (const [t, L] of [['called by the leaders', U.filter(u => u.rank === 0)], ['by the middle team', U.filter(u => u.rank === 1)], ['by the last team', U.filter(u => u.rank === 2)]]) console.log(`  ${t}: ${L.length} · points gained on the others in the next 75 s: ${avg(L.filter(u => u.gain !== undefined), u => u.gain).toFixed(1)}`);
}
