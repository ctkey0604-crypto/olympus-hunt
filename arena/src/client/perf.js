// WHERE THE TIME GOES. Tap the frames-a-second counter: a small panel with what each frame spends on what, the slowest and
// uneven ones, the connection, the phone and its graphics chip, and one plain line on what's holding it back. Copy puts all
// of it on the clipboard. While it's shut, nothing is measured.

// ...?draw=cpu in the address: the game's pictures are drawn by the processor instead of the graphics chip. For finding out, on a
// real device, which one is quicker there (tap the frames counter: it says which is on). Before the first canvas is made.
export const CPU_DRAW = typeof location !== 'undefined' && /[?&]draw=cpu\b/.test(location.search);
if (CPU_DRAW) { const P = HTMLCanvasElement.prototype, get = P.getContext; P.getContext = function (k, o) { return get.call(this, k, k === '2d' ? Object.assign({ willReadFrequently: true }, o) : o); }; }
const $ = id => document.getElementById(id);
export const Perf = { on: false, now: null, recs: [], net: 0, info: null };
const SPAN = 5000;                                       // what the panel looks back over (ms)

// Timing a piece of work: const t = clock(); ...; took('draw', t);   kinds: draw, hud, net; the rest of a frame's script is "other"
export const clock = () => (Perf.on ? performance.now() : 0);
export function took(kind, t) { if (Perf.on && t && Perf.now) Perf.now[kind] += performance.now() - t; }
export function tookMessage(t) { if (Perf.on && t) Perf.net += performance.now() - t; }   // (messages come between frames)

// A frame's record runs from its start to the next one's, so a slow one holds what made it slow.
export function frameStart(ts) {
  if (!Perf.on) return;
  const p = Perf.now;
  if (p) { p.gap = ts - p.ts; p.net += Perf.net; if (p.gap < 1000) Perf.recs.push(p); }
  Perf.net = 0;
  while (Perf.recs.length && ts - Perf.recs[0].ts > SPAN) Perf.recs.shift();
  Perf.now = { ts, t0: performance.now(), gap: 0, draw: 0, hud: 0, net: 0, other: 0, browser: 0, want: 0 };
}
// The browser's own part (styles, layout, handing the picture over) comes straight after ours: a message sent now is only
// answered once that's done.
let chan = null;
export function frameEnd(want) {
  const p = Perf.now; if (!Perf.on || !p) return;
  const t = performance.now();
  p.want = want; p.other = Math.max(0, t - p.t0 - p.draw - p.hud - p.net);
  if (!chan) { chan = new MessageChannel(); chan.port1.onmessage = e => { const [q, at] = chan.wait.shift() || []; if (q) q.browser = performance.now() - at; }; chan.wait = []; }
  chan.wait.push([p, t]); chan.port2.postMessage(0);
}

const PARTS = [['draw', 'Drawing'], ['hud', 'Buttons and bars'], ['net', 'Connection'], ['other', 'Rest of the game'], ['browser', 'The browser']];
// Adds the frames up. (No page needed: test/smooth_check.mjs)
export function addUp(recs) {
  const n = recs.length || 1, sum = f => recs.reduce((a, r) => a + f(r), 0), work = r => r.draw + r.hud + r.net + r.other + r.browser;
  const late = recs.filter(r => r.gap > r.want * 1.5), avg = {};
  for (const [k] of PARTS) avg[k] = sum(r => r[k]) / n;
  const busy = late.filter(r => work(r) > r.want * 0.8), most = {};
  for (const [k] of PARTS) most[k] = busy.reduce((a, r) => a + r[k], 0);
  return { n, fps: (1000 * n) / (sum(r => r.gap) || 1), slowest: Math.max(0, ...recs.map(r => r.gap)), late: late.length / n, busy: busy.length / (late.length || 1), avg, all: sum(work) / n,
    most: PARTS.slice().sort((a, b) => most[b[0]] - most[a[0]])[0][1] };
}
// One plain line: what's holding it back. s: addUp's; x: { soft (no graphics acceleration), half, top (the screen's Hz), ping, behind }
export function verdict(s, x) {
  const net = x.ping > 150 ? ` The connection is slow, though (${x.ping} ms).` : x.behind > 150 ? ' The connection is uneven, though: other players show late.' : '';
  if (s.late < 0.03) return (x.half ? `Smooth. A steady ${Math.round(x.top / 2)}, since this device kept missing at ${x.top}.` : 'Smooth.') + net;
  if (x.soft) return 'This browser isn’t using the graphics chip. Turn on graphics acceleration in its settings.' + net;
  if (s.busy > 0.5) return `The processor can’t keep up. The most time goes on: ${s.most.toLowerCase()}.` + net;
  return 'Frames are late though the processor has time to spare: most likely the graphics chip, or the device slowing down because it’s hot.' + net;
}

