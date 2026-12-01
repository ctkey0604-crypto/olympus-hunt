#!/usr/bin/env node
/* Brick & Coin v0.28 company management: a new company starts on Grow it, Move money works between your wallet and your
   companies (and a company a public one owns only with its owner) without changing net worth or levels, the manager
   orders read plainly, the Move money form works by tapping, and nothing runs off a sideways phone.

     python3 brick-and-coin/build.py && node brick-and-coin/test/companies_check.js [page]

   Screenshots go to test/out/. */
const { chromium } = require('playwright'); const path = require('path');
const page = process.argv[2] || path.join(__dirname, '..', 'public', 'index.html'), out = path.join(__dirname, 'out'); require('fs').mkdirSync(out, { recursive: true }); let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
(async () => { const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(require('url').pathToFileURL(path.resolve(page)).href + '?nosplash'); await p.waitForSelector('#start .title');
  const r = await p.evaluate(() => { const o = {}; WT = 1e6; worldReset(); newGame('Hartley Works', 'wood'); S.tut = TUT_DONE; S.goal = GOALS.length; S.pubTut = 1; S.grpTut = 2; S.chainTut = 1; S.ordTut = 1; S.level = 5; S.cash = 9e6;   // (v0.33: a third company takes Level 5)
   
    o.found = foundCo('Timber Co', 'wood', 2e6, 'me', 3); const [A, T] = allCos(); o.newStar = mgrStar(T);
    const nw0 = netWorth(), lv = () => allCos().map(c => withCo(c, levelValue));
    const lv0 = lv(); o.m1 = moveMoney(A, T, 1e6); o.m2 = moveMoney(T, 'wallet', 5e5); o.m3 = moveMoney('wallet', A, 2e5);
    o.cash = allCos().map(c => Math.round(c.cash)); o.wallet = Math.round(wallet());
    o.neutral = Math.abs(netWorth() - nw0) < 1 && lv().every((v, i) => Math.abs(v - lv0[i]) < 1);
    o.same = canMoveMoney(A, A); o.empty = moveMoney('wallet', T, 1e12) === '' ? 'moved' : 'refused';
    // public parent and a company it owns
    A.pub = { ticker: 'HW', total: 1e6, own: 4e5, listed: Date.now(), paid: 0, raised: 0, divr: .3, divp: .3, divt: 0, issuet: 0 };
    o.pubOut = canMoveMoney(A, 'wallet'); o.pubIn = canMoveMoney('wallet', A);
    goCo(A); o.sub = foundCo('Owned Mill', 'wheat', 5e5, 'co', 1); const O = allCos()[2];
    o.subToParent = canMoveMoney(O, A); o.parentToSub = canMoveMoney(A, O); o.subToWallet = canMoveMoney(O, 'wallet'); o.subToOther = canMoveMoney(O, T);
    o.labels = [mgrLabel(T, 'home'), mgrLabel(O, 'home'), mgrOrders(A).join('/')];
    A.pub = null; goCo(A); begin(true); return o; });
  console.log(JSON.stringify(r));
  ok(r.found === '' && r.newStar === 0, 'a new company starts with no manager (v0.29: you hire one)');
  ok(r.m1 === '' && r.m2 === '' && r.m3 === '', 'money moves company → company, company → wallet, wallet → company');
  ok(r.neutral, 'moving money never changes your net worth or any company’s level progress');
  ok(/different/.test(r.same) && r.empty === 'moved', 'a move needs two places; asking for more than there is moves what there is');
  ok(/public/.test(r.pubOut) && /public/.test(r.pubIn), 'a public company’s money doesn’t move to or from your wallet');
  ok(r.subToParent === '' && r.parentToSub === '' && /belongs to/.test(r.subToWallet) && /belongs to/.test(r.subToOther), 'a company a public one owns moves money only with its owner');
  ok(/^Send profit to /.test(r.labels[0]) && /Send profit to Hartley/.test(r.labels[1]) && r.labels[2] === 'grow', `orders read plainly (${r.labels.join(' | ')})`);
  await p.waitForTimeout(800);
  await p.evaluate(() => { for (const t of document.querySelectorAll('#toasts > *')) t.remove(); mainCo().grpHow = 0; UI.gtab = 'cos'; UI.gsel = 1; openModal('group'); });
  await p.waitForTimeout(400); await p.screenshot({ path: path.join(out, 'mgmt-laptop-0.png') });
  await p.evaluate(() => { $('#modal .sheet').scrollTop = 700; }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(out, 'mgmt-laptop-1.png') });
  // the form, by tapping: move half of Hartley Works' cash to Timber Co
  await p.evaluate(() => { $('#modal .sheet').scrollTop = 0; mainCo().grpHow = 1; UI.mv = null; renderModal(true); });
  const before = await p.evaluate(() => allCos().map(c => Math.round(c.cash)));
  await p.click('#mBody [data-pick="mv.from"][data-v="0"]'); await p.click('#mBody [data-pick="mv.to"][data-v="1"]');  await p.click('#mBody [data-act=mvgo][data-v="0.5"]'); await p.waitForTimeout(300);   // v0.31: pixel pickers
  const after = await p.evaluate(() => allCos().map(c => Math.round(c.cash)));
  ok(after[1] - before[1] > 0 && Math.abs((before[0] - after[0]) - (after[1] - before[1])) < 2000, `the Move money form moves it in one tap (${before} → ${after})`);
  const ph = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); ph.on('pageerror', e => errs.push(e.message));
  await ph.goto(require('url').pathToFileURL(path.resolve(page)).href + '?nosplash'); await ph.waitForSelector('#start .title');
  await ph.evaluate(() => { WT = 1e6; worldReset(); newGame('Hartley Works', 'wood'); S.tut = TUT_DONE; S.goal = GOALS.length; S.pubTut = 1; S.grpTut = 2; S.chainTut = 1; S.ordTut = 1; S.level = 4; S.cash = 9e6; foundCo('Timber Co', 'wood', 2e6, 'me', 3); goCo(ROOT); begin(true); });
  await ph.waitForTimeout(800); await ph.evaluate(() => { for (const t of document.querySelectorAll('#toasts > *')) t.remove(); UI.gtab = 'cos'; openModal('group'); });
  await ph.waitForTimeout(400); await ph.screenshot({ path: path.join(out, 'mgmt-phone-0.png') });
  const wide = await ph.evaluate(() => document.querySelector('#modal .sheet').scrollWidth > document.querySelector('#modal .sheet').clientWidth + 1);
  ok(!wide, 'on a sideways phone nothing runs off the side');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 600)); process.exit(1); });
