// AUTO-LOCK BUILDING: aim assist for building, so the number keys alone can build a fort.
// For the piece in hand, pick the best spot within reach that follows the team's walls:
//   wall (1)   a gap that would close the fort first (the bots' leak finder, sealJobs), then a tile between two of
//              your walls, then the next tile along a run of walls you're next to, the side you face winning ties.
//   stone (2)  your nearest wooden wall (it turns to stone), else the next tile along a stone run.
//   door (3)   the gap the leak finder keeps for a door, else the wall of yours you're nearest and facing.
//   4-8        a free spot near you with room round it (an armory or tower keeps a tile clear all round); an armory
//              key at your armory upgrades it.
// autoSpot returns { tx, ty } (top-left tile) or null when nothing sensible is in reach; autoSpots returns the best few,
// best first (a phone's Next button steps through them; 2x2 spots never overlap a better one). The spot is only a suggestion:
// building there still goes through buildCheck/tryBuild like any build. Deterministic (no randomness, no clock), so
// the server and bots can use it too.

import { PIECES } from './data.js';
import { pieceAt, buildCheck, sizeOf, footprint } from './build.js';
import { sealJobs, doorFits } from './bots.js';
import { angDiff } from './util.js';
import { T } from './map.js';

const WALLISH = k => k === 'wall' || k === 'stone' || k === 'door';
// Usable: it can be built, or it only lacks wood or stone (the preview still shows it, and pressing says what's short).
const usable = c => c.ok || !!c.short;

// The leak finder walks the whole fort: keep its answer until something is built or broken.
function seals(m, team) {
  const C = m._autoSeal || (m._autoSeal = {}), key = m.nextId + ':' + Object.keys(m.builds).length;
  if (!C[team] || C[team].key !== key) C[team] = { key, jobs: sealJobs(m, team, 6).jobs.filter(j => j.kind !== 'remove') };
  return C[team].jobs;
}

export function autoSpot(m, f, kind, face) { return autoSpots(m, f, kind, face, 1)[0] || null; }

