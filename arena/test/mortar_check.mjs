// The Mortar in the real page: you walk up to it, get on, pick a spot and it comes down there.
//   phones (the smallest too)   the Mortar button gets you on; drag from the big one, eight ways and all the way out: the finger stays on the
//                               screen, the whole ring too, and the shell lands on the ring; part of the way out is part of the way; back on
//                               the button calls it off; a finger that rolls as it lifts doesn't move the spot; a tap goes for someone in
//                               reach; Leave gets you off
//   mouse                       E gets you on, and you see further; the ring is under the pointer; a click, or R, and it lands there; not again
//                               before it's loaded; no sword swing; walking gets you off and the view goes back
//   keys only                   J goes for someone in reach
// and an enemy's shell shows its ring to you.       node build.mjs && node test/mortar_check.mjs
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BUILDINGS } from '../src/shared/data.js';
const HERE = dirname(fileURLToPath(import.meta.url)), shots = join(HERE, 'shots'), sleep = ms => new Promise(r => setTimeout(r, ms)), S = BUILDINGS.mortar;
mkdirSync(shots, { recursive: true });
let problems = 0; const check = (ok, what) => { if (!ok) problems++; console.log(`${ok ? 'ok ' : 'BAD'} ${what}`); };
const { chromium, devices } = createRequire(import.meta.url)('playwright'), b = await chromium.launch({ args: process.argv[4] ? ['--disable-features=LocalNetworkAccessChecks'] : [] });   // (an old page put in by the test may talk to the local server)

