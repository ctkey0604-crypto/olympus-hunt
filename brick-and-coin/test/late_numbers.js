#!/usr/bin/env node
/* Brick & Coin The late game in numbers (prints, doesn't pass or fail): a chain against buying inputs, and maxed towns alone, with
   a feeder and supply lines, and three or four towns. LATE_GAME targets: chain >= 1.3x, 2nd town +80%, 3rd town +50%.

     python3 brick-and-coin/build.py && node brick-and-coin/test/late_numbers.js [page]

   It plays the built page in a headless browser. Screenshots, if any, go to test/out/. */
const PAGE = require('path').resolve(process.argv[2] || require('path').join(__dirname, '..', 'public', 'index.html')), OUT = require('path').join(__dirname, 'out'); require('fs').mkdirSync(OUT, { recursive: true });
// v0.21 targets: a chain across your towns against buying inputs, and what a 2nd and 3rd town add (with supply lines)
const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto(require('url').pathToFileURL(PAGE).href + '?nosplash'); await p.waitForSelector('#start .title');
  console.log('## a lot for a lot at Level 4 (bulk + quality): one building fed by the market, or a whole chain of its own');
  console.log(JSON.stringify(await p.evaluate(() => { newGame("X", "wood"); S.level = 4; S.boostLeft = 0; const out = [];
    for (const q of ['piano', 'car', 'hamper']) { const lots = {}; const want = (r, perMin) => { const P = PRODUCTS[r], cap = P.out * 60 / P.sec * (r === q ? 1 : bulkMult(r)); lots[r] = (lots[r] || 0) + perMin / cap; for (const k in P.rec) want(k, perMin / P.out * P.rec[k]); };
      const P = PRODUCTS[q], pm = P.out * 60 / P.sec; want(q, pm); let n = 0, up = 0; for (const k in lots) { n += lots[k]; up += lots[k] * UPKEEP[tierOf(k)]; }
      let buy = 0; for (const r in P.rec) buy += P.rec[r] * PRODUCTS[r].base * FACTORY_MARKUP;
      const alone = (P.out * P.base - buy) * 60 / P.sec - UPKEEP[tierOf(q)], chain = P.out * P.base * (1 + QUAL_BONUS[4]) * 60 / P.sec - up;
      out.push({ q, lotsForChain: +n.toFixed(2), chainPerLot: Math.round(chain / n), alonePerLot: Math.round(alone), chainVsBuying: +((chain / n) / alone).toFixed(2) }); } return out; })));
  const run = (towns, lns) => p.evaluate(({ towns, lns }) => { running = false; WT = 1e6; worldReset(); for (const k in CROWD_OWN) delete CROWD_OWN[k]; NET.flow = {}; NET.crowd = {};
    newGame('A', 'wood'); S.tut = TUT_DONE; S.goal = GOALS.length; S.level = 4; S.cash = 1e9;
    for (let i = 1; i < towns.length; i++) { const e = foundCo('T' + i, 'wood', 1e8); if (e) return e; }
    const cos = allCos();
    cos.forEach((c, i) => withCo(c, () => { S.level = 4; S.hqLv = HQ_COST.length; S.hqPart = null; S.whLv = WH_COST.length; S.boostLeft = 0; S.cash = 1e8; S.mgr = { tr: 3, order: 'hold', paid: 0, t: 0 }; if (towns[i].spec) { S.spec = towns[i].spec; } for (const q of PIDS) S.unlocked[q] = true;
      const want = towns[i].lots, free = []; for (let j = 0; j < S.lots.length; j++) if (lotUnlocked(j) && !S.lots[j]) free.push(j);
      let k = 0; for (const [q, n] of Object.entries(want)) for (let m = 0; m < n && k < free.length; m++) S.lots[free[k++]] = { b: q, lv: 5, prog: 0, running: false, stall: '', autoBuy: true, spent: 0 };
      if (towns[i].fill) while (k < free.length) S.lots[free[k++]] = { b: towns[i].fill[k % towns[i].fill.length], lv: 5, prog: 0, running: false, stall: '', autoBuy: true, spent: 0 }; }));
    for (const [a, b2, q] of lns) { const e = addLine(cos[a], cos[b2], q); if (e) return 'line: ' + e; }
    for (let t = 0; t < 10 * 300; t++) step(.2);
    const c0 = cos.map(c => c.cash), f0 = cos.map(c => c.mgr ? c.mgr.paid : 0);
    for (let t = 0; t < 15 * 300; t++) step(.2);
    return { perMin: cos.map((c, i) => Math.round((c.cash - c0[i] + ((c.mgr ? c.mgr.paid : 0) - f0[i])) / 15)), quality: cos.map(c => withCo(c, () => [...activeProducts()].filter(q => stars(q) >= 0).map(q => q + ':' + stars(q)).join(' '))), lines: lines().map(L => PRODUCTS[L.p].name + ' ' + Math.round(L.rate * 60) + '/min short ' + Math.round(L.short * 60)) };
  }, { towns, lns });
  const top = { lots: { piano: 10, car: 10, hamper: 9, sofa: 9, tools: 9 } };
  const pianoTop = { lots: { piano: 21, sofa: 5, steel: 7, chair: 6, iron: 8 }, spec: 'wood' };
  const feeder = { lots: { wood: 12, ore: 5, planks: 7, charcoal: 6, wheat: 0 }, fill: ['planks', 'charcoal'] };
  const foodTop = { lots: { hamper: 22, canned: 9, lunchbox: 6, books: 6, pasta: 4 }, spec: 'food' };
  const foodFeed = { lots: { bread: 8, paper: 12, flour: 8, iron: 8, wheat: 11 } };
  const show = (n, r) => console.log(n.padEnd(46), JSON.stringify(r.perMin || r), r.perMin ? 'total ' + r.perMin.reduce((a, x) => a + x, 0) : '', r.quality ? '\n   quality ' + JSON.stringify(r.quality) + '\n   lines ' + JSON.stringify(r.lines) : '');
  console.log('\n## towns, all maxed, $ a minute (factories only)');
  show('one town (5 top products)', await run([top], []));
  show('one town (piano chain, buys the rest)', await run([pianoTop], []));
  show('piano town + a feeder town with lines', await run([pianoTop, feeder], [[1, 0, 'planks'], [1, 0, 'charcoal'], [1, 0, 'ore']]));
  show('+ a hamper town fed by a 4th', await run([pianoTop, feeder, foodTop, foodFeed], [[1, 0, 'planks'], [1, 0, 'charcoal'], [1, 0, 'ore'], [3, 2, 'bread'], [3, 2, 'paper'], [3, 2, 'flour'], [3, 2, 'iron']]));
  show('piano + feeder + hamper town (buys its inputs)', await run([pianoTop, feeder, foodTop], [[1, 0, 'planks'], [1, 0, 'charcoal'], [1, 0, 'ore']]));
  await b.close(); })().catch(e => { console.log('STOPPED', e.message.slice(0, 800)); process.exit(1); });