export function autoSpots(m, f, kind, face, want = 6) {
  if (!f || !f.alive || !PIECES[kind]) return [];
  const TS = m.map.tile, reach = m.cfg.fighter.buildReach, s = sizeOf(kind);
  const fx = f.x / TS, fy = f.y / TS;
  const near = (tx, ty, sz = 1) => Math.hypot(tx + sz / 2 - fx, ty + sz / 2 - fy) * TS <= reach + (sz > 1 ? 10 : 0);
  // a small pull toward the side you face, and toward what's close
  const lean = (tx, ty, sz = 1) => {
    const cx = tx + sz / 2, cy = ty + sz / 2, d = Math.hypot(cx - fx, cy - fy);
    return -d * 1.5 + (d > 0.3 ? Math.cos(angDiff(Math.atan2(cy - fy, cx - fx), face)) * 6 : 0);
  };
  // Every candidate keeps its best score (and when it first reached it, so ties go to the earlier one, as they always
  // did); only the top ones are checked against the build rules, best first.
  const cand = new Map();
  let seq = 0;
  const consider = (tx, ty, score) => {
    if (!near(tx, ty, s)) return;
    const k = ty * m.map.n + tx, c = cand.get(k);
    if (!c) cand.set(k, { tx, ty, score, seq: seq++ }); else if (score > c.score) { c.score = score; c.seq = seq++; }
  };
  const ranked = () => {
    const out = [];
    for (const c of [...cand.values()].sort((a, b) => b.score - a.score || a.seq - b.seq)) {
      if (s > 1 && out.some(o => Math.abs(o.tx - c.tx) < s && Math.abs(o.ty - c.ty) < s)) continue;   // a 2x2 spot that overlaps a better one
      if (!usable(buildCheck(m, f, kind, c.tx, c.ty))) continue;
      out.push({ tx: c.tx, ty: c.ty });
      if (out.length >= want) break;
    }
    return out;
  };
  const mine = (x, y, test) => { const b = pieceAt(m, x, y); return !!(b && b.team === f.team && test(b.kind)); };
  const r = Math.ceil(reach / TS) + 1, x0 = Math.floor(fx) - r, y0 = Math.floor(fy) - r, x1 = Math.floor(fx) + r, y1 = Math.floor(fy) + r;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  if (kind === 'wall' || kind === 'stone') {
    const along = kind === 'wall' ? WALLISH : k => k === 'stone';
    if (kind === 'wall') for (const j of seals(m, f.team)) if (j.kind === 'wall') consider(j.tx, j.ty, 100 + lean(j.tx, j.ty));
    if (kind === 'stone') {                         // your wooden walls, nearest and in front first
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (mine(x, y, k => k === 'wall')) consider(x, y, 80 + lean(x, y));
    }
    const fo = m.map.forts[f.team], ring = (x, y) => Math.max(Math.abs(x - fo.tx), Math.abs(y - fo.ty));
    const lone = (x, y) => !DIRS.some(([dx, dy]) => mine(x + dx, y + dy, along));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (pieceAt(m, x, y)) continue;
      let sc = -Infinity;
      for (const [dx, dy] of DIRS) {
        if (!mine(x - dx, y - dy, along)) continue;
        if (mine(x + dx, y + dy, along)) sc = Math.max(sc, 60);                    // fills a gap between two walls
        else if (mine(x - 2 * dx, y - 2 * dy, along)) sc = Math.max(sc, 30);      // carries on a straight run, along its own line
        else if (lone(x - dx, y - dy) || ring(x, y) === ring(x - dx, y - dy)) sc = Math.max(sc, 12);   // grows a lone piece, or turns a corner round the fort
      }
      if (sc > -Infinity) consider(x, y, sc + lean(x, y) - (ring(x, y) <= 2 ? 40 : 0));   // never toward the Hearth's doorstep
    }
    return ranked();
  }
  if (kind === 'door') {
    for (const j of seals(m, f.team)) if (j.kind === 'door') consider(j.tx, j.ty, 100 + lean(j.tx, j.ty));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!mine(x, y, k => k === 'wall' || k === 'stone')) continue;
      // a wall with walls on both sides along one line (a door there leads somewhere)
      const run = (mine(x - 1, y, WALLISH) && mine(x + 1, y, WALLISH)) || (mine(x, y - 1, WALLISH) && mine(x, y + 1, WALLISH));
      consider(x, y, (run ? 40 : 10) + (run && doorFits(m, f.team, x, y) ? 15 : 0) + lean(x, y));   // (with room to walk through it, if there is one)
    }
    return ranked();
  }
  // 2x2 buildings
  if (kind === 'armory') {                          // at your armory: upgrade it
    const a = Object.values(m.builds).find(b => b.team === f.team && b.kind === 'armory');
    if (a && near(a.tx, a.ty, 2)) { const c = buildCheck(m, f, 'armory', a.tx, a.ty); if (c.upgrade || c.piece === a) return usable(c) ? [{ tx: a.tx, ty: a.ty }] : []; }
  }
  const roomy = kind === 'armory' || kind === 'tower' || kind === 'turret' || kind === 'mortar';
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (roomy) {
      let tight = false;
      for (let y = ty - 1; y <= ty + 2 && !tight; y++) for (let x = tx - 1; x <= tx + 2 && !tight; x++) if (pieceAt(m, x, y)) tight = true;
      if (tight) continue;
    }
    let touch = 0;                                  // mills and quarries: as close to their trees or rocks as can be
    if (PIECES[kind].near) for (const [x, y] of footprint(kind, tx, ty)) for (const [dx, dy] of DIRS) { const t = m.map.tiles[(y + dy) * m.map.n + x + dx]; if (t === (PIECES[kind].near === 'tree' ? T.TREE : T.ROCK)) touch++; }
    consider(tx, ty, 50 + touch + lean(tx, ty, 2));
  }
  return ranked();
}
