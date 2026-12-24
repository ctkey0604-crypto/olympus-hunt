// THE GOLEM ("mech" in the code: its first name). Anyone buys one for themselves from the Build menu with their own wood, stone
// and coins, on their team's own ground (an outpost's counts), and drives it: that fighter IS the Golem until it falls
// (f.mech), so everything that knows fighters (bots, the online copy, the camera) knows it too.
// Bought, it stands there EMPTY (m.golems) until someone walks up to it and climbs in ("make it so you have to get inside of it
// after you make it": Connor, 24 Dec): the one who paid, or after a while anyone on their team. An empty one is shaped like a
// fighter nobody steers (g.mech, g.empty), so blows, arrows and fire land on it as on any other: see bodies() in physics.js.
// It walks slowly over trees, rocks and its own walls and breaks everyone else's. It can hardly turn just after a slam:
// that's when to get behind it, where hits on its crystal count most. Its fire burns down by itself. When it falls, the
// driver climbs out. The numbers: mech in config.js; its price: PIECES.mech in data.js.

import { angDiff } from './util.js';
import { moveCircle, nearestOpen, bodies } from './physics.js';
import { emit } from './events.js';
import { fell } from './nature.js';

// Why this team can't have (another) one now ('' if it can). The price and the place are up to buildCheck, as for any piece.
export function mechCheck(m, team, f) {
  const M = m.cfg.mech;
  if (!M || !M.on) return 'No Golems in this match';
  if (m.time - m.liveT < m.cfg.match.safeTime) return 'Not while the Hearths are safe';
  if (f && m.golems.some(g => g.by === f.id)) return 'Your Golem is still standing there: drive it!';
  if (M.most && bodies(m).filter(g => g.mech && g.team === team).length >= M.most) return M.most === 1 ? 'Your team has a Golem out already' : `Your team has ${M.most} Golems out already`;
  return '';
}
// Bought: it rises out of the ground there, empty, facing you, and comes to life (wakeT) while its owner walks over.
export function raiseMech(m, f, x, y) {
  const M = m.cfg.mech, wakeT = m.time + M.wake;
  const g = { id: m.nextId++, empty: true, by: f.id, team: f.team, x, y, vx: 0, vy: 0, mx: 0, my: 0, aim: Math.PI / 2, r: M.r, alive: true, moving: false, act: null,
    dmgTaken: 0, hurtT: -9, hurtBy: 0, slowT: -9, holdT: m.time + M.hold, mech: { hp: M.hp, max: M.hp, boltT: wakeT, wakeT, skin: (f.look && f.look.skins && f.look.skins[0]) || 0 } };   // (skin: whoever called it up)
  m.golems.push(g);
  emit(m, 'mechUp', { id: f.id, golem: g.id, team: f.team, x, y });
  return g;
}
// How many seconds until this fighter may get into this empty Golem: 0 for now, Infinity for never. Whoever paid for it has it to
// themselves for a while (Connor worried about teammates stealing it), then it's anyone's on the team; bots never take a person's.
export function mechWait(m, f, g) {
  if (g.team !== f.team || f.mech) return Infinity;
  if (g.by === f.id) return 0;
  if (f.ctrl === 'bot') { const o = m.fighters.find(h => h.id === g.by); if (o && o.ctrl === 'human') return Infinity; }
  return Math.max(0, g.holdT - m.time);
}
export function boardMech(m, f, g) {
  const M = m.cfg.mech, i = m.golems.indexOf(g), ready = m.time + M.start; if (i < 0) return;
  m.golems.splice(i, 1);
  emit(m, 'mechIn', { id: f.id, team: f.team, x: g.x, y: g.y, fx: f.x, fy: f.y, by: g.by });
  f.mech = { hp: g.mech.hp, max: g.mech.max, boltT: Math.max(g.mech.boltT, ready), wakeT: Math.max(g.mech.wakeT, ready), skin: g.mech.skin || 0 };
  Object.assign(f, { x: g.x, y: g.y, px: g.x, py: g.y, vx: 0, vy: 0, wx: 0, wy: 0, r: g.r, aim: g.aim, act: null, rollT: 0, sprinting: false, exhausted: false, shieldT: 0, cd: f.mech.wakeT - m.time });
}
// Both at once: someone in one, there and then (the tests).
export const callMech = (m, f, x, y) => boardMech(m, f, raiseMech(m, f, x, y));
// A hit on it. kx, ky: the way the blow pushes, so it came from the other side. Returns the damage done.
export function hurtMech(m, g, amount, src, cause, w, kx, ky) {
  const M = m.cfg.mech, blow = cause === 'melee' || cause === 'arrow';
  const back = blow && (kx || ky) ? Math.abs(angDiff(g.aim, Math.atan2(-ky, -kx))) > Math.PI - M.backArc : false;
  amount = Math.max(1, Math.round(amount * (back ? M.back : blow ? M.front : cause === 'fire' && w !== 'ember' && w !== 'mortar' ? M.fire : 1)));   // (a turret's ember, a mortar: all of it)
  g.mech.hp -= amount; g.dmgTaken += amount; g.hurtT = m.time;
  if (src) { src.dmgDealt += amount; g.hurtBy = src.id; }
  emit(m, 'hit', { id: g.id, by: src ? src.id : 0, amount, armor: 0, broke: false, cause, w, x: g.x, y: g.y, mech: true, back });
  if (g.mech.hp <= 0) wreck(m, g, src);
  return amount;
}
function wreck(m, f, src) {
  const M = m.cfg.mech, x = f.x, y = f.y, by = src && src.team !== f.team ? src : null;
  if (f.empty) m.golems = m.golems.filter(g => g !== f);
  else {
    f.mech = null; f.r = m.cfg.fighter.radius; f.act = null; f.cd = 0.3;
    const p = nearestOpen(m.map, x, y, f.team);            // the driver climbs out, whole, with a moment to get away
    f.x = p.x; f.y = p.y; moveCircle(m.map, f, 0, 0, f.r, f.team);
    f.shieldT = m.time + m.cfg.match.spawnShield;
  }
  if (by) {
    const tm = m.teams[by.team];
    tm.score += M.points; tm.bpoints += M.points; by.wrecked++; by.coins += M.coins; by.coinsEarned += M.coins;
  }
  emit(m, 'mechDown', { id: f.empty ? f.by : f.id, empty: !!f.empty, team: f.team, x, y, by: by ? by.id : 0, byTeam: by ? by.team : -1, points: by ? M.points : 0 });
}
// Every tick: its fire burns down, and what it walks into goes down. (An empty one's fire keeps while only its owner may take it, then
// burns like any other: one that's left behind doesn't stand there for good.)
export function updateMechs(m, dt) {
  const M = m.cfg.mech, TS = m.map.tile;
  for (const g of m.golems) if (m.time >= g.holdT) { g.mech.hp -= (g.mech.max / M.life) * dt; if (g.mech.hp <= 0) wreck(m, g, null); }
  for (const f of m.fighters) {
    if (!f.mech || !f.alive) continue;
    f.mech.hp -= (f.mech.max / M.life) * dt;
    if (f.mech.hp <= 0) { wreck(m, f, null); continue; }
    const r = f.r + 1;
    for (let ty = Math.floor((f.y - r) / TS); ty <= Math.floor((f.y + r) / TS); ty++) for (let tx = Math.floor((f.x - r) / TS); tx <= Math.floor((f.x + r) / TS); tx++) fell(m, f, tx, ty);
  }
}
