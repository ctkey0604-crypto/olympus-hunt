// v0.54: the game on a phone, with fingers. Real screen sizes (what a phone's browser leaves between its own bars), taps,
// swipes, pinches and sliders sent as touches, the phone turned mid-game, and the keyboard opening.
//   node brick-and-coin/test/phone_check.js [page]      (default: brick-and-coin/public/index.html, opened as a file)
const path = require('path'), { chromium } = require('playwright');
const PAGE = path.resolve(process.argv[2] || path.join(__dirname, '../public/index.html'));
let bad = 0; const check = (ok, what, more) => { if (!ok) bad++; console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${ok || more === undefined ? '' : ' :: ' + JSON.stringify(more)}`); };
const errs = [];
async function open(b, w, h, want) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
  if (want) await c.addInitScript(v => { if (!localStorage.getItem('t_set')) { localStorage.setItem('t_set', 1); localStorage.setItem('inspirapixel_bizgame_view', v); } }, want);
  await c.addInitScript(() => { window.FS = { n: 0, lock: '' }; Element.prototype.requestFullscreen = function () { FS.n++; return Promise.resolve(); }; screen.orientation.lock = v => { FS.lock = v; return Promise.resolve(); }; });   // (the real thing would stop the test turning the screen)
  const p = await c.newPage(); p.on('pageerror', e => errs.push(`${w}x${h} ${e.message}`));
  await p.goto('file://' + PAGE + '?nosplash'); await p.waitForSelector('#start .title', { state: 'attached' });
  const cdp = await c.newCDPSession(p), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  // a finger's path; pts are in the game's own directions (x to the right, y down), turned here to the screen's
  const tr = await p.evaluate(() => ({ t: VIEW.turned, w: innerWidth }));
  p.map = ([x, y]) => p.turned ? [p.wide - y, x] : [x, y]; p.turned = tr.t; p.wide = tr.w;
  p.sync = async () => { const v = await p.evaluate(() => ({ t: VIEW.turned, w: innerWidth })); p.turned = v.t; p.wide = v.w; };
  p.finger = async (...paths) => {   // each path: [from, to]; all fingers move together
    const n = 12; await T('touchStart', paths.map(q => p.map(q[0])));
    for (let i = 1; i <= n; i++) { await T('touchMove', paths.map(([a, z]) => p.map([a[0] + (z[0] - a[0]) * i / n, a[1] + (z[1] - a[1]) * i / n]))); await p.waitForTimeout(16); }
    await T('touchEnd', []); await p.waitForTimeout(60);
  };
  p.tapAt = async (x, y) => { await T('touchStart', [p.map([x, y])]); await p.waitForTimeout(40); await T('touchEnd', []); await p.waitForTimeout(80); };
  p.tapOn = async sel => { const r = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = boxOf(e); return [(b.left + b.right) / 2, (b.top + b.bottom) / 2]; }, sel); if (!r) throw new Error('nothing at ' + sel); await p.tapAt(...r); };
  return p;
}
async function play(p, rich) {
  if (!await p.evaluate(() => running)) await p.evaluate(() => { renderTitle('new'); document.querySelector('#coInput').value = 'Hartwell Timber'; document.querySelector('#tgo').click(); }); await p.waitForFunction(() => running); await p.waitForTimeout(250);
  await p.evaluate(rich => { S.tut = TUT_DONE; S.cash = rich ? 4e6 : 9000; if (rich) { for (let i = 0; i < 40; i++) step(1); for (const q of PIDS) unlock(q); } fillAll(); for (let i = 0; i < 40; i++) step(1); const M = mainCo(); M.pubTut = M.ordTut = M.chainTut = 1; M.grpTut = 2; updateCoach(); document.querySelector('#toasts').innerHTML = ''; }, rich);
}
// everything a player can see and press is on the screen, and not cut short
const seen = p => p.evaluate(() => {
  const out = [], W = VIEW.W, H = VIEW.H;
  for (const e of document.querySelectorAll('#top button, #top b, #top #ppm, #nav button, .goal-pill, .map-tool, .dist, .sheet-bar button')) {
    const b = boxOf(e), cs = getComputedStyle(e); if (!b.width || cs.visibility === 'hidden' || e.id === 'coName') continue;
    if (e.closest('#side') && !UI.sheet) continue;
    if (b.left < -1 || b.top < -1 || b.right > W + 1 || b.bottom > H + 1) out.push(`off the screen: ${e.id || e.dataset.act || e.className}`);
    if (e.tagName === 'B' && e.scrollWidth > e.clientWidth + 1) out.push(`cut short: ${e.id} "${e.textContent}"`);
  }
  return out;
});
(async () => {
  const b = await chromium.launch();
  await Promise.all([
    ...[[390, 664, ''], [360, 560, ''], [360, 560, 'up'], [750, 342, '']].map(async ([w, h, want]) => {   // the tutorial, start to finish, pressing only what a finger can reach
      const p = await open(b, w, h, want), n = `the tutorial by touch, ${w}x${h}${want ? ' upright' : ''}: `; let miss = '';
      const press = async sel => { await p.waitForTimeout(120); await p.waitForFunction(() => !document.querySelector('#side').getAnimations().length); const r = await p.evaluate(sel => { const e = document.querySelector(sel); if (!e) return 'no ' + sel; const q = boxOf(e), x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2, t = VIEW.turned ? document.elementFromPoint(innerWidth - y, x) : document.elementFromPoint(x, y); return t && e.contains(t) ? [x, y] : `${sel} is ${t ? 'under ' + (t.id || t.className || t.tagName) : 'off the screen'}`; }, sel); if (typeof r === 'string') miss += r + '; '; else await p.tapAt(...r); };
      const lot = async () => { await p.waitForTimeout(350); await p.waitForFunction(() => CAM.tx == null && !document.querySelector('#side').getAnimations().length); const r = await p.evaluate(() => { const m = boxOf(canvas), pts = []; for (let y = m.top + 3; y < m.bottom; y += 6) for (let x = m.left + 3; x < m.right; x += 6) { const [X, Y] = VIEW.turned ? [innerWidth - y, x] : [x, y]; if (document.elementFromPoint(X, Y) === canvas && lotAt({ clientX: X, clientY: Y }) === TUTLOT) pts.push([x, y]); } return pts.length > 40 ? pts[pts.length >> 1] : `lot ${TUTLOT} can't be reached (${pts.length})`; }); if (typeof r === 'string') miss += r + '; '; else await p.tapAt(...r); };
      const run = k => p.evaluate(k => { for (let i = 0; i < k; i++) step(1); renderSide(); updateTop(); updateCoach(); }, k);
      await press('#start .tbtn'); await p.evaluate(() => { document.querySelector('#coInput').value = 'Hartwell Timber'; }); await press('#tgo'); await p.waitForFunction(() => running).catch(() => {});
      await lot(); await press('#side .coach-hi'); for (let i = 0; i < 9 && await p.evaluate(() => S.tut < 2); i++) await run(4);   // (step 2 is watching a few seconds of sales)
      await press('.sheet-bar .btn'); await run(1); await lot(); await run(1); await press('#side .coach-hi'); await run(1); await press('.sheet-bar .btn'); await press('#nav [data-act=prod]'); await run(1); await press('#modal [data-act=close]'); await press('[data-act=tutdone]');
      check(!miss && await p.evaluate(() => S.tut >= TUT.length && S.lots.some(l => l && l.b !== 'hq' && l.lv === 2)), n + 'every lot and button it points at can be tapped', miss || await p.evaluate(() => S.tut));
      await p.context().close();
    }),
    (async () => {   // the phone's screen is upright and stays that way (auto-rotate off): the game is sideways all the same
      const p = await open(b, 390, 664); const n = 'upright screen, playing sideways: ';
      check(await p.evaluate(() => VIEW.turned && isFlat() && VIEW.W === 664 && VIEW.H === 390), n + 'the page is drawn turned, as a 664 by 390 screen');
      const box = await p.evaluate(() => { const r = document.body.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
      check(box.join() === '0,0,390,664', n + 'it fills the screen exactly', box);
      await p.tapOn('#start .tbtn'); check(await p.evaluate(() => UI.tpage === 'new'), n + 'New Company answers a tap');
      await p.evaluate(() => { document.querySelector('#coInput').value = 'Hartwell Timber'; }); await p.tapOn('#tgo'); await p.waitForTimeout(150); check(await p.evaluate(() => running && FS.n === 1 && FS.lock === 'landscape'), n + 'starting to play asks the phone for full screen, locked sideways', await p.evaluate(() => FS));
      await play(p, true); check((await seen(p)).length === 0, n + 'everything on the main screen is in view, nothing cut short', await seen(p));
      // a tap on the map
      const lot = await p.evaluate(() => { const r = boxOf(canvas), q = lotXY(HQ_LOT); centerOn(TX + q.x + LOT / 2, TY + q.y + LOT / 2); return [r.left + (q.x + offX() + LOT / 2) * CAM.s, r.top + (q.y + offY() + LOT / 2) * CAM.s]; });
      await p.waitForTimeout(80); await p.tapAt(...lot); check(await p.evaluate(() => UI.sel && UI.sel.i === HQ_LOT && UI.sheet), n + 'a tap on the HQ opens the HQ'); await p.waitForTimeout(350);
      check((await seen(p)).length === 0, n + 'with a panel open too', await seen(p));
      // the panel scrolls the way the finger goes
      const sd = await p.evaluate(() => { const r = boxOf(document.querySelector('#side')); return [(r.left + r.right) / 2, r.top, r.bottom]; }); await p.waitForTimeout(260);
      await p.finger([[sd[0], sd[2] - 40], [sd[0], sd[1] + 90]]); const s1 = await p.evaluate(() => document.querySelector('#side').scrollTop); check(s1 > 80, n + 'a swipe up in a panel scrolls it down', s1);
      await p.waitForTimeout(700); const s2 = await p.evaluate(() => document.querySelector('#side').scrollTop); await p.finger([[sd[0], sd[1] + 90], [sd[0], sd[1] + 170]]); check(await p.evaluate(a => document.querySelector('#side').scrollTop < a - 40, s2), n + 'and a swipe down scrolls it back');
      await p.tapOn('#side [data-act=sheetclose]'); check(await p.evaluate(() => !UI.sheet), n + 'Close closes it'); await p.waitForTimeout(260);
      // dragging the map
      const c0 = await p.evaluate(() => { centerOn(TX + 240, TY + 150); return { x: CAM.x, y: CAM.y, s: CAM.s }; }); await p.finger([[400, 200], [330, 240]]); const c1 = await p.evaluate(() => ({ x: CAM.x, y: CAM.y }));
      check(Math.abs((c1.x - c0.x) * c0.s - 70) < 12 && Math.abs((c1.y - c0.y) * c0.s + 40) < 12, n + 'the map follows the finger', [c0, c1]);
      // two fingers
      const z0 = await p.evaluate(() => CAM.s); await p.finger([[330, 200], [250, 200]], [[380, 200], [460, 200]]); const z1 = await p.evaluate(() => ({ s: CAM.s, sheet: UI.sheet })); check(z1.s > z0 * 1.2 && !z1.sheet, n + 'two fingers apart zoom the map in, and pick nothing', [z0, z1]);
      await p.finger([[200, 200], [340, 200]], [[560, 200], [380, 200]]); check(await p.evaluate(a => CAM.s < a, z1.s), n + 'and together, out');
      // windows
      await p.tapOn('#nav [data-act=market]'); check(await p.evaluate(() => UI.modal === 'market'), n + 'the Market opens');
      await p.finger([[400, 340], [400, 120]]); const m1 = await p.evaluate(() => document.querySelector('#modal .sheet').scrollTop); check(m1 > 120, n + 'and scrolls with a swipe', m1);
      await p.evaluate(() => { openModal('menu'); UI.menuTab = 'settings'; UI.modalSig = ''; renderModal(true); }); await p.waitForTimeout(80);
      if (!await p.evaluate(() => !!document.querySelector('#mBody input[data-set=music]'))) await p.evaluate(() => { const t = [...document.querySelectorAll('#mBody .mtab')].find(e => /Settings/.test(e.textContent)); t.click(); });
      await p.waitForTimeout(80);
      const sl = await p.evaluate(() => { const e = document.querySelector('#mBody input[data-set=music]'); e.closest('.sheet').scrollTop = 0; const r = boxOf(e); return [r.left, r.right, (r.top + r.bottom) / 2]; });
      await p.tapAt(sl[0] + (sl[1] - sl[0]) * .9, sl[2]); const v1 = await p.evaluate(() => +document.querySelector('#mBody input[data-set=music]').value); await p.finger([[sl[0] + (sl[1] - sl[0]) * .9, sl[2]], [sl[0] + (sl[1] - sl[0]) * .2, sl[2]]]); const v2 = await p.evaluate(() => +document.querySelector('#mBody input[data-set=music]').value);
      check(v1 >= 8 && v2 <= 3, n + 'a slider goes where the finger does', [v1, v2]);
      // the phone is really turned, and turned back
      await p.evaluate(() => { closeModal(); selectLot(HQ_LOT); }); await p.setViewportSize({ width: 750, height: 342 }); await p.waitForTimeout(350); await p.sync();
      check(await p.evaluate(() => !VIEW.turned && isFlat() && UI.sheet && UI.sel.i === HQ_LOT), n + 'turning the phone for real carries on, with the same panel open'); check((await seen(p)).length === 0, n + 'and everything in view (750 by 342)', await seen(p));
      await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(300); await p.sync(); check(await p.evaluate(() => VIEW.turned && UI.sheet), n + 'and back again');
      // the turn button
      await p.evaluate(() => selectLot(-1)); await p.tapOn('#turnBtn'); await p.waitForTimeout(700); await p.sync();
      check(await p.evaluate(() => !VIEW.turned && !isFlat() && isPhone() && VIEW.want === 'up'), n + 'the turn button puts it upright'); check((await seen(p)).length === 0, n + 'with everything in view', await seen(p));
      await p.evaluate(() => saveLocal()); await p.reload(); await p.waitForSelector('#start .title'); check(await p.evaluate(() => VIEW.want === 'up' && !VIEW.turned), n + 'and the phone remembers');
      await p.tapOn('.tturn'); await p.waitForTimeout(150); check(await p.evaluate(() => VIEW.turned), n + 'the main menu turns it back');
      await p.context().close();
    })(),
    (async () => {   // the keyboard: some browsers make the page shorter, which looks like a phone turned sideways
      for (const want of ['side', 'up']) {
        const p = await open(b, 360, 640, want), n = `keyboard (${want === 'up' ? 'upright' : 'sideways'}): `;
        await p.evaluate(() => renderTitle('new')); const was = await p.evaluate(() => [VIEW.turned, modeNow(), VIEW.W, VIEW.H].join());
        await p.tapOn('#coInput'); check(await p.evaluate(() => document.activeElement.id === 'coInput'), n + 'a tap goes into the name box');
        await p.setViewportSize({ width: 360, height: 330 }); await p.waitForTimeout(120); check(await p.evaluate(() => [VIEW.turned, modeNow(), VIEW.W, VIEW.H].join()) === was, n + 'opening it doesn’t turn the game', [was, await p.evaluate(() => [VIEW.turned, modeNow(), VIEW.W, VIEW.H].join())]);
        await p.keyboard.type('Oak Lane'); check(await p.evaluate(() => document.querySelector('#coInput').value === 'Oak Lane'), n + 'what’s typed stays');
        await p.setViewportSize({ width: 360, height: 640 }); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(250); check(await p.evaluate(() => [VIEW.turned, modeNow(), VIEW.W, VIEW.H].join()) === was, n + 'nor does closing it');
        await p.context().close();
      }
    })(),
    (async () => {   // upright by choice
      const p = await open(b, 390, 664, 'up'), n = 'upright: '; await play(p, true);
      check(await p.evaluate(() => !VIEW.turned && !isFlat()), n + 'stays upright when that’s the choice');
      const f = await p.evaluate(() => { const r = boxOf(document.querySelector('#mapwrap')); return [Math.round(r.height), Math.round(r.height / VIEW.H * 100)]; }); check(f[1] >= 66, n + 'the town has two thirds of the screen', f);
      check((await seen(p)).length === 0, n + 'everything on the main screen is in view, nothing cut short', await seen(p));
      await p.evaluate(() => jumpAway()).catch(() => {}); await p.evaluate(() => { const [x, y] = zoneCenter(3); centerOn(TX + x, TY + y); }); await p.tapOn('#nav [data-act=hq]'); await p.waitForTimeout(900);
      check(await p.evaluate(() => { const q = lotXY(HQ_LOT), x = (q.x + offX() + LOT / 2) * CAM.s, y = (q.y + offY() + LOT / 2) * CAM.s, r = boxOf(document.querySelector('#mapwrap')), s = boxOf(document.querySelector('#side')); return x > 0 && x < r.width && y > 0 && r.top + y < s.top; }), n + 'the HQ button shows the HQ above its panel');
      const g = await p.evaluate(() => { const r = boxOf(document.querySelector('.sheet-bar')); return [(r.left + r.right) / 2, r.top + 20]; }); await p.finger([g, [g[0], g[1] + 120]]); check(await p.evaluate(() => !UI.sheet), n + 'a swipe down on the panel’s bar closes it');
      await p.tapOn('#nav [data-act=prod]'); await p.waitForTimeout(150); await p.tapOn('#web [data-p=car]'); await p.waitForTimeout(700); check(await p.evaluate(() => { const r = boxOf(document.querySelector('.web-detail')); return UI.webSel === 'car' && r.top < VIEW.H * .7; }), n + 'tapping a product brings its details up');
      await p.finger([[200, 500], [200, 250]]); check(await p.evaluate(() => document.querySelector('#modal .sheet').scrollTop > 100), n + 'windows scroll with a swipe');
      await p.context().close();
    })(),
    (async () => {   // every page of the start menu, and every window, on small phones: nothing runs off the side, every button can be reached
      for (const [w, h, want] of [[360, 560, 'side'], [390, 664, 'side'], [360, 560, 'up'], [390, 664, 'up'], [667, 331, ''], [844, 340, '']]) {
        const p = await open(b, w, h, want), n = `${w}x${h}${want ? ' ' + (want === 'up' ? 'upright' : 'turned') : ''}: `, wrong = [];
        for (const pg of ['home', 'new', 'help', 'news', 'settings', 'account', 'community']) { await p.evaluate(x => renderTitle(x), pg); await p.waitForTimeout(40);
          const o = await p.evaluate(() => { const box = document.querySelector('#tbox'), mk = boxOf(document.querySelector('#tmarket')).top, out = []; box.scrollTop = box.scrollHeight; for (const e of box.querySelectorAll('button')) { const r = boxOf(e); if (!r.width || e.closest('.wn-rail')) continue; if (r.right > VIEW.W + 1 || r.left < -1) out.push(e.textContent.slice(0, 20)); } const f = [...box.querySelectorAll('.tfoot button')].pop(); if (f && boxOf(f).bottom > mk + 1) out.push('under the ticker: ' + f.textContent); return out; }); if (o.length) wrong.push(pg + ' ' + o.slice(0, 3)); }
        await p.evaluate(() => { renderTitle('new'); }); check(await p.evaluate(() => { const box = document.querySelector('#tbox'); box.scrollTop = 0; return boxOf(document.querySelector('#tgo')).bottom <= boxOf(document.querySelector('#tmarket')).top + 1; }), n + 'Open for business shows without scrolling');
        await play(p, true); const s = await seen(p); if (s.length) wrong.push(...s);
        await p.evaluate(() => { S.cash = 6e8; for (let i = 0; i < 20; i++) step(1); foundCo('Timber Company', 'wood', 2e6, 'me', 2); foundCo('Riverside Mills', 'wheat', 2e6, 'me', 3); S.inv.wood = 88.8; S.hqLv = 12; updateCoach(); updateTop(); renderGoalPill(); }); await p.waitForTimeout(60);
        const late = await seen(p), over = await p.evaluate(() => { const hit = (a, b) => { const x = boxOf(document.querySelector(a)), y = boxOf(document.querySelector(b)); return x.width && y.width && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1; }; return hit('#goalPill', '#cobar') ? 'the goal and the companies’ names overlap' : hit('#coach', '#cobar') ? 'the card and the companies’ names overlap' : ''; }); if (late.length) wrong.push(...late); if (over) wrong.push(over);
        await p.evaluate(() => { document.querySelector('#toasts').innerHTML = ''; selectLot(HQ_LOT); toast('A long banner that says quite a lot about what has just happened in your town and all the rest of it', 'good', 9000); }); await p.waitForTimeout(320);
        if (await p.evaluate(() => { const t = boxOf(document.querySelector('.toast')), c = boxOf(document.querySelector('.sheet-bar .btn')); return t.left < c.right && c.left < t.right && t.top < c.bottom && c.top < t.bottom; })) wrong.push('a banner covers the panel’s Close');
        for (const m of ['prod', 'market', 'orders', 'board', 'menu', 'group', 'stocks:portfolio', 'stocks:stocks', 'stocks:re', 'stocks:sale', 'stocks:mine', 'stocks:players']) {
          const o = await p.evaluate(m => { const [k, t] = m.split(':'); if (t) UI.investTab = t; openModal(k); if (t) { UI.investTab = t; UI.modalSig = ''; renderModal(true); }
            const sh = document.querySelector('#modal .sheet'), out = []; if (sh.scrollWidth > sh.clientWidth + 1) out.push('scrolls sideways'); for (const e of sh.querySelectorAll('button')) { const r = boxOf(e); if (r.width && !e.closest('.wn-rail') && (r.right > VIEW.W + 1 || r.left < -1)) out.push(e.textContent.trim().slice(0, 20)); } return out; }, m); if (o.length) wrong.push(m + ' ' + o.slice(0, 3)); }
        check(!wrong.length, n + 'nothing runs off the side, on any page or window', wrong); await p.context().close();
      }
    })(),
  ]);
  check(!errs.length, 'no page errors', errs); await b.close(); console.log(bad ? `${bad} FAILED` : 'All good.'); process.exit(bad ? 1 : 0);
})();
