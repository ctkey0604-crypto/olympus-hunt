// Small maths helpers used everywhere. Nothing here draws or reads input, so it runs in the browser and on a server.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const dist2 = (ax, ay, bx, by) => (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
export const angTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
// The shortest turn from angle a to angle b, between -PI and PI.
export function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
// How close point (px,py) comes to the segment from (ax,ay) to (bx,by), squared.
export function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = clamp(t, 0, 1);
  const cx = ax + dx * t, cy = ay + dy * t;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}
// A copy of `base` with `over` laid on top, going into nested objects (arrays are replaced whole).
export function deepMerge(base, over) {
  if (over === undefined) return structuredCloneSafe(base);
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return structuredCloneSafe(over);
  const out = {};
  for (const k of Object.keys(base)) out[k] = k in over ? deepMerge(base[k], over[k]) : structuredCloneSafe(base[k]);
  for (const k of Object.keys(over)) if (!(k in base)) out[k] = structuredCloneSafe(over[k]);
  return out;
}
function structuredCloneSafe(v) { return v === null || typeof v !== 'object' ? v : JSON.parse(JSON.stringify(v)); }
