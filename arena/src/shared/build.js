// BUILDING. Pieces (walls, doors, the Hearth) sit on one map tile; buildings (armory, mill, quarry, watchtower,
// outpost) cover 2x2. The match keeps each piece once in m.builds, keyed by its top-left tile; m.cover points a
// building's other tiles back to it. The map keeps a quick lookup of every covered tile (sKind, sTeam) for moving
// and shooting. You may build inside your territory: near your Hearth, or near one of your buildings.

import { PIECES, BUILD_MENU, BUILDINGS, fits } from './data.js';
import { T, TILE_FLAGS, F } from './map.js';
import { emit } from './events.js';
import { mechCheck, raiseMech } from './mech.js';
import { bodies } from './physics.js';

export const tileOf = (m, x, y) => [Math.floor(x / m.map.tile), Math.floor(y / m.map.tile)];
export function pieceAt(m, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= m.map.n || ty >= m.map.n) return null;
  const i = ty * m.map.n + tx;
  return m.builds[i] || (m.cover[i] !== undefined ? m.builds[m.cover[i]] || null : null);
}
export const sizeOf = kind => (PIECES[kind] && PIECES[kind].size) || 1;
export const isBuilding = kind => sizeOf(kind) > 1;
// The tiles a piece of this kind covers when placed at (tx, ty).
export function footprint(kind, tx, ty) {
  const s = sizeOf(kind), out = [];
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) out.push([tx + x, ty + y]);
  return out;
}
// Middle of a piece, in pixels.
export const pieceCenter = (m, b) => { const s = sizeOf(b.kind), TS = m.map.tile; return { x: (b.tx + s / 2) * TS, y: (b.ty + s / 2) * TS }; };
export const teamPieces = (m, team) => Object.values(m.builds).filter(b => b.team === team && b.kind !== 'hearth').length;
export const countOf = (m, team, kind) => Object.values(m.builds).filter(b => b.team === team && b.kind === kind).length;
// (asked every tick: the list is kept until a building goes up or comes down)
export function buildingsOf(m, team) {
  const C = m._blds && m._blds.v === m.claimV ? m._blds : (m._blds = { v: m.claimV, lists: [] });
  return C.lists[team] || (C.lists[team] = Object.values(m.builds).filter(b => b.team === team && isBuilding(b.kind)));
}

export function addPiece(m, tx, ty, id, team, hpFrac = 1, by = 0) {
  const P = PIECES[id], n = m.map.n, i = ty * n + tx;
  const b = { id: m.nextId++, tx, ty, i, kind: id, team, hp: Math.round(P.hp * hpFrac), maxHp: P.hp, hitT: -9, by };
  m.builds[i] = b;
  if (isBuilding(id)) m.claimV = (m.claimV || 0) + 1;       // territory changes
  for (const [x, y] of footprint(id, tx, ty)) {
    const j = y * n + x;
    m.map.sKind[j] = P.kind; m.map.sTeam[j] = team;
    if (j !== i) m.cover[j] = i;
  }
  return b;
}
export function removePiece(m, b) {
  const n = m.map.n;
  delete m.builds[b.i];
  if (isBuilding(b.kind)) m.claimV = (m.claimV || 0) + 1;
  for (const [x, y] of footprint(b.kind, b.tx, b.ty)) {
    const j = y * n + x;
    m.map.sKind[j] = 0; m.map.sTeam[j] = -1;
    delete m.cover[j];
  }
}

// Territory: within buildRadius tiles of your Hearth's spot, or within a building's claim of it. Kept as a map of
// tiles per team, worked out again only when a building goes up or comes down.
function claimGrid(m, team) {
  const C = m._claim || (m._claim = { v: -1, grids: [] });
  if (C.v !== m.claimV) { C.v = m.claimV; C.grids = []; }
  if (C.grids[team]) return C.grids[team];
  const n = m.map.n, g = new Uint8Array(n * n), fo = m.map.forts[team];
  const stamp = (cx, cy, r) => {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(n - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(n - 1, Math.ceil(cx + r)); x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) g[y * n + x] = 1;
  };
  stamp(fo.tx + 0.5, fo.ty + 0.5, m.cfg.map.buildRadius);
  for (const b of Object.values(m.builds)) if (b.team === team && isBuilding(b.kind) && PIECES[b.kind].claim) stamp(b.tx + 1, b.ty + 1, PIECES[b.kind].claim);
  return (C.grids[team] = g);
}
export const claimOf = (m, team, tx, ty) => tx >= 0 && ty >= 0 && tx < m.map.n && ty < m.map.n && claimGrid(m, team)[ty * m.map.n + tx] === 1;
export const enemyClaim = (m, team, tx, ty) => m.teams.some(t => t.id !== team && claimOf(m, t.id, tx, ty));

