// Teammates follow a player's push (shared/follow.js): a "player" on team 0 walks into an enemy fort's territory and
// stays there. Two or three of team 0's fighters should come, at different moments (not all at once, like people),
// the builder and guard stay home, and more of that fort breaks than when the player stays home.
//   node test/follow_check.mjs
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';

function run(seed, push) {
  const m = createMatch({ seed, cfg: makeConfig({}), people: [{ name: 'Player' }] });
  const me = m.fighters.find(f => f.ctrl === 'human');
  me.hp = me.maxHp = 1e6;                                   // (the test player can't fall: it only stands there)
  const step = () => { const inputs = botInputs(m, {}); inputs[me.id] = {}; stepMatch(m, inputs); };
  while (m.phase !== 'live' || m.time - m.liveT < m.cfg.match.safeTime + 5) step();
  const target = m.fighters.find(f => f.team !== me.team).team, fo = m.map.forts[target], home = m.map.forts[me.team];
  if (push) { const a = Math.atan2(home.y - fo.y, home.x - fo.x); me.x = fo.x + Math.cos(a) * 7 * m.map.tile; me.y = fo.y + Math.sin(a) * 7 * m.map.tile; }
  let breaks = 0;
  const arrived = new Map();
  for (let t = 0; t < 60 * 60; t++) {
    if (push) { me.vx = me.vy = 0; }
    step();
    for (const e of m.events) if (e.type === 'pieceBreak' && e.team === target && Math.hypot(e.x - fo.x, e.y - fo.y) < 9 * m.map.tile) breaks++;
    for (const g of m.fighters) if (g.team === me.team && g !== me && g.alive && !arrived.has(g.id) && Math.hypot(g.x - fo.x, g.y - fo.y) < 200) arrived.set(g.id, { t: t / 60, role: g.bot && g.bot.role });
  }
  return { breaks, arrived: [...arrived.values()] };
}
let problems = 0, pushB = 0, homeB = 0, spread = 0, runs = 0;
for (const s of [11, 22, 33, 44]) {
  const a = run(s, false), b = run(s, true);
  homeB += a.breaks; pushB += b.breaks; runs++;
  const times = b.arrived.map(x => x.t).sort((x, y) => x - y);
  if (times.length >= 2 && times[times.length - 1] - times[0] > 2) spread++;
  console.log(`seed ${s}: player stays home: ${a.breaks} pieces of that fort broken · player pushes in: ${b.breaks} broken; teammates came: ${b.arrived.map(x => `${x.role} at ${x.t.toFixed(0)}s`).join(', ') || 'none'}`);
  if (b.arrived.some(x => x.role === 'builder')) { problems++; console.log('PROBLEM: the builder should stay home'); }
  if (b.arrived.length > 4) { problems++; console.log('PROBLEM: only a few should come, not everyone'); }
}
if (pushB <= homeB) { problems++; console.log('PROBLEM: teammates following a push should break more of that fort'); }
if (spread < runs / 2) { problems++; console.log('PROBLEM: teammates should come at different moments, not all at once'); }
console.log(problems ? `${problems} problem(s)` : `Teammates follow a push: ${pushB} pieces broken against ${homeB} when the player stays home`);
process.exit(problems ? 1 : 0);
