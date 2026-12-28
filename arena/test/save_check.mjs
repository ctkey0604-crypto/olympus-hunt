// Progress saved to accounts. The joining rules first; then, with a server in test sign-in mode (npx wrangler dev --var OH_API:stub), two browsers and one account.
//   node test/save_check.mjs [http://127.0.0.1:8787]
import { createRequire } from 'node:module';
import { cleanSave, mergeSave, sameSave, keepSkins } from '../src/shared/save.js';
import { cratesFor, CRATE_WINS } from '../src/shared/progress.js';
import { readFileSync } from 'node:fs';
let bad = 0; const ok = (v, what) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what); }, sleep = ms => new Promise(r => setTimeout(r, ms));
// ---- the rules ----
const sv = o => cleanSave({ matches: 0, xp: 0, crated: 1, ...o });
{ const j = cleanSave({ xp: 'lots', kills: -5, wins: 1e99, skins: ['golem:3', 'golem:3', 'golem:999', '__proto__'], crates: 1e9, look: { golem: 99, hair: 1, x: 5 }, daily: { day: 'now' }, evil: 1 });
  ok(j.xp === 0 && j.kills === 0 && j.skins.length === 1 && j.crates < 200 && j.look.hair === 1 && !j.look.golem && !j.daily && !('evil' in j), 'only what a save should hold gets in'); ok(sameSave(j, cleanSave(j)) && cleanSave(null).xp === 0, 'and cleaning twice changes nothing'); }
const base = sv({ matches: 10, xp: 1000, crates: 2, crated: 4, skins: ['fire:1'] });
{ const a = mergeSave(base, sv({ ...base, matches: 12, xp: 1300 }), sv({ ...base, matches: 11, xp: 900 })); ok(a.matches === 13 && a.xp === 1200, 'two devices: what each did is added, a loss on one too'); }
{ const a = mergeSave(base, sv({ ...base, crates: 3, crated: 6 }), sv({ ...base, crates: 3, crated: 6 })); ok(a.crates === 3, 'the same new level on both gives one crate'); }
{ const a = mergeSave(base, sv({ ...base, crates: 1, skins: ['fire:1', 'golem:2'] }), sv({ ...base, crates: 1, skins: ['fire:1', 'golem:2'] })); ok(a.crates === 1 && a.skins.length === 2, 'the same skin out of a crate on both: one of the crates comes back'); }
{ const d = { day: '2026-12-25', prog: [9, 9, 9], done: [true, true, true], crate: true }, b0 = sv({ ...base, days: 6 }), x = sv({ ...b0, days: 7, crates: 3, daily: d }), a = mergeSave(b0, x, x); ok(a.days === 7 && a.crates === 3, 'the same day finished on both counts once'); }
{ const x = { ...base, wins: 4, cratedWins: 4 }, a = mergeSave(sv(x), sv({ ...x, wins: 5, cratedWins: 5, crates: 3 }), sv({ ...x, wins: 6, cratedWins: 6, crates: 3 })); ok(a.wins === 7 && a.crates === 3, 'the same fifth win on both gives one crate'); }
{ let r = 7, off = 0; const R = n => (r = (r * 16807) % 2147483647) % n, give = s => { s.crates += cratesFor(s.cratedWins, s.wins, CRATE_WINS); s.cratedWins = Math.max(s.cratedWins, s.wins); };   // three devices winning at random: a crate for every five, however they join
  for (let g = 0; g < 200; g++) { let srv = sv({}), won = 0; const D = [0, 1, 2].map(() => ({ me: sv({}), base: sv({}) }));
    const sync = d => { d.me = mergeSave(d.base, d.me, srv); give(d.me); srv = keepSkins(d.me, srv); d.base = srv; };
    for (let k = 0; k < 60; k++) { const d = D[R(3)]; if (R(3)) { d.me.wins++; won++; give(d.me); } else sync(d); } D.forEach(sync); D.forEach(sync); if (srv.wins !== won || srv.crates !== Math.floor(won / CRATE_WINS)) off++; }
  ok(!off, 'three devices winning at random: one crate for every five wins, never more or fewer' + (off ? ` (${off} of 200 wrong)` : '')); }
{ const a = keepSkins({ ...base, skins: ['fire:1'] }, { ...base, wins: 20, cratedWins: 20, skins: ['fire:1', 'head:3', 'trail:2'] }); ok(a.skins.length === 3 && !a.cratedWins && keepSkins({ ...base, wins: 20 }, { ...base, wins: 20, cratedWins: 20 }).cratedWins === 20, 'a page from before a skin existed can’t lose it for you'); }
{ const a = mergeSave(null, sv({ xp: 500, crates: 3, crated: 6 }), sv({ xp: 9000, crates: 0, crated: 6, skins: ['fire:1', 'fire:2', 'fire:3'] })); ok(a.xp === 9000 && a.crates === 0 && a.skins.length === 3, 'a device joining an account: the better of the two, and no second lot of crates'); }
{ let r = 5, wrong = 0; const R = n => (r = (r * 16807) % 2147483647) % n;       // three devices at random, some answers lost: nothing lost, nothing twice
  for (let g = 0; g < 300; g++) {
    let srv = { rev: 0, data: null, ids: [] }, xp = 0, id = 0; const D = [0, 1, 2].map(() => ({ me: sv({}), base: null, rev: 0, pend: [] }));
    const sync = (d, lost) => { for (let k = 0; k < 5; k++) { const p = d.pend.filter(q => srv.ids.includes(q.id)).pop(); if (p) d.base = p.snap; d.pend = [];
      if (srv.data) { d.me = mergeSave(d.base, d.me, srv.data); d.base = srv.data; d.rev = srv.rev; } if (d.base && sameSave(d.me, d.base)) return;
      const q = { id: ++id, snap: d.me }; d.pend.push(q); if (lost === 1) return; srv = { rev: srv.rev + 1, data: q.snap, ids: [...srv.ids, q.id].slice(-20) }; if (lost === 2) return; d.base = q.snap; d.rev = srv.rev; d.pend = []; return; } };
    D.forEach(d => sync(d, 0));
    for (let i = 0; i < 25; i++) { const d = D[R(3)]; if (R(2)) { const n = R(200); xp += n; d.me = sv({ ...d.me, xp: d.me.xp + n, matches: d.me.matches + 1 }); } else sync(d, R(3)); }
    for (let k = 0; k < 2; k++) D.forEach(d => sync(d, 0)); if (srv.data.xp !== xp || D.some(d => !sameSave(d.me, srv.data))) wrong++;
  } ok(!wrong, `300 random histories on three devices, with lost requests and lost answers: ${wrong} wrong`); }
