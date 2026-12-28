// THE PICTURES THE GAME DRAWS ON. The same calls a browser's canvas has (those the game uses), painted by the game itself, pixel by pixel. The
// game's own picture is small (about 480 x 270), so this takes a millisecond or two; the graphics chip does the light, the glow and the size.
// A pixel is one number: red, green, blue, how solid, with the colours already multiplied by that.

import { cover, strokeOf } from './raster.js';
import { color, packed } from './color.js';

const mul = (p, a) => { const rb = (p & 0xff00ff) * a + 0x800080, ag = ((p >>> 8) & 0xff00ff) * a + 0x800080; return ((((rb + ((rb >>> 8) & 0xff00ff)) >>> 8) & 0xff00ff) | ((ag + ((ag >>> 8) & 0xff00ff)) & 0xff00ff00)) >>> 0; };   // (a pixel times a / 255)
const over = (d, s) => { const a = 255 - (s >>> 24); return a === 0 ? s : a === 255 ? d : (s + mul(d, a)) >>> 0; };
const lighten = (d, s) => { const sa = s >>> 24, da = d >>> 24; let o = Math.min(255, sa + da - Math.round(sa * da / 255)) << 24; for (let k = 0; k < 24; k += 8) { const a = (s >>> k) & 255, b = (d >>> k) & 255; o |= Math.min(255, Math.round(Math.max(a * da, b * sa) / 255 + a * (255 - da) / 255 + b * (255 - sa) / 255)) << k; } return o >>> 0; };
const MIX = { 'source-over': over, copy: (d, s) => s, 'destination-out': (d, s) => mul(d, 255 - (s >>> 24)), 'source-atop': (d, s) => { const da = d >>> 24; return da === 0 ? 0 : (mul(s, da) + mul(d, 255 - (s >>> 24))) >>> 0; }, 'source-in': (d, s) => mul(s, d >>> 24), lighten, lighter: (d, s) => { let o = 0; for (let k = 0; k < 32; k += 8) o |= Math.min(255, ((s >>> k) & 255) + ((d >>> k) & 255)) << k; return o >>> 0; }, 'destination-over': (d, s) => over(s, d),
  multiply: (d, s) => { const sa = s >>> 24, da = d >>> 24; let o = (sa + da - Math.round(sa * da / 255)) << 24; for (let k = 0; k < 24; k += 8) { const a = (s >>> k) & 255, b = (d >>> k) & 255; o |= Math.min(255, Math.round((a * b + a * (255 - da) + b * (255 - sa)) / 255)) << k; } return o >>> 0; } };
const BOUND = { copy: 1, 'source-in': 1 };                  // (these also empty what the shape doesn't touch)

