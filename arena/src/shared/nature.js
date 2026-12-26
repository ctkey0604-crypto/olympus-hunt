// TREES AND ROCKS. Every hit on one gives wood or stone and wears it down. A tree that has given all it has falls
// over and leaves a stump you can walk over; a rock crumbles into pebbles. Both come back after a while, as long as
// nobody (and nothing) is in the way, so the map never runs out and the forest slowly closes back in.

import { T } from './map.js';
import { emit } from './events.js';
import { bodies } from './physics.js';
import { WEAPONS } from './data.js';

// The outer two rings of trees are the edge of the world: they give wood but never fall.
const edge = (map, tx, ty) => Math.min(tx, ty, map.n - 1 - tx, map.n - 1 - ty) < 2;

// How much a tree or rock holds before it goes. Same units as the wood and stone it gives.
export function natureLeft(m, tx, ty) {
  const map = m.map, i = ty * map.n + tx, v = map.tiles[i], G = m.cfg.gather;
  const full = v === T.TREE ? G.tree : v === T.ROCK ? G.rock : 0;
  return { full, left: Math.max(0, full - map.worn[i]), frac: full ? map.worn[i] / full : 0 };
}

// How long a hit is worth: the whole swing, in ticks (it ends on the first one past its time). A hit gives that much of cfg.gather.time's worth of a tree or
// rock, so everything gathers at the same speed (Connor: "balance it out for all the weapons"), and a weapon added or changed in data.js stays even by itself.
const swingTime = w => { const D = WEAPONS[w] || WEAPONS.fists; return (Math.floor((D.windup + D.active + D.recover) * 60 + 1e-6) + 1) / 60; };

// A melee hit on the tile at (tx, ty). Returns true if it was a tree or rock.
export function hitNature(m, f, tx, ty, w, x, y, held = 0) {   // held: how long a mace was charged for (that counts as part of the swing)
  const map = m.map;
  if (tx < 0 || ty < 0 || tx >= map.n || ty >= map.n) return false;
  const i = ty * map.n + tx, v = map.tiles[i];
  if (v !== T.TREE && v !== T.ROCK) return false;
  const G = m.cfg.gather, res = v === T.TREE ? 'wood' : 'stone';
  // Whole numbers only: what's left over (a fraction, or more than this tree still had) goes on your next hit. (_gather: in seconds, never more than a swing.)
  const full = v === T.TREE ? G.tree : G.rock, swing = swingTime(w) + (held || 0), have = swing + (f._gather || 0), a = full / G.time;
  const n = Math.max(1, Math.min(edge(map, tx, ty) ? full : full - map.worn[i], Math.floor(have * a + 1e-6)));
  f._gather = Math.max(0, Math.min(swing, have - n / a));
  const before = f[res];
  f[res] = Math.min(G.max, f[res] + n);
  emit(m, 'gather', { id: f.id, res, amount: f[res] - before, x, y, full: f[res] >= G.max, tx, ty });
  if (edge(map, tx, ty)) return true;
  map.worn[i] = Math.min(65535, map.worn[i] + n);
  if (map.worn[i] >= full) fell(m, f, tx, ty);
  return true;
}
// (also what a Golem does to whatever it walks into or hits)
export function fell(m, f, tx, ty) {
  const map = m.map, G = m.cfg.gather, i = ty * map.n + tx, v = map.tiles[i];
  if (tx < 0 || ty < 0 || tx >= map.n || ty >= map.n || (v !== T.TREE && v !== T.ROCK) || edge(map, tx, ty)) return;
  // It goes: the tree falls away from whoever cut it, the rock breaks apart.
  map.tiles[i] = v === T.TREE ? T.STUMP : T.PEBBLES;
  map.worn[i] = 0;
  const TS = map.tile, cx = (tx + 0.5) * TS, cy = (ty + 0.5) * TS;
  m.regrow.push({ i, tile: v, t: m.time + (v === T.TREE ? G.regrow : G.reform) });
  emit(m, v === T.TREE ? 'treeFall' : 'rockBreak', { id: f.id, tx, ty, x: cx, y: cy + TS / 2, dir: f.x <= cx ? 1 : -1 });
}

// Stumps grow back into trees, pebbles back into rocks. If something is standing there, it waits a little longer.
export function updateNature(m) {
  if (!m.regrow.length || m.tick % 30 !== 0) return;
  const map = m.map, TS = map.tile;
  for (let k = m.regrow.length - 1; k >= 0; k--) {
    const r = m.regrow[k];
    if (m.time < r.t) continue;
    const tx = r.i % map.n, ty = (r.i - tx) / map.n, x0 = tx * TS, y0 = ty * TS;
    const inside = (x, y, pad) => x > x0 - pad && x < x0 + TS + pad && y > y0 - pad && y < y0 + TS + pad;
    const built = map.sKind[r.i] > 0;
    let blocked = built;
    for (const g of bodies(m)) if (!blocked && g.alive && inside(g.x, g.y, g.r + 2)) blocked = true;
    for (const l of m.loot) if (!blocked && inside(l.x, l.y, 6)) blocked = true;
    for (const d of m.drops) if (!blocked && d.state !== 'open' && inside(d.x, d.y, 4)) blocked = true;
    for (const c of m.chests) if (!blocked && inside(c.x, c.y, 0)) blocked = true;
    if (blocked) { r.t = m.time + (built ? 30 : 5); continue; }     // built over: much later; someone there: soon
    map.tiles[r.i] = r.tile;
    map.worn[r.i] = 0;
    m.regrow.splice(k, 1);
    emit(m, 'regrow', { tx, ty, x: x0 + TS / 2, y: y0 + TS, tile: r.tile });
  }
}