// How much of a hit a piece takes, by what hit it.
export function pieceDamage(m, b, cause, w, amount) {
  const B = m.cfg.build, mat = PIECES[b.kind].mat;
  if (w === 'slam') { const M = m.cfg.mech; return mat === 'hearth' ? M.hearth : isBuilding(b.kind) ? M.building : mat === 'stone' ? M.stone : M.wall; }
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
  const c = pieceCenter(m, b);
  if (b.kind === 'hearth' && hearthSafe(m)) { b.hitT = m.time; emit(m, 'hearthSafe', { x: c.x, y: c.y, team: b.team, by: src ? src.id : 0 }); return; }
  b.hp -= amount; b.hitT = m.time;
  if (src && src.ctrl === 'human' && src.team !== b.team) src._hit = { id: b.id, tx: b.tx, ty: b.ty, team: b.team, t: m.time };   // (teammates notice: follow.js)
  emit(m, 'pieceHit', { x: c.x, y: c.y, kind: b.kind, team: b.team, amount: Math.round(amount), by: src ? src.id : 0, cause });
  if (b.hp > 0) return;
  removePiece(m, b);
  const by = src && src.team !== b.team ? m.teams[src.team] : null, P = PIECES[b.kind];
  let points = 0;
  if (by && P.points) { points = P.points; by.score += points; by.bpoints += points; src.wrecked++; }   // a building is worth a few points
  emit(m, 'pieceBreak', { x: c.x, y: c.y, kind: b.kind, team: b.team, by: src ? src.id : 0, byTeam: by ? by.id : -1, points });
  if (b.kind === 'hearth') {
    const tm = m.teams[b.team];
    tm.hearth = false; tm.hearthBackT = m.time + m.cfg.match.hearthRelight;
    // Putting out an enemy Hearth is worth a lot of points, or the match itself (a Playtest setting).
    const HP = m.cfg.match.hearthPoints;
    let hp = 0;
    if (by) { by.hearths++; src.hearthsOut++; if (HP === 'win') m.hearthWin = { by: by.id, team: b.team }; else { hp = HP; by.score += HP; } }
    emit(m, 'hearthDown', { team: b.team, by: src ? src.id : 0, byTeam: by ? by.id : -1, points: hp, win: HP === 'win' && !!by, x: c.x, y: c.y });
  }
}

