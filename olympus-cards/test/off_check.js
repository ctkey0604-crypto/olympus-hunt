#!/usr/bin/env node
// Trading Cards switched OFF in both games (CARDS_OPEN = false in game-src/94_cards.js and brick-and-coin/src/10_data.js),
// against local servers, never the live sites (see server_check.js for how to run them):
//   node olympus-cards/test/off_check.js <Olympus Hunt url> <Brick & Coin url>
// Checks, as a guest and signed in: no Trading Cards button, banner, menu tab, help page or coin toast in either game;
// Brick & Coin's banner is back on Olympus Hunt's title and goes to brickncoin.com; Play stays on screen in a short window;
// a new game still starts and plays; a power-up bought before still arrives in both games.
// (game_check.js and bc_check.js test the cards themselves: they need CARDS_OPEN = true.)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const OH = process.argv[2] || 'http://127.0.0.1:8788', BC = process.argv[3] || 'http://127.0.0.1:8789';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const errors = [], fails = [];
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) fails.push(what); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const shot = (page, name) => page.screenshot({ path: path.join(OUT, 'off-' + name + '.png') });
const SCREENS = [['laptop', { viewport: { width: 1280, height: 720 } }], ['short', { viewport: { width: 880, height: 456 } }],
  ['sideways', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }], ['upright', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]];

async function account(base) {
  const r = await fetch(base + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'off' + Math.random().toString(36).slice(2, 9), password: 'secret1' }) });
  return r.json();
}
async function open(browser, url, opts, login, key) {
  const ctx = await browser.newContext(opts);
  if (login) await ctx.addInitScript(([l, k]) => { localStorage.setItem(k + '/session', l.token); localStorage.setItem(k + '/user', l.name); }, [login, key]);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(url);
  return page;
}
async function openOH(browser, opts, login) {
  const page = await open(browser, OH + '/', opts, login, 'olympus-hunt');
  for (let i = 0; i < 20 && await page.$('#splash'); i++) { await page.mouse.click(5, 5); await wait(500); }
  await page.waitForSelector('#scrTitle:not([hidden])', { timeout: 10000 }); await wait(1200);
  return page;
}
const gone = page => page.evaluate(() => ['btnCards', 'adCards'].every(i => { const e = document.getElementById(i); return !e || e.getBoundingClientRect().height === 0; }));
const noWords = page => page.evaluate(() => !/trading cards/i.test(document.body.innerText));

