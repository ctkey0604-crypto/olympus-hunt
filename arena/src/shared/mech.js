// THE GOLEM ("mech" in the code: its first name). Anyone buys one for themselves from the Build menu with their own wood, stone
// and coins, on their team's own ground (an outpost's counts), and drives it: that fighter IS the Golem until it falls
// (f.mech), so everything that knows fighters (bots, the online copy, the camera) knows it too.
// It walks slowly over trees, rocks and its own walls and breaks everyone else's. It can hardly turn just after a slam:
// that's when to get behind it, where hits on its crystal count most. Its fire burns down by itself. When it falls, the
// driver climbs out. The numbers: mech in config.js; its price: PIECES.mech in data.js.

import { angDiff } from './util.js';
import { moveCircle, nearestOpen } from './physics.js';
import { emit } from './events.js';
import { fell } from './nature.js';

// Why this team can't have (another) one now ('' if it can). The price and the place are up to buildCheck, as for any piece.
export function mechCheck(m, team) {
  const M = m.cfg.mech;
  if (!M || !M.on) return 'No Golems in this match';
  if (m.time - m.liveT < m.cfg.match.safeTime) return 'Not while the Hearths are safe';
  if (M.most && m.fighters.filter(f => f.mech && f.team === team).length >= M.most) return M.most === 1 ? 'Your team has a Golem out already' : `Your team has ${M.most} Golems out already`;
  return '';
}
export function callMech(m, f, x, y) {
  const M = m.cfg.mech;
  f.mech = { hp: M.hp, max: M.hp, boltT: m.time + M.wake, wakeT: m.time + M.wake };
  Object.assign(f, { x, y, px: x, py: y, vx: 0, vy: 0, wx: 0, wy: 0, r: M.r, act: null, rollT: 0, sprinting: false, exhausted: false, shieldT: 0, cd: M.wake });
  emit(m, 'mechUp', { id: f.id, team: f.team, x, y });
}
// A hit on it. kx, ky: the way the blow pushes, so it came from the other side. Returns the damage done.
export function hurtMech(m, g, amount, src, cause, w, kx, ky) {
  const M = m.cfg.mech, blow = cause === 'melee' || cause === 'arrow';
  const back = blow && (kx || ky) ? Math.abs(angDiff(g.aim, Math.atan2(-ky, -kx))) > Math.PI - M.backArc : false;
  amount = Math.max(1, Math.round(amount * (back ? M.back : blow ? M.front : cause === 'fire' && w !== 'ember' ? M.fire : 1)));   // (a turret's ember: all of it)
  g.mech.hp -= amount; g.dmgTaken += amount; g.hurtT = m.time;
  if (src) { src.dmgDealt += amount; g.hurtBy = src.id; }
  emit(m, 'hit', { id: g.id, by: src ? src.id : 0, amount, armor: 0, broke: false, cause, w, x: g.x, y: g.y, mech: true, back });
  if (g.mech.hp <= 0) wreck(m, g, src);
  return amount;
}
function wreck(m, f, src) {
  const M = m.cfg.mech, x = f.x, y = f.y, by = src && src.team !== f.team ? src : null;
  f.mech = null; f.r = m.cfg.fighter.radius; f.act = null; f.cd = 0.3;
  const p = nearestOpen(m.map, x, y, f.team);              // the driver climbs out, whole, with a moment to get away
  f.x = p.x; f.y = p.y; moveCircle(m.map, f, 0, 0, f.r, f.team);
  f.shieldT = m.time + m.cfg.match.spawnShield;
  if (by) {
    const tm = m.teams[by.team];
    tm.score += M.points; tm.bpoints += M.points; by.wrecked++; by.coins += M.coins; by.coinsEarned += M.coins;
  }
  emit(m, 'mechDown', { id: f.id, team: f.team, x, y, by: by ? by.id : 0, byTeam: by ? by.team : -1, points: by ? M.points : 0 });
}
// Every tick: its fire burns down, and what it walks into goes down.
export function updateMechs(m, dt) {
  const M = m.cfg.mech, TS = m.map.tile;
  for (const f of m.fighters) {
    if (!f.mech || !f.alive) continue;
    f.mech.hp -= (f.mech.max / M.life) * dt;
    if (f.mech.hp <= 0) { wreck(m, f, null); continue; }
    const r = f.r + 1;
    for (let ty = Math.floor((f.y - r) / TS); ty <= Math.floor((f.y + r) / TS); ty++) for (let tx = Math.floor((f.x - r) / TS); tx <= Math.floor((f.x + r) / TS); tx++) fell(m, f, tx, ty);
  }
}
