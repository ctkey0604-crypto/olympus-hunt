// THE SHAPE OF THINGS (Windows). To light a flat picture you have to know which way each of its pixels faces, how high over the
// ground it is, and what it's made of. This draws a second picture of the world saying just that, by handing the game's own
// drawing (render.js) a stand-in for a canvas: whatever is drawn on it comes out as shape instead of colour.
//
// One pixel of it:   red    which way it faces: across (high 4 bits) and up or down the screen (low 4)
//                    green  how high it is over the ground, in picture pixels
//                    blue   what it is, times 32 (KIND)

import { pixelsOf, mkCanvas } from '../client/art.js';
import { TEAMS, SKINS } from '../shared/data.js';
import { FIRE } from '../client/parts.js';

export const KIND = { ground: 0, thing: 1, leaf: 2, water: 3, fighter: 4, fire: 5, hard: 6, shine: 7 };   // (shine: it gives light, but softly: an aura)
const rgbOf = h => { const n = parseInt(h.slice(1), 16); return n; };
// Colours that give off light of their own: every flame, and the Golem's crystal.
const LIT = new Set([...TEAMS.flatMap(t => t.flame), ...FIRE, '#ff8a2b', '#ffd463', '#ffe07a', '#fff6d0', '#ffe08a', '#4cc9e8', '#bdf6ff', '#7fe9ff',
  ...SKINS.golem.flatMap(s => [...(s.gem || []).slice(1), ...(['Molten', 'Starforged', 'Radioactive'].includes(s.name) && s.fleck && s.fleck !== '#ffffff' ? [s.fleck] : [])])].map(rgbOf));   // (and the crystal of every Golem skin)
const FACE = (8 << 4) | 13;                              // an upright flat front: it looks down the screen, at you
const hex = (r, g, b) => '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);

