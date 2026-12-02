#!/usr/bin/env node
/* Brick & Coin v0.21 working together: supply lines move goods never money, the feed is never sold or valued, bought goods
   resell at the plain price, quality, saves, time away with lines, owners kept apart, specialities.

     python3 brick-and-coin/build.py && node brick-and-coin/test/chain_check.js [page]

   It plays the built page in a headless browser. Screenshots, if any, go to test/out/. */
const PAGE = require('path').resolve(process.argv[2] || require('path').join(__dirname, '..', 'public', 'index.html')), OUT = require('path').join(__dirname, 'out'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
  await p.goto(require('url').pathToFileURL(PAGE).href + '?nosplash'); await p.waitForSelector('#start .title');
  const r = await p.evaluate(() => { const o = {}; running = false; WT = 1e6; worldReset(); for (const k in CROWD_OWN) CROWD_OWN[k] = [0, 0, WT];
    newGame('Main Co', 'wood'); S.tut = TUT_DONE; S.goal = GOALS.length; S.level = 4; S.cash = 5e8; foundCo('Feeder', 'wood', 1e8);
    const [A, F] = allCos(); const set = (c, want, spec) => withCo(c, () => { S.level = 4; S.hqLv = HQ_COST.length; S.whLv = WH_COST.length; S.boostLeft = 0; S.mgr = { tr: 3, order: 'hold', paid: 0, t: 0 }; if (spec) setSpec(S, spec); for (const q of PIDS) S.unlocked[q] = true; let k = 0; const free = []; for (let j = 0; j < S.lots.length; j++) if (lotUnlocked(j) && !S.lots[j]) free.push(j); for (const [q, n] of Object.entries(want)) for (let m = 0; m < n; m++) S.lots[free[k++]] = { b: q, lv: 5, prog: 0, running: false, stall: '', autoBuy: true, spent: 1000 }; });
    set(A, { piano: 21, sofa: 5, steel: 7, chair: 6, iron: 8 }, 'wood'); set(F, { wood: 12, ore: 5, planks: 15, charcoal: 15 });
    o.specFirstFree = A.spec === 'wood' && A.specSet === 1;
    o.lineErr = [addLine(F, A, 'planks'), addLine(F, A, 'charcoal'), addLine(F, A, 'ore'), addLine(F, A, 'planks'), addLine(A, F, 'planks')];
    for (let t = 0; t < 5 * 300; t++) step(.2);
    o.pianoStars = stars('piano'); o.feedA = Math.round(feedOf('planks', A));
    const cash = allCos().map(c => c.cash), wal = wallet(); lineStep(1); lineStep(1); o.linesMoveNoCash = allCos().every((c, i) => c.cash === cash[i]) && wallet() === wal;
    const v0 = townValue(), wh0 = whUsed(); S.feed.piano = 1e6; o.feedNotValued = Math.abs(townValue() - v0) < 1e-6 && whUsed() === wh0; S.feed.piano = 0;
    sellAllSpare(); o.sellSpareKeepsFeed = feedOf('planks', A) > 0;
    S.whLv = WH_COST.length; S.inv = {}; S.qinv = {}; const c0 = S.cash; manualBuy('piano', 20); const paid = c0 - S.cash; const c1 = S.cash; manualSell('piano', 20); o.boughtResellLoses = S.cash - c1 < paid;
    o.qinvAfter = (S.qinv && S.qinv.piano) || 0;
    S.inv.piano = 10; S.qinv = { piano: 10 }; const pr = price('piano'), c2 = S.cash; manualSell('piano', 10); o.ownSellRatio = +((S.cash - c2) / (10 * pr)).toFixed(3); o.bonusNow = +qualBonus('piano').toFixed(3);
    const save = serialize(); o.saveHasLines = JSON.parse(save).grp.lines.length === 3; o.saveSize = save.length;
    adopt(JSON.parse(save)); const [A2, F2] = allCos(); o.loadLines = lines().length === 3 && lineOk(lines()[0]) && A2.spec === 'wood' && feedOf('planks', A2) > 0;
    const cs = allCos().map(c => c.cash); const away = offlineCatchUp(3600); o.away = away && Math.round(away.earned); o.awayBoth = allCos().every((c, i) => c.cash > cs[i]); o.awayText = awayText(away);
    A2.pub = { ticker: 'XX', own: 50000, total: 100000 }; o.crossFam = canLine(F2, A2, 'iron'); o.crossOk = lineOk(lines()[0]) && lineSold(lines()[0]);
    // v0.47: a line between different owners runs, and the receiver pays the sender the market price for what arrives
    { const L = lines()[0], LA = coById(L.a), LB = coById(L.b), ca = LA.cash, cb = LB.cash, fb = feedOf(L.p, LB); LB.cash = Math.max(LB.cash, 1e6); const cb2 = LB.cash; for (const x of lines()) x.paid = 0;
      let ga = 0, gb = 0; for (let i = 0; i < 40; i++) { withCo(LB, () => stepProduction(1, 1)); const a0 = LA.cash, b0 = LB.cash; lineStep(1); ga += LA.cash - a0; gb += b0 - LB.cash; }
      o.crossPaid = Math.round(L.paid); const all = lines().reduce((n, x) => n + (x.paid || 0), 0); o.crossCash = Math.abs(ga - all) < 1 && Math.abs(gb - all) < 1; }
    A2.pub = null;
    goCo(A2); closeCo(F2); o.closeDrops = lines().length === 0;
    const sc = specCost(A2); o.specChange = [sc > 0, setSpec(A2, 'metal') === '' && A2.spec === 'metal'];
    return o; });
  console.log(JSON.stringify(r));
  ok(r.specFirstFree, 'the first speciality is free');
  ok(r.lineErr.slice(0, 3).every(e => e === '') && r.lineErr[3] && r.lineErr[4], 'lines add; a duplicate and a reverse line are refused (' + r.lineErr.slice(3).join(' / ') + ')');
  ok(r.pianoStars === 5, 'a piano made from your own chain gets 5 stars');
  ok(r.linesMoveNoCash, 'supply lines move goods, never money');
  ok(r.feedNotValued, 'the feed isn’t company value or storage');
  ok(r.sellSpareKeepsFeed, 'Sell all spare leaves the feed alone');
  ok(r.boughtResellLoses && r.qinvAfter === 0, 'goods bought by hand resell at the plain price (no quality money)');
  ok(Math.abs(r.ownSellRatio - (1 + r.bonusNow)) < .03, `own-made goods sell for the quality price (${r.ownSellRatio} vs 1+${r.bonusNow})`);
  ok(r.saveHasLines && r.loadLines, `save and load keep lines, specialities and the feed (save ${r.saveSize} chars)`);
  ok(r.awayBoth && r.away > 0, 'an hour away with lines: both companies earn (' + r.awayText + ')');
  ok(!/same owners/.test(r.crossFam || '') && r.crossOk && r.crossPaid > 0 && r.crossCash, `a line between a public company and one that’s all yours runs, and the receiver pays market price (${r.crossPaid}; ${r.crossFam || 'can add'})`);
  ok(r.closeDrops, 'closing a company drops its lines');
  ok(r.specChange[0] && r.specChange[1], 'changing speciality later costs money');
  await p.evaluate(() => { S = ROOT; for (const c of allCos()) if (c !== S) closeCo(c); S.level = 4; S.cash = 5e8; foundCo('Timber Co', 'wood', 2e6, 'me', 3); const [A, T] = allCos(); withCo(T, () => { for (const q of ['wood', 'planks', 'charcoal']) S.unlocked[q] = true; S.lots[13] = { b: 'planks', lv: 2, prog: 0, running: false, stall: '', autoBuy: true, spent: 600 }; S.lots[14] = { b: 'wood', lv: 3, prog: 0, running: false, stall: '', autoBuy: true, spent: 600 }; }); A.lots[13] = { b: 'chair', lv: 2, prog: 0, running: false, stall: '', autoBuy: true, spent: 600 }; A.unlocked.chair = true; addLine(T, A, 'planks'); setSpec(A, 'wood'); });
  await p.evaluate(() => { $('#start').hidden = true; UI.gtab = 'lines'; openModal('group'); }); await p.waitForTimeout(600);
  const sh = await p.$('#modal .sheet'); await sh.evaluate(e => { e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(200); await p.screenshot({ path: path.join(OUT, 'shot_group.png') });
  ok(await p.$('.lnrow') !== null, 'Your companies shows the supply line');
  await p.evaluate(() => { UI.gtab = 'cos'; renderModal(true); }); await p.waitForTimeout(200);
  ok((await p.$$('[data-act=spec]')).length >= 5, 'and the speciality buttons');
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 800)); process.exit(1); });
