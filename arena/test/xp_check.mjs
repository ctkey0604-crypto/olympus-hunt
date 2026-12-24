// Losing XP: node test/xp_check.mjs. The rules on their own, then a real page: a loss, a climb back, leaving early.
import { matchXP, lossXP, settleXP, quitXP, levelOf, LEVEL_XP, XP_SAFE } from '../src/shared/progress.js';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
let bad = 0; const ok = (v, what) => { console.log(v ? 'ok  ' : 'FAIL', what); if (!v) bad++; };
const at = lv => { let x = 0; for (let i = 1; i < lv; i++) x += LEVEL_XP(i); return x; };
const M = (scores, winner) => ({ teams: scores.map(score => ({ score })), winner });
const P = (o = {}) => ({ team: 0, kills: 5, hearthsOut: 0, wrecked: 1, built: 10, chests: 5, dmgDealt: 1500, ...o });
ok(lossXP(20, 1, 3, true) === 0 && lossXP(2, 3, 3, false) === 0, 'winners and beginners lose nothing');
ok(lossXP(18, 3, 3, false) === 640 && lossXP(18, 2, 3, false) === 270, 'level 18: last costs 640, second 270');
ok(lossXP(18, 2, 2, false) === 640 && lossXP(18, 4, 4, false) === 640 && lossXP(18, 2, 4, false) < lossXP(18, 3, 4, false), 'two and four teams: last is last, the rest in between');
let low = 1e9; for (let xp = 0; xp < 60000; xp += 37) { const n = settleXP(xp, 0, lossXP(levelOf(xp).level, 3, 3, false)); if (xp >= at(XP_SAFE)) low = Math.min(low, n); else if (n < xp) low = -1; }
ok(low === at(XP_SAFE), `losing never goes under level ${XP_SAFE}`);
{ let worst = -1e9; for (let lv = 1; lv < 45; lv++) for (const k of [0, 8, 30]) { const m = M([5, 9, 20], 2), me = P({ kills: k }), x = at(lv) + 10, last = settleXP(x, matchXP(m, me).total, lossXP(lv, 3, 3, false)) - x, q = quitXP(m, me, x); worst = Math.max(worst, q - Math.min(0, last)); } ok(worst <= 0, 'leaving early is never better than staying for last place, and never a gain'); }
// where levels settle, with the average match earning what 24 bot matches did (441, 321, 242), and its wins shared out
for (const [win, lo, hi] of [[0.2, 12, 30], [0.33, 18, 36], [0.5, 25, 50]]) {
  let s = 7, sum = 0, n = 0; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 40; t++) { let xp = 0; for (let g = 0; g < 1000; g++) { const q = r(), place = q < win ? 1 : q < win + (1 - win) / 2 ? 2 : 3; xp = settleXP(xp, [441, 321, 242][place - 1] + (g % 5 ? 0 : 350), lossXP(levelOf(xp).level, place, 3, place === 1)); } sum += levelOf(xp).level; n++; }
  const lv = sum / n; ok(lv > lo && lv < hi, `winning ${win * 100}%: level ${lv.toFixed(0)} after 1000 matches`);
}
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1000, height: 640 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
const REC = 'arena.records.v2', url = 'file://' + new URL('../public/index.html', import.meta.url).pathname, sleep = ms => new Promise(r => setTimeout(r, ms));
const start = async rec => { await p.goto(url); await p.evaluate(([k, r]) => { localStorage.setItem(k, JSON.stringify(r)); localStorage.setItem('arena.guide', 'done'); }, [REC, rec]); await p.reload(); await sleep(600); for (let i = 0; i < 4 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen').catch(() => {}); await sleep(500); } };
const play = async () => { await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play'); await p.evaluate(() => { const m = window.ARENA.m; m.phase = 'live'; m.countdown = 0; m.liveT = 300; }); await sleep(200); };
const end = async mine => { await p.evaluate(mine => { const G = window.ARENA, m = G.m; m.teams.forEach((t, i) => { t.score = i === G.me.team ? mine : 40 + i * 3; }); m.time = 1e5; m.left = 0; }, mine); await p.waitForFunction(() => window.ARENA.progress, null, { timeout: 15000 }).catch(() => {}); };
const rec = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), REC);
const day = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
await start({ xp: at(13) + 20, daily: { day, prog: [0, 0, 0], done: [true, true, true] } });     // an old save: no highest level in it
await play(); await end(0);
await p.waitForFunction(() => !document.querySelector('#results').hidden, null, { timeout: 15000 }); await sleep(3800); await p.screenshot({ path: 'test/shots/xp_loss.png' });
let R = await rec(); const text = await p.innerText('#rLines');
ok(R.xp < at(13) && levelOf(R.xp).level === 12 && R.top === 13, `last place at level 13: down to ${levelOf(R.xp).level}, the highest kept at ${R.top}`);
ok(/Last place/.test(text) && /−/.test(text) && /keep everything/.test(text), 'the results say why, and that nothing unlocked is lost');
ok(await p.innerText('#rLv') === '12', 'the badge shows the new level');
await p.click('#rMenu'); await sleep(1500);
ok(await p.evaluate(() => [...document.querySelectorAll('#locker .locked')].every(t => +/level (\d+)/.exec(t.getAttribute('aria-label'))[1] > 13)), 'the locker still has everything up to level 13');
await play(); await end(900); await sleep(4000); R = await rec();
ok(levelOf(R.xp).level === 13 && !await p.locator('#rUnlocks .unlock').count(), 'back up at 13 by winning: nothing says UNLOCKED again');
await p.click('#rMenu'); await sleep(1500);
await play(); await p.keyboard.press('Escape'); await sleep(200); const says = await p.innerText('#pLeave'), was = R.xp; await p.screenshot({ path: 'test/shots/xp_leave.png' }); await p.click('#pMenu'); await sleep(1500); R = await rec();
ok(was - R.xp > 300 && says.includes(String(was - R.xp)), `leaving: "${says}", and that's what it cost`); await p.screenshot({ path: 'test/shots/xp_left.png' });
await play(); await p.evaluate(() => { window.ARENA.frameErr = true; }); await p.keyboard.press('Escape'); await sleep(200); const was2 = R.xp; await p.click('#pMenu'); await sleep(1500); R = await rec(); ok(R.xp === was2, 'a broken match costs nothing');
ok(!errs.length, 'no errors ' + errs.join(' | ')); await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
