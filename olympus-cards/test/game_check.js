#!/usr/bin/env node
// Trading Cards inside Olympus Hunt, against a local server (never the live site): wrangler dev serving the repo's
// public/ and src/index.js (see server_check.js), then
//   node olympus-cards/test/game_check.js http://127.0.0.1:8788
// Checks: on the title, a guest sees the Trading Cards button and banner (in place of Brick & Coin's); the button opens the
// Trading Cards page over the game and Back closes it; a guest can look but is told to log in; a signed-in player gets the
// welcome gift, opens a pack and the banner then says how many packs are ready; coins a save earns show as a toast; the
// game itself still boots, starts a new game and plays; power-ups bought with gems arrive in town and are saved once; Play stays on screen in a short window; a Chromebook and a phone
// held sideways and upright work. Screenshots go in test/out/game-*. Exits 1 on any failure.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const BASE = process.argv[2] || 'http://127.0.0.1:8788';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const errors = [], fails = [];
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) fails.push(what); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const shot = (page, name) => page.screenshot({ path: path.join(OUT, 'game-' + name + '.png') });
const CROS = 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

async function account() {
  const r = await fetch(BASE + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'tc' + Math.random().toString(36).slice(2, 9), password: 'secret1' }) });
  return r.json();
}
async function boot(browser, opts, login) {
  const ctx = await browser.newContext(opts);
  if (login) await ctx.addInitScript(l => { if (!sessionStorage.in) { sessionStorage.in = 1; localStorage.setItem('olympus-hunt/session', l.token); localStorage.setItem('olympus-hunt/user', l.name); } }, login);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|status of 4\d\d/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '/');
  for (let i = 0; i < 20 && await page.$('#splash'); i++) { await page.mouse.click(5, 5); await wait(500); }   // the Inspirapixel splash: a press skips it
  await page.waitForSelector('#scrTitle:not([hidden])', { timeout: 10000 });
  await wait(900);
  return page;
}
async function cardsFrame(page) {
  await page.waitForSelector('#cardsLayer:not([hidden]) iframe', { timeout: 5000 });
  let f = null; for (let i = 0; i < 40 && !f; i++) { f = page.frames().find(x => /\/cards(\.html)?(\?|#|$)/.test(x.url())); if (!f) await wait(100); }
  await f.waitForFunction(() => window.__cards && window.__cards.G.mode === 'pack', null, { timeout: 10000 });
  await wait(900);
  return f;
}
const closed = page => page.evaluate(() => document.getElementById('cardsLayer').hidden && !document.querySelector('#cardsLayer iframe'));

(async () => {
  const browser = await chromium.launch();

  console.log('A guest, on a laptop');
  let page = await boot(browser, { viewport: { width: 1280, height: 800 } });
  ok(await page.evaluate(() => !document.getElementById('btnCards').hidden && !document.getElementById('adCards').hidden && document.getElementById('adBrick').hidden),
    'the title has the Trading Cards button and banner, in place of the Brick & Coin banner');
  ok(await page.evaluate(() => /log in/.test(document.querySelector('#adCards small').textContent)), 'the banner tells a guest to log in to earn coins');
  await shot(page, 'g1-title-guest');
  await page.click('#btnCards');
  let f = await cardsFrame(page);
  ok(await f.evaluate(() => window.__cards.G.guest && /Log in/.test(document.getElementById('bOpen').textContent)), 'the Trading Cards page opens over the game; a guest can look, and is told to log in');
  await shot(page, 'g2-cards-guest');
  await f.click('#bAch'); await wait(400);
  ok(await f.evaluate(() => /Log in to earn coins/.test(document.getElementById('achBody').textContent)), 'Achievements explains how coins are earned');
  await shot(page, 'g3-ach-guest');
  await f.click('#bBack'); await wait(400);
  ok(await closed(page), 'Back closes it and the title is there again');
  await page.context().close();

  console.log('Signed in: the welcome gift, a pack, the banner');
  const acct = await account();
  page = await boot(browser, { viewport: { width: 1280, height: 800 } }, acct);
  ok(await page.evaluate(() => /welcome gift of 300/.test(document.querySelector('#adCards small').textContent) && !document.getElementById('cardsDot').hidden), 'the banner says a 300-coin welcome gift is waiting, and the button has a dot');
  await shot(page, 's1-title-gift');
  await page.click('#adCards');
  f = await cardsFrame(page);
  ok(await f.waitForFunction(() => window.__cards.G.coins === 300 && /Welcome/.test(document.getElementById('note').textContent), null, { timeout: 4000 }).then(() => true, () => false), 'opening it pays the welcome gift: 300 coins, with a welcome note');
  await shot(page, 's2-cards-welcome');
  await f.click('#bOpen');
  await f.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 8000 });
  for (let i = 0; i < 6; i++) { await f.waitForFunction(() => !window.__cards.G.busy, null, { timeout: 8000 }); await page.mouse.click(640, 330); await wait(450); }
  await f.waitForFunction(() => window.__cards.G.mode === 'summary', null, { timeout: 8000 }); await wait(900);
  ok(await f.evaluate(() => window.__cards.G.coins === 200 && Object.keys(window.__cards.G.own).length >= 3), 'a pack opens: 100 coins, five cards in the library');
  await shot(page, 's3-pack-summary');
  await f.click('#bAch'); await wait(500);
  ok(await f.evaluate(() => document.querySelectorAll('#achBody .arow').length > 40 && /Today’s bounties/.test(document.getElementById('achBody').textContent)), 'Achievements lists the bounties and achievements');
  await shot(page, 's4-achievements');
  await f.evaluate(() => { const s = document.getElementById('achSheet'); s.scrollTop = 900; }); await wait(200);
  await shot(page, 's4b-achievements-story');
  await page.keyboard.press('Escape'); await wait(300); await page.keyboard.press('Escape'); await wait(500);
  ok(await closed(page), 'Esc goes back to Packs, then closes Trading Cards');
  await wait(600);
  ok(await page.evaluate(() => /2 packs ready/.test(document.querySelector('#adCards small').textContent)), 'the banner now says 2 packs are ready');
  await shot(page, 's5-title-packs');

  console.log('Coins a save earns show as a toast; the game plays');
  // the server's answer to the next save gets an award added, as if this save had beaten Hermes
  await page.route('**/api/saves/*', async route => {
    const res = await route.fetch(); const body = await res.json().catch(() => ({}));
    if (route.request().method() === 'PUT' && body.ok) body.awards = [{ coins: 50, why: 'Beat Hermes' }];
    await route.fulfill({ response: res, json: body });
  });
  await page.click('#btnPlay');
  await page.waitForFunction(() => !document.getElementById('stage').hidden, null, { timeout: 15000 });
  const toast = await page.waitForSelector('#coinToast.on', { timeout: 8000 }).then(() => true, () => false);
  const held = !toast && await page.evaluate(() => document.getElementById('coinToast').hidden);
  ok(toast, 'a new game’s first save brings the coin toast: “+50 coins · Beat Hermes”' + (held ? ' (it was held: a hunt is running)' : ''));
  if (toast) { await shot(page, 'p1-coin-toast'); ok(await page.evaluate(() => /\+50 coins/.test(document.getElementById('coinToast').textContent) && /Beat Hermes/.test(document.getElementById('coinToast').textContent)), 'the toast says what it’s for'); }
  await wait(4000);
  await shot(page, 'p2-playing');
  for (const k of ['KeyD', 'KeyW', 'KeyA', 'KeyS']) { await page.keyboard.down(k); await wait(350); await page.keyboard.up(k); }
  await wait(800);
  ok(await page.evaluate(() => !document.getElementById('stage').hidden), 'the game is running after a new game');
  await page.context().close();

  console.log('Power-ups bought with gems arrive in the game');
  {
    // a save past the first steps, in town, with one hunt cleared: Play goes straight there
    const acct = await account(), H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + acct.token };
    const save = { v: 3, createdAt: Date.now() - 3600e3, savedAt: Date.now(), playtime: 900, money: 1000, inv: {}, weapons: ['bronze_sword'], weapon: 'bronze_sword',
      pieces: ['traveler:head', 'traveler:chest', 'traveler:legs', 'traveler:feet'], equip: { head: 'traveler', chest: 'traveler', legs: 'traveler', feet: 'traveler' },
      shields: [], shield: null, potions: { health: 0, strength: 0, speed: 3 }, cleared: { road_bandits: 1 }, rank: 0, refine: {}, endless: { best: 0, last: 0 },
      seenIntro: true, tut: 6, blessing: false };
    const put = await fetch(BASE + '/api/saves/1', { method: 'PUT', headers: H, body: JSON.stringify({ save, cv: 2, base: null }) }).then(r => r.json());
    ok(put.ok, 'a save in town to play');
    page = await boot(browser, { viewport: { width: 1280, height: 800 } }, acct);
    const id = c => 'g' + c.repeat(18), grants = [['a', 'oh_potions'], ['b', 'oh_purse'], ['c', 'oh_blessing'], ['d', 'oh_favour'], ['e', 'oh_crate']].map(([c, item]) => ({ id: id(c), item, at: Date.now() }));
    let served = 0, done = null, sent = null;
    await page.route('**/api/cards/grants?*', r => { served++; r.fulfill({ json: { grants: served === 1 ? grants : [] } }); });
    await page.route('**/api/cards/grants/done*', r => { done = r.request().postDataJSON().ids; r.fulfill({ json: { ok: true, done: done.length } }); });
    await page.route('**/api/saves/*', r => { if (r.request().method() === 'PUT') { const b = r.request().postDataJSON(); if (b && b.save && Array.isArray(b.save.cardGrants) && b.save.cardGrants.length) sent = b.save; } r.continue(); });
    await page.click('#btnPlay');
    await page.waitForFunction(() => !document.getElementById('stage').hidden, null, { timeout: 15000 });
    for (let i = 0; i < 40 && !done; i++) await wait(250);
    ok(!!done && done.length === 5, 'the game picks up its five power-ups in town, and tells the bank');
    ok(!!sent && sent.potions.health === 1 && sent.potions.strength === 1 && sent.potions.speed === 3, 'potion bundle: one of each, but no more than three of a kind');
    ok(!!sent && sent.money > 1000 && sent.blessing === true && sent.favour === 5, `a purse (+${sent ? sent.money - 1000 : 0} drachmae), Hestia’s blessing, and Titan’s Favour for 5 hunts`);
    ok(!!sent && Object.values(sent.inv).reduce((a, b) => a + b, 0) === 5, 'a material crate: five parts from the hunt cleared');
    ok(!!sent && grants.every(g => sent.cardGrants.includes(g.id)), 'the save keeps the grants’ ids, so none can apply twice');
    const t = await page.waitForSelector('#toast:not([hidden])', { timeout: 6000 }).then(() => page.evaluate(() => document.getElementById('toast').textContent), () => '');
    ok(/Power-up/.test(t), `a message says what came (“${t}”)`);
    await shot(page, 'pw1-power-up');
    await page.context().close();
  }

  console.log('A short laptop window (880x456)');
  page = await boot(browser, { viewport: { width: 880, height: 456 } });
  ok(await page.evaluate(() => { const b = document.getElementById('btnPlay').getBoundingClientRect(); return b.bottom <= innerHeight && b.top >= 0; }), 'Play is on screen without scrolling');
  await shot(page, 'w1-short-title');
  await page.context().close();

  console.log('Chromebook (1366x768)');
  page = await boot(browser, { viewport: { width: 1366, height: 768 }, userAgent: CROS }, acct);
  await page.click('#btnCards');
  f = await cardsFrame(page);
  ok(await f.evaluate(() => window.__cards.G.coins === 200), 'the same account’s coins are there');
  await f.click('#bLibrary'); await wait(500);
  ok(await f.evaluate(() => document.querySelectorAll('.shelf .slot:not(.miss)').length >= 3), 'its library has the cards from the first pack');
  await shot(page, 'c1-chromebook-library');
  await f.click('#bBack'); await wait(400);
  await page.context().close();

  for (const [label, vp, key] of [['Phone held sideways (844x390)', { width: 844, height: 390 }, 'l'], ['Phone held upright (390x844)', { width: 390, height: 844 }, 'u']]) {
    console.log(label);
    page = await boot(browser, { viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, acct);
    await shot(page, key + '1-title');
    ok(await page.evaluate(() => { const b = document.getElementById('btnCards').getBoundingClientRect(); return b.width > 0 && b.right <= innerWidth; }), 'the Trading Cards button fits');
    await page.tap('#btnCards');
    f = await cardsFrame(page);
    await shot(page, key + '2-cards');
    ok(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('tabs').getBoundingClientRect().right <= innerWidth), 'the Trading Cards page fits the screen');
    await f.tap('#bOpen');
    await f.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 8000 });
    for (let i = 0; i < 6; i++) { await f.waitForFunction(() => !window.__cards.G.busy, null, { timeout: 8000 }); await page.touchscreen.tap(vp.width / 2, vp.height * .4); await wait(450); }
    await f.waitForFunction(() => window.__cards.G.mode === 'summary', null, { timeout: 8000 }); await wait(900);
    ok(true, 'a pack opens and turns over with taps');
    await shot(page, key + '3-summary');
    await f.tap('#bAch'); await wait(500); await shot(page, key + '4-achievements');
    await f.tap('#bBack'); await wait(400);
    ok(await closed(page), 'Back closes it');
    await page.context().close();
  }

  await browser.close();
  ok(errors.length === 0, 'no page errors' + (errors.length ? ':\n    ' + [...new Set(errors)].join('\n    ') : ''));
  console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
