// PROGRESS: what a match is worth in XP, the levels XP adds up to, and today's three challenges.
// Plain rules with no screen and no storage, so the online server can use the same ones later (see PLAN.md).

// XP from one level to the next: 300 for level 1 to 2, then 60 more each level.
export const LEVEL_XP = lv => 300 + 60 * (lv - 1);
export function levelOf(xp) {
  let lv = 1;
  while (xp >= LEVEL_XP(lv)) { xp -= LEVEL_XP(lv); lv++; }
  return { level: lv, into: xp, need: LEVEL_XP(lv) };
}

// Where your team finished: 1 for first. Teams level on points share a place.
export function placeOf(m, team) {
  const mine = m.teams[team].score;
  return 1 + m.teams.filter(t => t.score > mine).length;
}

// One match's XP, line by line: [{ label, xp }]. Only lines worth something are listed.
export function matchXP(m, me, left = false) {
  const lines = [], add = (label, xp) => { if (xp > 0) lines.push({ label, xp: Math.round(xp) }); };
  const place = placeOf(m, me.team), won = m.winner === me.team;
  add('Played the match', 100);
  if (left) { /* left early: no place */ } else if (won) add('Won the match', 150);
  else if (place === 2) add('Second place', 60);
  add(`${me.kills} takedown${me.kills === 1 ? '' : 's'}`, me.kills * 10);
  add(`${me.assists} assist${me.assists === 1 ? '' : 's'}`, (me.assists || 0) * 4);
  add(`${me.hearthsOut} Hearth${me.hearthsOut === 1 ? '' : 's'} put out`, me.hearthsOut * 75);
  add(`${me.wrecked} building${me.wrecked === 1 ? '' : 's'} wrecked`, me.wrecked * 20);
  add(`${me.built} piece${me.built === 1 ? '' : 's'} built`, Math.min(60, me.built * 2));
  add(`${me.chests} chest${me.chests === 1 ? '' : 's'} opened`, Math.min(30, me.chests * 3));
  add(`${Math.round(me.dmgDealt)} damage`, Math.min(60, Math.floor(me.dmgDealt / 50)));
  return { lines, total: lines.reduce((a, l) => a + l.xp, 0), place, won };
}

// What not winning takes off again. It grows with your level, so a level settles where you play instead of only ever going up:
// last place costs the most, the places between less (second of three about breaks even), the winner nothing. Nobody loses
// XP below level XP_SAFE, and nobody is taken back under it.
export const XP_SAFE = 3;
export function lossXP(level, place, teams, won) {
  if (won || level < XP_SAFE || teams < 2) return 0;
  const k = Math.min(1, Math.max(1, place - 1) / (teams - 1));     // 0: first, 1: last
  return Math.round((k * 30 * level + Math.max(0, 2 * k - 1) * 100) / 5) * 5;
}
const XP_FLOOR = Array.from({ length: XP_SAFE - 1 }, (v, i) => LEVEL_XP(i + 1)).reduce((a, v) => a + v, 0);
// Your XP after a match that earned this much and cost that much.
export const settleXP = (xp, earned, cost) => (earned >= cost ? xp + earned - cost : Math.max(Math.min(xp, XP_FLOOR), xp + earned - cost));
// Leaving early counts as last place, and never as a gain: what it does to your XP (0 or less).
export function quitXP(m, me, xp) {
  const lines = matchXP(m, me, true).lines, earned = lines.reduce((a, l) => a + l.xp, 0);
  return Math.min(0, settleXP(xp, earned, lossXP(levelOf(xp).level, m.teams.length, m.teams.length, false)) - xp);
}

// Daily challenges: three a day, the same for everyone that day, each worth 200 XP. Progress adds up over the day's
// matches. stat(me, m, won) is how much one match counts toward it.
export const CHALLENGE_XP = 200;
export const CHALLENGES = [
  { id: 'kills', text: 'Take down 12 enemies', n: 12, stat: me => me.kills },
  { id: 'build', text: 'Build 30 pieces', n: 30, stat: me => me.built },
  { id: 'chests', text: 'Open 15 chests', n: 15, stat: me => me.chests },
  { id: 'hearth', text: 'Help put out an enemy Hearth', n: 1, stat: (me, m) => m.teams[me.team].hearths },
  { id: 'wreck', text: 'Wreck 3 enemy buildings', n: 3, stat: me => me.wrecked },
  { id: 'win', text: 'Win 2 matches', n: 2, stat: (me, m, won) => (won ? 1 : 0) },
  { id: 'damage', text: 'Deal 3000 damage', n: 3000, stat: me => Math.round(me.dmgDealt) },
  { id: 'ships', text: 'Open 2 supply crates', n: 2, stat: me => me.ships },
  { id: 'play', text: 'Play 3 matches', n: 3, stat: () => 1 },
];
// The day's three, picked from the date (YYYY-MM-DD) so everyone gets the same ones.
export function challengesFor(day) {
  let h = 2166136261;
  for (const c of day) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const pool = CHALLENGES.slice(), out = [];
  while (out.length < 3) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; out.push(pool.splice(h % pool.length, 1)[0]); }
  return out;
}
export const FIRST_WIN_XP = 150;

// CRATES, always with a skin you don't have (client/crates.js). Four ways to get one: every CRATE_LEVELS levels, every CRATE_WINS wins, each day you
// finish all three challenges, and now and then one lies in the big chests in the middle or in a supply crate (CRATE_FIND: how often).
export const CRATE_LEVELS = 3;
export const CRATE_WINS = 5;
export const CRATE_FIND = { big: 0.07, ship: 0.1 };
export const cratesFor = (from, to, each = CRATE_LEVELS) => Math.max(0, Math.floor(to / each) - Math.floor(from / each));
// Wins from before they gave crates (0.16.0): the last three crates' worth still count.
export const winsPaid = wins => Math.max(0, wins - CRATE_WINS * 3);
