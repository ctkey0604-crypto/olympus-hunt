// SEATS. Every fighter is a seat on a team. A seat is played by a person or by a bot, and that can change mid-match:
// someone joins and takes over a bot's seat; someone leaves and a bot carries on in their place. The rules never care
// which: they only see buttons.
//
// Where a new person goes, so real players end up together:
//   1. the team that already has the most real players, while it still has a bot seat to take over;
//   2. once that team is full of people, the team with the fewest real players (so it never becomes 6 against 2);
//   3. a group joining together (a party) always goes to one team with room for all of them.

import { NAMES } from './data.js';

export const humansOn = (m, team) => m.fighters.filter(f => f.team === team && f.ctrl === 'human').length;
export const botSeats = (m, team) => m.fighters.filter(f => f.team === team && f.ctrl === 'bot');

export function teamForPeople(m, party = 1) {
  const teams = m.teams.map(t => ({ id: t.id, humans: humansOn(m, t.id), free: botSeats(m, t.id).length })).filter(t => t.free >= party);
  if (!teams.length) return -1;
  const withPeople = teams.filter(t => t.humans > 0).sort((a, b) => b.humans - a.humans || a.id - b.id);
  if (withPeople.length) return withPeople[0].id;
  teams.sort((a, b) => a.humans - b.humans || a.id - b.id);
  return teams[0].id;
}

// A person takes over a bot's seat. If the bot is standing somewhere, it steps out (no kill, no loot) and the person
// comes in at their Hearth a moment later. Returns the fighter, or null when every seat is taken by people.
export function joinSeat(m, name, team = teamForPeople(m)) {
  if (team < 0) return null;
  const seats = botSeats(m, team);
  if (!seats.length) return null;
  const f = seats.find(s => !s.alive) || seats[0];
  f.ctrl = 'human'; f.name = name; f.bot = null;
  if (f.alive && m.phase === 'live') { f.alive = false; f.respawnT = 0.5; f.act = null; }
  return f;
}
// A person leaves: a bot takes the seat right where it is and carries on.
export function leaveSeat(m, f) {
  f.ctrl = 'bot'; f.bot = null; f.prev = {};
  const used = new Set(m.fighters.map(g => g.name));
  f.name = NAMES.find(n => !used.has(n)) || 'Bot';
  return f;
}