export class NativePath { constructor() { this.polys = []; this.shut = []; this.cur = null; this.m = null; }
  moveTo(x, y) { this.cur = [x, y]; this.polys.push(this.cur); this.shut.push(false); } lineTo(x, y) { if (!this.cur) this.moveTo(x, y); else this.cur.push(x, y); }
  closePath() { if (this.cur) { this.shut[this.shut.length - 1] = true; const [x, y] = this.cur; this.cur = null; this.next = [x, y]; } }
  rect(x, y, w, h) { this.polys.push([x, y, x + w, y, x + w, y + h, x, y + h]); this.shut.push(true); this.cur = null; }
  ellipse(cx, cy, rx, ry, rot, a0, a1, back) { let d = a1 - a0; if (back) { if (d > 0) d = d % 6.283185307 - 6.283185307; d = Math.max(-6.283185307, d); } else { if (d < 0) d = (d % 6.283185307) + 6.283185307; d = Math.min(6.283185307, d); } const n = Math.max(12, Math.ceil(Math.sqrt(Math.max(rx, ry, 1)) * 16 * Math.abs(d) / 6.283)), c = Math.cos(rot), s = Math.sin(rot), full = Math.abs(d) > 6.2831; if (!this.cur || full) { this.cur = []; this.polys.push(this.cur); this.shut.push(full); } for (let i = 0; i < (full ? n : n + 1); i++) { const a = a0 + d * i / n, x = Math.cos(a) * rx, y = Math.sin(a) * ry; this.cur.push(cx + x * c - y * s, cy + x * s + y * c); } if (full) this.cur = null; }
  arc(x, y, r, a0, a1, back) { this.ellipse(x, y, r, r, 0, a0, a1, back); }
}
class Fade { constructor(at) { this.at = at; this.stops = []; } addColorStop(p, c) { const k = color(c); this.stops.push([p, k[0] * k[3], k[1] * k[3], k[2] * k[3], k[3]]); this.stops.sort((a, b) => a[0] - b[0]); this.ramp = null; }
  look() { if (this.ramp) return this.ramp; const R = this.ramp = new Uint32Array(257), S = this.stops; for (let i = 0; i <= 256; i++) { const t = i / 256; let j = 0; while (j < S.length && S[j][0] <= t) j++; const a = S[Math.max(0, j - 1)], b = S[Math.min(S.length - 1, j)], k = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 0, v = c => Math.round((a[c] + (b[c] - a[c]) * Math.min(1, Math.max(0, k))) * 255); R[i] = (v(1) | (v(2) << 8) | (v(3) << 16) | (v(4) << 24)) >>> 0; } return R; }
  t(x, y) { const g = this.at; if (g.length === 4) { const dx = g[2] - g[0], dy = g[3] - g[1], L = dx * dx + dy * dy; return L ? ((x - g[0]) * dx + (y - g[1]) * dy) / L : 0; } const r = Math.hypot(x - g[3], y - g[4]); return (r - g[2]) / (g[5] - g[2]); } }

