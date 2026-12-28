// A dropped connection in an online match, in a real browser against the local server (npx wrangler dev): the page
// reconnects by itself and gets its own fighter back, both when the connection closes and when the signal goes (nothing
// arrives, and the server never hears it close); too late, or after Leave, it's the lobby.
//   npx wrangler dev &   then   node test/rejoin_check.mjs [http://127.0.0.1:8787]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = (process.argv[2] || 'http://127.0.0.1:8787') + '/hearthenfell/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let problems = 0; const fail = s => { problems++; console.log('PROBLEM:', s); };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.addInitScript(() => { if (!localStorage.getItem('arena.records.v2')) localStorage.setItem('arena.records.v2', '{"guide":99}'); });   // (not a first match: that one is the tutorial, played on your own)
await page.goto(URL); await sleep(1000);
for (let i = 0; i < 2 && await page.isVisible('#startScreen'); i++) { await page.click('#startScreen'); await sleep(800); }
await page.click('#playBtn');
const st = () => page.evaluate(() => { const G = window.ARENA; return { state: G.state, online: G.online, id: G.me && G.me.id, t: G.m ? G.m.time : 0, open: !!(G.net.ws && G.net.ws.readyState === 1) }; });
for (let i = 0; i < 30 && !(await st()).online; i++) await sleep(500);
const s0 = await st();
if (!s0.online) fail('Play should start an online match: ' + JSON.stringify(s0));
else {
  await page.evaluate(() => window.ARENA.net.ws.close());                    // the connection closes
  await sleep(4000);
  const s1 = await st();
  console.log('closed, then:', JSON.stringify(s1));
  if (!s1.online || s1.state !== 'play' || s1.id !== s0.id || !s1.open) fail('after the connection closed, the page should be back in the match as the same fighter');
  // the signal goes: nothing more arrives, and the server never hears this connection close
  await page.evaluate(() => { const ws = window.ARENA.net.ws; ws.onmessage = null; ws.close = () => {}; });
  let s2 = s1;
  for (let i = 0; i < 14; i++) { await sleep(1000); s2 = await st(); if (s2.t > s1.t + 8) break; }
  const people = await page.evaluate(() => window.ARENA.m.fighters.filter(f => f.ctrl === 'human').length);
  console.log('signal lost, then:', JSON.stringify(s2), '· seats played by people:', people);
  if (!s2.online || s2.state !== 'play' || s2.id !== s0.id || s2.t < s1.t + 4) fail('after losing the signal, the page should be back in the match as the same fighter');
  if (people !== 1) fail(`the old connection left an idle copy of the player (${people} seats played by people, not 1)`);
  // back too late: the server closed the match (everyone gone 15 s). Not a frozen match: the lobby, and a line that says so
  await page.evaluate(() => { const T = window.setTimeout.bind(window); window.realTimeout = T; window.setTimeout = (f, ms, ...a) => T(f, ms === 300 ? 17000 : ms, ...a); window.ARENA.net.ws.close(); });
  await sleep(18500);
  const s3 = await st(), said = await page.evaluate(() => { const e = document.getElementById('lobbyMsg'); return e.hidden ? '' : e.textContent; });
  console.log('back too late:', JSON.stringify(s3), '·', said);
  if (s3.state !== 'title' || s3.online) fail('coming back to a match that has closed should put you in the lobby');
  if (!said) fail('the lobby should say what happened');
  // the same, when the server has forgotten the room altogether (Cloudflare drops an empty one from memory within
  // seconds; the local server doesn't): the code then opens a new, empty room. Still the lobby, a line, and no room.
  await page.evaluate(() => { window.setTimeout = window.realTimeout; });
  await page.click('#playBtn');
  for (let i = 0; i < 30 && !(await st()).online; i++) await sleep(500);
  await page.evaluate(() => { const G = window.ARENA; G.net.ws.close(); });
  await page.evaluate(() => new Promise(r => { const t = setInterval(() => { const G = window.ARENA; if (G.rejoin) { G.rejoin.code = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join(''); clearInterval(t); r(); } }, 5); }));
  await sleep(2500);
  const s5 = await st(), said5 = await page.evaluate(() => { const e = document.getElementById('lobbyMsg'); return e.hidden ? '' : e.textContent; });
  console.log('back to a forgotten room:', JSON.stringify(s5), '·', said5);
  if (s5.state !== 'title' || s5.online || s5.open) fail('coming back to a room the server forgot should put you in the lobby, in no room');
  if (!said5) fail('the lobby should say what happened (forgotten room)');
  // leaving while it's reconnecting: you stay in the lobby
  await page.click('#playBtn');
  for (let i = 0; i < 30 && !(await st()).online; i++) await sleep(500);
  await page.evaluate(() => { window.ARENA.net.ws.close(); }); await sleep(600);
  await page.evaluate(() => document.getElementById('pMenu').click()); await sleep(5000);
  const s4 = await st();
  console.log('left while reconnecting:', JSON.stringify(s4));
  if (s4.state !== 'title' || s4.online) fail('Leave match during a reconnect should stay in the lobby');
}
if (errs.length) fail(errs.slice(0, 3).join(' | '));
await b.close();
console.log(problems ? `${problems} problem(s)` : 'Reconnecting works: a closed or lost connection comes back to the same fighter; too late or after Leave, the lobby');
process.exit(problems ? 1 : 0);
