#!/usr/bin/env node
// Trading Cards inside Brick & Coin, against local servers (never the live sites): Brick & Coin's wrangler dev with the OH
// binding to Olympus Hunt's (see server_check.js), then
//   node olympus-cards/test/bc_check.js http://127.0.0.1:8789
// Checks: the start menu has a Trading Cards button that opens the page over the game in Millbrook's colours, with the
// Millbrook pack first and Olympus Hunt's beside it; a guest is told to log in; a signed-in player gets the welcome gift,
// opens a Millbrook pack, sees Brick & Coin's achievements and can switch to Olympus Hunt's; the Library has both series;
// the game's Menu has a Trading Cards tab; coins a save earns show as a toast; a Chromebook and a sideways phone work.
// Screenshots go in test/out/bc-*. Exits 1 on any failure.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const BASE = process.argv[2] || 'http://127.0.0.1:8789';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const errors = [], fails = [];
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) fails.push(what); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const shot = (page, name) => page.screenshot({ path: path.join(OUT, 'bc-' + name + '.png') });
const CROS = 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

async function account() {
  const r = await fetch(BASE + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'bt' + Math.random().toString(36).slice(2, 9), password: 'secret1' }) });
  return r.json();
}
async function boot(browser, opts, login) {
  const ctx = await browser.newContext(opts);
  if (login) await ctx.addInitScript(l => { if (!sessionStorage.in) { sessionStorage.in = 1; localStorage.setItem('inspirapixel_bizgame_account', JSON.stringify({ name: l.name, token: l.token })); } }, login);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|status of 4\d\d/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '/?nosplash');
  await page.waitForSelector('[data-act=cards]', { timeout: 15000 });
  await wait(1200);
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
async function tapThrough(page, f, x, y, touch) {
  for (let i = 0; i < 6; i++) { await f.waitForFunction(() => !window.__cards.G.busy, null, { timeout: 8000 }); if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await wait(450); }
  await f.waitForFunction(() => window.__cards.G.mode === 'summary', null, { timeout: 8000 }); await wait(900);
}