// Can this fighter build this piece with its top-left on this tile right now? { ok, why, upgrade, short }
// kind 'remove': can they take down their own piece here?
// A piece that goes straight onto one of yours, taking its place: stone over a wooden wall (stronger), and a door
// into a wall (a way through).
export const replaces = (kind, have) => (kind === 'stone' && have === 'wall') || (kind === 'door' && (have === 'wall' || have === 'stone'));
export function buildCheck(m, f, kind, tx, ty) {
  const map = m.map, TS = map.tile, n = map.n;
  if (!BUILD_MENU.includes(kind) && kind !== 'remove') return { ok: false, why: 'Pick a piece to build' };
  if (m.phase !== 'live' || !f.alive) return { ok: false, why: '' };
  if (f.mech) return { ok: false, why: 'Not while you drive the Golem' };
  if (kind === 'mortar' && m.noMortar) return { ok: false, why: 'Not in this match: someone in it has an old page open' };
  if (kind === 'mech') { const no = mechCheck(m, f.team, f); if (no) return { ok: false, why: no }; }
  if (kind === 'remove') {
    const b = pieceAt(m, tx, ty);
    if (!b) return { ok: false, why: 'Point at one of your pieces' };
    if (b.team !== f.team) return { ok: false, why: 'Not yours' };
    if (b.kind === 'hearth') return { ok: false, why: 'The Hearth stays' };
    const c = pieceCenter(m, b);
    if (Math.hypot(c.x - f.x, c.y - f.y) > m.cfg.fighter.buildReach + (isBuilding(b.kind) ? 10 : 0)) return { ok: false, why: 'Too far away' };
    return { ok: true, why: '', piece: b };
  }
  const P = PIECES[kind], s = sizeOf(kind), tiles = footprint(kind, tx, ty);
  if (tiles.some(([x, y]) => x < 1 || y < 1 || x >= n - 1 || y >= n - 1)) return { ok: false, why: 'Out of bounds' };
  if (kind === 'armory') {                          // an armory built onto your armory raises its level
    const a = tiles.map(([x, y]) => pieceAt(m, x, y)).find(b => b && b.kind === 'armory' && b.team === f.team);
    if (a) {
      const L = BUILDINGS.armory.levels, lv = a.level || 1, at = pieceCenter(m, a);
      if (lv >= L.length) return { ok: false, why: 'Your armory is as good as it gets', piece: a };
      if (Math.hypot(at.x - f.x, at.y - f.y) > m.cfg.fighter.buildReach + 10) return { ok: false, why: 'Too far away', piece: a };
      const cost = L[lv].cost;
      for (const [res, n2] of Object.entries(cost)) if ((f[res] || 0) < n2) return { ok: false, why: `Upgrade needs ${n2} ${res} (you have ${Math.floor(f[res] || 0)})`, short: res, piece: a };
      return { ok: true, why: '', upgrade: true, piece: a, cost, level: lv + 1 };
    }
  }
  const fort = map.forts[f.team], cx = (tx + s / 2) * TS, cy = (ty + s / 2) * TS;
  if (Math.hypot(cx - f.x, cy - f.y) > m.cfg.fighter.buildReach + (s > 1 ? 10 : 0)) return { ok: false, why: 'Too far away' };
  // Where: your territory (an outpost: anywhere but theirs); never the middle plaza or right by a chest.
  if (P.raid) {                                     // an outpost: anywhere, their ground too (a raiding base), but not on their doorstep
    for (const fo of map.forts) if (fo.team !== f.team && tiles.some(([x, y]) => Math.max(Math.abs(x - fo.tx), Math.abs(y - fo.ty)) <= 4)) return { ok: false, why: 'Too close to their Hearth' };
  }
  else if (P.free) {                                // a mortar: anywhere at all, but never on a Hearth's spot or right beside it (one that's out couldn't come back)
    for (const fo of map.forts) if (tiles.some(([x, y]) => Math.max(Math.abs(x - fo.tx), Math.abs(y - fo.ty)) <= 1)) return { ok: false, why: 'Keep the Hearth clear' };
  }
  else if (P.anywhere) { if (tiles.some(([x, y]) => enemyClaim(m, f.team, x, y))) return { ok: false, why: 'Not in their territory' }; }
  else if (!tiles.every(([x, y]) => claimOf(m, f.team, x, y))) return { ok: false, why: 'Only in your territory' };
  if (kind === 'mech') for (const fo of map.forts) if (fo.team !== f.team && Math.max(Math.abs(tx - fo.tx), Math.abs(ty - fo.ty)) <= m.cfg.mech.away) return { ok: false, why: 'Too close to their Hearth' };
  if (tiles.some(([x, y]) => map.tiles[y * n + x] === T.MARBLE)) return { ok: false, why: 'Nobody builds in the middle' };
  for (const c of m.chests) { const ctx = Math.floor(c.x / TS), cty = Math.floor(c.y / TS); if (tiles.some(([x, y]) => Math.abs(x - ctx) <= 1 && Math.abs(y - cty) <= 1)) return { ok: false, why: 'Too close to a chest' }; }
  if (tiles.some(([x, y]) => Math.max(Math.abs(x - fort.tx), Math.abs(y - fort.ty)) <= 1)) return { ok: false, why: 'Keep the Hearth clear' };
  let upgrade = false;
  for (const [x, y] of tiles) {
    const have = pieceAt(m, x, y);
    if (!have) continue;
    if (s === 1 && have.team === f.team && replaces(kind, have.kind)) { upgrade = true; continue; }
    return { ok: false, why: have.team === f.team ? 'Already built' : 'Taken' };
  }
  for (const [x, y] of tiles) { const t = map.tiles[y * n + x]; if (TILE_FLAGS[t] & F.SOLID || t === T.WATER) return { ok: false, why: 'Blocked' }; }
  if (!upgrade) {
    const x0 = tx * TS, y0 = ty * TS, x1 = (tx + s) * TS, y1 = (ty + s) * TS;
    for (const g of bodies(m)) {
      if (!g.alive) continue;
      const nx = Math.max(x0, Math.min(g.x, x1)), ny = Math.max(y0, Math.min(g.y, y1));
      if (Math.hypot(g.x - nx, g.y - ny) < g.r) return { ok: false, why: g === f ? 'You’re standing there' : g.empty ? 'A Golem is standing there' : 'Someone’s in the way' };
    }
    for (const d of m.drops) if (d.state !== 'open' && d.x >= x0 && d.x < x1 && d.y >= y0 && d.y < y1) return { ok: false, why: 'Blocked' };
    if (teamPieces(m, f.team) >= m.cfg.build.pieceCap) return { ok: false, why: 'Your team can’t build any more' };
    if (P.max && countOf(m, f.team, kind) >= P.max) return { ok: false, why: P.max === 1 ? `Your team has its ${P.name.toLowerCase()}` : `Your team has ${P.max} already` };
    if (P.near) {                                     // mills by trees, quarries by rocks
      const want = P.near === 'tree' ? T.TREE : T.ROCK;
      let found = false;
      for (let y = ty - 2; y < ty + s + 2 && !found; y++) for (let x = tx - 2; x < tx + s + 2 && !found; x++) if (x >= 0 && y >= 0 && x < n && y < n && map.tiles[y * n + x] === want) found = true;
      if (!found) return { ok: false, why: P.near === 'tree' ? 'Build it next to trees' : 'Build it next to rocks' };
    }
  }
  for (const [res, n2] of Object.entries(P.cost)) if ((f[res] || 0) < n2) return { ok: false, why: `Needs ${n2} ${res} (you have ${Math.floor(f[res] || 0)})`, short: res };
  return { ok: true, why: '', upgrade };
}

