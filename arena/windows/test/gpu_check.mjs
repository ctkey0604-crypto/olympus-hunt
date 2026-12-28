// What the Windows game's graphics chip can do, asked inside the real app: which chip, whether WebGL 2 and WebGPU are there,
// and how long a frame takes when the game's own picture is handed to it and gone over by a number of full-screen passes
// (light, glow and such) at the window's size. Needs the local server (crossplay_check.mjs says how).
//   node windows/test/gpu_check.mjs [http://127.0.0.1:8789/hearthenfell/]
import { openApp, sleep, errors } from './app.mjs';
const site = process.argv[2] || 'http://127.0.0.1:8789/hearthenfell/';
const PROBE = `(async () => {
  const src = document.getElementById('game'), W = Math.round(innerWidth * devicePixelRatio), H = Math.round(innerHeight * devicePixelRatio);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const gl = c.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
  const out = { window: W + 'x' + H, picture: src && src.width + 'x' + src.height, webgl2: !!gl, webgpu: false, passes: {} };
  try { out.webgpu = !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch (e) { /* none */ }
  if (!gl) return JSON.stringify(out);
  const d = gl.getExtension('WEBGL_debug_renderer_info'); out.chip = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); out.float = !!gl.getExtension('EXT_color_buffer_float');
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\\nout vec2 u; void main(){ u = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(u * 2. - 1., 0, 1); }'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, '#version 300 es\\nprecision highp float; in vec2 u; uniform sampler2D t; out vec4 o; void main(){ vec4 s = vec4(0); for (int i = -4; i <= 4; i++) s += texture(t, u + vec2(float(i) * .001, float(i) * .0007)); o = s / 9.; }'));   // (nine looks a pixel: what a blur or a light pass costs)
  gl.linkProgram(pr); gl.useProgram(pr); const tex = (w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); return t; };
  const game = tex(), pair = [0, 1].map(() => { const t = tex(W, H), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; }), one = new Uint8Array(4);
  gl.viewport(0, 0, W, H);
  for (const n of [1, 5, 10, 20]) {
    const t = [];
    for (let k = 0; k < 40; k++) {
      const a = performance.now(); gl.bindTexture(gl.TEXTURE_2D, game); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      for (let i = 0; i < n; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, pair[i & 1].f); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, pair[i & 1].t); }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); t.push(performance.now() - a);                             // (reading one pixel waits for all of it)
    }
    t.sort((x, y) => x - y); out.passes[n] = { usual: +t[20].toFixed(2), slow: +t[37].toFixed(2) };
  }
  return JSON.stringify(out);
})()`;
let app, bad = 0;
try {
  app = await openApp({ site, name: 'gpu', port: 9342 }); await app.until('!!window.ARENA && ARENA.net.ok === true', 15000); await app.start();
  await app.js("document.getElementById('playBtn').click()"); await app.until("ARENA.state === 'play' && !!ARENA.me", 30000); await sleep(5000);
  const r = JSON.parse(await app.js(PROBE)); console.log(`chip      ${r.chip}\nWebGL 2   ${r.webgl2}   WebGPU ${r.webgpu}   float targets ${r.float}\nwindow    ${r.window}, the game's picture ${r.picture}`);
  for (const [n, t] of Object.entries(r.passes)) console.log(`${n.padStart(2)} full-screen passes: ${t.usual} ms a frame, ${t.slow} ms at worst (a frame at 60 a second has 16.7 ms)`);
  if (!r.webgl2) bad = 1;
} catch (e) { console.log('BAD  stopped: ' + e.message); bad = 1; }
if (app) await app.quit(); console.log('page errors', errors.length, errors.slice(0, 3)); process.exit(bad || errors.length ? 1 : 0);