async function open(name, dev) {
  const p = await (await b.newContext(dev)).newPage(); p.on('pageerror', e => check(false, `${name}: an error: ${e.message}`));
  await p.addInitScript(() => localStorage.setItem('arena.guide', 'done'));
  await p.goto(pathToFileURL(join(HERE, '..', 'public', 'index.html')).href); await sleep(900);
  for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await (dev.hasTouch ? p.tap('#startScreen', { timeout: 1500 }) : p.keyboard.press('Space')).catch(() => {}); await sleep(600); }
  await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play');
  // the middle of the map, everybody else gone but one enemy (FOE: where, from the mortar; null: gone too), and a mortar of yours
  await p.evaluate(() => {
    const G = window.ARENA, m = G.m, me = G.me, foe = m.fighters.find(f => f.team !== me.team); m.phase = 'live'; m.countdown = 0; m.time = 500; m.liveT = 300; m.chests.length = 0;
    window.FOE = null; window.LAND = []; window.SEEN = new Set();
    const speed = m.cfg.fighter.speed, hold = () => { m.cfg.fighter.speed = window.FOE ? 0.001 : speed;   // (the enemy stands still: running at you, it would be led)
      for (const f of m.fighters) if (f !== me && f !== foe) { f.alive = false; f.respawnT = 1e9; } me.hp = me.maxHp; me.stamina = me.maxStamina;
      if (window.FOE) Object.assign(foe, { alive: true, hp: foe.maxHp, act: null, x: B.x + window.FOE[0], y: B.y + window.FOE[1], px: B.x + window.FOE[0], py: B.y + window.FOE[1] }); else { foe.alive = false; foe.respawnT = 1e9; }
      for (const q of m.projectiles) if (q.kind === 'mortar' && !window.SEEN.has(q.id) && window.SEEN.add(q.id)) window.LAND.push({ id: q.id, x: q.tx, y: q.ty, mx: B.x, my: B.y, by: q.owner === me.id }); };
    // the mortar: a real piece, put on open ground (a page has no way to call addPiece, so it copies what that does), and you in front of it
    const n = m.map.n, TS = m.map.tile, bx = Math.floor(m.map.cx / TS) - 1, by = Math.floor((m.map.cy + 60) / TS); for (let y = by - 1; y < by + 4; y++) for (let x = bx - 2; x < bx + 4; x++) if (m.map.tiles[y * n + x] > 5) m.map.tiles[y * n + x] = 0;
    const like = Object.values(m.builds).find(b => b.kind === 'hearth'), b = { ...like, id: m.nextId++, tx: bx, ty: by, i: by * n + bx, kind: 'mortar', team: me.team, hp: 500, maxHp: 500, ready: 0 }; m.builds[b.i] = b; for (const j of [b.i, b.i + 1, b.i + n, b.i + n + 1]) { m.map.sKind[j] = 13; m.map.sTeam[j] = me.team; if (j !== b.i) m.cover[j] = b.i; }
    const B = window.B = { b, x: (bx + 1) * TS, y: (by + 1) * TS }; me.x = me.px = B.x; me.y = me.py = B.y + 24; me.shieldT = 0; setInterval(hold, 5);
    // where the ring is on the screen: its box, in picture pixels, against the picture's size
    window.POINT = () => { const V = G.view, k = V.dpr / V.scale; return { x: G.cam.x + G.input.mouse.x * k, y: G.cam.y + G.input.mouse.y * k }; };
    window.RING = () => { const Z = G.input.aimInfo.toss, V = G.view; return Z && Z.spot ? { x: Z.spot.x, y: Z.spot.y, sx: Z.spot.x - G.cam.x, sy: Z.spot.y - G.cam.y, w: V.w, h: V.h, fx: me.x - G.cam.x, fy: me.y - G.cam.y, mx: B.x, my: B.y } : null; };
  });
  const on = () => p.evaluate(() => { const a = window.ARENA.me.act; return !!a && a.type === 'man'; });
  const load = async () => { await p.evaluate(() => { const a = window.ARENA.me.act; window.B.b.ready = 0; if (a) a.ready = 0; window.LAND.length = 0; }); await sleep(70); }, ring = () => p.evaluate(() => window.RING()), land = async () => { await sleep(140); return p.evaluate(() => window.LAND.find(l => l.by) || null); };
  const foe = at => p.evaluate(v => { window.FOE = v; }, at);
  await sleep(300); return { p, on, load, ring, land, foe };
}
const small = { viewport: { width: 568, height: 320 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const phone = async (name, dev) => {
  const { p, on, load, ring, land, foe } = await open(name, dev), cdp = await p.context().newCDPSession(p), vp = p.viewportSize(); await p.waitForSelector('#tUse', { state: 'visible' }); await p.tap('#tUse'); await sleep(600); check(await on(), `${name}: the button gets you on`); await p.waitForSelector('#tSpell', { state: 'visible' }); await load(); await sleep(200);
  const box = await (await p.$('#tSpell')).boundingBox(), X = box.x + box.width / 2, Y = box.y + box.height / 2;
  const T = (type, dx = 0, dy = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: X + dx, y: Y + dy, id: 1 }] });
  const drag = async (dx, dy) => { await T('touchStart'); for (let i = 1; i <= 5; i++) { await T('touchMove', dx * i / 5, dy * i / 5); await sleep(16); } };
  let under = -1e9, off = 0, out = 0, far = 1e9, edge = 1e9;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, dx = Math.cos(a) * 101, dy = Math.sin(a) * 101; await load(); await drag(dx, dy); await sleep(420);
    const r = await ring(); if (i === 6) await p.screenshot({ path: join(shots, `mortar_${name.replace(/ /g, '_')}_up.png`) }); await T('touchEnd'); const l = await land();
    if (!r || !l) { check(false, `${name}: dragged ${Math.round(a * 57.3)} degrees, no ${r ? 'shell' : 'ring'}`); continue; }
    { const s = await p.evaluate(async l => { const G = window.ARENA; for (let i = 0; i < 400 && G.m.projectiles.some(q => q.id === l.id); i++) await new Promise(d => setTimeout(d, 5)); return { x: l.x - G.cam.x, y: l.y - G.cam.y, w: G.view.w, h: G.view.h }; }, l); under = Math.max(under, S.r - s.x, S.r - s.y, s.x + S.r - s.w, s.y + S.r - s.h); }
    off = Math.max(off, Math.hypot(l.x - r.x, l.y - r.y)); far = Math.min(far, Math.hypot(l.x - l.mx, l.y - l.my)); edge = Math.min(edge, X + dx, Y + dy, vp.width - X - dx, vp.height - Y - dy);
    out = Math.max(out, S.r - r.sx, S.r - r.sy, r.sx + S.r - r.w, r.sy + S.r - r.h, 4 - r.fx, 12 - r.fy, r.fx + 4 - r.w, r.fy - r.h);
  }
  check(under <= 0, `${name}: and it's still all on the screen when it lands (${(-under).toFixed(0)} px to spare)`);
  check(off < 1.5, `${name}: eight ways, it lands on the ring (at most ${off.toFixed(1)} px off)`); check(far > S.range - 2, `${name}: it reaches all the way (${far.toFixed(0)} of ${S.range} px)`);
  check(edge >= 12, `${name}: with the finger never nearer the edge of the screen than ${edge.toFixed(0)} px`); check(out <= 0, `${name}: and the whole ring, and you, on the screen (${(-out).toFixed(0)} px to spare)`);
  await load(); await drag(-59, 0); await sleep(200); let r = await ring(); await T('touchEnd'); let l = await land(); check(l && Math.abs(Math.hypot(l.x - l.mx, l.y - l.my) - (S.near + S.range) / 2) < 5, `${name}: half of the way out is half of the way (${l ? Math.hypot(l.x - l.mx, l.y - l.my).toFixed(0) : '-'} px)`);
  await load(); await drag(-60, -30); await sleep(150); r = await ring(); await T('touchMove', -56, -23); await T('touchEnd'); l = await land(); check(l && r && Math.hypot(l.x - r.x, l.y - r.y) < 3, `${name}: a finger that rolls as it lifts doesn't move it (${l && r ? Math.hypot(l.x - r.x, l.y - r.y).toFixed(1) : '-'} px)`);
  await load(); await drag(-70, 0); await T('touchMove', -5, 2); await sleep(60); r = await ring(); await T('touchEnd'); l = await land(); check(!l && !r && await on(), `${name}: back on the button calls it off, and you stay on it`);
  await foe([-80, 40]); await sleep(200); await load(); await T('touchStart'); await sleep(90); r = await ring(); await T('touchEnd'); l = await land(); check(l && Math.hypot(l.x - l.mx + 80, l.y - l.my - 40) < S.r * 0.8 && r, `${name}: a tap goes for the enemy in reach`); await foe(null);
  await p.tap('#tUse'); await sleep(200); check(!await on() && await p.isVisible('#tAtk'), `${name}: Leave gets you off, and your buttons are back`);
  await p.context().close();
};
const laptop = async () => {
  const { p, on, load, ring, land, foe } = await open('laptop', { viewport: { width: 1280, height: 720 } });
  const at = async (dx, dy) => { const s = await p.evaluate(([x, y]) => { const G = window.ARENA, V = G.view, k = V.scale / V.dpr; return [(window.B.x + x - G.cam.x) * k, Math.max(6, (window.B.y + y - G.cam.y) * k)]; }, [dx, dy]); await p.mouse.move(...s);   // (a mouse stops at the edge of the window: the view leans on)
    await sleep(30); };
  const high = () => p.evaluate(() => window.ARENA.view.h); let off = 0; await p.mouse.move(600, 300); await sleep(200); const h0 = await high(); await p.keyboard.press('KeyE'); await sleep(700); const h1 = await high();
  check(await on() && h1 > h0 * 1.2, `mouse: E gets you on, and you see further (${h0} px of ground high, then ${h1})`);
  for (const [dx, dy] of [[190, 0], [-60, 70], [20, -150], [90, 60]]) {
    await load(); for (let i = 0; i < 8; i++) { await at(dx, dy); await sleep(80); }                         // (the view leans after the pointer: until it's still)
    const r = await ring(), w = await p.evaluate(() => window.POINT()); if (dy < -80) await p.screenshot({ path: join(shots, 'mortar_mouse.png') }); await p.mouse.down(); await p.mouse.up(); const l = await land();
    if (!r || !l) { check(false, `mouse: at ${dx},${dy} no ${r ? 'shell' : 'ring'}: ${await p.evaluate(() => { const G = window.ARENA, M = G.input.mouse; return JSON.stringify([M, G.view.w, document.elementFromPoint(M.x, M.y).id, G.me.act]); })}`); continue; } off = Math.max(off, Math.hypot(l.x - r.x, l.y - r.y), Math.hypot(l.x - w.x, l.y - w.y));
  }
  check(off < 4, `mouse: the ring is under the pointer, and a click lands it there (at most ${off.toFixed(1)} px off)`);
  await p.evaluate(() => { window.LAND.length = 0; }); await p.mouse.down(); await sleep(300); await p.mouse.up(); check(!await land() && await on(), 'mouse: not again before it has loaded, and no swing instead');
  await load(); await at(70, 40); await sleep(500); await p.keyboard.press('KeyR'); let l = await land(), w = await p.evaluate(() => window.POINT()); check(l && Math.hypot(l.x - w.x, l.y - w.y) < 6, 'mouse: R fires it too');
  await sleep(1000); await p.keyboard.down('KeyS'); await sleep(250); await p.keyboard.up('KeyS'); await sleep(900); check(!await on() && await high() === h0, 'mouse: walking gets you off, and the view goes back'); await p.evaluate(() => { const me = window.ARENA.me; me.x = me.px = window.B.x; me.y = me.py = window.B.y + 24; });
  // an enemy's
  await load(); const seen = await p.evaluate(async () => { const G = window.ARENA, m = G.m, me = G.me; m.projectiles.push({ id: m.nextId++, kind: 'mortar', x: me.x + 90, y: me.y, px: me.x + 90, py: me.y, vx: -100, vy: 0, high: true, owner: 0, team: (me.team + 1) % 3, life: 0.8, max: 0.8, tx: me.x + 10, ty: me.y, dodged: [] }); const hp = me.hp; let low = hp; await new Promise(d => setTimeout(d, 380)); window.SHOT = true; for (let i = 0; i < 60; i++) { low = Math.min(low, me.hp); await new Promise(d => setTimeout(d, 4)); } return me.dmgTaken; });
  await sleep(400); check(await p.evaluate(() => window.ARENA.me.dmgTaken) > 40, 'an enemy’s shell hurts you if you stay in its ring'); await p.context().close();
};
const keys = async () => {
  const { p, on, load, ring, land, foe } = await open('keys', { viewport: { width: 1000, height: 600 } }); await foe([90, 60]); await p.keyboard.press('KeyJ'); await sleep(900); await p.keyboard.press('KeyE'); await sleep(600); await load(); await sleep(300);
  const r = await ring(); await p.keyboard.press('KeyJ'); const l = await land(); check(r && l && Math.hypot(l.x - l.mx - 90, l.y - l.my - 60) < S.r * 0.8, 'keys only: J goes for the enemy in reach'); await p.context().close();
};
// with 'online' and a server's address (npx wrangler dev): two pages in one room, the builder's on a slow connection. It's built, got on and fired: yours goes up at once, it
// lands on your spot for both of you, the other sees the ring in time, nothing goes wrong on either page. With a third argument, a page file
// from before the Mortar was a building: it's let in, told to refresh, and nobody can build one in that match.
const online = async (at, oldPage) => {
  const base = at + '/hearthenfell', { code } = await (await fetch(base + '/api/room', { method: 'POST' })).json(), errs = [];
  const enter = async (lag, file) => { const c = await b.newContext({ viewport: { width: 1000, height: 600 } }); if (file) { const { readFileSync } = await import('node:fs'), html = readFileSync(file, 'utf8'); await c.route(u => u.pathname.replace(/\/$/, '') === '/hearthenfell', r => r.fulfill({ contentType: 'text/html', body: html })); }
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    await p.addInitScript(() => localStorage.setItem('arena.guide', 'done')); 
    await p.addInitScript(code => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(u, ...a) { super(u, ...a); if (!String(u).includes('/mm?')) return; const X = { onmessage: null, close() {} }; setTimeout(() => X.onmessage && X.onmessage({ data: JSON.stringify({ t: 'go', code }) }), 50); this.close(); return X; } }; }, code);   // (the matchmaker, played by the test: this room)
    await p.goto(`${base}/${lag ? '?lag=' + lag : ''}`); await sleep(1200); for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 1500 }).catch(() => {}); await sleep(600); } await p.click('#playBtn'); return p; };
  const p1 = await enter('120,30'); await sleep(900); const p2 = await enter('', oldPage); await sleep(1200);
  await p1.evaluate(() => { window.ARENA.net.ws.send(JSON.stringify({ t: 'start', pt: { minutes: 15, rich: 1 } })); });
  for (const p of [p1, p2]) await p.waitForFunction(() => window.ARENA.online && window.ARENA.state === 'play', null, { timeout: 15000 });
  if (oldPage) {
    await sleep(9000); const s = await p2.evaluate(() => ({ no: window.ARENA.m.noMortar, guns: Object.values(window.ARENA.m.builds).filter(b => b.kind === 'mortar').length, moving: window.ARENA.m.tick }));
    await p1.keyboard.press('KeyB'); await sleep(300); await p1.keyboard.press('Minus'); await sleep(500); const said = await p1.evaluate(() => (window.ARENA.ghost || {}).why || ''); await sleep(500); const s2 = await p2.evaluate(() => window.ARENA.m.tick);
    check(s.no === true && !s.guns && s2 > s.moving, 'an old page in the match: no mortars, and it plays on'); check(/old page/.test(said), `and on the new page the menu says why ("${said}")`); check(!errs.length, 'and nothing goes wrong on it' + (errs.length ? ': ' + errs[0] : ''));
    await p2.screenshot({ path: join(shots, 'mortar_old_page.png') }); return;
  }
  await p1.waitForFunction(() => window.ARENA.m.phase === 'live', null, { timeout: 20000 }); await p1.waitForFunction(() => window.ARENA.me.stone >= 70, null, { timeout: 12000 });
  // built with the keys, walked up to, got on
  await p1.mouse.move(640, 220); await p1.keyboard.press('KeyB'); await sleep(300); await p1.keyboard.press('Minus'); await sleep(300);
  const built = () => p1.evaluate(() => Object.values(window.ARENA.m.builds).some(b => b.kind === 'mortar' && b.by === window.ARENA.me.id));   // (the fort round you is different every time: where the pointer is, then a good dozen places above the build bar)
  for (let k = 0; k < 24 && !await built(); k++) { const ok = await p1.evaluate(() => !!window.ARENA.ghost && window.ARENA.ghost.ok); if (ok) { await p1.mouse.down(); await p1.mouse.up(); await sleep(600); if (await built()) break; }
    if (!await p1.evaluate(() => window.ARENA.input.build.on)) { console.log('   (building is off: pressing B again)'); await p1.keyboard.press('KeyB'); await sleep(200); await p1.keyboard.press('Minus'); await sleep(200); }
    const a = k * 0.8, d = k < 8 ? 0.55 : k < 16 ? 0.8 : 1; await p1.mouse.move(500 + Math.cos(a) * 130 * d, 260 + Math.sin(a) * 90 * d); await sleep(150); }
  await p1.keyboard.press('KeyB'); await sleep(200);
  const gun = await p1.evaluate(() => { const b = Object.values(window.ARENA.m.builds).find(b => b.kind === 'mortar' && b.by === window.ARENA.me.id); return b && { x: (b.tx + 1) * 16, y: (b.ty + 1) * 16 }; }); check(!!gun, 'online: a mortar built');
  let px = 0, py = 0, still = 0, side = 0; const keys = new Set(); for (let k = 0; k < 160 && gun; k++) { const v = await p1.evaluate(g => { const me = window.ARENA.me; return { x: me.x, y: me.y, dx: g.x - me.x, dy: g.y - me.y, use: !document.querySelector('#prompt').hidden && /mortar/i.test(document.querySelector('#prompt').innerText) }; }, gun); if (v.use) break;
    still = Math.hypot(v.x - px, v.y - py) < 0.5 ? still + 1 : 0; px = v.x; py = v.y; if (still > 4) { side = 14; still = 0; } if (side-- > 0) { const h = Math.abs(v.dx) > Math.abs(v.dy), s = k % 60 < 30 ? 1 : -1; if (h) { v.dy = 20 * s; v.dx = 0; } else { v.dx = 20 * s; v.dy = 0; } }   // (something in the way: along it for a moment)
    const want = new Set([v.dx > 6 ? 'KeyD' : v.dx < -6 ? 'KeyA' : '', v.dy > 6 ? 'KeyS' : v.dy < -6 ? 'KeyW' : ''].filter(Boolean)); for (const c of [...keys]) if (!want.has(c)) { await p1.keyboard.up(c); keys.delete(c); } for (const c of want) if (!keys.has(c)) { await p1.keyboard.down(c); keys.add(c); } await sleep(50); }
  for (const c of keys) await p1.keyboard.up(c); await sleep(300); await p1.keyboard.press('KeyE'); await p1.waitForFunction(() => window.ARENA.me.act && window.ARENA.me.act.type === 'man', null, { timeout: 4000 }).catch(() => {}); check(await p1.evaluate(() => !!window.ARENA.me.act && window.ARENA.me.act.type === 'man'), 'online: and got on'); await sleep(900);
  // both write down every shell they draw, frame by frame, and every landing
  for (const p of [p1, p2]) await p.evaluate(() => { window.LOG = []; const G = window.ARENA, go = () => { for (const q of [...G.m.projectiles, ...((G.play && G.play.ghosts) || G.ghosts || [])]) if (q.kind === 'mortar') window.LOG.push({ t: performance.now(), id: String(q.id), x: q.tx, y: q.ty, me: q.owner === G.me.id }); requestAnimationFrame(go); }; go(); });
  await p1.mouse.move(640, 220); await sleep(700); const spot = await p1.evaluate(() => { const Z = window.ARENA.input.aimInfo.toss; window.T0 = performance.now(); return Z && Z.spot; }); await p1.mouse.down(); await p1.mouse.up(); await sleep(1900);
  const l1 = await p1.evaluate(() => window.LOG.map(e => ({ ...e, t: e.t - window.T0 }))), l2 = await p2.evaluate(() => window.LOG), mine = l1.filter(e => spot && Math.hypot(e.x - spot.x, e.y - spot.y) < 3), theirs = l2.filter(e => spot && Math.hypot(e.x - spot.x, e.y - spot.y) < 3);
  check(mine.length > 0 && mine[0].t < 90, `online, 120 ms away: your shell goes up ${mine.length ? mine[0].t.toFixed(0) : '-'} ms after the click`); check(theirs.length > 0, 'online: and comes down where you aimed on the other screen too');
  if (theirs.length) check(theirs.at(-1).t - theirs[0].t > S.air * 1000 - 200, `online: the other player sees the ring for ${(theirs.at(-1).t - theirs[0].t).toFixed(0)} ms`);
  check(!errs.length, 'online: nothing goes wrong on either page' + (errs.length ? ': ' + errs[0] : ''));
};
if (process.argv[2] === 'online') await online(process.argv[3] || 'http://127.0.0.1:8787', process.argv[4]);
else { await Promise.all([phone('the smallest phone', small), phone('pixel', devices['Pixel 7 landscape'])]);
await Promise.all([phone('iphone', devices['iPhone 13 landscape']), laptop(), keys()]); }
await b.close();
console.log(problems ? `${problems} problem(s)` : 'The mortar lands where you aim it');
process.exit(problems ? 1 : 0);
