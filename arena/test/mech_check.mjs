// THE GOLEM: its rules, one by one, and then whole matches of bots with and without it (3 teams of 6, to the real points
// target), for its balance: when it comes, how long it stands, what it breaks, who brings it down, and whether it only
// helps the team that is already ahead. Bots show part of that: people will use it, and fight it, better.
//   node test/mech_check.mjs [matches]      (12 take about 50 s; more say more)
//   node test/mech_check.mjs 12 '{"hp":2000}' only      other numbers, and only the matches with Golems
//   node test/mech_check.mjs 12 '{}' only 12                called up 12 tiles from an enemy Hearth, as if from an outpost there    rules: only the rules
//   node test/mech_check.mjs 8 '{"bots":6,"cost":{"wood":60,"stone":30,"coins":120}}' only     as if everyone on every team kept buying them
//   node test/mech_check.mjs crowd [fights] ['{"turn":4}']   3 or 4 enemies round it in the open, and a driver who faces the nearest one and keeps swinging
//   node test/mech_check.mjs dodge [fights] ['{"seen":0.1}']   how often a slam hits the bot it's meant for, one on one and against four
//   node test/mech_check.mjs turrets [charges] ['{"mech":120}']   the same charge at the same fort with 0, 1 and 2 Turrets (other numbers for the Turret)
//   node test/mech_check.mjs home [bases]     a bot calls one up in a base full of buildings, the enemy's all walled in: does it get out, and there?
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch, useTarget } from '../src/shared/match.js';
import { botInputs, findSpot, golemSpot } from '../src/shared/bots.js';
import { walkableTile, propAt } from '../src/shared/physics.js';
import { addPiece, buildCheck, pieceAt, removePiece } from '../src/shared/build.js';
import { BUILDINGS, PIECES } from '../src/shared/data.js';
import { callMech, raiseMech, mechWait } from '../src/shared/mech.js';
import { golemPath } from '../src/shared/path.js';
import { hurt } from '../src/shared/combat.js';
import { joinSeat } from '../src/shared/seats.js';

