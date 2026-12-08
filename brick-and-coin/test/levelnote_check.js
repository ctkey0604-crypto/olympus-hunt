#!/usr/bin/env node
/* Brick & Coin v0.50: levels say what they leave out. A level counts what a company has made: money that came in from your
   other companies (your own dividends included) or from investors doesn't count (levelValue(), c.put, pub.raised). Odysseus's
   first company held $1.9B of dividends from his public companies, so it read "Level 9: $1.7B of $2.5B" under a net worth of
   $3.6B with nothing saying why. Now the goal pill, the goal card, the bar at the top and Your companies say it, with the
   company's name; small amounts stay quiet. The rule itself doesn't change.

     python3 brick-and-coin/build.py && node brick-and-coin/test/levelnote_check.js [page]

   Screenshots go to test/out/ (levelnote_*.png). */
const { chromium } = require('playwright'); const path = require('path');
const page = process.argv[2] || path.join(__dirname, '..', 'public', 'index.html'), out = path.join(__dirname, 'out'); require('fs').mkdirSync(out, { recursive: true }); let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const url = /^https?:/.test(page) ? page + (page.includes('?') ? '&' : '?') + 'nosplash' : require('url').pathToFileURL(path.resolve(page)).href + '?nosplash';
// an account shaped like Odysseus's: a big first company that's all his, holding $1.86B of his own dividends, at Level 8 with
// the Level 9 goal up, and a second company that's public (a listing faked: nothing here talks to the server)
const odys = () => { running = false; WT = 1e6; worldReset(); newGame('Odysseus LLC', 'wood');
  Object.assign(S, { tut: TUT_DONE, pubTut: 1, grpTut: 2, chainTut: 1, ordTut: 1, grpHow: 1, level: 8, cash: 5e7 });
  foundCo('Odysseus Iron', 'ore', 4e7, 'me', 3); const P = allCos()[1]; P.level = 8; P.pub = { ticker: 'OIDY', total: 196078.43, own: 100000, listed: Date.now(), paid: 0, raised: 11.4e6 }; P.cash += 11.4e6;
  const H = mainCo(); H.cash = 3.3e9; H.put = 1.86e9; H.gdone = GOALS.filter(g => !['lv9', 'lv10', 'lmall'].includes(g.id)).map(g => g.id); H.goal = H.gdone.length; H.gskip = ['lmall'];
  begin(false); updateTop(); renderGoalPill(); };
const read = () => ({ pill: $('#goalPill').innerText, pillHidden: $('#goalPill').hidden, next: $('#lvNext').textContent, short: $('#lvShort').textContent, tip: $('#lvBarWrap').parentNode.title,
  lv: Math.round(levelValue()), cv: Math.round(companyValue()), nw: Math.round(netWorth()), level: S.level, gprog: LIVE.gprog() });
(async () => { const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForSelector('#start .title'); await p.evaluate(`window.odys = ${odys.toString()}; window.read = ${read.toString()}`);

  console.log('A company full of dividends from your other companies');
  await p.evaluate(() => odys()); await p.waitForTimeout(300);
  let r = await p.evaluate(() => read());
  ok(r.level === 8 && Math.abs(r.lv - (r.cv - 1.86e9)) < 1e3, `the rule is as before: worth ${(r.cv / 1e9).toFixed(2)}B, ${(r.lv / 1e9).toFixed(2)}B toward Level 9 (the dividends don't count), still Level 8`);
  ok(/Level 9: \$1\.\d\dB of \$2\.50B, not counting \$1\.86B from your other companies/.test(r.next), `the bar under net worth says what it leaves out: "${r.next}"`);
  ok(/Odysseus LLC’s value/.test(r.tip) && /\$1\.86B from your other companies/.test(r.tip), 'its tip says what net worth and the bar each count');
  ok(/Odysseus LLC, not counting \$1\.86B from your other companies/.test(r.pill), `the goal pill names the company and what it leaves out: "${r.pill.replace(/\n/g, ' / ')}"`);
  ok(/of \$2,500,000,000|of \$2\.50B/.test(r.gprog) && /Odysseus LLC’s worth/.test(r.gprog) && /not counting \$1\.86B from your other companies/.test(r.gprog), `the goal card too: "${r.gprog}"`);
  await p.screenshot({ path: path.join(out, 'levelnote_laptop.png') });

  console.log('Your companies');
  await p.evaluate(async () => { UI.gsel = 0; UI.gtab = 'cos'; openModal('group'); await new Promise(f => setTimeout(f, 500)); });
  let k = await p.evaluate(() => ({ kv: $('.codetail .kv').innerText, note: $('.codetail [data-live^=colvo]').innerText, hid: $('.codetail [data-live^=colvo]').hidden }));
  ok(/To Level 9\s+\$1\.\d\dB of \$2\.50B/.test(k.kv), 'each company shows its way to the next level');
  ok(!k.hid && /^Not counting \$1\.86B from your other companies: money that comes in from elsewhere doesn’t count toward a level/.test(k.note), `and says what it leaves out: "${k.note}"`);
  await p.screenshot({ path: path.join(out, 'levelnote_companies.png') });
  await p.evaluate(async () => { UI.gsel = 1; renderModal(true); await new Promise(f => setTimeout(f, 500)); });
  k = await p.evaluate(() => ({ note: $('.codetail [data-live^=colvo]').innerText }));
  ok(/^Not counting \$40\.?0?M from your other companies or \$11\.4M from investors/.test(k.note), `a public one founded with money from another counts neither that nor its investors’: "${k.note}"`);
  await p.evaluate(() => closeModal());

  console.log('Small amounts stay quiet');
  r = await p.evaluate(() => { const H = mainCo(); H.put = 1e6; H.cash = 2e9; updateTop(); renderGoalPill(); return read(); });
  ok(!/not counting/.test(r.next) && !/not counting/.test(r.pill) && !/not counting/.test(r.gprog), `$1M of $2.5B isn't worth a word: "${r.next}"`);
  r = await p.evaluate(() => { running = false; worldReset(); newGame('Plain Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: 6, gdone: ['first', 'sales', 'three', 'unlock', 'factory', 'hq'], pubTut: 1 }); S.cash = 4000; begin(false); updateTop(); renderGoalPill(); return read(); });
  ok(!/not counting/.test(r.next + r.pill + r.gprog) && /Level 2: \$/.test(r.next), `a single company with nothing moved in reads as before: "${r.next}"`);

  console.log('On a phone');
  const q = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); q.on('pageerror', e => errs.push(e.message));
  await q.goto(url); await q.waitForSelector('#start .title'); await q.evaluate(`window.odys = ${odys.toString()}; window.read = ${read.toString()}`);
  await q.evaluate(() => odys()); await q.waitForTimeout(400);
  r = await q.evaluate(() => read());
  ok(!r.pillHidden && /Odysseus LLC, not counting \$1\.86B/.test(r.pill) && /^Level 9: \$1\.\d+B of \$2\.5B$/.test(r.short), `the pill says it, the bar's label stays short: "${r.short}"`);
  const fit = await q.evaluate(() => { const e = $('#goalPill'), a = e.getBoundingClientRect(); return a.right <= innerWidth && a.bottom <= innerHeight; });
  ok(fit, 'the goal pill stays on screen');
  await q.screenshot({ path: path.join(out, 'levelnote_phone.png') });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); process.exit(fails ? 1 : 0);
})();
