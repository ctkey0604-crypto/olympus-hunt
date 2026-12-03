#!/usr/bin/env node
/* Brick & Coin v0.48: a button being pressed isn't redrawn away (a player's Chromebook lost the Market's Sell all taps), and the
   Market's "Your goods" list holds still while it's open (a good that came and went made the rows below jump).

     python3 brick-and-coin/build.py && node brick-and-coin/test/press_check.js [page] */
const { chromium } = require('playwright'); const path = require('path');
const page = process.argv[2] || path.join(__dirname, '..', 'public', 'index.html');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
(async () => { const b = await chromium.launch(); const errs = [];
  for (const [w, h, touch, tag] of [[1280, 800, false, 'laptop, mouse'], [1366, 768, true, 'Chromebook, touchscreen']]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: touch }); p.on('pageerror', e => errs.push(e.message));
    await p.goto(require('url').pathToFileURL(path.resolve(page)).href + '?nosplash'); await p.waitForSelector('#start .title');
    await p.evaluate(() => { localStorage.clear(); WT = 1e6; worldReset(); newGame('Press Co', 'wood'); S.tut = TUT_DONE; S.goal = GOALS.length; S.cash = 1e6; S.whLv = WH_COST.length;
      S.inv.wood = 500; S.inv.iron = 300; S.inv.nails = 200; begin(false); UI.mktFilter = 'mine'; openModal('market'); });
    await p.waitForTimeout(400);
    // the rows below don't move when a good you had runs out
    const rows0 = await p.evaluate(() => [...document.querySelectorAll('#mBody [data-act=sell][data-q=all]')].map(x => x.dataset.p).join());
    await p.evaluate(() => { delete S.inv.iron; }); await p.waitForTimeout(700);
    const rows1 = await p.evaluate(() => [...document.querySelectorAll('#mBody [data-act=sell][data-q=all]')].map(x => x.dataset.p).join());
    ok(rows0 === rows1 && /iron/.test(rows1), `${tag}: a good that runs out stays listed while the Market is open (${rows1})`);
    // press Sell all on nails, and while it's held the screen would redraw (a new good arrives); then let go
    const btn = await p.$('#mBody [data-act=sell][data-q=all][data-p=nails]'); const bx = await btn.boundingBox();
    const sig0 = await p.evaluate(() => UI.modalSig);
    if (touch) {
      const cdp = await p.context().newCDPSession(p), pt = [{ x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
      await p.evaluate(() => { S.inv.steel = 40; }); await p.waitForTimeout(600);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down();
      await p.evaluate(() => { S.inv.steel = 40; }); await p.waitForTimeout(600);
      await p.mouse.up();
    }
    await p.waitForTimeout(500);
    const r = await p.evaluate(() => ({ nails: S.inv.nails || 0, steel: !!document.querySelector('#mBody [data-act=sell][data-p=steel]') }));
    ok(r.nails === 0, `${tag}: Sell all held across a redraw still sells (nails left: ${r.nails})`);
    ok(r.steel, `${tag}: and the screen catches up after`);
    await p.close();
  }
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 600)); process.exit(1); });
