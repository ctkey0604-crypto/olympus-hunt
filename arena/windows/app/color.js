// Colours as a page writes them (#abc, #aabbccdd, rgb(), rgba(), color-mix(), names) to numbers: [red, green, blue, how solid], 0..1.
const NAMES = { transparent: [0, 0, 0, 0], black: [0, 0, 0, 1], white: [1, 1, 1, 1], red: [1, 0, 0, 1], currentcolor: null, none: [0, 0, 0, 0] }, SEEN = new Map();
export function color(s) {
  let c = SEEN.get(s); if (c !== undefined) return c; if (SEEN.size > 6000) SEEN.clear(); c = read(s.trim().toLowerCase()); SEEN.set(s, c); return c;
}
function read(s) {
  if (s in NAMES) return NAMES[s];
  if (s[0] === '#') { const h = s.slice(1), one = h.length < 5, p = i => (one ? parseInt(h[i] + h[i], 16) : parseInt(h.slice(i * 2, i * 2 + 2), 16)) / 255; if (!/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(h)) return null; return [p(0), p(1), p(2), h.length === 4 || h.length === 8 ? p(3) : 1]; }
  let m = s.match(/^rgba?\(([^)]*)\)$/); if (m) { const n = m[1].split(/[\s,/]+/).filter(Boolean).map(v => (v.endsWith('%') ? parseFloat(v) / 100 : +v)); return [n[0] / 255, n[1] / 255, n[2] / 255, n.length > 3 ? n[3] : 1]; }
  m = s.match(/^color-mix\(in srgb\s*,\s*(.+?)(?:\s+([\d.]+)%)?\s*,\s*([^,]+?)(?:\s+([\d.]+)%)?\)$/); if (m) { const a = color(m[1]), b = color(m[3]); if (!a || !b) return null; const k = m[2] !== undefined ? +m[2] / 100 : m[4] !== undefined ? 1 - m[4] / 100 : 0.5, al = a[3] * k + b[3] * (1 - k), f = i => (al ? (a[i] * a[3] * k + b[i] * b[3] * (1 - k)) / al : 0); return [f(0), f(1), f(2), al]; }
  return null;
}
// ... and to the number a picture keeps for a pixel (its colours already multiplied by how solid it is)
const PACKED = new Map();
export function packed(s) { let v = PACKED.get(s); if (v !== undefined) return v; if (PACKED.size > 6000) PACKED.clear(); const c = color(s); if (!c) v = -1; else { const a = c[3], b = i => Math.round(c[i] * a * 255); v = (b(0) | (b(1) << 8) | (b(2) << 16) | (Math.round(a * 255) << 24)) >>> 0; } PACKED.set(s, v); return v; }