// ---- the server ----
const BASE = (process.argv[2] || 'http://127.0.0.1:8787') + '/hearthenfell', T = String(Date.now() % 1e6), tok = n => 'test:' + n + T, H = n => ({ Authorization: 'Bearer ' + tok(n), 'content-type': 'application/json' });
const api = async (n, body, path = '/api/save') => { const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: n ? H(n) : {}, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) }); return { s: r.status, ...(await r.json()) }; };
ok((await api('')).s === 401, 'no sign-in, no save'); ok((await api('A')).rev === 0, 'a new account has none');
const [x, y] = await Promise.all([api('A', { rev: 0, id: 'aaaa1', data: base }), api('A', { rev: 0, id: 'aaaa2', data: base })]); ok((x.ok ? 1 : 0) + (y.ok ? 1 : 0) === 1 && (x.clash || y.clash), 'two at the same moment: one goes in, the other is told');
ok((await api('A')).data.xp === 1000 && (await api('B')).rev === 0, 'it’s there, and only for them'); ok((await api('A', { rev: 0, id: 'aaaa3', data: base })).clash, 'an old number doesn’t overwrite');
ok((await api('A', 'x'.repeat(20000))).s === 413 && (await api('A', '{')).s === 400 && (await api('A', { rev: 1, id: 'aaaa4', data: 5 })).s === 400, 'too big, or not a save: refused');
let many = 0; for (let i = 0; i < 45; i++) if ((await api('C', '{')).s === 429) many++; ok(many > 0, 'a script saving without end is stopped');
// ---- two browsers ----
const { chromium } = createRequire(import.meta.url)('playwright'), b = await chromium.launch(), errs = [];
const open = async (name, rec, ctx) => { const c = ctx || await b.newContext({ viewport: { width: 1000, height: 600 } }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(([t, rec]) => { if (window.sessionStorage.once) return; window.sessionStorage.once = 1; if (t) localStorage.setItem('olympus-hunt/session', t); if (rec) localStorage.setItem('arena.records.v2', JSON.stringify(rec)); }, [name && tok(name), rec]);
  await p.goto(BASE + '/'); await sleep(900); for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 800 }).catch(() => {}); await sleep(300); } return p; };
