#!/usr/bin/env node
/* Brick & Coin v0.42: the random-walk market, in numbers (and a few pass/fail checks).

     python3 brick-and-coin/build.py && node brick-and-coin/test/market_numbers.js [--page FILE] [--days 60]

   From the switch (MKT_SWITCH) on: no jump at the switch; how much each asset swings in an hour and a day; how often a day,
   a week ends up; what holding pays (bought at random times, after the fee); whether a rise tends to be given back (it
   mustn't: the hour after an up hour is a coin flip); and whether "buy right after a crash headline, sell later" beats the
   fees (it mustn't, on average). */
const { chromium } = require('playwright'); const path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const PAGE = path.resolve(arg('--page', path.join(__dirname, '..', 'public', 'index.html'))), DAYS = +arg('--days', 120);
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.goto(require('url').pathToFileURL(PAGE).href + '?nosplash'); await p.waitForSelector('#start .title');
  const r = await p.evaluate(D => {
    const T0 = MKT_SWITCH, evs = eventsBetween(T0 - EV_KEEP, T0 + (D + 1) * 86400), H = 3600, o = { a: {} };
    const before = marketAt(T0 - 1, evs).p, at0 = marketAt(T0, evs).p, after = marketAt(T0 + 1, evs).p;
    o.jump = Math.max(...Object.keys(at0).map(k => Math.abs(Math.log(at0[k] / before[k])) + Math.abs(Math.log(after[k] / at0[k]))));
    const P = []; for (let t = T0; t <= T0 + D * 86400; t += H) P.push(marketAt(t, evs).p);
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length, sd = a => { const m = avg(a); return Math.sqrt(avg(a.map(x => (x - m) ** 2))); };
    for (const a of ASSETS) {
      const v = P.map(x => x[a.t]), lr = []; for (let i = 1; i < v.length; i++) lr.push(Math.log(v[i] / v[i - 1]));
      const day = [], week = []; for (let i = 0; i + 24 < v.length; i++) day.push(v[i + 24] / v[i] - 1); for (let i = 0; i + 168 < v.length; i++) week.push(v[i + 168] / v[i] - 1);
      let c = 0, n = 0; for (let i = 1; i < lr.length; i++) { c += lr[i] * lr[i - 1]; n++; } const ac = c / n / (sd(lr) ** 2);
      const fee = a.crypto ? FEE.crypto : FEE.stock;
      o.a[a.t] = { risk: a.risk, hour: sd(lr), daySd: sd(day.map(x => Math.log(1 + x))), dayUp: day.filter(x => x > 0).length / day.length, weekUp: week.filter(x => x > 0).length / week.length,
        dayMean: avg(day), dayAfterFee: avg(day.map(x => (1 + x) * (1 - fee) * (1 - fee) - 1)), weekAfterFee: avg(week.map(x => (1 + x) * (1 - fee) * (1 - fee) - 1)), weekMedian: week.slice().sort((x, y) => x - y)[week.length >> 1], ac, span: [Math.min(...v), Math.max(...v)] };
    }
    // the crash flip: buy a minute after a down headline about one asset, sell 1 h / 6 h later, after fees both ways
    const flips = { h1: [], h6: [] };
    for (const e of evs) { if (e.t < T0 || e.t > T0 + D * 86400 - 7 * H || e.kind !== 'down' || e.jumps.length !== 1) continue; const k = e.jumps[0][0]; if (k === 'mkt' || k === 'house') continue;
      const a = ASSETS.find(x => x.t === k); if (!a) continue; const fee = a.crypto ? FEE.crypto : FEE.stock, px = t => marketAt(t, evs).p[k], b0 = px(e.t + 60);
      flips.h1.push(px(e.t + 60 + H) / b0 * (1 - fee) ** 2 - 1); flips.h6.push(px(e.t + 60 + 6 * H) / b0 * (1 - fee) ** 2 - 1); }
    o.flip1 = avg(flips.h1); o.flip6 = avg(flips.h6); o.nflip = flips.h1.length;
    // the running sums give what adding up every headline gives (the slow way, as written before the speed-up)
    const slow = (t, ev) => { const J = { mkt: 0 }; for (const e of ev) { if (e.t > t) break; const age = t - e.t; if (age > 4 * RW.tauNews) continue;
      for (const [k, x, tau, ramp] of e.jumps) { if (k === 'house') continue; const r = ramp ? Math.min(1, age / ramp) : 1, a2 = Math.max(0, age - ramp);
        J[k] = (J[k] || 0) + x * (k === 'PXC' ? RW.newsPxc : k === 'mkt' ? 1 : RW.news) * r * (RW.hype * Math.exp(-a2 / RW.tauHype) + (1 - RW.hype) * Math.exp(-a2 / RW.tauNews)); } } return J; };
    let worst = 0, worstH = 0; for (let i = 0; i < 40; i++) { const t = T0 + 86400 * 5 + i * 3571, ev = eventsBetween(t - EV_KEEP, t + 600), a2 = jumpSums2(t, ev), b2 = slow(t, ev), o1 = jumpSums(t, ev), h2 = houseJumps(t, ev);
      for (const k of new Set([...Object.keys(a2), ...Object.keys(b2)])) worst = Math.max(worst, Math.abs((a2[k] || 0) - (b2[k] || 0)));
      worstH = Math.max(worstH, Math.abs(o1.house - h2.house), Math.abs(o1.mkt - h2.mkt)); }
    o.same = worst; o.sameH = worstH;
    return o;
  }, DAYS);
  const pc = (x, d = 1) => (x * 100).toFixed(d) + '%';
  console.log(`Market over ${DAYS} days from the switch`);
  console.log('         risk      1h swing  1d swing  day up  week up  day mean  week, after fees  week median  hour-to-hour  range');
  for (const k in r.a) { const a = r.a[k]; console.log(`  ${k.padEnd(5)}  ${a.risk.padEnd(8)}  ${pc(a.hour, 2).padStart(7)}  ${pc(a.daySd).padStart(7)}  ${pc(a.dayUp, 0).padStart(5)}  ${pc(a.weekUp, 0).padStart(6)}  ${pc(a.dayMean, 2).padStart(7)}  ${pc(a.weekAfterFee, 2).padStart(15)}  ${pc(a.weekMedian).padStart(9)}  ${a.ac.toFixed(3).padStart(10)}   ${a.span[0].toFixed(2)}-${a.span[1].toFixed(2)}`); }
  console.log(`  buying a minute after a crash headline (${r.nflip}), selling 1 h later: ${pc(r.flip1, 2)}, 6 h later: ${pc(r.flip6, 2)} (after fees)`);
  ok(r.same < 1e-9 && r.sameH < 1e-9, `the quick news sums match adding up every headline (off by ${r.same.toExponential(1)}, homes ${r.sameH.toExponential(1)})`);
  ok(r.jump < .002, `no jump at the switch (largest move around it ${pc(r.jump, 3)})`);
  ok(Object.values(r.a).every(a => Math.abs(a.ac) < .12), 'a rise isn’t given back: hour-to-hour correlation near zero for every asset');
  ok(Object.values(r.a).every(a => a.weekAfterFee > 0), 'holding a week pays on average, after the fee both ways, for every asset');
  ok(Object.values(r.a).filter(a => a.weekUp > .5).length >= 7 && r.a.MB10.weekUp > .55, 'most weeks end up (the index more often than not), for nearly every asset');
  ok(r.a.MB10.hour < r.a.TSW.hour && r.a.TSW.hour < r.a.NOVA.hour && r.a.CRMB.hour < r.a.TSW.hour, 'the riskier, the wilder (index < low < medium < high)');
  ok(r.a.PXC.hour < .04 && r.a.NOVA.hour < .035, `PixCoin and Nova swing a lot but not absurdly (${pc(r.a.PXC.hour, 2)} and ${pc(r.a.NOVA.hour, 2)} an hour)`);
  ok(r.flip1 < .003 && r.flip6 < .01, 'buying right after a crash headline doesn’t beat holding by much after fees');
  await b.close(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})();
