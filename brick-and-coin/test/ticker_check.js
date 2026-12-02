#!/usr/bin/env node
/* Brick & Coin v0.40: the news ticker scrolls, on a laptop and a sideways phone; it loops without a jump, pauses under the
   mouse, stays still when everything fits or the player asks for less motion, and doesn't restart when nothing changed.

     python3 brick-and-coin/build.py && node brick-and-coin/test/ticker_check.js [page]

   Screenshots go to test/out/ (ticker_*.png). */
const { chromium } = require('playwright'); const path = require('path');
const page = process.argv[2] || path.join(__dirname, '..', 'public', 'index.html'), out = path.join(__dirname, 'out'); require('fs').mkdirSync(out, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const url = require('url').pathToFileURL(path.resolve(page)).href + '?nosplash';
const shift = () => { const t = document.querySelector('#ticker .tk-track'); return t ? new DOMMatrix(getComputedStyle(t).transform).m41 : 0; };
async function start(b, opts, tag) {
  const p = await b.newPage(opts); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForSelector('#start .title');
  await p.evaluate(() => { newGame('Hartley Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length }); begin(false);
    for (const t of ['Hartley Works signs a big lumber deal with the harbour', 'Timber prices climb after the storm on the coast']) pushNews(t, 'you'); });
  await p.waitForTimeout(600); return { p, errs, tag };
}
(async () => {
  const b = await chromium.launch();
  for (const [opts, tag] of [[{ viewport: { width: 1366, height: 768 } }, 'laptop'], [{ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }, 'phone']]) {
    console.log(tag);
    const { p, errs } = await start(b, opts, tag);
    const st = await p.evaluate(() => { const box = $('#ticker'), tr = box.querySelector('.tk-track'); return { items: box.querySelectorAll('.tk-run:not(.dup) .tk-item').length, go: tr.classList.contains('go'), dup: !!box.querySelector('.tk-run.dup'), w: box.querySelector('.tk-run').offsetWidth, room: box.clientWidth, vis: box.getBoundingClientRect().height > 0 }; });
    ok(st.vis && st.items >= 3, `the ticker shows all the latest headlines (${st.items})`);
    ok(st.w > st.room && st.go && st.dup, `they don't fit (${st.w}px in ${st.room}px), so they scroll, with a copy behind for the loop`);
    const a = await p.evaluate(shift); await p.waitForTimeout(1500); const c = await p.evaluate(shift);
    ok(c < a - 20, `it moves left at a reading pace (${Math.round(a - c)}px in 1.5 s)`);
    await p.screenshot({ path: path.join(out, `ticker_${tag}.png`) });
    await p.evaluate(() => renderTicker()); const d = await p.evaluate(shift);
    ok(d <= c, 'redrawing with the same news doesn’t send it back to the start');
    const seam = await p.evaluate(() => { const rs = document.querySelectorAll('#ticker .tk-run'); return Math.abs(rs[1].getBoundingClientRect().left - rs[0].getBoundingClientRect().right) < 1 && rs[0].offsetWidth === rs[1].offsetWidth; });
    ok(seam, 'the copy follows on exactly, so the loop has no jump');
    if (tag === 'laptop') {
      await p.hover('#ticker'); await p.waitForTimeout(200); const h1 = await p.evaluate(shift); await p.waitForTimeout(800); const h2 = await p.evaluate(shift);
      ok(Math.abs(h2 - h1) < 1, 'it stops under the mouse, so you can read it');
      await p.mouse.move(5, 5);
    }
    await p.evaluate(() => { pushNews('Short one', 'up'); }); await p.waitForTimeout(100);
    ok(await p.evaluate(() => /Short one/.test($('#ticker .tk-run').textContent)), 'news that comes in joins at the front');
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await p.close();
  }
  console.log('fits, or less motion');
  const { p } = await start(b, { viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' }, 'rm');
  const a = await p.evaluate(shift); await p.waitForTimeout(1000); const c = await p.evaluate(shift);
  ok(Math.abs(a - c) < 1 && a === 0, 'with “reduce motion” on, it stays still');
  const fit = await p.evaluate(() => { S.news = []; WS.news = []; TICK.key = ''; const wn = worldNews; window.worldNews = () => []; pushNews('Hi', 'you'); const tr = $('#ticker .tk-track'); window.worldNews = wn; return { go: tr.classList.contains('go'), dup: !!$('#ticker .tk-run.dup') }; });
  ok(!fit.go && !fit.dup, 'one short headline that fits stays still');
  await b.close(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})();
