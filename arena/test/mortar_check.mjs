// The Mortar scroll in the real page: you pick the spot and it comes down there.
//   phones (the smallest too)   drag from its button, eight ways and all the way out: the finger stays on the screen, the whole ring too, and
//                               the shell lands on the ring; part of the way out is part of the way; back on the button calls it off;
//                               a finger that rolls as it lifts doesn't move the spot; a tap goes for someone in reach
//   mouse                       hold R: the ring is under the pointer, let go and it lands there; a quick tap of R too; a roll calls it off
//   keys only                   R goes for someone in reach
// and an enemy's shell shows its ring to you.       node build.mjs && node test/mortar_check.mjs
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SPELLS } from '../src/shared/data.js';
const HERE = dirname(fileURLToPath(import.meta.url)), shots = join(HERE, 'shots'), sleep = ms => new Promise(r => setTimeout(r, ms)), S = SPELLS.mortar;
mkdirSync(shots, { recursive: true });
let problems = 0; const check = (ok, what) => { if (!ok) problems++; console.log(`${ok ? 'ok ' : 'BAD'} ${what}`); };
const { chromium, devices } = createRequire(import.meta.url)('playwright'), b = await chromium.launch({ args: process.argv[4] ? ['--disable-features=LocalNetworkAccessChecks'] : [] });   // (an old page put in by the test may talk to the local server)

