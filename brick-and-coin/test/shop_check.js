#!/usr/bin/env node
/* Brick & Coin v0.35: the Business shop, the Market's buy and sell amounts, and offers for a company that isn't public (the
   game's side; the server's is in server_check.js).

     python3 brick-and-coin/build.py && node brick-and-coin/test/shop_check.js [page]

   Screenshots go to test/out/ (shop_*.png). */
const { chromium } = require('playwright'); const path = require('path');
const page = process.argv[2] || path.join(__dirname, '..', 'public', 'index.html'), out = path.join(__dirname, 'out'); require('fs').mkdirSync(out, { recursive: true }); let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const url = require('url').pathToFileURL(path.resolve(page)).href + '?nosplash';
const fresh = () => { running = false; WT = 1e6; worldReset(); for (const k in CROWD_OWN) delete CROWD_OWN[k]; newGame('Hartley Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length, pubTut: 1, grpTut: 2, chainTut: 1, ordTut: 1, grpHow: 1 }); };
(async () => { const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForSelector('#start .title'); await p.evaluate(`window.fresh = ${fresh.toString()}`);

  console.log('Business shop');
  const r = await p.evaluate(() => { const o = {}; fresh(); S.level = 4; S.cash = 2e7;
    o.found = foundCo('Small Co', 'wheat', 1e5, 'me', 1); const [A, T] = allCos(); goCo(A);
    o.small = Math.round(shopPrice(T, 'sales')); o.big = +(shopPrice(A, 'sales') / withCo(A, townValue)).toFixed(3);
    o.lv2 = Math.round(withCo(T, () => shopPrice(T, 'upkeep')));
    // effects, before and after, in the first company
    for (let i = 0; i < 6; i++) build(i < 3 ? [7, 8, 9][i] : [10, 11, 12][i - 3], 'wood');
    const lot = S.lots.findIndex(l => l && l.b === 'wood'), l = S.lots[lot];
    const before = { up: upkeepPerMin(l), sp: bldSpeed('wood'), mk: factoryMarkup(), lv: levelValue() };
    S.market.wood.sat = 0; const r0 = sellGoods('wood', 10); S.market.wood.sat = 0;
    const lv0 = levelValue(); o.e = ['sales', 'supply', 'upkeep', 'speed'].map(k => shopBuy(S, k)).join('|'); o.lvMove = Math.round(levelValue() - lv0);
    S.market.wood.sat = 0; const r1 = sellGoods('wood', 10); S.market.wood.sat = 0;
    o.sell = +(r1 / r0).toFixed(3); o.mk = +factoryMarkup().toFixed(3); o.up = +(upkeepPerMin(l) / before.up).toFixed(3); o.sp = +(bldSpeed('wood') / before.sp).toFixed(3);
    o.lv = ['sales', 'supply', 'upkeep', 'speed'].map(k => shopLv(S, k)).join('');
    shopBuy(S, 'sales'); shopBuy(S, 'sales'); o.max = shopBuy(S, 'sales'); o.sales3 = shopLv(S, 'sales');
    // all companies: each pays from its own cash; one that can't is skipped
    const c0 = [A.cash, T.cash]; o.all = shopBuyAll('speed'); o.paid = [Math.round(c0[0] - A.cash), Math.round(c0[1] - T.cash)]; o.speedLv = [shopLv(A, 'speed'), shopLv(T, 'speed')];
    T.cash = 10; o.short = shopAllQuote('upkeep'); o.allAgain = shopBuyAll('upkeep'); o.upkLv = [shopLv(A, 'upkeep'), shopLv(T, 'upkeep')];
    // it saves
    const sv = JSON.parse(serialize()); o.saved = sv.shop && sv.shop.sales === 3 && sv.grp.cos[0].shop && sv.grp.cos[0].shop.speed === 1;
    return o; });
  console.log('  ' + JSON.stringify(r));
  ok(r.found === '' && r.small === 5000, `a small company’s first level costs the least ($${r.small})`);
  ok(r.big === .02, `a bigger one’s costs 2% of what it’s worth (${r.big})`);
  ok(r.e === '|||' && r.lv === '1111', 'one level of each, paid from the company’s cash');
  ok(r.sell === 1.02, `the sales team sells for 2% more (${r.sell})`);
  ok(r.mk === 1.12, `the bulk buyer: factories pay 12% over, not 15% (${r.mk})`);
  ok(r.up === .85, `the maintenance crew: 15% less upkeep (${r.up})`);
  ok(r.sp === 1.03, `automation: 3% faster (${r.sp})`);
  ok(Math.abs(r.lvMove) <= 1, `buying doesn’t set the next level back (${r.lvMove})`);
  ok(r.sales3 === 3 && /all three/.test(r.max), 'three levels at most');
  ok(r.all === '' && r.paid[0] > 0 && r.paid[1] > 0 && r.speedLv.join() === '2,1', `All companies: each pays its own ($${r.paid.join(', $')}) and goes up a level`);
  ok(r.short.n === 1 && r.short.short === 1 && r.upkLv.join() === '2,0', 'a company that can’t pay is skipped');
  ok(r.saved, 'the levels are saved, for every company');

  console.log('The Market: how many at a time');
  const m = await p.evaluate(() => { const o = {}; fresh(); S.cash = 50; S.level = 2; begin(true); running = false; openModal('market');
    o.def = $('#mBody [data-act=buy]').dataset.q; $('#mBody [data-act=mktq][data-v="500"]').click(); renderModal();
    o.q500 = [...document.querySelectorAll('#mBody [data-act=buy]')].every(b => b.dataset.q === '500' && /Buy 500/.test(b.textContent));
    o.saved = mainCo().mktQ === 500;
    const inv0 = S.inv.wood || 0; S.cash = 1e9; o.max = maxBuy('wood'); o.room = Math.floor(whMax() - whUsed());
    S.cash = 300; const m2 = maxBuy('wood'); o.cashCap = m2 > 0 && m2 < o.room && quoteBuy('wood', m2) <= 300 && quoteBuy('wood', m2 + 1) > 300;
    $('#mBody [data-act=mktq][data-v="max"]').click(); renderModal(); $('#mBody [data-act=buy][data-p="wood"]').click();
    o.bought = Math.round((S.inv.wood || 0) - inv0) === m2 && S.cash >= 0;
    return o; });
  console.log('  ' + JSON.stringify(m));
  await p.screenshot({ path: path.join(out, 'shop_market.png') });
  ok(m.def === '10' && m.q500 && m.saved, 'the buttons move 10 to start with; picking 500 changes every row, and it’s kept');
  ok(m.max === m.room && m.cashCap, `Max buys what storage holds (${m.max}), or what the cash pays for`);
  ok(m.bought, 'and the Max button buys exactly that');

  console.log('Offers for a company that isn’t public (the game’s side)');
  const o = await p.evaluate(() => { const o = {}; fresh(); S.level = 5; S.cash = 5e6; NET.name = 'Me'; NET.token = 'x';
    foundCo('Side Co', 'ore', 2e5, 'me', 1); const [A, B] = allCos(); goCo(A);
    NET.board = [['Bob', 'Bob Main', 9e6, 5, 1, 2, 2, 0, [['cbob1', 'Bob Main', 5, 8e6, 100, 1, 0], ['cbob2', 'Bob Side', 3, 4e5, 20, 0, 0]]],
      ['Solo', 'Solo Co', 5e5, 3, 0, 1, 0, 60, [['csolo', 'Solo Co', 3, 5e5, 9, 0, 0]]], ['Me', 'Hartley', 1, 1, 1, 2, 2, 0, [['cme', 'x', 1, 1, 0, 0, 0]]]];
    const pc = privCos(); o.list = pc.map(x => x.key).join();
    const T = offerTarget('@Bob:cbob2'); UI.ofrp = 50; o.amount = Math.round(offerQuote(T).amount); o.why = offerWhyNot(T);
    o.by = (offerPayer() === A) + ':' + !offerOwner(); A.pub = { ticker: 'HW', total: 1e6, own: 6e5, listed: 1, paid: 0, raised: 0, divr: .3, divp: .3, divt: 0, issuet: 0 }; o.by2 = (offerPayer() === A) + ':' + (offerOwner() === A); goCo(B); o.by3 = (offerPayer() === B) + ':' + !offerOwner() + ':' + offerMoney(); goCo(A); A.pub = null;   // v0.39: the company you're in pays
    // seller: an offer for Side Co (not public) is accepted; the right company leaves and the whole price comes in
    NET.offers = [{ id: 7, role: 'seller', buyer: 'Bob', status: 'open', until: Date.now() + 1e6, ticker: '', cid: coId(B), company: 'Side Co', amount: 3e5 }];
    o.can = canSellFor(NET.offers[0]); o.co = offerCo(NET.offers[0]) === B;
    const h = homeCo(), w = h.cash; offerSold({ ...NET.offers[0], status: 'sold', gets: 3e5 }); o.left = allCos().map(c => c.company).join(); o.got = Math.round(h.cash - w);
    o.only = canSellFor({ ticker: '', cid: coId(A) });
    return o; });
  console.log('  ' + JSON.stringify(o));
  ok(o.list === '@Bob:cbob2', `only other players’ companies that aren’t public, and never a player’s only one (${o.list})`);
  ok(o.amount === 600000 && o.why === '', `50% over a $400k company: $${o.amount}`);
  ok(o.by === 'true:true' && o.by2 === 'true:true' && /^true:true:/.test(o.by3), `who pays: always the company you’re in; a public one owns what it buys (${o.by} ${o.by2} ${o.by3})`);
  ok(o.can === '' && o.co, 'an offer for a company that isn’t public can be accepted, and finds the right company');
  ok(o.left === 'Hartley Works' && o.got === 3e5, `accepting hands over that company, and the whole price goes into your home company (+$${o.got})`);
  ok(/only sell a company while you have another/.test(o.only), 'and nobody can sell their only company');

  console.log('On screen');
  await p.evaluate(() => { fresh(); S.level = 6; S.cash = 3e7; foundCo('Timber Co', 'wood', 5e5, 'me', 1); goCo(ROOT); begin(true); });
  await p.waitForTimeout(600); await p.evaluate(() => { for (const t of document.querySelectorAll('#toasts > *')) t.remove(); UI.gtab = 'shop'; openModal('group'); });
  await p.waitForTimeout(400); await p.screenshot({ path: path.join(out, 'shop_tab.png') });
  await p.evaluate(() => $('#mBody [data-act=shopall][data-v="sales"]').click()); await p.waitForTimeout(300);
  ok(await p.evaluate(() => allCos().every(c => shopLv(c, 'sales') === 1) && /2 companies upgraded/.test($('#toasts').textContent)), 'tapping All companies upgrades both, and says so');
  const ph = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); ph.on('pageerror', e => errs.push(e.message));
  await ph.goto(url); await ph.waitForSelector('#start .title'); await ph.evaluate(`window.fresh = ${fresh.toString()}`);
  await ph.evaluate(() => { fresh(); S.level = 6; S.cash = 3e7; foundCo('Timber Co', 'wood', 5e5, 'me', 1); goCo(ROOT); begin(true); });
  await ph.waitForTimeout(600); await ph.evaluate(() => { for (const t of document.querySelectorAll('#toasts > *')) t.remove(); UI.gtab = 'shop'; openModal('group'); });
  await ph.waitForTimeout(400); await ph.screenshot({ path: path.join(out, 'shop_phone.png') });
  ok(await ph.evaluate(() => $('#modal .sheet').scrollWidth <= $('#modal .sheet').clientWidth + 1), 'the shop fits a sideways phone');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 600)); process.exit(1); });