function graphics() {
  try {
    const gl = document.createElement('canvas').getContext('webgl'); if (!gl) return 'none';
    const e = gl.getExtension('WEBGL_debug_renderer_info'), r = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), l = gl.getExtension('WEBGL_lose_context');
    if (l) l.loseContext();
    return r.replace(/^ANGLE \((.*)\)$/, '$1');
  } catch (e) { return 'unknown'; }
}
async function look() {
  const ua = navigator.userAgent, I = Perf.info = { chip: graphics(), phone: (/\(([^)]*)\)/.exec(ua) || ['', 'unknown'])[1], browser: (/(Firefox|SamsungBrowser|Edg|Chrome|Version)\/[\d.]+/.exec(ua) || ['unknown'])[0] };
  I.soft = /swiftshader|llvmpipe|software|basic render|^none$/i.test(I.chip);
  try { const h = await navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion']); I.phone = [h.model, h.platform, h.platformVersion].filter(Boolean).join(' '); } catch (e) { /* not in this browser */ }
  I.phone += ` · ${navigator.hardwareConcurrency || '?'} cores${navigator.deviceMemory ? ` · ${navigator.deviceMemory} GB` : ''}`;
}
let text = '';
// Writes the panel (twice a second, while it's open). o: { pace, view, online, ping, behind, version }
export function showPerf(o) {
  const box = $('perfBox'), I = Perf.info || {}, P = o.pace, hz = p => Math.round(1000 / p);
  if (!Perf.on || Perf.recs.length < 10) return;
  const s = addUp(Perf.recs), f = v => v.toFixed(1), V = o.view, want = P.period * (P.half ? 2 : 1);
  const rows = [
    ['Frames', `${Math.round(s.fps)} a second · screen ${hz(P.period)} Hz${P.half ? ', every second one drawn' : ''}`],
    ['Slowest', `${Math.round(s.slowest)} ms · late: ${Math.round(s.late * 100)}%`],
    ...PARTS.map(([k, name]) => [name, f(s.avg[k]) + ' ms']),
    ['All of it', `${f(s.all)} of ${f(want)} ms a frame`],
    ...(o.online ? [['Ping', `${o.ping || '…'} ms · others shown ${Math.round(o.behind)} ms late`]] : []),
    ['Device', I.phone || '…'], ['Graphics', I.chip || '…'],
    ['Picture', `${CPU_DRAW ? 'drawn by the processor · ' : ''}${V.w}×${V.h}, ${V.scale} times bigger · screen ${Math.round(innerWidth * V.dpr)}×${Math.round(innerHeight * V.dpr)}`],
  ];
  const line = verdict(s, { soft: I.soft, half: P.half, top: hz(P.period), ping: o.online ? o.ping : 0, behind: o.online ? o.behind : 0 });
  text = [`Hearthenfell ${o.version}, the last ${SPAN / 1000} seconds`, ...rows.map(r => r.join(': ')), 'Browser: ' + (I.browser || '?'), line].join('\n');
  const list = box.querySelector('dl');
  while (list.children.length > rows.length * 2) list.lastChild.remove();
  rows.forEach((r, i) => r.forEach((v, j) => { let el = list.children[i * 2 + j]; if (!el) el = list.appendChild(document.createElement(j ? 'dd' : 'dt')); el.className = i >= rows.length - 3 ? 'device' : ''; if (el.textContent !== v) el.textContent = v; }));
  const p = box.querySelector('p'); if (p.textContent !== line) p.textContent = line;
}
export function openPerf(on) {
  Perf.on = on; Perf.recs = []; Perf.now = null; Perf.net = 0; $('perfBox').hidden = !on;
  if (on && !Perf.info) look();
}
async function copyIt() {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {                    // (an older browser, or not allowed: the old way)
    const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;left:0;top:0;opacity:0'; document.body.appendChild(a); a.select();
    try { ok = document.execCommand('copy'); } catch (err) { /* no */ } a.remove();
  }
  const b = $('perfCopy'); b.textContent = ok ? 'Copied' : 'Couldn’t copy'; setTimeout(() => { b.textContent = 'Copy'; }, 1500);
}
export function initPerf() {
  $('perf').addEventListener('click', () => { openPerf(!Perf.on); $('perf').blur(); });
  $('perfX').addEventListener('click', () => { openPerf(false); $('perfX').blur(); });
  $('perfCopy').addEventListener('click', () => { copyIt(); $('perfCopy').blur(); });
}
