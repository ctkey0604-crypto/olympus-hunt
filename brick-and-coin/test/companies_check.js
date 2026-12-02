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

  console.log('Loans between companies (v0.46)');
  const ln = await p.evaluate(() => { const o = {}; running = false; WT = 1e6; worldReset(); newGame('Hartley Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length, pubTut: 1, grpTut: 2, chainTut: 1, ordTut: 1, grpHow: 1 }); S.level = 5; S.cash = 2e7;
    foundCo('Timber Co', 'wood', 2e6, 'me', 1); const [A, B] = allCos();
    A.pub = { ticker: 'HW', own: 7e5, total: 1e6 }; B.pub = { ticker: 'TC', own: 6e5, total: 1e6 };   // both public: Move money can't
    o.move = canMoveMoney(A, B); goCo(A);
    const nw0 = netWorth(), v0 = allCos().map(c => withCo(c, companyValue)), l0 = allCos().map(c => withCo(c, levelValue)), a0 = A.cash, b0 = B.cash;
    o.lend = lend(A, B, 5e6); o.moved = [Math.round(a0 - A.cash), Math.round(B.cash - b0)];
    o.neutral = Math.abs(netWorth() - nw0) < 1 && allCos().every((c, i) => Math.abs(withCo(c, companyValue) - v0[i]) < 1 && Math.abs(withCo(c, levelValue) - l0[i]) < 1);
    o.owes = [Math.round(icLent(A)), Math.round(icOwed(B))];
    o.sell = canSell(B); o.close = (() => { B.pub = null; const e = closeCo(B); B.pub = { ticker: 'TC', own: 6e5, total: 1e6 }; return e; })();
    // an hour of interest: Timber Co pays Hartley Works 1% of it
    const ac = A.cash, bc = B.cash; withCo(B, () => icInterest(3600)); o.interest = [Math.round(A.cash - ac), Math.round(bc - B.cash)];
    o.half = icRepay(0, 2.5e6); o.left = Math.round(icOwed(B)); o.all = icRepay(0, Infinity); o.gone = icLoans().length;
    o.self = canLend(A, A); A.pub = null; B.pub = null; o.priv = canLend(A, B);
    return o; });
  console.log('  ' + JSON.stringify(ln));
  ok(/public/.test(ln.move) && ln.lend === '' && ln.moved.join() === '5000000,5000000', 'between two public companies, Move money says no, but one can lend to the other: the money arrives at once');
  ok(ln.neutral && ln.owes.join() === '5000000,5000000', 'lending changes no net worth, no company’s value and no level: the loan is in both');
  ok(/loans/.test(ln.sell) && /loans/.test(ln.close), 'a company with loans can’t be sold or closed until they’re settled');
  ok(ln.interest.join() === '50000,50000', `the borrower pays 1% an hour, to the lender (${ln.interest})`);
  ok(ln.half === '' && ln.left === 2500000 && ln.all === '' && ln.gone === 0, 'it pays back half, then the rest, and the loan is gone');
  ok(/different/.test(ln.self) && /Move money/.test(ln.priv), 'no loan to itself, nor where Move money works');
  await p.evaluate(() => { const [A, B] = allCos(); A.pub = { ticker: 'HW', own: 7e5, total: 1e6 }; B.pub = { ticker: 'TC', own: 6e5, total: 1e6 }; A.cash = 4e6; goCo(A); begin(true); UI.gtab = 'cos'; UI.gsel = 0; UI.ic = null; openModal('group'); });
  await p.waitForTimeout(300); await p.click('#mBody [data-act=iclend][data-v="0.5"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => icOwed(allCos()[1]) > 1e6 && /owes/.test($('#mBody').textContent)), 'the Lend card works by tapping, and lists the loan');
  await p.evaluate(() => [...document.querySelectorAll('#mBody h3')].find(h => /Lend between/.test(h.textContent)).scrollIntoView()); await p.screenshot({ path: path.join(out, 'mgmt-loans.png') });
  await p.click('#mBody [data-act=icpay][data-v="1"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => icLoans().length === 0), 'and Pay back all settles it');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 600)); process.exit(1); });
