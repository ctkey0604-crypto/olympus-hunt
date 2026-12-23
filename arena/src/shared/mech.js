// THE GOLEM ("mech" in the code: its first name). A team pays for it together at its Hearth (wood, stone and coins, a bit at a time). Paid up, one of them calls
// it up from the Build menu, on the team's own ground (an outpost's counts), and drives it: that fighter IS the Golem
// until it falls (f.mech), so everything that knows fighters (bots, the online copy, the camera) knows it too.
// It walks slowly over trees, rocks and its own walls, breaks everyone else's, and turns slower than a person can run round
// it: hits on the crystal on its back count most. Its fire burns down by itself. When it falls, the driver climbs out.
// The numbers: mech in config.js.

import { angDiff } from './util.js';
import { moveCircle, nearestOpen } from './physics.js';
import { emit } from './events.js';
import { fell } from './nature.js';

export const newFund = () => ({ wood: 0, stone: 0, coins: 0, ready: false });
export const mechOf = (m, team) => m.fighters.find(f => f.mech && f.team === team);
// What the team's next Golem still needs: { wood, stone, coins }, or null when it's paid for (or there are none).
export function mechNeeds(m, team) {
  const M = m.cfg.mech, F = m.teams[team].mech;
  if (!M || !M.on || !F || F.ready) return null;
  const out = {};
  for (const k of Object.keys(M.cost)) out[k] = Math.max(0, M.cost[k] - F[k]);
  return out;
}
// What one press at the Hearth would put in from this fighter, or null if they have nothing it needs.
export function mechGift(m, f) {
  const need = mechNeeds(m, f.team);
  if (!need || f.mech) return null;
  let any = 0; const out = {};
  for (const k of Object.keys(need)) { const n = Math.min(m.cfg.mech.give, need[k], Math.floor(f[k] || 0)); if (n > 0) { out[k] = n; any += n; } }
  return any ? out : null;
}
export function giveMech(m, f) {
  const gift = mechGift(m, f), tm = m.teams[f.team], F = tm.mech;
  if (!gift) return;
  for (const [k, n] of Object.entries(gift)) { f[k] -= n; F[k] += n; }
  emit(m, 'mechGive', { id: f.id, team: f.team, gift });
  if (Object.keys(m.cfg.mech.cost).every(k => F[k] >= m.cfg.mech.cost[k])) { F.ready = true; emit(m, 'mechReady', { id: f.id, team: f.team }); }
}
// Why this team can't call one up now ('' if it can). Where is up to buildCheck, as for any building.
export function mechCheck(m, team) {
  const M = m.cfg.mech, F = m.teams[team].mech;
  if (!M || !M.on || !F) return 'No Golems in this match';
  if (!F.ready) return 'Pay for it first, at your Hearth';
  if (m.time - m.liveT < m.cfg.match.safeTime) return 'Not while the Hearths are safe';
  if (mechOf(m, team)) return 'Your team’s Golem is already out';
  return '';
}
export function callMech(m, f, x, y) {
  const M = m.cfg.mech;
  m.teams[f.team].mech = newFund();
  f.mech = { hp: M.hp, max: M.hp, boltT: m.time + M.wake, wakeT: m.time + M.wake };
  Object.assign(f, { x, y, px: x, py: y, vx: 0, vy: 0, r: M.r, act: null, rollT: 0, sprinting: false, exhausted: false, shieldT: 0, cd: M.wake });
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
