// The first seconds of a match on a cheap Chromebook (1366x681, the processor slowed 6x): frames a second for each second, the
// long frames, and which functions the time went to. Smoothness is worst here: everything is being made for the first time.
//   node tools/start_trace.mjs [public/index.html] [--secs 25] [--slow 6] [--from 0] [--to 4: the seconds the function list is for] [--seed 0.3 green, 0.32 snow]
//   [--fight: instead, everyone and two Golems raiding your fort, fighting for real; a match here, so the bots' thinking counts too]
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { FIGHT } from './fight.js';
const { chromium } = createRequire(import.meta.url)('playwright'), opt = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : +process.argv.splice(i, 2)[1]; };
const secs = opt('secs', 25), slow = opt('slow', 6), from = opt('from', 0), to = opt('to', 4), seed = opt('seed', 0.3), fi = process.argv.indexOf('--fight'), fight = fi > 0 && !!process.argv.splice(fi, 1), file = process.argv[2] || 'public/index.html', sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1366, height: 681 } }), p = await c.newPage(); p.on('pageerror', e => console.log('ERROR', e.message));
await p.addInitScript(v => { let s = 5; window.same = v; Math.random = () => { if (window.same) return window.same; s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; localStorage.setItem('arena.guide', 'done'); }, seed);
await p.goto(/^http/.test(file) ? file : pathToFileURL(file).href); await sleep(900); for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 800 }).catch(() => {}); await sleep(500); }
await sleep(2500);                                        // (a moment in the lobby, as people do)
const d = await c.newCDPSession(p); await d.send('Emulation.setCPUThrottlingRate', { rate: slow }); await sleep(800);
await d.send('Profiler.enable'); await d.send('Profiler.setSamplingInterval', { interval: 500 }); await d.send('Profiler.start');
const R = await p.evaluate(([secs, fight]) => new Promise(done => {
  const T = [], t00 = performance.now(); let t0 = 0, seen = null;
  const go = () => { const G = window.ARENA, t = performance.now(); if (G.state === 'play') { if (!seen) { seen = t; window.same = 0;
      const K = ['KeyD', 'KeyS', 'KeyA', 'KeyW'], ev = (y, c) => dispatchEvent(new KeyboardEvent(y, { code: c, key: c[3].toLowerCase(), bubbles: true })); let i = 0; setInterval(() => { ev('keyup', K[(i + 3) % 4]); ev('keydown', K[i % 4]); i++; }, 1700); G.me.shieldT = 1e9;
      if (fight) (0, eval)(fight); }
    T.push(t - seen); if (t - seen > secs * 1000) return done({ T, before: seen - t00 }); } requestAnimationFrame(go); };
  document.querySelector('#playBtn').click(); requestAnimationFrame(go);
}), [secs, fight && FIGHT]);
await d.send('Emulation.setCPUThrottlingRate', { rate: 1 }); const { profile: P } = await d.send('Profiler.stop'), gaps = R.T.slice(1).map((t, i) => [R.T[i], t - R.T[i]]);
console.log(`${file.split('/').slice(-3).join('/')} ${await p.evaluate(() => window.ARENA.m.map.land || 'green')}, slowed ${slow}x`);
const per = []; for (const [t, g] of gaps) (per[Math.floor(t / 1000)] ||= []).push(g);
console.log('frames in each second:', per.map(L => L ? L.length : 0).join(' '));
const all = gaps.filter(g => g[0] > 5000).map(g => g[1]).sort((a, b) => a - b), q = k => (all[Math.floor(all.length * k)] || 0).toFixed(0);
console.log(`after 5 s: median ${q(0.5)} ms, 95% ${q(0.95)}, 99% ${q(0.99)}, worst ${q(0.9999)}; over 25 ms: ${(100 * all.filter(g => g > 25).length / all.length).toFixed(1)}%, over 40 ms: ${all.filter(g => g > 40).length}`);
// what the chosen seconds, and the long frames after 5 s, were spent on
const byId = new Map(P.nodes.map(n => [n.id, n])), par = new Map(); for (const n of P.nodes) for (const k of n.children || []) par.set(k, n.id);
const name = n => `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber + 1}`, start = P.startTime / 1000 + R.before, sum = (sel, div) => {
  const tot = {}, self = {}; let t = P.startTime / 1000, n = 0; P.samples.forEach((id, i) => { const dt = P.timeDeltas[i] / 1000; t += dt; if (!sel(t - start)) return; n += dt; let k = byId.get(id); self[name(k)] = (self[name(k)] || 0) + dt; const s = new Set(); for (; k; k = byId.get(par.get(k.id))) if (!s.has(name(k))) { s.add(name(k)); tot[name(k)] = (tot[name(k)] || 0) + dt; } });
  const top = (o, m) => Object.entries(o).filter(([x]) => !/^\((root|program|idle)/.test(x)).sort((a, b) => b[1] - a[1]).slice(0, m).map(([k, v]) => `${k} ${(v / div).toFixed(0)}`).join(' · '); return [top(tot, 30), top(self, 18)]; };
const A = sum(t => t >= from * 1000 && t < to * 1000, 1); console.log(`\nseconds ${from} to ${to}, ms in all, with what it calls: ${A[0]}\n  by itself: ${A[1]}`);
const long = gaps.filter(g => g[0] > 5000 && g[1] > 25), B = sum(t => long.some(([a, g]) => t >= a && t < a + g), Math.max(1, long.length)); console.log(`\nthe ${long.length} long frames after 5 s, ms each: ${B[0]}\n  by itself: ${B[1]}`);
// each function by itself, in the long frames against the ordinary ones
{ const F = gaps.filter(g => g[0] > 5000), S1 = {}, S2 = {}, nL = long.length || 1, nO = F.length - long.length; let t = P.startTime / 1000, i = 0; P.samples.forEach((id, j) => { const dt = P.timeDeltas[j] / 1000; t += dt; const x = t - start; while (i < F.length && F[i][0] + F[i][1] <= x) i++; if (i >= F.length || x < F[i][0]) return; const O = F[i][1] > 25 ? S1 : S2, s = new Set(); for (let k = byId.get(id); k; k = byId.get(par.get(k.id))) if (!s.has(name(k))) { s.add(name(k)); O[name(k)] = (O[name(k)] || 0) + dt; } });
  console.log('\nmore in a long frame than in an ordinary one, ms (ordinary):', Object.keys(S1).filter(k => !/^.(idle|root)/.test(k)).map(k => [k, S1[k] / nL - (S2[k] || 0) / nO, (S2[k] || 0) / nO]).sort((a, b) => b[1] - a[1]).slice(0, 34).map(([k, v, o]) => `${k} +${v.toFixed(1)} (${o.toFixed(1)})`).join(' · ')); }
await b.close();
