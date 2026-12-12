/* ============================== MOTION ====================================
   Everything that moves is a Body: a few springs (place, turn, tilt, size, flip) that chase targets. Springs give
   motion weight (a little overshoot, a settle) instead of the same fade on everything. One loop steps them all,
   the particles and the screen shake. MO.slow freezes time for a moment on a big reveal (hit-stop).
   ========================================================================== */
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Chromebooks and other low-power machines: fewer particles, chunkier effects, less repainting of the foil.
const LITE = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || /CrOS/.test(navigator.userAgent);
const MO = { bodies: new Set(), parts: [], shake: 0, stop: 0, t: 0, hooks: new Set() };
const SPRINGS = { soft: [120, 20], base: [180, 24], snap: [320, 30], flip: [240, 19], wobble: [260, 12], drag: [900, 60] };

class Spring {
  constructor(v) { this.x = v; this.t = v; this.v = 0; this.k = 180; this.c = 24; }
  step(dt) { const a = this.k * (this.t - this.x) - this.c * this.v; this.v += a * dt; this.x += this.v * dt; }
  rest() { return Math.abs(this.t - this.x) < .01 && Math.abs(this.v) < .01; }
}
const KEYS = ['x', 'y', 'r', 's', 'rx', 'ry', 'f', 'o'];
class Body {
  // fades: the elements that take the opacity. For a card it's its faces, never the card itself: a see-through
  // 3D card gets flattened by the browser and shows its back.
  constructor(el, init = {}, fades) {
    this.el = el; this.p = {}; this.fades = fades ? [...fades] : [el];
    for (const k of KEYS) this.p[k] = new Spring(init[k] ?? (k === 's' || k === 'o' ? 1 : 0));
    this.cross = null; MO.bodies.add(this); this.apply();
  }
  // to({ x, y, ... }, 'snap') sends the springs towards new targets with the named feel
  to(t, feel = 'base') {
    const [k, c] = Array.isArray(feel) ? feel : SPRINGS[feel] || SPRINGS.base;
    for (const key in t) { const s = this.p[key]; if (!s) continue; s.t = t[key]; s.k = REDUCED ? 400 : k; s.c = REDUCED ? 40 : c; }
    return this;
  }
  jump(t) { for (const key in t) { const s = this.p[key]; if (s) { s.x = s.t = t[key]; s.v = 0; } } this.apply(); return this; }
  push(v) { for (const key in v) if (this.p[key]) this.p[key].v += v[key]; return this; }
  // call fn once when the flip passes `deg` (the card turning edge-on and showing its face)
  onFlip(deg, fn) { this.cross = { deg, fn, side: Math.sign(this.p.f.x - deg) || -1 }; }
  step(dt) {
    for (const k of KEYS) this.p[k].step(dt);
    if (this.cross && Math.sign(this.p.f.x - this.cross.deg) !== this.cross.side) { const fn = this.cross.fn; this.cross = null; fn(); }
  }
  apply() {
    const p = this.p, v = k => p[k].x;
    const tf = `translate3d(${v('x').toFixed(2)}px,${v('y').toFixed(2)}px,0) rotate(${v('r').toFixed(2)}deg) rotateX(${v('rx').toFixed(2)}deg) rotateY(${(v('ry') + v('f')).toFixed(2)}deg) scale(${Math.max(0, v('s')).toFixed(4)})`;
    if (tf !== this._tf) { this.el.style.transform = tf; this._tf = tf; }     // only touch the page when it moved
    const o = Math.max(0, Math.min(1, v('o')));
    if (o !== this._o) { for (const f of this.fades) f.style.opacity = o; this._o = o; }
  }
  kill() { MO.bodies.delete(this); this.el.remove(); }
}

