// LOOT: rolling what a chest or shipment holds, and scattering items on the ground.
// An item is plain data: { k: 'weapon', w: 'sword', r: 2 }, { k: 'herb', n: 2 }, { k: 'elixir', n: 1 }, { k: 'fire', n: 1 },
// { k: 'scraps' }, { k: 'plate' }, { k: 'coins', n: 12 }.

import { rnd, pickWeighted } from './rng.js';
import { LOOT, WEAPON_WEIGHTS, SHIPMENT, SPELL_WEIGHTS } from './data.js';
import { walkableTile, solidAt } from './physics.js';

export function rollRarity(m, weights) {
  const w = {}; weights.forEach((v, i) => { if (v > 0) w[i] = v; });
  return +pickWeighted(m, w);
}
function makeItem(m, kind, rarityWeights, weaponWeights = WEAPON_WEIGHTS) {
  if (kind === 'weapon') return { k: 'weapon', w: pickWeighted(m, weaponWeights), r: rollRarity(m, rarityWeights) };
  if (kind === 'herb') return { k: 'herb', n: 2 };
  if (kind === 'elixir' || kind === 'fire') return { k: kind, n: 1 };
  if (kind === 'spell') return { k: 'spell', s: pickWeighted(m, SPELL_WEIGHTS) };
  return { k: kind };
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
  if (rnd(m) < 0.125) out.push(makeItem(m, 'spell'));   // a spell scroll 1 in 8
  return out;
}
// Scatters items around (x, y), each onto a spot someone can walk to. ox/oy remember where it popped out from (for drawing).
export function spawnLoot(m, x, y, items, lockId = 0, lockFor = 0) {
  const TS = m.map.tile, out = [];
  items.forEach((item, i) => {
    let lx = x, ly = y;
    for (let k = 0; k < 12; k++) {
      const a = (i / Math.max(1, items.length)) * Math.PI * 2 + rnd(m) * 1.2, d = 9 + rnd(m) * 9 + k;
      const tx = x + Math.cos(a) * d, ty = y + Math.sin(a) * d;
      const room = !solidAt(m.map, tx - 6, ty - 6) && !solidAt(m.map, tx + 6, ty - 6) && !solidAt(m.map, tx - 6, ty + 6) && !solidAt(m.map, tx + 6, ty + 6);
      if (room && walkableTile(m.map, Math.floor(tx / TS), Math.floor(ty / TS))) { lx = tx; ly = ty; break; }   // room to stand next to it
    }
    const l = { id: m.nextId++, x: lx, y: ly, ox: x, oy: y, item, t: m.time, lock: lockId, lockT: m.time + lockFor };
    m.loot.push(l); out.push(l);
  });
  return out;
}