(async () => {
  const browser = await chromium.launch();

  console.log('Olympus Hunt');
  for (const [name, opts] of SCREENS) {
    const page = await openOH(browser, opts);
    const r = await page.evaluate(() => { const box = id => { const b = document.getElementById(id).getBoundingClientRect(); return { h: b.height, w: b.width, l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      return { ad: box('adBrick'), href: document.getElementById('adBrick').href, play: box('btnPlay'), W: innerWidth, H: innerHeight }; });
    ok(await gone(page), `[${name}] a guest sees no Trading Cards button or banner`);
    // (upright phones are asked to turn sideways, so only the banner's address counts there)
    ok(/^https:\/\/brickncoin\.com/.test(r.href) && (name === 'upright' || (r.ad.h > 20 && r.ad.l >= 0 && r.ad.r <= r.W + 1)), `[${name}] the banner is Brick & Coin's`);
    if (name !== 'upright') ok(r.play.h > 20 && r.play.t >= 0 && r.play.b <= r.H, `[${name}] Play is on the screen`);
    await shot(page, 'oh-title-' + name);
    await page.context().close();
  }
  {
    const acct = await account(OH), H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + acct.token };
    const save = { v: 3, createdAt: Date.now() - 3600e3, savedAt: Date.now(), playtime: 900, money: 1000, inv: {}, weapons: ['bronze_sword'], weapon: 'bronze_sword',
      pieces: ['traveler:head', 'traveler:chest', 'traveler:legs', 'traveler:feet'], equip: { head: 'traveler', chest: 'traveler', legs: 'traveler', feet: 'traveler' },
      shields: [], shield: null, potions: { health: 0, strength: 0, speed: 0 }, cleared: { road_bandits: 1 }, rank: 0, refine: {}, endless: { best: 0, last: 0 }, seenIntro: true, tut: 6, blessing: false };
    await fetch(OH + '/api/saves/1', { method: 'PUT', headers: H, body: JSON.stringify({ save, cv: 2, base: null }) });
    const page = await openOH(browser, SCREENS[0][1], acct);
    ok(await gone(page), 'signed in: no Trading Cards button or banner either');
    let asked = 0, done = null;
    await page.route('**/api/cards/grants?*', r => { asked++; r.fulfill({ json: { grants: asked === 1 ? [{ id: 'g' + 'a'.repeat(18), item: 'oh_favour', at: Date.now() }] : [] } }); });
    await page.route('**/api/cards/grants/done*', r => { done = r.request().postDataJSON().ids; r.fulfill({ json: { ok: true, done: done.length } }); });
    await page.route('**/api/saves/*', async route => {                     // as if this save had just earned coins
      const res = await route.fetch(), body = await res.json().catch(() => ({}));
      if (route.request().method() === 'PUT' && body.ok) body.awards = [{ coins: 50, why: 'Beat Hermes' }];
      await route.fulfill({ response: res, json: body }); });
    await page.click('#btnPlay'); await page.waitForFunction(() => !document.getElementById('stage').hidden, null, { timeout: 15000 });
    let coin = false; for (let i = 0; i < 40; i++) { coin = coin || await page.evaluate(() => { const t = document.getElementById('coinToast'); return !!t && !t.hidden; }); await wait(200); }
    ok(!coin, 'a save that earns coins shows no coin toast');
    ok(!!done && done.length === 1, 'a power-up bought before still arrives in town');
    await shot(page, 'oh-village'); await page.context().close();
  }

  console.log('Brick & Coin');
  for (const [name, opts] of SCREENS) {
    const page = await open(browser, BC + '/?nosplash', opts, null, '');
    await page.waitForSelector('#start .title'); await wait(500);
    let clean = await noWords(page);
    await page.evaluate(() => renderTitle('help')); await wait(150); clean = clean && await noWords(page);
    ok(clean, `[${name}] no Trading Cards on the start menu or in How to Play`);
    await page.evaluate(() => renderTitle('new')); await page.fill('#coInput', 'Off Co'); await page.evaluate(() => document.querySelector('#tgo').click());
    await page.waitForFunction(() => running, null, { timeout: 8000 });
    await page.evaluate(() => { S.tut = TUT_DONE; updateCoach(); openModal('menu'); }); await wait(300);
    ok(await noWords(page), `[${name}] and none in the Menu`);
    await page.context().close();
  }
  {
    const acct = await account(BC);
    const page = await (await browser.newContext(SCREENS[0][1])).newPage(); page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(l => localStorage.setItem('inspirapixel_bizgame_account', JSON.stringify({ name: l.name, token: l.token })), acct);
    let asked = 0, done = null, paid = 0;
    await page.route('**/api/cards/grants?*', r => { asked++; r.fulfill({ json: { grants: asked === 1 ? [{ id: 'g' + 'a'.repeat(18), item: 'bc_rush', at: Date.now() }] : [] } }); });
    await page.route('**/api/cards/grants/done*', r => { done = r.request().postDataJSON().ids; r.fulfill({ json: { ok: true } }); });
    await page.route(/\/api\/(save|sync)$/, async route => {                // as if every save had just earned coins
      const res = await route.fetch(), body = await res.json().catch(() => ({}));
      if (res.ok()) { body.awards = [{ coins: 75, why: 'Reach Level 2: Market Row' }]; paid++; }
      await route.fulfill({ response: res, json: body }); });
    await page.goto(BC + '/?nosplash'); await page.waitForSelector('#start .title'); await wait(800);
    ok(await noWords(page) && await page.evaluate(() => !!NET.token && !cardsOn()), 'signed in: no Trading Cards on the start menu either');
    await page.evaluate(() => renderTitle('new')); await page.fill('#coInput', 'Off Online Co'); await page.evaluate(() => document.querySelector('#tgo').click());
    await page.waitForFunction(() => running, null, { timeout: 15000 });
    let coin = false; for (let i = 0; i < 60 && !(done && paid && i > 30); i++) { coin = coin || await page.evaluate(() => /Trading Cards/i.test(document.getElementById('toasts').textContent)); await wait(250); }
    ok(paid > 0 && !coin, `a save that earns coins shows no coin toast (${paid} saves)`);
    ok(!!done && done.length === 1 && await page.evaluate(() => S.rush > 0), 'a power-up bought before still arrives in the company');
    await page.context().close();
  }

  ok(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
  console.log(fails.length ? `\n${fails.length} failed` : '\nAll passed'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
