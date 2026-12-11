#!/usr/bin/env node
/* Brick & Coin v0.50: Millbrook's made-up companies, for sale (src/56b_simco.js, the stream in 35_world.js).
   - More of them: the new stream opens one about every 4 hours from 9 Dec 2026; no two around at once share a name.
   - Each is a whole company (simCo): its value in your game is exactly what it's worth, its buildings fit its HQ and its
     lots, and it makes money.
   - Its owner can't be had: the asking price is at least what it would cost you to set it up, more than it's worth, and
     closing it straight away gets back far less than it cost. Lowballing locks you out for half an hour and puts 5% on;
     a fair offer gets a counter-offer, and taking it buys the company.
   - Buying it (with no server: the page opened as a file): it becomes one of your companies, the company you're in pays
     (neither a profit nor a level), it's gone from the list, the news says so, and it's still bought after a reload.
   - Invest → For sale on a laptop and a sideways phone: nothing runs off the side.

     python3 brick-and-coin/build.py && node brick-and-coin/test/simco_check.js [page]

   Screenshots go to test/out/ (simco_*.png). The buying across two players (first come, first served) is checked by
   hand against wrangler dev: see NEXT_SESSION.md. */
const { chromium } = require('playwright'); const path = require('path');
const page = process.argv[2] || path.join(__dirname, '..', 'public', 'index.html'), out = path.join(__dirname, 'out'); require('fs').mkdirSync(out, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const url = require('url').pathToFileURL(path.resolve(page)).href + '?nosplash';
const start = () => { newGame('Buyer Co', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length, pubTut: 1, grpTut: 2, chainTut: 1, ordTut: 1, grpHow: 1 }); S.level = 3; S.cash = 5e7; begin(false); };

