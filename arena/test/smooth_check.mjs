// Smooth movement: the frame pacing (pace.js) with made-up screens and phones, the breakdown's sums (perf.js), and the real
// page on a phone: walking, the world must move evenly, in real pixels, with your fighter standing still on the screen; and
// the fps counter opens its panel, with numbers in it.
//   node build.mjs && node test/smooth_check.mjs
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { newPace, pace } from '../src/client/pace.js';
import { addUp, verdict } from '../src/client/perf.js';
const HERE = dirname(fileURLToPath(import.meta.url)), sleep = ms => new Promise(r => setTimeout(r, ms));
let problems = 0;
const check = (ok, what) => { if (!ok) problems++; console.log(`${ok ? 'ok ' : 'BAD'} ${what}`); };

// ---- pacing: a screen of hz, and a phone that needs cost(t) ms to draw a frame ----
function run(hz, cost, secs, P = newPace(), t0 = 1000) {
  const T = 1000 / hz, drawn = []; let t = t0;
  while (t < t0 + secs * 1000) {
    const go = pace(P, t); if (go) drawn.push(t);
    const busy = go ? cost(t - t0) : 0.2;
    t += T * Math.max(1, Math.ceil(busy / T - 1e-6));           // the next screen refresh it's ready for
  }
  const late = drawn.filter(v => v > t - 5000), gaps = late.slice(1).map((v, i) => v - late[i]);
  return { P, t, fps: (1000 * gaps.length) / gaps.reduce((a, g) => a + g, 0), spread: Math.max(...gaps) - Math.min(...gaps), n: drawn.length };
}
let k = 0; const mixed = () => (k++ % 2 ? 6 : 11), quick = () => 4;
let r = run(120, quick, 10); check(!r.P.half && Math.round(r.fps) === 120, `120 Hz, a quick phone: ${r.fps.toFixed(0)} fps`);
r = run(120, mixed, 10); check(r.P.half && Math.abs(r.fps - 60) < 1 && r.spread < 1, `120 Hz, some frames missed: an even ${r.fps.toFixed(0)} fps (gaps within ${r.spread.toFixed(1)} ms)`);
const w1 = r.P.wait; r = run(120, mixed, 25, r.P, r.t); check(r.P.wait === w1 * 2, `still missing when tried again: the next try waits ${r.P.wait / 1000} s`);
r = run(120, quick, 70, r.P, r.t); check(!r.P.half, 'the phone recovers: full speed again');
r = run(60, quick, 10, run(120, mixed, 10).P, 11100); check(!r.P.half && Math.round(r.fps) === 60, `battery saver, 120 down to 60 Hz: ${r.fps.toFixed(0)} fps, not 30`);
for (const hz of [60, 90]) { r = run(hz, () => (k++ % 2 ? 6 : 20), 20); check(!r.P.half, `${hz} Hz, missing a lot: never halved (${r.fps.toFixed(0)} fps)`); }
r = run(120, () => (k++ % 25 ? 6 : 11), 20); check(!r.P.half, `120 Hz, 1 frame in 25 missed: left at full speed (${r.fps.toFixed(0)} fps)`);
// ---- the breakdown's sums ----
const rec = (gap, o = {}) => ({ gap, want: 16.7, draw: 3, hud: 1, net: 0.5, other: 1, browser: 2, ...o }), X = { soft: false, half: false, top: 60, ping: 40, behind: 70 };
const say = (recs, x = {}) => verdict(addUp(recs), { ...X, ...x });
check(say(Array(60).fill(rec(16.7))) === 'Smooth.', 'even frames: "Smooth."');
check(/processor.*drawing/.test(say([...Array(40).fill(rec(16.7)), ...Array(10).fill(rec(33.4, { draw: 20 }))])), 'slow frames full of drawing: the processor, drawing');
check(/graphics chip/.test(say([...Array(40).fill(rec(16.7)), ...Array(10).fill(rec(33.4))])), 'late frames with time to spare: the graphics chip');
check(/connection/.test(say(Array(60).fill(rec(16.7)), { ping: 300 })), 'a 300 ms ping: the connection');

