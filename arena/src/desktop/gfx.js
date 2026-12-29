// THE WINDOWS VERSION'S OWN GRAPHICS. The game draws its picture as it always does (render.js); this takes it, works out what everything's
// shape is, and has the graphics chip light it: fires with shadows of their own, a low sun, water, wind, glow, thousands of embers.
// It only ever changes how things look. The camera, what's in view and who can be seen are the game's, the same as on the web.
//   If the chip isn't there or gives up, the canvas goes away and today's picture is right behind it.

import { piecesOf } from '../client/pieces.js';
import { Extra } from '../client/render.js';
import { T } from '../shared/map.js';
import { clamp, lerp } from '../shared/util.js';
import { hiddenFrom } from '../shared/combat.js';
import { ShapeCtx, KIND, Made } from './geo.js';
import { findLights, drawFootprints, MARGIN, MOST } from './lights.js';
import { FULL, SWAY, PEAK, LIGHT, PUT, BLUR, BEAM, AIR, GRADE, SHOW, BITS_V, BITS_F } from './shaders.js';
import { Bits, feedBits, stepBits, clearBits } from './bits.js';
import { lightOf } from './hours.js';
import { Weather, stepWeather } from './weather.js';
import { Prints } from '../client/land.js';
import { isPuddle, puddlesNear } from './puddles.js';
import { Look } from '../client/blaze.js';
import { rgb } from './lights.js';

const MW = 128, MH = 112, MX = 64, MY = 84;               // (your own fighter's canvas: as in render.js)
// The slider: 0 is today's drawing. Each step adds to the one before.
export const STEPS = [
  { name: 'Plain', says: 'The picture the web version has.' },
  { name: 'Low', says: 'Light, glow and the time of day.', fire: 0, sun: 0, wind: 0, bits: 0.12, blur: 1 },
  { name: 'Medium', says: 'Ray-traced shadows from the sun and every fire, moving grass and trees, rain and puddles.', fire: 10, sun: 10, wind: 1, grass: 0.6, wet: 1, beam: 0, bits: 0.35, blur: 1, rays: 3, far: 110, stride: 1, spread: 0.055, fine: 2, fires: 1, stand: 1, rings: 1, air: 0.7, airSteps: 6 },
  { name: 'High', says: 'Softer shadows, sunbeams, glowing air round the fires, clear water and rolling smoke.', fire: 22, sun: 20, wind: 1, grass: 0.85, wet: 1, beam: 1, bits: 0.7, blur: 2, rays: 6, far: 130, stride: 1, spread: 0.065, fine: 2, fires: 2, flame: 3.5, stand: 2, rings: 1, air: 0.85, airSteps: 10, puffs: 1, ao: 0.32, rim: 0.35, rich: 1 },
  { name: 'Ultra', says: 'Custom ray tracing at full strength: the softest shadows and light, thick grass, sun through the leaves.', fire: 40, sun: 34, wind: 1, grass: 1.55, wet: 1, beam: 1.8, bits: 1.7, blur: 5, rays: 9, far: 132, stride: 1, spread: 0.075, fine: 2, fires: 3, flame: 4.5, stand: 4, air: 1, airSteps: 14, puffs: 1, rings: 1, ao: 0.42, rim: 1.15, fleck: 1.8, rich: 1 },
];
// What each level asks of the chip: even steps (milliseconds at 4K on a good card of 2021, windows/test/chip_check.mjs). Choosing by itself, the game reckons with it what the next level up would take.
const WORK = [0, 0.8, 2.5, 4.0, 5.7];
let wetLand = false;                                     // (does it rain on this map at all?)
export const Gfx = { level: 3, hour: null, old: false,   // (old: the light as it was before 0.19, for pictures side by side)
  ok: false, why: '', lost: 0, made: Made, bits: Bits, weather: Weather };

const blank = () => { const c = document.createElement('canvas'); c.width = c.height = 1; return c; };
const HARD = new Set([T.ROCK, T.WALL]), LEAFY = new Set([T.TREE, T.BUSH]);

