#!/usr/bin/env node
/* Brick & Coin v0.24 investors pay in parts (stands in for the server): a quarter now, the rest as the company earns, value and
   levels unchanged, new shares later, going private.

     python3 brick-and-coin/build.py && node brick-and-coin/test/investors_check.js [page]

   It plays the built page in a headless browser. Screenshots, if any, go to test/out/. */
const PAGE = require('path').resolve(process.argv[2] || require('path').join(__dirname, '..', 'public', 'index.html')), OUT = require('path').join(__dirname, 'out'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
  await p.goto(require('url').pathToFileURL(PAGE).href + '?nosplash'); await p.waitForSelector('#start .title');
  const r = await p.evaluate(async () => { const o = {}; running = false; WT = 1e6; worldReset();
    newGame('Float Co', 'wood'); S.tut = TUT_DONE; S.goal = GOALS.length; S.level = 3; S.cash = 2e6; S.hqLv = HQ_COST.length; S.whLv = 4;
    for (const q of ['planks', 'chair']) S.unlocked[q] = true;
    const put = (i, b2, lv) => { S.lots[i] = { b: b2, lv, prog: 0, running: false, stall: '', autoBuy: true, spent: 1000 }; };
    for (let i = 12; i < 20; i++) put(i, i % 2 ? 'chair' : 'planks', 5);
    for (let t = 0; t < 120 * 5; t++) step(.2);
    // stand in for the server: a 90% IPO raising $9M
    NET.token = 'x'; NET.lastSave = 1; const raised = 9e6;
    netCall = async (path) => { if (path === '/ipo') return { ticker: 'FLT', raised, mine: { ticker: 'FLT', total: 1e6, own: 1e5, listed: Date.now(), paid: 0, raised, divr: .3, divp: .3, divt: 0, issuet: Date.now() } }; if (path === '/float') return { cash: 1e6, mine: { ...S.pub } }; throw new Error('no ' + path); };
    netSaveNow = () => {}; saveLocal = () => true;
    const cash0 = S.cash, v0 = companyValue(), lv0 = levelValue();
    ipoPick().f = 90; o.msg = await pubGoPublic();
    o.cashNow = Math.round(S.cash - cash0); o.held = Math.round(ipoHeld()); o.valueKeeps = Math.round(companyValue() - v0 - raised); o.levelKeeps = Math.round(levelValue() - lv0);
    // it comes through as the company earns, and a bit each minute
    const h0 = ipoHeld(), c1 = S.cash; for (let t = 0; t < 10 * 300; t++) step(.2); o.after10 = Math.round(h0 - ipoHeld());
    o.valueNotLost = Math.abs(companyValue() - (v0 + raised)) < v0 * .5 + 1e6;
    // selling more shares later: also in parts
    S.pub.issuet = 0; const hb = ipoHeld(), cb = S.cash; await pubFloat(.95); o.floatNow = Math.round(S.cash - cb); o.floatHeld = Math.round(ipoHeld() - hb);
    // private again: whatever is held comes through at once
    S.pub = null; const hc = ipoHeld(), cc = S.cash; step(1); step(1); o.privateAll = ipoHeld() === 0 && S.cash - cc >= hc - 1;
    // saved
    o.saveHas = 'ipoHeld' in JSON.parse(serialize());
    return o; });
  console.log(JSON.stringify(r));
  ok(r.cashNow === 2250000 && r.held === 6750000, `a $9M IPO: a quarter now (${r.cashNow}), the rest held (${r.held})`);
  ok(Math.abs(r.valueKeeps) < 2 && Math.abs(r.levelKeeps) < 2, 'company value includes the held money, and the IPO still doesn’t open a level');
  ok(r.after10 > 6750000 * .02 && r.after10 < 6750000, `ten minutes of earning release part of it (${r.after10})`);
  ok(r.valueNotLost, 'the company’s value doesn’t drop as it comes through');
  ok(r.floatNow === 250000 && r.floatHeld === 750000, 'new shares sold later: also a quarter now');
  ok(r.privateAll, 'a company that goes private gets the rest at once');
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 800)); process.exit(1); });
