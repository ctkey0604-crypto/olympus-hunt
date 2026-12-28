// Crates: node test/crate_check.mjs. Earning them, opening every one there is, wearing a skin, and seeing it in a match (yours and others').
import { SKINS, SKIN_TIERS, TEAMS, lookFrom } from '../src/shared/data.js';
import { createMatch } from '../src/shared/match.js';
import { makeConfig } from '../src/shared/config.js';
import { raiseMech, boardMech } from '../src/shared/mech.js';
import { LEVEL_XP, cratesFor, winsPaid, CRATE_WINS, CRATE_FIND } from '../src/shared/progress.js';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const nav = async (p, k) => { await p.evaluate(() => { const P = document.querySelector('#lobbyPanel'); if (!P.hidden) document.querySelector('#panelClose').click(); }); await p.waitForTimeout(320); await p.click(`.lobby-nav [data-panel=${k}]`); };
let bad = 0; const ok = (v, what) => { console.log(v ? 'ok  ' : 'FAIL', what); if (!v) bad++; };
const at = lv => { let x = 0; for (let i = 1; i < lv; i++) x += LEVEL_XP(i); return x; }, N = Object.values(SKINS).reduce((a, l) => a + l.length - 1, 0);
// the rules
ok(!lookFrom({}, TEAMS[0]).skins && JSON.stringify(lookFrom({ golem: 2, fire: 99, magic: -1, build: 'x' }, TEAMS[0]).skins) === '[2,0,0,0,0,0,0]', 'a look only takes skins that exist');
ok(JSON.stringify(lookFrom({ golem: 9, build: 9, fire: 9, magic: 9, aura: 9, trail: 9, head: 9 }, TEAMS[0])).length < 400, 'and stays small enough for a profile');
{ const m = createMatch({ seed: 5, cfg: makeConfig({}), people: [{ name: 'Ann', look: { golem: 5 } }, { name: 'Bob', look: {} }] }), [a, b] = m.fighters.filter(f => f.ctrl === 'human');
  const g = raiseMech(m, a, a.x + 20, a.y); boardMech(m, b, g); ok(b.mech && b.mech.skin === 5, 'a Golem keeps the skin of whoever called it up, whoever gets in');
  const w = m.fighters.filter(f => f.ctrl === 'bot' && f.look.skins); ok(w.length > 1 && w.length < 13 && w.every(f => !f.look.skins[1] && f.look.skins.every((i, k) => !i || Object.values(SKINS)[k][i].tier < 3)), `${w.length} bots wear one, none better than Rare`); }
