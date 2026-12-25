// TEAMMATES WHO FOLLOW YOUR PUSH. A team's bots should feel like people playing alongside you, so there's no command
// to give them. Instead they notice what you're doing, as teammates would: when a real player has been in an enemy's
// territory for a few seconds, or starts hitting an enemy wall or building, up to four of the team come to help, each
// after a short delay of their own (one sooner, one later), and break in with them. The builder stays home. Nothing on
// screen announces it. What they do there: push() in bots.js; the plan they share is the team's own (teamPlan/raid).
// Deterministic (rnd(m) only), so it runs the same on the server.

import { pieceAt, claimOf, pieceCenter, isBuilding } from './build.js';
import { rnd } from './rng.js';

const LOOK_EVERY = 2;          // seconds between looks at what the team's people are doing
const STAY = 3;                // seconds in enemy territory before teammates take notice
const HIT_MEMORY = 6;          // a hit on an enemy piece counts this long
const HELPERS = 4;             // at most this many come
const LAST = 30;               // the help lasts this long after the last sign of a push

// (A person's hits on enemy pieces are noted by damagePiece in build.js as f._hit, remembered for a few seconds.)

export function updateFollow(m) {
  if (m.phase !== 'live' || m.tick % Math.round(LOOK_EVERY * m.cfg.tickRate)) return;
  const TS = m.map.tile;
  for (const h of m.fighters) {
    if (h.ctrl !== 'human' || !h.alive) { if (h.ctrl === 'human') h._inT = 0; continue; }
    // what are they pushing? a piece they're hitting, or an enemy's ground they've been standing in
    let target = null;
    const hit = h._hit;
    if (hit && m.time - hit.t < HIT_MEMORY) { const b = pieceAt(m, hit.tx, hit.ty); if (b && b.id === hit.id) target = b; }
    const tx = Math.floor(h.x / TS), ty = Math.floor(h.y / TS);
    const owner = m.teams.find(t => t.id !== h.team && claimOf(m, t.id, tx, ty));
    h._inT = owner ? (h._inT || 0) + LOOK_EVERY : 0;
    if (!target && owner && h._inT >= STAY) { const fo = m.map.forts[owner.id], hb = pieceAt(m, fo.tx, fo.ty); if (hb && hb.kind === 'hearth') target = hb; }
    if (!target) continue;
    help(m, h, target);
  }
}

function help(m, h, target) {
  m._plans = m._plans || {};
  const p0 = m._plans[h.team], map = m.map, TS = map.tile;
  const same = p0 && p0.ping === 'follow' && p0.by === h.id && p0.target === target.team && m.time < p0.until;
  const fo = map.forts[target.team], c = pieceCenter(m, target);
  const out = target.kind !== 'hearth' && isBuilding(target.kind) && Math.hypot(fo.x - c.x, fo.y - c.y) > (m.cfg.map.buildRadius + 1) * TS;
  const piece = { tx: target.tx, ty: target.ty, id: target.id };
  if (same) {                                       // still at it: the help carries on, aimed at what they hit now
    p0.until = m.time + LAST;
    for (const g of whoComes(m, h)) if (p0.helpers[g.id] === undefined && Object.keys(p0.helpers).length < HELPERS) p0.helpers[g.id] = m.time + 1 + rnd(m) * 3;   // (somebody who couldn't come before)
    p0.bld = out ? piece : null; p0.fixed = !out && target.kind !== 'hearth' ? piece : null;
    return;
  }
  const mates = whoComes(m, h);
  if (!mates.length) return;
  const helpers = {};
  for (const g of mates) helpers[g.id] = m.time + 0.6 + rnd(m) * 2.8;
  m._plans[h.team] = { raid: true, target: target.team, until: m.time + LAST, ping: 'follow', by: h.id, helpers,
    stage: { x: h.x, y: h.y }, go: true, stageT: m.time, breach: null, open: false, pathT: 0,
    bld: out ? piece : null, fixed: !out && target.kind !== 'hearth' ? piece : null };
}

// Who comes: the fighters and the guard, nearest first, each after their own short delay. The builder stays home, unless there's nobody else
// (in Duos the only teammate you have is the builder, and nobody ever came).
function whoComes(m, h) {
  const all = m.fighters.filter(g => g.team === h.team && g.ctrl === 'bot' && g.bot), some = all.some(g => g.bot.role !== 'builder');
  return all.filter(g => g.alive && !g.mech && (g.bot.role !== 'builder' || !some) && g.hp + g.armor > 40)
    .sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y)).slice(0, HELPERS);
}

// CALLS IN CHAT. A person types "push with me" or "help at our Hearth" (chat.js reads it). Teammates who say they're
// coming really come; they're returned, in the order they'll show up, so the first of them can answer.
// Push: what they're hitting or standing in, or else the nearest enemy Hearth that's still lit.
export function callPush(m, h) {
  if (m.phase !== 'live' || !h.alive) return [];
  const TS = m.map.tile;
  let target = null;
  const hit = h._hit;
  if (hit && m.time - hit.t < HIT_MEMORY) { const b = pieceAt(m, hit.tx, hit.ty); if (b && b.id === hit.id) target = b; }
  if (!target) {
    let best = Infinity;
    for (const t of m.teams) {
      if (t.id === h.team || !t.hearth) continue;
      const fo = m.map.forts[t.id], b = pieceAt(m, fo.tx, fo.ty), d = Math.hypot(fo.x - h.x, fo.y - h.y);
      if (b && b.kind === 'hearth' && d < best) { best = d; target = b; }
    }
  }
  if (!target) return [];
  help(m, h, target);
  return comers(m, h.team);
}
// Home: up to three teammates (not the builder, who's home already) head back and gather round the Hearth.
export function callHome(m, h) {
  if (m.phase !== 'live') return [];
  m._plans = m._plans || {};
  const fo = m.map.forts[h.team];
  const mates = m.fighters.filter(g => g.team === h.team && g.ctrl === 'bot' && g.alive && g.bot && g.bot.role !== 'builder')
    .sort((a, b) => Math.hypot(a.x - fo.x, a.y - fo.y) - Math.hypot(b.x - fo.x, b.y - fo.y)).slice(0, HELPERS);
  if (!mates.length) return [];
  const helpers = {};
  for (const g of mates) helpers[g.id] = m.time + 0.8 + rnd(m) * 4;
  m._plans[h.team] = { raid: false, rally: { x: fo.x, y: fo.y }, until: m.time + 25, ping: 'call', by: h.id, helpers };
  return comers(m, h.team);
}
function comers(m, team) {
  const p = m._plans && m._plans[team];
  if (!p || !p.helpers) return [];
  return Object.keys(p.helpers).map(Number).sort((a, b) => p.helpers[a] - p.helpers[b]).map(id => m.fighters.find(g => g.id === id)).filter(Boolean);
}