(async () => { const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForSelector('#start .title'); await p.evaluate(`window.start = ${start.toString()}`);
  await p.evaluate(() => start()); await p.waitForTimeout(300);

  console.log('The stream');
  const st = await p.evaluate(() => {
    const al = simsAlive(WT), names = new Set(al.filter(s => s.n >= SIM2_N).map(s => s.co));
    const born = []; for (let m = 0; m < 60; m++) born.push(simOf(SIM2_N + m).born);
    const gaps = born.slice(1).map((t, i) => t - born[i]), life = []; for (let m = 0; m < 400; m++) { const s = simOf(SIM2_N + m); life.push((s.end - s.born) / 86400); }
    const old = simOf(100); // one from before 9 Dec: as it was in v0.49
    return { n: al.length, v2: al.filter(s => s.n >= SIM2_N).length, uniq: names.size, gap: gaps.reduce((a, x) => a + x, 0) / gaps.length / 3600, maxLife: Math.max(...life), old: [old.co, old.born, Math.round(old.end), old.name] };
  });
  ok(st.n >= 20 && st.v2 >= 10, `companies around now: ${st.n} (${st.v2} from the new stream)`);
  ok(st.uniq === st.v2, 'no two from the new stream around at once share a name');
  ok(Math.abs(st.gap - 4) < .5 && st.maxLife <= 21.01, `one opens about every ${st.gap.toFixed(1)} h, none lasts over three weeks (${st.maxLife.toFixed(1)} days at most)`);
  ok(st.old.join() === 'Kettle Ironworks,2170875,2627079,Otto_Rich', `one from before 9 Dec is as it was (${st.old.join(', ')})`);

  console.log('Whole companies, priced by owners who know them');
  const cs = await p.evaluate(() => simsAlive(WT).map(s => { const q = simQuote(s), c = simCo(s), v = withCo(c, townValue), nb = c.lots.filter(l => l && l.b !== 'hq');
    const lotsOk = nb.every((l, i) => true) && c.lots.every((l, i) => !l || l.b === 'hq' || ZONE_LEVEL[Math.floor(i / 12)] <= c.level);
    return { co: s.co, no: q.no || '', now: q.now, v, units: nb.reduce((a, l) => a + l.lv, 0), cap: withCo(c, capMax), lotsOk, prods: new Set(nb.map(l => l.b)).size, maxLv: Math.max(0, ...nb.map(l => l.lv)), lv: c.level,
      profit: withCo(c, steadyNet), ask: q.ask, cost: q.cost, close: withCo(c, () => closeValue(c)) }; }));
  const sale = cs.filter(x => !x.no);
  ok(cs.every(x => Math.abs(x.v - x.now) <= Math.max(2, x.now * .002)), 'each one’s value in your game is what it’s worth');
  ok(cs.every(x => x.units <= x.cap && x.lotsOk && x.prods <= 5 && x.maxLv <= 5), 'its buildings fit its HQ, its lots and the 5-product limit');
  ok(sale.every(x => x.profit > 0), `each one for sale makes money (${sale.length} of ${cs.length} for sale)`);
  ok(sale.every(x => x.ask >= x.cost && x.ask > x.now * 1.2), 'the asking price is at least what it would cost to set up, and well over what it’s worth');
  ok(sale.every(x => x.close < x.ask * .6), 'closing one straight after buying it gets back far less than it cost');
  console.log('       e.g. ' + sale.slice(0, 3).map(x => `${x.co}: worth $${Math.round(x.now)}, asks $${x.ask}, makes $${Math.round(x.profit)}/min`).join('; '));

  console.log('Haggling');
  const h = await p.evaluate(() => {
    const s = simsAlive(WT).find(s => { const q = simQuote(s); return !q.no && !q.retiring && q.ask < 4e7; }), q = simQuote(s), o = {};
    o.insult = simOffer(s, q.ask * .7); const q2 = simQuote(s); o.lock = !!q2.lock; o.bumped = q2.bumped && q2.ask > q.ask * 1.04;
    o.locked = simOffer(s, q.ask * 2).no || '';
    ROOT.grp.simTalk = {};
    o.c1 = simOffer(s, Math.ceil(q.floor + 1)); o.q3 = simQuote(s);
    o.take = simOffer(s, o.q3.counter || 0);
    ROOT.grp.simTalk = {};
    const r = []; for (let k = 0; k < 4; k++) r.push(simOffer(s, Math.ceil(q.floor + 1)));
    o.rounds = r.map(x => x.counter ? 'counter' : x.deal ? 'deal' : 'no');
    ROOT.grp.simTalk = {}; o.full = simOffer(s, q.ask); o.ask = q.ask;
    return o;
  });
  ok(!!h.insult.no && h.insult.insult && h.lock && h.bumped, `far too little is an insult: half an hour without talks, and 5% more for a day (“${h.insult.no}”)`);
  ok(/won’t talk/.test(h.locked), 'while it lasts, not even a good offer gets through');
  ok(h.c1.counter > 0 && h.q3.counter === h.c1.counter && h.c1.counter <= h.ask, `a fair offer gets a counter-offer ($${h.c1.counter} of $${h.ask})`);
  ok(h.take.deal === h.c1.counter, 'and taking it is a deal at that price');
  ok(h.rounds.join() === 'counter,counter,counter,no', `after 3 rounds they take a break (${h.rounds.join(', ')})`);
  ok(h.full.deal === h.ask, 'the asking price is always a deal');

  console.log('Buying one (no server)');
  await p.evaluate(() => { ROOT.grp.simTalk = {}; UI.investTab = 'sale'; openModal('stocks'); });
  await p.waitForTimeout(400);
  const sel = await p.evaluate(() => { const s = simsAlive(WT).find(s => { const q = simQuote(s); return !q.no && q.ask < 4e7; }); UI.simSel = simSid(s); UI.modalSig = ''; renderModal(); return { sid: simSid(s), co: s.co, ask: simQuote(s).ask, cash: S.cash, put: S.put || 0, lvv: levelValue() }; });
  await p.screenshot({ path: path.join(out, 'simco_sale.png') });
  await p.click('#mBody [data-act=simask]'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => UI.confirm === 'sima' && /Tap again/.test($('#mBody [data-act=simask]').textContent)), 'Pay the asking price asks for a second tap');
  await p.click('#mBody [data-act=simask]'); await p.waitForTimeout(600);
  const got = await p.evaluate(sel => { const c = allCos().find(x => x.simFrom && x.simFrom.sid === sel.sid); return c ? { n: allCos().length, co: c.company, put: c.put, v: withCo(c, townValue), lv: c.level, blds: c.lots.filter(l => l && l.b !== 'hq').length,
    cash: S.cash, myPut: S.put || 0, lvv: levelValue(), listed: simsAlive(WT).some(s => simSid(s) === sel.sid), news: worldNews(5).map(x => x.text).join(' | '), mine: S.news[0] && S.news[0].text, prof: withCo(c, profitMade) } : null; }, sel);
  ok(!!got && got.n === 2 && got.co === sel.co && got.blds > 0, `it’s one of your companies (${got && got.co}, ${got && got.blds} buildings, Level ${got && got.lv})`);
  ok(got && Math.abs(sel.cash - got.cash - sel.ask) < 1 && Math.abs(got.put - sel.ask) < 1 && Math.abs(got.lvv - sel.lvv) < 1, 'the company you’re in paid the asking price, and it moved no level');
  ok(got && got.prof > 0, `its profit shows from the start ($${got && Math.round(got.prof)}/min)`);
  ok(got && !got.listed, 'it’s gone from the list');
  ok(got && got.news.includes(`buys ${sel.co}`) && /buys/.test(got.mine), 'the news says who bought it');
  await p.evaluate(() => saveLocal());
  await p.goto(url); await p.waitForSelector('#start .title'); await p.click('[data-act=continue]'); await p.waitForTimeout(800);
  const re = await p.evaluate(sid => ({ n: allCos().length, listed: simsAlive(WT).some(s => simSid(s) === sid) }), sel.sid);
  ok(re.n === 2 && !re.listed, `after a reload it’s still yours, and still off the list (${JSON.stringify(re)})`);

  console.log('On screen');
  for (const [w, hgt, tag, touch] of [[1280, 800, 'laptop', false], [844, 390, 'phone', true]]) {
    const q = await b.newPage({ viewport: { width: w, height: hgt }, hasTouch: touch, isMobile: touch }); q.on('pageerror', e => errs.push(e.message));
    await q.goto(url); await q.waitForSelector('#start .title'); await q.evaluate(`window.start = ${start.toString()}`); await q.evaluate(() => start());
    await q.evaluate(() => { UI.investTab = 'sale'; openModal('stocks'); }); await q.waitForTimeout(500);
    const wide = await q.evaluate(() => { const W = innerWidth; return [...document.querySelectorAll('#mBody *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > W + 1; }).length; });
    const tab = await q.evaluate(() => { const t = $('#modal [data-act=itab][data-v=sale]'); const r = t.getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth; });
    ok(wide === 0 && tab, `${tag}: the For sale tab shows, and nothing runs off the side`);
    await q.screenshot({ path: path.join(out, `simco_${tag}.png`) });
    await q.close();
  }
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  console.log(fails ? `\n${fails} problem(s)` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})();
