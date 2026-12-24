// Crates: node test/crate_check.mjs. Earning them, opening every one there is, wearing a skin, and seeing it in a match (yours and others').
import { SKINS, SKIN_TIERS, TEAMS, lookFrom } from '../src/shared/data.js';
import { createMatch } from '../src/shared/match.js';
import { makeConfig } from '../src/shared/config.js';
import { raiseMech, boardMech } from '../src/shared/mech.js';
import { LEVEL_XP } from '../src/shared/progress.js';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
let bad = 0; const ok = (v, what) => { console.log(v ? 'ok  ' : 'FAIL', what); if (!v) bad++; };
const at = lv => { let x = 0; for (let i = 1; i < lv; i++) x += LEVEL_XP(i); return x; }, N = Object.values(SKINS).reduce((a, l) => a + l.length - 1, 0);
// the rules
ok(!lookFrom({}, TEAMS[0]).skins && JSON.stringify(lookFrom({ golem: 2, fire: 99, magic: -1, build: 'x' }, TEAMS[0]).skins) === '[2,0,0,0,0]', 'a look only takes skins that exist');
ok(JSON.stringify(lookFrom({ golem: 9, build: 9, fire: 9, magic: 9, aura: 9 }, TEAMS[0])).length < 400, 'and stays small enough for a profile');
{ const m = createMatch({ seed: 5, cfg: makeConfig({}), people: [{ name: 'Ann', look: { golem: 5 } }, { name: 'Bob', look: {} }] }), [a, b] = m.fighters.filter(f => f.ctrl === 'human');
  const g = raiseMech(m, a, a.x + 20, a.y); boardMech(m, b, g); ok(b.mech && b.mech.skin === 5, 'a Golem keeps the skin of whoever called it up, whoever gets in');
  const w = m.fighters.filter(f => f.ctrl === 'bot' && f.look.skins); ok(w.length > 1 && w.length < 13 && w.every(f => !f.look.skins[1] && f.look.skins.every((i, k) => !i || Object.values(SKINS)[k][i].tier < 3)), `${w.length} bots wear one, none better than Rare`); }
ok(Math.abs(SKIN_TIERS.reduce((a, q) => a + q.odds, 0) - 100) < 1e-9 && SKIN_TIERS.every((q, t) => !t || Object.values(SKINS).flat().some(s => s.tier === t)) && SKINS.aura.every((s, i) => !i || s.tier >= 4), 'five rarities, adding up to 100%, and auras only in the top two');
// a page
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1000, height: 640 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
const url = 'file://' + new URL('../public/index.html', import.meta.url).pathname, sleep = ms => new Promise(r => setTimeout(r, ms)), REC = 'arena.records.v2';
const start = async (rec, set) => { await p.goto(url); await p.evaluate(([k, r, s]) => { localStorage.setItem(k, JSON.stringify(r)); localStorage.setItem('arena.guide', 'done'); if (s) localStorage.setItem('arena.settings.v2', JSON.stringify(s)); }, [REC, rec, set]); await p.reload(); await sleep(500); for (let i = 0; i < 4 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 700 }).catch(() => {}); await sleep(400); } };
const rec = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), REC), day = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
const play = async () => { await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play'); await p.evaluate(() => { const m = window.ARENA.m; m.phase = 'live'; m.countdown = 0; }); await sleep(300); };
const end = async mine => { await p.evaluate(mine => { const G = window.ARENA, m = G.m; m.teams.forEach((t, i) => { t.score = i === G.me.team ? mine : 40 + i * 3; }); m.time = 1e5; m.left = 0; }, mine); await p.waitForFunction(() => !document.querySelector('#results').hidden, null, { timeout: 15000 }); await sleep(1500); };
await start({}); ok(!(await p.locator('[data-panel=crates].hascrate').count()), 'a new player has none yet');
await start({ xp: at(20), matches: 40 }); let R = await rec(); ok(R.crates === 5, `level 20 from before crates: ${R.crates} to start with`); await p.reload(); await sleep(500); ok((await rec()).crates === 5, 'and only once');
await start({ xp: at(9) - 5, top: 8, crated: 8, crates: 0, matches: 9 }); await play(); await end(900); R = await rec(); ok(R.crates === 1 && R.crated === 9 && await p.isVisible('#rCrate') && /crate/i.test(await p.innerText('#rUnlocks')), 'reaching level 9 gives one, and the results say so');
await p.screenshot({ path: 'test/shots/crate_results.png' }); await p.click('#rCrate'); ok(await p.isVisible('#crateBox'), 'it opens from there');
for (let i = 0; i < 3; i++) { await sleep(220); await p.click('#crTap'); } await p.waitForSelector('#crBtns:not([hidden])'); await p.click('#crUse'); R = await rec(); ok(R.skins.length === 1 && !R.crates && await p.isHidden('#crateBox') && await p.isHidden('#rCrate'), `inside: ${R.skins[0]}`);
const S = await p.evaluate(() => JSON.parse(localStorage.getItem('arena.settings.v2'))), [k0, i0] = R.skins[0].split(':'); ok(S.look[k0] === +i0, 'and it’s in use');
await start({ xp: at(8) + 5, top: 9, crated: 9, matches: 9 }); await play(); await end(900); ok(!(await rec()).crates, 'climbing back to 9 gives none');
await start({ xp: at(9) + 5, top: 9, crated: 9, matches: 9, daily: { day, prog: [9e9, 9e9, 9e9], done: [true, true, true] } }); await play(); await end(0); ok((await rec()).crates === 1, 'all three of today’s challenges: one'); await p.click('#rMenu'); await sleep(1200); await play(); await end(0); ok((await rec()).crates === 1, 'once a day');
// every one there is
await start({ xp: at(40), crated: 40, crates: N, matches: 99 }); await p.click('[data-panel=crates]'); await sleep(300); await p.click('#crOpen');
for (let n = 0; n < N; n++) { for (let i = 0; i < 3; i++) { await sleep(190); await p.click('#crTap'); } await p.waitForSelector('#crBtns:not([hidden])'); if (n < N - 1) await p.click('#crNext'); }
await p.click('#crKeep'); R = await rec(); ok(R.skins.length === N && new Set(R.skins).size === N && !R.crates, `${R.skins.length} crates, ${new Set(R.skins).size} different skins, never one twice`);
ok(/every skin/.test(await p.innerText('.crtop')) && !(await p.locator('#crOpen').count()), 'then it says you have them all');
for (const k of Object.keys(SKINS)) { await p.click(`[data-ck=${k}]`); await p.click(`[data-ci="${SKINS[k].length - 1}"]`); }
await p.click('[data-panel=locker]'); await sleep(200); await p.locator('#locker .tile:not(.locked)').nth(1).click(); const L = await p.evaluate(() => JSON.parse(localStorage.getItem('arena.settings.v2')).look); ok(Object.keys(SKINS).every(k => L[k] === SKINS[k].length - 1), 'all five worn, and changing clothes leaves them on');
// one you don't have isn't worn, only looked at
await start({ xp: at(9), top: 9, crated: 9, matches: 9 }, { look: {} }); await p.click('[data-panel=crates]'); await sleep(200); await p.click('[data-ci="3"]'); ok(!(await p.evaluate(() => (JSON.parse(localStorage.getItem('arena.settings.v2')).look || {}).golem)) && /out of a crate/.test(await p.innerText('.crshow')), 'one you don’t have: a look, not worn');
ok(!errs.length, 'no errors ' + errs.join(' | ')); await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
