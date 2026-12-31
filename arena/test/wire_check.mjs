// The Windows program's internet, without Windows: its loop (a picture's work, then one turn for everything else) and its helper, word for word from windows/app/main.js, in a real match on the local server.
//   npx wrangler dev --port 8787 &   node test/wire_check.mjs [http://127.0.0.1:8787]      (half a minute)
// At 60, 30 and 10 pictures a second the answers must keep coming as fast as at the start, and as many updates as a bare line beside them gets (20 a second; 16 from a server on Windows, whose clock is coarser). With a plain WebSocket in that loop they came seconds late within half a minute (--plain shows it).
import { Worker as Thread, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { readFileSync } from 'node:fs';
const plain = process.argv.includes('--plain') || (workerData && workerData.plain), BASE = (isMainThread ? process.argv.slice(2).find(a => /^http/.test(a)) || 'http://127.0.0.1:8787' : workerData.base) + '/hearthenfell', SECS = 20;
if (isMainThread) {
  let bad = 0, sent = 0, from = 0, till = 0; const { code } = await (await fetch(BASE + '/api/room', { method: 'POST' })).json(), bare = new WebSocket(BASE.replace('http', 'ws') + '/ws?room=' + code);      // (a line of its own, with nothing drawn beside it: how often this server really sends)
  bare.onopen = () => { bare.send(JSON.stringify({ t: 'hello', name: 'Bare', sid: 'wire-check-bare-0123456789', pg: 99 })); setTimeout(() => bare.send(JSON.stringify({ t: 'start', pt: { minutes: 15 } })), 400); }; bare.onmessage = e => { if (JSON.parse(e.data).t === 'd') { till = performance.now(); if (from) sent++; else from = till; } };
  const R = await Promise.all([16, 33, 100].map(ms => new Promise((ok, no) => { const w = new Thread(new URL(import.meta.url), { workerData: { ms, base: BASE.replace('/hearthenfell', ''), plain } }); w.on('message', ok); w.on('error', no); })));
  const pace = sent / ((till - from) / 1000); bare.close(); console.log(`the server sends ${pace.toFixed(1)} updates a second`); if (!(pace > 10)) { bad++; console.log('FAIL the bare line got too little to compare with'); }
  for (const r of R) { const late = Math.max(...r.pings.slice(-4)), good = r.pings.length > 5 && late < 2.5 * r.ms + 150 && r.updates > 0.92 * pace && r.closed === 1; if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${r.ms} ms a picture: answers after ${r.pings.join(' ')} ms, ${r.updates.toFixed(1)} updates a second, closing it is told ${r.closed} time(s)`); }
  console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
} else {
  const src = readFileSync(new URL('../windows/app/main.js', import.meta.url), 'utf8'), HELPER = (0, eval)(/^const HELPER = (".*");$/m.exec(src)[1]), Threads = { Worker: Thread }, note = (...a) => console.log(...a);
  const helper = new Function('HELPER', 'Threads', 'note', /^const helper = .*$/m.exec(src)[0] + ' return helper;')(HELPER, Threads, note); if (!plain) globalThis.HF_NATIVE = { helper };
  const { openLine } = await import('../src/client/wire.js'), { ms } = workerData, breathe = () => new Promise(r => setImmediate(r)), nap = new Int32Array(new SharedArrayBuffer(4)), pings = []; let updates = 0, closed = 0, room = false, s = 1000;
  const { code } = await (await fetch(BASE + '/api/room', { method: 'POST' })).json(), ws = openLine(BASE.replace('http', 'ws') + '/ws?room=' + code), tell = o => ws.send(JSON.stringify(o));
  ws.onopen = () => { tell({ t: 'hello', name: 'Check', sid: 'wire-check-' + ms + '-0123456789', pg: 99 }); setTimeout(() => tell({ t: 'start', pt: { minutes: 15 } }), 400); }; ws.onclose = () => { closed++; };
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'pong') pings.push(Math.round(performance.now() - m.c)); else if (m.t === 'd') { updates++; room = true; } };
  for (let i = 0; i < 300 && !room; i++) await new Promise(r => setTimeout(r, 50)); updates = 0; const t0 = performance.now(); let asked = t0;
  while (performance.now() - t0 < SECS * 1000) { const t = performance.now(); if (t - asked > 2000) { asked = t; tell({ t: 'ping', c: t }); } if (ws.readyState === 1) tell({ t: 'in', s: s++, n: 1, i: { mx: 1, my: 0, aim: 0 } }); Atomics.wait(nap, 0, 0, ms); await breathe(); }
  const n = updates / SECS; ws.close(); await new Promise(r => setTimeout(r, 1500)); parentPort.postMessage({ ms, pings, updates: n, closed }); setTimeout(() => process.exit(), 100);
}
