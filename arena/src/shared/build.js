// BUILDING. Pieces (walls, doors, arrow slits, the Hearth) sit on map tiles. The match keeps them in m.builds, keyed
// by tile number; the map keeps a quick lookup (sKind, sTeam) for moving and shooting.
// You can build within your fort's area, close enough to reach, on open ground nobody's standing on.

import { PIECES, BUILD_MENU } from './data.js';
import { T, TILE_FLAGS, F } from './map.js';
import { emit } from './events.js';

export const tileOf = (m, x, y) => [Math.floor(x / m.map.tile), Math.floor(y / m.map.tile)];
export const pieceAt = (m, tx, ty) => (tx < 0 || ty < 0 || tx >= m.map.n || ty >= m.map.n ? null : m.builds[ty * m.map.n + tx] || null);
export const teamPieces = (m, team) => Object.values(m.builds).filter(b => b.team === team && b.kind !== 'hearth').length;

export function addPiece(m, tx, ty, id, team, hpFrac = 1) {
  const P = PIECES[id], i = ty * m.map.n + tx;
  const b = { id: m.nextId++, tx, ty, i, kind: id, team, hp: Math.round(P.hp * hpFrac), maxHp: P.hp, hitT: -9 };
  m.builds[i] = b; m.map.sKind[i] = P.kind; m.map.sTeam[i] = team;
  return b;
}
export function removePiece(m, b) {
  delete m.builds[b.i]; m.map.sKind[b.i] = 0; m.map.sTeam[b.i] = -1;
}

// How much of a hit a piece takes, by what hit it.
export function pieceDamage(m, b, cause, w, amount) {
  const B = m.cfg.build, mat = PIECES[b.kind].mat;
  if (cause === 'melee') return amount * (mat === 'hearth' ? B.vsHearth : w === 'axe' ? B.vsAxe : B.vsMelee);
  if (cause === 'arrow') return amount * B.vsArrow;
  if (cause === 'crate') return B.vsCrate;
  if (cause === 'fire') return amount * (mat === 'wood' ? B.fire.wood : mat === 'stone' ? B.fire.stone : B.fire.hearth);
  return amount;
}
// The first minutes of a match: nobody can hurt a Hearth yet (cfg.match.safeTime), so teams can build.
export const hearthSafe = m => m.phase !== 'live' || m.time - m.liveT < m.cfg.match.safeTime;

export function damagePiece(m, b, amount, src, cause) {
  if (!b || m.phase === 'over' || amount <= 0) return;
  if (b.kind === 'hearth' && hearthSafe(m)) { b.hitT = m.time; emit(m, 'hearthSafe', { x: (b.tx + 0.5) * m.map.tile, y: (b.ty + 0.5) * m.map.tile, team: b.team, by: src ? src.id : 0 }); return; }
  b.hp -= amount; b.hitT = m.time;
  const TS = m.map.tile, x = (b.tx + 0.5) * TS, y = (b.ty + 0.5) * TS;
  emit(m, 'pieceHit', { x, y, kind: b.kind, team: b.team, amount: Math.round(amount), by: src ? src.id : 0, cause });
  if (b.hp > 0) return;
  removePiece(m, b);
  emit(m, 'pieceBreak', { x, y, kind: b.kind, team: b.team, by: src ? src.id : 0 });
  if (b.kind === 'hearth') {
    const tm = m.teams[b.team];
    tm.hearth = false; tm.hearthBackT = m.time + m.cfg.match.hearthRelight;
    // Putting out an enemy Hearth is worth a lot of points, or the match itself (a Playtest setting).
    const by = src && src.team !== b.team ? m.teams[src.team] : null, P = m.cfg.match.hearthPoints;
    let points = 0;
    if (by) { by.hearths++; if (P === 'win') m.hearthWin = { by: by.id, team: b.team }; else { points = P; by.score += P; } }
    emit(m, 'hearthDown', { team: b.team, by: src ? src.id : 0, byTeam: by ? by.id : -1, points, win: P === 'win' && !!by, x, y });
  }
}

