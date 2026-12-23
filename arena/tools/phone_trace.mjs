// What a phone's main thread does in a match, from Chrome's own trace: script, style, layout, paint and commit (a script
// profile misses all but the first). Plays a real online match, walking about.
//   node tools/phone_trace.mjs [slowdown 4] [seconds 10] [url https://olympushunt.com/hearthenfell/]
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rate = +(process.argv[2] || 4), secs = +(process.argv[3] || 10), url = process.argv[4] || 'https://olympushunt.com/hearthenfell/';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ ...devices['Pixel 7 landscape'] }), p = await ctx.newPage();
p.on('pageerror', e => console.log('ERROR', e.message));
await p.goto(url); await sleep(2000);
for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await p.tap('#startScreen'); await sleep(800); }
await p.evaluate(() => document.querySelector('#playBtn').click());
await p.waitForFunction(() => window.ARENA.state === 'play' && window.ARENA.m.phase === 'live', null, { timeout: 60000 });
await p.evaluate(() => { let a = 0; const K = ['KeyW', 'KeyD', 'KeyS', 'KeyA'], ev = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, key: c.slice(3).toLowerCase(), bubbles: true })); setInterval(() => { for (const c of K) ev('keyup', c); ev('keydown', K[a++ % 4]); }, 1500); });
const cdp = await ctx.newCDPSession(p), ev = [];
await cdp.send('Emulation.setCPUThrottlingRate', { rate });
await sleep(1500);
cdp.on('Tracing.dataCollected', d => ev.push(...d.value));
await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'toplevel'] } });
const ft = (await p.evaluate(s => new Promise(done => { const t = []; let l = 0; const t0 = performance.now(); const go = n => { if (l) t.push(n - l); l = n; if (n - t0 < s * 1000) requestAnimationFrame(go); else done(t); }; requestAnimationFrame(go); }), secs)).sort((x, y) => x - y);
const done = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done;
const main = ev.find(e => e.name === 'thread_name' && e.args.name === 'CrRendererMain'), by = {}, stack = [];
for (const e of ev.filter(e => e.ph === 'X' && e.dur && e.pid === main.pid && e.tid === main.tid).sort((x, y) => x.ts - y.ts || y.dur - x.dur)) {   // (each kind's own time: what's inside it taken off)
  while (stack.length && stack[stack.length - 1].end <= e.ts) stack.pop();
  if (stack.length) by[stack[stack.length - 1].name] -= e.dur;
  by[e.name] = (by[e.name] || 0) + e.dur; stack.push({ end: e.ts + e.dur, name: e.name });
}
const n = ft.length, sum = ft.reduce((s, v) => s + v, 0);
console.log(`online ${await p.evaluate(() => !!window.ARENA.online)}, processor slowed ${rate}x: ${(1000 * n / sum).toFixed(1)} fps, 95th percentile ${ft[Math.floor(n * 0.95)].toFixed(0)} ms, worst ${ft[n - 1].toFixed(0)} ms, over 34 ms: ${ft.filter(v => v > 34).length} of ${n}`);
console.log('ms a frame:', Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([k, v]) => `${k} ${(v / 1000 / n).toFixed(2)}`).join(' · '));
await b.close();
