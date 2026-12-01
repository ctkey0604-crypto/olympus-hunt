#!/usr/bin/env node
/* Brick & Coin v0.30 offers for a whole company, in the game (stands in for the server; online_check.js plays it against a
   real local server): a bought company arrives once, alone, and all yours (or owned by the public company that paid); a refused
   offer gives the money back once; a sale the game hears about at sync hands the company over and pays you once, and if it
   was your first company the next one takes over your goals, wallet, landmarks and shares; you can't sell your only company or
   one that owns others; founding waits while an offer is out. Screenshots of the Go public screen and the offer cards on a
   sideways phone go to test/out/.

     python3 brick-and-coin/build.py && node brick-and-coin/test/offers_check.js [page] */
const { chromium } = require('playwright'); const path = require('path');
const page = process.argv[2] || path.join(__dirname, '..', 'public', 'index.html'), out = path.join(__dirname, 'out'); require('fs').mkdirSync(out, { recursive: true }); let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const url = require('url').pathToFileURL(path.resolve(page)).href + '?nosplash';
const fresh = () => { running = false; WT = 1e6; worldReset(); newGame('Hartley Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length, pubTut: 1, grpTut: 2, chainTut: 1, ordTut: 1, level: 4, cash: 5e6 }); netCall = async () => ({}); netSaveNow = () => {}; NET.token = 'x'; };
(async () => { const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForSelector('#start .title'); await p.evaluate(`window.fresh = ${fresh.toString()}`);
  const r = await p.evaluate(() => { const o = {};
    // a company to sell: made by another "player", packed as the seller's game sends it
    fresh(); foundCo('Eve Eggs', 'wheat', 2e5, 'me', 1); const eve = allCos()[1]; eve.lm = { clock: { st: 2 } }; eve.goal = 3; eve.pubHold = { ZZ: { q: 5 } }; eve.pub = { ticker: 'EVE', total: 1e5, own: 6e4 }; eve.subOf = 'gx';
    const pack = offerPack(eve), pk = JSON.parse(pack); o.packClean = !pk.grp && !pk.lm && !pk.pub && !pk.subOf && Object.keys(pk.pubHold).length === 0 && pk.goal === GOALS.length && pk.company === 'Eve Eggs';
    // the buyer: Hartley Works, paying from its wallet
    fresh(); grp().wallet = 2e6; const w0 = wallet(); offState().out = { id: 7, ticker: 'EVE', co: 'Eve Eggs', owner: 'Eve', amount: 1.5e6, by: 'me', payer: null, until: Date.now() + 1e5 };
    o.foundWaits = canFound('New Co', 'wood', 5e4, 'me', 1);
    const sold = { id: 7, role: 'buyer', status: 'sold', co: pack, seller: 'Eve', amount: 1.5e6, ticker: 'EVE' };
    offersTake([sold]); offersTake([sold]);
    const got = allCos().find(c => c.company === 'Eve Eggs');
    o.arrived = allCos().length === 2 && !!got && allYours(got) && !got.pub && offState().out === null && offDone(7) && wallet() === w0;
    // a refused offer, paid from a public company that would have owned it: the money goes back to that company, once
    fresh(); ROOT.pub = { ticker: 'HW', total: 1e5, own: 7e4 }; const c0 = ROOT.cash; ROOT.cash -= 4e5; offState().out = { id: 8, ticker: 'ZZ', co: 'Zed', amount: 4e5, by: 'co', payer: coId(ROOT), until: 0 };
    offersTake([{ id: 8, role: 'buyer', status: 'refused' }]); offersTake([{ id: 8, role: 'buyer', status: 'refused' }]);
    o.refund = Math.round(ROOT.cash - c0) === 0 && !offState().out;
    // the same public company buying: what it buys is its own (it owns it, for its shareholders)
    offState().out = { id: 9, ticker: 'EVE', co: 'Eve Eggs', amount: 1e6, by: 'co', payer: coId(ROOT), until: 0 };
    offersTake([{ ...sold, id: 9 }]); const sub = allCos().find(c => c.company === 'Eve Eggs'); o.ownedBy = !!sub && parentOf(sub) === ROOT; ROOT.pub = null;
    // the seller: Hartley Works (public, its first company) is sold; the game only hears at sync
    fresh(); foundCo('Two Co', 'wheat', 1e5, 'me', 1); ROOT.pub = { ticker: 'HW', total: 1e5, own: 7e4 }; ROOT.lm = { clock: { st: 1 } }; ROOT.goal = 5; ROOT.pubHold = { ZZ: { q: 3, cost: 1, p: 1 } }; grp().wallet = 100;
    o.onlyOk = canSell(ROOT) === ''; const two = allCos()[1], tc = two.cash;
    offersTake([{ id: 11, role: 'seller', status: 'sold', ticker: 'HW', gets: 3e5, company: 'Hartley Works', buyer: 'Finn', amount: 4.3e5 }]);
    offersTake([{ id: 11, role: 'seller', status: 'sold', ticker: 'HW', gets: 3e5, company: 'Hartley Works', buyer: 'Finn', amount: 4.3e5 }]);
    o.handed = ROOT === two && S === two && allCos().length === 1 && Math.round(two.cash - tc) === 3e5 && wallet() === 100 && lmStage('clock') === 1 && ROOT.goal === 5 && !!ROOT.pubHold.ZZ;
    o.saveOk = (() => { const s = JSON.parse(serialize()); return s.company === 'Two Co' && !!s.grp && s.grp.cos.length === 0; })();
    // you can't sell your only company, or one that owns others
    fresh(); ROOT.pub = { ticker: 'HW', total: 1e5, own: 7e4 }; o.only = canSell(ROOT);
    foundCo('Owned Co', 'ore', 1e5, 'co', 1); o.owns = canSell(ROOT);
    return o; });
  console.log(JSON.stringify(r));
  ok(r.packClean, 'a company sent to its buyer goes alone: no wallet, landmarks, goals, shares or listing');
  ok(/offer out/.test(r.foundWaits), 'founding waits while an offer is out (its place is kept)');
  ok(r.arrived, 'a bought company arrives once, all yours');
  ok(r.refund, 'a refused offer’s money goes back to what paid it, once');
  ok(r.ownedBy, 'a public company that buys one owns it');
  ok(r.onlyOk && r.handed, 'a sale heard at sync hands the company over and pays you once, into your next company (v0.38: no wallet), which takes over your goals, landmarks and shares');
  ok(r.saveOk, 'and the save is the next company now');
  ok(/another one/.test(r.only) && /owns other companies/.test(r.owns), 'you can’t sell your only company, or one that owns others');

  // on a sideways phone: Go public, a company in Invest → Players with the offer card, and an offer for yours
  const ph = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); ph.on('pageerror', e => errs.push(e.message));
  await ph.goto(url); await ph.waitForSelector('#start .title'); await ph.evaluate(`window.fresh = ${fresh.toString()}`);
  await ph.evaluate(() => { fresh(); S.level = 3; begin(true); netCall = async () => ({}); NET.token = 'x'; });
  await ph.waitForTimeout(800);
  const shot = async (n, fn) => { await ph.evaluate(fn); await ph.waitForTimeout(500); await ph.evaluate(() => { for (const t of document.querySelectorAll('#toasts > *')) t.remove(); }); await ph.screenshot({ path: path.join(out, n) }); };
  await shot('offers-phone-gopublic.png', () => { UI.investTab = 'mine'; openInvest(); UI.investTab = 'mine'; renderModal(true); });
  const wide1 = await ph.evaluate(() => $('#modal .sheet').scrollWidth > $('#modal .sheet').clientWidth + 1);
  const L = ['EVE', 'Eve Eggs', 'Eve', 166667, 1e5, 650000, 2000, 0, 0, Date.now(), 0, Date.now(), 0, 0, 1, 1, .3, .3, 0, 0, 0, 0];
  await shot('offers-phone-players.png', () => { closeModal(); grp().wallet = 2e6; NET.listings = [pubParse(['EVE', 'Eve Eggs', 'Eve', 166667, 1e5, 650000, 2000, 0, 0, Date.now(), 0, Date.now(), 0, 0, 1, 1, .3, .3, 0, 0, 0, 0])]; UI.pubSel = 'EVE'; UI.investTab = 'players'; openInvest(); UI.investTab = 'players'; renderModal(true); const s = $('#modal .sheet'), c = [...document.querySelectorAll('#mBody .card h3')].find(h => /whole company/.test(h.textContent)); if (c) s.scrollTop = c.closest('.card').offsetTop - 50; });
  const card = await ph.evaluate(() => !!document.querySelector('#mBody [data-act=ofrmake]') && /Buy the whole company/.test($('#mBody').textContent));
  const wide2 = await ph.evaluate(() => $('#modal .sheet').scrollWidth > $('#modal .sheet').clientWidth + 1);
  await shot('offers-phone-incoming.png', () => { closeModal(); foundCo('Two Co', 'wheat', 1e5, 'me', 1); goCo(ROOT); S.pub = { ticker: 'HW', total: 1e5, own: 7e4, listed: Date.now(), paid: 0, divr: .3, divp: .3, divt: 0, issuet: 0 }; NET.offers = [{ id: 5, role: 'seller', status: 'open', ticker: 'HW', company: S.company, buyer: 'Finn', amount: 4.2e5, until: Date.now() + 20 * 3600e3 }]; UI.investTab = 'mine'; openInvest(); UI.investTab = 'mine'; renderModal(true); $('#modal .sheet').scrollTop = 0; });
  const inc = await ph.evaluate(() => !!document.querySelector('#mBody [data-act=ofryes]') && !document.querySelector('#mBody [data-act=ofryes]').classList.contains('off'));
  ok(card && inc && !wide1 && !wide2, 'on a sideways phone: Go public, the offer card and an incoming offer show, and nothing runs off the side');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 600)); process.exit(1); });
