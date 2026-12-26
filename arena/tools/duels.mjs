// Which weapon beats which? One against one on open grass, from 40 to 160 pixels apart, both full health and Common, no heals: every pair, hundreds of rounds.
//
//   node tools/duels.mjs                                  the game's own bots, then three made-up players: new, okay, good
//   node tools/duels.mjs "WEAPONS.dagger.dmg=12" --n 400
//   ... --players                                       without the game's own bots
//
// A row's number: how often it wins against the column, in a hundred. Even is 50; ± is about 100 / sqrt(n) at two errors.
// The PLAYERS (player() below) miss the way people do: they see where you were a moment ago, are off in their aim and in how far they think
// you are, anew every swing, back away while their weapon comes round, hold a long weapon at its own length, and roll from a swing if
// it's slow enough to see coming. With a shorter weapon they stay on you instead of backing off, and they zigzag up to a bow. So a slow weapon pays for a miss and gets dodged, a quick one doesn't; a wide swing forgives, a spear doesn't.
// How far off people are is a guess (WHO), not measured from real ones.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const GAPS = [40, 70, 110, 160], LEVELS = process.argv.includes('--players') ? [1, 2, 3] : [0, 1, 2, 3], NAMES = ['BOTS      ', 'NEW player', 'OKAY plyr ', 'GOOD plyr '];
const KINDS = process.argv.includes('--new') ? ['dagger', 'sword', 'spear', 'axe', 'mace', 'scythe'] : ['fists', 'dagger', 'sword', 'spear', 'axe', 'bow', 'mace', 'scythe'];
if (isMainThread) {
  const args = process.argv.slice(2), i = args.indexOf('--n'), n = i < 0 ? 200 : +args.splice(i, 2)[1], set = args.filter(a => !a.startsWith('--')).join(';'), W = 4;
  const parts = await Promise.all(Array.from({ length: W }, (_, k) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: { set, n, k, W } }); w.on('message', ok); w.on('error', no); })));
  const { WEAPONS, WEAPON_IDS } = await import('../src/shared/data.js'), { cfgHp } = parts[0];
  console.log(`${n} rounds a pair${set ? '   (' + set + ')' : ''}`);
  console.log('if every hit lands: damage a second, hits, seconds to take down full health');
  for (const w of ['fists', ...WEAPON_IDS]) { const D = { ...WEAPONS[w], ...(parts[0].now[w] || {}) }; if (D.kind === 'bow') { console.log(`  bow     ${(D.maxDmg / (D.drawTime + D.recover)).toFixed(1)}  (full draws)`); continue; } const c = D.windup + D.active + D.recover, h = Math.ceil(cfgHp / D.dmg); console.log(`  ${w.padEnd(7)} ${(D.dmg / c).toFixed(1).padStart(4)}  ${String(h).padStart(2)}  ${((h - 1) * c + D.windup).toFixed(2)}`); }
  if (args.includes('--brief')) { const out = LEVELS.map(l => { const S = {}; for (const p of parts) for (const [k, v] of Object.entries(p.res)) { const [q, a, b] = k.split(' '); if (+q === l) S[a + b] = (S[a + b] || 0) + v[0]; } const v = (a, b) => Math.round(100 * ((a + b) in S ? S[a + b] / n : 1 - S[b + a] / n)); return NAMES[l].slice(0, 4) + ' ' + [['dagger', 'sword'], ['dagger', 'spear'], ['dagger', 'axe'], ['sword', 'spear'], ['sword', 'axe'], ['spear', 'axe'], ['bow', 'dagger'], ['bow', 'sword'], ['bow', 'spear'], ['bow', 'axe'], ...['dagger', 'sword', 'spear', 'axe', 'scythe'].map(w => ['mace', w]), ...['dagger', 'sword', 'spear', 'axe'].map(w => ['scythe', w])].slice(args.includes('--new') ? 10 : 0).map(([a, b]) => `${a.slice(0, 2)}>${b.slice(0, 2)} ${String(v(a, b)).padStart(3)}`).join('  '); }); console.log(out.join('\n')); process.exit(); }
  for (const sharp of LEVELS) {
    const S = {}, T = {}, H = {}; for (const p of parts) for (const [k, v] of Object.entries(p.hit)) { const [q, w] = k.split(' '); if (+q === sharp) { H[w] = H[w] || [0, 0]; H[w][0] += v[0]; H[w][1] += v[1]; } } for (const p of parts) for (const [k, v] of Object.entries(p.res)) { const [s, a, b] = k.split(' '); if (+s !== sharp) continue; S[a + b] = (S[a + b] || 0) + v[0]; T[a + b] = (T[a + b] || 0) + v[1]; }
    console.log(`\n${NAMES[sharp]}   ` + KINDS.map(k => k.padStart(7)).join('') + '     armed average   seconds a fight   swings that hit');
    for (const a of KINDS) { const v = b => a === b ? null : (a + b) in S ? S[a + b] / n : 1 - S[b + a] / n, arm = KINDS.slice(1).filter(b => b !== a).map(v), t = KINDS.slice(1).filter(b => b !== a).map(b => (T[a + b] ?? T[b + a]) / n);
      console.log(`  ${a.padEnd(9)}  ` + KINDS.map(b => (a === b ? '-' : (100 * v(b)).toFixed(0)).padStart(7)).join('') + (100 * arm.reduce((x, y) => x + y, 0) / arm.length).toFixed(0).padStart(13) + (t.reduce((x, y) => x + y, 0) / t.length).toFixed(1).padStart(18) + `${(100 * H[a][0] / Math.max(1, H[a][1])).toFixed(0)}%`.padStart(16)); }
  }
} else {
  const { set, n, k, W } = workerData;
  const [data, { makeConfig }, { createMatch, stepMatch }, { botInputs }, { T: TILE }] = await Promise.all(['data', 'config', 'match', 'bots', 'map'].map(f => import(`../src/shared/${f}.js`)));
  for (const x of set.split(';').map(s => s.trim()).filter(Boolean)) { const [p, v] = x.split('='), [r, ...q] = p.trim().split('.'), last = q.pop(), o = q.reduce((a, b) => a && a[b], data[r]); if (!o || !(last in o) || Number.isNaN(+v)) throw new Error('No such number: ' + p); o[last] = +v; }
  const cfg = makeConfig({}), res = {}, hit = {}, now = Object.fromEntries(KINDS.map(w => [w, { ...data.WEAPONS[w] }]));
  const m = createMatch({ seed: 77 + k, cfg, people: [] }); while (m.phase !== 'live') stepMatch(m, {});
  m.builds = {}; m.chests = []; m.loot = []; m.map.tiles.fill(TILE.GRASS); cfg.match.timeLimit = 1e9; cfg.match.killsToWin = 1e9;
  const A = m.fighters.find(f => f.team === 0), B = m.fighters.find(f => f.team === 1); for (const f of m.fighters) if (f !== A && f !== B) { f.alive = false; f.respawnT = 1e9; f.ctrl = 'none'; }
  // see: seconds behind; aim: radians off (one in three is further); bow: the same with a bow; far: pixels wrong about the distance; wait: up to this
  // long before the next swing; space: how often it backs off after a swing; roll: how often it rolls from a swing it saw in time.
  const WHO = { 1: { see: 0.3, aim: 0.42, bow: 0.16, far: 9, wait: 0.3, space: 0.15, roll: 0.15, weave: 0.35 }, 2: { see: 0.24, aim: 0.28, bow: 0.1, far: 6, wait: 0.16, space: 0.4, roll: 0.35, weave: 0.6 }, 3: { see: 0.19, aim: 0.17, bow: 0.06, far: 4, wait: 0.06, space: 0.7, roll: 0.6, weave: 0.8 } };
  let dice = 1 + k; const rnd = () => { dice = (dice + 0x6d2b79f5) | 0; let t = Math.imul(dice ^ (dice >>> 15), 1 | dice); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const bell = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd()), reachOf = f => { const D = data.WEAPONS[f.weapons[0] ? f.weapons[0].w : 'fists']; return D.kind === 'bow' ? 0 : D.reach; };
  function player(f, g, P) {
    const q = f.pl || (f.pl = { log: [], err: bell() * P.aim, far: bell() * P.far, side: rnd() < 0.5 ? 1 : -1, sideT: 0, inT: 0, wait: 0, away: 0, was: null, seen: null, goal: 1 }), D = data.WEAPONS[f.weapons[0] ? f.weapons[0].w : 'fists'], dt = 1 / 60;
    q.log.push([g.x, g.y, g.act && g.act.type === 'swing' ? g.act : null, g.act ? g.act.t : 0]); if (q.log.length > Math.round(P.see * 60)) q.log.shift();
    const [ox, oy, sw, st] = q.log[0], [nx, ny] = q.log[Math.min(4, q.log.length - 1)], lag = P.see * 0.6, vx = (nx - ox) * 15, vy = (ny - oy) * 15;   // (they guess on from how you were moving, not quite far enough)
    const x = ox + vx * lag, y = oy + vy * lag, d = Math.hypot(x - f.x, y - f.y), to = Math.atan2(y - f.y, x - f.x), I = { aim: to, mx: 0, my: 0 }, go = (a, l = 1) => { I.mx = Math.cos(a) * l; I.my = Math.sin(a) * l; };
    if ((q.sideT -= dt) <= 0) { q.side = rnd() < 0.5 ? 1 : -1; q.sideT = 0.3 + rnd() * 0.8; }
    if (sw && sw !== q.seen && !sw.struck && d < data.WEAPONS[sw.w].reach + f.r + 8) { q.seen = sw; if (rnd() < P.roll && f.stamina > 45 && f.rollT <= 0) { I.roll = true; go(to + Math.PI + q.side * 0.9); return I; } }
    if (f.stamina > 45 && f.rollT <= 0) for (const a of m.projectiles) if (a.kind === 'arrow' && a.team !== f.team && !(q.arrows || (q.arrows = [])).includes(a.id) && a.max === undefined && Math.hypot(a.x - a.sx, a.y - a.sy) > P.see * 500) { q.arrows.push(a.id); if (rnd() < P.roll) { I.roll = true; go(to + 1.57 * q.side); return I; } }
    if (D.kind === 'bow') {
      const drawing = f.act && f.act.type === 'draw';
      if (!drawing && f.cd <= 0) { I.atk = true; q.goal = d < 60 ? 0.35 + rnd() * 0.3 : 0.7 + rnd() * 0.3; q.err = bell() * P.bow; }
      else if (drawing) I.atk = f.act.t < D.drawTime * q.goal;
      I.aim = Math.atan2(y + vy * d / 600 - f.y, x + vx * d / 600 - f.x) + q.err;
      if (d < 110) { go(to + Math.PI + q.side * 0.5); if (!drawing && f.stamina > 40) I.sprint = true; } else go(to + 1.57 * q.side, d > 260 ? 0 : 1);
      return I;
    }
    const foeBow = reachOf(g) === 0, shorter = reachOf(g) - D.reach > 2, busy = f.act && f.act.type === 'swing'; if (busy && f.act.hooked) q.inT = m.time + 1.2; const mine = (D.hook && q.inT > m.time ? D.reach * D.tip + 5 : D.reach) + g.r;
    if (busy) { q.was = f.act; if (f.act.struck && !q.away && !shorter && rnd() < P.space * 0.25) q.away = 0.25 + rnd() * 0.25; } else if (q.was) { q.was = null; q.wait = rnd() * P.wait; q.err = bell() * P.aim; q.far = bell() * P.far; }
    q.wait -= dt; q.away = Math.max(0, q.away - dt); I.aim = to + q.err;
    const longer = !foeBow && D.reach - reachOf(g) > 5, hold = longer ? mine - 5 : mine - 9;
    if (q.away) go(to + Math.PI + q.side * 0.6); else if (d > hold) { go(to + q.side * (foeBow && d > mine + 25 ? P.weave : 0.25)); if (d > mine + (shorter || foeBow ? 8 : 35) && f.stamina > (shorter || foeBow ? 20 : 45)) I.sprint = true; } else if (longer && d < mine - 13) go(to + Math.PI + q.side * 0.7); else go(to + 1.57 * q.side, 0.6);
    if (!busy && q.wait <= 0 && d < mine + q.far + (D.charge ? 25 : 0)) { I.atk = true; q.goal = rnd() < 0.2 ? 0 : 0.7 + rnd() * 0.35; }
    if (busy && D.charge && !f.act.struck) I.atk = !((f.act.ch || 0) >= D.charge.time * q.goal && d < mine + q.far);   // (a mace: up on the way in, down when they seem in reach)
    return I;
  }
  let i = 0;
  for (const sharp of LEVELS) for (let a = 0; a < KINDS.length; a++) for (let b = a + 1; b < KINDS.length; b++) for (let r = 0; r < n; r++) {
    if (i++ % W !== k) continue;
    const side = r & 1 ? -1 : 1; m.loot = []; m.projectiles = []; m.drops = []; m.fires = [];
    [[A, KINDS[a], -side], [B, KINDS[b], side]].forEach(([f, w, s]) => { Object.assign(f, { alive: true, hp: f.maxHp, armor: 0, stamina: f.maxStamina, exhausted: false, act: null, cd: 0, shieldT: 0, rollT: 0, rollCd: 0, vx: 0, vy: 0, wx: 0, wy: 0, spell: '', coins: 0, wood: 0, stone: 0, hurtT: -9, fightT: -9, lastHitT: -9, respawnT: 1e9, weapons: [w === 'fists' ? null : { w, r: 0 }, null], slot: 0, items: { herb: 0, elixir: 0, fire: 0 }, bot: null }); f.x = f.px = m.map.cx + s * GAPS[(r >> 1) % 4] / 2; f.y = f.py = m.map.cy; f.aim = s > 0 ? Math.PI : 0; });
    A.swings = B.swings = A.shots = B.shots = A.hits = B.hits = 0; A.pl = B.pl = null; let t = 0; const start = m.time;
    while (A.alive && B.alive && t++ < 60 * 40) { const I = sharp ? { [A.id]: player(A, B, WHO[sharp]), [B.id]: player(B, A, WHO[sharp]) } : botInputs(m, {}); for (const f of [A, B]) if (I[f.id]) { I[f.id].build = null; I[f.id].call = false; } m.loot = []; stepMatch(m, I); }
    for (const [f, w] of [[A, KINDS[a]], [B, KINDS[b]]]) { const h = hit[`${sharp} ${w}`] || (hit[`${sharp} ${w}`] = [0, 0]); h[0] += f.hits; h[1] += f.swings + f.shots; }
    const win = A.alive === B.alive ? (Math.abs(A.hp - B.hp) < 1 ? 0.5 : A.hp > B.hp ? 1 : 0) : A.alive ? 1 : 0, key = `${sharp} ${KINDS[a]} ${KINDS[b]}`, q = res[key] || (res[key] = [0, 0]); q[0] += win; q[1] += m.time - start;
  }
  parentPort.postMessage({ res, hit, now, cfgHp: cfg.fighter.hp });
}