function run({ seed, on, mech, near }) {
  const cfg = makeConfig({}); { const { cost, ...rest } = mech; Object.assign(cfg.mech, rest, { on }); if (cost) Object.assign(PIECES.mech.cost, cost); }
  const m = createMatch({ seed, cfg }), out = { on, seed, ups: [], downs: 0, breaks: { mech: 0, all: 0 }, kills: 0, late: 0 }, live = new Map(), up = new Map();
  while (m.phase !== 'over' && m.time < 2000) {
    stepMatch(m, botInputs(m, {}));
    if (near) for (const e of m.events) if (e.type === 'mechIn') {      // as if from an outpost at their gates: `near` tiles from the nearest lit enemy Hearth
      const f = m.fighters.find(g => g.id === e.id), o = m.map.forts.filter(o => o.team !== e.team && m.teams[o.team].hearth).sort((p, q) => Math.hypot(p.x - f.x, p.y - f.y) - Math.hypot(q.x - f.x, q.y - f.y))[0];
      if (o) { const a = Math.atan2(f.y - o.y, f.x - o.x); f.x = f.px = o.x + Math.cos(a) * near * 16; f.y = f.py = o.y + Math.sin(a) * near * 16; if (f.bot) { f.bot.siege = null; f.bot.path = null; f.bot.path2T = 0; } }
    }
    if (m.phase === 'live') { const on = m.fighters.filter(f => f.mech).length; out.ticks = (out.ticks || 0) + 1; out.busy = (out.busy || 0) + (on > 0); out.peak = Math.max(out.peak || 0, on); }
    for (const e of m.events) {
      if (e.type === 'mechUp') up.set(e.golem, m.time);
      if (e.type === 'mechIn') for (const [k, t] of up) if (!m.golems.some(g => g.id === k)) { (out.waits || (out.waits = [])).push(m.time - t); up.delete(k); }
      if (e.type === 'mechDown' && e.empty) out.empty = (out.empty || 0) + 1;
      if (e.type === 'mechIn') { const s = m.teams.map(t => t.score), mine = s[e.team], others = Math.max(...s.filter((_, i) => i !== e.team)); const u = { t: m.time - m.liveT, ahead: mine - others, rank: s.filter(v => v > mine).length, gain0: mine - s.filter((_, i) => i !== e.team).reduce((a, v) => a + v, 0) / 2, hearth: 0, walls: 0, kills: 0, back: 0, hits: 0, near: 1e9 }; live.set(e.id, u); out.ups.push(u); u.team = e.team; }
      if (e.type === 'mechDown' && !e.empty) { const u = live.get(e.id); u.stood = m.time - m.liveT - u.t; u.killed = e.byTeam >= 0; live.delete(e.id); if (u.killed) out.downs++; }
      if (e.type === 'hit' && e.mech) { const g = m.fighters.find(f => f.id === e.id), u = g && live.get(g.id); if (u) { u.hits += e.amount; if (e.back) u.back += e.amount; } }
      if (e.type === 'death' && e.w === 'slam' || e.type === 'death' && e.w === 'bolt') { out.kills++; const u = live.get(e.by); if (u) u.kills++; }
      const by = e.by && m.fighters.find(f => f.id === e.by);
      if (e.type === 'hearthDown') { out.all = (out.all || 0) + 1; if (by && by.mech && live.get(by.id)) live.get(by.id).hearth++; }
      if (e.type === 'pieceBreak') { out.breaks.all++; if (by && by.mech) { out.breaks.mech++; const u = live.get(by.id); if (u) u.walls++; } }
    }
    for (const f of m.fighters) if (f.mech) { const u = live.get(f.id); for (const o of m.map.forts) if (o.team !== f.team) u.near = Math.min(u.near, Math.hypot(o.x - f.x, o.y - f.y)); }
    for (const u of out.ups) if (u.gain === undefined && m.time - m.liveT > u.t + 75) { const s = m.teams.map(t => t.score); u.gain = s[u.team] - s.filter((_, i) => i !== u.team).reduce((a, v) => a + v, 0) / 2 - u.gain0; }
  }
  const s = m.teams.map(t => t.score).sort((a, b) => b - a);
  return Object.assign(out, { min: (m.time - m.liveT) / 60, lead: s[0] - s[1], hearths: out.all || 0, winner: m.winner });
}
// One charge: a match of bots plays five minutes (so there are real forts), then a Golem sets out from 14 tiles away at a fort
// that has just this many Turrets. The same matches for each number of them, so the Turrets are the only difference.
function charge({ seed, turrets, tune }) {
  Object.assign(BUILDINGS.turret, tune);
  const cfg = makeConfig({}), M = cfg.mech; cfg.match.killsToWin = 1e6; PIECES.mech.cost = { wood: 1e6, stone: 1e6, coins: 1e6 };   // (no other Golems, and nobody wins meanwhile)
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
  if (process.argv[2] === 'crowd') crowdTest(check); else if (process.argv[2] === 'dodge') dodgeTest(check); else if (process.argv[2] === 'turrets') await turretTest(check); else if (process.argv[2] === 'home') homeTest(check); else if (process.argv[2] !== 'rules') await balance();
  console.log(problems ? problems + ' problem(s)' : 'The Golem works');
  process.exit(problems ? 1 : 0);
}