ok(Math.abs(SKIN_TIERS.reduce((a, q) => a + q.odds, 0) - 100) < 1e-9 && SKIN_TIERS.every((q, t) => !t || Object.values(SKINS).flat().some(s => s.tier === t)) && SKINS.aura.every((s, i) => !i || s.tier >= 4), 'five rarities, adding up to 100%, and auras only in the top two');
ok(SKINS.build.length === 1 && !lookFrom({ build: 5 }, TEAMS[0]).skins, 'no building skins');
ok(cratesFor(1, 2) === 0 && cratesFor(2, 3) === 1 && cratesFor(3, 5) === 0 && cratesFor(4, 25) === 7 && cratesFor(9, 4) === 0, 'one every three levels');
ok(cratesFor(4, 5, CRATE_WINS) === 1 && cratesFor(5, 9, CRATE_WINS) === 0 && winsPaid(3) === 0 && cratesFor(winsPaid(40), 40, CRATE_WINS) === 3 && Object.values(CRATE_FIND).every(v => v > 0 && v < 0.3), 'one every five wins, the last three’s worth of old wins counted');
{ const L = lookFrom({ hat: 5, head: 7 }, null), n = SKINS.head.slice(1).map(q => q.hat); ok(L.hat === SKINS.head[7].hat && lookFrom({ hat: 5, head: 0 }, null).hat === 'horns' && n.every(Boolean) && new Set(n).size === n.length, 'headwear from a crate goes on in place of the other'); }
// a page
const b = await chromium.launch(), errs = [];
const page = async () => {
const p = await (await b.newContext({ viewport: { width: 1000, height: 640 } })).newPage(); p.on('pageerror', e => errs.push(e.message));
const url = 'file://' + new URL('../public/index.html', import.meta.url).pathname, sleep = ms => new Promise(r => setTimeout(r, ms)), REC = 'arena.records.v2';
const tapIn = async () => { for (let i = 0; i < 25 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 700 }).catch(() => {}); await sleep(400); } };
const start = async (rec, set) => { await p.goto(url); await p.evaluate(([k, r, s]) => { localStorage.setItem(k, JSON.stringify(r)); localStorage.setItem('arena.guide', 'done'); if (s) localStorage.setItem('arena.settings.v2', JSON.stringify(s)); }, [REC, rec, set]); await p.reload(); await sleep(500); await tapIn(); };
const rec = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), REC), day = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
const play = async () => { await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play'); await p.evaluate(() => { const m = window.ARENA.m; m.phase = 'live'; m.countdown = 0; }); await sleep(300); };
const end = async mine => { await p.evaluate(mine => { const G = window.ARENA, m = G.m; m.teams.forEach((t, i) => { t.score = i === G.me.team ? mine : 40 + i * 3; }); m.time = 1e5; m.left = 0; }, mine); await p.waitForFunction(() => !document.querySelector('#results').hidden, null, { timeout: 15000 }); await sleep(1500); };
return { p, start, rec, day, play, end, tapIn, sleep }; };
// (side by side: opening every one there is takes a while)
const earning = async () => { const { p, start, rec, day, play, end, tapIn, sleep } = await page();
await start({}); ok(!(await p.locator('[data-panel=crates].hascrate').count()), 'a new player has none yet');
await start({ xp: at(20), matches: 40 }); let R = await rec(); ok(R.crates === 1, `level 20 from before crates: ${R.crates} to start with`); await p.reload(); await sleep(500); ok((await rec()).crates === 1, 'and only once');
await start({ xp: at(9) - 5, top: 8, crated: 8, crates: 0, matches: 9 }); await play(); await end(900); R = await rec(); ok(R.crates === 1 && R.crated === 9 && await p.isVisible('#rCrate') && /level 9\s+a crate/i.test(await p.innerText('#rUnlocks')), 'reaching level 9 gives one, and the results say so');
await p.screenshot({ path: 'test/shots/crate_results.png' }); await p.click('#rCrate'); ok(await p.isVisible('#crateBox'), 'it opens from there');
for (let i = 0; i < 3; i++) { await sleep(220); await p.click('#crTap'); } await p.waitForSelector('#crBtns:not([hidden])'); await p.click('#crUse'); R = await rec(); ok(R.skins.length === 1 && !R.crates && await p.isHidden('#crateBox') && await p.isHidden('#rCrate'), `inside: ${R.skins[0]}`);
const S = await p.evaluate(() => JSON.parse(localStorage.getItem('arena.settings.v2'))), [k0, i0] = R.skins[0].split(':'); ok(S.look[k0] === +i0, 'and it’s in use');
await start({ xp: at(9) - 5, top: 9, crated: 9, matches: 9 }); await play(); await end(900); ok(!(await rec()).crates, 'climbing back to 9 gives none');
const full = { day, prog: [9e9, 9e9, 9e9], done: [true, true, true] }; await start({ xp: at(8) + 5, top: 8, crated: 8, matches: 9, days: 6, wins: 1, daily: full }); await play(); await end(0); R = await rec(); ok(R.crates === 1 && R.days === 7, 'all three of a day’s challenges: one'); await p.click('#rMenu'); await sleep(1200); await play(); await end(0); R = await rec(); ok(R.crates === 1 && R.days === 7, 'and once a day');
await start({ xp: at(4), top: 4, crated: 4, matches: 9, wins: 4, cratedWins: 4 }); await play(); await end(900); R = await rec(); ok(R.crates === 1 && R.cratedWins === 5 && /5 wins\s+a crate/i.test(await p.innerText('#rUnlocks')), 'the fifth win: one');
await start({ xp: at(4), top: 4, crated: 4, matches: 60, wins: 33 }); R = await rec(); ok(R.crates === 3 && R.cratedWins === 33, 'wins from before they counted: three to start with'); await p.reload(); await sleep(500); ok((await rec()).crates === 3, 'once');
// one hidden in a big chest: yours at once, and in the results
await start({ xp: at(4), top: 4, crated: 4, matches: 9, wins: 1, cratedWins: 1 }); await play();
for (const luck of [0.99, 0.01]) { await p.evaluate(v => { const m = window.ARENA.m, me = window.ARENA.me, c = window.C0 = m.chests.filter(q => q.kind === 'big' && !q.opened)[0]; window.rnd0 = window.rnd0 || Math.random; Math.random = () => v; m.fighters.forEach(f => { if (f !== me) { f.x = 40; f.y = 40; } }); me.x = c.x; me.y = c.y + 14; me.hp = me.maxHp; me.act = null; }, luck); await sleep(250); await p.keyboard.press('KeyE', { delay: 800 }); await sleep(250); const n = (await rec()).crates || 0, open = await p.evaluate(() => window.C0.opened); ok(open && n === (luck < 0.5 ? 1 : 0) && (luck > 0.5 || /found a crate/i.test(await p.innerText('#toasts'))), luck < 0.5 ? 'and in the next one there was one' : 'a big chest without one'); if (luck < 0.5) await p.screenshot({ path: 'test/shots/crate_found.png' }); }
await p.evaluate(() => { Math.random = window.rnd0; }); await end(0); R = await rec(); ok(R.crates === 1 && /found one\s+a crate/i.test(await p.innerText('#rUnlocks')), 'the results say so too');
// the panel says how far along you are, and its bars show it
await start({ xp: at(8), top: 8, crated: 8, matches: 9, wins: 12, cratedWins: 12, daily: { day, prog: [9e9, 0, 0], done: [true, false, false] } }); 
await nav(p, 'crates'); await sleep(300); { const D = await p.locator('#daily li').evaluateAll(l => l.map(q => q.innerText.replace(/\s+/g, ' '))); ok(D.length === 3 && /Done/.test(D[0]) && /0 of/.test(D[1]), 'today’s three challenges, each with how far you are: ' + D.join(' · ')); }
await nav(p, 'crates'); await sleep(300); { const W = await p.locator('.crways li').evaluateAll(l => l.map(q => { const i = q.querySelector('i'); return [q.innerText.replace(/\s+/g, ' '), Math.round(parseFloat(getComputedStyle(i, '::after').width) / i.offsetWidth * 100)]; })); ok(W.length === 3 && /level 9/i.test(W[0][0]) && W.map(q => q[1]).join() === '67,40,33', 'the ways to the next one: ' + W.map(q => q.join(' ')).join('% · ') + '%'); }
await start({ xp: at(9), top: 9, crated: 9, crates: 1, skins: ['golem:2', 'build:3', 'build:7'], matches: 9 }, { look: { build: 3 } }); R = await rec(); ok(R.crates === 3 && R.skins.join() === 'golem:2', 'a building skin from before turns into a crate'); await p.reload(); await sleep(500); ok((await rec()).crates === 3, 'and only once'); await tapIn(); await nav(p, 'locker'); ok(!/building/i.test(await p.innerText('#locker')), 'and there’s no Buildings tab');
// only what you have is shown, the rarest first, with how rare it is; no odds
await start({ xp: at(9), top: 9, crated: 9, matches: 9, skins: ['golem:1', 'golem:9'] }, { look: {} }); await nav(p, 'crates'); await sleep(200); ok(!(await p.locator('#crates .tile, #crates [data-tab]').count()), 'the crates menu is only for opening'); await nav(p, 'locker'); await p.click('[data-tab=golem]'); await sleep(200); const T = await p.locator('.crgrid .tile').allInnerTexts(), all = await p.innerText('#locker');
ok(T.length === 3 && T[0].includes('Legendary') && T[1].includes(SKIN_TIERS[SKINS.golem[1].tier].name) && !/%/.test(all) && !/of \d/.test(all), 'Customize: only yours, the rarest first, each with its rarity, no odds: ' + T.map(q => q.replace(/\s+/g, ' ')).join(', ')); await p.click('[data-tab=aura]'); ok(await p.locator('.crgrid .tile').count() === 1 && /out of crates/i.test(await p.innerText('#locker')), 'and a kind you have none of says so');
};
const opening = async () => { const { p, start, rec, sleep } = await page();
// every one there is (without the show, which takes seconds each)
await p.emulateMedia({ reducedMotion: 'reduce' });
await start({ xp: at(40), crated: 40, crates: N, matches: 99 }); await nav(p, 'crates'); await sleep(300); await p.click('#crOpen'); let R;
for (let n = 0; n < N; n++) { for (let i = 0; i < 3; i++) { await sleep(170); await p.click('#crTap'); } await p.waitForSelector('#crBtns:not([hidden])'); if (n < N - 1) await p.click('#crNext'); }
await p.click('#crKeep'); R = await rec(); ok(R.skins.length === N && new Set(R.skins).size === N && !R.crates, `${R.skins.length} crates, ${new Set(R.skins).size} different skins, never one twice`);
ok(/every skin/.test(await p.innerText('#crates')) && !(await p.locator('#crOpen').count()), 'then it says you have them all'); await p.emulateMedia({ reducedMotion: 'no-preference' });
const kinds = Object.keys(SKINS).filter(k => SKINS[k].length > 1); await nav(p, 'locker'); for (const k of kinds) { await p.click(`[data-tab=${k === 'head' ? 'hat' : k}]`); await p.click(`[data-ck=${k}][data-ci="${SKINS[k].length - 1}"]`); }
await p.click('[data-tab=style]'); await p.locator('#locker .tile:not(.locked)').nth(1).click(); const L = await p.evaluate(() => JSON.parse(localStorage.getItem('arena.settings.v2')).look); ok(kinds.every(k => L[k] === SKINS[k].length - 1), 'one of each worn, and changing clothes leaves them on');
await p.click('[data-tab=hat]'); await p.click('#locker [data-k=hat][data-i="1"]'); { const Q = await p.evaluate(() => JSON.parse(localStorage.getItem('arena.settings.v2')).look); ok(Q.hat === 1 && !Q.head && Q.aura && await p.locator('#locker .tile.on').count() === 1, 'other headwear on: the one from a crate comes off'); }
};
await Promise.all([earning(), opening()]);
ok(!errs.length, 'no errors ' + errs.join(' | ')); await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
