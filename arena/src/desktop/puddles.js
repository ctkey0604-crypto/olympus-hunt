// WHERE THE PUDDLES ARE (Windows): the same sum the chip does when it draws them (shaders.js, LIGHT: `low`, `pool`), so ears and feet know too. Each puddle drips with a voice of its own, from where it lies; whoever steps in one splashes.
const f = Math.fround, fract = v => v - Math.floor(v);
const hash = (x, y) => { let a = f(fract(f(x * 123.34))), b = f(fract(f(y * 456.21))); const d = f(a * (a + 45.32) + b * (b + 45.32)); a = f(a + d); b = f(b + d); return fract(f(a * b)); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const low = (x, y) => noise(x * 0.026 + 60, y * 0.050 + 60) * 0.72 + noise(x * 0.09 + 11, y * 0.16 + 11) * 0.28;
export const isPuddle = (x, y, wet) => wet > 0.05 && low(Math.floor(x), Math.floor(y)) > 0.913 - 0.19 * wet;
// The puddles about x, y: [middle x, middle y, how many looks fell in it]. open(x, y): is that ground water can lie on? Looked for every 10 px, near ones joined to one puddle.
export function puddlesNear(x, y, wet, reach, open) {
  const S = 10, L = [], x0 = Math.floor((x - reach) / S) * S, y0 = Math.floor((y - reach * 0.7) / S) * S; for (let py = y0; py < y + reach * 0.7; py += S) for (let px = x0; px < x + reach; px += S) { if (!isPuddle(px, py, wet) || !open(px, py)) continue; const q = L.find(p => Math.abs(p[0] - px) < 26 && Math.abs(p[1] - py) < 18); if (q) { q[2]++; q[0] += (px - q[0]) / q[2]; q[1] += (py - q[1]) / q[2]; } else L.push([px, py, 1]); }
  return L;
}
