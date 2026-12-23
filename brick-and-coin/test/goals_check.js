#!/usr/bin/env node
/* Brick & Coin v0.31 goals and guidance: goals by id in the order things open, old saves keep what they'd done, side goals
   never hold up the main path and step aside after 20 minutes, level goals show the money levels count, the "saving for"
   line, and the orders badge.

     python3 brick-and-coin/build.py && node brick-and-coin/test/goals_check.js [page]

   It plays the built page in a headless browser. Screenshots go to test/out/. */
const PAGE = require('path').resolve(process.argv[2] || require('path').join(__dirname, '..', 'public', 'index.html')), OUT = require('path').join(__dirname, 'out'); require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright'); const path = require('path');
const GOALS_SIDE = ['stock', 'home', 'order1', 'spec', 'cos2', 'ord3', 'line', 'lm1', 'top5', 'richest', 'lmall'];
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
(async () => { const b = await chromium.launch(), errs = [];
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(require('url').pathToFileURL(PAGE).href + '?nosplash'); await p.waitForSelector('#start .title');
  const r = await p.evaluate(() => { const o = {}; running = false; WT = 1e6; worldReset();
    // the order: the first hour's goals as before; orders at Level 2; speciality, a second company, orders and lines at Level 3
    o.ids = GOALS.map(g => g.id).join(' '); o.unique = new Set(GOALS.map(g => g.id)).size === GOALS.length;
    o.oldKnown = GOAL_OLD_IDS.every(id => GOALS.some(g => g.id === id)) && GOAL_OLD_IDS.length === 28;
    const at = id => GOALS.findIndex(g => g.id === id);
    o.inPlace = at('order1') < at('lv3') && at('lv3') < at('cos2') && at('cos2') < at('gold') && at('line') < at('gold') && at('ord3') < at('gold') && at('spec') < at('gold') && at('lm1') < at('lv5');
    // a new game walks the first goals in order, as before
    newGame('Goal Co', 'wood'); o.first = curGoal().id; S.tut = TUT_DONE;
    build(freeLot(), 'wood'); checkGoals(); o.afterBuild = curGoal().id; o.paid = S.gdone.join();
    // an old save (v0.30) that had done 17 goals: its first 17 in the old order are done; new ones before them come up first
    const old = JSON.parse(serialize()); old.goal = 17; delete old.gdone; adopt(old);
    o.migr = S.gdone.length === 17 && S.goal === 17 && S.gdone.includes('richest') && !S.gdone.includes('order1');
    o.migrCur = curGoal().id;
    // a side goal never holds up the main path: at Level 3, reaching Gold Hill pays "half" and "gold" with spec/cos2 undone
    newGame('Side Co', 'wood'); S.tut = TUT_DONE; S.gdone = GOALS.slice(0, at('lv3prod') + 1).map(g => g.id).filter(id => id !== 'order1' && id !== 'stock' && id !== 'home'); S.goal = S.gdone.length;
    S.level = 4; const c0 = S.cash; checkGoals(); o.mainPaid = S.gdone.includes('half') && S.gdone.includes('gold') && !S.gdone.includes('cos2') && S.cash - c0 >= 40000;
    o.cur = curGoal().id;   // the first undone: a side goal (stock)
    // steps aside after 20 minutes, and the next one shows; it still pays if done later
    newGame('Step Co', 'wood'); S.tut = TUT_DONE; S.gdone = GOALS.slice(0, at('lv3prod') + 1).map(g => g.id); S.goal = S.gdone.length; S.level = 3;
    checkGoals(); const first = curGoal().id; S.t += 10; checkGoals(); S.t += 21 * 60; checkGoals(); o.stepped = first === 'spec' && curGoal().id === 'cos2' && S.gskip.includes('spec');
    S.spec = 'wood'; const c1 = S.cash; checkGoals(); o.laterPaid = S.gdone.includes('spec') && S.cash - c1 === 5000;
    // reaching a level: the next main goal shows at once, and later takes turns with the side goals that stepped aside
    newGame('Turn Co', 'wood'); S.tut = TUT_DONE; S.gdone = GOALS.slice(0, at('lv3prod') + 1).map(g => g.id); S.goal = S.gdone.length; S.level = 3; checkGoals(); o.before = curGoal().id;
    S.level = 4; checkGoals(); o.atOnce = curGoal().id;
    S.t += 1; checkGoals(); S.t += 21 * 60; checkGoals(); o.turn = curGoal().id; S.t += 1; checkGoals(); S.t += 21 * 60; checkGoals(); o.back = curGoal().id;
    // a level goal shows the money levels count (company value plus HQ, storage, research...), not net worth
    newGame('Lv Co', 'wood'); S.tut = TUT_DONE; S.gdone = GOALS.slice(0, at('lv3')).map(g => g.id); S.goal = S.gdone.length; S.level = 2; S.spent.hq = 40000; S.cash = 20000;
    const g = curGoal(); o.lvGoal = g.id; const P = goalProgress(g); o.prog = P && Math.abs(P.have - levelValue()) < 1 && P.need === 1e5 && levelValue() > netWorth() + 1000;
    // saving for: nothing worth buying in reach → what to save for and about how long
    newGame('Save Co', 'wood'); S.tut = TUT_DONE; S.level = 3; S.hqLv = HQ_COST.length; S.hqPart = null; for (const q of PIDS) if (PRODUCTS[q].ring <= 2) S.unlocked[q] = true;
    S.gdone = GOALS.slice(0, at('lv3prod')).map(g => g.id); S.goal = S.gdone.length;
    for (let i = 0; i < 24; i++) if (lotUnlocked(i) && !S.lots[i]) { S.cash = 1e6; build(i, 'chair'); }
    for (const l of S.lots) if (l && l.b !== 'hq') l.lv = MAX_BLD_LV;
    S.cash = 3000; for (let k = 0; k < 300; k++) step(.2); S.cash = 3000; HINT = null;
    const h = saveHint(); o.hint = hintTxt(h); o.hintGoal = !!h && h.goal && PRODUCTS[Object.keys(PRODUCTS).find(p => PRODUCTS[p].name === h.what)].ring === 3 && h.cost === RESEARCH[3] + BUILD_COST[3];
    S.cash = 1e6; HINT = null; o.noHint = saveHint() === null;
    S.gdone.push('lv3prod'); S.goal = S.gdone.length; S.lots[24] = { b: 'hq', lv: 1 }; S.lots[24] = null; S.cash = 200; HINT = null; o.general = hintTxt(saveHint()); o.generalNone = (() => { S.cash = 5e4; HINT = null; return saveHint() === null; })();
    // the orders badge: only orders still open, not taken and not seen
    newGame('Ord Co', 'wood'); S.tut = TUT_DONE; S.level = 2; S.cash = 1e5; for (let k = 0; k < 4; k++) build(freeLot(), 'wood'); S.unlocked.planks = true; build(freeLot(), 'planks'); begin(false); running = false; const O = ordersOf();
    O.list = []; for (let k = 0; k < 3; k++) { const n = newOrder(); if (n) O.list.push(n); } if (O.list[1]) O.list[1].took = 1; if (O.list[2]) O.list[2].due = WT - 5;   // one open, one taken, one run out
    O.fresh = 56; updateTop(); const bd = () => { const e = document.querySelector('#nav [data-act=orders] .badge'); return e && !e.hidden ? e.textContent : ''; };
    o.badge = bd(); openModal('orders'); closeModal(); updateTop(); o.badgeSeen = bd();
    return o; });
  console.log(JSON.stringify(r));
  ok(r.unique && r.oldKnown, 'every goal has its own id, and every goal from before v0.31 is still there');
  ok(r.inPlace, 'goals come up when their feature opens: orders at Level 2; speciality, a second company, orders and lines before Gold Hill');
  ok(r.first === 'first' && r.afterBuild === 'sales' && r.paid === 'first', 'a new game starts on the same goals as before, one at a time');
  ok(r.migr, 'an old save keeps the goals it had done (by their old place)');
  ok(r.migrCur === 'order1', `and the new goals it skipped come up (${r.migrCur})`);
  ok(r.mainPaid, 'side goals left undone never hold up the main path: Gold Hill still pays');
  ok(r.stepped, 'a side goal left for 20 minutes steps aside for the next one');
  ok(r.laterPaid, 'and still pays when it’s done later');
  ok(r.before === 'spec' && r.atOnce === 'lv4prod', `reaching Gold Hill shows its next goal at once (${r.before} → ${r.atOnce})`);
  ok(r.turn !== 'lv4prod' && GOALS_SIDE.includes(r.turn) && r.back === 'lv4prod', `a main goal up for 20 minutes takes turns with one that stepped aside (${r.turn}, then ${r.back})`);
  ok(r.lvGoal === 'lv3' && r.prog, 'a level goal shows the money levels count, not net worth');
  ok(r.hintGoal && /about \d+ min|under a minute/.test(r.hint), `with nothing worth buying in reach, it says what you’re saving for (${r.hint})`);
  ok(r.noHint, 'and says nothing once you can afford it');
  ok(/^Saving for /.test(r.general) && r.generalNone, `with no product goal, it shows only when nothing is in reach (${r.general})`);
  ok(r.badge === '1' && r.badgeSeen === '', `the orders badge counts only open orders you haven’t seen (${r.badge}, then ${r.badgeSeen || 'none'})`);
  // on a sideways phone: the pill and the top bar
  await p.evaluate(() => { running = false; WT = 1e6; worldReset(); newGame('Pill Co', 'wood'); S.tut = TUT_DONE; S.level = 2; S.gdone = GOALS.slice(0, GOALS.findIndex(g => g.id === 'lv3')).map(g => g.id); S.goal = S.gdone.length; S.cash = 30000; begin(false); });
  await p.waitForTimeout(600);
  const t = await p.evaluate(() => ({ pill: $('#goalPill').innerText.replace(/\s+/g, ' '), lv: $('#lvPl').innerText, lvShown: !!$('#lvPl').offsetWidth, said: (document.querySelector('[data-act=lvinfo]').click(), [...document.querySelectorAll('.toast')].pop().innerText), nwHidden: getComputedStyle(document.querySelector('.lbl.nwl')).display === 'none' }));
  console.log(JSON.stringify(t));
  ok(/Open Industrial Park: \$[\d.]+k of \$100k/.test(t.pill), `the goal pill shows how far a level goal has got (${t.pill})`);
  ok(t.lvShown && t.nwHidden && /^LV 3: \d+%$/.test(t.lv) && /Level 3 opens at \$100,000\. You’re at \$[\d,]+/.test(t.said), `on a sideways phone the top bar shows how far the next level is, and a tap says what counts (${t.lv})`);
  await p.screenshot({ path: path.join(OUT, 'goals-phone.png') });
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails ? `\n${fails} failed` : '\nAll good.'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('STOPPED', e.message.slice(0, 500)); process.exit(1); });
