// What src/desktop/gfx.js asks of a browser's WebGL 2, done with DirectX. Only what it uses, the way it uses it.
import { fromWeb } from './compile.js';
import { FORMAT } from './chip.js';

const N = { VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, LINK_STATUS: 3, ACTIVE_UNIFORMS: 4, TEXTURE_2D: 5, TEXTURE_MIN_FILTER: 6, TEXTURE_MAG_FILTER: 7, TEXTURE_WRAP_S: 8, TEXTURE_WRAP_T: 9, CLAMP_TO_EDGE: 10, LINEAR: 11, NEAREST: 12, RGBA16F: 13, RGBA8: 14, RGBA: 15, HALF_FLOAT: 16, UNSIGNED_BYTE: 17, FRAMEBUFFER: 18, ARRAY_BUFFER: 19, STATIC_DRAW: 20, DYNAMIC_DRAW: 21, FLOAT: 22, BLEND: 23, DEPTH_TEST: 24, CULL_FACE: 25, ONE: 26, ONE_MINUS_SRC_ALPHA: 27, COLOR: 28, TRIANGLES: 29, POINTS: 30, UNPACK_PREMULTIPLY_ALPHA_WEBGL: 31, QUERY_RESULT: 32, QUERY_RESULT_AVAILABLE: 33, COMPILE_STATUS: 34, TEXTURE0: 100, COLOR_ATTACHMENT0: 200 };