export function tryBuild(m, f, req) {
  const c = buildCheck(m, f, req.kind, req.tx, req.ty);
  if (!c.ok) { emit(m, 'buildNo', { id: f.id, why: c.why }); return false; }
  if (req.kind === 'remove') {                      // taking your own piece down: half its cost back
    const b = c.piece, P = PIECES[b.kind], at = pieceCenter(m, b), share = BUILDINGS.refund * (b.hp / b.maxHp);
    for (const [res, n2] of Object.entries(P.cost || {})) f[res] = Math.min(m.cfg.gather.max, (f[res] || 0) + Math.floor(n2 * share));
    removePiece(m, b);
    emit(m, 'unbuild', { id: f.id, kind: b.kind, team: b.team, x: at.x, y: at.y });
    return true;
  }
  if (req.kind === 'mech') { for (const [res, n2] of Object.entries(PIECES.mech.cost)) f[res] -= n2; raiseMech(m, f, (req.tx + 1) * m.map.tile, (req.ty + 1) * m.map.tile); return true; }
  const P = PIECES[req.kind];
  if (req.kind === 'armory' && c.upgrade) {          // a better armory: better weapons for the whole team
    const a = c.piece, L = BUILDINGS.armory.levels[c.level - 1];
    for (const [res, n2] of Object.entries(c.cost)) f[res] -= n2;
    a.level = c.level; a.maxHp += L.hp; a.hp += L.hp; f.built++;
    const at = pieceCenter(m, a);
    emit(m, 'armoryUp', { id: f.id, team: f.team, level: a.level, x: at.x, y: at.y }); armTeam(m, a);
    return a;
  }
  for (const [res, n2] of Object.entries(P.cost)) f[res] -= n2;
  let b;
  if (c.upgrade) {
    const old = pieceAt(m, req.tx, req.ty), frac = old.hp / old.maxHp;
    removePiece(m, old);
    b = addPiece(m, req.tx, req.ty, req.kind, f.team, Math.max(0.5, frac), f.id);
  } else b = addPiece(m, req.tx, req.ty, req.kind, f.team, 1, f.id);
  if (isBuilding(req.kind)) { b.cd = 0; if (req.kind === 'armory') b.level = 1; }
  f.built++;
  const at = pieceCenter(m, b);
  emit(m, 'build', { id: f.id, kind: req.kind, team: f.team, upgrade: c.upgrade, x: at.x, y: at.y, pid: b.id });
  if (req.kind === 'armory') armTeam(m, b);
  if (!c.upgrade && !isBuilding(req.kind)) linkCorners(m, f, b);
  return b;
}
// The armory is up, or up a level: whoever is alive with empty hands gets the weapon they picked, and weapons that aren't as good as it makes them
// now are. (Until 0.14 you had to walk there or fall first: nearly five of a team's six stood there with their fists.)
function armTeam(m, a) {
  const A = BUILDINGS.armory, r = A.levels[(a.level || 1) - 1].r;
  for (const f of m.fighters) {
    if (f.team !== a.team || !f.alive || f.mech) continue;
    if (!f.weapons[0] && !f.weapons[1]) { f.weapons[f.slot] = { w: fits(m, A.weapons.includes(f.pick) ? f.pick : 'sword'), r }; emit(m, 'pickup', { id: f.id, item: { k: 'weapon', ...f.weapons[f.slot] }, armory: true }); }
    else f.weapons = f.weapons.map(w => (w && w.r < r ? { ...w, r } : w));
  }
}
// Walls complete themselves: a piece that only touches another of yours at a corner gets the corner filled in (free),
// so the run joins up instead of leaving a diagonal step that looks like a gap.
const WALLISH = k => k === 'wall' || k === 'stone' || k === 'door';
function linkCorners(m, f, b) {
  const map = m.map, n = map.n, TS = map.tile, fo = map.forts[f.team];
  const mine = (x, y) => { const p = pieceAt(m, x, y); return p && p.team === f.team && WALLISH(p.kind); };
  const free = (x, y) => {
    if (x < 1 || y < 1 || x >= n - 1 || y >= n - 1 || pieceAt(m, x, y) || !claimOf(m, f.team, x, y)) return false;
    const t = map.tiles[y * n + x];
    if (TILE_FLAGS[t] & F.SOLID || t === T.WATER || t === T.MARBLE || Math.max(Math.abs(x - fo.tx), Math.abs(y - fo.ty)) <= 1) return false;
    for (const g of bodies(m)) { if (!g.alive) continue; const nx = Math.max(x * TS, Math.min(g.x, x * TS + TS)), ny = Math.max(y * TS, Math.min(g.y, y * TS + TS)); if (Math.hypot(g.x - nx, g.y - ny) < g.r) return false; }
    for (const c of m.chests) if (Math.abs(Math.floor(c.x / TS) - x) <= 1 && Math.abs(Math.floor(c.y / TS) - y) <= 1) return false;
    return true;
  };
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = b.tx, y = b.ty;
    if (!mine(x + dx, y + dy) || mine(x + dx, y) || mine(x, y + dy)) continue;
    const opts = [[x + dx, y], [x, y + dy]].filter(([cx, cy]) => free(cx, cy));
    if (!opts.length) continue;
    opts.sort((p, q) => Math.hypot(q[0] - fo.tx, q[1] - fo.ty) - Math.hypot(p[0] - fo.tx, p[1] - fo.ty));   // the outer corner
    const [cx, cy] = opts[0], kind = b.kind === 'stone' ? 'stone' : 'wall';
    const nb = addPiece(m, cx, cy, kind, f.team, 1, f.id);
    emit(m, 'build', { id: f.id, kind, team: f.team, auto: true, x: (cx + 0.5) * TS, y: (cy + 0.5) * TS, pid: nb && nb.id });
  }
}

// Firebombs: a jar bursts into flames that burn wooden walls fast, stone slowly, and enemies standing in it.
// small: a Golem's, { r, t, hot }: smaller, shorter, and this much of the harm.
export function startFire(m, x, y, team, owner, small = null) {
  const B = m.cfg.build.fire;
  if (small) { m.fires.push({ id: m.nextId++, x, y, r: small.r, t: small.t, max: small.t, team, owner, acc: 0, hot: small.hot }); return; }
  m.fires.push({ id: m.nextId++, x, y, r: B.radius, t: B.time, max: B.time, team, owner, acc: 0 });
  emit(m, 'fire', { x, y, team });
}