function rules(check) {
  const fresh = () => { const m = createMatch({ seed: 21, cfg: makeConfig({}) }); m.phase = 'live'; m.time = 500; m.liveT = 0; for (const f of m.fighters) if (f.team !== 0 || f !== m.fighters[0]) { f.alive = false; f.respawnT = 1e9; } return m; };
  const step = (m, f, i, n = 1) => { const seen = []; for (let k = 0; k < n; k++) { stepMatch(m, { [f.id]: i }); seen.push(...m.events); } return seen; };
  let m = fresh(), f = m.fighters[0], M = m.cfg.mech; const fo = m.map.forts[0], T = m.teams[0];
  const spot = kind => { for (let r = 2; r < 7; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (buildCheck(m, f, kind, fo.tx + x, fo.ty + y).ok) return [fo.tx + x, fo.ty + y]; return null; };
  const C = PIECES.mech.cost, rich = g => Object.assign(g, C);
  f.x = fo.x; f.y = fo.y + 24; rich(f);
  check(Object.values(C).every(n => n <= m.cfg.gather.max) && !!spot('mech'), `one player can carry what it costs (${C.wood} wood, ${C.stone} stone, ${C.coins} coins) and buy it alone`);
  for (const k of Object.keys(C)) { f[k]--; check(!spot('mech'), `one ${k} short: no`); f[k]++; }
  check(!(useTarget(m, f) || {}).gift, 'nothing to put in at the Hearth any more');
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
  rich(f); f.wood += 7; const s = spot('mech');
  const ev = step(m, f, { build: { kind: 'mech', tx: s[0], ty: s[1] } });
  const G0 = m.golems[0];
  check(!f.mech && m.golems.length === 1 && G0.by === f.id && ev.some(e => e.type === 'mechUp') && f.wood === 7 && !f.stone && !f.coins, 'bought: it stands there, empty, and it came out of your own pocket');
  { // empty: solid, safe from your team, broken by the others; whose it is, and from when
    rich(f); check(/drive it/.test(buildCheck(m, f, 'mech', s[0] + 3, s[1]).why), 'one at a time: not another while yours is waiting');
    const mate = m.fighters.find(q => q.team === 0 && q !== f), foe = m.fighters.find(q => q.team === 1), near = q => Object.assign(q, { alive: true, x: G0.x, y: G0.y + G0.r + 12, shieldT: 0, hp: q.maxHp });
    const human = q => { q.ctrl = 'human'; return q; }, x0 = f.x, y0 = f.y; f.ctrl = 'human'; f.x = G0.x + 200; near(human(mate)); step(m, mate, { my: -1 }, 40); check(Math.hypot(mate.x - G0.x, mate.y - G0.y) >= G0.r + mate.r - 0.6, 'nobody walks through it');
    near(mate); const t = useTarget(m, mate); step(m, mate, { use: true }); step(m, mate, {}); check(t && t.kind === 'golem' && t.wait > M.hold - 5 && t.wait < M.hold && !mate.mech, `a teammate can’t get in yet: it’s yours alone for ${M.hold} s`);
    near(foe); m.fighters.forEach(q => { q.prev = {}; }); const h0 = G0.mech.hp; step(m, foe, { atk: true, aim: -Math.PI / 2 }, 40); check(!useTarget(m, foe) && G0.mech.hp < h0, `an enemy can’t get in, but can hit it (${(h0 - G0.mech.hp).toFixed(0)} off)`); foe.alive = false; foe.respawnT = 1e9; G0.mech.hp = h0;
    m.time = G0.holdT - 1; step(m, mate, {}, 30); check(G0.mech.hp === h0, 'its fire keeps while it waits for you'); m.time = G0.holdT + 0.1; near(mate); check(useTarget(m, mate).wait === 0 && mechWait(m, foe, G0) === Infinity, 'after that, any teammate can');
    mate.ctrl = 'bot'; check(mechWait(m, mate, G0) === Infinity, 'but never a bot, if a person paid for it'); f.ctrl = 'bot'; check(mechWait(m, mate, G0) === 0, 'one a bot left standing, a bot may take');
    f.ctrl = 'human'; mate.alive = false; mate.respawnT = 1e9; mate.ctrl = 'bot'; G0.mech.hp = h0; m.time = 500; G0.mech.wakeT = G0.mech.boltT = 504; G0.holdT = 520; f.x = G0.x + 2; f.y = G0.y + G0.r + 12; f.prev = {}; rich(f); f.wood = 7; f.stone = f.coins = 0;
    const gx = G0.x, gy = G0.y, e = step(m, f, { use: true }); check(f.mech && f.r === M.r && f.x === gx && f.y === gy && !m.golems.length && e.some(v => v.type === 'mechIn' && v.id === f.id), 'you walk up to it and get in: now you drive it'); f.ctrl = 'bot'; }
  { // one left in the only way through a wall (a person's: no bot may take it): the team's bots get past it
    const m2 = fresh(), [g, b] = m2.fighters.filter(q => q.team === 0), n = m2.map.n, X = Math.floor(m2.map.cx / 16), Y = Math.floor(m2.map.cy / 16) + 14; g.ctrl = 'human'; Object.assign(g, { alive: false, respawnT: 1e9 });
    for (let y = -12; y <= 12; y++) for (let x = -6; x <= 6; x++) m2.map.tiles[(Y + y) * n + X + x] = 0; for (let y = -12; y <= 12; y++) if (y) addPiece(m2, X, Y + y, 'stone', 0);
    const e = raiseMech(m2, g, X * 16 + 8, Y * 16 + 8); Object.assign(b, { alive: true, x: (X - 4) * 16 + 8, y: Y * 16 + 8 }); let t = 0; for (; t < 60 * 15 && b.x < (X + 2) * 16; t++) { b.hp = b.maxHp; e.holdT = m2.time + 9; if (b.bot) { b.bot.mode = 'go'; b.bot.thinkT = 9; b.bot.goal = { x: (X + 5) * 16 + 8, y: Y * 16 + 8 }; b.bot.gkind = 'hunt'; } stepMatch(m2, botInputs(m2, {})); }
    check(b.x >= (X + 2) * 16 && !b.mech, `left standing in the only gate: the team's bots squeeze past (${(t / 60).toFixed(1)} s)`); }
  { const m2 = fresh(), g = m2.fighters[0], e = raiseMech(m2, g, m2.map.cx, m2.map.cy + 60); m2.time = e.holdT; const v = step(m2, g, {}, M.life * 60 + 5).find(q => q.type === 'mechDown'); check(v && v.empty && v.byTeam === -1 && !m2.golems.length, `left standing: its fire burns out by itself, ${M.hold + M.life} s after it was made`); }
  { const m2 = fresh(), g = m2.fighters[0], e = raiseMech(m2, g, m2.map.cx, m2.map.cy + 60), foe = m2.fighters.find(q => q.team === 1); foe.alive = true; e.mech.hp = 5; hurt(m2, e, 100, foe, 'melee', 'sword', 1, 0); check(!m2.golems.length && m2.teams[1].score === M.points && m2.events.some(q => q.type === 'mechDown' && q.empty && q.id === g.id), 'broken with nobody in it: the other team gets the points'); }
  { const m2 = fresh(), g = m2.fighters[0], e = raiseMech(m2, g, m2.map.cx, m2.map.cy + 60); m2.time += 30; Object.assign(g, { ctrl: 'human', x: e.x, y: e.y + 20 }); step(m2, g, { use: true }); check(g.mech && g.mech.wakeT - m2.time <= M.start, `one that is awake already moves ${M.start} s after you get in`); }
  { const g = m.fighters.find(q => q.team === 0 && q !== f); Object.assign(g, { alive: true, x: fo.x, y: fo.y + 24 }); rich(g); const yes = () => { for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (buildCheck(m, g, 'mech', fo.tx + x, fo.ty + y).ok) return true; return false; };
    const was = M.most; M.most = 0; const any = yes(); M.most = 1; const one = yes(); M.most = was; check(any && !one, 'a teammate can buy one as well, unless the team is at its limit'); g.alive = false; g.respawnT = 1e9; }
  check(!buildCheck(m, f, 'wall', fo.tx + 5, fo.ty + 5).ok, 'nothing to build with those hands');
  { const y0 = f.y; step(m, f, { my: 1, atk: true, cast: true }, 60); check(Math.abs(f.y - y0) < 1 && !f.act, 'it stands there coming to life first'); step(m, f, {}, M.wake * 60); }
  // walking: slow, over your own walls, through trees
  { const wx = Math.floor(f.x / 16), wy = Math.floor(f.y / 16); for (let i = -3; i <= 3; i++) { const t = m.map.tiles[(wy + 2) * m.map.n + wx + i]; if (!pieceAt(m, wx + i, wy + 2) && t !== undefined) addPiece(m, wx + i, wy + 2, 'stone', 0); }
    const y0 = f.y; step(m, f, { my: 1, aim: Math.PI / 2 }, 120); check(f.y - y0 > 60 && f.y - y0 < 2 * M.speed + 3, `it steps over its own team’s walls, slowly (${(f.y - y0).toFixed(0)} px in 2 s)`); }
  { f.x = m.map.cx; f.y = m.map.cy + 40; f.cd = 0; const turned = (i, n) => { const a0 = f.aim; step(m, f, { ...i, aim: a0 + 3 }, n); return Math.abs(f.aim - a0) / (n / 60); };
    const walk = turned({}, 12); step(m, f, { aim: f.aim }); const wind = turned({ atk: true }, 12); step(m, f, { aim: f.aim }, 36); const after = turned({}, 12); step(m, f, { aim: f.aim }, 90);
    check(walk > 3 && wind >= walk && after < walk / 3, `it turns ${walk.toFixed(1)} radians a second walking, ${wind.toFixed(1)} raising its fists and ${after.toFixed(1)} just after a slam: that's the time to get behind it`); }
  { const to = []; for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; f.x = m.map.cx; f.y = m.map.cy + 40; const h = f.x, v = f.y; step(m, f, { mx: Math.round(Math.cos(a)), my: Math.round(Math.sin(a)), aim: a }, 45); step(m, f, { aim: a }, 5); const w = Math.atan2(f.y - v, f.x - h); if (k % 2 && Math.hypot(f.x - h, f.y - v) > 25 && Math.abs(Math.atan2(Math.sin(w - a), Math.cos(w - a))) > 0.5) to.push(k * 45); if (Math.abs(Math.atan2(Math.sin(f.aim - a), Math.cos(f.aim - a))) > 0.05) to.push('aim ' + k * 45); }
    check(!to.length, 'it walks and faces all eight ways' + (to.length ? ': not ' + to.join(', ') : '')); }
  // hits
  const foe = m.fighters.find(g => g.team === 1); foe.alive = true; f.aim = 0;
  const hit = (kx, ky) => { const h = f.mech.hp; hurt(m, f, 100, foe, 'melee', 'sword', kx, ky); return h - (f.mech ? f.mech.hp : 0); };
  const front = hit(-100, 0), side = hit(0, 100), back = hit(100, 0);
  check(front === 40 && side === 40 && back === 100 * M.back && f.hp === f.maxHp && !f.vx, `in front ${front}, from the side ${side}, on the crystal ${back} of a 100 blow; the driver isn't hurt`);
  // a bot's way through a stone wall with a wooden door in it, five tiles along: by the door (one slam, not four); far from it, straight through
  { const m2 = fresh(), n = m2.map.n, ty = Math.floor(n / 2), mid = Math.floor(n / 2), T = m2.map.tile; m2.map.tiles.fill(m2.map.tiles[ty * n + mid]); m2.map.prop && m2.map.prop.fill(0); for (const b of Object.values(m2.builds)) removePiece(m2, b);
    const cross = off => { for (const b of Object.values(m2.builds)) removePiece(m2, b); for (let x = mid - 30; x <= mid + 30; x++) addPiece(m2, x, ty, x === mid + off || x === mid + off + 1 ? 'door' : 'stone', 1);
      const way = golemPath(m2.map, mid * T, (ty + 8) * T, mid * T, (ty - 8) * T, 0); let at = null; for (let i = 0, p = { x: mid * T, y: (ty + 8) * T }; i < way.length; p = way[i++]) if (at === null && way[i].y <= (ty + 0.5) * T) at = p.x + (way[i].x - p.x) * ((ty + 0.5) * T - p.y) / (way[i].y - p.y || 1); return at === null ? 99 : at / T - mid; };
    const by = cross(5), far = cross(26); check(Math.abs(by - 6) < 1.6 && Math.abs(far) < 2, `a bot's Golem: through the door ${by.toFixed(1)} tiles along (it's at 6), not the stone; with the door 26 away, straight through (${far.toFixed(1)})`); }
  // a slam: stone wall and people
  foe.x = f.x + 34; foe.y = f.y; foe.hp = foe.maxHp; foe.shieldT = 0; f.shieldT = 0; f.cd = 0;
  step(m, f, { atk: true, aim: 0 }, 60); check(foe.hp < foe.maxHp - 30, `its fists hurt (${foe.maxHp - foe.hp})`);
  // how many slams that land until a wall is down (it used to count swings begun, one too many)
  { const count = kind => { const m2 = fresh(), g = m2.fighters[0]; g.mech = { hp: M.hp, max: M.hp, boltT: 0 }; g.r = M.r; g.x = m2.map.cx; g.y = m2.map.cy + 40; g.aim = 0; const tx = Math.floor((g.x + 30) / 16), ty = Math.floor((g.y - 4) / 16), w = addPiece(m2, tx, ty, kind, 1); let n = 0;
      for (let k = 0; k < 60 * 20 && w.hp > 0; k++) { stepMatch(m2, { [g.id]: { atk: true, aim: 0 } }); n += m2.events.filter(e => e.type === 'pieceHit' && e.kind === kind).length; } return w.hp > 0 ? 99 : n; };
    const wood = count('wall'), stone = count('stone'); check(wood === 1 && stone === 4, `a wooden wall takes ${wood} slam, a stone wall ${stone}`); }
  step(m, f, {}, 90);
  { f.x = m.map.cx; f.y = m.map.cy + 40; step(m, f, { aim: 0 }, 60); const x0 = f.x, y0 = f.y, e2 = step(m, f, { cast: true, aim: 2.2 }), q = step(m, f, { aim: 0 }, 18), off = step(m, f, { aim: 0 }, 12); const p = m.projectiles.find(o => o.s === 'bolt');
    check(e2.some(e => e.type === 'charge') && !q.some(e => e.type === 'cast') && off.some(e => e.type === 'cast' && e.s === 'bolt') && p && Math.abs(Math.atan2(p.vy, p.vx) - 2.2) < 0.2, 'a fire blast: it charges first, coming round to where it was aimed, then lets go');
    const e4 = step(m, f, { aim: 0 }, 100), b = e4.filter(e => e.type === 'fireball'); check(b.filter(e => e.s === 'bolt').length === 1 && b.filter(e => e.s === 'cinder').length === 5 && Math.hypot(f.x - x0, f.y - y0) > 4, 'it kicks back, it bursts, and five cinders land round it'); check(!step(m, f, { cast: true, aim: 0 }, 30).some(e => e.type === 'cast'), 'then a wait for the next'); step(m, f, {}); }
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
// Crowded (Connor, 23 Dec: "its slow on turning and frustrating", "when enemies crowd you"): how long it is facing the wrong way,
// how many of its slams hit somebody, and that a few people working together still bring it down from behind.
function crowdTest(check) {
  const n = +process.argv[3] || 40, tune = JSON.parse(process.argv[4] || '{}'), out = [];
  for (let k = 0; k < n; k++) {
    const cfg = makeConfig({}); Object.assign(cfg.mech, tune); const M = cfg.mech, m = createMatch({ seed: 3000 + k * 31, cfg }), many = 3 + (k % 2), TS = m.map.tile;
    m.phase = 'live'; m.time = 500; m.liveT = 200; for (const f of m.fighters) { f.alive = false; f.respawnT = 1e9; }
    const f = m.fighters[0], foes = m.fighters.filter(g => g.team === 1).slice(0, many), at = m.map.forts[0], cx = at.x, cy = at.y + 5 * TS;
    Object.assign(f, { alive: true }); callMech(m, f, cx, cy); f.mech.wakeT = f.mech.boltT = 0; f.cd = 0; f.aim = 0;
    foes.forEach((g, i) => { const a = 1 + (i / many) * 6.28; Object.assign(g, { alive: true, hp: g.maxHp, shieldT: 0, x: cx + Math.cos(a) * 40, y: cy + Math.sin(a) * 40, px: cx, py: cy }); g.weapons[0] = { w: ['sword', 'axe', 'spear'][i % 3], r: 1 }; g.slot = 0; });
    const u = { t: 0, off: 0, near: 0, slams: 0, hits: 0, kills: 0, back: 0, all: 0, down: false, wait: [] }; let want = null;
    while (f.mech && foes.some(g => g.alive) && u.t < 60) {
      const I = botInputs(m, {}); let t = null, d = 1e9; for (const g of foes) if (g.alive) { const q = Math.hypot(g.x - f.x, g.y - f.y); if (q < d) { d = q; t = g; } }
      const a = Math.atan2(t.y - f.y, t.x - f.x), e = Math.abs(((a - f.aim) % 6.2832 + 9.4248) % 6.2832 - 3.1416);
      I[f.id] = { mx: d > 26 ? Math.cos(a) : 0, my: d > 26 ? Math.sin(a) : 0, aim: a, atk: d < 60 };
      if (d < 60) { u.near++; if (e > 1.1) { u.off++; if (want === null) want = m.time; } else if (want !== null) { u.wait.push(m.time - want); want = null; } }
      stepMatch(m, I); u.t += 1 / cfg.tickRate; let hit = false;
      for (const v of m.events) { if (v.type === 'swing' && v.id === f.id) u.slams++; if (v.type === 'hit' && v.w === 'slam') hit = true; if (v.type === 'death' && v.w === 'slam') u.kills++; if (v.type === 'hit' && v.mech) { u.all += v.amount; if (v.back) u.back += v.amount; } if (v.type === 'mechDown') u.down = v.byTeam >= 0; }
      if (hit) u.hits++;
    }
    out.push(u);
  }
  const sum = g => out.reduce((a, u) => a + g(u), 0), W = out.flatMap(u => u.wait).sort((a, b) => a - b), off = sum(u => u.off) / sum(u => u.near), hits = sum(u => u.hits) / sum(u => u.slams);
  console.log(`${n} fights: facing away from the nearest enemy ${Math.round(100 * off)}% of the time · getting round to one takes ${W[W.length >> 1].toFixed(2)} s (slowest tenth ${W[Math.floor(W.length * 0.9)].toFixed(2)}) · ${Math.round(100 * hits)}% of slams hit · ${(sum(u => u.kills) / n).toFixed(1)} takedowns · brought down in ${Math.round(100 * sum(u => +u.down) / n)}% within a minute · they do ${(10 * sum(u => u.all) / sum(u => u.t)).toFixed(0)} damage in 10 s · ${Math.round(100 * sum(u => u.back) / sum(u => u.all))}% of its damage from behind`);
  if (process.argv[4]) return;
  const back = sum(u => u.back) / sum(u => u.all);
  check(off < 0.4 && W[W.length >> 1] < 1.1 && W[Math.floor(W.length * 0.9)] < 1.8, 'with people all round, it comes round to them in about a second (0.10.0, which was no fun: 3.3 s, 99% facing away)');
  check(hits > 0.2, 'and enough slams land'); check(back > 0.6, 'and its crystal can still be reached: most of what they do is from behind');
  const dealt = 10 * sum(u => u.all) / sum(u => u.t); check(n < 40 || dealt > 145, `bots on foot get round it as well as they should: ${dealt.toFixed(0)} damage in 10 s (0.10.3 is 174; 120 when they steered by where they stood, not where their feet were taking them)`);
}
// Out of its own base ("the bots get stuck in the base when they get the golem": Connor, 24 Dec): a base as full as people make
// them, the enemy Hearths walled in all round. Nobody else about: only its way there counts.
function homeTest(check) {
  const n = +process.argv[3] || 48, out = []; let ms = 0, slow = 0;
  for (let k = 0; k < n; k++) {
    const m = createMatch({ seed: 4000 + k * 53, cfg: makeConfig({}) }), f = m.fighters[k % 6], fo = m.map.forts[f.team], TS = m.map.tile; let sd = k * 7919 + 13; const rand = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
    m.phase = 'live'; m.time = 500; m.liveT = 100; for (const g of m.fighters) if (g !== f) { g.alive = false; g.respawnT = 1e9; }
    const free = (tx, ty) => walkableTile(m.map, tx, ty) && !pieceAt(m, tx, ty) && !propAt(m.map, tx, ty);
    for (const e of m.map.forts) if (e !== fo) for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (Math.max(Math.abs(x), Math.abs(y)) === 6 && free(e.tx + x, e.ty + y)) addPiece(m, e.tx + x, e.ty + y, 'wall', e.team);
    for (const kind of ['armory', 'mill', 'mill', 'quarry', 'quarry', 'tower', 'tower', 'tower', 'tower', 'turret', 'turret']) for (let go = 0; go < 60; go++) {
      const tx = fo.tx + Math.round((rand() - 0.5) * 13), ty = fo.ty + Math.round((rand() - 0.5) * 13), T4 = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [tx + x, ty + y]);
      if (T4.every(([x, y]) => free(x, y) && Math.max(Math.abs(x - fo.tx), Math.abs(y - fo.ty)) > 1)) { addPiece(m, tx, ty, kind, f.team); break; } }
    Object.assign(f, { alive: true, hp: f.maxHp, wood: 200, stone: 100, coins: 200 });
    for (let go = 0; go < 200 && !f.mech; go++) {                    // someone standing about at home, asked for one now, as in a match
      f.x = f.px = fo.x + (rand() - 0.5) * 150; f.y = f.py = fo.y + (rand() - 0.5) * 150; if (!free(Math.floor(f.x / TS), Math.floor(f.y / TS))) continue;
      const at = golemSpot(m, f); if (at) callMech(m, f, (at.tx + 1) * TS, (at.ty + 1) * TS); }
    if (!f.mech) { out.push({ k, none: true }); continue; }
    const t0 = f.mech.wakeT, u = { k, left: null, there: null }; let still = 0, lx = f.x, ly = f.y;
    while (f.mech && m.time < t0 + 70 && u.there === null) {
      const a = performance.now(), I = botInputs(m, {}); const b = performance.now() - a; ms += b; if (b > slow) slow = b;
      stepMatch(m, I); if (!f.mech) break; f.mech.hp = f.mech.max;
      if (u.left === null && Math.hypot(f.x - fo.x, f.y - fo.y) > 190) u.left = m.time - t0;
      if (f.bot.siege && Math.hypot(f.x - f.bot.siege.x, f.y - f.bot.siege.y) < 45) u.there = m.time - t0;
    }
    out.push(u);
  }
  const L = out.filter(u => !u.none), left = L.filter(u => u.left !== null).map(u => u.left).sort((a, b) => a - b), there = L.filter(u => u.there !== null).map(u => u.there).sort((a, b) => a - b), late = L.filter(u => u.left === null || u.left > 12);
  console.log(`${L.length} full bases (${n - L.length} with no room for one): out of its base after ${left.length ? left[left.length >> 1].toFixed(1) : '-'} s (slowest ${left.length ? left[left.length - 1].toFixed(1) : '-'}), never out ${L.length - left.length} · at the enemy Hearth after ${there.length ? there[there.length >> 1].toFixed(0) : '-'} s, never ${L.length - there.length} · thinking: ${slow.toFixed(1)} ms at worst`);
  check(L.length >= n * 0.8 && !late.length, `every one gets out of its own base in 12 s${late.length ? ` (${late.length} did not: ${late.slice(0, 8).map(u => u.k).join(', ')})` : ''}`);
  check(there.length === L.length, 'and reaches an enemy Hearth, through the walls round it');
}
// How well bots get out of the way: a plain driver walks at the nearest one and swings when it's in reach. How often is the one
// it goes for hit? (0.10.1: 11% one on one. "The bots are unrealistically good a dodging the golem": Connor, 23 Dec)
function dodgeTest(check) {
  const n = +process.argv[3] || 60, tune = JSON.parse(process.argv[4] || '{}'), res = {};
  for (const many of [1, 4]) {
    let slams = 0, hits = 0, ran = 0;
    for (let k = 0; k < n; k++) {
      const cfg = makeConfig({}); Object.assign(cfg.mech, tune); const m = createMatch({ seed: 5000 + k * 37, cfg }), TS = m.map.tile;
      m.phase = 'live'; m.time = 500; m.liveT = 200; for (const f of m.fighters) { f.alive = false; f.respawnT = 1e9; }
      const f = m.fighters[0], T = 1 + (k % 2), foes = m.fighters.filter(g => g.team === T).sort((a, b) => ((a.id * 7 + k) % 11) - ((b.id * 7 + k) % 11)).slice(0, many), at = m.map.forts[0], cx = at.x, cy = at.y + 5 * TS;
      f.alive = true; callMech(m, f, cx, cy); f.mech.wakeT = f.mech.boltT = 0; f.cd = 0;
      foes.forEach((g, i) => { const a = 1 + (i / many) * 6.28; Object.assign(g, { alive: true, hp: g.maxHp, shieldT: 0, x: cx + Math.cos(a) * 60, y: cy + Math.sin(a) * 60, px: cx, py: cy }); g.weapons[0] = { w: ['sword', 'axe', 'spear'][(i + k) % 3], r: 1 }; g.slot = 0; });
      let aim = null, got = false;
      for (let i = 0; i < 60 * 15 && f.mech; i++) {
        const I = botInputs(m, {}); let t = null, d = 1e9; for (const g of foes) if (g.alive) { const q = Math.hypot(g.x - f.x, g.y - f.y); if (q < d) { d = q; t = g; } } if (!t) break;
        for (const g of foes) g.hp = g.maxHp;
        const a = Math.atan2(t.y - f.y, t.x - f.x), was = f.act; I[f.id] = { mx: d > 20 ? Math.cos(a) : 0, my: d > 20 ? Math.sin(a) : 0, aim: a, atk: d < 38 };
        stepMatch(m, I);
        if (f.act && f.act !== was) { aim = t; got = false; slams++; }
        for (const v of m.events) if (v.type === 'hit' && v.w === 'slam' && aim && v.id === aim.id && !got) { got = true; hits++; }
        if (was && !f.act && aim && !got && Math.hypot(aim.x - f.x, aim.y - f.y) > 38) ran++;
      }
    }
    res[many] = hits / slams; console.log(`${many} bot${many > 1 ? 's' : ' '}: ${slams} slams, the one aimed at was hit ${Math.round(100 * hits / slams)}% of the time`);
  }
  if (process.argv[4]) return;
  check(res[1] > 0.5 && res[1] < 0.9 && res[4] > 0.45, 'bots are hit by about as many slams as people would be: they still get out from under some');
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
  const waits = yes.flatMap(r => r.waits || []); console.log(`  climbed into after ${avg(waits.map(w => ({ w })), r => r.w).toFixed(1)} s (at most ${Math.max(0, ...waits).toFixed(1)}); ${avg(yes, r => r.empty || 0).toFixed(2)} a match lost with nobody in them`);
  console.log(`somebody has one out ${Math.round(100 * avg(yes, r => r.busy / r.ticks))}% of the match · at most ${avg(yes, r => r.peak).toFixed(1)} at once (${Math.max(...yes.map(r => r.peak))} in one match)`);
  console.log(`each stands ${avg(D, u => u.stood).toFixed(0)} s · brought down ${pct(D, u => u.killed)} · ${pct(D, u => u.hearth)} put a Hearth out · breaks ${avg(D, u => u.walls).toFixed(1)} pieces · ${avg(D, u => u.kills).toFixed(1)} takedowns · ${Math.round(100 * D.reduce((a, u) => a + u.back, 0) / Math.max(1, D.reduce((a, u) => a + u.hits, 0)))}% of its damage taken from behind · got within ${avg(D, u => u.near).toFixed(0)} px of a Hearth`);
  for (const [t, L] of [['called by the leaders', U.filter(u => u.rank === 0)], ['by the middle team', U.filter(u => u.rank === 1)], ['by the last team', U.filter(u => u.rank === 2)]]) console.log(`  ${t}: ${L.length} · points gained on the others in the next 75 s: ${avg(L.filter(u => u.gain !== undefined), u => u.gain).toFixed(1)}`);
}
