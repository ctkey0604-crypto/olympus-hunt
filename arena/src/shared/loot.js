// LOOT: rolling what a chest or shipment holds, and scattering items on the ground.
// An item is plain data: { k: 'weapon', w: 'sword', r: 2 }, { k: 'herb', n: 2 }, { k: 'elixir', n: 1 }, { k: 'fire', n: 1 },
// { k: 'scraps' }, { k: 'plate' }, { k: 'coins', n: 12 }.

import { rnd, pickWeighted } from './rng.js';
import { LOOT, WEAPON_WEIGHTS, SHIPMENT, SPELL_WEIGHTS, PIECES, OLD_FOR, fits } from './data.js';
import { removePiece } from './build.js';
import { walkableTile, solidAt, propAt } from './physics.js';

export function rollRarity(m, weights) {
  const w = {}; weights.forEach((v, i) => { if (v > 0) w[i] = v; });
  return +pickWeighted(m, w);
}
function makeItem(m, kind, rarityWeights, weaponWeights = WEAPON_WEIGHTS) {
  if (kind === 'weapon') return { k: 'weapon', w: fits(m, pickWeighted(m, weaponWeights)), r: rollRarity(m, rarityWeights) };
  if (kind === 'herb') return { k: 'herb', n: 2 };
  if (kind === 'elixir' || kind === 'fire') return { k: kind, n: 1 };
  if (kind === 'spell') return { k: 'spell', s: pickWeighted(m, SPELL_WEIGHTS) };
  return { k: kind };
}
// Someone's here with a page from before the Mortar was a building, which can't draw one: nobody can build it in this match, and any
// that stand go, their price back to whoever paid it. (m.noMortar: sent to everyone with the rest of the match, so their menus know.)
export function oldPage(m, pg = 1) {
  if (!m.noNew) {
    m.noNew = true;
    for (const f of m.fighters) { for (const w of f.weapons) if (w) w.w = fits(m, w.w); if (f.act && OLD_FOR[f.act.w]) f.act = null; }
    for (const l of m.loot) if (l.item.k === 'weapon') l.item.w = fits(m, l.item.w);
  }
  if (pg >= 2 || m.noMortar) return;
  m.noMortar = true; m.projectiles = m.projectiles.filter(p => p.kind !== 'mortar');
  for (const f of m.fighters) if (f.act && f.act.type === 'man') f.act = null;
  for (const b of Object.values(m.builds)) if (b.kind === 'mortar') {
    const f = m.fighters.find(o => o.id === b.by); removePiece(m, b);
    if (f) for (const [res, n] of Object.entries(PIECES.mortar.cost)) f[res] = Math.min(m.cfg.gather.max, (f[res] || 0) + n);
  }
}
// One item per roll in the table, plus the chest's coins.
export function rollItems(m, tableId, coins) {
  const tb = LOOT[tableId];
  const items = tb.rolls.map(roll => makeItem(m, pickWeighted(m, roll), tb.rarity));
  if (coins) items.push({ k: 'coins', n: coins[0] + Math.floor(rnd(m) * (coins[1] - coins[0] + 1)) });
  return items;
}
// A shipment: one strong weapon plus the extras.
export function shipItems(m) {
  const out = [makeItem(m, 'weapon', LOOT.ship.rarity, SHIPMENT.weapons), ...SHIPMENT.extras.map(e => makeItem(m, e, LOOT.ship.rarity))];
  if (rnd(m) < 0.35) out.push(makeItem(m, 'spell'));   // a spell scroll 1 in 3
  return out;
}
// The tiles someone standing at (x, y) can walk to within a few steps (chests are in the way, corners aren't cut), so
// loot never lands in a pocket of rock behind the chest it came from.
function nearTiles(m, x, y) {
  const { n, tile: TS } = m.map, x0 = Math.floor(x / TS), y0 = Math.floor(y / TS), seen = new Set([y0 * n + x0]), todo = [[x0, y0]];
  while (todo.length) {
    const [cx, cy] = todo.shift();
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const tx = cx + ox, ty = cy + oy, k = ty * n + tx;
      if (seen.has(k) || Math.abs(tx - x0) > 4 || Math.abs(ty - y0) > 4 || !walkableTile(m.map, tx, ty) || propAt(m.map, tx, ty)) continue;
      seen.add(k); todo.push([tx, ty]);
    }
  }
  return seen;
}
// Scatters items around (x, y), each onto a spot someone can walk to. ox/oy remember where it popped out from (for
// drawing). by: whoever opened it (the loot stays on their side of whatever's behind it).
export function spawnLoot(m, x, y, items, lockId = 0, lockFor = 0, by = null) {
  const TS = m.map.tile, out = [], near = by ? nearTiles(m, by.x, by.y) : null;
  items.forEach((item, i) => {
    let lx = x, ly = y;
    for (let k = 0; k < 12; k++) {
      const a = (i / Math.max(1, items.length)) * Math.PI * 2 + rnd(m) * 1.2, d = 9 + rnd(m) * 9 + k;
      const tx = x + Math.cos(a) * d, ty = y + Math.sin(a) * d;
      const room = !solidAt(m.map, tx - 6, ty - 6) && !solidAt(m.map, tx + 6, ty - 6) && !solidAt(m.map, tx - 6, ty + 6) && !solidAt(m.map, tx + 6, ty + 6);
      const gx = Math.floor(tx / TS), gy = Math.floor(ty / TS);
      if (room && walkableTile(m.map, gx, gy) && (!near || near.has(gy * m.map.n + gx))) { lx = tx; ly = ty; break; }   // room to stand next to it
    }
    const l = { id: m.nextId++, x: lx, y: ly, ox: x, oy: y, item, t: m.time, lock: lockId, lockT: m.time + lockFor };
    m.loot.push(l); out.push(l);
  });
  return out;
}
