// Six minutes of a match in the real page, run as fast as it goes, on two maps:  node test/long_check.mjs [a page's file]
//   everything that happens in a long match (mills mending, Golems, raids, Hearths out, coming back) goes through the page's own code, and no frame
//   may fail. (0.14.0 to 0.16.1: every time a mill mended something the frame was lost, and no check played on for long enough to meet it.)
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const { chromium, devices } = createRequire(import.meta.url)('playwright'), file = process.argv[2] ? pathToFileURL(process.argv[2]).href : new URL('../public/index.html', import.meta.url).href;
let bad = 0; const ok = (v, what) => { console.log(v ? 'ok  ' : 'FAIL', what); if (!v) bad++; }, sleep = ms => new Promise(r => setTimeout(r, ms)), SECS = 360, b = await chromium.launch();
await Promise.all([['laptop', { viewport: { width: 1000, height: 600 } }, 0.3], ['phone', { ...devices['Pixel 7 landscape'], deviceScaleFactor: 1 }, 0.32]].map(async ([name, dev, seed]) => {
  const p = await (await b.newContext(dev)).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', c => { if (c.type() === 'error') errs.push(c.text().slice(0, 300)); });
  await p.addInitScript(seed => {                          // (every frame a tenth of a second after the last, one straight after the other, once window.fast is set)
    localStorage.setItem('arena.guide', 'done'); const R = window.requestAnimationFrame.bind(window), C = new MessageChannel(), Q = []; let ts = 0, s = seed * 1e6 | 0;
    C.port1.onmessage = () => { ts += 100; for (const f of Q.splice(0)) f(ts); };
    window.requestAnimationFrame = f => { if (!window.fast) return R(t => { ts = t; f(t); }); Q.push(f); C.port2.postMessage(0); return 1; };
    Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }, seed);
  await p.goto(file); await sleep(800); for (let i = 0; i < 25 && await p.isVisible('#startScreen'); i++) { await (dev.hasTouch ? p.tap('#startScreen', { timeout: 700 }) : p.click('#startScreen', { timeout: 700 })).catch(() => {}); await sleep(400); }
  await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play', null, { timeout: 30000 });
  await p.evaluate(() => { const G = window.ARENA; window.saw = {}; window.MX = 0; setInterval(() => { for (const e of G.m.events) window.saw[e.type] = 1; window.MX = Math.max(window.MX, Object.keys(G.m.builds).length); }, 0); window.fast = true; });
  const t0 = Date.now(); let t = 0; while (Date.now() - t0 < 100000) { await sleep(500); const q = await p.evaluate(() => [window.ARENA.m.time, window.ARENA.m.phase]); t = q[0]; if (t > SECS || q[1] === 'over') break; }
  const r = await p.evaluate(() => ({ kinds: Object.keys(window.saw).length, max: window.MX, phase: window.ARENA.m.phase, err: !!window.ARENA.frameErr }));
  ok(t > SECS || r.phase === 'over', `${name}: played on to ${t.toFixed(0)} s in ${((Date.now() - t0) / 1000).toFixed(0)} s, up to ${r.max} buildings`);
  ok(!errs.length && !r.err, `${name}: and no frame failed ${errs.slice(0, 2).join(' | ').slice(0, 400)}`);
}));
await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