// ---- the real page ----
const { chromium, devices } = createRequire(import.meta.url)('playwright');
mkdirSync(join(HERE, 'shots'), { recursive: true });
const b = await chromium.launch(), ctx = await b.newContext({ ...devices['Pixel 7 landscape'] }), p = await ctx.newPage();
p.on('pageerror', e => check(false, 'an error: ' + e.message));
await p.goto(pathToFileURL(join(HERE, '..', 'public', 'index.html')).href); await sleep(1000);
for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await p.tap('#startScreen'); await sleep(700); }
await p.evaluate(() => document.querySelector('#playBtn').click());
await p.waitForFunction(() => window.ARENA.state === 'play');
await p.evaluate(() => { window.ARENA.m.countdown = 0.1; }); await p.waitForFunction(() => window.ARENA.m.phase === 'live');
const walk = await p.evaluate(async () => {
  // an open field, nobody about: a long straight walk with nothing in the way
  const G = window.ARENA, m = G.m, V = G.view, me = G.me; m.map.tiles.fill(m.map.tiles[Math.floor(me.y / 16) * m.map.n + Math.floor(me.x / 16)]); m.map.solid && m.map.solid.fill(0);
  if (m.map.prop) m.map.prop.fill(0); m.chests.length = 0;      // (chests too: on about one map in three the walk ran into one, and "failed")
  for (const f of m.fighters) if (f !== me) { f.x = f.px = 40; f.y = f.py = 40; }
  me.x = me.px = 300; me.y = me.py = 500; me.hp = me.maxHp = 9999;
  const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true })), rows = [];
  key('keydown', 'KeyD'); key('keydown', 'KeyS');
  await new Promise(done => { const t0 = G.last; const go = () => { if (G.last - t0 > 1.2) rows.push([V.canvas.atX + Math.floor(G.cam.x) * -V.scale, V.canvas.atY + Math.floor(G.cam.y) * -V.scale, V.mine.atX, V.mine.atY, G.last]); if (G.last - t0 < 3.6) requestAnimationFrame(go);   // (by the clock: screens differ)
       else done(); }; requestAnimationFrame(go); });
  key('keyup', 'KeyD'); key('keyup', 'KeyS');
  return { rows, scale: V.scale, mine: !V.mine.hidden, css: [V.canvas, V.mine].map(c => { const r = c.getBoundingClientRect(); return [r.left * V.dpr, r.top * V.dpr]; }), at: [[V.canvas.atX, V.canvas.atY], [V.mine.atX, V.mine.atY]] };
});
check(walk.mine, 'your fighter has a canvas of its own');
check(walk.css.every((c, i) => c.every((v, j) => Math.abs(v - walk.at[i][j]) < 0.05)), 'both canvases sit on whole real pixels');
for (const [i, name] of [[0, 'across'], [1, 'down']]) {
  // each frame's step in real pixels, against how far that frame's time should take it
  const R = walk.rows, d = R.slice(1).map((r, j) => ({ step: R[j][i] - r[i], ms: (r[4] - R[j][4]) * 1000 })).filter(s => s.ms > 0), speed = d.reduce((a, s) => a + s.step, 0) / d.reduce((a, s) => a + s.ms, 0);
  const wrong = Math.max(...d.map(s => Math.abs(s.step - s.ms * speed))), still = Math.max(...R.map(r => r[2 + i])) - Math.min(...R.map(r => r[2 + i]));
  check(speed > 0.1 && wrong <= 1.01, `walking ${name}: ${(speed * 1000 / 60).toFixed(2)} real pixels a 60th of a second, never more than ${wrong.toFixed(2)} off (${walk.scale} to a picture pixel)`);
  check(still <= 1, `your fighter stays put on the screen while walking ${name}: within ${still} real pixel(s)`);
}
await p.screenshot({ path: join(HERE, 'shots', 'smooth-walk.png') });
await p.tap('#perf'); await sleep(2500);
const box = await p.evaluate(() => ({ open: !document.getElementById('perfBox').hidden, text: document.getElementById('perfBox').innerText, draw: window.ARENA.perf.recs.reduce((a, r) => a + r.draw, 0), browser: window.ARENA.perf.recs.filter(r => r.browser > 0).length, n: window.ARENA.perf.recs.length }));
await p.screenshot({ path: join(HERE, 'shots', 'smooth-panel.png') });
check(box.open && /Drawing/.test(box.text) && /All of it/.test(box.text) && box.draw > 0 && box.browser > box.n * 0.8, 'a tap on the counter opens the breakdown, with numbers in it');
console.log(box.text.replace(/\n+/g, ' | '));
await p.tap('#perfCopy'); await sleep(200); check(/Cop/.test(await p.innerText('#perfCopy')), `Copy: "${await p.innerText('#perfCopy')}"`);
await p.tap('#perfX'); await sleep(100); check(!(await p.isVisible('#perfBox')) && !(await p.evaluate(() => window.ARENA.perf.on)), 'closed: it stops measuring');
await b.close();
console.log(problems ? `${problems} problem(s)` : 'All good');
process.exit(problems ? 1 : 0);
