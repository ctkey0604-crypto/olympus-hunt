// What a slow frame is made of, the browser's own work too (styles, layout, painting, layers, garbage), on a cheap Chromebook's screen.
//   node tools/frame_trace.mjs [page or address] [--secs 25] [--after 6] [--slow 6]
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), opt = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : +process.argv.splice(i, 2)[1]; };
const secs = opt('secs', 25), after = opt('after', 6), slow = opt('slow', 6), file = process.argv[2] || 'public/index.html', sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1366, height: 681 } }), p = await c.newPage(); p.on('pageerror', e => console.log('ERROR', e.message));
await p.addInitScript(() => localStorage.setItem('arena.guide', 'done')); await p.goto(/^http/.test(file) ? file : pathToFileURL(file).href); await sleep(900);
for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 800 }).catch(() => {}); await sleep(500); }
await sleep(1500); await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play', null, { timeout: 30000 });
const d = await c.newCDPSession(p); await d.send('Emulation.setCPUThrottlingRate', { rate: slow }); await sleep(after * 1000);
await p.evaluate(() => { const K = ['KeyD', 'KeyS', 'KeyA', 'KeyW'], ev = (y, c) => dispatchEvent(new KeyboardEvent(y, { code: c, key: c[3].toLowerCase(), bubbles: true })); let i = 0; setInterval(() => { ev('keyup', K[(i + 3) % 4]); ev('keydown', K[i % 4]); i++; }, 1700); });
const E = []; d.on('Tracing.dataCollected', m => E.push(...m.value)); await d.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'blink'], excludedCategories: ['*'] } });
await sleep(secs * 1000); const done = new Promise(r => d.on('Tracing.tracingComplete', r)); await d.send('Tracing.end'); await done;
const fires = E.filter(e => e.name === 'FireAnimationFrame' && e.ph === 'X').sort((a, b) => a.ts - b.ts), tid = fires[0].tid, pid = fires[0].pid, X = E.filter(e => e.ph === 'X' && e.pid === pid && e.tid === tid && e.dur > 50).sort((a, b) => a.ts - b.ts || b.dur - a.dur);
const stack = []; for (const e of X) { e.self = e.dur; while (stack.length && stack.at(-1).ts + stack.at(-1).dur <= e.ts) stack.pop(); if (stack.length) stack.at(-1).self -= e.dur; stack.push(e); }
const gaps = fires.slice(1).map((e, i) => ({ a: fires[i].ts, b: e.ts, g: (e.ts - fires[i].ts) / 1000 })), sum = L => { const o = {}; for (const { a, b } of L) for (const e of X) if (e.ts >= a && e.ts < b) o[e.name] = (o[e.name] || 0) + e.self / 1000; return Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / L.length).toFixed(2)}`).join(' · '); };
const long = gaps.filter(g => g.g > 25), s = gaps.map(g => g.g).sort((x, y) => x - y);
console.log(`${gaps.length} frames in ${secs} s; median ${s[s.length >> 1].toFixed(1)} ms, 95% ${s[Math.floor(s.length * 0.95)].toFixed(1)}, 99% ${s[Math.floor(s.length * 0.99)].toFixed(1)}; over 25 ms: ${long.length}`);
console.log('every frame, ms by itself:', sum(gaps)); if (long.length) console.log('the long ones:', sum(long));
const oth = {}; for (const e of E) if (e.ph === 'X' && !(e.pid === pid && e.tid === tid)) oth[e.name] = (oth[e.name] || 0) + e.dur / 1000; console.log('other threads:', Object.entries(oth).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => `${k} ${(v / gaps.length).toFixed(2)}`).join(' · '));
await b.close();
