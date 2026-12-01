#!/usr/bin/env node
/* Brick & Coin v0.36: quality of life. Tear down mode on the map (by touch, on a sideways phone), Undo, tear down all of
   one kind (never the HQ), share charts with no gaps and no freeze, profitSteady counting goods put into storage, banners
   under the top bar.

     python3 brick-and-coin/build.py && node brick-and-coin/test/qol_check.js [page]

   Screenshots go to test/out/ (qol_*.png). */
const { chromium } = require('playwright'); const path = require('path');
const page = process.argv[2] || path.join(__dirname, '..', 'public', 'index.html'), out = path.join(__dirname, 'out'); require('fs').mkdirSync(out, { recursive: true }); let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const url = require('url').pathToFileURL(path.resolve(page)).href + '?nosplash';
const town = () => { running = false; WT = 1e6; worldReset(); newGame('Hartley Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length, pubTut: 1, grpTut: 2, chainTut: 1, ordTut: 1, grpHow: 1 });
  S.cash = 5e4; let n = 0; for (let i = 0; i < LOTS && n < 5; i++) if (!S.lots[i] && lotUnlocked(i) && !build(i, 'wood')) n++; S.cash = 1000; begin(false); };
const lotPos = i => { const { x, y } = lotXY(i); centerOn(TX + x + LOT / 2, TY + y + LOT / 2); render(0); const r = canvas.getBoundingClientRect(); return { x: r.left + (x + offX() + LOT / 2) * CAM.s, y: r.top + (y + offY() + LOT / 2) * CAM.s }; };
(async () => { const b = await chromium.launch(); const errs = [];

  console.log('Tear down by touch, on a sideways phone');
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForSelector('#start .title'); await p.evaluate(`window.town = ${town.toString()}; window.lotPos = ${lotPos.toString()}`);
  await p.evaluate(() => town()); await p.waitForTimeout(400);
  await p.tap('#tearBtn'); await p.waitForTimeout(200);
  const on = await p.evaluate(() => ({ on: UI.tear, bar: !$('#tearBar').hidden, pill: $('#goalPill').hidden }));
  ok(on.on && on.bar && on.pill, 'the hammer turns it on: a bar says so, the goal pill steps aside');
  const i = await p.evaluate(() => S.lots.findIndex(l => l && l.b === 'wood')), c0 = await p.evaluate(() => S.cash), spent = await p.evaluate(i => S.lots[i].spent, i);
  let pos = await p.evaluate(i => lotPos(i), i); await p.touchscreen.tap(pos.x, pos.y); await p.waitForTimeout(200);
  const t1 = await p.evaluate(i => ({ gone: !S.lots[i], cash: S.cash, n: countBuildings(), undo: !!$('#toasts .undo button'), sel: UI.sel, got: TEAR.undo.length && TEAR.undo[TEAR.undo.length - 1].got, td: TEAR_DOWN }), i);
  ok(t1.gone && t1.n === 4 && t1.got === Math.round(spent * t1.td) && Math.abs(t1.cash - c0 - t1.got) < 5 && t1.sel === null, `one tap tears it down, for ${t1.td * 100}% back ($${t1.got}), without opening its panel`);
  ok(t1.undo, 'an Undo button on the banner');
  await p.screenshot({ path: path.join(out, 'qol_tear_phone.png') });
  pos = await p.evaluate(() => lotPos(HQ_LOT)); await p.touchscreen.tap(pos.x, pos.y); await p.waitForTimeout(150);
  ok(await p.evaluate(() => S.lots[HQ_LOT] && S.lots[HQ_LOT].b === 'hq'), 'a tap on the HQ leaves it standing');
  await p.tap('#toasts .undo button'); await p.waitForTimeout(150);
  const t2 = await p.evaluate((i) => ({ back: !!S.lots[i] && S.lots[i].b === 'wood', n: countBuildings(), cash: S.cash }), i);
  ok(t2.back && t2.n === 5 && Math.abs(t2.cash - c0) < 5, 'Undo puts it back as it was and takes the money back');
  // two in a row, undone one at a time
  const two = await p.evaluate(() => { const ls = S.lots.map((l, i) => l && l.b === 'wood' ? i : -1).filter(i => i >= 0).slice(0, 2); for (const i of ls) tearTap(i); const n1 = countBuildings(); tearUndo(); const n2 = countBuildings(); tearUndo(); return [n1, n2, countBuildings()]; });
  ok(two.join() === '3,4,5', `several in a row are undone one at a time (${two})`);
  // spent the money: no undo
  const spentE = await p.evaluate(() => { const i = S.lots.findIndex(l => l && l.b === 'wood'); tearTap(i); S.cash = 0; const e = tearUndo(); S.cash = 1000; return { e, gone: !S.lots[i] }; });
  ok(/spent/.test(spentE.e) && spentE.gone, `no Undo once the money is spent (“${spentE.e}”)`);
  await p.tap('#tearBtn'); await p.waitForTimeout(100);
  const off = await p.evaluate(() => { const i = S.lots.findIndex(l => l && l.b === 'wood'); const { x, y } = lotXY(i); return { on: UI.tear, bar: $('#tearBar').hidden, i }; });
  ok(!off.on && off.bar, 'Done turns it off');
  pos = await p.evaluate(i => lotPos(i), off.i); await p.touchscreen.tap(pos.x, pos.y); await p.waitForTimeout(300);
  ok(await p.evaluate(i => !!S.lots[i] && UI.sel && UI.sel.i === i, off.i), 'then a tap opens a building again');

  console.log('Tear down all of one kind');
  const all = await p.evaluate(() => { selectLot(HQ_LOT); renderSide(true); const n0 = countBuildings(), c0 = S.cash, g = tearDownGain('wood');
    $('#side [data-act=tearall][data-p=wood]').click(); const n1 = countBuildings();
    $('#side [data-act=tearall][data-p=wood]').click(); const n2 = countBuildings(), hq = S.lots[HQ_LOT].b, got = S.cash - c0;
    tearUndo(); return { n0, n1, n2, hq, got: Math.round(got), g, back: countBuildings() }; });
  ok(all.n1 === all.n0 && all.n2 === 0 && all.hq === 'hq', `HQ card: the first tap asks, the second tears down all ${all.n0} (the HQ stays)`);
  ok(Math.abs(all.got - all.g) <= 1 && all.back === all.n0, `paid what it said ($${all.got}), and Undo puts all of them back`);
  const pnl = await p.evaluate(() => { const i = S.lots.findIndex(l => l && l.b === 'wood'); selectLot(i); renderSide(true); const n0 = countBuildings(); $('#side [data-act=demolish]').click(); return { one: countBuildings() === n0 - 1, sel: UI.sel, allBtn: (() => { selectLot(S.lots.findIndex(l => l && l.b === 'wood')); renderSide(true); return !!$('#side [data-act=tearall]'); })() }; });
  ok(pnl.one && pnl.allBtn, 'a building’s panel: Tear down is one tap, and there’s an All of them button');
  ok(await p.evaluate(() => { const e = demolish(HQ_LOT), r = tearDown([HQ_LOT]); return e && !r.lots.length && S.lots[HQ_LOT].b === 'hq'; }), 'never the HQ, whatever asks');

  console.log('Banners under the top bar');
  const ban = await p.evaluate(async () => { S.level = 3; S.cash = 5e5; selectLot(-1); UI.gtab = 'new'; openModal('group'); return 1; });
  await p.fill('#mBody input[data-slide="fnd.name"]', 'Pine Co'); await p.press('#mBody input[data-slide="fnd.name"]', 'Enter'); await p.waitForTimeout(500);
  const bt = await p.evaluate(() => { const e = [...document.querySelectorAll('#toasts .toast')].find(x => /opens for business/.test(x.textContent)); return { co: S.company, top: e && Math.round(e.getBoundingClientRect().top), bar: Math.round($('#top').getBoundingClientRect().bottom) }; });
  ok(bt.co === 'Pine Co' && bt.top >= bt.bar, `“opens for business” sits under the top bar (${bt.top} ≥ ${bt.bar})`);
  await p.screenshot({ path: path.join(out, 'qol_found_phone.png') });
  await p.close();

  console.log('Share charts');
  const q = await b.newPage({ viewport: { width: 1280, height: 800 } }); q.on('pageerror', e => errs.push(e.message));
  await q.goto(url); await q.waitForSelector('#start .title');
  const ch = await q.evaluate(async () => {
    newGame('Hartley Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length }); begin(false);
    const now = Date.now(), row = ['ABCD', 'Abc Co', 'bob', 1e6, 6e5, 2e6, 1e4, 0, 0, now, 0, now - 2e8, 0, 0, 0, 1, .3, .3, 0, 0, 0, 0, 0, 0, 0];
    NET.listings = [pubParse(row)]; const L = NET.listings[0];
    const raw = []; for (let t = Math.floor((now - 24 * 3600e3) / 300e3) * 300e3 + 300e3; t < now - 3600e3; t += 300e3) if (t < now - 16 * 3600e3 || t > now - 10 * 3600e3) raw.push([t, pubFair(L)]);
    PUBH.ABCD = { at: Date.now() + 1e9, raw, busy: false };
    PUBL.ABCD = []; for (let t = now - 1200e3; t < now; t += 10e3) PUBL.ABCD.push([t, pubPrice(L)]);
    const t0 = performance.now(); pubSeries('ABCD', '1d'); const first = performance.now() - t0;
    let s = []; for (let k = 0; k < 20; k++) { await new Promise(r => setTimeout(r, 200)); s = pubSeries('ABCD', '1d'); }
    let gap = 0; for (let k = 1; k < s.length; k++) gap = Math.max(gap, s[k][0] - s[k - 1][0]);
    // the same day with no hole: where the company's part didn't change, the filled prices are the ones it would have had
    const full = []; for (let t = Math.floor((now - 24 * 3600e3) / 300e3) * 300e3 + 300e3; t < now - 3600e3; t += 300e3) full.push([t, pubFair(L)]);
    PUBH.ABCD.raw = full; const f = new Map(pubSeries('ABCD', '1d').map(x => [x[0], x[1]])); let jump = 0, n = 0;
    for (const [t, v] of s) if (t > now - 16 * 3600e3 && t < now - 10 * 3600e3 && f.has(t)) { n++; jump = Math.max(jump, Math.abs(v / f.get(t) - 1)); }
    if (n < 60) jump = 1;
    // the server's own points come out as before: its price times the mood and the wander
    const t = raw[10][0], p = s.find(x => x[0] === t), want = raw[10][1] * pubMoodAt(t / 1000 - WORLD.epoch) * pubWander(L, t / 1000 - WORLD.epoch);
    return { first, gap: gap / 60e3, jump, same: p && Math.abs(p[1] / want - 1) < 1e-9, span: (s[s.length - 1][0] - s[0][0]) / 3600e3 };
  });
  ok(ch.first < 20, `opening a chart takes ${ch.first.toFixed(1)} ms (a day of the market's mood is worked out a little at a time)`);
  ok(ch.gap <= 7.5 && ch.span > 22, `no gaps: at most ${ch.gap.toFixed(1)} minutes between points over ${ch.span.toFixed(1)} hours, a 6-hour hole filled`);
  ok(ch.jump < 1e-6, `the filled hole matches the prices the company would have had (off by ${ch.jump.toExponential(1)} at most)`);
  ok(ch.same, 'the server’s 5-minute prices are shown as before');
  await q.close();

  console.log('profitSteady after a big build');
  const r = await b.newPage(); r.on('pageerror', e => errs.push(e.message)); await r.goto(url); await r.waitForSelector('#start .title');
  const st = await r.evaluate(() => {
    running = false; WT = 1e6; worldReset(); newGame('Steady Co', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length });
    S.level = 4; S.hqLv = HQ_COST.length - 1; S.whLv = WH_CAP.length - 1; for (const q of PIDS) S.unlocked[q] = true; S.cash = 3e6; fillAll(); for (let k = 0; k < 3; k++) upgradeAll();
    for (let k = 0; k < 9000; k++) step(.2);
    const before = profitSteady();
    S.cash += 5e6; for (let k = 0; k < 3; k++) upgradeAll(); for (const q of activeProducts()) S.flow[q] = 'keep';   // goods held back, as Auto does in a slump
    let low = Infinity; for (let m = 1; m <= 12; m++) { for (let k = 0; k < 300; k++) step(.2); low = Math.min(low, profitSteady()); if (m === 4) for (const q of activeProducts()) S.flow[q] = 'auto'; }
    return { before: Math.round(before), low: Math.round(low), made: Math.round(profitMade()), steady: Math.round(profitSteady()) };
  });
  console.log('  ' + JSON.stringify(st));
  ok(st.low >= st.before * .9, `goods put into storage count: it never drops below what it was (low $${st.low}/min, before $${st.before}/min)`);
  ok(st.steady > st.before && st.steady <= st.made * 1.05, `it rises toward what the top bar says ($${st.steady} → $${st.made}/min)`);
  await r.close();

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})();
