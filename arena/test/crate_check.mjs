// Crates: node test/crate_check.mjs. Earning them, opening every one there is, wearing a skin, and seeing it in a match (yours and others').
import { SKINS, SKIN_TIERS, TEAMS, lookFrom } from '../src/shared/data.js';
import { createMatch } from '../src/shared/match.js';
import { makeConfig } from '../src/shared/config.js';
import { raiseMech, boardMech } from '../src/shared/mech.js';
import { LEVEL_XP, cratesFor } from '../src/shared/progress.js';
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
ok(SKINS.build.length === 1 && !lookFrom({ build: 5 }, TEAMS[0]).skins, 'no building skins');
ok(cratesFor(1, 4) === 0 && cratesFor(1, 5) === 1 && cratesFor(5, 9) === 0 && cratesFor(4, 25) === 5, 'one every five levels');
// a page
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1000, height: 640 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
const url = 'file://' + new URL('../public/index.html', import.meta.url).pathname, sleep = ms => new Promise(r => setTimeout(r, ms)), REC = 'arena.records.v2';
const tapIn = async () => { for (let i = 0; i < 6 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 700 }).catch(() => {}); await sleep(400); } };
const start = async (rec, set) => { await p.goto(url); await p.evaluate(([k, r, s]) => { localStorage.setItem(k, JSON.stringify(r)); localStorage.setItem('arena.guide', 'done'); if (s) localStorage.setItem('arena.settings.v2', JSON.stringify(s)); }, [REC, rec, set]); await p.reload(); await sleep(500); await tapIn(); };
const rec = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), REC), day = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
const play = async () => { await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play'); await p.evaluate(() => { const m = window.ARENA.m; m.phase = 'live'; m.countdown = 0; }); await sleep(300); };
const end = async mine => { await p.evaluate(mine => { const G = window.ARENA, m = G.m; m.teams.forEach((t, i) => { t.score = i === G.me.team ? mine : 40 + i * 3; }); m.time = 1e5; m.left = 0; }, mine); await p.waitForFunction(() => !document.querySelector('#results').hidden, null, { timeout: 15000 }); await sleep(1500); };
await start({}); ok(!(await p.locator('[data-panel=crates].hascrate').count()), 'a new player has none yet');
await start({ xp: at(20), matches: 40 }); let R = await rec(); ok(R.crates === 1, `level 20 from before crates: ${R.crates} to start with`); await p.reload(); await sleep(500); ok((await rec()).crates === 1, 'and only once');
await start({ xp: at(10) - 5, top: 9, crated: 9, crates: 0, matches: 9 }); await play(); await end(900); R = await rec(); ok(R.crates === 1 && R.crated === 10 && await p.isVisible('#rCrate') && /crate/i.test(await p.innerText('#rUnlocks')), 'reaching level 10 gives one, and the results say so');
await p.screenshot({ path: 'test/shots/crate_results.png' }); await p.click('#rCrate'); ok(await p.isVisible('#crateBox'), 'it opens from there');
for (let i = 0; i < 3; i++) { await sleep(220); await p.click('#crTap'); } await p.waitForSelector('#crBtns:not([hidden])'); await p.click('#crUse'); R = await rec(); ok(R.skins.length === 1 && !R.crates && await p.isHidden('#crateBox') && await p.isHidden('#rCrate'), `inside: ${R.skins[0]}`);
const S = await p.evaluate(() => JSON.parse(localStorage.getItem('arena.settings.v2'))), [k0, i0] = R.skins[0].split(':'); ok(S.look[k0] === +i0, 'and it’s in use');
await start({ xp: at(9) + 5, top: 10, crated: 10, matches: 9 }); await play(); await end(900); ok(!(await rec()).crates, 'climbing back to 10 gives none');
const full = { day, prog: [9e9, 9e9, 9e9], done: [true, true, true] }; await start({ xp: at(8) + 5, top: 8, crated: 8, matches: 9, days: 6, daily: full }); await play(); await end(0); R = await rec(); ok(R.crates === 1 && R.days === 7, 'the seventh day of all three challenges: one'); await p.click('#rMenu'); await sleep(1200); await play(); await end(0); R = await rec(); ok(R.crates === 1 && R.days === 7, 'a day counts once');
await start({ xp: at(8) + 5, top: 8, crated: 8, matches: 9, days: 2, daily: full }); await play(); await end(0); R = await rec(); ok(!R.crates && R.days === 3, 'the days before it only count');
await start({ xp: at(9), top: 9, crated: 9, crates: 1, skins: ['golem:2', 'build:3', 'build:7'], matches: 9 }, { look: { build: 3 } }); R = await rec(); ok(R.crates === 3 && R.skins.join() === 'golem:2', 'a building skin from before turns into a crate'); await p.reload(); await sleep(500); ok((await rec()).crates === 3, 'and only once'); await tapIn(); await p.click('.lobby-nav [data-panel=locker]'); ok(!/building/i.test(await p.innerText('#locker')), 'and there’s no Buildings tab');
// every one there is (without the show, which takes seconds each)
await p.emulateMedia({ reducedMotion: 'reduce' });
await start({ xp: at(40), crated: 40, crates: N, matches: 99 }); await p.click('[data-panel=crates]'); await sleep(300); await p.click('#crOpen');
for (let n = 0; n < N; n++) { for (let i = 0; i < 3; i++) { await sleep(190); await p.click('#crTap'); } await p.waitForSelector('#crBtns:not([hidden])'); if (n < N - 1) await p.click('#crNext'); }
await p.click('#crKeep'); R = await rec(); ok(R.skins.length === N && new Set(R.skins).size === N && !R.crates, `${R.skins.length} crates, ${new Set(R.skins).size} different skins, never one twice`);
ok(/every skin/.test(await p.innerText('#crates')) && !(await p.locator('#crOpen').count()), 'then it says you have them all'); await p.emulateMedia({ reducedMotion: 'no-preference' });
const kinds = Object.keys(SKINS).filter(k => SKINS[k].length > 1); await p.click('.lobby-nav [data-panel=locker]'); for (const k of kinds) { await p.click(`[data-tab=${k}]`); await p.click(`[data-ci="${SKINS[k].length - 1}"]`); }
await p.click('[data-tab=style]'); await p.locator('#locker .tile:not(.locked)').nth(1).click(); const L = await p.evaluate(() => JSON.parse(localStorage.getItem('arena.settings.v2')).look); ok(kinds.every(k => L[k] === SKINS[k].length - 1), 'all four worn, and changing clothes leaves them on');
// only what you have is shown, the rarest first, with how rare it is; no odds
await start({ xp: at(9), top: 9, crated: 9, matches: 9, skins: ['golem:1', 'golem:9'] }, { look: {} }); await p.click('[data-panel=crates]'); await sleep(200); ok(!(await p.locator('#crates .tile, #crates [data-tab]').count()), 'the crates menu is only for opening'); await p.click('.lobby-nav [data-panel=locker]'); await p.click('[data-tab=golem]'); await sleep(200); const T = await p.locator('.crgrid .tile').allInnerTexts(), all = await p.innerText('#locker');
ok(T.length === 3 && T[0].includes('Legendary') && T[1].includes(SKIN_TIERS[SKINS.golem[1].tier].name) && !/%/.test(all) && !/of \d/.test(all), 'Customize: only yours, the rarest first, each with its rarity, no odds: ' + T.map(q => q.replace(/\s+/g, ' ')).join(', ')); await p.click('[data-tab=aura]'); ok(await p.locator('.crgrid .tile').count() === 1 && /open crates/i.test(await p.innerText('#locker')), 'and a kind you have none of says so');
ok(!errs.length, 'no errors ' + errs.join(' | ')); await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
