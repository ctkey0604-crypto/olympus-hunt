#!/usr/bin/env node
/* Brick & Coin investors' money (stands in for the server). v0.30: an IPO sells at most 49%, investors set the price (10% under
   what it's worth, the bank keeps 5%) and pay all at once; value and levels unchanged; selling more later stops at 49%; a company
   sold past 49% before (v0.18-v0.29) can buy back but not sell more; money held from a v0.24-v0.29 sale still comes through as
   the company earns, and all at once if it goes private.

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
    // the quote: asking for 90% (an old setting) quotes 49%, at 10% under the value, less the bank's 5%
    ipoPick().f = 90; const q = ipoQuote(); o.quoteOut = Math.round(q.out * 1000) / 1000; o.quoteOk = Math.abs(q.raised - q.fair * (.49 / .51) * .9 * .95) < 1; o.quoteX = Math.round(q.raised / companyValue() * 100) / 100;
    // stand in for the server: a 40% IPO raising $1.2M
    NET.token = 'x'; NET.lastSave = 1; const raised = 1.2e6; let asked = null;
    netCall = async (path, body) => { asked = body; if (path === '/ipo') return { ticker: 'FLT', raised, mine: { ticker: 'FLT', total: 166667, own: 1e5, listed: Date.now(), paid: 0, raised, divr: .3, divp: .3, divt: 0, issuet: Date.now() } }; if (path === '/float') return { cash: body.f > 1 - ownFrac() ? 2e5 : -1e5, mine: { ...S.pub } }; throw new Error('no ' + path); };
    netSaveNow = () => {}; saveLocal = () => true;
    const cash0 = S.cash, v0 = companyValue(), lv0 = levelValue();
    ipoPick().f = 40; o.msg = await pubGoPublic(); o.sent = { f: asked.f, m: asked.m };
    o.cashNow = Math.round(S.cash - cash0); o.held = Math.round(ipoHeld()); o.valueKeeps = Math.round(companyValue() - v0 - raised); o.levelKeeps = Math.round(levelValue() - lv0);
    // selling more later: all at once, and never past 49%
    S.pub.issuet = 0; const cb = S.cash; await pubFloat(.45); o.floatNow = Math.round(S.cash - cb);
    try { await pubFloat(.6); o.over = 'sold'; } catch (e) { o.over = e.message; }
    // a company that sold 90% before v0.30: it can buy back, not sell more
    S.pub = { ...S.pub, total: 1e6, own: 1e5 };
    try { await pubFloat(.95); o.oldMore = 'sold'; } catch (e) { o.oldMore = e.message; }
    try { o.oldBack = await pubFloat(.8); } catch (e) { o.oldBack = 'refused: ' + e.message; }
    // money held from a sale before v0.30 still comes through as it earns
    S.pub = { ...S.pub, total: 166667, own: 1e5 }; S.ipoHeld = 1e6; const h0 = ipoHeld(); for (let t = 0; t < 10 * 300; t++) step(.2); o.after10 = Math.round(h0 - ipoHeld());
    // private again: whatever is held comes through at once
    S.pub = null; const hc = ipoHeld(), cc = S.cash; step(1); step(1); o.privateAll = ipoHeld() === 0 && S.cash - cc >= hc - 1;
    return o; });
  console.log(JSON.stringify(r));
  ok(r.quoteOut === .49 && r.quoteOk, `at most 49% is sold, at 10% under the value less 5%: about ${r.quoteX}× the company’s worth at most`);
  ok(r.sent.f === .4 && r.sent.m == null, 'the game asks the server for no price of its own: investors set it');
  ok(r.cashNow === 1200000 && r.held === 0, `the money comes all at once (${r.cashNow})`);
  ok(Math.abs(r.valueKeeps) < 2 && Math.abs(r.levelKeeps) < 2, 'company value includes it, and the IPO doesn’t open a level');
  ok(r.floatNow === 200000 && /at most 49%/.test(r.over), `selling more later: all at once, and never past 49% (${r.over})`);
  ok(/at most 49%/.test(r.oldMore) && /Bought shares back/.test(r.oldBack), 'a company sold past 49% before can buy back, but not sell more');
  ok(r.after10 > 0 && r.after10 < 1e6, `money held from an earlier sale still comes through as it earns (${r.after10} in ten minutes)`);
  ok(r.privateAll, 'a company that goes private gets the rest at once');
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 800)); process.exit(1); });