class Ctx {
  constructor(pic, owner) { this.pic = pic; this.canvas = owner || pic; this.reset(); }
  reset() { this.a = 1; this.b = 0; this.c = 0; this.d = 1; this.e = 0; this.f = 0; this.globalAlpha = 1; this.globalCompositeOperation = 'source-over'; this.fillStyle = '#000000'; this.strokeStyle = '#000000'; this.lineWidth = 1; this.imageSmoothingEnabled = true; this.imageSmoothingQuality = 'low'; this.lineCap = 'butt'; this.lineJoin = 'miter'; this.font = '10px sans-serif'; this.textAlign = 'start'; this.textBaseline = 'alphabetic'; this.stack = []; this.path = new NativePath(); this.x0 = 0; this.y0 = 0; this.x1 = this.pic.w; this.y1 = this.pic.h; this.mask = null; }
  save() { const { a, b, c, d, e, f, globalAlpha, globalCompositeOperation, fillStyle, strokeStyle, lineWidth, imageSmoothingEnabled, imageSmoothingQuality, x0, y0, x1, y1, mask } = this; this.stack.push({ a, b, c, d, e, f, globalAlpha, globalCompositeOperation, fillStyle, strokeStyle, lineWidth, imageSmoothingEnabled, imageSmoothingQuality, x0, y0, x1, y1, mask }); }
  restore() { const s = this.stack.pop(); if (s) Object.assign(this, s); }
  setTransform(a, b, c, d, e, f) { if (a === undefined) { a = d = 1; b = c = e = f = 0; } this.a = a; this.b = b; this.c = c; this.d = d; this.e = e; this.f = f; } resetTransform() { this.setTransform(); }
  transform(a, b, c, d, e, f) { const t = this, A = t.a, B = t.b, C = t.c, D = t.d; t.a = A * a + C * b; t.b = B * a + D * b; t.c = A * c + C * d; t.d = B * c + D * d; t.e += A * e + C * f; t.f += B * e + D * f; }
  translate(x, y) { this.e += this.a * x + this.c * y; this.f += this.b * x + this.d * y; } scale(x, y) { this.a *= x; this.b *= x; this.c *= y; this.d *= y; } rotate(r) { const c = Math.cos(r), s = Math.sin(r); this.transform(c, s, -s, c, 0, 0); }
  createLinearGradient(...a) { return new Fade(a); } createRadialGradient(x0, y0, r0, x1, y1, r1) { return new Fade([x0, y0, r0, x1, y1, r1]); }
  beginPath() { this.path = new NativePath(); } moveTo(x, y) { this.path.moveTo(x, y); } lineTo(x, y) { this.path.lineTo(x, y); } closePath() { this.path.closePath(); } rect(...a) { this.path.rect(...a); } arc(...a) { this.path.arc(...a); } ellipse(...a) { this.path.ellipse(...a); }
  measureText(s) { return { width: String(s).length * 6 }; } fillText() {} strokeText() {}
  // ---- plain boxes: nearly everything the game draws ----
  fillRect(x, y, w, h) { this.box(x, y, w, h, this.fillStyle, this.globalCompositeOperation); }
  clearRect(x, y, w, h) { const c = this.pic; c.v++; if (this.b === 0 && this.c === 0 && !this.mask) { let X0 = Math.round(x * this.a + this.e), Y0 = Math.round(y * this.d + this.f), X1 = Math.round((x + w) * this.a + this.e), Y1 = Math.round((y + h) * this.d + this.f); X0 = Math.max(this.x0, X0); Y0 = Math.max(this.y0, Y0); X1 = Math.min(this.x1, X1); Y1 = Math.min(this.y1, Y1); if (X0 >= X1) return; if (X0 === 0 && X1 === c.w) c.px.fill(0, Y0 * c.w, Math.max(Y0, Y1) * c.w); else for (let j = Y0; j < Y1; j++) c.px.fill(0, j * c.w + X0, j * c.w + X1); } }
  strokeRect(x, y, w, h) { const l = this.lineWidth, s = this.strokeStyle, o = this.globalCompositeOperation; this.box(x - l / 2, y - l / 2, w + l, l, s, o); this.box(x - l / 2, y + h - l / 2, w + l, l, s, o); this.box(x - l / 2, y + l / 2, l, h - l, s, o); this.box(x + w - l / 2, y + l / 2, l, h - l, s, o); }
  box(x, y, w, h, style, op) {
    const cv = this.pic; if (typeof style !== 'string' || this.b || this.c) { this.shape([[x, y, x + w, y, x + w, y + h, x, y + h]], style, op); return; }
    let X0 = x * this.a + this.e, Y0 = y * this.d + this.f, X1 = X0 + w * this.a, Y1 = Y0 + h * this.d, t; if (X1 < X0) { t = X0; X0 = X1; X1 = t; } if (Y1 < Y0) { t = Y0; Y0 = Y1; Y1 = t; }
    const c0 = packed(style); if (c0 < 0) return; const ga = this.globalAlpha; if (!(ga > 0) && !BOUND[op]) return; const src = ga >= 1 ? c0 : mul(c0, Math.round(ga * 255)); cv.v++;
    let x0 = Math.round(X0), y0 = Math.round(Y0), x1 = Math.round(X1), y1 = Math.round(Y1);
    if (Math.abs(x0 - X0) > 0.004 || Math.abs(y0 - Y0) > 0.004 || Math.abs(x1 - X1) > 0.004 || Math.abs(y1 - Y1) > 0.004) return this.edges(X0, Y0, X1, Y1, src, op);
    if (BOUND[op]) this.outside(x0, y0, x1, y1); x0 = Math.max(x0, this.x0); y0 = Math.max(y0, this.y0); x1 = Math.min(x1, this.x1); y1 = Math.min(y1, this.y1); if (x0 >= x1 || y0 >= y1) return;
    const px = cv.px, W = cv.w, mask = this.mask;
    if (mask || op !== 'source-over') { const f = MIX[op]; for (let j = y0; j < y1; j++) for (let i = j * W + x0, e = j * W + x1; i < e; i++) { if (!mask) px[i] = f(px[i], src); else if (mask[i]) px[i] = f(px[i], mask[i] === 255 ? src : mul(src, mask[i])); } return; }
    const al = src >>> 24; if (al === 0) return; if (al === 255) { if (x1 - x0 < 9) { for (let j = y0; j < y1; j++) for (let i = j * W + x0, e = j * W + x1; i < e; i++) px[i] = src; } else for (let j = y0; j < y1; j++) px.fill(src, j * W + x0, j * W + x1); return; }
    const k = 255 - al; for (let j = y0; j < y1; j++) for (let i = j * W + x0, e = j * W + x1; i < e; i++) { const d = px[i]; if (d === 0) { px[i] = src; continue; } const rb = (d & 0xff00ff) * k + 0x800080, ag = ((d >>> 8) & 0xff00ff) * k + 0x800080; px[i] = src + (((((rb + ((rb >>> 8) & 0xff00ff)) >>> 8) & 0xff00ff) | ((ag + ((ag >>> 8) & 0xff00ff)) & 0xff00ff00)) >>> 0); }
  }
  // (a box that ends between two pixels: they get part of it)
  edges(X0, Y0, X1, Y1, src, op) {
    const cv = this.pic, f = MIX[op], xa = Math.max(this.x0, Math.floor(X0 + 0.002)), ya = Math.max(this.y0, Math.floor(Y0 + 0.002)), xb = Math.min(this.x1, Math.ceil(X1 - 0.002)), yb = Math.min(this.y1, Math.ceil(Y1 - 0.002));
    for (let j = ya; j < yb; j++) { const cy = Math.min(j + 1, Y1) - Math.max(j, Y0); for (let i = xa; i < xb; i++) { let k = Math.round(cy * (Math.min(i + 1, X1) - Math.max(i, X0)) * 255); const p = j * cv.w + i; if (this.mask) k = Math.round(k * this.mask[p] / 255); if (k > 0) cv.px[p] = f(cv.px[p], k >= 255 ? src : mul(src, k)); } }
  }
  outside(x0, y0, x1, y1) { const cv = this.pic, W = cv.w; for (let j = this.y0; j < this.y1; j++) { if (j < y0 || j >= y1) cv.px.fill(0, j * W + this.x0, j * W + this.x1); else { if (x0 > this.x0) cv.px.fill(0, j * W + this.x0, j * W + Math.min(x0, this.x1)); if (x1 < this.x1) cv.px.fill(0, j * W + Math.max(x1, this.x0), j * W + this.x1); } } }
  // ---- any shape ----
  place(polys) { const { a, b, c, d, e, f } = this; return polys.map(P => { const o = new Array(P.length); for (let i = 0; i < P.length; i += 2) { o[i] = P[i] * a + P[i + 1] * c + e; o[i + 1] = P[i] * b + P[i + 1] * d + f; } return o; }); }
  shape(polys, style, op, placed) {
    const Q = placed ? polys : this.place(polys), cv = this.pic; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const P of Q) for (let i = 0; i < P.length; i += 2) { if (P[i] < x0) x0 = P[i]; if (P[i] > x1) x1 = P[i]; if (P[i + 1] < y0) y0 = P[i + 1]; if (P[i + 1] > y1) y1 = P[i + 1]; }
    x0 = Math.max(this.x0, Math.floor(x0)); y0 = Math.max(this.y0, Math.floor(y0)); x1 = Math.min(this.x1, Math.ceil(x1)); y1 = Math.min(this.y1, Math.ceil(y1)); if (BOUND[op]) this.outside(x0, y0, x1, y1); const w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) return; cv.v++;
    const A = cover(Q.map(P => P.map((v, i) => v - (i & 1 ? y0 : x0))), w, h), f = MIX[op], ga = this.globalAlpha, plain = typeof style === 'string' ? packed(style) : -1, ramp = plain < 0 && style.look ? style.look() : null; if (plain < 0 && !ramp) return;
    const det = this.a * this.d - this.b * this.c, ia = this.d / det, ib = -this.b / det, ic = -this.c / det, id = this.a / det;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let k = A[j * w + i]; if (!k) { if (BOUND[op]) cv.px[(j + y0) * cv.w + i + x0] = 0; continue; } const p = (j + y0) * cv.w + i + x0; k *= ga * 255; if (this.mask) k = k * this.mask[p] / 255; k = Math.round(k); if (!k) continue; let s = plain; if (ramp) { const X = i + x0 + 0.5 - this.e, Y = j + y0 + 0.5 - this.f, t = style.t(X * ia + Y * ic, X * ib + Y * id); s = ramp[Math.round(Math.min(1, Math.max(0, t)) * 256)]; } cv.px[p] = f(cv.px[p], k >= 255 ? s : mul(s, k)); }
  }
  fill(p) { const P = p instanceof NativePath ? p : this.path; this.shape(P.polys, this.fillStyle, this.globalCompositeOperation); }
  stroke(p) { const P = p instanceof NativePath ? p : this.path; this.shape(strokeOf(P.polys, this.lineWidth, P.shut), this.strokeStyle, this.globalCompositeOperation); }
  clip(p) {
    const P = p instanceof NativePath ? p : this.path, Q = this.place(P.polys), cv = this.pic;
    if (Q.length === 1 && P.shut[0] && Q[0].length === 8 && !this.b && !this.c) { const R = Q[0], xs = [R[0], R[2], R[4], R[6]], ys = [R[1], R[3], R[5], R[7]]; if (R[0] === R[6] && R[1] === R[3]) { this.x0 = Math.max(this.x0, Math.round(Math.min(...xs))); this.x1 = Math.min(this.x1, Math.round(Math.max(...xs))); this.y0 = Math.max(this.y0, Math.round(Math.min(...ys))); this.y1 = Math.min(this.y1, Math.round(Math.max(...ys))); return; } }
    const A = cover(Q, cv.w, cv.h), M = new Uint8Array(cv.w * cv.h); for (let i = 0; i < M.length; i++) M[i] = Math.round(A[i] * 255 * (this.mask ? this.mask[i] / 255 : 1)); this.mask = M;
  }
  // ---- pictures onto pictures ----
  drawImage(img, ...a) {
    const S = img.source ? img.source() : img; if (!S || !S.w || !S.h) return; let sx = 0, sy = 0, sw = S.w, sh = S.h, dx, dy, dw, dh; if (a.length === 2) { [dx, dy] = a; dw = sw; dh = sh; } else if (a.length === 4) [dx, dy, dw, dh] = a; else [sx, sy, sw, sh, dx, dy, dw, dh] = a;
    const ga = this.globalAlpha, op = this.globalCompositeOperation; if (!(ga > 0) || !dw || !dh || !sw || !sh) return; const cv = this.pic, k = ga >= 1 ? 255 : Math.round(ga * 255), f = MIX[op], mask = this.mask; if (!k) return; cv.v++;
    const { a: A, b: B, c: C, d: D } = this, E = this.e + A * dx + C * dy, F = this.f + B * dx + D * dy, mx = dw / sw, my = dh / sh; if (S.stamp) S.stamp();
    if (!B && !C && A * mx === 1 && D * my === 1 && Math.abs(E - Math.round(E)) < 0.004 && Math.abs(F - Math.round(F)) < 0.004 && sx === (sx | 0) && sy === (sy | 0)) {   // the same size, on whole pixels: row by row
      const X = Math.round(E), Y = Math.round(F); let i0 = Math.max(this.x0 - X, -sx, 0), i1 = Math.min(this.x1 - X, Math.round(sw), S.w - sx), j0 = Math.max(this.y0 - Y, -sy, 0), j1 = Math.min(this.y1 - Y, Math.round(sh), S.h - sy); if (BOUND[op]) this.outside(X + i0, Y + j0, X + Math.max(i0, i1), Y + Math.max(j0, j1)); if (i0 >= i1 || j0 >= j1) return; const n = i1 - i0, D_ = cv.px, P = S.px;
      if (op === 'copy' && k === 255 && !mask) { for (let j = j0; j < j1; j++) { const s = (sy + j) * S.w + sx + i0; D_.set(P.subarray(s, s + n), (Y + j) * cv.w + X + i0); } return; }
      if (op === 'source-over' && k === 255 && !mask) {
        if (S.solid) { for (let j = j0; j < j1; j++) { const s = (sy + j) * S.w + sx + i0; D_.set(P.subarray(s, s + n), (Y + j) * cv.w + X + i0); } return; }
        for (let j = j0; j < j1; j++) { let s = (sy + j) * S.w + sx + i0, d = (Y + j) * cv.w + X + i0; for (const e = s + n; s < e; s++, d++) { const p = P[s]; if (p === 0) continue; if (p >= 0xff000000) { D_[d] = p; continue; } const q = D_[d], al = 255 - (p >>> 24), rb = (q & 0xff00ff) * al + 0x800080, ag = ((q >>> 8) & 0xff00ff) * al + 0x800080; D_[d] = p + (((((rb + ((rb >>> 8) & 0xff00ff)) >>> 8) & 0xff00ff) | ((ag + ((ag >>> 8) & 0xff00ff)) & 0xff00ff00)) >>> 0); } } return;
      }
      if (op === 'multiply' && k === 255 && !mask && S.solid !== false) {   // (the firelight over your fort: every pixel of the lobby, 30 times a second)
        for (let j = j0; j < j1; j++) { let s = (sy + j) * S.w + sx + i0, d = (Y + j) * cv.w + X + i0; for (const e = s + n; s < e; s++, d++) { const p = P[s], q = D_[d]; if (p >= 0xff000000 && q >= 0xff000000) { const r = (p & 255) * (q & 255) + 128, g = ((p >>> 8) & 255) * ((q >>> 8) & 255) + 128, b = ((p >>> 16) & 255) * ((q >>> 16) & 255) + 128; D_[d] = (0xff000000 | (((r + (r >>> 8)) >>> 8)) | (((g + (g >>> 8)) >>> 8) << 8) | (((b + (b >>> 8)) >>> 8) << 16)) >>> 0; } else if (p) D_[d] = f(q, p); } } return;
      }
      const all = op !== 'source-over' && op !== 'source-atop' && op !== 'lighten' && op !== 'destination-out' && op !== 'multiply'; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const p = P[(sy + j) * S.w + sx + i], d = (Y + j) * cv.w + X + i; if (!p && !all) continue; let s = k === 255 ? p : mul(p, k); if (mask) { if (!mask[d]) continue; if (mask[d] < 255) s = mul(s, mask[d]); } D_[d] = f(D_[d], s); } return;
    }
    // any size and turn: for each pixel of ours, which of theirs is here
    const a1 = A * mx, b1 = B * mx, c1 = C * my, d1 = D * my, det = a1 * d1 - b1 * c1; if (!det) return; const ia = d1 / det, ib = -b1 / det, ic = -c1 / det, id = a1 / det, X = [E, E + a1 * sw, E + c1 * sh, E + a1 * sw + c1 * sh], Y = [F, F + b1 * sw, F + d1 * sh, F + b1 * sw + d1 * sh];
    const x0 = Math.max(this.x0, Math.floor(Math.min(...X))), x1 = Math.min(this.x1, Math.ceil(Math.max(...X))), y0 = Math.max(this.y0, Math.floor(Math.min(...Y))), y1 = Math.min(this.y1, Math.ceil(Math.max(...Y))); if (BOUND[op]) this.outside(x0, y0, x1, y1); const P = S.px, smooth = this.imageSmoothingEnabled, X1 = sx + sw, Y1 = sy + sh;
    const shrink = smooth && Math.abs(det) < 0.6 && !B && !C ? Math.min(8, Math.round(1 / Math.sqrt(Math.abs(det)))) : 0;   // (much smaller: the average of what's under a pixel)
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
      const px = i + 0.5 - E, py = j + 0.5 - F, u = sx + px * ia + py * ic, v = sy + px * ib + py * id; if (u < sx || v < sy || u >= X1 || v >= Y1) continue; let p;
      if (shrink) { let r = 0, g = 0, bl = 0, al = 0, n = 0; for (let q = 0; q < shrink; q++) for (let w = 0; w < shrink; w++) { const uu = (u + ((w + 0.5) / shrink - 0.5) * ia) | 0, vv = (v + ((q + 0.5) / shrink - 0.5) * id) | 0; if (uu < 0 || vv < 0 || uu >= S.w || vv >= S.h) continue; const t = P[vv * S.w + uu]; r += t & 255; g += (t >>> 8) & 255; bl += (t >>> 16) & 255; al += t >>> 24; n++; } p = n ? (Math.round(r / n) | (Math.round(g / n) << 8) | (Math.round(bl / n) << 16) | (Math.round(al / n) << 24)) >>> 0 : 0; }
      else if (smooth) { const U = u - 0.5, V = v - 0.5, u0 = Math.floor(U), v0 = Math.floor(V), fu = U - u0, fv = V - v0, at = (x, y) => P[Math.min(Y1 - 1, Math.max(sy, y)) * S.w + Math.min(X1 - 1, Math.max(sx, x))], t0 = at(u0, v0), t1 = at(u0 + 1, v0), t2 = at(u0, v0 + 1), t3 = at(u0 + 1, v0 + 1); if (t0 === t1 && t0 === t2 && t0 === t3) p = t0; else { p = 0; for (let h = 0; h < 32; h += 8) p |= Math.round((((t0 >>> h) & 255) * (1 - fu) + ((t1 >>> h) & 255) * fu) * (1 - fv) + (((t2 >>> h) & 255) * (1 - fu) + ((t3 >>> h) & 255) * fu) * fv) << h; p >>>= 0; } }
      else p = P[(v | 0) * S.w + (u | 0)];
      if (!p && !BOUND[op]) continue; const d = j * cv.w + i; let s = k === 255 ? p : mul(p, k); if (mask) { if (!mask[d]) continue; if (mask[d] < 255) s = mul(s, mask[d]); } cv.px[d] = f(cv.px[d], s);
    }
  }
  // ---- pixels in and out (there the colours aren't multiplied) ----
  createImageData(w, h) { return new NativeImageData(typeof w === 'object' ? w.width : w, typeof w === 'object' ? w.height : h); }
  getImageData(x, y, w, h) { const o = new NativeImageData(w, h), D = o.data, cv = this.pic; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= cv.w || Y >= cv.h) continue; const p = cv.px[Y * cv.w + X], a = p >>> 24, q = (j * w + i) * 4; if (!a) continue; if (a === 255) { D[q] = p & 255; D[q + 1] = (p >>> 8) & 255; D[q + 2] = (p >>> 16) & 255; D[q + 3] = 255; } else { D[q] = Math.round((p & 255) * 255 / a); D[q + 1] = Math.round(((p >>> 8) & 255) * 255 / a); D[q + 2] = Math.round(((p >>> 16) & 255) * 255 / a); D[q + 3] = a; } } return o; }
  putImageData(im, x, y) { const cv = this.pic, D = im.data, w = im.width, h = im.height; cv.v++; for (let j = Math.max(0, -y); j < h && y + j < cv.h; j++) for (let i = Math.max(0, -x); i < w && x + i < cv.w; i++) { const q = (j * w + i) * 4, a = D[q + 3]; cv.px[(y + j) * cv.w + x + i] = a === 255 ? (D[q] | (D[q + 1] << 8) | (D[q + 2] << 16) | 0xff000000) >>> 0 : a === 0 ? 0 : (Math.round(D[q] * a / 255) | (Math.round(D[q + 1] * a / 255) << 8) | (Math.round(D[q + 2] * a / 255) << 16) | (a << 24)) >>> 0; } }
}
export class NativeImageData { constructor(a, b, c) { if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); } else { this.data = a; this.width = b; this.height = c || a.length / 4 / b; } } }

// The picture itself. v goes up with every change (so the chip's copy is only renewed when there's something new).
export class Picture {
  constructor(w = 300, h = 150) { this.w = w; this.h = h; this.v = 1; this.solid = false; this.ctx = null; this.px = new Uint32Array(new ArrayBuffer(Math.max(4, w * h * 4))); }
  fit(w, h) { this.w = Math.max(0, w | 0); this.h = Math.max(0, h | 0); const n = Math.max(1, this.w * this.h); if (this.px.length !== n) this.px = new Uint32Array(new ArrayBuffer(n * 4)); else this.px.fill(0); this.v++; if (this.ctx) this.ctx.reset(); }
  context(owner) { return this.ctx || (this.ctx = new Ctx(this, owner)); }
}
