#!/usr/bin/env node
/* Brick & Coin v0.22 orders and mastery: orders from Level 2, taken orders hold own-made stock, bought goods can't fill one,
   delivery pays, reputation, late orders, mastery from Level 3, saves, the six-button nav.

     python3 brick-and-coin/build.py && node brick-and-coin/test/orders_check.js [page]

   It plays the built page in a headless browser. Screenshots, if any, go to test/out/. */
const PAGE = require('path').resolve(process.argv[2] || require('path').join(__dirname, '..', 'public', 'index.html')), OUT = require('path').join(__dirname, 'out'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
  await p.goto(require('url').pathToFileURL(PAGE).href + '?nosplash'); await p.waitForSelector('#start .title');
  const r = await p.evaluate(() => { const o = {}; running = false; WT = 1e6; worldReset();
    newGame('Order Co', 'wood'); S.tut = TUT_DONE; S.goal = GOALS.length; S.cash = 3000;
    for (let t = 0; t < 60 * 5; t++) step(.2); o.noOrdersAtL1 = !(mainCo().orders && mainCo().orders.list.length);
    S.level = 3; S.cash = 1e6; S.boostLeft = 0; for (const q of ['planks', 'chair', 'charcoal', 'iron', 'ore']) S.unlocked[q] = true; S.hqLv = HQ_COST.length; S.whLv = 4;
    const put = (i, b, lv) => { S.lots[i] = { b, lv, prog: 0, running: false, stall: '', autoBuy: true, spent: 1000 }; };
    put(12, 'wood', 5); put(13, 'wood', 5); put(14, 'planks', 5); put(15, 'planks', 4); put(17, 'chair', 5); put(18, 'chair', 5); put(19, 'chair', 3);
    for (let t = 0; t < 60 * 5; t++) step(.2);
    const O = ordersOf(); o.orders = O.list.length; o.slots = ordSlots(); S.cash = 1e6; o.firstItems = O.list.map(x => Object.entries(x.items).map(([k, v]) => v + ' ' + k).join('+') + ' $' + x.pay + ' ×' + x.mult);
    // a chair order: take it, the company keeps chairs, deliver
    O.list.length = 0; O.n = 100; const ord = { id: 999, who: 'Test Shop', items: { chair: 60 }, got: {}, pay: 60 * 120 * 1.5, mult: 1.5, rep: 2, due: WT + 3600, life: 3600, took: false };
    O.list.push(ord); o.take = takeOrder(999); o.holdChair = keepBuffer('chair') >= 60;
    // bought chairs don't count
    S.inv.chair = 0; S.qinv = {}; manualBuy('chair', 30); o.boughtRefused = deliver(999).err;
    // v0.27: a taken order fills itself as the company makes chairs, paid as it goes (the 30 bought ones never count)
    const msgs = [], said = LOG.onToast; LOG.onToast = m => msgs.push(m); let paid = 0; const pay0 = ordPayUnit(ord, 'chair');
    for (let t = 0; t < 8 * 300; t++) { const g = (ord.got.chair || 0); step(.2); paid += ((ord.got.chair || 0) - g) * pay0; }
    LOG.onToast = said;
    o.deliver = { done: !O.list.some(x => x.id === 999), sent: ord.got.chair, paid: Math.round(paid), said: msgs.find(m => /Test Shop/.test(m)) || '' };
    o.paidRight = ord.got.chair === 60 && Math.abs(paid - 60 * 180) < 1 && /10,800 in all/.test(o.deliver.said);
    o.rep = O.rep; o.done = O.done; o.goneWhenDone = !O.list.some(x => x.id === 999);
    // a taken order that runs out costs reputation
    O.rep = 10; O.list.push({ id: 1000, who: 'Late Shop', items: { chair: 5000 }, got: {}, pay: 1, mult: 1.5, rep: 2, due: WT + 2, life: 2, took: true });
    for (let t = 0; t < 20; t++) step(.2); o.lateRep = O.rep; o.lateGone = !O.list.some(x => x.id === 1000);
    // mastery grows from Level 3 and speeds buildings
    o.mast = { chair: mastLevel('chair'), made: Math.round(mastMade('chair')), speed: +mastSpeed('chair').toFixed(3) };
    mainCo().mast.chair = 60 * 63; o.mast6 = [mastLevel('chair'), +bldSpeed('chair').toFixed(2)];
    // save and load
    const sv = JSON.parse(serialize()); o.saved = !!sv.orders && !!sv.mast; adopt(sv); o.loaded = ordersOf().rep === O.rep && mastLevel('chair') === 6;
    // reputation tiers bring bigger, wider orders
    ordersOf().rep = 150; ordersOf().list = []; const big = []; for (let k = 0; k < 6; k++) { const x = newOrder(); if (x) big.push(Object.keys(x.items).length); } o.bigItems = big;
    return o; });
  console.log(JSON.stringify(r));
  ok(r.noOrdersAtL1, 'no orders at Level 1');
  ok(r.orders >= 1 && r.orders <= r.slots, `orders come in at Level 2+ (${r.orders} of ${r.slots}: ${r.firstItems.join(' | ')})`);
  ok(r.take === '' && r.holdChair, 'taking an order makes the company keep what it needs');
  ok(/own buildings/.test(r.boughtRefused || ''), 'bought goods can’t fill an order');
  ok(r.deliver && r.deliver.done && r.paidRight, `a taken order fills itself from what the company makes, at the order’s price (${JSON.stringify(r.deliver)})`);
  ok(r.rep === 2 && r.done === 1 && r.goneWhenDone, 'a finished order gives reputation and leaves the board');
  ok(r.lateRep === 8 && r.lateGone, 'a taken order that runs out costs 2 reputation');
  ok(r.mast.made > 0 && r.mast6[0] === 6 && Math.abs(r.mast6[1] - 1.12) < .001, `mastery counts from Level 3 and speeds buildings (${JSON.stringify(r.mast)}, Lv ${r.mast6[0]} → ×${r.mast6[1]})`);
  ok(r.saved && r.loaded, 'orders, reputation and mastery are saved');
  ok(Math.max(...r.bigItems) >= 2, `Export houses ask for several goods at once (${r.bigItems.join(',')})`);
  await p.evaluate(() => { running = true; $('#start').hidden = true; ordersOf().list = []; ordersOf().next = 0; ordersTick(); ordersTick(); const x = ordersOf().list[0]; if (x) takeOrder(x.id); openModal('orders'); });
  await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, 'shot_orders.png') });
  ok(await p.$('.card.ord') !== null, 'the Orders screen shows orders');
  await p.setViewportSize({ width: 844, height: 390 }); await p.evaluate(() => { closeModal(); resize && resize(); }); await p.waitForTimeout(400);
  const nav = await p.evaluate(() => { const r = [...document.querySelectorAll('#nav .btn')].map(b => b.getBoundingClientRect()); return { n: r.length, fits: r.every(x => x.right <= innerWidth + 1 && x.bottom <= innerHeight + 1) }; });
  ok(nav.n === 6 && nav.fits, 'six nav buttons fit a sideways phone');
  await p.screenshot({ path: path.join(OUT, 'shot_phone_nav.png') });
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 800)); process.exit(1); });