function chip(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) throw new Error('no WebGL 2');
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no floating-point pictures');
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const program = (v, f) => {
    const p = gl.createProgram(), a = make(gl.VERTEX_SHADER, v), b = make(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); gl.bindAttribLocation(p, 0, v === BITS_V ? 'a' : 'p'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('a program for the chip: ' + (gl.getShaderInfoLog(b) || gl.getShaderInfoLog(a) || gl.getProgramInfoLog(p)));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const tex = (smooth) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return { t, w: 0, h: 0 }; };
  const size = (x, w, h, float) => { if (x.w === w && x.h === h) return; x.w = w; x.h = h; gl.bindTexture(gl.TEXTURE_2D, x.t); if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); };
  const onto = (...xs) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); xs.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x.t, 0)); gl.drawBuffers(xs.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return f; };
  return { gl, program, tex, size, onto };
}

Extra.make = V => {
  const c = document.createElement('canvas'); c.id = 'gameLit'; c.setAttribute('aria-hidden', 'true'); c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;display:none';
  V.mine.after(c);
  const X = { on: false, canvas: c, puddle: (x, y, wet) => STEPS[Gfx.level].wet && F_land() && isPuddle(x, y, wet), puddles: (x, y, wet, reach, open) => (STEPS[Gfx.level].wet && F_land() ? puddlesNear(x, y, wet, reach, open) : []) }, F_land = () => wetLand;
  const uiC = blank(), overC = blank(), lowC = blank(), myUiC = blank(), feetC = blank(), geoC = blank(), myGeoC = blank();
  X.ui = uiC.getContext('2d'); X.over = overC.getContext('2d'); X.low = lowC.getContext('2d');      // (low: what lies on the ground and on its grass: burns, rime, the ring where a shell comes down)
  X.myUi = myUiC.getContext('2d'); const geo = new ShapeCtx(geoC), myGeo = new ShapeCtx(myGeoC);
  let S = null, F = null, lastSeed = null, queries = null;
  const start = () => {
    const K = chip(c), { gl } = K, P = { sway: K.program(FULL, SWAY), peak: K.program(FULL, PEAK), light: K.program(FULL, LIGHT), put: K.program(FULL, PUT), blur: K.program(FULL, BLUR), beam: K.program(FULL, BEAM), air: K.program(FULL, AIR), grade: K.program(FULL, GRADE), show: K.program(FULL, SHOW), bits: K.program(BITS_V, BITS_F) };
    const quad = gl.createBuffer(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const dots = gl.createBuffer(), dao = gl.createVertexArray(); gl.bindVertexArray(dao); gl.bindBuffer(gl.ARRAY_BUFFER, dots); gl.bufferData(gl.ARRAY_BUFFER, Bits.out.byteLength, gl.DYNAMIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); }
    const Tx = {}; for (const n of ['col', 'geo', 'mineCol', 'mineGeo', 'overIn', 'low', 'ui', 'myUi', 'swayCol', 'swayGeo', 'peak', 'world', 'mine', 'mineGlow', 'over', 'bits', 'done', 'mineDone']) Tx[n] = K.tex(false); for (const n of ['feet', 'glow', 'g1', 'g2', 'beam', 'air']) Tx[n] = K.tex(true);
    for (const n in Tx) K.size(Tx[n], 2, 2, ['world', 'mine', 'mineGlow', 'over', 'bits', 'glow', 'g1', 'g2', 'air'].includes(n));
    S = { ...K, P, vao, dao, dots, Tx, B: { sway: K.onto(Tx.swayCol, Tx.swayGeo), peak: K.onto(Tx.peak), world: K.onto(Tx.world, Tx.glow), mine: K.onto(Tx.mine, Tx.mineGlow), over: K.onto(Tx.over, Tx.glow), bits: K.onto(Tx.bits, Tx.glow), shine: K.onto(Tx.glow), done: K.onto(Tx.done), mineDone: K.onto(Tx.mineDone), beam: K.onto(Tx.beam), air: K.onto(Tx.air), g1: K.onto(Tx.g1), g2: K.onto(Tx.g2) }, none: K.tex(false) };
    K.size(S.none, 1, 1, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    const e = gl.getExtension('WEBGL_debug_renderer_info'); Gfx.chip = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; X.gl = gl;
    queries = { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), wait: [], ms: 0 };
  };
  const fail = e => { Gfx.ok = false; Gfx.why = String(e && e.message || e); X.on = false; c.style.display = 'none'; V.canvas.style.opacity = V.mine.style.opacity = ''; console.warn('Hearthenfell: the plain drawing, because: ' + Gfx.why); };
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); Gfx.lost++; S = null; fail('the graphics chip was lost'); });
  c.addEventListener('webglcontextrestored', () => { if (Gfx.lost < 3) X.set(Gfx.level); });
  // The slider moved (or the game began).
  X.set = level => {
    Gfx.level = clamp(Math.round(level), 0, STEPS.length - 1);
    if (Gfx.level && !S) { try { start(); Gfx.ok = true; Gfx.why = ''; } catch (e) { S = null; fail(e); return; } }
    X.on = Gfx.level > 0 && !!S; Look.puffs = X.on && !!STEPS[Gfx.level].puffs; c.style.display = X.on ? 'block' : 'none'; V.canvas.style.opacity = V.mine.style.opacity = X.on ? '0' : '';  if (!X.on) V.hour = 0; X.shades = X.on && !!STEPS[Gfx.level].rays;       // (see-through, not 'hidden': a hidden picture gets no mouse, and then you can't attack)
  };
  const layer = (g, w, h, x, y) => { const k = g.canvas; if (k.width !== w || k.height !== h) { k.width = w; k.height = h; g.imageSmoothingEnabled = false; } else { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); } g.setTransform(1, 0, 0, 1, x, y); g.globalAlpha = 1; };

  // Choosing by itself how much to show: it starts high, and looks at how long the chip really takes (for the first few minutes, then it leaves it).
  X.steps = STEPS; X.level = () => Gfx.level; X.auto = true; X.tuned = null; let sum = 0, seen = 0, moves = 0, top = STEPS.length - 1; X.again = () => { moves = 0; top = STEPS.length - 1; sum = seen = 0; };
  const tune = dt => { const ms = globalThis.HF_NATIVE && globalThis.HF_NATIVE.chipMs ? globalThis.HF_NATIVE.chipMs() : Gfx.gpuMs || 0; if (!X.auto || !X.on || moves > 8 || !ms || dt > 0.2) return; sum += ms; if (++seen < 90) return; const a = sum / seen; sum = seen = 0; if (a > 7 && Gfx.level > 1) { top = Gfx.level - 1; X.set(top); } else if (Gfx.level < top && a * WORK[Gfx.level + 1] / WORK[Gfx.level] < 6.6) X.set(Gfx.level + 1); else { moves++; return; } moves++; if (X.tuned) X.tuned(); };

  // How much of the world is drawn: more than the screen shows (vx, vy, vw, vh), because the sun stands on the left and what's just off the screen throws its shadow into it, grass has its root there, water mirrors it.
  // It always begins at an even spot of the map: the half-size pictures (glow, beams, footprints) then lie on the ground the same way wherever you walk. From an odd one they crept at every other step.
  const Room = { x: 0, y: 0, w: 0, h: 0, l: 0, t: 0, vw: 0, vh: 0 };
  X.room = (vx, vy, vw, vh) => { const L = STEPS[Gfx.level], far = L.rays ? Math.min(144, Math.ceil(L.far * L.stride) + 12) : 0, up = L.rays ? 72 : 0, more = L.wind ? 10 : 0; Room.x = (vx - far) & ~1; Room.y = (vy - up) & ~1; Room.l = vx - Room.x; Room.t = vy - Room.y; Room.w = (vw + far + more + 2) & ~1; Room.h = (vh + up + more + 2) & ~1; Room.vw = vw; Room.vh = vh; return Room; };
  // ---- while the game draws its picture ----
  X.begin = (m, cam, x, y, w, h, o, own, mx, my) => {
    if (m.seed !== lastSeed) { lastSeed = m.seed; clearBits(); }
    tune(o.dt || 0); F = { m, cam, x, y, w, h, o, own, mx, my, t: o.time, dt: Math.min(0.05, o.dt || 0) };
    layer(X.ui, w, h, -x, -y); layer(X.over, w, h, -x, -y); layer(X.low, w, h, -x, -y); layer(X.myUi, MW, MH, MX - mx, MY - my);
    geo.fit(w, h); geo.setTransform(1, 0, 0, 1, 0, 0); geo.globalCompositeOperation = 'source-over'; geo.clearRect(0, 0, w, h); geo.setTransform(1, 0, 0, 1, -x, -y); geo.globalAlpha = 1; geo.keep.length = 0;
    myGeo.fit(MW, MH); myGeo.setTransform(1, 0, 0, 1, 0, 0); myGeo.globalCompositeOperation = 'source-over'; myGeo.clearRect(0, 0, MW, MH); myGeo.setTransform(1, 0, 0, 1, MX - mx, MY - my); myGeo.globalAlpha = 1; myGeo.keep.length = 0;
    const map = m.map, TS = map.tile, g = geo.c; g.fillStyle = '#780060';                                      // water: flat, on the ground
    for (let ty = Math.max(0, Math.floor(y / TS)); ty <= Math.min(map.n - 1, Math.floor((y + h) / TS)); ty++) for (let tx = Math.max(0, Math.floor(x / TS)); tx <= Math.min(map.n - 1, Math.floor((x + w) / TS)); tx++) if (map.tiles[ty * map.n + tx] === T.WATER) g.fillRect(tx * TS - 2, ty * TS - 2, TS + 4, TS + 4);
  };
  const kindOf = e => (e.k === 'f' ? KIND.fighter : e.k === 'loot' ? KIND.shine : LEAFY.has(e.k) || e.k === 'fall' ? KIND.leaf : HARD.has(e.k) || e.k === 'crumble' ? KIND.hard : KIND.thing);
  const footOf = e => { const TS = F.m.map.tile; return e.k === 'bird' ? e.o.y : e.k === 'piece' ? e.y - 1 : e.k === 'f' ? e.y : e.ty !== undefined ? (e.ty + 1) * TS - 2 : e.y; };
  const shape = (g, e, draw) => { g.foot = footOf(e); g.kind = kindOf(e); g.globalAlpha = 1; draw(g); g.globalAlpha = 1; };
  X.item = (e, draw) => shape(geo, e, draw);
  X.own = (foot, draw) => { myGeo.globalCompositeOperation = 'source-over'; myGeo.foot = foot; myGeo.kind = KIND.fighter; draw(myGeo); };
  X.cover = (e, draw) => { myGeo.globalCompositeOperation = 'source-atop'; shape(myGeo, e, draw); };

  // ---- then the chip ----
  const upload = (x, src) => { const { gl } = S; gl.bindTexture(gl.TEXTURE_2D, x.t); if (x.w !== src.width || x.h !== src.height) { x.w = src.width; x.h = src.height; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); };
  const use = (P, into, w, h, texs) => { const { gl } = S; gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, into); gl.viewport(0, 0, w, h); Object.entries(texs).forEach(([n, t], i) => { if (!P.u[n]) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.uniform1i(P.u[n], i); }); gl.activeTexture(gl.TEXTURE0); return P.u; };
  const prizes = new Float32Array(48), fires = new Float32Array(32), smokes = new Float32Array(32), pushes = new Float32Array(64), shocks = new Float32Array(16), puffs = new Float32Array(128), puffC = new Float32Array(128), feetAt = new Float32Array(64);
  X.end = () => {
    if (!F || !S) return; if (S.gl.isContextLost()) return; const { gl, P, Tx, B } = S, { m, x, y, w, h, o, own, t } = F, L = Gfx.old ? { ...STEPS[Gfx.level], rich: 0 } : STEPS[Gfx.level], land = m.map.land || 'green'; o.old = Gfx.old; wetLand = land === 'green';
    const live = m.phase === 'countdown' ? 0 : Math.max(0, m.time - m.liveT), hour = Gfx.hour !== null ? Gfx.hour : clamp(live / 270, 0, 1) * 1 + clamp((live - 270) / 420, 0, 1), H = lightOf(land, hour), wind = 0.5 + 0.5 * Math.sin(t * 0.13) * Math.sin(t * 0.31 + 1);
    const dw = Math.round(innerWidth * V.dpr), dh = Math.round(innerHeight * V.dpr); if (c.width !== dw || c.height !== dh) { c.width = dw; c.height = dh; }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, wx = stepWeather(m, live, F.dt, calm), grey = Math.max(wx.rain, wx.wet * 0.35), dim = 1 - 0.62 * grey;      // (under rain clouds the sun goes, and everything cools)
    H.sun = H.sun.map(v => v * dim); H.sky = H.sky.map((v, i) => v * (1 + grey * [0.02, 0.07, 0.14][i])); H.cloud *= 1 - grey; H.mist *= 1 - 0.8 * grey; H.satur *= 1 - 0.10 * grey; V.weather = wx; if (V.noFlash) wx.bolt = 0;
    V.hour = hour; const R = Room, vx = x + R.l, vy = y + R.t; feedBits(m, o.fx, vx, vy, R.vw, R.vh, F.dt, t, L.bits, hour, wind); stepBits(F.dt, t, wind);
    const lights = findLights(m, o.fx, o, vx, vy, R.vw, R.vh); const ex = vx & ~1, ey = vy & ~1; drawFootprints(feetC, m, o, ex, ey, R.vw + 2, R.vh + 2, own);   // (always from an even spot: they're half size)
    const q = queries.ext && queries.wait.length < 4 ? gl.createQuery() : null; if (q) { gl.beginQuery(queries.ext.TIME_ELAPSED_EXT, q); }
    gl.bindVertexArray(S.vao); gl.disable(gl.BLEND);
    upload(Tx.col, V.canvas); upload(Tx.geo, geoC); upload(Tx.overIn, overC); const lowOn = wx.wet > 0.25 || m.fires.length > 0 || o.fx.spells.length > 0 || m.projectiles.some(p => p.kind === 'mortar') || !!(o.extra && o.extra.length); if (lowOn) upload(Tx.low, lowC); upload(Tx.ui, uiC); upload(Tx.feet, feetC); if (own) { upload(Tx.mineCol, V.mine); upload(Tx.mineGeo, myGeoC); upload(Tx.myUi, myUiC); }
    for (const n of ['swayCol', 'swayGeo']) S.size(Tx[n], w, h, false); S.size(Tx.mineDone, MW, MH, false); const fine = L.fine && V.scale >= 4 ? L.fine : 1, fw = w * fine, fh = h * fine; S.size(Tx.done, fw, fh, false); for (const n of ['world', 'glow', 'over', 'bits']) S.size(Tx[n], fw, fh, true); for (const n of ['mine', 'mineGlow']) S.size(Tx[n], MW, MH, true); const gw = w >> 1, gh = h >> 1, seen = u => gl.uniform4f(u.uSeen, R.l, R.t, R.l + R.vw, R.t + R.vh); for (const n of ['g1', 'g2']) S.size(Tx[n], gw, gh, true);
    // wind and heat
    let u, nf = 0; const heat = (fx, fy, up, wide) => { if (nf < 8 && fx > x - 20 && fx < x + w + 20 && fy > y - 10 && fy < y + h + 60) fires.set([fx, fy, up, wide], nf++ * 4); };
    if (L.wind) { for (const b of piecesOf(m)) if (b.kind === 'hearth') heat(b.tx * 16 + 8, b.ty * 16 + 4, 40, 9); for (const f of m.fires) heat(f.x, f.y - 4, 44, f.r); }
    let nk = 0; if (L.rich) for (const b of piecesOf(m)) if (b.kind === 'hearth' && nk < 8) { const X = b.tx * 16 + 8, Y = b.ty * 16 + 6; if (X > x - 60 && X < x + w + 40 && Y > y - 4 && Y < y + h + 110) smokes.set([X, Y, (0.55 + 0.45 * b.hp / b.maxHp) * (1 - 0.5 * wx.rain), b.id % 50], nk++ * 4); }
    let np = 0, ns = 0; const press = (X, Y, r, k) => { if (np < 16 && k > 0.05 && X > x - r && X < x + w + r && Y > y - r && Y < y + h + r) pushes.set([X, Y, r, k], np++ * 4); };
    if (L.grass) {       // what bends the grass: blasts, swings, then everyone's feet (only those you can see: it never gives anybody away)
      for (const b of o.fx.booms) if (b.life <= b.max && b.r > 6) press(b.x, b.y + 4, b.r * 2.4, 3 * b.life / b.max); for (const s of o.fx.slashes) press(s.x, s.y, 24 + (s.pow || 0) * 10, 2.2 * Math.max(0, 1 - s.age / 0.18));
      for (const f of m.fighters) if (f.alive && !f.inBush && !(o.viewer && hiddenFrom(m, f, o.viewer))) { const st = o.fx.pose.get(f.id); press(st && st.x !== undefined ? st.x : f.x, st && st.y !== undefined ? st.y : f.y, f.mech ? 17 : 9, f.rollT > 0 ? 2.6 : 1.7); }
    }
    if (!calm) for (const s of o.fx.shocks) if (ns < 4) { const k = 1 - s.life / s.max; shocks.set([s.x, s.y, s.r * (1 - (1 - k) * (1 - k)), 2.6 * (1 - k)], ns++ * 4); }
    // chests and supply crates: always as bright as on the web, in any shade, at any hour
    let nl = 0; const prize = (X, Y, s) => { if (nl < 12 && X > x - 20 && X < x + w + 20 && Y > y - 20 && Y < y + h + 20) prizes.set([X - s, Y - s * 1.6, X + s, Y + 5], nl++ * 4); }; for (const q of m.chests) if (!q.opened) prize(q.x, q.y, 9); for (const d of m.drops) if (d.state === 'crate') prize(d.x, d.y, 11);
    let col = Tx.col, sh = Tx.geo;
    if (L.wind) { u = use(P.sway, B.sway, w, h, { uCol: Tx.col, uGeo: Tx.geo }); seen(u); gl.uniform2f(u.uAt, x, y); gl.uniform1f(u.uT, t); gl.uniform1f(u.uWind, 0.35 + 0.75 * wind); gl.uniform1i(u.uFires, nf); gl.uniform4fv(u.uFire, fires); gl.uniform1i(u.uPushes, np); gl.uniform4fv(u.uPush, pushes); gl.uniform1i(u.uShocks, ns); gl.uniform4fv(u.uShock, shocks); gl.uniform1f(u.uGrass, L.grass || 0); gl.uniform1i(u.uLand, land === 'snow' ? 1 : land === 'desert' ? 2 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); col = Tx.swayCol; sh = Tx.swayGeo; }
    const skip = L.rays && !L.slow; if (skip) { const pw = Math.ceil(w / 8), ph = Math.ceil(h / 8); S.size(Tx.peak, pw, ph, false); u = use(P.peak, B.peak, pw, ph, { uGeo: sh, uMineGeo: own ? Tx.mineGeo : S.none }); gl.uniform2f(u.uAt, x, y); gl.uniform3f(u.uMineAt, own ? Math.round(F.mx - MX) : 0, own ? Math.round(F.my - MY) : 0, own ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    // smoke, the thickest first, and feet coming down in the wet
    let npf = 0, nst = 0; if (L.puffs) { const P = o.fx.parts.filter(p => p.k === 'smoke' && p.s >= Look.PUFF && p.x > x - 20 && p.x < x + w + 20 && p.y - p.z > y - 20 && p.y - p.z < y + h + 20); if (P.length > 32) { P.sort((a, b) => b.s * b.life - a.s * a.life); P.length = 32; } for (const p of P) { const a = p.life / p.max, c = rgb(p.col); puffs.set([p.x, p.y - p.z, p.s * (0.75 + (1 - a) * 1.15), p.r || 0], npf * 4); puffC.set([c[0], c[1], c[2], 0.50 * Math.min(1, a * 1.7) * Math.min(1, (1 - a) * 3.2)], npf++ * 4); } }
    if (L.rings && wx.wet > 0.05) for (const p of Prints.list) { const k = (t - p.t) / 0.8; if (k > 0 && k < 1 && nst < 16) feetAt.set([p.x, p.y, k, p.big ? 1.4 : 0.9], nst++ * 4); }
    // light: the world, your fighter, what flies over them
    const light = (into, lw, lh, a, b, ax, ay, over) => {
      const u = use(P.light, into, lw, lh, { uCol: a, uGeo: b, uFeet: Tx.feet, uMineGeo: own ? Tx.mineGeo : S.none, uLow: Tx.low, uPeak: Tx.peak }); gl.uniform1f(u.uSkip, skip ? 1 : 0); gl.uniform1f(u.uFine, into === B.mine ? 1 : fine); gl.uniform1f(u.uSpread, L.spread || 0.05); gl.uniform1f(u.uFlame, L.flame || 3); gl.uniform1i(u.uFireRays, !over && into === B.world ? L.fires || 0 : 0); gl.uniform1i(u.uStand, !over && into === B.world ? L.stand || 0 : 0); gl.uniform1f(u.uLowK, lowOn && into === B.world ? 1 : 0); if (into === B.mine) gl.uniform4f(u.uSeen, 0, 0, MW, MH); else seen(u);
      const cast = !over && into === B.world ? L.rays || 0 : 0; gl.uniform1i(u.uRays, cast); gl.uniform1i(u.uCastSteps, L.far || 0); gl.uniform1i(u.uPrizes, over ? 0 : nl); gl.uniform4fv(u.uPrize, prizes); gl.uniform1i(u.uLand, land === 'snow' ? 1 : land === 'desert' ? 2 : 0); gl.uniform1f(u.uStride, L.stride || 1); gl.uniform1f(u.uFleck, L.fleck || 0); gl.uniform1f(u.uRich, L.rich || 0); gl.uniform1f(u.uRim, over ? 0 : (L.rim || 0) * (0.45 + 0.55 * clamp(hour, 0, 1))); gl.uniform1f(u.uAo, over ? 0 : L.ao || 0); gl.uniform3f(u.uMineAt, own ? Math.round(F.mx - MX) : 0, own ? Math.round(F.my - MY) : 0, own ? 1 : 0);
      gl.uniform2f(u.uAt, ax, ay); gl.uniform2f(u.uFeetAt, ex - MARGIN, ey - MARGIN); gl.uniform1f(u.uT, t); gl.uniform1f(u.uSoft, 0.5); gl.uniform1i(u.uN, lights.n); gl.uniform4fv(u.uPos, lights.pos); gl.uniform4fv(u.uLit, lights.col); gl.uniform1i(u.uSteps, L.fire); gl.uniform1i(u.uSunSteps, over ? 0 : L.sun); gl.uniform1i(u.uOver, over ? 1 : 0); gl.uniform1i(u.uSteps_, over ? 0 : nst); gl.uniform4fv(u.uStep, feetAt);
      gl.uniform3fv(u.uSky, H.sky); gl.uniform3fv(u.uSun, H.sun); const n = Math.hypot(...H.dir); gl.uniform3f(u.uSunDir, H.dir[0] / n, H.dir[1] / n, H.dir[2] / n); gl.uniform3f(u.uShade, H.shade * 0.94, H.shade, H.shade * 1.1); gl.uniform1f(u.uCloud, H.cloud); gl.uniform1f(u.uRain, wx.rain); gl.uniform1f(u.uWetK, L.wet ? wx.wet : 0); gl.uniform1f(u.uBolt, wx.bolt); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    light(B.world, fw, fh, col, sh, x, y, false);
    if (own) light(B.mine, MW, MH, Tx.mineCol, Tx.mineGeo, F.mx - MX, F.my - MY, false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.over); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); light(B.over, fw, fh, Tx.overIn, S.none, x, y, true);
    if (own) { u = use(P.put, B.shine, fw, fh, { uTex: Tx.mineGlow }); gl.uniform1f(u.uFine, fine); gl.uniform2i(u.uOff, Math.round(F.mx - MX - x), Math.round(F.my - MY - y)); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    // bits
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.bits); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    if (Bits.n) { gl.bindVertexArray(S.dao); gl.bindBuffer(gl.ARRAY_BUFFER, S.dots); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Bits.out, 0, Bits.n * 8); u = use(P.bits, B.bits, fw, fh, {}); gl.uniform1f(u.uFine, fine); gl.uniform2f(u.uAt, x, y); gl.uniform2f(u.uSize, w, h); gl.uniform3f(u.uAmb, H.sky[0] + H.sun[0] * 0.5, H.sky[1] + H.sun[1] * 0.5, H.sky[2] + H.sun[2] * 0.5); gl.drawArrays(gl.POINTS, 0, Bits.n); gl.bindVertexArray(S.vao); }
    gl.disable(gl.BLEND);
    // glow
    let from = Tx.glow; for (let i = 0; i < L.blur; i++) for (const [into, dst, sx, sy] of [[B.g1, Tx.g1, 1, 0], [B.g2, Tx.g2, 0, 1]]) { u = use(P.blur, into, gw, gh, { uTex: from }); const k = 1 + i * 1.4; gl.uniform2f(u.uStep, (sx * k) / gw, (sy * k) / gh); gl.drawArrays(gl.TRIANGLES, 0, 3); from = dst; }
    const beam = L.beam && land !== 'snow' ? clamp(1 - hour * 0.75, 0, 1) * (1 - grey) * L.beam * (land === 'desert' ? 0.35 : 0.85) : 0;   // (none over snow: on white they looked like shadows turned inside out)
    if (beam > 0.02) { S.size(Tx.beam, gw, gh, false); u = use(P.beam, B.beam, gw, gh, { uFeet: Tx.feet }); seen(u); gl.uniform2f(u.uAt, x, y); gl.uniform2f(u.uFeetAt, ex - MARGIN, ey - MARGIN); const n = Math.hypot(...H.dir); gl.uniform3f(u.uSunDir, H.dir[0] / n, H.dir[1] / n, H.dir[2] / n); gl.uniform1f(u.uT, t); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    const airK = L.air ? L.air * (0.05 + 0.11 * clamp(hour - 0.6, 0, 1.2) / 1.2 + 0.11 * wx.fog + 0.02 * wx.rain) * (land === 'snow' ? 0.55 : 1) : 0;      // (more of it in the dark, most in fog)
    if (airK > 0 && lights.n) { S.size(Tx.air, gw, gh, true); u = use(P.air, B.air, gw, gh, { uFeet: Tx.feet }); seen(u); gl.uniform2f(u.uAt, x, y); gl.uniform2f(u.uFeetAt, ex - MARGIN, ey - MARGIN); gl.uniform1f(u.uT, t); gl.uniform1i(u.uN, lights.n); gl.uniform1i(u.uAirSteps, L.airSteps || 8); gl.uniform4fv(u.uPos, lights.pos); gl.uniform4fv(u.uLit, lights.col); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    // the colours of the hour: the world, then your fighter
    const grade = (into, gw2, gh2, src, ox, oy, part) => {
      const u = use(P.grade, into, gw2, gh2, { uWorld: src, uOverT: Tx.over, uGlow: Tx.g2, uBits: Tx.bits, uBeam: Tx.beam, uGeo: sh, uAir: Tx.air }); gl.uniform1f(u.uAirK, lights.n ? airK : 0); gl.uniform1i(u.uPuffs, npf); gl.uniform4fv(u.uPuff, puffs); gl.uniform4fv(u.uPuffC, puffC); gl.uniform1f(u.uFine, fine); gl.uniform1i(u.uSmokes, nk); gl.uniform4fv(u.uSmoke, smokes); { const l = 0.30 * (H.sky[0] + H.sky[1] + H.sky[2]) / 3; gl.uniform3f(u.uSmokeCol, l + H.sky[0] * 0.24 + H.sun[0] * 0.14, l + H.sky[1] * 0.24 + H.sun[1] * 0.14, l + H.sky[2] * 0.24 + H.sun[2] * 0.14); } gl.uniform1f(u.uRain, wx.rain); gl.uniform1f(u.uFog, wx.fog); gl.uniform1f(u.uBeamK, beam); gl.uniform3fv(u.uBeamCol, H.sun); gl.uniform3f(u.uRainCol, H.sky[0] * 1.2 + wx.bolt * 0.4, H.sky[1] * 1.25 + wx.bolt * 0.45, H.sky[2] * 1.2 + wx.bolt * 0.5); gl.uniform2f(u.uAt, x, y); gl.uniform2f(u.uSize, w, h); seen(u); gl.uniform2i(u.uOff, ox, oy); gl.uniform1i(u.uPart, part); gl.uniform1f(u.uT, t);
      gl.uniform1f(u.uMist, H.mist); gl.uniform3fv(u.uMistCol, H.mistCol); gl.uniform1f(u.uGlowK, H.glow); gl.uniform3fv(u.uLift, H.lift); gl.uniform3fv(u.uGain, H.gain); gl.uniform1f(u.uContrast, H.contrast); gl.uniform1f(u.uSatur, H.satur); gl.uniform1f(u.uEdge, H.edge); gl.uniform2f(u.uRed, ...(X.red || [0, 0])); gl.uniform1f(u.uGrey, V.canvas.classList.contains('down') ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    grade(B.done, fw, fh, Tx.world, 0, 0, 0); if (own) grade(B.mineDone, MW, MH, Tx.mine, F.mx - MX - x, F.my - MY - y, 1);
    // and onto the screen
    u = use(P.show, null, dw, dh, { uWorld: Tx.done, uMine: Tx.mineDone, uUi: Tx.ui, uMyUi: Tx.myUi }); gl.uniform1f(u.uFine, fine);
    gl.uniform2f(u.uScreen, dw, dh); gl.uniform1f(u.uScale, V.scale); gl.uniform2f(u.uPut, (V.canvas.atX || 0) - R.l * V.scale, (V.canvas.atY || 0) - R.t * V.scale); gl.uniform2f(u.uPutMine, V.mine.atX || 0, V.mine.atY || 0); gl.uniform1f(u.uHave, own ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (q) { gl.endQuery(queries.ext.TIME_ELAPSED_EXT); queries.wait.push(q); }
    if (queries.wait.length && gl.getQueryParameter(queries.wait[0], gl.QUERY_RESULT_AVAILABLE)) { const r = queries.wait.shift(); if (!gl.getParameter(queries.ext.GPU_DISJOINT_EXT)) Gfx.gpuMs = gl.getQueryParameter(r, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(r); }
    F = null;
  };
  setTimeout(() => X.set(Gfx.level), 0);
  Gfx.view = X; if (typeof window !== 'undefined') window.HF_GFX = Gfx;
  return X;
};