(async () => {
  const browser = await chromium.launch();

  console.log('A guest, on a laptop');
  let page = await boot(browser, { viewport: { width: 1280, height: 800 } });
  ok(await page.evaluate(() => /log in/.test(document.querySelector('[data-act=cards]').textContent)), 'the start menu has Trading Cards, telling a guest to log in to earn coins');
  await shot(page, 'g1-start');
  await page.click('[data-act=cards]');
  let f = await cardsFrame(page);
  ok(await f.evaluate(() => window.__cards.G.guest && window.__cards.G.set === 'bc1' && document.querySelectorAll('#sets button').length === 2), 'it opens over the game with the Millbrook pack first, and Olympus Hunt’s to pick');
  await shot(page, 'g2-cards-guest');
  await f.click('#bBack'); await wait(400);
  ok(await closed(page), 'Back closes it');
  await page.context().close();

  console.log('Signed in');
  const acct = await account();
  page = await boot(browser, { viewport: { width: 1280, height: 800 } }, acct);
  await page.waitForFunction(() => /welcome gift of 300/.test(document.querySelector('[data-act=cards]').textContent), null, { timeout: 8000 }).catch(() => {});
  ok(await page.evaluate(() => /welcome gift of 300/.test(document.querySelector('[data-act=cards]').textContent)), 'the button says a 300-coin welcome gift is waiting');
  await shot(page, 's1-start-gift');
  await page.click('[data-act=cards]');
  f = await cardsFrame(page);
  ok(await f.waitForFunction(() => window.__cards.G.coins === 300, null, { timeout: 5000 }).then(() => true, () => false), 'opening it pays the welcome gift');
  await shot(page, 's2-cards');
  await f.click('#bOpen');
  await f.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 8000 });
  await tapThrough(page, f, 640, 330);
  ok(await f.evaluate(() => window.__cards.G.coins === 200 && window.__cards.G.pull.every(p => window.__cards.SETS.bc1.cards.some(c => c.id === p.id))), 'a Millbrook pack: five Millbrook cards for 100 coins');
  await shot(page, 's3-summary');
  await f.click('#bAch'); await wait(700);
  ok(await f.evaluate(() => /Brick & Coin/.test(document.querySelector('#achBody h2').textContent) && document.querySelectorAll('#achBody .arow').length >= 24), 'Achievements opens on Brick & Coin’s');
  await shot(page, 's4-ach-bc');
  await f.click('[data-game=oh]'); await wait(1200);
  ok(await f.evaluate(() => /Olympus Hunt/.test(document.querySelector('#achBody h2').textContent) && !!document.querySelector('#achBody a.btn') && document.querySelectorAll('#achBody .arow').length > 40), 'the switch shows Olympus Hunt’s, with a button to play it');
  await shot(page, 's5-ach-oh');
  await f.click('#bLibrary'); await wait(600);
  ok(await f.evaluate(() => document.querySelector('.shelf').id === 'lib-bc1' && document.querySelectorAll('.shelf').length === 2), 'the Library: Millbrook’s shelf first, then Olympus Hunt’s');
  await shot(page, 's6-library');
  await f.click('[data-tab=packs]'); await wait(400);
  await f.click('#sets [data-set=oh1]'); await wait(800);
  ok(await f.evaluate(() => window.__cards.G.set === 'oh1'), 'the Olympus Hunt pack can be picked here too');
  await shot(page, 's7-oh-pack');
  await page.keyboard.press('Escape'); await wait(500);
  ok(await closed(page), 'Esc closes it');

  console.log('In a company: the Menu tab, and coins as a toast');
  await page.route(/\/api\/(save|sync)$/, async route => {
    const res = await route.fetch(); const body = await res.json().catch(() => ({}));
    if (res.ok()) body.awards = [{ coins: 75, why: 'Reach Level 2: Market Row' }];
    await route.fulfill({ response: res, json: body });
  });
  // power-ups bought with gems: the bank's grants (faked here: the bank's side is in server_check.js) arrive in the company
  const gid = c => 'g' + c.repeat(18), grants = [['a', 'bc_rush'], ['b', 'bc_overtime'], ['c', 'bc_orders']].map(([c, item]) => ({ id: gid(c), item, at: Date.now() }));
  let served = 0, done = null, saved = null;
  await page.route('**/api/cards/grants?*', r => { served++; r.fulfill({ json: { grants: served <= 2 ? grants : grants.slice(2) } }); });
  await page.route('**/api/cards/grants/done*', r => { done = (done || []).concat(r.request().postDataJSON().ids); r.fulfill({ json: { ok: true } }); });
  await page.route(/\/api\/save$/, r => { try { const b = r.request().postDataJSON(), sv = typeof b.save === 'string' ? JSON.parse(b.save) : b.save; if (sv && Array.isArray(sv.cardGrants) && sv.cardGrants.length) saved = sv; } catch (e) {} r.fallback(); });
  await page.click('[data-act=tpage][data-v=new]'); await wait(500);
  await page.fill('#coInput', 'Card Test Co'); await page.click('[data-act=pick][data-p=wood]'); await page.click('#tgo');
  const toast = await page.waitForFunction(() => /Trading Cards coins/.test(document.getElementById('toasts').textContent), null, { timeout: 15000 }).then(() => true, () => false);
  ok(toast, 'coins a save earns show as a toast');
  await shot(page, 'p1-toast');
  for (let i = 0; i < 40 && !(done && saved); i++) await wait(250);
  ok(!!done && done.length === 2 && done.includes(gid('a')) && done.includes(gid('b')), 'Rush and Overtime arrive in the company; New orders waits (no orders before Level 2)');
  ok(!!saved && saved.rush > 500 && saved.rush <= 600 && saved.overtime === 1 && saved.cardGrants.includes(gid('a')), `the save has the Rush (${saved ? Math.round(saved.rush) : 0} s of play left) and Overtime, and keeps the grants’ ids`);
  ok(await page.evaluate(() => /Rush: your buildings run twice as fast/.test(document.getElementById('toasts').textContent)), 'a message says the Rush is on');
  await shot(page, 'p1b-rush');
  await page.keyboard.press('Escape'); await wait(600);
  const tab = await page.$('.mtab[data-act=cards]');
  ok(!!tab, 'the game’s Menu has a Trading Cards tab');
  if (tab) { await tab.click(); f = await cardsFrame(page); ok(true, 'and it opens Trading Cards'); await shot(page, 'p2-from-menu'); await f.click('#bBack'); await wait(400); }
  await page.context().close();

  console.log('Chromebook (1366x768)');
  page = await boot(browser, { viewport: { width: 1366, height: 768 }, userAgent: CROS }, acct);
  await page.click('[data-act=cards]'); f = await cardsFrame(page);
  await f.click('#bLibrary'); await wait(500);
  ok(await f.evaluate(() => document.querySelectorAll('#lib-bc1 .slot:not(.miss)').length >= 3), 'the Library has the Millbrook cards from the first pack');
  await shot(page, 'c1-library');
  await page.context().close();

  console.log('Phone held upright (390x844)');                      // v0.52: the game turns over by itself (public/turned.html)
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errors.push(String(e)));
    await pg.goto(BASE + '/?nosplash'); await wait(3500);
    const fr = pg.frames().find(x => /inframe=1/.test(x.url()));
    ok(/\/turned/.test(pg.url()) && !!fr && await fr.evaluate(() => innerWidth > innerHeight && getComputedStyle(document.getElementById('rotate')).display === 'none' && !!document.querySelector('[data-act=cards]')),
      'it opens turned over: the game sees a sideways screen, with Trading Cards on its menu');
    await shot(pg, 'u1-turned');
    await ctx.close();
  }
  for (const [label, vp, key] of [['Phone held sideways (844x390)', { width: 844, height: 390 }, 'l']]) {
    console.log(label);
    page = await boot(browser, { viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, acct);
    await shot(page, key + '1-start');
    ok(await page.evaluate(() => { const b = document.querySelector('[data-act=cards]').getBoundingClientRect(); return b.width > 0 && b.right <= innerWidth + 1; }), 'the Trading Cards button fits');
    await page.tap('[data-act=cards]'); f = await cardsFrame(page);
    ok(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('sets').getBoundingClientRect().right <= innerWidth), 'the page and its pack picker fit');
    await shot(page, key + '2-cards');
    await f.tap('#bOpen');
    await f.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 8000 });
    await tapThrough(page, f, vp.width / 2, vp.height * .4, true);
    await shot(page, key + '3-summary');
    await f.tap('#bBack'); await wait(400);
    ok(await closed(page), 'a pack opens with taps, and Back closes it');
    await page.context().close();
  }

  await browser.close();
  ok(errors.length === 0, 'no page errors' + (errors.length ? ':\n    ' + [...new Set(errors)].join('\n    ') : ''));
  console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
