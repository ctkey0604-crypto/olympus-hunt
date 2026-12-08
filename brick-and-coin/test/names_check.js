#!/usr/bin/env node
/* Brick & Coin v0.50: a player is named after their first company (it was their first public one). Odysseus's first company,
   worth $3.5B and not public, showed on the leaderboard as one of his $34M public ones, and taking another company public
   changed the save's name, so the server kept an earlier save "replaced by another company" for nothing.
   Plays against a local server, like pubs_check.js:

     npx wrangler dev -c <a config without "services", with "vars": { "DEV_LOGIN": "1", "DEV_FAST": "1" }> --persist-to <fresh dir>
     python3 brick-and-coin/build.py && node brick-and-coin/test/names_check.js [http://127.0.0.1:8787]

   Screenshots go to test/out/ (names_*.png). */
const { chromium } = require('playwright'); const path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8787', OUT = path.join(__dirname, 'out'); require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(), errs = [], tag = Math.random().toString(36).slice(2, 6), me = 'Ned_' + tag;
  const page = await b.newPage({ viewport: { width: 844, height: 390 } }); page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '/?nosplash'); await page.waitForSelector('#start .title');
  const board = () => page.evaluate(async me => { await sleep0(); const d = await (await fetch('/api/market', { cache: 'no-store' })).json(); const r = d.board.find(x => x[0] === me); return r ? r[1] : null; }, me);
  await page.evaluate(() => { window.sleep0 = () => new Promise(r => setTimeout(r, 21000)); });   // the server works the board out at most every 20 s
  const baks = () => page.evaluate(async () => (await netCall('/backups')).list.map(x => x.company + ':' + x.why));

  // Ned Works (not public) and Ned Two (public): the first company is the name
  await page.evaluate(async name => {
    await netLogin(name, 'secret1', true);
    newGame('Ned Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length, pubTut: 1, grpTut: 2, chainTut: 1, ordTut: 1, grpHow: 1 });
    S.level = 5; S.cash = 8e6; for (const q of ['wood', 'planks', 'chair']) S.unlocked[q] = true; fillAll();
    foundCo('Ned Two', 'wheat', 2e6, 'me', 3); begin(false); await netSync(true);
    const two = allCos()[1]; withCo(two, () => { S.level = 5; }); await pubGoPublic(two); await netSync(true);
  }, me);
  const pub = await page.evaluate(() => ({ first: !!ROOT.pub, two: !!(allCos()[1].pub) }));
  ok(!pub.first && pub.two, 'Ned Two is public, Ned Works (the first company) is not');
  ok(await board() === 'Ned Works', 'the leaderboard names the player after Ned Works, the first company (it named the public one)');
  await page.evaluate(() => { openModal('board'); });
  const you = await page.textContent('#mBody .lb-row.you');
  ok(/Ned Works and 1 more/.test(you), `and so does your own row: “${you.replace(/\s+/g, ' ').trim().slice(0, 60)}”`);
  await page.screenshot({ path: path.join(OUT, 'names_board.png') });
  ok((await baks()).length === 0, 'taking Ned Two public kept no earlier save (it kept one “replaced by another company”)');

  // Going private changes nothing either
  await page.evaluate(async () => { closeModal(); await pubPrivate(allCos()[1]); await netSync(true); });
  ok(await page.evaluate(() => !allCos()[1].pub), 'Ned Two goes private');
  ok((await baks()).length === 0, 'and no earlier save is kept for that either');

  // A game from before v0.50 named the save after its public company: the first save from v0.50 is the same company
  await page.evaluate(async () => { const two = allCos()[1]; withCo(two, () => { delete S.privAt; }); await pubGoPublic(two); await netSync(true); });
  await page.evaluate(async () => { await netCall('/sync', { ...netBody(), company: allCos()[1].company, list: netList(), save: serialize() }); });   // as v0.49 sent it
  ok(await board() === 'Ned Two', 'a v0.49 game still names it Ned Two (as before)');
  await page.evaluate(async () => { await netSaveNow(); await netSync(true); });
  ok(await board() === 'Ned Works', 'then a v0.50 save names it Ned Works again');
  const after = await baks();
  ok(after.length === 0, `and the server keeps no earlier save for the change of name (${after.join(', ') || 'none'})`);

  // A different company replacing the save (no "new company" flag, as a second device's would) is still kept
  await page.evaluate(async () => { newGame('Other Co', 'wheat'); S.tut = TUT_DONE; NET.fresh = false; await netSaveNow(); });
  const other = await baks();
  ok(other.length === 1 && /^Ned Works:new$/.test(other[0]), `a different first company still keeps the one it replaced (${other.join(', ')})`);

  // Move money from the only company that's all yours, when the others are public
  await page.evaluate(() => {
    newGame('Mo Works', 'wood'); Object.assign(S, { tut: TUT_DONE, goal: GOALS.length, pubTut: 1, grpTut: 2, chainTut: 1, ordTut: 1, grpHow: 1 });
    S.level = 5; S.cash = 5e6; foundCo('Mo Two', 'wheat', 2e6, 'me', 3); allCos()[1].pub = { ticker: 'MOTW', total: 133333, own: 100000, listed: Date.now(), paid: 0 };
    begin(false); UI.mv = null; openModal('group'); UI.gtab = 'cos'; UI.modalSig = ''; renderModal(true);
  });
  const mvTxt = await page.evaluate(() => { const c = [...document.querySelectorAll('#mBody section.card')].find(x => /Move money/.test(x.querySelector('h3') && x.querySelector('h3').textContent)); return c ? c.innerText : ''; });
  ok(/none: your others are public/.test(mvTxt) && /Your other companies are public, so your own money can’t go into them: Mo Works can lend to one instead/.test(mvTxt), 'Move money from Mo Works says to lend to Mo Two instead of “nowhere”');
  const mvCard = page.locator('#mBody section.card', { hasText: 'Move money' }).first(); await mvCard.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, 'names_move.png') });

  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? `${fails} FAILED` : 'All good.'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
