#!/usr/bin/env node
// Plays the prototype in a headless browser and saves screenshots to test/out/.
//   node olympus-cards/test/check.js            (after python3 olympus-cards/build.py)
// The standalone test page: its pretend bank keeps the library in the browser with test coins (the server side has its
// own test, server_check.js). Checks: the pack appears; dragging across its top buys it and tears it; five cards come
// out and turn over one tap at a time; a pack costs 100 coins; the summary, the Library and Achievements tabs and the
// close-up open; every card has its art (Divines are painted whole), every creature is drawn at the same scale (one step more for the big ones);
// the library shows all 60 cards and the pack odds; no card has a glitter layer; without the coins the pack says so and
// points at Achievements; a forced Mythic (#mythic) gets its full reveal; a Chromebook and a phone held upright and
// sideways work; an old v0.2 library still loads; the shop sells spares, buys power-ups (asking twice) and forges, and a
// trade with the pretend player goes through, on a laptop and a phone; no errors in the console. Exits 1 on any failure.
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs');

const PAGE = 'file://' + path.resolve(__dirname, '..', 'public', 'index.html');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const errors = [], fails = [];
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) fails.push(what); };
const wait = ms => new Promise(r => setTimeout(r, ms));

async function open(browser, opts, hash = '') {
  const ctx = await browser.newContext(opts), page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(PAGE + hash);
  await page.waitForFunction(() => window.__cards && window.__cards.G.mode === 'pack', null, { timeout: 8000 });
  await wait(900);
  return page;
}
const mode = page => page.evaluate(() => window.__cards.G.mode);
async function tear(page) {
  const r = await page.evaluate(() => { const b = document.getElementById('pack').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
  const y = r.y + r.h * (15 / 150);
  await page.mouse.move(r.x + 6, y); await page.mouse.down();
  for (let i = 1; i <= 24; i++) { await page.mouse.move(r.x + 6 + (r.w - 6) * i / 24, y + Math.sin(i) * 2); await wait(16); }
  await page.mouse.up();
}
async function tapThrough(page, shots, prefix) {
  for (let i = 0; i < 5; i++) {
    await page.waitForFunction(() => !window.__cards.G.busy, null, { timeout: 6000 });
    await page.mouse.click(page.viewportSize().width / 2, page.viewportSize().height * .4);
    await page.waitForFunction(n => window.__cards.G.shown && window.__cards.G.idx === n && !window.__cards.G.busy, i + 1, { timeout: 6000 });
    await wait(500);
    if (shots.includes(i)) await page.screenshot({ path: path.join(OUT, `${prefix}-card${i + 1}.png`) });
  }
  await page.waitForFunction(() => !window.__cards.G.busy);
  await page.mouse.click(page.viewportSize().width / 2, page.viewportSize().height * .4);
  await page.waitForFunction(() => window.__cards.G.mode === 'summary', null, { timeout: 6000 });
  await wait(900);
}

(async () => {
  const proxy = process.env.https_proxy || process.env.HTTPS_PROXY;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});

  console.log('Desktop: tear, turn five, summary, library, close-up');
  let page = await open(browser, { viewport: { width: 1280, height: 800 } });
  const fontsOk = await page.evaluate(() => document.fonts.check('10px "Jersey 10"'));
  console.log(`  (web fonts ${fontsOk ? 'loaded' : 'NOT loaded: screenshots use fallback fonts'})`);
  await page.screenshot({ path: path.join(OUT, 'd1-pack.png') });
  // a contact sheet of every card front, the back, a missing slot and the pack
  const sheet = await page.evaluate(() => {
    const { CARDS, art } = window.__cards, cw = 90 * 4, ch = 126 * 4, cols = 10, gap = 24;
    const c = document.createElement('canvas'); c.width = cols * (cw + gap) + gap; c.height = Math.ceil((CARDS.length + 4) / cols) * (ch + gap) + gap;
    const x = c.getContext('2d'); x.fillStyle = '#130d0b'; x.fillRect(0, 0, c.width, c.height);
    const all = [...CARDS.map(k => art.cardFront(k.id, false)), art.cardFront('cerberus', true), art.cardBack(), art.cardMissing('zeus'), art.packImage()];
    all.forEach((cv, i) => { const px = gap + (i % cols) * (cw + gap), py = gap + Math.floor(i / cols) * (ch + gap); const s = Math.min(cw / cv.width, ch / cv.height); x.drawImage(cv, px, py, cv.width * s, cv.height * s); });
    return c.toDataURL();
  });
  fs.writeFileSync(path.join(OUT, 'sheet.png'), Buffer.from(sheet.split(',')[1], 'base64'));
  const noArt = await page.evaluate(() => { const { CARDS, art } = window.__cards; return CARDS.filter(c => !c.paint && !(c.art ? art.subject(c, false).cv : art.sprCanvas(c.spr))).map(c => c.id); });   // (Divines are painted whole)
  ok(noArt.length === 0, 'every card in both series has its art' + (noArt.length ? ': not ' + noArt.join(', ') : ''));
  const odd = await page.evaluate(() => { const { CARDS, art } = window.__cards; return CARDS.filter(c => !c.art && !c.paint && c.r !== 'M' && !c.big && art.artScale(c) !== art.SPR_K).map(c => c.id); });
  ok(odd.length === 0, 'every creature is drawn at the same scale' + (odd.length ? ': not ' + odd.join(', ') : ''));
  ok(await page.evaluate(() => window.__cards.G.coins === 100000 && /100/.test(document.getElementById('bOpen').textContent)), 'the test page has test coins, and the button says a pack costs 100');
  await tear(page);
  await page.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 5000 });
  ok(true, 'dragging across the top tears the pack');
  await wait(700);
  await page.screenshot({ path: path.join(OUT, 'd2-stack.png') });
  ok(await page.evaluate(() => window.__cards.G.cards.length === 5), 'five cards came out');
  ok(await page.evaluate(() => window.__cards.G.save.packs === 1 && Object.keys(window.__cards.G.own).length >= 4), 'the cards went into the library at the tear');
  ok(await page.evaluate(() => window.__cards.G.coins === 99900 && document.getElementById('coinN').textContent === '99,900'), 'the pack took 100 coins');
  await tapThrough(page, [0, 4], 'd3');
  ok(true, 'tapping turns the cards one at a time, then shows the summary');
  await page.screenshot({ path: path.join(OUT, 'd4-summary.png') });
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('acts')).opacity === '1'), 'the summary shows its buttons');
  await page.click('#bLibrary2'); await wait(500);
  await page.screenshot({ path: path.join(OUT, 'd5-library.png'), fullPage: false });
  ok(await page.evaluate(() => ['oh1', 'bc1'].every(s => document.querySelectorAll(`#lib-${s} .slot:not(.dv)`).length === 60 && document.querySelectorAll(`#lib-${s} .slot.dv`).length === 2) && window.__cards.G.tab === 'library'), 'the Library has a shelf for each series, 60 slots each and 2 Divine after them');
  ok(await page.evaluate(() => document.querySelectorAll('#odds > div').length === 8 && document.getElementById('odds').offsetHeight > 0), 'the library shows the pack odds (six rarities, foil and gilded)');
  ok(await page.evaluate(() => !document.getElementById('bReset') && !document.getElementById('bStats') && document.querySelectorAll('.bfoot h3').length === 1), 'no erase button or pack stats left in the library');
  await page.evaluate(() => { const s = document.getElementById('library'); s.scrollTop = s.scrollHeight; }); await wait(200);
  await page.screenshot({ path: path.join(OUT, 'd5b-library-odds.png') });
  await page.click('.shelf .slot:not(.miss)'); await wait(700);
  await page.mouse.move(800, 300); await wait(400);
  await page.screenshot({ path: path.join(OUT, 'd6-closeup.png') });
  ok(await page.evaluate(() => !document.getElementById('inspect').hidden), 'a card opens up close');
  await page.keyboard.press('Escape'); await wait(300); await page.keyboard.press('Escape'); await wait(300);
  ok(await page.evaluate(() => window.__cards.G.tab === 'packs' && document.getElementById('library').hidden), 'Esc closes the close-up, then goes back to Packs');
  await page.click('#bAch'); await wait(400);
  ok(await page.evaluate(() => !document.getElementById('achSheet').hidden && /test page/.test(document.getElementById('achBody').textContent)), 'the Achievements tab opens');
  await page.screenshot({ path: path.join(OUT, 'd7-achievements-test-page.png') });
  await page.click('[data-tab=packs]'); await wait(300);
  await page.click('#bAgain');
  await page.waitForFunction(() => window.__cards.G.mode === 'pack', null, { timeout: 5000 });
  ok(true, 'Open another pack brings a new pack');
  await page.context().close();

  console.log('Desktop: a forced Mythic, opened with the keyboard');
  page = await open(browser, { viewport: { width: 1280, height: 800 } }, '#mythic');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 5000 });
  ok(await page.evaluate(() => window.__cards.CARDS.find(c => c.id === window.__cards.G.pull[4].id).r === 'M'), 'the last card is a Mythic');
  await wait(600);
  for (let i = 0; i < 4; i++) { await page.waitForFunction(() => !window.__cards.G.busy); await page.keyboard.press('Space'); await wait(450); }
  await page.waitForFunction(() => !window.__cards.G.busy); await page.keyboard.press('Space');
  await wait(900); await page.screenshot({ path: path.join(OUT, 'm1-tell.png') });
  await page.waitForFunction(() => window.__cards.G.idx === 5 && window.__cards.G.shown && !window.__cards.G.busy, null, { timeout: 6000 });
  await wait(250); await page.screenshot({ path: path.join(OUT, 'm2-mythic.png') });
  await page.mouse.move(760, 260); await wait(500); await page.screenshot({ path: path.join(OUT, 'm3-mythic-tilt.png') });
  ok(await page.evaluate(() => document.querySelectorAll('.spark').length === 0 && [...document.querySelectorAll('.card .front')].every(f => [...f.children].every(e => e.matches('canvas, .holo, .glare')))), 'cards have only the foil and glare over the art, no glitter');
  await page.keyboard.press('Space'); await page.waitForFunction(() => window.__cards.G.mode === 'summary', null, { timeout: 6000 }); await wait(900);
  await page.evaluate(() => window.__cards.inspectOpen('zeus', false)); await wait(700);
  await page.mouse.move(900, 250); await wait(400); await page.screenshot({ path: path.join(OUT, 'm4-mythic-closeup.png') });
  await page.mouse.move(420, 560); await wait(400); await page.screenshot({ path: path.join(OUT, 'm5-mythic-closeup-tilt.png') });
  await page.context().close();

  console.log('Genuinely rare (12 Dec 2026): a forced Divine (#divine) and a gilded card (#gilded)');
  page = await open(browser, { viewport: { width: 1280, height: 800 } }, '#divine');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 5000 });
  const dvId = await page.evaluate(() => window.__cards.G.pull[4].id);
  ok(await page.evaluate(id => window.__cards.CARD[id].r === 'D', dvId), `the last card is a Divine (${dvId})`);
  await wait(600);
  for (let i = 0; i < 4; i++) { await page.waitForFunction(() => !window.__cards.G.busy); await page.keyboard.press('Space'); await wait(450); }
  await page.waitForFunction(() => !window.__cards.G.busy); await page.keyboard.press('Space');
  await wait(1400); await page.screenshot({ path: path.join(OUT, 'd1-divine-tell.png') });
  await page.waitForFunction(() => window.__cards.G.idx === 5 && window.__cards.G.shown && !window.__cards.G.busy, null, { timeout: 8000 });
  await wait(300); await page.screenshot({ path: path.join(OUT, 'd2-divine.png') });
  ok(await page.evaluate(() => !!document.querySelector('.card[data-h=divine]') && /Divine/.test(document.getElementById('cap').textContent)), 'it turns over with its starlight, and says Divine');
  await page.keyboard.press('Space'); await page.waitForFunction(() => window.__cards.G.mode === 'summary', null, { timeout: 6000 }); await wait(900);
  await page.evaluate(() => window.__cards.showTab('library')); await wait(500);
  ok(await page.evaluate(id => /1 of 2 Divine/.test(document.querySelector('#shelves .bhead').textContent) && !document.querySelector(`.slot.dv[data-id="${id}"]`).classList.contains('miss'), dvId), 'the Library shows it past the set: 1 of 2 Divine');
  ok(await page.evaluate(() => /Divine/.test(document.getElementById('odds').textContent) && /Gilded/.test(document.getElementById('odds').textContent)), 'the odds list Divine and Gilded');
  await page.evaluate(() => document.querySelector('.grid .beyond').scrollIntoView({ block: 'center' })); await wait(300);
  await page.screenshot({ path: path.join(OUT, 'd3-library-divine.png') });
  ok(await page.evaluate(() => { const A = window.__cards; A.CARDS.forEach(c => { A.art.cardFront(c.id); A.art.cardFront(c.id, false, 999); }); return A.art.TIGHT.size === 0; }), 'every card’s words fit on it, gilded or not');
  await page.context().close();

  page = await open(browser, { viewport: { width: 1280, height: 800 } }, '#gilded');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 5000 });
  await wait(600);
  for (let i = 0; i < 3; i++) { await page.waitForFunction(() => !window.__cards.G.busy); await page.keyboard.press('Space'); await wait(450); }
  await page.waitForFunction(() => window.__cards.G.idx === 3 && window.__cards.G.shown && !window.__cards.G.busy, null, { timeout: 8000 });
  await wait(300); await page.screenshot({ path: path.join(OUT, 'g1-gilded.png') });
  const gl = await page.evaluate(() => window.__cards.G.pull[2]);
  ok(gl.gild === 1 && await page.evaluate(() => !!document.querySelector('.card[data-gild]') && /Gilded No\. 1/.test(document.getElementById('cap').textContent)), `the third card comes out gilded and numbered: ${gl.id} No. ${gl.gild}`);
  for (let i = 0; i < 3; i++) { await page.waitForFunction(() => !window.__cards.G.busy); await page.keyboard.press('Space'); await wait(500); }
  await page.waitForFunction(() => window.__cards.G.mode === 'summary', null, { timeout: 8000 }); await wait(900);
  ok(await page.evaluate(() => /Best pull: Gilded/.test(document.getElementById('cap').textContent)), 'the summary calls the gilded card the best pull');
  await page.evaluate(() => window.__cards.showTab('library')); await wait(500);
  await page.click(`.slot[data-id="${gl.id}"]`); await wait(700);
  ok(await page.evaluate(() => /Gilded No\. 1/.test(document.querySelector('#insInfo span').textContent)), 'its close-up says its number');
  await page.screenshot({ path: path.join(OUT, 'g2-gilded-closeup.png') });
  await page.keyboard.press('Escape'); await wait(300);
  await page.evaluate(() => window.__cards.showTab('shop')); await wait(300);
  await page.click('[data-shop="forge"]'); await wait(300);
  ok(await page.evaluate(() => [...document.querySelectorAll('.tile[data-forge]')].every(t => window.__cards.CARD[t.dataset.forge].r !== 'D')), 'the forge never offers a Divine');
  await page.click('[data-shop="sell"]'); await wait(300);
  const gemsNow = () => page.evaluate(() => window.__cards.G.gems), gg0 = await gemsNow();
  await page.click('.tile[data-gild]'); await wait(200);
  ok(await page.evaluate(() => /Gilded/.test(document.querySelector('.tile.armed .ask').textContent)), 'a gilded card sells on its own, after asking');
  await page.click('.tile[data-gild].armed'); await wait(1300);
  ok(await gemsNow() - gg0 === await page.evaluate(id => window.__cards.SELL[window.__cards.CARD[id].r] * window.__cards.GILD_SELL, gl.id), `and pays ${await gemsNow() - gg0} gems, ten times a plain one`);
  await page.context().close();

  console.log('Grand packs (13 Dec 2026): eight cards for gems');
  for (const [label, opts] of [['laptop', { viewport: { width: 1280, height: 800 } }], ['phone', { ...devices['iPhone 13'] }]]) {
    page = await open(browser, opts);
    const g0 = await page.evaluate(() => window.__cards.G.gems);
    await page.click('#bKind'); await wait(900);
    ok(await page.evaluate(() => window.__cards.G.kind === 'grand' && /grand pack/i.test(document.getElementById('bOpen').textContent)), `${label}: the switch under the button makes it a grand pack`);
    if (label === 'laptop') await page.screenshot({ path: path.join(OUT, 'grand1-pack.png') });
    else await page.screenshot({ path: path.join(OUT, 'grand1-pack-phone.png') });
    await page.evaluate(() => window.__cards.autoTear(.55));
    await page.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 8000 }); await wait(700);
    for (let i = 0; i < 14 && await page.evaluate(() => window.__cards.G.mode !== 'summary'); i++) {
      await page.waitForFunction(() => !window.__cards.G.busy, null, { timeout: 8000 }); await page.evaluate(() => window.__cards.advance()); await wait(450);
    }
    await page.waitForFunction(() => window.__cards.G.mode === 'summary', null, { timeout: 9000 }); await wait(1000);
    const r = await page.evaluate(() => { const A = window.__cards, rs = A.G.cards.map(k => k.el.getBoundingClientRect());
      return { n: A.G.cards.length, last: A.CARD[A.G.pull[A.G.pull.length - 1].id].r, gems: A.G.gems, inside: rs.every(b => b.left >= -2 && b.right <= innerWidth + 2 && b.top >= 0 && b.bottom <= innerHeight) }; });
    ok(r.n === 8 && ['E', 'M', 'D'].includes(r.last) && r.gems === g0 - 500, `${label}: eight cards, the last Epic or better (${r.last}), for 500 gems`);
    ok(r.inside, `${label}: all eight fit on the screen after the pack`);
    await page.screenshot({ path: path.join(OUT, `grand2-summary-${label}.png`) });
    await page.context().close();
  }

  console.log('Chromebook: a click opens the pack, and the close-up never shows a card back');
  page = await open(browser, { viewport: { width: 1366, height: 768 }, userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' });
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('bOpen')).opacity === '1'), 'an Open pack button shows under the pack');
  await page.screenshot({ path: path.join(OUT, 'c1-pack.png') });
  const pr = await page.evaluate(() => { const b = document.getElementById('pack').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height * .6 }; });
  await page.mouse.click(pr.x, pr.y);
  await page.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 5000 });
  ok(true, 'one click on the pack opens it');
  await tapThrough(page, [], 'c2');
  await page.click('#bAgain');
  await page.waitForFunction(() => window.__cards.G.mode === 'pack', null, { timeout: 5000 }); await wait(500);
  await page.click('#bOpen');
  await page.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 5000 });
  ok(true, 'the Open pack button opens it');
  await page.click('#bLibrary'); await wait(400);
  ok(await page.evaluate(() => window.__cards.G.tab === 'library' && document.querySelector('#library h2').textContent === 'Series I · Olympus' && document.querySelectorAll('#library .shelf').length === 2), 'the Library tab shows Series I');
  await page.screenshot({ path: path.join(OUT, 'c2b-library.png') });
  await page.click('.shelf .slot:not(.miss)'); await wait(40);
  await page.screenshot({ path: path.join(OUT, 'c3-closeup-opening.png') });
  ok(await page.evaluate(() => { const c = document.querySelector('#inspect .card'); return c && !c.querySelector('.back') && c.classList.contains('solo'); }), 'the close-up card has a front only');
  await wait(600); await page.screenshot({ path: path.join(OUT, 'c4-closeup.png') });
  await page.context().close();

  console.log('An old v0.2 library still loads; no coins, no pack');
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('oh-cards-v1', JSON.stringify({ v: 1, own: { zeus: { n: 2, f: 1, t: 1 }, crab: { n: 3, f: 0, t: 1 }, boar: { n: 1, f: 0, t: 1 }, cronus: { n: 1, f: 0, t: 1 } }, packs: 4, mute: true, best: 'cronus' })); } });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errors.push(String(e)));
    await pg.goto(PAGE); await pg.waitForFunction(() => window.__cards && window.__cards.G.mode === 'pack', null, { timeout: 8000 });
    await wait(600);
    ok(await pg.evaluate(() => document.getElementById('prog').textContent === '3/120' && window.__cards.G.save.packs === 4 && window.__cards.G.save.mute === true), 'the old save’s cards, pack count and sound setting load (the Boar under its new id, Cronus gone to Series II)');
    await pg.click('#bLibrary'); await wait(400);
    ok(await pg.evaluate(() => document.querySelectorAll('.shelf .slot:not(.miss)').length === 3 && /×3/.test(document.querySelector('.shelf .slot[data-id=crab]').textContent)), 'the library shows them, with counts');
    // without the coins for a pack: the button says so, and a tap goes to Achievements instead of tearing it
    await pg.click('[data-tab=packs]'); await wait(300);
    await pg.evaluate(async () => { window.__cards.G.save.coins = 40; await window.__cards.refresh(); });
    ok(await pg.evaluate(() => /Earn coins/.test(document.getElementById('bOpen').textContent) && /You have 40/.test(document.getElementById('hint').textContent)), 'with 40 coins the pack says how to get more');
    // a press (or a swipe) on the pack itself never changes the tab: it only says why it can't open
    const pr = await pg.evaluate(() => { const r = document.getElementById('pack').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * .6]; });
    await pg.mouse.move(pr[0], pr[1]); await pg.mouse.down(); await pg.mouse.move(pr[0] + 120, pr[1] - 40, { steps: 6 }); await pg.mouse.up(); await wait(400);
    ok(await pg.evaluate(() => window.__cards.G.tab === 'packs' && /40/.test(document.getElementById('note').textContent) && window.__cards.G.coins === 40), 'a swipe on the pack without the coins stays on Packs, and says why');
    await pg.click('#bOpen'); await wait(400);
    ok(await pg.evaluate(() => window.__cards.G.tab === 'ach' && window.__cards.G.mode === 'pack' && window.__cards.G.coins === 40), 'and the button opens Achievements, spending nothing');
    await pg.screenshot({ path: path.join(OUT, 'o1-no-coins.png') });
    // its best pull was Cronus, who left Series I: with coins again, a pack must open (it threw "reading 'r'" before)
    await pg.evaluate(async () => { window.__cards.G.save.coins = 1000; await window.__cards.refresh(); });
    await pg.click('[data-tab=packs]'); await wait(300); await pg.click('#bOpen');
    ok(await pg.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 5000 }).then(() => true, () => false), 'a pack opens even though the old save’s best pull was Cronus');
    await ctx.close();
  }

  console.log('The shop and trades (test page: test gems, and Pythia to trade with)');
  for (const [label, vp] of [['laptop', { viewport: { width: 1280, height: 800 } }], ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
    const pg = await open(browser, vp);
    await pg.evaluate(async () => { const C = window.__cards; for (let i = 0; i < 24; i++) await C.Bank.open(i % 2 ? 'bc1' : 'oh1'); await C.refresh(); });
    const gems = () => pg.evaluate(() => window.__cards.G.gems);
    await pg.click('#bShop'); await wait(400);
    ok(await pg.evaluate(() => document.querySelectorAll('.pu').length === window.__cards.POWERUPS.oh.length && !!document.querySelector('.pu canvas')), `${label}: the shop opens on this game’s power-ups, each with its picture`);
    const g0 = await gems();
    await pg.click('[data-buy="oh_potions"]'); await wait(150);
    ok(await pg.evaluate(() => document.querySelector('[data-buy="oh_potions"]').classList.contains('armed')) && await gems() === g0, `${label}: the first tap asks again, and spends nothing`);
    await pg.click('[data-buy="oh_potions"]'); await wait(600);
    ok(await gems() === g0 - 25 && await pg.evaluate(() => /2 of 3/.test(document.querySelector('[data-pu="oh_potions"] .lim').textContent)), `${label}: the second tap buys it: 25 gems, 2 of 3 left today`);
    await pg.click('[data-pgame="bc"]'); await wait(300);
    ok(await pg.evaluate(() => [...document.querySelectorAll('.pu h4')].map(h => h.textContent).includes('Golden Hour')), `${label}: Brick & Coin’s power-ups are a tap away`);
    await pg.click('[data-shop="sell"]'); await wait(300);
    if (label === 'laptop') await pg.screenshot({ path: path.join(OUT, 's1-sell.png') });
    const g1 = await gems();
    await pg.click('.tile[data-sell]'); await pg.click('.tile[data-sell]'); await wait(1300);
    ok(await gems() > g1, `${label}: selling one spare pays gems (+${await gems() - g1})`);
    await pg.click('[data-sellall]'); await pg.click('[data-sellall]'); await wait(1600);
    const leftOver = await pg.evaluate(() => [...document.querySelectorAll('.tile[data-sell]:not([data-last]):not([data-gild])')].map(t => t.dataset.sell).concat(Object.entries(window.__cards.G.own).filter(([, o]) => o.n - (o.g || []).length > 1).map(([id]) => id)));
    ok(!leftOver.length, `${label}: Sell all sells every spare (gilded ones stay, to sell one at a time) and keeps one of each card` + (leftOver.length ? ': left ' + leftOver.join(', ') : ''));
    // 13 Dec 2026: a card you have one of can be sold too, after asking (it leaves the Library)
    const last = await pg.evaluate(() => { const t = document.querySelector('.tile[data-last]'); return t && t.dataset.sell; }), g2 = await gems(), have = await pg.evaluate(() => Object.keys(window.__cards.G.own).length);
    await pg.click('.tile[data-last]'); await wait(200);
    ok(!!last && await pg.evaluate(id => !!window.__cards.G.own[id] && /leaves your Library/.test(document.querySelector('.tile.armed .ask').textContent), last) && await gems() === g2, `${label}: a last copy can be sold, and the first tap warns it leaves the Library`);
    await pg.click('.tile[data-last].armed'); await wait(1300);
    ok(await pg.evaluate(([id, n]) => !window.__cards.G.own[id] && Object.keys(window.__cards.G.own).length === n - 1, [last, have]) && await gems() > g2, `${label}: the second tap sells it: gone from the Library (+${await gems() - g2} gems)`);
    if (label === 'laptop') await pg.screenshot({ path: path.join(OUT, 's1b-sold-last.png') });
    await pg.click('[data-shop="forge"]'); await wait(300);
    const miss = await pg.evaluate(() => document.querySelectorAll('.tile[data-forge]').length);
    await pg.click('.tile[data-forge]:not(.poor)'); await pg.click('.tile[data-forge]:not(.poor)'); await wait(1500);
    ok(await pg.evaluate(() => !document.getElementById('inspect').hidden), `${label}: the forge makes a missing card and shows it`);
    if (label === 'laptop') await pg.screenshot({ path: path.join(OUT, 's2-forged.png') });
    await pg.keyboard.press('Escape'); await wait(300);
    ok(await pg.evaluate(n => document.querySelectorAll('.tile[data-forge]').length === n - 1, miss), `${label}: one fewer card to forge`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('shopSheet').scrollWidth <= innerWidth), `${label}: the shop fits the screen`);
    // trades: a new library with spares, then Pythia
    await pg.evaluate(async () => { const C = window.__cards; for (let i = 0; i < 14; i++) await C.Bank.open('oh1'); await C.refresh(); });
    await pg.click('#bTrades'); await wait(400);
    await pg.click('[data-tr="new"]'); await pg.fill('#trName', 'someone'); await pg.press('#trName', 'Enter'); await wait(300);
    ok(await pg.evaluate(() => /Pythia/.test(document.getElementById('note').textContent)), `${label}: an unknown player’s name says who there is`);
    await pg.fill('#trName', 'Pythia'); await pg.press('#trName', 'Enter'); await wait(400);
    const pick = await pg.evaluate(() => {
      const C = window.__cards, card = id => C.CARDS.find(c => c.id === id), mine = [...document.querySelectorAll('[data-pick="give"]')].filter(x => !x.disabled && x.dataset.f === '0');
      for (const m of mine) { const t = [...document.querySelectorAll('[data-pick="get"]')].find(x => !x.disabled && x.dataset.f === '0' && card(x.dataset.id).r === card(m.dataset.id).r && x.dataset.id !== m.dataset.id); if (t) return [m.dataset.id, t.dataset.id]; }
      return null;
    });
    ok(!!pick, `${label}: spares of the same rarity on both sides`);
    if (pick) {
      await pg.click(`[data-pick="give"][data-id="${pick[0]}"][data-f="0"]`); await pg.click(`[data-pick="get"][data-id="${pick[1]}"][data-f="0"]`); await wait(200);
      ok(await pg.evaluate(() => !document.querySelector('[data-tr="send"]').disabled && !document.querySelector('.meter').classList.contains('bad')), `${label}: the meter says it’s fair, and the offer can go`);
      if (label === 'laptop') await pg.screenshot({ path: path.join(OUT, 't1-compose.png') });
      const before = await pg.evaluate(id => window.__cards.G.own[id] ? window.__cards.G.own[id].n : 0, pick[1]);
      await pg.click('[data-tr="send"]'); await wait(2800);
      ok(await pg.evaluate(([id, n]) => (window.__cards.G.own[id] ? window.__cards.G.own[id].n : 0) === n + 1 && /Pythia took/.test(document.getElementById('note').textContent), [pick[1], before]), `${label}: Pythia takes the offer and the card arrives`);
      ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('tradeSheet').scrollWidth <= innerWidth), `${label}: trades fit the screen`);
      if (label === 'phone') await pg.screenshot({ path: path.join(OUT, 't2-phone-trades.png') });
    }
    await pg.context().close();
  }

  console.log('Turned a quarter on a sideways phone (as the games show it): taps, the tab bar and the Library scroll');
  {
    // a page like the games' Trading Cards layer: the cards in a frame turned -90 degrees on a short, wide screen
    const wrap = path.join(OUT, 'turned.html'), W = 760, H = 330;
    fs.writeFileSync(wrap, `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden}
      iframe{position:absolute;top:0;left:0;border:0;width:100vh;height:100vw;transform:translateY(100vh) rotate(-90deg);transform-origin:0 0}</style></head>
      <body><iframe src="${PAGE}"></iframe></body></html>`);
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, screen: { width: W, height: H }, isMobile: true, hasTouch: true }), pg = await ctx.newPage();
    pg.on('pageerror', e => errors.push(String(e)));
    await pg.goto('file://' + wrap); await wait(3500);
    const f = pg.frames().find(x => x !== pg.mainFrame()), cdp = await ctx.newCDPSession(pg), S = (x, y) => [y, H - x];   // a point of the page, on the screen
    await f.waitForFunction(() => window.__cards && window.__cards.G.mode === 'pack', null, { timeout: 8000 });
    const tap = async (x, y) => { const [a, b] = S(x, y); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a, y: b }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const drag = async (x0, y0, x1, y1) => { const [a, b] = S(x0, y0), [c, d] = S(x1, y1); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a, y: b }] });
      for (let i = 1; i <= 14; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a + (c - a) * i / 14, y: b + (d - b) * i / 14 }] }); await wait(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(900); };
    ok(await f.evaluate(() => document.documentElement.classList.contains('rot') && innerWidth < innerHeight), 'the page knows it’s turned, and sees an upright screen');
    const pk = await f.evaluate(() => { const r = document.getElementById('pack').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * .6]; });
    await tap(...pk); await wait(2500);
    for (let i = 0; i < 12 && await f.evaluate(() => window.__cards.G.mode !== 'summary'); i++) { await tap(160, 300); await wait(1300); }   // (the last card's build-up can take a while)
    ok(await f.evaluate(() => window.__cards.G.mode === 'summary'), 'taps open a pack and turn its cards');
    const tb = await f.evaluate(() => { const t = document.getElementById('tabs'), r = t.getBoundingClientRect(); return [r.top + r.height / 2, t.scrollWidth - t.clientWidth]; });
    await drag(260, tb[0], 60, tb[0]);
    ok(tb[1] <= 0 || await f.evaluate(() => document.getElementById('tabs').scrollLeft > 0), 'a swipe slides the tab bar');
    await f.evaluate(() => window.__cards.showTab('library')); await wait(500);
    await drag(160, 600, 160, 250);
    ok(await f.evaluate(() => document.getElementById('library').scrollTop > 200), 'a swipe scrolls the Library');
    // 13 Dec 2026: the phone's own keyboard comes up sideways on a turned page, so the trade name has the page's own keyboard
    const at = sel => f.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
    await f.evaluate(() => window.__cards.showTab('trades')); await wait(900);
    await tap(...await at('[data-tr="new"]')); await wait(500);
    ok(await f.evaluate(() => document.getElementById('trName').readOnly && !!document.querySelector('.kb')), 'a new trade on a turned page brings up the page’s own keyboard, upright');
    for (const ch of 'pythia') { await tap(...await at(`[data-key="${ch}"]`)); await wait(120); }
    await tap(...await at('[data-key="back"]')); await tap(...await at('[data-key="a"]')); await wait(120);
    ok(await f.evaluate(() => document.getElementById('trName').value === 'pythia'), 'typing on it fills in the name (and Del takes one off)');
    await pg.screenshot({ path: path.join(OUT, 'turned-keyboard.png') });
    await tap(...await at('.find button[type=submit]')); await wait(1200);
    ok(await f.evaluate(() => window.__cards.TR.them && window.__cards.TR.them.name === 'pythia' && !document.querySelector('.kb')), 'Find works, and the keyboard goes away');
    await ctx.close();
  }

  console.log('Phone, upright');
  page = await open(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, '#epic');
  await page.screenshot({ path: path.join(OUT, 'p1-pack.png') });
  await tear(page);
  await page.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 5000 });
  await tapThrough(page, [1, 4], 'p2');
  await page.screenshot({ path: path.join(OUT, 'p3-summary.png') });
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out sideways on a phone');
  await page.click('#bLibrary'); await wait(500);
  await page.screenshot({ path: path.join(OUT, 'p4-library.png') });
  await page.evaluate(() => { const s = document.getElementById('library'); s.scrollTop = s.scrollHeight; }); await wait(200);
  await page.screenshot({ path: path.join(OUT, 'p5-library-odds.png') });
  ok(await page.evaluate(() => { const o = document.getElementById('odds').getBoundingClientRect(); return o.right <= innerWidth && o.width > 200; }), 'the odds fit an upright phone');
  await page.context().close();

  console.log('Phone, sideways');
  page = await open(browser, { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await page.screenshot({ path: path.join(OUT, 'l1-pack.png') });
  await tear(page);
  await page.waitForFunction(() => window.__cards.G.mode === 'reveal', null, { timeout: 5000 });
  await tapThrough(page, [4], 'l2');
  await page.screenshot({ path: path.join(OUT, 'l3-summary.png') });
  await page.click('#bLibrary2'); await wait(500);
  await page.screenshot({ path: path.join(OUT, 'l4-library.png') });
  await page.evaluate(() => { const s = document.getElementById('library'); s.scrollTop = s.scrollHeight; }); await wait(200);
  await page.screenshot({ path: path.join(OUT, 'l5-library-odds.png') });
  await page.context().close();

  await browser.close();
  ok(errors.length === 0, 'no console errors' + (errors.length ? ':\n    ' + [...new Set(errors)].join('\n    ') : ''));
  console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
