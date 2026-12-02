#!/usr/bin/env node
/* Brick & Coin v0.38: any of your companies can go public (more of them with levels), including one another company owns,
   from Invest → Your companies; and Go private. Plays the game against a local server, like online_check.js:

     npx wrangler dev -c <a config without "services", with "vars": { "DEV_LOGIN": "1", "DEV_FAST": "1" }> --persist-to <fresh dir>
     node brick-and-coin/test/pubs_check.js [http://127.0.0.1:8787]

   Screenshots go to test/out/ (pubs_*.png). */
const { chromium } = require('playwright'); const path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8787', OUT = path.join(__dirname, 'out'); require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(page, fn, ms = 20000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn)) return true; await sleep(300); } return false; }
(async () => {
  const b = await chromium.launch(), errs = [], tag = Math.random().toString(36).slice(2, 6);
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '/?nosplash'); await page.waitForSelector('#start .title');
  await page.evaluate(async name => {
    await netLogin(name, 'secret1', true);
    newGame('Pia Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length, pubTut: 1, grpTut: 2, chainTut: 1, ordTut: 1, grpHow: 1 });
    S.level = 5; S.cash = 8e6; for (const q of ['wood', 'planks', 'chair', 'wheat', 'flour']) S.unlocked[q] = true; fillAll();
    foundCo('Pia Two', 'wheat', 2e6, 'me', 3); begin(false); await netSync(true);
  }, 'Pia_' + tag);

  console.log('Invest → Your companies');
  await page.evaluate(() => { openInvest(); UI.investTab = 'mine'; UI.modalSig = ''; renderModal(true); });
  ok(await page.locator('#mBody .pubcos [data-act=pubco]').count() === 2, 'it lists every company you own');
  await page.click('#mBody [data-act=ipo]'); await page.click('#mBody [data-act=ipo]');
  ok(await until(page, () => !!ROOT.pub), 'Pia Works goes public (two taps)');
  await page.click('#mBody [data-act=pubco][data-i="1"]'); await sleep(300);
  ok(/can go public/.test(await page.textContent('#mBody .pubcos')) && /Pia Two/.test(await page.textContent('#mBody h3, #mBody .m-sub')), 'pick Pia Two: it can go public too (Level 5)');
  await page.screenshot({ path: path.join(OUT, 'pubs_list.png') });
  await page.click('#mBody [data-act=ipo]'); await page.click('#mBody [data-act=ipo]');
  ok(await until(page, () => !!allCos()[1].pub && allCos()[1].pub.ticker !== ROOT.pub.ticker), 'Pia Two goes public as well, from the company you’re not in');
  const two = await page.evaluate(() => ({ cash: allCos()[1].cash, here: S === ROOT }));
  ok(two.here && two.cash > 2e6, `the money went into Pia Two ($${Math.round(two.cash)}), and you never left Pia Works`);

  console.log('A company another company owns');
  const sub = await page.evaluate(() => { const e = foundCo('Pia Mill', 'ore', 3e5, 'co', 1); const m = allCos()[2]; return { e, owned: parentOf(m) === ROOT, why: pubWhyNot(m) }; });
  ok(sub.e === '' && sub.owned && /third public company takes Level 6/.test(sub.why), `Pia Works founds Pia Mill; a third public company waits for Level 6 (“${sub.why}”)`);
  await page.evaluate(() => { S.level = 6; UI.pubCo = 2; UI.modalSig = ''; renderModal(true); });
  await page.evaluate(() => { const m = allCos()[2]; withCo(m, () => { S.cash = 3e5; S.level = 3; }); });
  const v0 = await page.evaluate(() => companyValue());
  await page.evaluate(() => { UI.modalSig = ''; renderModal(true); });
  await page.click('#mBody [data-act=ipo]'); await page.click('#mBody [data-act=ipo]');
  ok(await until(page, () => !!allCos()[2].pub), 'Pia Mill goes public too, though Pia Works owns it');
  const sv = await page.evaluate(v0 => { const m = allCos()[2]; return { v: companyValue(), v0, part: withCo(m, () => companyValue()) * withCo(m, ownFrac), move: canMoveMoney(m, ROOT), move2: canMoveMoney(ROOT, m) }; }, v0);
  ok(sv.v > sv.v0 * .98, `Pia Works counts its part of Pia Mill ($${Math.round(sv.part)}): its value stays about where it was`);
  ok(/public/.test(sv.move) && /public/.test(sv.move2), 'money doesn’t move between Pia Works and Pia Mill now Pia Mill is public');
  await page.screenshot({ path: path.join(OUT, 'pubs_sub.png') });

  console.log('Go private');
  await page.evaluate(() => { UI.pubCo = 1; UI.modalSig = ''; renderModal(true); });
  const c0 = await page.evaluate(() => allCos()[1].cash), t2 = await page.evaluate(() => allCos()[1].pub.ticker);
  await page.locator('#mBody [data-act=pubpriv]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, 'pubs_private.png') });
  await page.click('#mBody [data-act=pubpriv]'); await page.click('#mBody [data-act=pubpriv]');
  ok(await until(page, () => !allCos()[1].pub), 'Pia Two goes private (two taps)');
  const gp = await page.evaluate(c0 => ({ paid: c0 - allCos()[1].cash, at: allCos()[1].privAt > 0, why: pubWhyNot(allCos()[1]) }), c0);
  ok(gp.paid > 0 && gp.at && /a day/.test(gp.why), `it paid $${Math.round(gp.paid)}, and waits a day to list again`);
  await page.evaluate(() => { NET.lastSync = 0; return netSync(); });
  const after = await page.evaluate(t2 => ({ pubs: pubCos().map(c => c.company).join(), gone: !NET.listings.some(L => L.ticker === t2) }), t2);
  ok(after.pubs === 'Pia Works,Pia Mill', `after a sync the server agrees: ${after.pubs} public`);

  console.log('A special dividend (v0.41)');
  const sp = await page.evaluate(async () => {
    const H = homeCo(), h0 = H.cash, r0 = ROOT.cash, own = ownFrac(ROOT), paid0 = ROOT.pub.paid || 0, nw0 = netWorth();
    const e = pubSpecial(.25, ROOT), D = r0 - ROOT.cash, got = H.cash - h0, nw1 = netWorth();
    NET.lastSync = 0; await netSync();
    return { e, home: H.company, D, got, own, out: NET.specials[ROOT.pub.ticker] || 0, paid: (ROOT.pub.paid || 0) - paid0, nwMove: Math.abs(nw1 - nw0) / nw0, bad: pubSpecial(.25, allCos()[1]) };
  });
  ok(sp.e === '' && sp.home === 'Pia Two' && Math.abs(sp.got - sp.D * sp.own) < 1, `Pia Works pays a special dividend: ${Math.round(sp.own * 100)}% of $${Math.round(sp.D)} ($${Math.round(sp.got)}) goes into ${sp.home}`);
  ok(Math.abs(sp.paid - sp.D * (1 - sp.own)) < 2 && sp.out === 0, `the shareholders’ part ($${Math.round(sp.paid)}) reaches the server at the next sync`);
  ok(sp.nwMove < .01, `your net worth hardly moves: it was yours already (${(sp.nwMove * 100).toFixed(2)}%)`);
  ok(/isn’t public/.test(sp.bad), 'a private company has no dividend to pay');

  console.log('Buying and offering with the company you’re in (v0.39)');
  const api = async (p, body, tok) => { const r = await fetch(BASE + '/api' + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return r.json(); };
  const Q = (await api('/register', { name: 'Quinn_' + tag, password: 'secret1' })).token;
  await api('/sync', { company: 'Quinn Quarry', nw: 2e6, level: 4, flow: {} }, Q);
  const qi = await api('/ipo', { f: .3, div: .5, cid: 'cq1', company: 'Quinn Quarry', book: 1e6, profit: 5000, growth: 1, level: 4 }, Q), qt = qi.ticker;
  ok(!!qt, `another player’s company is listed: ${qt}`);
  await sleep(21000);   // the server's market list is worked out at most every 20 s
  await page.evaluate(async () => { NET.lastSync = 0; await netSync(); goCo(allCos()[1]); afterSwitch(); });
  const by = await page.evaluate(async t => { const T = S, c0 = T.cash, r0 = ROOT.cash; const msg = await pubTrade(t, 'buy', 20000);
    return { msg, paid: Math.round(c0 - T.cash), root: Math.round(r0 - ROOT.cash), here: T.company, q: holdOf(T, t) ? holdOf(T, t).q : 0, rq: holdOf(ROOT, t) ? 1 : 0, sell: await pubTrade(t, 'sell', 1).catch(() => 'x'), err: await (async () => { goCo(ROOT); try { await pubTrade(t, 'sell', 1); return ''; } catch (e) { return e.message; } finally { goCo(T); } })() }; }, qt);
  ok(by.here === 'Pia Two' && by.paid > 19000 && by.paid <= 20000 && Math.abs(by.root) < 1000 && by.q > 0 && !by.rq, `Pia Two buys ${qt} shares with its own cash ($${by.paid}); Pia Works pays nothing and owns none`);
  ok(/owns none/.test(by.err), `Pia Works can’t sell shares Pia Two holds (“${by.err}”)`);
  const buy2 = await page.evaluate(async t => { await pubTrade(t, 'buy', 20000); NET.lastSync = 0; await netSync(); return { two: holdOf(allCos()[1], t) ? holdOf(allCos()[1], t).q : 0, root: holdOf(ROOT, t) ? holdOf(ROOT, t).q : 0, total: holdTotal(t) }; }, qt);
  ok(buy2.two > 0 && buy2.root === 0 && Math.abs(buy2.two - buy2.total) < 1e-6, 'after a sync the shares are still Pia Two’s');
  await sleep(16000); await api('/sync', { company: 'Quinn Quarry', nw: 2e6, level: 4, flow: {}, pubs: [{ ticker: qt, company: 'Quinn Quarry', book: 1e6, profit: 5000, growth: 1, div: 3000 }], inflow: true }, Q);
  const dv = await page.evaluate(async () => { const T = allCos()[1], a = T.pubDivIn || 0, b = ROOT.pubDivIn || 0; NET.lastSync = 0; await netSync(); return { two: (T.pubDivIn || 0) - a, root: (ROOT.pubDivIn || 0) - b }; });
  ok(dv.two > 0 && dv.root === 0, `its dividends go to Pia Two ($${dv.two.toFixed(2)}), none to Pia Works`);
  const of = await page.evaluate(async t => { const T = S, c0 = T.cash, r0 = ROOT.cash; UI.ofrp = 10; const m = await offerMake(t); return { m, paid: Math.round(c0 - T.cash), root: Math.round(r0 - ROOT.cash), out: offState().out }; }, qt);
  ok(of.paid > 0 && Math.abs(of.root) < 1000 && of.out && of.out.payer === (await page.evaluate(() => allCos()[1].cid)), `an offer for all of ${qt} is paid by Pia Two ($${of.paid}), not Pia Works`);
  const qo = (await api('/sync', { company: 'Quinn Quarry', nw: 2e6, level: 4, flow: {} }, Q)).offers.find(o => o.id === of.out.id);
  await api('/offer/answer', { id: qo.id, accept: false }, Q);
  ok(await until(page, () => { const ok = !offState().out; if (!ok) NET.lastSync = 0; return ok; }, 60000), 'Quinn says no');
  const back = await page.evaluate(() => Math.round(allCos()[1].put || 0));
  ok(await page.evaluate(paid => allCos()[1].cash > paid, of.paid), 'and the money comes back to Pia Two');

  console.log('A sideways phone');
  const ph = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); ph.on('pageerror', e => errs.push(e.message));
  await ph.goto(BASE + '/?nosplash'); await ph.waitForSelector('#start .title');
  const save = await page.evaluate(() => serialize());
  await ph.evaluate(s => { running = false; adopt(JSON.parse(s)); begin(false); openInvest(); UI.investTab = 'mine'; UI.pubCo = 1; UI.modalSig = ''; renderModal(true); }, save);
  await sleep(500); await ph.screenshot({ path: path.join(OUT, 'pubs_phone.png') });
  const wide = await ph.evaluate(() => document.querySelector('#modal .sheet').scrollWidth <= document.querySelector('#modal .sheet').clientWidth + 1);
  ok(wide, 'nothing runs off the side of a sideways phone');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