const rec = p => p.evaluate(() => JSON.parse(localStorage.getItem('arena.records.v2') || '{}')), lv = p => p.evaluate(() => document.querySelector('#lvBadge').textContent), line = async p => { await p.evaluate(() => document.querySelector('[data-panel="settings"]').click()); await sleep(150); return p.evaluate(() => { document.querySelector('#setTabs [data-tab="account"]').click(); const t = document.getElementById('setBody').innerText; document.getElementById('setX').click(); return t; }); };
const saved = async (n, f) => { for (let i = 0; i < 40; i++) { const r = await api(n); if (r.data && f(r.data, r.rev)) return r.data; await sleep(200); } return null; };
const one = await open('Dee', { matches: 9, wins: 3, kills: 20, xp: 3000, top: 7, crated: 7, crates: 2, skins: ['golem:3', 'aura:1'], guide: 9 });
ok(await saved('Dee', d => d.xp === 3000 && d.skins.length === 2), 'signing in puts what you already had on your account'); await sleep(700); ok(/saved to your account/.test(await line(one)), 'and Settings says so');
const two = await open('Dee'); for (let i = 0; i < 25 && (await rec(two)).xp !== 3000; i++) await sleep(200);
{ const r = await rec(two); ok(r.xp === 3000 && r.skins.length === 2 && r.crates === 2 && r.guide === 9 && await lv(two) === await lv(one), `a second device gets it: level ${await lv(two)}, 2 skins, 2 crates, no tutorial again`); }
// both do something: opening a crate on each, for real
const crate = async (p, luck) => { await p.evaluate(v => { const R = Math.random; window.back = () => { Math.random = R; }; Math.random = () => v; }, luck); await p.evaluate(() => document.querySelector('[data-panel="crates"]').click()); await sleep(200); await p.click('#crOpen'); await p.evaluate(() => window.back()); for (let i = 0; i < 4; i++) { await p.click('#crateBox', { position: { x: 500, y: 300 } }).catch(() => {}); await sleep(350); } };
await two.context().setOffline(true); await crate(two, 0.2); await crate(one, 0.3); await sleep(3000); await two.context().setOffline(false);
const both = await saved('Dee', (d, rev) => rev >= 3 && d.crates + d.skins.length === 4 && d.crates < 2);   // (rev 3: both have sent theirs. The same skin on both gives one crate back)
ok(both, 'a crate opened on each, one of them offline: both skins are on the account, no crate too many or too few');
// back on the first: it catches up when you come back to it
await one.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(1200); { const a = await rec(one), z = (await api('Dee')).data; ok(sameSave(a.skins.slice().sort(), z.skins.slice().sort()) && a.crates === z.crates, 'the first device catches up when you come back to it'); }
// somebody else on the same browser
{ const c = two.context(); await two.evaluate(t => localStorage.setItem('olympus-hunt/session', t), tok('Eve')); await two.reload(); await sleep(2500); const e = await rec(two); ok(e.xp === 0 && !e.skins.length && ((await api('Eve')).data || { xp: 0 }).xp === 0, 'somebody else signs in on that browser: they don’t get yours');
  await two.evaluate(t => localStorage.setItem('olympus-hunt/session', t), tok('Dee')); await two.reload(); await sleep(2500); ok((await rec(two)).xp === 3000, 'and yours is back when you are'); void c; }
// signed out, and deleting
const guest = await open(''); ok(/this device only/.test(await line(guest)), 'signed out: on this device only, and it says so');
const gone = await api('Dee', {}, '/api/forget'); ok(gone.ok && (await api('Dee')).rev === 0, 'Delete my online profile takes the save with it');
await one.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(3000); ok((await api('Dee')).rev === 0 && (await rec(one)).xp === 3000, 'and a page still open somewhere doesn’t put it back');
// a page from before (0.11.0), if there's one to try: node test/save_check.mjs <server> <page file>
if (process.argv[3]) { const c = await b.newContext(), html = readFileSync(process.argv[3], 'utf8'); await c.route(u => u.pathname.replace(/\/$/, '') === '/hearthenfell', r => r.fulfill({ contentType: 'text/html', body: html })); const p = await open('Old', { matches: 1, xp: 700 }, c); await sleep(800); ok((await rec(p)).xp === 700, 'a page from before works as it did'); }
await one.screenshot({ path: 'test/shots/save_settings.png' }); ok(!errs.length, 'no errors ' + errs.slice(0, 2).join(' | ')); await b.close(); console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
