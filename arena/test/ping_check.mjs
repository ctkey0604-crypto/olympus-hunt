// The attack ping: a "player" on team 0 pings an enemy Hearth; one bot answers, team 0's bots gather and go in
// together, and more of that fort breaks than in the same match without the ping. (Whether a push can put a defended
// Hearth out is the siege question: see NOTES.md, "Sieges and game flow".)
//   node test/ping_check.mjs
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';

function run(seed, ping) {
  const m = createMatch({ seed, cfg: makeConfig({}), people: [{ name: 'Pinger' }] });
  const me = m.fighters.find(f => f.ctrl === 'human');
  const step = I => { const inputs = botInputs(m, {}); inputs[me.id] = I || {}; stepMatch(m, inputs); return m.events; };
  while (m.phase !== 'live' || m.time - m.liveT < m.cfg.match.safeTime + 5) step();   // past the safe start
  const target = m.fighters.find(f => f.team !== me.team).team, fo = m.map.forts[target];
  let dmg = 0, hearthDmg = 0, breaks = 0, acks = 0, near = 0, maxNear = 0;
  for (let t = 0; t < 60 * 70; t++) {
    const ev = step(ping && t === 0 ? { ping: { x: fo.x, y: fo.y } } : {});
    for (const e of ev) {
      if (e.type === 'pieceHit' && e.team === target && Math.hypot(e.x - fo.x, e.y - fo.y) < 9 * m.map.tile) { const by = m.fighters.find(g => g.id === e.by); if (by && by.team === me.team) { dmg += e.amount; if (e.kind === 'hearth') hearthDmg += e.amount; } }
      if (e.type === 'pieceBreak' && e.team === target && Math.hypot(e.x - fo.x, e.y - fo.y) < 9 * m.map.tile) breaks++;
      if (e.type === 'pingAck') acks++;
    }
    if (t % 60 === 0) { near = m.fighters.filter(g => g.team === me.team && g.alive && g !== me && Math.hypot(g.x - fo.x, g.y - fo.y) < 200).length; maxNear = Math.max(maxNear, near); }
  }
  return { dmg: Math.round(dmg), hearthDmg: Math.round(hearthDmg), breaks, acks, maxNear, hearth: m.teams[target].hearth ? 'burning' : 'OUT' };
}
let problems = 0;
const seeds = [11, 22, 33];
let withP = 0, without = 0, together = 0, brokeP = 0, brokeN = 0;
for (const s of seeds) {
  const a = run(s, false), b = run(s, true);
  without += a.dmg; withP += b.dmg; brokeN += a.breaks; brokeP += b.breaks; if (b.maxNear >= 3) together++;
  console.log(`seed ${s}: no ping: ${a.dmg} damage to the fort (Hearth ${a.hearthDmg}), ${a.breaks} pieces broken, at most ${a.maxNear} bots there · ping: ${b.dmg} (Hearth ${b.hearthDmg}), ${b.breaks} broken, ${b.maxNear} bots together, Hearth ${b.hearth}, "On it!" ${b.acks}`);
  if (b.acks !== 1) { problems++; console.log('PROBLEM: one bot should answer the ping'); }
}
if (together < 2) { problems++; console.log('PROBLEM: in most matches at least 3 bots should go in together'); }
if (brokeP <= brokeN) { problems++; console.log('PROBLEM: a ping should break more of that fort'); }
console.log(problems ? `${problems} problem(s)` : `Pings work: ${brokeP} pieces of the fort broken with a ping against ${brokeN} without (damage ${withP} against ${without})`);
process.exit(problems ? 1 : 0);
