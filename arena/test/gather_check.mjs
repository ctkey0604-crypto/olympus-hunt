// Every weapon gathers at the same speed (Connor: "can you balance it out for all the weapons"), without a browser:  node test/gather_check.mjs
//   fists and each blade on a tree and on a rock, by the game's own clock: about the same time, and exactly what the tree or rock holds;
//   two weapons on one tree still get exactly that between them; a weapon retuned in data.js stays even by itself.
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { hitNature } from '../src/shared/nature.js';
import { T } from '../src/shared/map.js';
import { WEAPONS } from '../src/shared/data.js';
let bad = 0; const ok = (v, what) => { console.log(`${v ? 'ok  ' : 'FAIL'} ${what}`); if (!v) bad++; };
const cfg = makeConfig({}), G = cfg.gather, KINDS = Object.keys(WEAPONS).filter(w => WEAPONS[w].kind === 'melee' && w !== 'slam');
function setup() {
  const m = createMatch({ seed: 4, cfg, people: [{ name: 'A' }] }), me = m.fighters.find(f => f.ctrl === 'human'); m.phase = 'live'; m.countdown = 0; m.liveT = m.time;
  for (const f of m.fighters) if (f !== me) { f.alive = false; f.respawnT = 1e9; } m.map.tiles.fill(0); m.map.sKind.fill(0); m.map.prop.fill(0); m.builds = {}; m.chests = []; m.loot = []; return { m, me };
}
// one after another for half a minute, as fast as they'll go: how much a second
function rate(w, tile) {
  const { m, me } = setup(), TS = m.map.tile, tx = m.map.n >> 1, ty = tx, i = ty * m.map.n + tx, res = tile === T.TREE ? 'wood' : 'stone', full = tile === T.TREE ? G.tree : G.rock;
  me.weapons = [w === 'fists' ? null : { w, r: 0 }, null]; let got = 0, first = 0, at = 0, felled = 0, wrong = 0, one = 0; const t0 = m.time; me.x = me.px = (tx + 0.5) * TS - 16; me.y = me.py = (ty + 0.5) * TS + 4; m.map.tiles[i] = tile;
  while (m.time - t0 < 30) {
    me.x = me.px = (tx + 0.5) * TS - 16; me.y = me.py = (ty + 0.5) * TS + 4; me.vx = me.vy = 0; me[res] = 0; stepMatch(m, { [me.id]: { mx: 0, my: 0, aim: 0, atk: true } }); one += me[res]; if (me[res]) { if (!first) first = m.time; else got += me[res]; at = m.time; }
    if (m.map.tiles[i] !== tile) { felled++; if (one !== full) wrong++; one = 0; m.map.tiles[i] = tile; m.regrow = []; }
  }
  return { rate: got / (at - first), felled, wrong };
}
const all = (tile, name) => {
  const R = KINDS.map(w => [w, rate(w, tile)]), v = R.map(([, r]) => r.rate), lo = Math.min(...v), hi = Math.max(...v);
  ok(hi / lo < 1.04, `${name}, a second: ${R.map(([w, r]) => `${w} ${r.rate.toFixed(1)}`).join(', ')} (${((hi / lo - 1) * 100).toFixed(0)}% between the best and the worst)`);
  ok(R.every(([, r]) => r.felled > 4 && !r.wrong), `and each one gives exactly what it holds, whatever you use`); return R;
};
// (a mace held down charges, swings by itself, and gathers no slower or faster)
const W = all(T.TREE, 'wood'); all(T.ROCK, 'stone');
ok(W.find(([w]) => w === 'fists')[1].rate <= 1.01 * Math.max(...W.filter(([w]) => w !== 'fists').map(([, r]) => r.rate)), 'fists are no better than the best weapon');
{ let wrong = 0, most = 0; const { m, me } = setup(), tx = m.map.n >> 1, i = tx * m.map.n + tx;
  for (let a = 0; a < KINDS.length; a++) for (let b = 0; b < KINDS.length; b++) for (const tile of [T.TREE, T.ROCK]) { m.map.tiles[i] = tile; m.map.worn[i] = 0; me.wood = me.stone = 0; let k = 0; while (m.map.tiles[i] === tile && k < 60) hitNature(m, me, tx, tx, KINDS[k++ % 2 ? a : b], 0, 0); most = Math.max(most, k); if (me.wood + me.stone !== (tile === T.TREE ? G.tree : G.rock)) wrong++; }
  ok(!wrong && most < 20, `two weapons on one tree: still exactly that (${wrong} wrong, at most ${most} hits)`); }
{ const was = WEAPONS.axe.recover; WEAPONS.axe.recover = 1.2; const slow = rate('axe', T.TREE).rate, sword = W.find(([w]) => w === 'sword')[1].rate; WEAPONS.axe.recover = was; ok(Math.abs(slow / sword - 1) < 0.06, `an axe made much slower still keeps up: ${slow.toFixed(1)} to the sword's ${sword.toFixed(1)}`); }
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
