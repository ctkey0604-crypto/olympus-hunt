#!/usr/bin/env node
/* Brick & Coin Your companies share one market: one maxed town against copies of it, and against a town making what it buys.

     python3 brick-and-coin/build.py && node brick-and-coin/test/copies_numbers.js [page]

   It plays the built page in a headless browser. Screenshots, if any, go to test/out/. */
const PAGE = require('path').resolve(process.argv[2] || require('path').join(__dirname, '..', 'public', 'index.html')), OUT = require('path').join(__dirname, 'out'); require('fs').mkdirSync(OUT, { recursive: true });
// do your companies share a market? one maxed town against the same town copied, and against towns that make different things. $ a minute, factories only
const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch(), p = await b.newPage(); await p.goto(require('url').pathToFileURL(PAGE).href + '?nosplash'); await p.waitForSelector('#start .title');
  const run = sets => p.evaluate(sets => { running = false; WT = 1e6; worldReset(); for (const k in CROWD_OWN) delete CROWD_OWN[k]; NET.flow = {}; NET.crowd = {}; newGame('A', 'wood'); S.tut = TUT_DONE; S.goal = GOALS.length; S.level = 4; S.cash = 1e9; for (let i = 1; i < sets.length; i++) { const e = foundCo('C' + i, 'wood', 1e8); if (e) return e; } allCos().forEach((c, i) => withCo(c, () => { S.level = 4; S.hqLv = HQ_COST.length; S.hqPart = null; S.whLv = WH_COST.length; S.boostLeft = 0; S.cash = 1e8; S.mgr = { tr: 3, order: 'hold', paid: 0, t: 0 }; for (const q of PIDS) S.unlocked[q] = true; let k = 0; for (let j = 0; j < S.lots.length; j++) if (lotUnlocked(j) && !S.lots[j]) S.lots[j] = { b: sets[i][k++ % sets[i].length], lv: 5, prog: 0, running: false, stall: '', autoBuy: true, spent: 0 }; })); for (let t = 0; t < 10 * 300; t++) step(.2); const c0 = allCos().map(c => c.cash), f0 = allCos().map(c => c.mgr.paid); for (let t = 0; t < 15 * 300; t++) step(.2); return allCos().map((c, i) => Math.round((c.cash - c0[i] + (c.mgr.paid - f0[i])) / 15)); }, sets);
  const top = ['piano', 'car', 'hamper', 'sofa', 'tools'], mid = ['steel', 'canned', 'books', 'lunchbox', 'iron'];
  for (const [n, s] of [['one town', [top]], ['the same town twice', [top, top]], ['the same town three times', [top, top, top]], ['top town + a town making what it buys', [top, mid]]]) { const r = await run(s); console.log(n.padEnd(40), JSON.stringify(r), 'total', Array.isArray(r) ? r.reduce((a, x) => a + x, 0) : r); }
  await b.close(); })().catch(e => { console.log('STOPPED', e.message.slice(0, 500)); process.exit(1); });
