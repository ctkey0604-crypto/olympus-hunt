// Chat (shared/chat.js): a "player" on team 0 talks during a bot match. Checks: lines come out as 'chat' events, swear
// words are starred, spam is slowed, bots never say anything (Connor, 16 Dec: "silent but intelligent"), but
// "help at our Hearth" still brings teammates home and "push with me" still brings them along.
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
const early = lines.filter(l => l.bot && (l.team < 0 || l.team === me.team));
console.log(`bots said ${early.length} lines in the first part of the match`);
if (early.length) bad('bots should never say anything: ' + early.map(l => name(l.id) + ': ' + l.text).join(' | '));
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
const reply = lines.slice(n0).find(l => l.bot);
const cameHome = helpers.filter(id => { const g = m.fighters.find(f => f.id === id); return g && Math.hypot(g.x - fo.x, g.y - fo.y) < 200; });
console.log(`help call: ${helpers.length} teammates called, ${cameHome.length} home now (far away before: ${away.length}); said: ${reply ? reply.text : 'nothing'}`);
if (reply) bad('a bot answered the call for help: ' + reply.text);
if (!helpers.length || !cameHome.length) bad('a call for help should bring teammates home');
// the bot question
const n1 = lines.length;
sayNext = { text: 'are you guys bots?' }; run(8);
if (lines.slice(n1).some(l => l.bot && l.t - lines[n1].t < 6 && /no|yes|bot/.test(l.text))) bad('nobody should answer the bot question');
// push
const n2 = lines.length;
sayNext = { text: 'push with me' }; step();
const plan = m._plans && m._plans[me.team], pushers = plan ? Object.keys(plan.helpers || {}).length : 0;
run(6);
const pr = lines.slice(n2).find(l => l.bot);
console.log(`push call: ${pushers} teammates coming along; said: ${pr ? pr.text : 'nothing'}`);
if (pr) bad('a bot answered "push with me": ' + pr.text);
if (!pushers) bad('"push with me" should bring teammates along');
// small talk is not a command: no answer
for (const text of ['gg', 'hi', 'nice', 'lol']) {
  const n3 = lines.length;
  sayNext = { text, all: text === 'gg' }; run(6);
  const ans = lines.slice(n3).filter(l => l.bot);
  if (ans.length) bad(`nobody should answer "${text}": ` + ans.map(l => name(l.id) + ': ' + l.text).join(' | '));
}
// the rest of a match: how much do bots talk?
const n4 = lines.length, t4 = m.time;
for (let i = 0; i < 35 * 60 * 60 && m.phase !== 'over'; i++) step();   // to the end of the match
run(6);
const mins = (m.time - t4) / 60;
const all = lines.slice(n4).filter(l => l.bot);
console.log(`the rest of the match: bots said ${all.length} lines in ${mins.toFixed(1)} minutes (to anyone, any team)`);
for (const l of all.slice(0, 10)) console.log(`  ${((l.t - m.liveT) / 60).toFixed(1)}m ${l.team < 0 ? '[all] ' : ''}${name(l.id)}: ${l.text}`);
if (all.length) bad('bots should never say anything (Hearths out, walls hit, takedowns, the end)');
if (m.phase !== 'over') bad('the match should have ended (so the end of a match was checked too)');
console.log(problems ? `${problems} problem(s)` : 'Chat works');
process.exit(problems ? 1 : 0);