/* ---- particles, drawn on a low-resolution canvas so they come out as chunky pixels ---- */
const FX = { cv: null, x: null, S: 3, w: 0, h: 0 };
function fxResize() {
  FX.cv = FX.cv || document.getElementById('fx'); FX.S = LITE ? 4 : innerWidth < 700 ? 2.5 : 3;
  FX.w = Math.ceil(innerWidth / FX.S); FX.h = Math.ceil(innerHeight / FX.S); FX.cv.width = FX.w; FX.cv.height = FX.h;
  FX.x = FX.cv.getContext('2d'); FX.x.imageSmoothingEnabled = false;
}
// spawn particles at a screen point (CSS px)
function burst(sx, sy, n, o = {}) {
  if (REDUCED) n = Math.ceil(n / 4); else if (LITE) n = Math.ceil(n / 2);
  const cols = o.cols || ['#f0e4cc'], sp = o.speed ?? 160, life = o.life ?? .8;
  for (let i = 0; i < n; i++) {
    const a = o.angle !== undefined ? o.angle + (Math.random() - .5) * (o.spread ?? Math.PI * 2) : Math.random() * Math.PI * 2, v = sp * (.35 + Math.random() * .65);
    MO.parts.push({ x: sx / FX.S, y: sy / FX.S, vx: Math.cos(a) * v / FX.S, vy: Math.sin(a) * v / FX.S, g: (o.grav ?? 220) / FX.S, drag: o.drag ?? 1.6,
      life: life * (.6 + Math.random() * .6), age: 0, col: cols[i % cols.length], col2: o.cols2 ? o.cols2[i % o.cols2.length] : null,
      size: o.size ? o.size[0] + Math.floor(Math.random() * (o.size[1] - o.size[0] + 1)) : 1, add: o.add, kind: o.kind });
  }
}
// a picture that flies off (the torn strip): spins, falls, fades
function flyImage(img, sx, sy, w, h, vx, vy, spin) {
  MO.parts.push({ img, x: sx / FX.S, y: sy / FX.S, w: w / FX.S, h: h / FX.S, vx: vx / FX.S, vy: vy / FX.S, g: 900 / FX.S, drag: .4, rot: 0, spin, life: 1.6, age: 0 });
}
// motes pulled in towards a point (the card about to turn)
function gather(sx, sy, n, cols, radius = 260) {
  if (REDUCED) return; if (LITE) n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = radius * (.6 + Math.random() * .6);
    MO.parts.push({ x: (sx + Math.cos(a) * d) / FX.S, y: (sy + Math.sin(a) * d) / FX.S, tx: sx / FX.S, ty: sy / FX.S, pull: 2 + Math.random() * 2, age: 0,
      life: .5 + Math.random() * .7, col: cols[i % cols.length], size: 1 + (i % 3 === 0), add: true });
  }
}
let EMBER_T = 0;
function fxStep(dt) {
  const x = FX.x; if (!x) return;
  x.clearRect(0, 0, FX.w, FX.h);
  if (!REDUCED && (EMBER_T -= dt) < 0) {            // a few embers drifting up through the lamplight, always
    EMBER_T = (LITE ? 1.2 : .35) + Math.random() * .5;
    MO.parts.push({ x: FX.w * (.2 + Math.random() * .6), y: FX.h + 2, vx: (Math.random() - .5) * 4, vy: -(8 + Math.random() * 10), g: 0, drag: 0, life: 6 + Math.random() * 4, age: 0,
      col: Math.random() < .5 ? '#ff8a2b' : '#ebc152', size: 1, ember: true });
  }
  const keep = [];
  for (const p of MO.parts) {
    p.age += dt; if (p.age >= p.life) continue; keep.push(p);
    const k = 1 - p.age / p.life;
    if (p.tx !== undefined) { p.x += (p.tx - p.x) * Math.min(1, p.pull * dt); p.y += (p.ty - p.y) * Math.min(1, p.pull * dt); }
    else { p.vx *= Math.exp(-p.drag * dt); p.vy = p.vy * Math.exp(-p.drag * dt) + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    if (p.ember) p.x += Math.sin(p.age * 2 + p.life) * .08;
    if (p.img) {
      p.rot += p.spin * dt; x.save(); x.globalAlpha = Math.min(1, k * 2.5); x.translate(p.x, p.y); x.rotate(p.rot);
      x.drawImage(p.img, -p.w / 2, -p.h / 2, p.w, p.h); x.restore(); continue;
    }
    x.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
    x.globalAlpha = p.ember ? Math.min(1, k * 3, p.age) * .7 : Math.min(1, k * 2);
    // foil flakes flash between two colours as they turn
    x.fillStyle = p.col2 && Math.sin(p.age * 30 + p.x) > 0 ? p.col2 : p.col;
    const s = p.size; x.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
  }
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; MO.parts = keep;
}

/* ---- screen shake, hit-stop, flash ---- */
function shake(px) { if (!REDUCED) MO.shake = Math.max(MO.shake, px); }
function hitStop(sec) { if (!REDUCED) MO.stop = Math.max(MO.stop, sec); }
function flash(a = .6) {
  const f = document.getElementById('flash'); if (REDUCED) a *= .3;
  f.animate([{ opacity: a }, { opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
function vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }

function loop(ts) {
  requestAnimationFrame(loop);                         // first, so one bad frame can't stop the game
  const raw = Math.min(.05, (ts - (MO.t || ts)) / 1000); MO.t = ts;
  let dt = raw; if (MO.stop > 0) { MO.stop -= raw; dt = 0; }
  if (dt > 0) {
    const n = Math.ceil(dt / .008), h = dt / n;          // small steps keep stiff springs steady
    for (let i = 0; i < n; i++) for (const b of MO.bodies) b.step(h);
  }
  for (const b of MO.bodies) b.apply();
  for (const fn of MO.hooks) try { fn(dt, raw); } catch (e) { console.error(e); }
  fxStep(dt);
  const st = document.getElementById('stage');
  if (MO.shake > .2) { MO.shake *= Math.exp(-9 * raw); st.style.transform = `translate(${((Math.random() - .5) * MO.shake * 2).toFixed(1)}px,${((Math.random() - .5) * MO.shake * 2).toFixed(1)}px)`; }
  else if (MO.shake) { MO.shake = 0; st.style.transform = ''; }
}
