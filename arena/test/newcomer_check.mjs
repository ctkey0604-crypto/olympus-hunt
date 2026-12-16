// New players meet gentler bots (NEWCOMER in config.js). Checks the rules, then measures it: a bot playing the way a
// brand-new player might (the gentle skill: slow to react, often off target) takes a person's seat, and plays the same
// maps against the other teams' bots at each step, from today's normal ones down to gentle.
//
//   node test/newcomer_check.mjs          (about two minutes)
//   node test/newcomer_check.mjs quick    (the rules, and two matches a step)

import { makeConfig, foesFor, PLAYTEST } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';

const quick = process.argv.includes('quick');
let failures = 0;
const fail = msg => { failures++; console.log('  FAIL', msg); };
const expect = (ok, msg) => { if (!ok) fail(msg); };

// ---- the rules ----
console.log('Rules');
expect(foesFor(1) === 'gentle', `level 1 should meet gentle bots, got ${foesFor(1)}`);
expect(foesFor(2) === 'easy' && foesFor(3) === 'easy', 'levels 2 and 3 should meet easy bots');
expect(foesFor(4) === 'steady' && foesFor(5) === 'steady', 'levels 4 and 5 should meet steady bots');
expect(foesFor(6) === null && foesFor(40) === null, 'from level 6 the bots should be the usual ones');
expect(makeConfig({}).bots.foes === null, 'with no choice, every bot should play at the usual skill');
expect(makeConfig({ foes: 'gentle' }).bots.foes === 'gentle', 'a foes choice should reach the match');
for (const s of PLAYTEST.foes.choices) if (s !== 'level') expect(makeConfig({}).bots.skills[s], `no skill called ${s}`);

{ // in a match with a person: the other teams' bots are gentle, the person's teammates are not
  const cfg = makeConfig({ foes: 'gentle' }), S = cfg.bots.skills;
  const m = createMatch({ seed: 7, cfg, people: [{ name: 'Newbie' }] });
  const me = m.fighters.find(f => f.ctrl === 'human');
  stepMatch(m, botInputs(m, {}));
  const bots = m.fighters.filter(f => f.ctrl === 'bot');
  const mates = bots.filter(f => f.team === me.team), foes = bots.filter(f => f.team !== me.team);
  expect(mates.length && mates.every(f => f.bot.sk.react === S.normal.react), 'your own team\'s bots should play at the usual skill');
  expect(foes.length && foes.every(f => f.bot.sk.react === S.gentle.react), 'the other teams\' bots should be gentle');
}
{ // with no person in the match (the title screen, tests), foes changes nothing
  const cfg = makeConfig({ foes: 'gentle' }), m = createMatch({ seed: 7, cfg });
  stepMatch(m, botInputs(m, {}));
  expect(m.fighters.every(f => f.bot.sk.react === cfg.bots.skills.normal.react), 'bot-only matches should be unchanged');
}

// ---- the measure ----
// One match: the person's seat is played by a gentle bot. Returns how it went for that seat and its team.
function play(foes, seed) {
  const cfg = makeConfig({ kills: 50, ...(foes ? { foes } : {}) });
  const m = createMatch({ seed, cfg, people: [{ name: 'Newbie' }] });
  const me = m.fighters.find(f => f.ctrl === 'human');
  stepMatch(m, botInputs(m, {}));            // every bot makes up its mind with a person in the seat
  me.ctrl = 'bot';                            // then a bot plays that seat, the way someone new might
  botInputs(m, {}); me.bot.sk = { ...cfg.bots.skills.gentle }; me.bot.aggro = 0.4;
  let lost = 0, had = true;
  while (m.phase !== 'over') {
    stepMatch(m, botInputs(m, {}));
    const h = m.teams[me.team].hearth; if (had && !h) lost++; had = h;
  }
  const mine = m.teams[me.team].score, place = 1 + m.teams.filter(t => t.score > mine).length;
  return { won: m.winner === me.team, place, kills: me.kills, deaths: me.deaths, lost, min: m.time / 60 };
}

const STEPS = [['normal (today)', null], ['steady (levels 4-5)', 'steady'], ['easy (levels 2-3)', 'easy'], ['gentle (level 1)', 'gentle']];
const SEEDS = quick ? [11, 12] : [11, 12, 13, 14, 15, 16, 17, 18];
console.log(`\nA new player's seat, ${SEEDS.length} matches a step (3 teams of 6, 50 points to win)`);
console.log('  other teams\' bots     team won  avg place  your takedowns  your deaths  deaths/min  your Hearth put out');
const rows = {};
for (const [label, foes] of STEPS) {
  const r = SEEDS.map(s => play(foes, s)), n = r.length, sum = k => r.reduce((a, x) => a + x[k], 0);
  rows[label] = { deathsPerMin: sum('deaths') / sum('min'), place: sum('place') / n };
  console.log(`  ${label.padEnd(21)} ${String(sum('won')).padStart(4)}/${n}   ${(sum('place') / n).toFixed(2).padStart(6)}   ${(sum('kills') / n).toFixed(1).padStart(10)}   ${(sum('deaths') / n).toFixed(1).padStart(10)}   ${(sum('deaths') / sum('min')).toFixed(2).padStart(9)}   ${(sum('lost') / n).toFixed(1).padStart(10)}`);
}
const today = rows[STEPS[0][0]], gentle = rows[STEPS[3][0]];
if (!quick) expect(gentle.deathsPerMin < today.deathsPerMin, 'a new player should be taken down less often by gentle bots than by today\'s');

console.log(failures ? `\n${failures} problem(s)` : '\nAll good');
process.exit(failures ? 1 : 0);