async function open(name, dev) {
  const p = await (await b.newContext(dev)).newPage(); p.on('pageerror', e => check(false, `${name}: an error: ${e.message}`));
  await p.addInitScript(() => localStorage.setItem('arena.guide', 'done'));
  await p.goto(pathToFileURL(join(HERE, '..', 'public', 'index.html')).href); await sleep(900);
  for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await (dev.hasTouch ? p.tap('#startScreen', { timeout: 1500 }) : p.keyboard.press('Space')).catch(() => {}); await sleep(600); }
  await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play');
  // the middle of the map, everybody else gone but one enemy (FOE: where, from you; null: gone too), a new scroll whenever it's asked for
  await p.evaluate(() => {
    const G = window.ARENA, m = G.m, me = G.me, foe = m.fighters.find(f => f.team !== me.team); m.phase = 'live'; m.countdown = 0; m.time = 500; m.liveT = 300; m.chests.length = 0;
    window.FOE = null; window.LAND = []; window.SEEN = new Set();
    const speed = m.cfg.fighter.speed, hold = () => { m.cfg.fighter.speed = window.FOE ? 0.001 : speed;   // (the enemy stands still: running at you, it would be led)
      for (const f of m.fighters) if (f !== me && f !== foe) { f.alive = false; f.respawnT = 1e9; } me.hp = me.maxHp; me.stamina = me.maxStamina;
      if (window.FOE) Object.assign(foe, { alive: true, hp: foe.maxHp, act: null, x: me.x + window.FOE[0], y: me.y + window.FOE[1], px: me.x + window.FOE[0], py: me.y + window.FOE[1] }); else { foe.alive = false; foe.respawnT = 1e9; }
      for (const q of m.projectiles) if (q.kind === 'mortar' && !window.SEEN.has(q.id) && window.SEEN.add(q.id)) window.LAND.push({ id: q.id, x: q.tx, y: q.ty, mx: me.x, my: me.y, by: q.owner === me.id }); };
    setInterval(hold, 5); me.x = me.px = m.map.cx; me.y = me.py = m.map.cy + 60;
    // where the ring is on the screen: its box, in picture pixels, against the picture's size
    window.POINT = () => { const V = G.view, k = V.dpr / V.scale; return { x: G.cam.x + G.input.mouse.x * k, y: G.cam.y + G.input.mouse.y * k }; };
    window.RING = () => { const Z = G.input.aimInfo.toss, V = G.view; return Z && Z.spot ? { x: Z.spot.x, y: Z.spot.y, sx: Z.spot.x - G.cam.x, sy: Z.spot.y - G.cam.y, w: V.w, h: V.h, fx: me.x - G.cam.x, fy: me.y - G.cam.y, mx: me.x, my: me.y } : null; };
  });
  const scroll = async () => { await p.evaluate(() => { window.ARENA.me.spell = 'mortar'; window.ARENA.me.act = null; window.LAND.length = 0; }); await sleep(70); }, ring = () => p.evaluate(() => window.RING()), land = async () => { await sleep(140); return p.evaluate(() => window.LAND.find(l => l.by) || null); };
  const foe = at => p.evaluate(v => { window.FOE = v; }, at);
  await sleep(300); return { p, scroll, ring, land, foe };
}
const small = { viewport: { width: 568, height: 320 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const phone = async (name, dev) => {
  const { p, scroll, ring, land, foe } = await open(name, dev), cdp = await p.context().newCDPSession(p), vp = p.viewportSize(); await scroll(); await p.waitForSelector('#tSpell', { state: 'visible' }); await sleep(200);
  const box = await (await p.$('#tSpell')).boundingBox(), X = box.x + box.width / 2, Y = box.y + box.height / 2;
  const T = (type, dx = 0, dy = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: X + dx, y: Y + dy, id: 1 }] });
  const drag = async (dx, dy) => { await T('touchStart'); for (let i = 1; i <= 5; i++) { await T('touchMove', dx * i / 5, dy * i / 5); await sleep(16); } };
  let under = -1e9, off = 0, out = 0, far = 1e9, edge = 1e9;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, dx = Math.cos(a) * 101, dy = Math.sin(a) * 101; await scroll(); await drag(dx, dy); await sleep(420);
    const r = await ring(); if (i === 6) await p.screenshot({ path: join(shots, `mortar_${name.replace(/ /g, '_')}_up.png`) }); await T('touchEnd'); const l = await land();
    if (!r || !l) { check(false, `${name}: dragged ${Math.round(a * 57.3)} degrees, no ${r ? 'shell' : 'ring'}`); continue; }
    { const s = await p.evaluate(async l => { const G = window.ARENA; for (let i = 0; i < 400 && G.m.projectiles.some(q => q.id === l.id); i++) await new Promise(d => setTimeout(d, 5)); return { x: l.x - G.cam.x, y: l.y - G.cam.y, w: G.view.w, h: G.view.h }; }, l); under = Math.max(under, S.r - s.x, S.r - s.y, s.x + S.r - s.w, s.y + S.r - s.h); }
    off = Math.max(off, Math.hypot(l.x - r.x, l.y - r.y)); far = Math.min(far, Math.hypot(l.x - l.mx, l.y - l.my)); edge = Math.min(edge, X + dx, Y + dy, vp.width - X - dx, vp.height - Y - dy);
    out = Math.max(out, S.r - r.sx, S.r - r.sy, r.sx + S.r - r.w, r.sy + S.r - r.h, 4 - r.fx, 12 - r.fy, r.fx + 4 - r.w, r.fy - r.h);
  }
  check(under <= 0, `${name}: and it's still all on the screen when it lands (${(-under).toFixed(0)} px to spare)`);
  check(off < 1.5, `${name}: eight ways, it lands on the ring (at most ${off.toFixed(1)} px off)`); check(far > S.range - 2, `${name}: it reaches all the way (${far.toFixed(0)} of ${S.range} px)`);
  check(edge >= 12, `${name}: with the finger never nearer the edge of the screen than ${edge.toFixed(0)} px`); check(out <= 0, `${name}: and the whole ring, and you, on the screen (${(-out).toFixed(0)} px to spare)`);
  await scroll(); await drag(-59, 0); await sleep(200); let r = await ring(); await T('touchEnd'); let l = await land(); check(l && Math.abs(Math.hypot(l.x - l.mx, l.y - l.my) - S.range / 2) < 4, `${name}: half of the way out is half of the way (${l ? Math.hypot(l.x - l.mx, l.y - l.my).toFixed(0) : '-'} px)`);
  await scroll(); await drag(-60, -30); await sleep(150); r = await ring(); await T('touchMove', -56, -23); await T('touchEnd'); l = await land(); check(l && r && Math.hypot(l.x - r.x, l.y - r.y) < 3, `${name}: a finger that rolls as it lifts doesn't move it (${l && r ? Math.hypot(l.x - r.x, l.y - r.y).toFixed(1) : '-'} px)`);
  await scroll(); await drag(-70, 0); await T('touchMove', -5, 2); await sleep(60); r = await ring(); await T('touchEnd'); l = await land(); check(!l && !r && await p.evaluate(() => window.ARENA.me.spell === 'mortar'), `${name}: back on the button calls it off, and you keep the scroll`);
  await foe([-80, 40]); await sleep(200); await scroll(); await T('touchStart'); await sleep(90); r = await ring(); await T('touchEnd'); l = await land(); check(l && Math.hypot(l.x - l.mx + 80, l.y - l.my - 40) < S.r * 0.8 && r, `${name}: a tap goes for the enemy in reach`); await foe(null);
  await p.context().close();
};
const laptop = async () => {
  const { p, scroll, ring, land, foe } = await open('laptop', { viewport: { width: 1280, height: 720 } });
  const at = async (dx, dy) => { const s = await p.evaluate(([x, y]) => { const G = window.ARENA, V = G.view, k = V.scale / V.dpr; return [(G.me.x + x - G.cam.x) * k, (G.me.y + y - G.cam.y) * k]; }, [dx, dy]); await p.mouse.move(...s); await sleep(30); };
  let off = 0; await p.mouse.move(600, 300); await p.mouse.down(); await p.mouse.up(); await sleep(500);
  for (const [dx, dy] of [[90, 0], [-60, 70], [20, -90], [0, 12]]) {
    await scroll(); for (let i = 0; i < 6; i++) { await at(dx, dy); await sleep(80); }                         // (the view leans after the pointer: until it's still)
    await p.keyboard.down('KeyR'); await sleep(120); const r = await ring(), w = await p.evaluate(() => window.POINT()); if (dy < -80) await p.screenshot({ path: join(shots, 'mortar_mouse.png') }); await p.keyboard.up('KeyR'); const l = await land();
    if (!r || !l) { check(false, 'mouse: no ring or no shell'); continue; } off = Math.max(off, Math.hypot(l.x - r.x, l.y - r.y), Math.hypot(l.x - w.x, l.y - w.y));
  }
  check(off < 3, `mouse: R held shows the ring under the pointer, and it lands there (at most ${off.toFixed(1)} px off)`);
  await scroll(); await at(70, 40); await sleep(400); await p.keyboard.press('KeyR'); let l = await land(), w = await p.evaluate(() => window.POINT()); check(l && Math.hypot(l.x - w.x, l.y - w.y) < 6, 'mouse: a quick tap of R throws it at the pointer');
  await scroll(); await p.keyboard.down('KeyR'); await sleep(80); await p.keyboard.press('Space'); await sleep(80); const r = await ring(); await p.keyboard.up('KeyR'); l = await land(); check(!r && !l, 'mouse: a roll calls it off'); await sleep(500);
  await foe([60, -50]); await scroll(); await p.evaluate(() => document.querySelector('#itSpell').click()); l = await land(); check(l && Math.hypot(l.x - l.mx - 60, l.y - l.my + 50) < S.r * 0.8, 'a click on the scroll goes for the enemy in reach');
  // an enemy's
  await scroll(); const seen = await p.evaluate(async () => { const G = window.ARENA, m = G.m, me = G.me; m.projectiles.push({ id: m.nextId++, kind: 'mortar', x: me.x + 90, y: me.y, px: me.x + 90, py: me.y, vx: -100, vy: 0, high: true, owner: 0, team: (me.team + 1) % 3, life: 0.8, max: 0.8, tx: me.x + 10, ty: me.y, dodged: [] }); const hp = me.hp; let low = hp; await new Promise(d => setTimeout(d, 380)); window.SHOT = true; for (let i = 0; i < 60; i++) { low = Math.min(low, me.hp); await new Promise(d => setTimeout(d, 4)); } return me.dmgTaken; });
  await sleep(400); check(await p.evaluate(() => window.ARENA.me.dmgTaken) > 40, 'an enemy’s shell hurts you if you stay in its ring'); await p.context().close();
};
const keys = async () => {
  const { p, scroll, ring, land, foe } = await open('keys', { viewport: { width: 1000, height: 600 } }); await foe([70, 60]); await p.keyboard.press('KeyJ'); await sleep(900); await scroll();
  await p.keyboard.down('KeyR'); await sleep(150); const r = await ring(); await p.keyboard.up('KeyR'); const l = await land(); check(r && l && Math.hypot(l.x - l.mx - 70, l.y - l.my - 60) < S.r * 0.8, 'keys only: R goes for the enemy in reach'); await p.context().close();
};
// with 'online' and a server's address (npx wrangler dev): two pages in one room, the thrower's on a slow connection. Yours goes up at once, it
// lands on your spot for both of you, the other sees the ring in time, nothing goes wrong on either page. With a third argument, a page file
// from before the Mortar: it's let in, told to refresh, and gets no Mortars.
const online = async (at, oldPage) => {
  const base = at + '/hearthenfell', { code } = await (await fetch(base + '/api/room', { method: 'POST' })).json(), errs = [];
  const enter = async (lag, file) => { const c = await b.newContext({ viewport: { width: 1000, height: 600 } }); if (file) { const { readFileSync } = await import('node:fs'), html = readFileSync(file, 'utf8'); await c.route(u => u.pathname.replace(/\/$/, '') === '/hearthenfell', r => r.fulfill({ contentType: 'text/html', body: html })); }
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    await p.addInitScript(() => localStorage.setItem('arena.guide', 'done')); 
    await p.addInitScript(code => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(u, ...a) { super(u, ...a); if (!String(u).includes('/mm?')) return; const X = { onmessage: null, close() {} }; setTimeout(() => X.onmessage && X.onmessage({ data: JSON.stringify({ t: 'go', code }) }), 50); this.close(); return X; } }; }, code);   // (the matchmaker, played by the test: this room)
    await p.goto(`${base}/${lag ? '?lag=' + lag : ''}`); await sleep(1200); for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 1500 }).catch(() => {}); await sleep(600); } await p.click('#playBtn'); return p; };
  const p1 = await enter('120,30'); await sleep(900); const p2 = await enter('', oldPage); await sleep(1200);
  await p1.evaluate(() => { window.ARENA.net.ws.send(JSON.stringify({ t: 'start', pt: { scroll: 'mortar', minutes: 15 } })); });
  for (const p of [p1, p2]) await p.waitForFunction(() => window.ARENA.online && window.ARENA.state === 'play', null, { timeout: 15000 });
  if (oldPage) {
    await sleep(6500); const s = await p2.evaluate(() => ({ spells: window.ARENA.m.fighters.map(f => f.spell), said: document.body.innerText.includes('new version') })); console.log('   scrolls held:', [...new Set(s.spells)].join(' '));
    check(!s.spells.includes('mortar') && s.spells.includes('fireball'), 'an old page in the match: Fireballs, no Mortars'); check(!errs.length, 'and nothing goes wrong on it' + (errs.length ? ': ' + errs[0] : ''));
    await p2.screenshot({ path: join(shots, 'mortar_old_page.png') }); return;
  }
  await p1.waitForFunction(() => window.ARENA.m.phase === 'live' || window.ARENA.m.countdown <= 0, null, { timeout: 20000 }); await p1.waitForFunction(() => window.ARENA.me.spell === 'mortar', null, { timeout: 12000 });
  // both write down every shell they draw, frame by frame, and every landing
  for (const p of [p1, p2]) await p.evaluate(() => { window.LOG = []; const G = window.ARENA, go = () => { for (const q of [...G.m.projectiles, ...((G.play && G.play.ghosts) || G.ghosts || [])]) if (q.kind === 'mortar') window.LOG.push({ t: performance.now(), id: String(q.id), x: q.tx, y: q.ty, me: q.owner === G.me.id }); requestAnimationFrame(go); }; go(); });
  await p1.mouse.move(640, 220); await sleep(400); await p1.keyboard.down('KeyR'); await sleep(250); const spot = await p1.evaluate(() => { const Z = window.ARENA.input.aimInfo.toss; window.T0 = performance.now(); return Z && Z.spot; }); await p1.keyboard.up('KeyR'); await sleep(1900);
  const l1 = await p1.evaluate(() => window.LOG.map(e => ({ ...e, t: e.t - window.T0 }))), l2 = await p2.evaluate(() => window.LOG), mine = l1.filter(e => spot && Math.hypot(e.x - spot.x, e.y - spot.y) < 3), theirs = l2.filter(e => spot && Math.hypot(e.x - spot.x, e.y - spot.y) < 3);
  check(mine.length > 0 && mine[0].t < 90, `online, 120 ms away: your shell goes up ${mine.length ? mine[0].t.toFixed(0) : '-'} ms after you let go`); check(theirs.length > 0, 'online: and comes down where you aimed on the other screen too');
  if (theirs.length) check(theirs.at(-1).t - theirs[0].t > S.air * 1000 - 200, `online: the other player sees the ring for ${(theirs.at(-1).t - theirs[0].t).toFixed(0)} ms`);
  check(!errs.length, 'online: nothing goes wrong on either page' + (errs.length ? ': ' + errs[0] : ''));
};
if (process.argv[2] === 'online') await online(process.argv[3] || 'http://127.0.0.1:8787', process.argv[4]);
else { await Promise.all([phone('the smallest phone', small), phone('pixel', devices['Pixel 7 landscape'])]);
await Promise.all([phone('iphone', devices['iPhone 13 landscape']), laptop(), keys()]); }
await b.close();
console.log(problems ? `${problems} problem(s)` : 'The mortar lands where you aim it');
process.exit(problems ? 1 : 0);
