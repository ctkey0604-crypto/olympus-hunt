// THE GOLEM on a phone and on a keyboard, in the built page: buy it from Build with your own wood, stone and coins,
// see that only its own buttons are left, walk, slam, throw an ember, and be wrecked. Pictures in test/shots.
//   node test/mech_play_check.mjs
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const url = new URL('../public/index.html', import.meta.url).href, shots = fileURLToPath(new URL('./shots/', import.meta.url)); mkdirSync(shots, { recursive: true });
let bad = 0; const check = (ok, s) => { console.log((ok ? 'ok   ' : 'FAIL ') + s); if (!ok) bad++; };
const b = await chromium.launch();
async function go(name, opts) {
  const touch = !!opts.hasTouch, p = await (await b.newContext({ ...opts })).newPage(), W = ms => p.waitForTimeout(ms);
  p.on('pageerror', e => check(false, name + ': page error ' + e.message));
  await p.goto(url); await W(900);
  for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { if (touch) await p.tap('#startScreen'); else await p.keyboard.press('Space'); await W(700); }
  await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play');
  await p.evaluate(() => {
    const G = window.ARENA, m = G.m, me = G.me, fo = m.map.forts[me.team]; m.phase = 'live'; m.countdown = 0; m.time = 500; m.liveT = 300;
    for (const f of m.fighters) if (f !== me) { f.alive = false; f.respawnT = 1e9; }
    me.alive = true; me.x = me.px = fo.x; me.y = me.py = fo.y + 26; me.wood = 300; me.stone = 300; me.coins = 300; me.items.fire = 2;
  });
  await W(400);
  const st = () => p.evaluate(() => { const { m, me } = window.ARENA; return { aim: me.aim, golems: m.golems.length, mech: me.mech, wood: me.wood, stone: me.stone, coins: me.coins, no: document.querySelectorAll('.bp[data-k=mech] em .no').length, card: (e => e ? e.innerText.replace(/\s+/g, ' ').trim() : '')(document.querySelector('.bp[data-k=mech] em')), t: m.time, x: me.x, y: me.y, swings: me.swings, vis: [...document.querySelectorAll('#touch button, #slots, #pack button')].filter(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden').map(e => e.id), hp: document.querySelector('#hpText').textContent }; });
  const press = async (sel, key) => { if (touch) await p.tap(sel); else await p.keyboard.press(key, { delay: 60 }); await W(250); };
  let s; await p.evaluate(() => { const { me } = window.ARENA; me.wood = 100; me.stone = 100; me.coins = 50; });
  await press('#tBuild', 'KeyB');
  if (touch) await p.tap('.bp[data-k=mech]'); else await p.keyboard.press('Digit0'); await W(500);
  await p.screenshot({ path: `${shots}mech_${name}_1short.png` });
  if (touch) await p.tap('#tAtk'); else await p.keyboard.press('Digit0', { delay: 60 }); await W(500);
  s = await st(); check(!s.mech && s.wood === 100 && s.card === '200 100 200' && s.no > 0, `${name}: not enough for it: nothing happens (its card says ${s.card})`);
  await p.evaluate(() => { const { me } = window.ARENA; me.wood = 230; me.stone = 130; me.coins = 210; }); await W(300);
  s = await st(); check(s.card === '200 100 200' && !s.no, `${name}: enough (its card says ${s.card})`);
  await p.screenshot({ path: `${shots}mech_${name}_2build.png` });
  if (touch) await p.tap('#tAtk'); else await p.keyboard.press('Digit0', { delay: 60 }); await W(700);
  s = await st(); check(!s.mech && s.golems === 1 && s.wood === 30 && s.stone === 30 && s.coins >= 10 && s.coins < 60, `${name}: bought from Build, out of your own pocket (${s.wood} wood, ${s.stone} stone, ${s.coins} coins left); it stands there, empty`);
  await W(900); await p.screenshot({ path: `${shots}mech_${name}_3empty.png` });
  // walk up to it if it isn't in reach, and get in
  const by = await p.evaluate(() => { const { m, me } = window.ARENA, g = m.golems[0]; me.x = me.px = g.x - 40; me.y = me.py = g.y + 6; return !document.getElementById('prompt').hidden; }); await W(250);
  const off = await p.evaluate(() => [document.getElementById('prompt').hidden, document.getElementById('tUse').hidden]);
  if (touch) { const c = await p.context().newCDPSession(p); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 250 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 185, y: 250 }] }); await W(500); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  else { await p.keyboard.down('KeyD'); await W(500); await p.keyboard.up('KeyD'); }
  await W(200); const on = await p.evaluate(() => [document.getElementById('prompt').innerText.trim(), document.getElementById('tUse').hidden ? '' : document.getElementById('tUse').innerText.replace(/\s+/g, ' ').trim(), window.ARENA.me.mech, (e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight)(document.getElementById('tUse'))]);
  check(by !== null && off[0] && /Drive the Golem!/.test(on[0]) && (!touch || on[1] === 'Drive the Golem!') && !on[2], `${name}: walk up to it and it says so ("${on[0]}"${touch ? `, button "${on[1]}"` : ''})`);
  check(!touch || on[3], `${name}: the words fit the button`);
  await p.screenshot({ path: `${shots}mech_${name}_3near.png` });
  if (touch) await p.tap('#tUse'); else await p.keyboard.press('KeyE', { delay: 60 }); await W(90); await p.screenshot({ path: `${shots}mech_${name}_3hop.png` }); await W(250);
  s = await st(); check(!!s.mech && !s.golems, `${name}: and you're in: now you drive it`);
  await p.screenshot({ path: `${shots}mech_${name}_3wake.png` }); await W(2600); await p.waitForFunction(() => window.ARENA.m.time > window.ARENA.me.mech.boltT + 0.1);   // (by the game's own clock: on a busy machine it runs behind)
  s = await st(); console.log('     on screen: ' + s.vis.join(' ') + ' · health ' + s.hp);
  check(!s.vis.some(i => ['tRoll', 'tSwap', 'tHeal', 'tFire', 'tBuild', 'tShip', 'slots', 'itBuild'].includes(i)) && s.vis.includes(touch ? 'tSpell' : 'itSpell'), `${name}: only its own buttons`);
  if (touch) { const g = await p.evaluate(() => { const q = i => { const r = document.querySelector(i).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width / 2]; }, a = q('#tSpell'), b = q('#tAtk'); return Math.hypot(a[0] - b[0], a[1] - b[1]) - a[2] - b[2]; }); check(g > 4 && g < 40, `${name}: the blast button is by the thumb, ${g.toFixed(0)} px from the red one`); }
  if (touch) await p.tap('#tSpell'); else await p.keyboard.press('KeyR'); const charged = await p.waitForFunction(() => window.ARENA.me.act?.type === 'blast', null, { timeout: 900, polling: 16 }).then(() => true, () => false); await p.screenshot({ path: `${shots}mech_${name}_4charge.png` });
  let boltSeen = false; check(charged, `${name}: charging as soon as it's pressed`); await p.waitForFunction(() => window.ARENA.m.projectiles.some(q => q.s === 'bolt'), null, { timeout: 2500, polling: 16 }).then(() => { boltSeen = true; }, () => {});
  s = await st(); check(s.mech.boltT > 0 && boltSeen, `${name}: fire blast`);
  await p.screenshot({ path: `${shots}mech_${name}_4bolt.png` }); await W(900);
  const at = await st();
  if (touch) { const c = await p.context().newCDPSession(p); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 250 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 215, y: 250 }] }); await W(1200); await p.screenshot({ path: `${shots}mech_${name}_5walk.png` }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  else { await p.keyboard.down('KeyD'); await W(1200); await p.screenshot({ path: `${shots}mech_${name}_5walk.png` }); await p.keyboard.up('KeyD'); }
  s = await st(); const v = (s.x - at.x) / (s.t - at.t); check(v > 25 && v < 52, `${name}: walks ${v.toFixed(0)} px a second`);
  await p.evaluate(() => { const { me, m } = window.ARENA, fo = m.map.forts[me.team]; me.x = me.px = fo.x - 40; me.y = me.py = fo.y + 30; }); await W(200); const d0 = await st();   // diagonally, down and to the right
  if (touch) { const c = await p.context().newCDPSession(p); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 220 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 196, y: 266 }] }); await W(1000); await p.screenshot({ path: `${shots}mech_${name}_5diagonal.png` }); s = await st(); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  else { await p.keyboard.down('KeyD'); await p.keyboard.down('KeyS'); await W(1000); await p.screenshot({ path: `${shots}mech_${name}_5diagonal.png` }); s = await st(); await p.keyboard.up('KeyD'); await p.keyboard.up('KeyS'); }
  { const dx = s.x - d0.x, dy = s.y - d0.y, q = Math.hypot(dx, dy) / (s.t - d0.t); check(dx > 12 && dy > 12 && Math.abs(dx - dy) < 8 && q > 25 && q < 52 && Math.abs(s.aim - Math.PI / 4) < 0.2, `${name}: diagonally too: ${q.toFixed(0)} px a second, facing ${(s.aim * 57.3).toFixed(0)}°`); }
  const made = await p.evaluate(() => window.ARENA.mechsKept()); check(made >= 120, `${name}: ${made} pictures of it made ahead, before its first slam`);
  const n0 = (await st()).swings; if (touch) await p.tap('#tAtk'); else await p.keyboard.press('KeyJ', { delay: 60 }); await W(330);
  await p.screenshot({ path: `${shots}mech_${name}_6raise.png` }); await W(330); await p.screenshot({ path: `${shots}mech_${name}_7slam.png` }); s = await st(); check(s.swings === n0 + 1, `${name}: slams`);
  await p.evaluate(() => { const { me, m } = window.ARENA; const f = m.fighters.find(g => g.team !== me.team); f.alive = true; f.x = me.x - 40; f.y = me.y; me.mech.hp = 700; });
  await W(1200); await p.screenshot({ path: `${shots}mech_${name}_8hurt.png` });
  await p.evaluate(() => { window.ARENA.me.mech.hp = 0.1; }); await W(400); await p.screenshot({ path: `${shots}mech_${name}_9down.png` });
  s = await st(); check(!s.mech && (await p.evaluate(() => window.ARENA.me.alive)) && s.vis.includes(touch ? 'tRoll' : 'itBuild'), `${name}: wrecked, on foot again with the usual buttons`);
  await p.keyboard.press('Escape'); await p.waitForSelector('#pMenu:visible'); await p.evaluate(() => document.querySelector('#pMenu').click()); const gone = await p.waitForFunction(() => window.ARENA.state !== 'play' && window.ARENA.mechsKept() < 10, null, { timeout: 6000 }).then(() => true, () => false);
  check(gone, `${name}: and let go of after the match: ${await p.evaluate(() => window.ARENA.mechsKept())} kept`);
}
await Promise.all([go('pixel', devices['Pixel 7 landscape']), go('se', { ...devices['iPhone SE landscape'], defaultBrowserType: undefined }), go('desk', { viewport: { width: 1366, height: 768 } })]);
await b.close();
console.log(bad ? bad + ' problem(s)' : 'The Golem plays on a phone and a keyboard'); process.exit(bad ? 1 : 0);
