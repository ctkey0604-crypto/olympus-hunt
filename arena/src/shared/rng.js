// Seeded random numbers. The match never uses the browser's own dice (Math.random): every random thing comes from
// the match's seed, so the same seed and the same buttons always play out the same match. Online, that lets the server
// and every phone agree without sending everything.

// The match keeps its dice as a plain number (m.rng), so it can be saved or sent like everything else.
export function rnd(m) {
  let t = (m.rng = (m.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rndRange = (m, a, b) => a + rnd(m) * (b - a);
export const rndInt = (m, a, b) => Math.floor(rndRange(m, a, b + 1));
export const pick = (m, arr) => arr[Math.floor(rnd(m) * arr.length)];
// Picks a key from { key: weight }.
export function pickWeighted(m, weights) {
  let total = 0;
  for (const k in weights) total += weights[k];
  let r = rnd(m) * total;
  for (const k in weights) { r -= weights[k]; if (r < 0) return k; }
  return Object.keys(weights)[0];
}
// A stand-alone dice object for things outside a match (building the map).
export function makeRng(seed) {
  const box = { rng: seed | 0 };
  const f = () => rnd(box);
  f.range = (a, b) => a + f() * (b - a);
  f.int = (a, b) => Math.floor(a + f() * (b - a + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
}
// Mixes numbers into one well-spread whole number (for noise and seeds).
export function hash(...ns) {
  let h = 2166136261;
  for (const n of ns) { h = Math.imul(h ^ (n | 0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); }
  return (h ^ (h >>> 15)) >>> 0;
}