export function makeGL(C, canvas) {
  const gl = { ...N, canvas }; let bound = null, unit = 0, P = null, F = null, blend = false, vao = null, buf = null, vw = 1, vh = 1, dirty = true; const units = [];
  const own = C.texture(1, 1, { target: true }); gl.own = own; const fit = () => C.size(own, canvas.width, canvas.height);
  gl.getExtension = n => (/color_buffer/.test(n) ? {} : n === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 'name' } : null); gl.getParameter = k => (k === 'name' ? C.name : 0); gl.isContextLost = () => false; gl.pixelStorei = gl.texParameteriNone = () => {};
  gl.createShader = kind => ({ kind, src: '' }); gl.shaderSource = (s, t) => { s.src = t; }; gl.compileShader = () => {}; gl.createProgram = () => ({ parts: [] }); gl.attachShader = (p, s) => p.parts.push(s); gl.bindAttribLocation = () => {};
  gl.linkProgram = p => { try { const [v, f] = p.parts, W = fromWeb(v.src, f.src); Object.assign(p, W); const el = W.V.ins.map((x, i) => { const n = x.loc === null ? i : x.loc; return [n, { float2: 16, float3: 6, float4: 2 }[x.type], 0, 0, W.V.points]; }); let off = 0; for (const e of el) { e[3] = off; off += e[1] === 16 ? 8 : e[1] === 6 ? 12 : 16; } p.run = C.program(W.vs, W.ps, el);
    p.mem = [W.V, W.F].map(x => { const m = new ArrayBuffer(x.bytes); return { m, f: new Float32Array(m), i: new Int32Array(m), b: C.buffer(x.bytes, 4), x }; }); p.where = new Map(); [W.V, W.F].forEach((x, k) => x.uniforms.forEach(u => { if (!p.where.has(u.name)) p.where.set(u.name, []); p.where.get(u.name).push({ s: p.mem[k], at: u.at / 4, n: u.n }); })); W.F.textures.forEach((t, i) => p.where.set(t, { tex: i })); p.names = [...p.where.keys()]; p.slots = W.F.textures.map(() => 0); p.ok = true; } catch (e) { p.ok = false; p.why = e.message; } };
  gl.getProgramParameter = (p, k) => (k === N.LINK_STATUS ? p.ok : p.names.length); gl.getShaderInfoLog = () => ''; gl.getProgramInfoLog = p => p.why; gl.getActiveUniform = (p, i) => ({ name: p.names[i] }); gl.getUniformLocation = (p, n) => p.where.get(n) || null;
  gl.createTexture = () => ({ t: null, smooth: false }); gl.activeTexture = n => { unit = n - N.TEXTURE0; }; gl.bindTexture = (_, t) => { bound = t; units[unit] = t; }; gl.texParameteri = (_, k, v) => { if (k === N.TEXTURE_MIN_FILTER) bound.smooth = v === N.LINEAR; };
  const give = (t, w, h, format) => { if (!t.t || t.t.format !== format) { if (t.t) C.free(t.t); t.t = C.texture(w, h, { format, target: true, smooth: t.smooth }); } else C.size(t.t, w, h); };
  gl.texImage2D = (...a) => { if (a.length === 6) { const src = a[5]; give(bound, src.width, src.height, FORMAT.rgba8); C.write(bound.t, src.pixels()); } else give(bound, a[3], a[4], a[2] === N.RGBA16F ? FORMAT.rgba16f : FORMAT.rgba8); };
  gl.texSubImage2D = (...a) => C.write(bound.t, a[6].pixels());
  gl.createFramebuffer = () => ({ list: [] }); gl.bindFramebuffer = (_, f) => { F = f; }; gl.framebufferTexture2D = (_, at, __, t) => { F.list[at - N.COLOR_ATTACHMENT0] = t; }; gl.drawBuffers = () => {}; gl.viewport = (x, y, w, h) => { vw = w; vh = h; };
  gl.createBuffer = () => ({ b: null }); gl.bindBuffer = (_, b) => { buf = b; if (vao) vao.buf = b; }; gl.bufferData = (_, d) => { const n = typeof d === 'number' ? d : d.byteLength; buf.b = C.buffer(n, 1); if (typeof d !== 'number' && d.some(Boolean)) C.fill(buf.b, d); }; gl.bufferSubData = (_, off, d, from, len) => { const n = len * d.BYTES_PER_ELEMENT; if (n) C.fill(buf.b, d, n); };
  gl.createVertexArray = () => ({ buf: null, each: 0 }); gl.bindVertexArray = v => { vao = v; }; gl.enableVertexAttribArray = () => {}; gl.vertexAttribPointer = (i, n, t, norm, stride) => { vao.each = stride || n * 4; };
  gl.enable = k => { if (k === N.BLEND) blend = true; }; gl.disable = k => { if (k === N.BLEND) blend = false; }; gl.blendFunc = () => {};
  gl.useProgram = p => { P = p; };
  const set = (u, n, a) => { if (!u) return; if (u.tex !== undefined) { P.slots[u.tex] = a[0]; return; } for (const { s, at } of u) for (let i = 0; i < n; i++) s[a.int ? 'i' : 'f'][at + i] = a[i]; };
  for (const n of [1, 2, 3, 4]) { gl[`uniform${n}f`] = (u, ...a) => set(u, n, a); gl[`uniform${n}i`] = (u, ...a) => { a.int = true; set(u, n, a); }; gl[`uniform${n}fv`] = (u, a) => { if (!u) return; for (const w of u) for (let i = 0; i < a.length; i++) w.s.f[w.at + ((i / n) | 0) * 4 + (i % n)] = a[i]; }; }
  const aim = () => { const list = F ? F.list.map(t => t.t) : (fit(), [own]), w = F ? list[0].w : own.w, h = F ? list[0].h : own.h; C.onto(list, vw || w, vh || h); return F ? 0 : h; };
  gl.clearBufferfv = (_, i, c) => { const t = F ? F.list[i].t : (fit(), own); C.clear(t, ...c); };
  gl.drawArrays = (kind, from, n) => { const tall = aim(); for (const s of P.mem) { s.f[s.x.flipAt / 4] = tall; s.f[s.x.flipAt / 4 + 2] = 1 / vw; s.f[s.x.flipAt / 4 + 3] = 1 / vh; C.fill(s.b, s.f); }
    C.use(P.run, P.mem[1].b, P.slots.map(u => units[u] && units[u].t), blend, kind === N.POINTS ? 5 : 4); C.verts(P.mem[0].b); C.corners(vao.buf.b, vao.each); if (kind === N.POINTS) C.draw(4, n); else C.draw(n); };
  gl.createQuery = () => null; gl.beginQuery = gl.endQuery = gl.deleteQuery = () => {}; gl.getQueryParameter = () => false;
  return gl;
}
