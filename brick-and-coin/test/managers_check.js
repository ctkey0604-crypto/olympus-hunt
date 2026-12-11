#!/usr/bin/env node
/* Brick & Coin v0.29 managers: hired once, with the company's own cash, in stars (★ Assistant, ★★ Manager, ★★★ Director).
   The price is a share of what the company is worth (at least $5k / $25k / $250k); promoting pays the difference; letting one
   go refunds nothing. v0.33: each takes a salary (5% / 10% / 20% of the company's profit while it runs it), and each company more takes a level. v0.51: a Director in any company (it was one at a time); each asks 5% more than the last (20%, 25%, 30%, 35%), kept from when it's hired. Hiring never opens a level or sets one back. Each star does more, and a
   company grows faster for it. A manager only acts while you're in another company. Old managers become ★★, free. The
   hiring card works by tapping on a sideways phone.

     python3 brick-and-coin/build.py && node brick-and-coin/test/managers_check.js [page]

   Screenshots go to test/out/. Takes about a minute (it plays a company for three game hours under each star). */
const { chromium } = require('playwright'); const path = require('path');
const page = process.argv[2] || path.join(__dirname, '..', 'public', 'index.html'), out = path.join(__dirname, 'out'); require('fs').mkdirSync(out, { recursive: true }); let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const url = require('url').pathToFileURL(path.resolve(page)).href + '?nosplash';
const fresh = () => { running = false; WT = 1e6; worldReset(); for (const k in CROWD_OWN) delete CROWD_OWN[k]; newGame('Hartley Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length, pubTut: 1, grpTut: 2, chainTut: 1, ordTut: 1 }); };
(async () => { const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForSelector('#start .title');
  await p.evaluate(`window.fresh = ${fresh.toString()}`);

  console.log('Hiring');
  const r = await p.evaluate(() => { const o = {}; fresh(); S.level = 4; S.cash = 1e7;
    o.found = foundCo('Small Co', 'wheat', 1e5, 'me', 1); const [A, T] = allCos(); goCo(A);
    o.newStar = mgrStar(T); o.prices = [1, 2, 3].map(k => Math.round(mgrPrice(T, k)));
    o.bigPrices = [1, 2, 3].map(k => Math.round(mgrPrice(A, k) / withCo(A, townValue) * 1000) / 1000);
    const nw0 = netWorth(), lv0 = withCo(T, levelValue), c0 = T.cash;
    o.hire = hireMgr(T, 2); o.paid = Math.round(c0 - T.cash); o.nwDrop = Math.round(nw0 - netWorth()); o.lvMove = withCo(T, levelValue) - lv0; o.lvl = T.level;
    o.same = hireMgr(T, 2); o.lower = hireMgr(T, 1); o.short = hireMgr(T, 3); o.shortStar = mgrStar(T);
    moveMoney(A, T, 4e5); const d = mgrCost(T, 3) - mgrCost(T, 2), c1 = T.cash;
    o.promote = hireMgr(T, 3); o.promoteOk = Math.abs((c1 - T.cash) - d) < 1 && mgrStar(T) === 3;
    o.orders = mgrOrders(T).join('/'); o.status = coStatus(T);
    const c2 = T.cash; o.fire = fireMgr(T); o.fired = mgrStar(T) === 0 && T.cash === c2; o.fireAgain = fireMgr(T);
    o.spent = Math.round(T.spent.mgr); o.mpaid = Math.round(T.mgr.paid);
    A.pub = { ticker: 'HW', total: 1e6, own: 6e5, listed: Date.now(), paid: 0, raised: 0, divr: .3, divp: .3, divt: 0, issuet: 0 };
    const a0 = A.cash; o.pubHire = hireMgr(A, 1); o.pubPaid = a0 - A.cash > 0; o.pubOrders = mgrOrders(A).join('/'); A.pub = null; fireMgr(A);
    return o; });
  console.log('  ' + JSON.stringify(r));
  ok(r.found === '' && r.newStar === 0, 'a new company starts with no manager');
  ok(r.prices.join() === '5000,25000,250000', `a $100k company: ★ $5,000, ★★ $25,000, ★★★ $250,000 (${r.prices.join(', ')})`);
  ok(r.bigPrices.join() === '0.02,0.1,0.3', `a big company: 2%, 10%, 30% of what it’s worth (${r.bigPrices.join(', ')})`);
  ok(r.hire === '' && r.paid === 25000 && r.nwDrop === 25000, `hiring is paid from the company’s cash and is real money gone (paid $${r.paid}, net worth −$${r.nwDrop})`);
  ok(Math.abs(r.lvMove) < 1 && r.lvl === 1, 'hiring neither opens a level nor pushes the next one away');
  ok(/already has/.test(r.same) && /already has/.test(r.lower) && /Not enough cash/.test(r.short) && r.shortStar === 2, 'no hiring the same or fewer stars, or without the cash');
  ok(r.promoteOk, 'promoting pays the difference between the two prices');
  ok(r.orders === 'grow/home' && /★★★ Director: grow it/.test(r.status), `orders and status read plainly (${r.orders} · ${r.status})`);
  ok(r.fire === '' && r.fired && /no manager/.test(r.fireAgain), 'letting one go refunds nothing');
  ok(r.spent === r.mpaid && r.spent > 0, 'what managers cost is kept (it counts toward levels, like research)');
  ok(r.pubHire === '' && r.pubPaid && r.pubOrders === 'grow', 'a public company hires with its own cash, and can’t send profit home');

  console.log('What each star does (a $100k company at Level 1, three game hours, while you’re in your first company)');
  const grow = await p.evaluate(() => { const res = {};
    for (const k of [0, 1, 2, 3]) { fresh(); S.level = 3; S.cash = 2e5; foundCo('Second', 'wheat', 1e5, 'me', 1); const T = allCos()[1]; goCo(ROOT); T.mgr = { star: k, order: 'grow', paid: 0, t: 0 };
      const p0 = withCo(T, levelValue); let rev = 0; const sell = sellSurplus;
      for (let t = 0; t < 180 * 300; t++) step(.2);
      res[k] = { worth: Math.round(withCo(T, companyValue)), level: T.level, made: Object.keys(T.unlocked).length, built: T.lots.filter(l => l && l.b !== 'hq').length, paid: Math.round(T.mgr.paid || 0), cash: Math.round(T.cash) }; }
    return res; });
  for (const k of [0, 1, 2, 3]) console.log(`    ${k ? '★'.repeat(k).padEnd(4) : 'none'} worth $${(grow[k].worth / 1e6).toFixed(2)}M  Level ${grow[k].level}  ${grow[k].made} products  ${grow[k].built} buildings`);
  ok(grow[0].built === 0 && grow[0].worth === 1e5, 'no manager: it sits on its cash');
  ok(grow[1].made === 1 && grow[1].built > 0, 'a ★ Assistant builds only what it already makes (no research)');
  ok(grow[2].made > 1, 'a ★★ Manager researches new products');
  ok(grow[1].worth < grow[2].worth && grow[2].worth < grow[3].worth, 'each star grows it more');
  ok(grow[3].worth > 2 * grow[2].worth, `a ★★★ Director, saving up for the best buys, does far better than a ★★ (${(grow[3].worth / grow[2].worth).toFixed(1)}×)`);
  ok([1, 2, 3].every(k => grow[k].paid > 0), `v0.33: each takes its salary from the profit ($${[1, 2, 3].map(k => Math.round(grow[k].paid / 1e3) + 'k').join(', ')} in 3 hours)`);
  const rules = await p.evaluate(() => { const o = {}; fresh(); S.cash = 1e8;
    o.slots = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(L => { S.level = L; return coSlots(); }).join('');
    S.level = 8; o.f = ['B', 'C', 'D', 'E'].map((n, j) => foundCo(n + ' Co', ['wood', 'ore', 'wheat', 'wood'][j], 1e6, 'me', 1)).join(''); const [A, B, C, D, E] = allCos(); goCo(A);
    o.first = Math.round(dirPayNext(B) * 100);
    o.d = [hireMgr(B, 3), hireMgr(C, 3), hireMgr(D, 2), hireMgr(D, 3), hireMgr(E, 3)].join('');   // D: a ★★ promoted
    o.pays = [B, C, D, E].map(x => Math.round(mgrPay(x) * 100)).join('/');
    fireMgr(B); o.after = [C, D, E].map(x => Math.round(mgrPay(x) * 100)).join('/'); o.next = Math.round(dirPayNext(B) * 100);
    o.card = mgrPart(B, 1, '').replace(/<[^>]+>/g, ''); o.cardC = mgrPart(C, 2, '').replace(/<[^>]+>/g, '');
    hireMgr(B, 2); o.promo = mgrPart(B, 1, '').replace(/<[^>]+>/g, '');
    const pp = window.profitPerMin; window.profitPerMin = () => 6000; C.mgr.t = MGR_EVERY - 1; const c0 = C.mgr.paid; withCo(C, mgrSecond); o.charged = Math.round(C.mgr.paid - c0); window.profitPerMin = pp;
    delete E.mgr.pay; o.oldDir = Math.round(mgrPay(E) * 100); o.ppl = Math.round(mgrPay(D) * 100);
    o.why = (S.level = 6, nextSlotWhy()); return o; });
  console.log('  ' + JSON.stringify({ ...rules, card: rules.card.slice(-140), cardC: undefined, promo: undefined }));
  ok(rules.slots === '1122344555', `v0.33: a 2nd company at Level 3, a 3rd at 5, a 4th at 6, a 5th at 8 (${rules.slots})`);
  ok(rules.f === '' && rules.d === '' && rules.first === 20, 'v0.51: a ★★★ Director in every company (a ★★ can be promoted too)');
  ok(rules.pays === '20/25/30/35', `v0.51: each Director asks 5% more than the last (${rules.pays})`);
  ok(rules.after === '25/30/35' && rules.next === 35, `letting one go changes no other Director’s salary; the next would take ${rules.next}% (3 others)`);
  ok(rules.charged === 250, `its own salary is what it takes: 25% of $6,000/min for 10 s = $250 (${rules.charged})`);
  ok(rules.oldDir === 20, 'a Director from before v0.51 takes 20%');
  ok(/★★★ 35% of the profit/.test(rules.card) && /you have 3/.test(rules.card) && /salary: 25% of the profit/.test(rules.cardC), 'the hiring card says what a Director here would take, and a Director’s card says its own salary');
  ok(/Director .*for 35% of the profit/.test(rules.promo), 'a ★★’s card says what it would take as a Director');

  console.log('Several Directors, balanced (v0.51: four more companies, $500k each at Level 2, three game hours)');
  const bal = await p.evaluate(() => { const res = {};
    for (const [name, stars, flat] of [['old', [3, 2, 2, 2]], ['now', [3, 3, 3, 3]], ['flat', [3, 3, 3, 3], 1]]) {
      fresh(); S.level = 8; S.cash = 1e8; ['wheat', 'ore', 'wood', 'wheat'].forEach((q, j) => foundCo('Co ' + j, q, 5e5, 'me', 2)); goCo(ROOT);
      const cos = allCos().slice(1); cos.forEach((T, j) => hireMgr(T, stars[j])); if (flat) cos.forEach(T => { T.mgr.pay = .2; });
      for (let t = 0; t < 180 * 300; t++) step(.2);
      res[name] = Math.round(cos.reduce((a, T) => a + withCo(T, companyValue), 0)); }
    return res; });
  console.log(`    1 Director + 3 ★★ (the old limit) $${(bal.old / 1e6).toFixed(1)}M · 4 Directors $${(bal.now / 1e6).toFixed(1)}M · 4 Directors all at 20% $${(bal.flat / 1e6).toFixed(1)}M`);
  ok(bal.now > bal.old * 1.1, 'more Directors grow young companies faster than the old limit allowed');
  ok(bal.now < bal.flat * .9 && bal.now < bal.old * 1.5, 'but their rising salaries keep it well under four Directors at 20%, and under 1.5× the old limit');

  const here = await p.evaluate(() => { fresh(); S.level = 3; S.cash = 2e5; foundCo('Second', 'wheat', 1e5, 'me', 1); const T = allCos()[1]; T.mgr = { star: 3, order: 'grow', paid: 0, t: 0 }; goCo(T);   // you're in it
    const was = S === T; for (let t = 0; t < 2 * 300; t++) step(.2); return { was, built: T.lots.filter(l => l && l.b !== 'hq').length }; });
  ok(here.was && here.built === 0, 'while you’re in a company, its manager leaves it to you');

  console.log('Old saves');
  const old = await p.evaluate(() => { fresh(); S.level = 5; S.cash = 5e6; foundCo('Birch Co', 'wood', 1e5, 'me', 1); foundCo('Coal Co', 'ore', 1e5, 'me', 1); goCo(ROOT);   // (v0.33: a third takes Level 5)
    const o = JSON.parse(serialize()); o.grp.cos[0].mgr = { tr: 2, order: 'grow', paid: 9, t: 3 }; o.grp.cos[1].mgr = { tr: 0, order: 'hold', paid: 0, t: 0 }; o.mgr = { tr: 1, order: 'home', paid: 0, t: 0 };
    adopt(o); const l = allCos(); return l.map(c => mgrStar(c) + ':' + c.mgr.order).join(' '); });
  ok(old === '2:grow 2:grow 0:grow', `a manager from before stays, as a ★★, free; none stays none; your home company’s “send profit home” becomes grow (${old})`);

  console.log('Your companies on a sideways phone');
  const ph = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); ph.on('pageerror', e => errs.push(e.message));
  await ph.goto(url); await ph.waitForSelector('#start .title'); await ph.evaluate(`window.fresh = ${fresh.toString()}`);
  await ph.evaluate(() => { fresh(); S.level = 4; S.cash = 9e6; foundCo('Timber Co', 'wood', 2e5, 'me', 1); goCo(ROOT); begin(true); });
  await ph.waitForTimeout(800); await ph.evaluate(() => { for (const t of document.querySelectorAll('#toasts > *')) t.remove(); mainCo().grpHow = 1; UI.gtab = 'cos'; UI.gsel = 1; openModal('group'); });
  await ph.waitForTimeout(400); await ph.evaluate(() => { const s = $('#modal .sheet'), h = $('#mBody .codetail'); s.scrollTop = h.offsetTop - 60; });
  await ph.waitForTimeout(300); await ph.screenshot({ path: path.join(out, 'mgr-phone-hire.png') });
  const card = await ph.evaluate(() => ({ rows: document.querySelectorAll('#mBody .mgrrow').length, can: [...document.querySelectorAll('#mBody [data-act=mhire]')].map(e => e.classList.contains('off') ? 0 : 1).join(''), wide: $('#modal .sheet').scrollWidth > $('#modal .sheet').clientWidth + 1 }));
  ok(card.rows === 3 && card.can === '110' && !card.wide, `three to hire; a $200k company can pay for ★ and ★★, not yet ★★★ (${card.can}); nothing runs off the side`);
  await ph.evaluate(() => $('#mBody [data-act=mhire][data-v="3"]').click()); await ph.waitForTimeout(200);
  ok(await ph.evaluate(() => mgrStar(allCos()[1]) === 0 && /Not enough cash/.test($('#toasts').textContent)), 'tapping one it can’t pay for says why');
  await ph.evaluate(() => $('#mBody [data-act=mhire][data-v="2"]').click()); await ph.waitForTimeout(400);
  ok(await ph.evaluate(() => mgrStar(allCos()[1]) === 2 && !!$('#mBody [data-act=morder]') && /Promote to ★★★ Director/.test($('#mBody .mgrbtns').textContent)), 'tapping Hire on ★★ hires it, then shows its orders and Promote');
  await ph.evaluate(() => { for (const t of document.querySelectorAll('#toasts > *')) t.remove(); const s = $('#modal .sheet'), h = $('#mBody .codetail'); s.scrollTop = h.offsetTop - 60; }); await ph.waitForTimeout(300);
  await ph.screenshot({ path: path.join(out, 'mgr-phone-hired.png') });
  await ph.evaluate(() => $('#mBody [data-act=mfire]').click()); await ph.waitForTimeout(150);
  const once = await ph.evaluate(() => mgrStar(allCos()[1]));
  await ph.evaluate(() => $('#mBody [data-act=mfire]').click()); await ph.waitForTimeout(150);
  ok(once === 2 && await ph.evaluate(() => mgrStar(allCos()[1]) === 0), 'Let go asks twice');
  await p.evaluate(() => { fresh(); S.level = 4; S.cash = 9e6; foundCo('Timber Co', 'wood', 2e5, 'me', 1); goCo(ROOT); hireMgr(allCos()[1], 2); begin(true); });
  await p.waitForTimeout(800); await p.evaluate(() => { for (const t of document.querySelectorAll('#toasts > *')) t.remove(); mainCo().grpHow = 0; UI.gtab = 'cos'; UI.gsel = 1; openModal('group'); });
  await p.waitForTimeout(400); await p.screenshot({ path: path.join(out, 'mgr-laptop.png') });
  console.log('What a manager may do (v0.41)');
  const rl = await p.evaluate(() => { const o = {};
    // a full town of lumber camps, a Director with plenty of cash: by default it never replaces a building
    const setup = () => { fresh(); S.level = 4; S.cash = 9e6; for (const q of ['wood', 'planks', 'chair', 'wheat', 'flour']) S.unlocked[q] = true; foundCo('Camp Co', 'wood', 5e6, 'me', 3); const T = allCos()[1];
      withCo(T, () => { S.hqLv = 3; for (const q of ['wood', 'planks', 'chair', 'wheat', 'flour']) S.unlocked[q] = true; let n = 0; for (let i = 0; i < LOTS; i++) if (lotUnlocked(i) && !S.lots[i] && n < 8) { build(i, 'wood'); n++; } });
      T.mgr = { star: 3, order: 'grow', paid: 0, t: 0 }; goCo(ROOT); return T; };
    const kinds = T => withCo(T, () => [...activeProducts()].sort().join());
    let T = setup(); o.def = mgrRules(T); for (let k = 0; k < 40; k++) withCo(T, () => mgrMove(3)); o.defKinds = kinds(T); o.defSays = mgrSays(T);
    T = setup(); setMgrRule(T, 'swap', '1'); for (let k = 0; k < 40; k++) withCo(T, () => mgrMove(3)); o.swapKinds = kinds(T);
    T = setup(); setMgrRule(T, 'what', 'same'); setMgrRule(T, 'swap', '1'); for (let k = 0; k < 40; k++) withCo(T, () => mgrMove(3)); o.sameKinds = kinds(T);
    T = setup(); setMgrRule(T, 'up', '0'); setMgrRule(T, 'hq', '0'); const lv0 = withCo(T, () => S.lots.map(l => l ? l.lv : 0).join() + S.hqLv); for (let k = 0; k < 40; k++) withCo(T, () => mgrMove(3)); o.noUp = withCo(T, () => S.lots.filter(l => l && l.b !== 'hq').every(l => l.lv === 1));
    T = setup(); setMgrRule(T, 'keep', '50'); for (let k = 0; k < 200; k++) withCo(T, () => mgrMove(3)); o.kept = withCo(T, () => S.cash >= townValue() * .5 - 1);
    o.bad = setMgrRule(T, 'nope', '1'); o.lowStar = (() => { T.mgr.star = 1; const r = mgrRules(T); return r.what !== 'new' && !r.swap && !r.prop; })();
    return o; });
  console.log('  ' + JSON.stringify({ ...rl, defSays: undefined }));
  ok(rl.def.swap === false && rl.def.what === 'new' && rl.def.up && rl.def.hq && rl.def.keep === 10, 'by default a Director upgrades, builds, researches, adds HQ room, keeps 10%, and never replaces a building');
  ok(rl.defKinds.split(',').includes('wood') && /never replaces/.test(rl.defSays), `its lumber camps stay (${rl.defKinds}), and its card says so`);
  ok(rl.sameKinds === 'wood', `“Only what it makes now”: still only lumber camps (${rl.sameKinds})`);
  ok(rl.noUp, 'no upgrades when you say no');
  ok(rl.kept, 'it keeps half the town’s value in cash when you pick 50%');
  ok(/rule/.test(rl.bad) && rl.lowStar, 'a ★ can’t be set to research, replace or buy property');
  await p.evaluate(() => { fresh(); S.level = 4; S.cash = 9e6; foundCo('Timber Co', 'wood', 2e6, 'me', 1); goCo(ROOT); hireMgr(allCos()[1], 3); begin(true); });
  await p.waitForTimeout(500); await p.evaluate(() => { for (const t of document.querySelectorAll('#toasts > *')) t.remove(); mainCo().grpHow = 0; UI.gtab = 'cos'; UI.gsel = 1; openModal('group'); });
  await p.waitForTimeout(300); await p.click('#mBody .mgrrules summary'); await p.click('#mBody [data-act=mrule][data-k=swap][data-v="1"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => mgrRules(allCos()[1]).swap === true && !!$('#mBody .mgrrules[open]')), 'the switches work by tapping, and the card stays open');
  await p.evaluate(() => $('#mBody .mgrrules').scrollIntoView()); await p.screenshot({ path: path.join(out, 'mgr-rules.png') });
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 600)); process.exit(1); });