// Can this fighter build this piece on this tile right now? { ok, why, upgrade }
export function buildCheck(m, f, kind, tx, ty) {
  const P = PIECES[kind], map = m.map, TS = map.tile, n = map.n;
  if (!P || !BUILD_MENU.includes(kind)) return { ok: false, why: 'Pick a piece to build' };
  if (m.phase !== 'live' || !f.alive) return { ok: false, why: '' };
  if (tx < 1 || ty < 1 || tx >= n - 1 || ty >= n - 1) return { ok: false, why: 'Out of bounds' };
  const fort = map.forts[f.team], cx = (tx + 0.5) * TS, cy = (ty + 0.5) * TS;
  if (Math.hypot(tx - fort.tx, ty - fort.ty) > m.cfg.map.buildRadius) return { ok: false, why: 'Only near your Hearth' };
  if (Math.hypot(cx - f.x, cy - f.y) > m.cfg.fighter.buildReach) return { ok: false, why: 'Too far away' };
  if (Math.max(Math.abs(tx - fort.tx), Math.abs(ty - fort.ty)) <= 1) return { ok: false, why: 'Keep the Hearth clear' };
  const have = pieceAt(m, tx, ty);
  let upgrade = false;
  if (have) {
    if (have.team === f.team && have.kind === 'wall' && kind === 'stone') upgrade = true;
    else return { ok: false, why: have.team === f.team ? 'Already built' : 'Taken' };
  }
  const tile = map.tiles[ty * n + tx];
  if (TILE_FLAGS[tile] & F.SOLID || tile === T.WATER) return { ok: false, why: 'Blocked' };
  if (!upgrade) {
    for (const g of m.fighters) {
      if (!g.alive) continue;
      const nx = Math.max(tx * TS, Math.min(g.x, tx * TS + TS)), ny = Math.max(ty * TS, Math.min(g.y, ty * TS + TS));
      if (Math.hypot(g.x - nx, g.y - ny) < g.r) return { ok: false, why: g === f ? 'You’re standing there' : 'Someone’s in the way' };
    }
    for (const c of m.chests) if (Math.floor(c.x / TS) === tx && Math.floor(c.y / TS) === ty) return { ok: false, why: 'Blocked' };
    for (const d of m.drops) if (d.state !== 'open' && Math.floor(d.x / TS) === tx && Math.floor(d.y / TS) === ty) return { ok: false, why: 'Blocked' };
    if (teamPieces(m, f.team) >= m.cfg.build.pieceCap) return { ok: false, why: 'Your team can’t build any more' };
  }
  for (const [res, n2] of Object.entries(P.cost)) if ((f[res] || 0) < n2) return { ok: false, why: `Needs ${n2} ${res}`, short: res };
  return { ok: true, why: '', upgrade };
}

export function tryBuild(m, f, req) {
  const c = buildCheck(m, f, req.kind, req.tx, req.ty);
  if (!c.ok) { emit(m, 'buildNo', { id: f.id, why: c.why }); return false; }
  const P = PIECES[req.kind];
  for (const [res, n2] of Object.entries(P.cost)) f[res] -= n2;
  let b;
  if (c.upgrade) {
    const old = pieceAt(m, req.tx, req.ty), frac = old.hp / old.maxHp;
    removePiece(m, old);
    b = addPiece(m, req.tx, req.ty, req.kind, f.team, Math.max(0.5, frac));
  } else b = addPiece(m, req.tx, req.ty, req.kind, f.team);
  f.built++;
  emit(m, 'build', { id: f.id, kind: req.kind, upgrade: c.upgrade, x: (req.tx + 0.5) * m.map.tile, y: (req.ty + 0.5) * m.map.tile });
  return b;
}

// Greek fire: a jar bursts into flames that burn wooden walls fast, stone slowly, and enemies standing in it.
export function startFire(m, x, y, team, owner) {
  const B = m.cfg.build.fire;
  m.fires.push({ id: m.nextId++, x, y, r: B.radius, t: B.time, max: B.time, team, owner, acc: 0 });
  emit(m, 'fire', { x, y, team });
}
