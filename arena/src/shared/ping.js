// PINGS: a player marks a spot for their team, and the bots on that team answer.
//   on an enemy wall, building or near their Hearth: ATTACK. The team's bots (all but one builder) meet between you and
//     the target, set off together once three are there or you are close, and go in: what you marked, else the door
//     or the weakest wall, then the Hearth.
//   on your own ground: DEFEND. The bots come home to that spot and fight whoever is there.
//   anywhere else: GO. The bots gather there.
// One ping per player; it lasts PING_LIFE seconds, or until its target falls (a wall that falls moves it on to the Hearth). Part of the buttons a player sends
// (input.ping = { x, y }), so it works the same offline and online. The bots' side is in bots.js (teamPlan/raid).

import { pieceAt, claimOf, isBuilding, pieceCenter } from './build.js';
import { nearestOpen } from './physics.js';
import { emit } from './events.js';

export const PING_LIFE = 75;                        // long enough to walk across the map, gather and get in

export function setPing(m, f, at) {
  if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.y) || m.phase !== 'live') return;
  const map = m.map, TS = map.tile, x = Math.max(0, Math.min(map.w, at.x)), y = Math.max(0, Math.min(map.h, at.y));
  const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  // what's there: an enemy piece under or near it, an enemy Hearth close by, or your own ground
  let target = null, bd = 3.2 * TS;
  for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) {
    const b = pieceAt(m, tx + ox, ty + oy);
    if (!b || b.team === f.team) continue;
    const c = pieceCenter(m, b), d = Math.hypot(c.x - x, c.y - y) - (b.kind === 'hearth' ? TS : 0);
    if (d < bd) { bd = d; target = b; }
  }
  if (!target) for (const fo of map.forts) {
    if (fo.team === f.team || Math.hypot(fo.x - x, fo.y - y) > 7 * TS) continue;
    target = pieceAt(m, fo.tx, fo.ty);
  }
  const kind = target ? 'attack' : claimOf(m, f.team, tx, ty) ? 'defend' : 'go';
  m.pings = (m.pings || []).filter(p => p.by !== f.id);
  const p = { id: m.nextId++, by: f.id, team: f.team, kind, x: Math.round(x), y: Math.round(y), until: m.time + PING_LIFE,
    on: target ? { id: target.id, tx: target.tx, ty: target.ty, kind: target.kind, team: target.team } : null };
  m.pings.push(p);
  // the team's bots take it up: a raid on that team (the plan the bots already follow, aimed where you pointed)
  m._plans = m._plans || {};
  if (kind === 'attack') {
    const home = map.forts[f.team], fo = map.forts[target.team], c = pieceCenter(m, target);
    const out = target.kind !== 'hearth' && (isBuilding(target.kind) && Math.hypot(fo.x - c.x, fo.y - c.y) > (m.cfg.map.buildRadius + 1) * TS);
    // meet a little way short of the target, on the side the pinger is on
    const from = Math.hypot(f.x - c.x, f.y - c.y) > 60 ? f : home, a = Math.atan2(from.y - c.y, from.x - c.x), d = out ? 4 * TS : (m.cfg.map.buildRadius + 2) * TS;
    const sx = out ? c.x : fo.x, sy = out ? c.y : fo.y;
    m._plans[f.team] = { raid: true, target: target.team, until: p.until, ping: p.id, by: f.id,
      stage: nearestOpen(map, sx + Math.cos(a) * d, sy + Math.sin(a) * d, f.team), go: false, stageT: m.time, breach: null, open: false, pathT: 0,
      bld: out ? { tx: target.tx, ty: target.ty, id: target.id } : null,
      fixed: !out && target.kind !== 'hearth' ? { tx: target.tx, ty: target.ty, id: target.id } : null };
  } else m._plans[f.team] = { raid: false, until: p.until, ping: p.id, by: f.id, rally: nearestOpen(map, x, y, f.team), defend: kind === 'defend' };
  emit(m, 'ping', { id: p.id, by: f.id, team: f.team, kind, x: p.x, y: p.y, on: p.on ? p.on.kind : null, onTeam: p.on ? p.on.team : -1 });
  // one of the bots says it's on it (the nearest that isn't the builder)
  let ack = null, ad = Infinity;
  for (const g of m.fighters) {
    if (g.team !== f.team || g.ctrl !== 'bot' || !g.alive || (g.bot && g.bot.role === 'builder')) continue;
    const dd = Math.hypot(g.x - x, g.y - y);
    if (dd < ad) { ad = dd; ack = g; }
  }
  if (ack) emit(m, 'pingAck', { id: ack.id, team: f.team, kind });
}
// Pings end when their time is up or what they marked is gone (and the bots' plan with them).
export function updatePings(m) {
  if (!m.pings || !m.pings.length) return;
  const keep = [];
  for (const p of m.pings) {
    let gone = p.on && (() => { const b = pieceAt(m, p.on.tx, p.on.ty); return !b || b.id !== p.on.id; })();
    const plan = m._plans && m._plans[p.team];
    if (gone && (p.on.kind === 'wall' || p.on.kind === 'stone' || p.on.kind === 'door')) {   // the way in is open: on to their Hearth
      const fo = m.map.forts[p.on.team], h = pieceAt(m, fo.tx, fo.ty);
      if (h && h.kind === 'hearth') {
        p.on = { id: h.id, tx: h.tx, ty: h.ty, kind: 'hearth', team: h.team }; gone = false;
        if (plan && plan.ping === p.id) { plan.fixed = null; plan.go = true; plan.pathT = 0; }
        emit(m, 'pingOn', { id: p.id, team: p.team, on: 'hearth' });
      }
    }
    const pinger = m.fighters.find(g => g.id === p.by);
    if (m.time < p.until && !gone && pinger && pinger.ctrl === 'human') { keep.push(p); continue; }
    if (plan && plan.ping === p.id) plan.until = m.time;
    emit(m, 'pingEnd', { id: p.id, team: p.team, done: !!gone });
  }
  m.pings = keep;
}
