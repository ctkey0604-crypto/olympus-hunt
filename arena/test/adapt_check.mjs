// Bots adapt, out of sight (adaptSkill / skillFor in shared/bots.js). Checks: your own team's bots play at the usual
// skill; the other teams' start near normal, a touch softer for a level-1 newcomer and a touch sharper for an old hand
// (never as soft as the old "gentle"); while the person's team crushes the match they sharpen, while it's crushed they
// ease off; bot-only matches don't change.
//   node test/adapt_check.mjs
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs, adaptSkill } from '../src/shared/bots.js';
let problems = 0;
const expect = (ok, s) => { if (!ok) { problems++; console.log('PROBLEM: ' + s); } };
const S = makeConfig({}).bots.skills;
function setup(lv) {
  const m = createMatch({ seed: 7, cfg: makeConfig({}), people: [{ name: 'P', lv }] });
  const me = m.fighters.find(f => f.ctrl === 'human');
  stepMatch(m, botInputs(m, {}));
  const foes = m.fighters.filter(f => f.ctrl === 'bot' && f.team !== me.team), mates = m.fighters.filter(f => f.ctrl === 'bot' && f.team === me.team);
  return { m, me, foes, mates, react: foes[0].bot.sk.react };
}
const lv1 = setup(1), lv3 = setup(3), lv20 = setup(20);
console.log(`enemy bots' reaction time: level 1 ${lv1.react.toFixed(2)} s · level 3 ${lv3.react.toFixed(2)} s · level 20 ${lv20.react.toFixed(2)} s (normal ${S.normal.react}, gentle ${S.gentle.react}, hard ${S.hard.react})`);
expect(lv1.react > lv3.react && lv3.react > lv20.react, 'newcomers should meet slightly softer bots, old hands slightly sharper ones');
expect(lv1.react < S.easy.react, 'a newcomer should never meet bots as soft as before (easy or gentle)');
expect(lv1.mates.every(f => f.bot.sk.react === S.normal.react), 'your own team\'s bots are never worse than normal');
expect(lv20.mates.every(f => Math.abs(f.bot.sk.react - lv20.foes[0].bot.sk.react) < 0.08), 'an old hand\'s own bots should keep up with the other teams\'');
// several people: their average (levels 1 and 5 meet what level 3 meets)
{ const two = createMatch({ seed: 7, cfg: makeConfig({}), people: [{ name: 'P', lv: 1 }, { name: 'Q', lv: 5 }] }); stepMatch(two, botInputs(two, {})); const mine = new Set(two.fighters.filter(f => f.ctrl === 'human').map(f => f.team)), foe = two.fighters.find(f => f.ctrl === 'bot' && !mine.has(f.team)), k = (1 + 2 * two.cfg.bots.humanBoost) / (1 + two.cfg.bots.humanBoost);
  expect(foe && Math.abs(foe.bot.sk.react * k - lv3.react) < 0.02, 'levels 1 and 5 together should meet what level 3 meets: ' + (foe && foe.bot.sk.react * k)); }
// crushing: the person's team far ahead, lots of takedowns
const a = setup(3), r0 = a.react;
a.m.phase = 'live'; a.m.teams.find(t => t.id === a.me.team).score = 60; a.me.kills = 12;
for (let i = 0; i < 8; i++) adaptSkill(a.m);
const r1 = a.foes[0].bot.sk.react;
// crushed
const b = setup(3);
b.m.phase = 'live'; b.m.teams.find(t => t.id !== b.me.team).score = 60; b.me.deaths = 12;
for (let i = 0; i < 8; i++) adaptSkill(b.m);
const r2 = b.foes[0].bot.sk.react;
console.log(`after two minutes: crushing the match ${r1.toFixed(2)} s · being crushed ${r2.toFixed(2)} s (from ${r0.toFixed(2)} s)`);
expect(r1 < r0 && r2 > r0, 'bots should sharpen against a team crushing the match and ease off against one being crushed');
expect(r0 - r1 < 0.09 && r2 - r0 < 0.09, 'but only slightly');
// bot-only: unchanged
const m = createMatch({ seed: 7, cfg: makeConfig({}) }); stepMatch(m, botInputs(m, {}));
expect(m.fighters.every(f => f.bot.sk.react === S.normal.react), 'bot-only matches should be unchanged');
console.log(problems ? `${problems} problem(s)` : 'Bots adapt quietly');
process.exit(problems ? 1 : 0);
