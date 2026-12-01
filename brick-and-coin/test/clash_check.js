#!/usr/bin/env node
/* Brick & Coin v0.34 check: one copy of a company at a time, and who's playing. The real game in two browsers (a laptop and a
   phone, each with its own storage) logged into one account, against a local server (see server_check.js for how to run one).

     node brick-and-coin/test/clash_check.js [http://127.0.0.1:8787]

   1. The laptop starts a company; the phone opens it with Continue.
   2. The phone saved the copy it opened, so the laptop is behind: at its next sync it stops on "Saved somewhere else", and
      saves nothing.
   3. The phone earns $1M and saves; Load the newer copy gives the laptop the phone's company, so the phone is behind; Keep this
      copy (tapped twice) puts the phone's copy back, and the laptop is behind again.
   4. A browser's copy built on an older server save loses to the server's, whatever its clock says (pickSave).
   5. The leaderboard: a player who left the game open shows as away, one who's playing as playing.
   Screenshots go to brick-and-coin/test/out/clash_*.png. */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const problems = [];
function check(ok, msg) { console.log((ok ? '  ok    ' : '  FAIL  ') + msg); if (!ok) problems.push(msg); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(p, body, token) {
  const h = { 'Content-Type': 'application/json' }; if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + '/api' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}
async function until(page, fn, ms = 20000) { const end = Date.now() + ms; while (Date.now() < end) { if (await page.evaluate(fn)) return true; await sleep(300); } return false; }

(async () => {
  const tag = Math.random().toString(36).slice(2, 6), me = 'Zed_' + tag;
  const browser = await chromium.launch(), errors = [];
  const open = async (opts) => { const ctx = await browser.newContext(opts), p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(BASE + '/?nosplash'); await p.waitForSelector('.tmenu'); return p; };
  const lap = await open({ viewport: { width: 1280, height: 800 } });
  const phone = await open({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });   // (a phone on its side: upright, the game asks you to turn it)

  // 1. the laptop makes an account and a company; the phone logs in and continues it
  await lap.evaluate(async n => { await netLogin(n, 'secret1', true); await netFetchSave(); refreshTitleSave(); UI.startPick = 'wood'; renderTitle('new'); $('#coInput').value = 'Zed Works'; startNew(); }, me);
  check(await until(lap, () => running && NET.lastSave > 0 && NET.base > 0), 'the laptop starts Zed Works, and it’s saved online');
  await phone.evaluate(async n => { await netLogin(n, 'secret1', false); await netFetchSave(); refreshTitleSave(); renderTitle('home'); }, me);
  await phone.click('[data-act=continue]');
  check(await until(phone, () => running && S.company === 'Zed Works' && NET.lastSync > 0 && !NET.busy), 'the phone continues it');
  await sleep(1500);
  check(await phone.evaluate(() => !NET.clash && running), 'both copies run while neither is behind');

  // 2. the phone saved when it opened, so the laptop's copy is the one behind: at its next sync it stops, and saves nothing
  const tok = await lap.evaluate(() => NET.token), cashOf = async () => JSON.parse((await api('/save', null, tok)).save).cash;
  check(await phone.evaluate(() => NET.lastSave > 0), 'the phone saved the copy it opened');
  await lap.evaluate(() => { S.cash += 777; NET.lastSync = 0; });
  check(await until(lap, () => !running && !$('#start').hidden && /Saved somewhere else/.test($('#start').textContent)), 'the laptop, at its next sync, stops on “Saved somewhere else”');
  await lap.screenshot({ path: path.join(OUT, 'clash_laptop.png') });
  const c0 = await cashOf();
  await lap.evaluate(() => { S.cash += 1e7; saveLocal(); netSaveNow(true); }); await sleep(1000);
  check(await cashOf() === c0, 'a stopped copy saves nothing, leaving the page included');

  // 3. the phone earns $1M and saves; Load the newer copy gives the laptop the phone's company, and then the phone is behind
  await phone.evaluate(() => { S.cash += 1e6; NET.lastSync = 0; NET.lastSave = 0; });
  check(await until(phone, () => NET.lastSave > 0 && !NET.busy), 'the phone earns $1M and saves it');
  await sleep(500);
  await lap.click('[data-act=clashload]');
  check(await until(lap, () => running && S.cash > 1e6 && S.cash < 5e6 && !NET.clash), `Load the newer copy: the laptop has the phone’s company ($${Math.round(await lap.evaluate(() => S.cash))})`);
  check(await until(lap, () => NET.lastSave > 0 && !NET.busy), 'and saves it');
  await sleep(800);
  await phone.evaluate(() => { NET.lastSync = 0; });
  check(await until(phone, () => !running && /Saved somewhere else/.test($('#start').textContent)), 'so the phone stops');
  await phone.screenshot({ path: path.join(OUT, 'clash_phone.png') });
  check(await phone.evaluate(() => /\$1\.0\dM|\$1,0\d\d,\d{3}/.test($('[data-act=clashload]').textContent)), `its page shows the newer copy’s net worth (${await phone.evaluate(() => $('[data-act=clashload]').textContent.replace(/\s+/g, ' '))})`);
  // Keep this copy (twice): the phone's own copy goes back on the server, and the laptop is behind again
  await phone.evaluate(() => { S.cash += 5e5; });
  await phone.click('[data-act=clashkeep]');
  check(await phone.evaluate(() => /Tap again/.test($('[data-act=clashkeep]').textContent) && !running), 'Keep this copy asks twice');
  await phone.click('[data-act=clashkeep]');
  check(await until(phone, () => running && !NET.clash), 'the second tap keeps the phone’s copy, and it plays on');
  check(await cashOf() > 1.4e6, `the server has the phone’s copy again ($${Math.round(await cashOf())})`);
  await lap.evaluate(() => { NET.lastSync = 0; });
  check(await until(lap, () => !running && /Saved somewhere else/.test($('#start').textContent)), 'and the laptop is the one behind');
  // 4. pickSave: a browser's copy built on an older server save loses to the server's
  const ps = await lap.evaluate(() => { const was = NET.cloudAt; NET.cloudAt = 5000;
    const cloud = { company: 'X', start: 'wood', savedAt: 1000, netTab: 'other00001' };
    const r = [pickSave({ company: 'X', start: 'wood', savedAt: 9000, netTab: 'mine000001', netBase: 4000 }, cloud) === cloud,
      pickSave({ company: 'X', start: 'wood', savedAt: 9000, netTab: 'mine000001', netBase: 5000 }, cloud) !== cloud,
      pickSave({ company: 'X', start: 'wood', savedAt: 9000, netTab: 'other00001', netBase: 4000 }, cloud) !== cloud,
      pickSave({ company: 'X', start: 'wood', savedAt: 9000 }, cloud) !== cloud];
    NET.cloudAt = was; return r; });
  check(ps.join() === 'true,true,true,true', `a browser copy built on an older save loses; one built on the latest, from the same tab, or from before v0.34 is compared by time (${ps})`);

  // 5. who's playing: another player leaves the game open, untouched for 8 minutes
  const W = await api('/register', { name: 'Wes_' + tag, password: 'secret1' });
  await api('/sync', { company: 'Wes Wool', nw: 9e12, level: 4, flow: {}, idle: 480 }, W.token);
  await sleep(21500);
  await phone.evaluate(() => { NET.lastSync = 0; });
  check(await until(phone, () => NET.board.some(r => /^Wes_/.test(r[0]) && r[6] === 1)), 'the phone hears Wes is away');
  await phone.evaluate(() => openModal('board')); await sleep(500);
  const lb = await phone.evaluate(() => { const r = [...document.querySelectorAll('#mBody .lb-row')].find(x => /Wes_/.test(x.textContent)); return r ? r.textContent.replace(/\s+/g, ' ') : ''; });
  check(/AWAY/.test(lb) && /away 8 min/.test(lb), `the leaderboard says Wes is away, for 8 minutes (${lb})`);
  check(await phone.evaluate(() => /playing now/.test($('#mBody .m-sub').textContent)), 'and how many are playing now');
  await phone.screenshot({ path: path.join(OUT, 'clash_board.png') });

  check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  console.log(problems.length ? `\n${problems.length} FAILED` : '\nall clash checks passed');
  await browser.close(); process.exit(problems.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
