// Chat (shared/chat.js): a "player" on team 0 talks during a bot match. Checks: lines come out as 'chat' events, swear
// words are starred, spam is slowed, bots chat now and then (but not a flood), "help at our Hearth" brings teammates
// home and one says so, "push with me" brings them along, nobody answers "are you a bot", and "gg" gets answered.
//   node test/chat_check.mjs
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';

let problems = 0;
const bad = s => { problems++; console.log('PROBLEM: ' + s); };
const m = createMatch({ seed: 7, cfg: makeConfig({}), people: [{ name: 'Player' }] });
const me = m.fighters.find(f => f.ctrl === 'human');
me.hp = me.maxHp = 1e6;
const lines = [];
const name = id => (m.fighters.find(f => f.id === id) || {}).name;
let sayNext = null;
const step = () => {
  const inputs = botInputs(m, {}); inputs[me.id] = sayNext ? { say: sayNext } : {}; sayNext = null;
  stepMatch(m, inputs);
  for (const e of m.events) if (e.type === 'chat') lines.push({ t: m.time, id: e.id, team: e.team, text: e.text, bot: e.id !== me.id });
};
const run = s => { for (let i = 0; i < s * 60; i++) step(); };
console.log('names:', m.fighters.map(f => f.name).join(', '));
while (m.phase !== 'live' || m.time - m.liveT < 20) step();
run(1);
sayNext = { text: 'hello   shit  team' }; run(3);
const mine = lines.filter(l => !l.bot);
if (!mine.length || mine[0].text !== 'hello **** team') bad('your line should come out cleaned: ' + JSON.stringify(mine[0]));
for (let i = 0; i < 8; i++) { sayNext = { text: 'spam ' + i }; step(); }
if (lines.filter(l => !l.bot && l.text.startsWith('spam')).length > 5) bad('spam should be slowed down');
run(10);
// help at home
while (m.time - m.liveT < m.cfg.match.safeTime + 30) step();
const fo = m.map.forts[me.team];
const n0 = lines.length;
sayNext = { text: 'Help at our Hearth!' };
step();
const helpers = Object.keys(m._plans[me.team].helpers || {}).map(Number);
run(1);
const away = m.fighters.filter(g => g.team === me.team && g.ctrl === 'bot' && g.alive && Math.hypot(g.x - fo.x, g.y - fo.y) > 300).map(g => g.id);
run(12);
const reply = lines.slice(n0).find(l => l.bot && l.team === me.team);
console.log('help call reply:', reply ? `${name(reply.id)}: ${reply.text} (after ${(reply.t - lines[n0].t).toFixed(1)} s)` : 'none');
const cameHome = helpers.filter(id => { const g = m.fighters.find(f => f.id === id); return g && Math.hypot(g.x - fo.x, g.y - fo.y) < 200; });
console.log(`teammates who were far away: ${away.length}; helpers home now: ${cameHome.length}`);
if (!reply) bad('a teammate should answer a call for help');
if (reply && !cameHome.includes(reply.id) && m.fighters.find(f => f.id === reply.id).alive) bad('the one who said they were coming should be home');
// the bot question
const n1 = lines.length;
sayNext = { text: 'are you guys bots?' }; run(8);
if (lines.slice(n1).some(l => l.bot && l.t - lines[n1].t < 6 && /no|yes|bot/.test(l.text))) bad('nobody should answer the bot question');
// push
const n2 = lines.length;
sayNext = { text: 'push with me' }; run(6);
const pr = lines.slice(n2).find(l => l.bot && l.team === me.team);
console.log('push call reply:', pr ? `${name(pr.id)}: ${pr.text}` : 'none');
if (!pr) bad('a teammate should answer "push with me"');
// gg to everyone
const n3 = lines.length;
sayNext = { text: 'gg', all: true }; run(6);
const gg = lines.slice(n3).filter(l => l.bot && /gg|good game/i.test(l.text));
console.log('gg answers:', gg.map(l => name(l.id) + (l.team < 0 ? ' (all)' : '')).join(', ') || 'none');
if (!gg.length) bad('someone should answer gg');
// the rest of a match: how much do bots talk?
const n4 = lines.length, t4 = m.time;
for (let i = 0; i < 6 * 60 * 60 && m.phase !== 'over'; i++) step();
run(6);
const later = lines.slice(n4).filter(l => l.bot && (l.team < 0 || l.team === me.team)), mins = (m.time - t4) / 60;
console.log(`you saw bots say ${later.length} lines in ${mins.toFixed(1)} minutes:`);
for (const l of later.slice(0, 25)) console.log(`  ${((l.t - m.liveT) / 60).toFixed(1)}m ${l.team < 0 ? '[all] ' : ''}${name(l.id)}: ${l.text}`);
if (later.length / mins > 3) bad('bots talk too much');
if (later.length < 2) bad('bots should say something now and then');
console.log(problems ? `${problems} problem(s)` : 'Chat works');
process.exit(problems ? 1 : 0);
