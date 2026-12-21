// A dropped connection in an online match, in a real browser against the local server (npx wrangler dev): the page
// reconnects by itself and gets its own fighter back, both when the connection closes and when it just goes silent
// (a phone that lost its signal).
//   npx wrangler dev &   then   node test/rejoin_check.mjs [http://127.0.0.1:8787]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = (process.argv[2] || 'http://127.0.0.1:8787') + '/hearthenfell/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let problems = 0; const fail = s => { problems++; console.log('PROBLEM:', s); };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto(URL); await sleep(1000);
for (let i = 0; i < 2 && await page.isVisible('#startScreen'); i++) { await page.click('#startScreen'); await sleep(800); }
await page.click('#playBtn');
const st = () => page.evaluate(() => { const G = window.ARENA; return { state: G.state, online: G.online, id: G.me && G.me.id, t: G.m.time, open: !!(G.net.ws && G.net.ws.readyState === 1) }; });
for (let i = 0; i < 30 && !(await st()).online; i++) await sleep(500);
const s0 = await st();
if (!s0.online) fail('Play should start an online match: ' + JSON.stringify(s0));
else {
  await page.evaluate(() => window.ARENA.net.ws.close());                    // the connection closes
  await sleep(4000);
  const s1 = await st();
  console.log('closed, then:', JSON.stringify(s1));
  if (!s1.online || s1.state !== 'play' || s1.id !== s0.id || !s1.open) fail('after the connection closed, the page should be back in the match as the same fighter');
  await page.evaluate(() => { window.ARENA.net.ws.onmessage = null; });   // the connection goes silent
  let s2 = s1;
  for (let i = 0; i < 12; i++) { await sleep(1000); s2 = await st(); if (s2.t > s1.t + 8) break; }
  console.log('silent, then:', JSON.stringify(s2));
  if (!s2.online || s2.state !== 'play' || s2.id !== s0.id || s2.t < s1.t + 4) fail('after the connection went silent, the page should reconnect and the match carry on');
}
if (errs.length) fail(errs.slice(0, 3).join(' | '));
await b.close();
console.log(problems ? `${problems} problem(s)` : 'Reconnecting works: a closed or silent connection comes back to the same fighter');
process.exit(problems ? 1 : 0);
