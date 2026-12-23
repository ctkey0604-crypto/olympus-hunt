/* Brick & Coin v0.53, the tidy-up: Trading Cards off, the layout on every screen, banners out of the way, windows opening at
   the top, previews at their true shape, and no dead ends.  node brick-and-coin/test/tidy_check.js [page] */
const { chromium } = require('playwright'), path = require('path');
const page = path.resolve(process.argv[2] || path.join(__dirname, '..', 'public', 'index.html')), out = path.join(__dirname, 'out');
require('fs').mkdirSync(out, { recursive: true });
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const touch = { hasTouch: true, isMobile: true };
const SCREENS = {
  upright: { viewport: { width: 390, height: 844 }, ...touch }, small: { viewport: { width: 360, height: 640 }, ...touch },
  sideways: { viewport: { width: 844, height: 390 }, ...touch }, laptop: { viewport: { width: 1280, height: 720 } }, short: { viewport: { width: 1024, height: 600 } },
};
const WINDOWS = ['menu', 'prod', 'market', 'board', 'orders', 'group', 'community', 'inv:portfolio', 'inv:stocks', 'inv:re', 'inv:players', 'inv:sale', 'inv:mine'];

async function screen(b, name, o) {
  const c = await b.newContext(o); if (o.viewport.height > o.viewport.width) await c.addInitScript(() => localStorage.setItem('inspirapixel_bizgame_view', 'up'));   // v0.54: upright by choice (it plays sideways otherwise: phone_check.js)
  const p = await c.newPage(), say = (c, m) => ok(c, `[${name}] ${m}`);
  const phone = !!o.hasTouch, up = o.viewport.height > o.viewport.width;
  p.on('pageerror', e => say(false, 'page error: ' + e.message));
  await p.goto('file://' + page + '?nosplash'); await p.waitForSelector('#start .title');
  say(!await p.evaluate(() => /Trading Cards/.test($('#start').innerText)), 'no Trading Cards on the main menu');
  let off = '';
  for (const pg of ['new', 'help', 'news', 'community', 'settings', 'account']) {   // a tall page starts at its top (the logo was out of reach)
    const r = await p.evaluate(pg => { renderTitle(pg); const x = $('#start .tbox'); x.scrollTop = 0; return Math.min(...[...x.children].filter(e => e.getBoundingClientRect().height && getComputedStyle(e).position !== 'absolute').map(e => e.getBoundingClientRect().top)); }, pg);
    if (r < 0) off += ` ${pg} ${Math.round(r)}px`;
  }
  say(!off, 'every page of the main menu can be read from its top' + off);
  // v0.54: What's New's Back button was under the market ticker on a laptop
  const back = await p.evaluate(async () => { renderTitle('news'); await new Promise(r => setTimeout(r, 200));
    const b = [...document.querySelectorAll('#start .tpanel button')].find(e => e.textContent.trim() === 'Back').getBoundingClientRect(), at = document.elementFromPoint(b.left + b.width / 2, b.bottom - 4);
    return !!at && at.textContent.trim() === 'Back'; });
  say(back, 'What’s New’s Back button shows without scrolling');
  await p.evaluate(() => renderTitle('new'));
  if (name !== 'small') say(await p.evaluate(() => $('#tgo').getBoundingClientRect().bottom <= innerHeight - 30), 'Open for business shows without scrolling');
  await p.fill('#coInput', 'Hartwell Timber'); await p.click('#tgo'); await p.waitForSelector('#app:not([hidden])');
  // v0.54: the map was sized before the news strip came in under it, and the browser could scroll it out from under a click
  await p.waitForTimeout(300);
  say(await p.evaluate(() => { const w = $('#mapwrap'), extra = canvas.offsetHeight - w.clientHeight; w.scrollTop = 50; $('#app').scrollTop = 50; const slid = w.scrollTop + $('#app').scrollTop; return extra >= 0 && extra <= CAM.s + 1 && slid === 0; }), 'the map fits its space, and can’t slide out from under a click');

  // no dead ends: broke, with nothing built
  const aid = await p.evaluate(() => {
    const r = {}, tick = () => { for (let i = 0; i < 3; i++) step(1); };
    S.tut = TUT_DONE; S.cash = 40; const lv0 = levelValue(); tick();
    r.cash = S.cash; r.lv = levelValue() - lv0; r.can = S.lots.some((l, i) => !l && canBuild(i, S.start) === '');
    S.cash = 100; S.flow.wood = 'keep'; S.inv.wood = 5; tick(); r.stock = S.cash;
    S.inv.wood = 0; S.flow.wood = 'auto'; S.cash = 5000; tick(); r.rich = S.cash;
    S.cash = 100; S.loan = 1e5; tick(); r.loan = S.cash; delete S.loan; S.cash = 5000; return r;
  });
  say(aid.cash >= 250 && aid.can && Math.abs(aid.lv) < 1, `broke with nothing built: the town pays for a first building ($${aid.cash}), and it opens no level`);
  say(aid.stock === 100 && aid.rich === 5000 && aid.loan <= 100, 'with goods to sell, money or a Bank loan, it doesn’t');

  await p.evaluate(() => {
    S.cash = 4e6; for (let i = 0; i < 40; i++) step(1); for (const q of PIDS) unlock(q); fillAll(); for (let i = 0; i < 60; i++) step(1);
    const M = mainCo(); M.pubTut = M.ordTut = M.chainTut = 1; M.grpTut = 2; updateCoach(); updateTop();
  });
  say(await p.evaluate(() => { const a = $('.tb-actions').getBoundingClientRect(), n = $('#coName'); return a.right <= innerWidth && n.offsetWidth > 50 && n.scrollWidth <= n.clientWidth + 1; }), 'the company’s name is all there, and the top bar fits');
  if (!phone) say(await p.evaluate(() => $('#top').offsetHeight < 80), 'the top bar is one line');
  say(await p.evaluate(() => {
    const d = $('.dist'), t = $('#tearBtn'); if (getComputedStyle(d).display === 'none') return true;
    const a = d.getBoundingClientRect(), c = t.getBoundingClientRect(); return c.width > 20 && a.right <= c.left;
  }), 'the area buttons and Tear down don’t overlap');

  // amounts stay on one line: Market's "At a time" and the Trade card's Buy
  const lines = sel => p.evaluate(sel => { const t = [...document.querySelectorAll(sel)].map(e => Math.round(e.getBoundingClientRect().top)); return t.length ? Math.max(...t) - Math.min(...t) : -1; }, sel);
  await p.evaluate(() => openModal('market')); const l1 = await lines('.mktq .seg button');
  await p.evaluate(() => { openModal('stocks'); UI.investTab = 'stocks'; UI.modalSig = ''; renderModal(true); }); const l2 = await lines('.tbuy .btn');
  await p.evaluate(() => { UI.investTab = 'portfolio'; closeModal(); });
  say(l1 >= 0 && l1 < 4 && l2 >= 0 && l2 < 4, 'the amounts in Market and Trade stay on one line');

  // v0.54: a section folded open stays open when the window is drawn again, and one folded shut stays shut
  const fold = await p.evaluate(async () => {
    const r = {}, last = () => [...document.querySelectorAll('#mBody details')].pop(), wait = ms => new Promise(f => setTimeout(f, ms));
    openModal('stocks'); UI.investTab = 'mine'; UI.modalSig = ''; renderModal(true);
    last().querySelector('summary').click(); renderModal(true); r.open = last().open;          // drawn again in the same instant
    last().querySelector('summary').click(); await wait(50); renderModal(true); r.shut = !last().open;
    UI.investTab = 'portfolio'; closeModal();
    return r;
  });
  say(fold.open && fold.shut, 'a section you fold open stays open when the window is drawn again');

  // every window: nothing off the side, open at the top
  let bad = 0;
  for (const m of WINDOWS) {
    const r = await p.evaluate(m => {
      $('#modal .sheet').scrollTop = 400;
      if (m.startsWith('inv:')) { UI.investTab = m.slice(4); openModal('stocks'); } else openModal(m);
      const s = $('#modal .sheet'), W = s.getBoundingClientRect().right + 1;
      const off = [...s.querySelectorAll('button,input,.card,.stat,canvas')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 1 && q.right > W; }).map(e => e.dataset.act || e.className);
      return { top: s.scrollTop, wide: s.scrollWidth - s.clientWidth, off: off.slice(0, 3).join() };
    }, m);
    if (r.top || r.wide > 1 || r.off) { bad++; console.log(`        ${m}: opens at ${r.top}, ${r.wide}px too wide, off the side: ${r.off}`); }
  }
  say(!bad, `all ${WINDOWS.length} windows open at the top with nothing off the side`);
  if (up) say(await p.evaluate(() => {
    openModal('prod'); const n = [...document.querySelectorAll('.node')].map(e => e.getBoundingClientRect());
    return n.length === PIDS.length && n.every(r => r.left >= 0 && r.right <= innerWidth) && n.every((a, i) => n.every((c, j) => i >= j || Math.hypot(a.x - c.x, a.y - c.y) >= 48));
  }), 'the production chart: every product on the screen, none touching');
  if (name === 'sideways') say(await p.evaluate(() => {
    UI.investTab = 'stocks'; openModal('stocks'); document.querySelectorAll('.st-row')[4].click();
    const d = $('.st-detail').getBoundingClientRect(); return d.top < innerHeight / 2 && d.left > 200 && $('.st-detail h2').textContent === asset(UI.stockSel).name;
  }), 'picking a stock shows it beside the list');

  // banners
  const t = await p.evaluate(() => {
    const box = $('#toasts'), clear = () => box.replaceChildren(), r = {};
    clear(); openModal('market'); toast('Storage full', 'bad'); toast('Storage full', 'bad'); r.once = box.children.length;
    const a = box.getBoundingClientRect(); r.low = a.top > innerHeight / 2 && a.bottom <= innerHeight; r.fits = a.left >= 0 && a.right <= innerWidth;
    closeModal(); clear(); mainCo().ordTut = 0; updateCoach(); toast('Level 9! A long name for an area is open', 'big');
    const c = $('#coach').getBoundingClientRect(), d = box.getBoundingClientRect();
    r.coach = !$('#coach').hidden; r.clear = d.left >= c.right || d.top >= c.bottom; r.under = d.top >= $('#top').getBoundingClientRect().bottom;
    for (let i = 0; i < 9; i++) toast('n' + i); r.n = box.children.length; clear(); return r;
  });
  say(t.once === 1 && t.low && t.fits, 'a banner over a window sits at the bottom, and shows once');
  say(t.coach && t.clear && t.under, 'a banner in town is clear of the tutorial’s card and the top bar');
  say(t.n === (phone ? 2 : 4), `at most ${t.n} banners at once`);

  if (name === 'laptop') {
    const pv = await p.evaluate(async () => {
      const load = u => new Promise(r => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = u; });
      return { lo: await load(buildingPreview('wood', 1)), hi: await load(buildingPreview('wood', 11)) };
    });
    say(pv.lo.join() === '52,68' && pv.hi[1] > 68, `building pictures are cut to the building (${pv.lo.join('×')}; a tower ${pv.hi.join('×')})`);
    say(await p.evaluate(() => { openModal('menu'); return HELP.every(h => h.t !== 'Trading Cards') && !/Trading Cards/.test($('#modal').innerText); }), 'no Trading Cards in the Menu or How to Play');
  }
  await p.evaluate(() => openModal('prod')); await p.screenshot({ path: path.join(out, `tidy-${name}.png`) });
}

(async () => {
  const b = await chromium.launch();
  await Promise.all(Object.entries(SCREENS).map(([n, o]) => screen(b, n, o)));
  await b.close(); console.log(fails ? fails + ' failed' : 'All good.'); process.exit(fails ? 1 : 0);
})();
