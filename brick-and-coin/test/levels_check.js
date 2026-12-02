#!/usr/bin/env node
/* Brick & Coin v0.23 Levels 5 to 10, the Bank and landmarks: the shared world still stops at 4, perks, loans never open a level,
   landmark stages, bought goods and public companies kept out, saves, the map and the panels.

     python3 brick-and-coin/build.py && node brick-and-coin/test/levels_check.js [page]

   It plays the built page in a headless browser. Screenshots, if any, go to test/out/. */
const PAGE = require('path').resolve(process.argv[2] || require('path').join(__dirname, '..', 'public', 'index.html')), OUT = require('path').join(__dirname, 'out'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const dir = path.join(__dirname, 'out'); require('fs').mkdirSync(dir, { recursive: true });
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => { console.log('PAGEERROR', e.message); fails++; });
  await p.goto(require('url').pathToFileURL(PAGE).href + '?nosplash'); await p.waitForSelector('#start .title');
  const r = await p.evaluate(() => { const o = {}; running = false; WT = 1e6; worldReset();
    newGame('Tycoon Co', 'wood'); S.tut = TUT_DONE; S.goal = GOALS.length; S.level = 4; S.cash = 3e6;
    o.simStill4 = MAX_LEVEL === 4 && simLevel(1e12) === 4;
    // levels past 4 open with the company's value
    S.cash = 6e6; checkLevel(); o.l5 = S.level; S.cash = 2e8; checkLevel(); o.l7 = S.level;
    o.perks = [ordExtraSlots(), ordSize(), crowdOwnShare(), +mastBoost().toFixed(1)];
    // the Bank: borrowing doesn't move value or levels; interest costs
    const v0 = townValue(), lv0 = levelValue(), room = loanRoom(); o.borrowErr = borrow(room); o.owe = Math.round(loanOf());
    o.borrowNeutral = Math.abs(townValue() - v0) < 1 && Math.abs(levelValue() - lv0) < 1; o.cappedAt30 = Math.abs(room - .3 * v0) < 1;
    const c0 = S.cash; payInterest(60); o.interestMin = Math.round(c0 - S.cash); o.expect = Math.round(o.owe * LOAN_RATE);
    o.again = borrow(1e6); repay(Infinity); o.paidOff = !loanOf();
    // landmarks: the Clock Tower
    const L = LANDMARKS[0], need = L.stages[0]; o.open = lmOpen(L);
    S.inv = {}; S.qinv = {}; S.whLv = WH_COST.length;
    for (const q in need.goods) { S.inv[q] = need.goods[q]; S.qinv[q] = need.goods[q]; }
    S.cash = 2e6; const sp0 = bldSpeed('wood'), lvv = levelValue();
    o.give = lmGive('clock'); o.stage = lmStage('clock'); o.speedUp = +(bldSpeed('wood') / sp0).toFixed(3); o.lvKeeps = Math.abs(levelValue() - lvv) < 50; o.lvDiff = Math.round(levelValue() - lvv);
    // v0.47: bought goods count too (the owner: "allow players to buy items to make the landmarks")
    S.inv.sofa = 100; S.qinv.sofa = 0; S.cash = 1e5; const g2 = lmGive('clock'); o.boughtGoods = (lmPart('clock').goods.sofa || 0) > 0;
    // bought ones go first: what your buildings made stays
    { const P = lmPart('clock'), left = LANDMARKS[0].stages[1].goods.sofa - (P.goods.sofa || 0); S.inv.sofa = left + 10; S.qinv.sofa = 10; lmGive('clock'); o.boughtFirst = [Math.round(S.inv.sofa || 0), Math.round(S.qinv.sofa || 0)].join(); }
    S.inv = {}; S.qinv = {};
    // v0.43: and when that's all there is, it says so (it used to say only "Nothing to put in yet")
    { const c0 = S.cash; S.cash = 0; lmPart('clock').cash = LANDMARKS[0].stages[1].cash; o.boughtWhy = lmGive('clock').err; lmPart('clock').cash = 1e5; S.cash = c0; }
    // v0.30: a public company pays at most its fair share (its part of what all your companies are worth); if it's all you own, all of it
    S.cash = 5e6; foundCo('Second Co', 'wood', 1e6); const pubCo = allCos()[1]; pubCo.pub = { ticker: 'SC', own: 50000, total: 100000 }; goCo(pubCo);
    const share = lmShare(pubCo), c1 = pubCo.cash; o.pubGive = lmGive('clock').err; o.share = Math.round(share * 1000) / 1000; o.pubPaid = Math.round(c1 - pubCo.cash); o.pubShould = Math.round(Math.min(c1, LANDMARKS[0].stages[1].cash * share));
    o.pubAgain = lmGive('clock').err; goCo(ROOT); pubCo.pub = null; o.mineAfter = lmGive('clock').err === '' && lmPart('clock').cash > o.pubPaid;
    closeCo(pubCo); ROOT.pub = { ticker: 'RT', own: 60000, total: 100000 }; o.onlyShare = lmShare(ROOT); ROOT.pub = null;
    // v0.44: every company public: the fair share can't hold (nobody's left to pay the rest), so the public ones pay it all
    { const st0 = lmStage('clock'); foundCo('Tiny Co', 'ore', 3e4, 'me', 1); const [A, B] = allCos(); A.pub = { ticker: 'AA', own: 7e5, total: 1e6 }; B.pub = { ticker: 'BB', own: 6e5, total: 1e6 };
      const nd = LANDMARKS[0].stages[st0]; for (const q in nd.goods) { A.inv[q] = nd.goods[q]; A.qinv[q] = nd.goods[q]; } A.cash = nd.cash * 2; B.cash = 0;
      goCo(A); const g = lmGive('clock'); o.allPub = { done: g.done, st: lmStage('clock') - st0, err: g.err };
      // and a stage that's full but unfinished (as old saves could have) finishes on the next tap
      const p2 = lmPart('clock'), n2 = LANDMARKS[0].stages[p2.st]; p2.cash = n2.cash; p2.goods = { ...n2.goods }; B.pub = null; const st1 = lmStage('clock'); A.cash = 0; for (const q in A.inv) A.inv[q] = 0;
      const g2 = lmGive('clock'); o.fullDone = g2.done && lmStage('clock') === st1 + 1; A.pub = null; goCo(ROOT); closeCo(B); lmPart('clock').st = st0; lmPart('clock').cash = 0; lmPart('clock').goods = {}; }
    // save and load
    const sv = JSON.parse(serialize()); adopt(sv); o.saved = lmStage('clock') === 1 && ROOT.level === 7;
    // ten levels' worth of goals, at the end
    o.goals = GOALS.length; o.lastGoal = GOALS[GOALS.length - 1].text;
    return o; });
  console.log(JSON.stringify(r));
  ok(r.simStill4, 'the shared world (simulated companies) still stops at Level 4');
  ok(r.l5 === 5 && r.l7 === 7, `levels go past Gold Hill ($6M → ${r.l5}, $200M → ${r.l7})`);
  ok(r.perks.join() === '1,1.5,1,1', `the Harbour perks apply (${r.perks})`);
  ok(r.borrowErr === '' && r.cappedAt30 && r.borrowNeutral, `the Bank lends 30% of what it's worth (${r.owe}), and borrowing doesn't change value or levels`);
  ok(Math.abs(r.interestMin - r.expect) <= 1, `interest is 3% an hour, by the minute (${r.interestMin}/min)`);
  ok(/won’t lend/.test(r.again) && r.paidOff, 'no lending past 30%, and a loan can be paid off');
  ok(r.open && r.give.done && r.stage === 1, 'a landmark stage finishes with its cash and goods');
  ok(Math.abs(r.speedUp - 1.03) < .001 && r.lvKeeps, `the Clock Tower's first stage makes every building 3% faster (${r.speedUp}), and what went in still counts toward levels`);
  ok(r.boughtGoods, 'bought goods go into a landmark (v0.47)');
  ok(r.boughtFirst === '10,10', `bought ones go in first; what your buildings made stays (${r.boughtFirst})`);
  ok(r.pubGive === '' && r.share > 0 && r.share < 1 && Math.abs(r.pubPaid - r.pubShould) <= 1, `a public company pays its fair share of a stage (${Math.round(r.share * 100)}%: ${r.pubPaid})`);
  ok(/put in its share/.test(r.pubAgain || '') && r.mineAfter, 'and no more: the rest comes from your companies that are all yours');
  ok(r.onlyShare === 1, 'a public company that’s all you own can pay for all of it');
  ok(/no .*in storage: make them, or buy them at the Market/.test(r.boughtWhy) && /Store goods for it/.test(r.boughtWhy), `when nothing’s there, it says to make or buy it: “${r.boughtWhy}”`);
  ok(r.allPub.done && r.allPub.st === 1, `with every company public, a big one pays it all and the stage finishes (${JSON.stringify(r.allPub)})`);
  ok(r.fullDone, 'a stage that’s full but unfinished finishes on the next tap');
  ok(r.saved, 'landmarks and levels past 4 are saved');
  // the map: landmarks north of town
  await p.evaluate(() => { const L = LANDMARKS; ROOT.level = 9; for (const x of L) lmPart(x.id); lmPart('clock').st = 3; lmPart('station').st = 2; lmPart('opera').st = 1; lmPart('hall').st = 0; lmPart('tower').st = 3; S = ROOT; for (const c of allCos()) if (c !== S) closeCo(c); begin(true); });
  await p.waitForTimeout(800);
  await p.evaluate(() => { centerOn(TX + 240, TY - 60); CAM.s = Math.max(CAM.s, 2); resize && resize(); centerOn(TX + 240, TY - 60); });
  await p.waitForTimeout(500); await p.screenshot({ path: path.join(dir, 'shot_landmarks.png') });
  await p.evaluate(() => selectLot(201)); await p.waitForTimeout(500); await p.screenshot({ path: path.join(dir, 'shot_landmark_panel.png') });
  ok(await p.$('[data-act=lmgive]') !== null, 'tapping a landmark opens its panel');
  await p.evaluate(() => selectLot(HQ_LOT)); await p.waitForTimeout(400);
  ok(await p.evaluate(() => /Grand Exchange/.test($('#side').textContent) && /The Bank/.test($('#side').textContent)), 'the HQ lists the level perks and the Bank');
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 800)); process.exit(1); });