const SHAPES = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new WeakMap());
export const Made = { n: 0, ms: 0, waiting: 0 };         // (for the checks: how many shapes, and how long they held up the game)
// A picture's shape, from its pixels: how far each one is from the picture's edge says how it bulges, and its light and dark marks (bark,
// planks, stone) press in a little. Not on people: eyes, a mouth, the trim of a coat aren't dents, and by firelight they broke a face up into pink, grey and orange squares (Connor, 29 Dec: "artifacting for the shadowing of the characters"). (All of it inside one function: a helper thread runs a copy of it.)
function shapePixels(px, w, h, kind, litList) {
  const lits = new Set(litList), D = new Uint8ClampedArray(w * h * 4), far = new Float32Array(w * h), lum = new Float32Array(w * h); let bottom = 0;
  const c1 = v => (v < -1 ? -1 : v > 1 ? 1 : v), pk = (nx, ny) => (Math.round((c1(nx) + 1) * 7.5) << 4) | Math.round((c1(ny) + 1) * 7.5);
  for (let i = 0; i < w * h; i++) { const on = px[i * 4 + 3] > 100; far[i] = on ? 99 : 0; lum[i] = on ? (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255 : 0; if (on) bottom = Math.max(bottom, (i / w) | 0); }
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : far[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (far[i]) far[i] = Math.min(far[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (far[i]) far[i] = Math.min(far[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4); }
  const R = kind === 2 ? 11 : kind === 4 ? 5 : kind === 6 ? 7 : 3, deep = kind === 2 || kind === 6 ? 1 : 0.7, mark = kind === 4 && w * h < 1600 ? 0.12 : 1.1;
  const up = v => { const q = 1 - Math.min(v, R) / R; return R * Math.sqrt(1 - q * q); };
  const lit = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : lum[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = i * 4; if (!far[i]) continue;
    // the slope of the bulge, then of the marks
    let sx = (up(at(x - 1, y)) - up(at(x + 1, y))) * 0.5 * deep + (lit(x - 1, y) - lit(x + 1, y)) * mark, sy = (up(at(x, y - 1)) - up(at(x, y + 1))) * 0.5 * deep + (lit(x, y - 1) - lit(x, y + 1)) * mark;
    const n = Math.hypot(sx, sy, 1); sx /= n; sy /= n; const sz = 1 / n;
    // from the picture (which stands up, leaning back a little as you look down on it) to the ground: x across, y down the screen
    D[o] = pk(sx, sz * 0.72 + sy * 0.55); D[o + 1] = Math.min(255, bottom - y); D[o + 2] = (kind !== 7 && lits.has((px[o] << 16) | (px[o + 1] << 8) | px[o + 2]) ? 5 : kind) * 32; D[o + 3] = 255;
  }
  return D;
}
// Reading a picture back from the graphics chip takes a few thousandths of a second, and a match has a thousand of them. So a helper thread does
// it, and until its answer comes (a frame or two) a plain shape stands in: the outline, flat, facing you.
let helper = null; const asked = new Map(); let nextAsk = 1;
function startHelper() {
  try {
    const src = shapePixels.toString() + ';const LITS=' + JSON.stringify([...LIT]) + ';let c=null;onmessage=e=>{const{id,b,kind}=e.data,w=b.width,h=b.height;if(!c||c.width<w||c.height<h)c=new OffscreenCanvas(Math.max(w,c?c.width:64),Math.max(h,c?c.height:64));const x=c.getContext("2d",{willReadFrequently:true});x.clearRect(0,0,w,h);x.drawImage(b,0,0);b.close();const o=new ImageData(' + shapePixels.name + '(x.getImageData(0,0,w,h).data,w,h,kind,LITS),w,h);createImageBitmap(o).then(r=>postMessage({id,r},[r]))}';
    helper = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    helper.onmessage = e => { const q = asked.get(e.data.id); asked.delete(e.data.id); Made.waiting = asked.size; if (!q) return; const g = q.c.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(e.data.r, 0, 0); g.globalCompositeOperation = 'source-over'; e.data.r.close(); Made.n++; };
    helper.onerror = () => { helper = false; };
  } catch (e) { helper = false; }
}
function shapeOf(src, kind) {
  const have = SHAPES[kind].get(src); if (have) return have;
  if (helper === null) startHelper();
  const t0 = performance.now(), w = src.width, h = src.height, c = mkCanvas(w, h), g = c.getContext('2d'); SHAPES[kind].set(src, c);
  if (helper && !(globalThis.HF_NATIVE && w * h <= 5200)) {      // (in the Windows program pictures are kept where they can be read at once: people and what they hold get their real shape there and then, a tenth of a thousandth of a second or so each. Lit as if flat for a moment, every new step and swing flickered)
    g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, hex(FACE, Math.min(255, h - 2), kind * 32)); f.addColorStop(1, hex(FACE, 0, kind * 32)); g.fillStyle = f; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    const id = nextAsk++; asked.set(id, { c }); Made.waiting = asked.size; createImageBitmap(src).then(b => helper.postMessage({ id, b, kind }, [b])).catch(() => asked.delete(id));
  } else { g.putImageData(new ImageData(shapePixels(pixelsOf(src), w, h, kind, [...LIT]), w, h), 0, 0); Made.n++; }
  Made.ms += performance.now() - t0; return c;
}

// The stand-in. foot: where on the map the thing being drawn stands (its bottom edge), so a plain square knows how high it is.
export class ShapeCtx {
  constructor(canvas) {
    this.canvas = canvas; this.c = canvas.getContext('2d'); this.foot = 0; this.kind = KIND.thing; this.fillStyle = '#000'; this.a = 1; this.keep = []; this.ty = 0; this.turned = 0;
    this.c.imageSmoothingEnabled = false;
  }
  fit(w, h) { const c = this.canvas; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.c.imageSmoothingEnabled = false; } }
  set globalAlpha(v) { this.a = v; } get globalAlpha() { return this.a; }
  set globalCompositeOperation(v) { this.c.globalCompositeOperation = v; } get globalCompositeOperation() { return this.c.globalCompositeOperation; }
  set imageSmoothingEnabled(v) { /* never */ }
  get faint() { return this.a < 0.42; }                  // (see-through things have no shape: glows, trails, shadows)
  save() { this.keep.push([this.ty, this.turned, this.a, this.fillStyle]); this.c.save(); }
  restore() { const k = this.keep.pop(); if (k) [this.ty, this.turned, this.a, this.fillStyle] = k; this.c.restore(); }
  translate(x, y) { this.ty += y; this.c.translate(x, y); }
  rotate(a) { this.turned = 1; this.c.rotate(a); }
  scale(x, y) { this.c.scale(x, y); }
  setTransform(...a) { this.ty = 0; this.turned = 0; this.c.setTransform(...a); }
  clip(...a) { this.c.clip(...a); }
  clearRect(...a) { this.c.clearRect(...a); }
  drawImage(src, ...a) { if (this.faint || !src.width) return; this.c.drawImage(shapeOf(src, this.kind), ...a); }
  fillRect(x, y, w, h) {
    if (this.faint) return;
    const s = this.fillStyle; if (typeof s !== 'string' || s[0] !== '#') return;
    const fire = LIT.has(rgbOf(s)), up = this.turned ? 12 : Math.max(0, Math.min(255, Math.round(this.foot - (y + this.ty + h / 2))));
    this.c.fillStyle = hex(FACE, up, (fire && this.kind !== KIND.shine ? KIND.fire : this.kind) * 32); this.c.fillRect(x, y, w, h);
  }
}
