// Shapes to pixels: how much of each pixel a shape covers, from its outline (used for letters, rings and fills). The outline is a list of
// straight pieces; every piece adds its share to the pixels it passes, and summing along a row fills the inside.

export function cover(polys, w, h) {                        // polys: lists of x, y, x, y ... (closed by themselves). Back: 0..1 for each pixel
  const A = new Float32Array(w * h + 2);
  for (const P of polys) { const n = P.length; if (n < 6) continue; let x0 = P[n - 2], y0 = P[n - 1]; for (let i = 0; i < n; i += 2) { const x1 = P[i], y1 = P[i + 1]; edge(A, w, h, x0, y0, x1, y1); x0 = x1; y0 = y1; } }
  for (let y = 0; y < h; y++) { let acc = 0; for (let i = y * w, e = i + w; i < e; i++) { acc += A[i]; const v = Math.abs(acc); A[i] = v > 0.999 ? 1 : v < 0.002 ? 0 : v; } }
  return A;
}
function edge(A, w, h, x0, y0, x1, y1) {
  if (y0 === y1) return; let dir = 1; if (y0 > y1) { dir = -1; let t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; } if (y1 <= 0 || y0 >= h) return;
  const dx = (x1 - x0) / (y1 - y0); let x = x0; if (y0 < 0) { x -= y0 * dx; y0 = 0; } const last = Math.min(h, Math.ceil(y1));
  for (let y = Math.floor(y0); y < last; y++) {
    const row = y * w, dy = Math.min(y + 1, y1) - Math.max(y, y0), xn = x + dx * dy, d = dy * dir; let a = x < xn ? x : xn, b = x < xn ? xn : x; x = xn;
    if (b <= 0) { A[row] += d; continue; } if (a >= w) continue; if (a < 0) { a = 0; } if (b > w) b = w;      // (past the left: it counts for the whole row; past the right: not at all)
    const af = Math.floor(a), bc = Math.ceil(b);
    if (bc <= af + 1) { const m = 0.5 * (a + b) - af; A[row + af] += d - d * m; if (af + 1 < w) A[row + af + 1] += d * m; }
    else { const s = 1 / (b - a), fa = a - af, a0 = 0.5 * s * (1 - fa) * (1 - fa), fb = b - bc + 1, am = 0.5 * s * fb * fb; A[row + af] += d * a0; if (bc === af + 2) A[row + af + 1] += d * (1 - a0 - am); else { const a1 = s * (1.5 - fa); A[row + af + 1] += d * (a1 - a0); for (let i = af + 2; i < bc - 1; i++) A[row + i] += d * s; const a2 = a1 + (bc - af - 3) * s; A[row + bc - 1] += d * (1 - a2 - am); } if (bc < w) A[row + bc] += d * am; }
  }
}
// A line of a certain width, as shapes to fill (each piece the same way round, so where they overlap it's simply full)
export function strokeOf(polys, width, closed) {
  const out = [], r = width / 2; polys.forEach((P, k) => { const n = P.length / 2, shut = closed[k]; for (let i = 0; i < (shut ? n : n - 1); i++) { const j = (i + 1) % n, ax = P[i * 2], ay = P[i * 2 + 1], bx = P[j * 2], by = P[j * 2 + 1], L = Math.hypot(bx - ax, by - ay); if (L < 1e-6) continue; const ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy * r, ny = ux * r, e = n > 8 ? 0.02 : 0; out.push([ax - ux * e + nx, ay - uy * e + ny, ax - ux * e - nx, ay - uy * e - ny, bx + ux * e - nx, by + uy * e - ny, bx + ux * e + nx, by + uy * e + ny]); } });
  return out;
}
