// LETTERS: which font a letter comes from, how wide it is, and its outline. The game's own fonts (fonts.json, made by tools/fonts.mjs); anything they
// don't have (names in other alphabets, a tick, an arrow) comes from Windows itself.

export const Fonts = { list: null, system: null };          // list: fonts.json; system(code point): { adv, up, ... } from Windows, or null
const FAMS = new Map(), WEIGHTS = { 'inspirapixel digits': [400, 600, 700], 'inspirapixel digits d': [400], 'jersey 10': [400], 'pixelify sans': [400] };
const NAMES = { 'inspirapixel digits': 'Inspirapixel Digits', 'inspirapixel digits d': 'Inspirapixel Digits D', 'jersey 10': 'Jersey 10', 'pixelify sans': 'Pixelify Sans' };
function family(s, weight) {                                // the fonts to look in, one after the other
  const k = s + '|' + weight; let f = FAMS.get(k); if (f) return f; f = { faces: [], glyphs: new Map(), id: FAMS.size, main: null };
  for (const n of s.split(',')) { const q = n.trim().replace(/^["']|["']$/g, '').toLowerCase(); if (!NAMES[q]) continue; let best = WEIGHTS[q][0]; for (const w of WEIGHTS[q]) if (Math.abs(w - weight) < Math.abs(best - weight) || w <= weight && best < w) best = w; const F = Fonts.list[NAMES[q] + '|' + best]; f.faces.push({ F, bold: q === 'pixelify sans' ? Math.max(0, Math.min(1, (weight - 400) / 300)) : 0, thick: q === 'jersey 10' && weight >= 600, k: F.adjust || 1, name: NAMES[q] + best }); }
  if (!f.faces.length) f.faces.push({ F: Fonts.list['Pixelify Sans|400'], bold: 0, k: 1, name: 'Pixelify Sans400' }); f.main = f.faces.find(x => x.F.g[32]) || f.faces[0]; FAMS.set(k, f); return f;
}
const lerp = (a, b, t) => (t === 0 || a.length !== b.length ? (t > 0.5 && a.length !== b.length ? b : a) : a.map((v, i) => v + (b[i] - v) * t));
export function glyph(fam, c) {                              // { adv, out (its outline), em, face }, sizes in the font's own units
  let g = fam.glyphs.get(c); if (g !== undefined) return g; const cp = c.codePointAt(0);
  for (const face of fam.faces) { const e = face.F.g[cp]; if (!e) continue; const t = face.bold && e.length > 2 ? face.bold : 0; g = { adv: (t ? e[0] + (e[2] - e[0]) * t : e[0]) * face.k / face.F.em, out: t ? e[1].map((P, i) => (e[3][i] ? lerp(P, e[3][i], t) : P)) : e[1], em: face.F.em / face.k, face, id: face.name + '|' + t + '|' + c, sys: null }; fam.glyphs.set(c, g); return g; }
  const s = Fonts.system ? Fonts.system(cp) : null; g = s ? { adv: s.adv, out: null, em: 1, face: null, id: 'sys|' + c, sys: s } : { ...glyph(fam, '?'), id: 'none|' + c }; fam.glyphs.set(c, g); return g;
}
export const fontOf = U => U._f || (U._f = family(U.fontFamily, U.fontWeight));
const WIDE = new Map();
export function wide(s, U) {                                 // how wide some words are, in page pixels
  const f = fontOf(U), k = f.id + '|' + U.fontSize + '|' + U.letterSpacing + '|' + s; let w = WIDE.get(k); if (w !== undefined) return w; w = 0; let was = null, wasC = ''; for (const c of s) { const g = glyph(f, c); w += g.adv * U.fontSize + U.letterSpacing; if (was && g.face && was.face === g.face) { const kern = g.face.F.kern[wasC + c]; if (kern) w += kern * U.fontSize / g.em; } was = g; wasC = c; } if (WIDE.size > 20000) WIDE.clear(); WIDE.set(k, w); return w;
}
export function each(s, U, fn) { const f = fontOf(U); let x = 0, was = null, wasC = ''; for (const c of s) { const g = glyph(f, c); if (was && g.face && was.face === g.face) { const kern = g.face.F.kern[wasC + c]; if (kern) x += kern * U.fontSize / g.em; } fn(g, x, c); x += g.adv * U.fontSize + U.letterSpacing; was = g; wasC = c; } return x; }
export function tall(U) {                                    // above and below the line the letters stand on, and the line's own height
  if (U._t) return U._t; const m = fontOf(U).main, k = U.fontSize * m.k / m.F.em, up = Math.round(m.F.up * k), down = Math.round(m.F.down * k), gap = m.F.gap * k, L = U.lineHeight, line = L === 'normal' ? up + down + Math.round(gap) : typeof L === 'object' ? L.k * U.fontSize : L, lead = Math.floor((line - up - down) / 2); return (U._t = { up, down, line, over: up + lead, under: line - up - lead });
}
