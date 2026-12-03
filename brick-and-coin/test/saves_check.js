#!/usr/bin/env node
/* Brick & Coin v0.48 earlier saves: a save replaced by another company (a new one, Start over, a save code) is kept in this
   browser, the Earlier saves page lists it, and two taps bring it back (what was there is kept in its place). With a local
   server running (see server_check.js), also the server's side: GET /api/backups after a new company, Start over and a restore.

     python3 brick-and-coin/build.py && node brick-and-coin/test/saves_check.js [page] [http://127.0.0.1:8787]

   Screenshots go to test/out/. */
const { chromium } = require('playwright'); const path = require('path');
const page = process.argv[2] || path.join(__dirname, '..', 'public', 'index.html'), BASE = process.argv[3], out = path.join(__dirname, 'out'); require('fs').mkdirSync(out, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
(async () => { const b = await chromium.launch(); const errs = [];
  for (const [w, h, tag] of [[1280, 900, 'laptop'], [844, 390, 'phone']]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => errs.push(e.message));
    await p.goto(require('url').pathToFileURL(path.resolve(page)).href + '?nosplash'); await p.waitForSelector('#start .title');
    const r = await p.evaluate(() => { const o = {}; localStorage.clear();
      newGame('Oak Co', 'wood'); S.tut = TUT_DONE; S.cash = 123456; saveLocal(); o.none = bakLocalList().length;
      newGame('Wheat Co', 'wheat'); S.tut = TUT_DONE; LOCAL_ID = undefined; saveLocal(); o.afterNew = bakLocalList().map(x => x.company + ':' + x.why).join();
      newGame('Wheat Co', 'wheat'); S.tut = TUT_DONE; bakLocalNow('new'); LOCAL_ID = saveId(ROOT); saveLocal(); o.sameName = bakLocalList().length;   // the same name, made new (startNew's way)
      o.again = (saveLocal(), saveLocal(), bakLocalList().length);   // playing on adds nothing
      return o; });
    if (tag === 'laptop') {
      ok(r.none === 0 && r.afterNew === 'Oak Co:new', `another company replacing the save keeps the old one (${r.afterNew})`);
      ok(r.sameName === 2 && r.again === 2, 'a new company of the same name is kept too, and saving as you play adds nothing');
    }
    // the main menu and the Earlier saves page; restore Oak Co with two taps
    await p.evaluate(() => { running = false; showTitle('home'); });
    ok(await p.evaluate(() => /Earlier saves/.test($('#tbox').textContent)), `${tag}: the main menu has Earlier saves`);
    await p.click('[data-act=tpage][data-v=saves]'); await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(out, `saves-${tag}.png`) });
    const k = await p.evaluate(() => bakLocalList().findIndex(x => x.company === 'Oak Co'));
    await p.click(`[data-act=bakuse][data-v="l:${k}"]`); await p.waitForTimeout(150);
    const sure = await p.evaluate(() => $('#tbox').textContent);
    await p.click(`[data-act=bakuse][data-v="l:${k}"]`); await p.waitForTimeout(500);
    const back = await p.evaluate(() => ({ co: mainCo().company, cash: Math.round(mainCo().cash), run: running, kept: bakLocalList().map(x => x.company + ':' + x.why).join(), stored: loadLocal().company }));
    ok(/Tap again to play Oak Co/.test(sure) && back.co === 'Oak Co' && back.cash >= 123000 && back.run && back.stored === 'Oak Co', `${tag}: two taps bring Oak Co back and play it (${back.cash})`);
    ok(/Wheat Co:restore/.test(back.kept), `${tag}: and what was there is kept in its place (${back.kept})`);
    if (tag === 'laptop') {
      // Start over keeps it; so does a save code
      const r2 = await p.evaluate(() => { const o = {}; const n0 = bakLocalList().length;
        UI.confirm = 'reset'; document.body.insertAdjacentHTML('beforeend', '<button id="rs" data-act="reset"></button>'); $('#rs').click(); $('#rs').remove();
        o.over = bakLocalList()[0].company + ':' + bakLocalList()[0].why; o.gone = !loadLocal();
        newGame('Code Co', 'ore'); saveLocal(); const code = encodeSave ? encodeSave(JSON.parse(serialize())) : null;
        newGame('Other Co', 'wood'); saveLocal(); o.code = !!code; return o; });
      ok(r2.over === 'Oak Co:over' && r2.gone, `Start over keeps the company as an earlier save (${r2.over})`);
      ok(await p.evaluate(() => bakLocalList().length <= BAK_LOCAL), 'this browser keeps at most 5');
    }
  }
  if (BASE) {
    console.log('The server’s earlier saves (' + BASE + ')');
    const call = async (pa, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api' + pa, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, d: await r.json().catch(() => null) }; };
    const U = (await call('/register', { name: 'Bak_' + Date.now().toString(36).slice(-6), password: 'secret1' })).d, t = U.token;
    const sv = (company, x = {}) => call('/save', { save: JSON.stringify({ company, level: 2, cash: 1 }), company, nw: 1000, level: 2, ...x }, t);
    await sv('First Co'); await sv('First Co'); let l = (await call('/backups', null, t)).d.list;
    ok(l.length === 0, 'saving the same company keeps nothing');
    await sv('Second Co'); l = (await call('/backups', null, t)).d.list;
    ok(l.length === 1 && l[0].company === 'First Co' && l[0].why === 'new', `a new company keeps the old one (${JSON.stringify(l[0])})`);
    await sv('Second Co', { fresh: true }); l = (await call('/backups', null, t)).d.list;
    ok(l.length === 2 && l[0].company === 'Second Co', 'a new company of the same name too');
    const one = (await call('/backups?id=' + l[l.length - 1].id, null, t)).d;
    ok(JSON.parse(one.save).company === 'First Co', 'one comes back with its save');
    await call('/save', { clear: true }, t); l = (await call('/backups', null, t)).d.list;
    ok(l[0].why === 'over' && l[0].company === 'Second Co', 'Start over keeps it');
    await sv('First Co', { restore: true, force: true }); await sv('Third Co', { restore: true, force: true }); l = (await call('/backups', null, t)).d.list;
    ok(l[0].why === 'restore' && l[0].company === 'First Co', 'restoring keeps what was there');
    for (let i = 0; i < 12; i++) await sv('Co ' + i); l = (await call('/backups', null, t)).d.list;
    ok(l.length === 10, `the server keeps the newest 10 (${l.length})`);
    const V = (await call('/register', { name: 'Bak2_' + Date.now().toString(36).slice(-6), password: 'secret1' })).d;
    ok((await call('/backups?id=' + l[0].id, null, V.token)).status === 404 && (await call('/backups', null, V.token)).d.list.length === 0, 'nobody else sees or gets them');
  }
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(fails ? `\n${fails} failed` : '\nAll good.'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 600)); process.exit(1); });
