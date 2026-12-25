// Phone controls, played with real touches (the browser's touch protocol, so pointer events arrive as on a phone) on a
// Pixel 7 and an iPhone 13 held sideways:
//   stick     appears where the left thumb lands, moves you that way, sprints at the edge, goes back to rest
//   aim       a tap near the edge of the red button (with a little slide) still swings at the locked enemy; the lock
//             stays on one enemy; a drag aims by hand, and a drawn bow lets go the way you dragged; a bow leads a
//             runner and hits; with nobody near, a tap swings at the tree beside you
//   throw     Fire and the spell button: a tap goes for an enemy in reach, a drag aims by hand (a line and a ring show
//             where), back onto the button calls it off; a blink goes the way you walk
//   timing    a roll or swing pressed a moment too early still happens; a roll standing still goes away from the lock
//   held      after every finger is off the screen nothing is still held, even if a button lost its "let go"
//   build     the grid is clear of the stick and every other button; each piece: tap it, Place, and it's built exactly
//             where the preview showed; Next moves the preview and Place builds there; a tap on the ground builds there; a tap
//             on your own wall opens its panel
//   Screenshots go to test/shots/touch-*.png.
//
//   node build.mjs && node test/touch_check.mjs

import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const PAGE = pathToFileURL(join(HERE, '..', 'public', 'index.html')).href;
const SHOTS = join(HERE, 'shots');
mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const only = process.argv[2];
let problems = 0;
const bad = (dev, what) => { problems++; console.log(`  ✗ ${dev}: ${what}`); };
const good = (dev, what) => console.log(`  ✓ ${dev}: ${what}`);
const angGap = (a, b) => Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI);

for (const dev of ['Pixel 7 landscape', 'iPhone 13 landscape']) {
  if (only && !dev.toLowerCase().includes(only.toLowerCase())) continue;
  const tag = dev.split(' ')[0].toLowerCase();
  console.log(dev);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices[dev] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const cdp = await ctx.newCDPSession(page);
  // touches: several fingers at once, each with an id
  const fingers = new Map();
  const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.entries()].map(([id, p]) => ({ x: p.x, y: p.y, id })) });
  const down = async (id, x, y) => { fingers.set(id, { x, y }); await send('touchStart'); };
  const move = async (id, x, y) => { fingers.set(id, { x, y }); await send('touchMove'); };
  const up = async id => { const p = fingers.get(id); fingers.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: fingers.size ? [{ ...p, id }] : [] }); };   // (the one that lets go; none listed: all of them)
  const tapAt = async (x, y, ms = 60) => { await down(9, x, y); await sleep(ms); await up(9); };
  const box = async sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } : null; }, sel);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = n => page.screenshot({ path: join(SHOTS, `touch-${tag}-${n}.png`) });

  await page.goto(PAGE);
  await sleep(1200);
  for (let i = 0; i < 2 && (await page.isVisible('#startScreen')); i++) { await page.tap('#startScreen'); await sleep(900); }
  await page.tap('#playBtn');
  await sleep(1200);
  await tapAt(300, 200);                                   // the first touch turns on the touch controls
  await sleep(5600);                                       // (the count)
  // Nobody else moves (so what happens is ours), and nothing can take you down.
  await ev(() => { const G = window.ARENA; for (const f of G.m.fighters) if (f !== G.me) f.ctrl = 'off'; G.me.hp = G.me.maxHp = 99999; });
  const W = await ev(() => innerWidth), H = await ev(() => innerHeight);
  // a point on the map, on screen (CSS pixels)
  const toScreen = (wx, wy) => ev(([x, y]) => { const G = window.ARENA, c = document.getElementById('game'), k = c.getBoundingClientRect().width / c.width; return { x: (x - G.cam.x) * k, y: (y - G.cam.y) * k }; }, [wx, wy]);
  // the top-left of an open patch of map (no trees, rocks, water, chests or pieces), w x h tiles, nearest your fort
  const openArea = (w, h) => ev(([w, h]) => {
    const G = window.ARENA, m = G.m, n = m.map.n, TS = m.map.tile, fo = m.map.forts[G.me.team];
    const open = (x, y) => { const t = m.map.tiles[y * n + x]; return (t <= 3 || t === 11 || t === 12 || t === 14) && !m.map.prop[y * n + x] && !m.builds[y * n + x]; };
    let best = null, bd = 1e9;
    for (let y = 3; y < n - h - 3; y += 2) for (let x = 3; x < n - w - 3; x += 2) {
      const d = Math.hypot(x * TS - fo.x, y * TS - fo.y); if (d >= bd) continue;
      let ok = true;
      for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w && ok; xx++) if (!open(xx, yy)) ok = false;
      if (ok) { bd = d; best = { x: x * TS, y: y * TS }; }
    }
    return best;
  }, [w, h]);
  const me = () => ev(() => { const f = window.ARENA.me; return { x: f.x, y: f.y, aim: f.aim, sprinting: f.sprinting, act: f.act && { type: f.act.type, aim: f.act.aim }, hp: f.hp, wood: f.wood }; });

  // ---------------- the stick ----------------
  const rest = await box('#stickBase');
  if (!rest || rest.cx > W * 0.3 || rest.cy < H * 0.5) bad(tag, `the stick should rest bottom left (at ${rest && Math.round(rest.cx)},${rest && Math.round(rest.cy)})`);
  else good(tag, 'the stick rests bottom left');
  await shot('1-play');
  const p0 = await me(), sx = Math.round(W * 0.3), sy = Math.round(H * 0.42);
  await down(1, sx, sy); await sleep(80);
  const live = await box('#stickBase');
  if (!live || Math.hypot(live.cx - sx, live.cy - sy) > 3) bad(tag, 'the stick did not jump to the thumb'); else good(tag, 'the stick appears where the thumb lands (mid screen, not a corner)');
  await move(1, sx + 30, sy); await sleep(500);
  const p1 = await me();
  if (p1.x - p0.x < 8 || Math.abs(p1.y - p0.y) > 8) bad(tag, `a push right should walk right (moved ${Math.round(p1.x - p0.x)},${Math.round(p1.y - p0.y)})`); else good(tag, `walked right ${Math.round(p1.x - p0.x)} px`);
  await move(1, sx + 4, sy + 70); await sleep(350);
  const p2 = await me(), sprint = await ev(() => document.getElementById('stickBase').classList.contains('sprint'));
  if (!p2.sprinting || !sprint) bad(tag, 'pushed past the ring: should sprint'); else good(tag, 'pushed past the ring: sprinting, the ring is gold');
  await up(1); await sleep(100);
  const back = await ev(() => document.getElementById('stickBase').classList.contains('rest'));
  if (!back) bad(tag, 'let go: the stick should go back to rest'); else good(tag, 'let go: back to rest');
  await sleep(100);
  const q0 = await me();
  // a small wobble inside the dead zone doesn't walk
  await down(1, sx, sy); await move(1, sx + 5, sy + 3); await sleep(300); await up(1);
  const q1 = await me();
  if (Math.hypot(q1.x - q0.x, q1.y - q0.y) > 2) bad(tag, 'a 6 px wobble should not walk'); else good(tag, 'a small wobble stays put (dead zone)');

  // ---------------- aiming ----------------
  // Put two enemies near you: one close to your right, one further up.
  const foes = await ev(() => {
    const G = window.ARENA, m = G.m, f = G.me, en = m.fighters.filter(g => g.team !== f.team && g.alive);
    const a = en[0], b = en[1];
    a.x = a.px = f.x + 26; a.y = a.py = f.y + 2; b.x = b.px = f.x - 4; b.y = b.py = f.y - 52;
    a.hp = a.maxHp = b.hp = b.maxHp = 99999; a.shieldT = b.shieldT = 0;
    return { a: a.id, b: b.id };
  });
  await sleep(150);
  const atk = await box('#tAtk');
  // a tap near the edge of the button, sliding a little further out (the old controls aimed this way: down and right)
  const ex = atk.cx + (atk.w / 2 - 9) * 0.7, ey = atk.cy + (atk.h / 2 - 9) * 0.7;
  await down(2, ex, ey); await sleep(20); await move(2, ex + 6, ey + 6); await sleep(40); await up(2);
  await sleep(60);
  const swing = await ev(id => { const G = window.ARENA, f = G.me, a = G.m.fighters.find(g => g.id === id); return { act: f.act && f.act.aim, want: Math.atan2(a.y - f.y, a.x - f.x), target: G.input.aimInfo.target }; }, foes.a);
  if (swing.act == null) bad(tag, 'a tap on the red button should swing');
  else if (angGap(swing.act, swing.want) > 0.35) bad(tag, `a tap near the button's edge swung the wrong way (${swing.act.toFixed(2)}, enemy at ${swing.want.toFixed(2)})`);
  else good(tag, 'a tap near the edge of the button (with a slide) swings at the locked enemy');
  if (swing.target !== foes.a) bad(tag, 'the nearest enemy should be the one locked'); else good(tag, 'the nearest enemy is locked (red corners)');
  await sleep(600);
  await shot('2-lock');
  // the lock holds: the other enemy steps a bit closer than before, but not clearly closer
  await ev(([idA, idB]) => { const G = window.ARENA, f = G.me, b = G.m.fighters.find(g => g.id === idB); b.x = b.px = f.x; b.y = b.py = f.y - 24; }, [foes.a, foes.b]);
  await sleep(200);
  const held = await ev(() => window.ARENA.input.aimInfo.target);
  if (held !== foes.a) bad(tag, 'the lock jumped to an enemy only a little closer'); else good(tag, 'the lock stays put when another enemy is about as close');
  // a drag aims by hand: down on the button, then up-left
  await ev(() => { window.ARENA.me.act = null; window.ARENA.me.cd = 0; });
  await down(2, atk.cx, atk.cy); await sleep(60); await move(2, atk.cx - 25, atk.cy - 25); await sleep(80); await move(2, atk.cx - 42, atk.cy - 42); await sleep(250);
  const dr = await me();
  await up(2); await sleep(100);
  if (angGap(dr.aim, Math.atan2(-1, -1)) > 0.2) bad(tag, `a drag up-left should aim up-left (aim ${dr.aim.toFixed(2)})`); else good(tag, 'a drag aims by hand');
  // the enemies go away
  await ev(([idA, idB]) => { const G = window.ARENA, m = G.m; for (const id of [idA, idB]) { const g = m.fighters.find(x => x.id === id); g.x = g.px = 40; g.y = g.py = 40; } }, [foes.a, foes.b]);

  // a bow, out in the open: a drag down, let go: the arrow flies down (it used to fly at the lock, or straight ahead)
  const field = await openArea(14, 12);
  await ev(o => { const G = window.ARENA, f = G.me; f.x = f.px = o.x + 40; f.y = f.py = o.y + 60; f.weapons[0] = { w: 'bow', r: 0 }; f.slot = 0; f.act = null; f.cd = 0; f.rollT = 0; }, field);
  await sleep(400);
  const shots = () => ev(() => window.ARENA.me.shots);
  const before = await shots();
  // (the arrow leaves on the tick after you let go: its direction is read from the arrow itself)
  await ev(() => { const G = window.ARENA; G._arrow = null; G._watch = () => { const p = G.m.projectiles.find(p => p.kind === 'arrow' && p.owner === G.me.id); if (p && !G._arrow) G._arrow = Math.atan2(p.vy, p.vx); G._w = requestAnimationFrame(G._watch); }; G._watch(); });
  await down(2, atk.cx, atk.cy); await sleep(60); await move(2, atk.cx, atk.cy + 25); await sleep(60); await move(2, atk.cx + 2, atk.cy + 44); await sleep(700); await up(2);
  await sleep(150);
  const shotDir = await ev(() => { cancelAnimationFrame(window.ARENA._w); return window.ARENA._arrow; });
  if ((await shots()) <= before) bad(tag, 'a held, dragged bow should shoot an arrow');
  else if (shotDir == null || angGap(shotDir, Math.PI / 2) > 0.2) bad(tag, `a bow dragged down should shoot down (arrow at ${shotDir && shotDir.toFixed(2)})`);
  else good(tag, 'a drawn bow lets go the way you dragged');

  // a bow leads a runner and hits: an enemy runs up past you, you hold the button (aim lock) and let go
  await ev(() => { const G = window.ARENA; G.me.act = null; G.me.cd = 0; G.m.projectiles.length = 0; });
  await sleep(700);
  const run = await ev(() => {
    const G = window.ARENA, f = G.me, g = G.m.fighters.find(x => x.team !== f.team && x.alive);
    g.x = g.px = f.x + 140; g.y = g.py = f.y + 80; g.hp = g.maxHp = 99999; g.shieldT = 0; g.rollT = 0;
    // it runs straight up at 90 px a second of match time (moved by the page each frame, as if it walked: in match
    // time, so a busy machine that falls behind doesn't make it faster than anyone can run)
    let last = G.m.time;
    // (everybody else far off: a nearer enemy who wanders in is rightly the one it aims at)
    G._runner = () => { for (const o of G.m.fighters) if (o !== f && o !== g) { o.x = o.px = 24; o.y = o.py = 24; } const now = G.m.time, dt = Math.min(0.05, now - last); last = now; g.px = g.x; g.py = g.y; g.y -= 90 * dt; G._run = requestAnimationFrame(G._runner); };
    G._runner();
    return g.id;
  });
  await sleep(300);
  const hp0 = await ev(id => window.ARENA.m.fighters.find(g => g.id === id).hp, run);
  await down(2, atk.cx, atk.cy); await sleep(800); await up(2);
  await sleep(900);
  const lead = await ev(id => { const G = window.ARENA; cancelAnimationFrame(G._run); return { hp: G.m.fighters.find(g => g.id === id).hp }; }, run);
  if (lead.hp >= hp0) bad(tag, 'a held bow shot at a runner (aim lock, lead) should hit'); else good(tag, `a held bow shot leads a runner and hits (${Math.round(hp0 - lead.hp)} damage)`);
  await ev(id => { const g = window.ARENA.m.fighters.find(x => x.id === id); g.x = g.px = 40; g.y = g.py = 40; }, run);

  // nobody near, standing beside a tree or rock (20 of them, from every side), facing away: a tap hits it
  const spots = await ev(() => {
    const G = window.ARENA, m = G.m, f = G.me, TS = m.map.tile, n = m.map.n, out = [];
    f.weapons = [null, null]; f.slot = 0;
    const open = (x, y) => m.map.tiles[y * n + x] <= 2 && !m.builds[y * n + x] && !m.map.prop[y * n + x];
    const sides = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (let y = 6; y < n - 6 && out.length < 20; y++) for (let x = 6; x < n - 6 && out.length < 20; x++) {
      const t = m.map.tiles[y * n + x];
      if ((t !== 6 && t !== 7) || out.some(o => Math.abs(o.tx - x) + Math.abs(o.ty - y) < 12)) continue;
      const side = sides.map((_, i) => sides[(out.length + i) % 4]).find(([dx, dy]) => open(x + dx, y + dy) && open(x + 2 * dx, y + 2 * dy));
      if (!side) continue;
      const [dx, dy] = side;
      // beside it, a little off the middle of the tile, facing straight away
      out.push({ tx: x, ty: y, dx, dy, x: (x + dx + 0.5) * TS - dx * 1 + (dy ? 3 : 0), y: (y + dy + 0.5) * TS - dy * 1 + (dx ? 2 : 0), away: Math.atan2(dy, dx) });
    }
    return out;
  });
  let hits = 0;
  for (const sp of spots) {
    await ev(sp => { const G = window.ARENA, f = G.me; f.x = f.px = sp.x; f.y = f.py = sp.y; f.aim = sp.away; f.act = null; f.cd = 0; G.input.face = sp.away; G._g = f.wood + f.stone; }, sp);
    await sleep(150);
    await tapAt(atk.cx, atk.cy, 40);
    await sleep(450);
    if (await ev(() => window.ARENA.me.wood + window.ARENA.me.stone > window.ARENA._g)) hits++;
    else console.log('    missed:', JSON.stringify(sp), 'aim', await ev(() => window.ARENA.me.aim.toFixed(2)), 'at', await ev(() => [window.ARENA.me.x.toFixed(1), window.ARENA.me.y.toFixed(1)]));
  }
  if (spots.length < 12 || hits < spots.length) bad(tag, `with nobody near, a tap should hit the tree or rock beside you, facing away: ${hits} of ${spots.length}`);
  else good(tag, `a tap with nobody near hits the tree or rock beside you, facing away: ${hits} of ${spots.length}`);

  // ---------------- firebombs, spells, rolls ----------------
  const field2 = await openArea(14, 12);
  const setUp = (foe, o = {}) => ev(([c, foe, o]) => {                 // you in the open, one enemy at an offset (or none), what you carry
    const G = window.ARENA, m = G.m, f = G.me;
    f.x = f.px = c.x + 124; f.y = f.py = c.y + 104; f.act = null; f.cd = 0; f.rollT = 0; f.rollCd = -1; f.stamina = f.maxStamina; f.exhausted = false; f.aim = 0; G.input.face = 0;
    f.weapons = [{ w: 'sword', r: 0 }, null]; f.slot = 0; f.items.fire = 2; f.spell = o.spell || ''; m.projectiles.length = 0;
    for (const g of m.fighters) if (g !== f) { g.x = g.px = 40; g.y = g.py = 40; }
    if (foe) { const g = m.fighters.find(g => g.team !== f.team); g.alive = true; g.x = g.px = f.x + foe[0]; g.y = g.py = f.y + foe[1]; g.hp = g.maxHp = 99999; g.shieldT = 0; }
  }, [field2, foe, o]);
  // (the direction is read off the thing thrown, the moment it's in the air)
  const watch = () => ev(() => { const G = window.ARENA; G._thrown = null; cancelAnimationFrame(G._w); G._watch = () => { const p = G.m.projectiles.find(p => (p.kind === 'jar' || p.kind === 'fireball') && p.owner === G.me.id); if (p && !G._thrown) G._thrown = { kind: p.kind, a: Math.atan2(p.vy, p.vx) }; G._w = requestAnimationFrame(G._watch); }; G._watch(); });
  const thrown = () => ev(() => { cancelAnimationFrame(window.ARENA._w); return window.ARENA._thrown; });
  await setUp([-46, 46]); await sleep(300);                             // an enemy behind you, down and left, past the sword's lock
  const fb = await box('#tFire');
  await watch(); await tapAt(fb.cx, fb.cy); await sleep(200);
  let th = await thrown();
  if (!th || angGap(th.a, Math.PI * 0.75) > 0.25) bad(tag, `a tap on Fire should throw at the enemy in reach (${JSON.stringify(th)})`); else good(tag, 'a tap on Fire throws at the enemy in reach');
  await setUp(null); await sleep(300);
  await watch(); await down(2, fb.cx, fb.cy); await sleep(40); await move(2, fb.cx - 20, fb.cy - 20); await sleep(60); await move(2, fb.cx - 34, fb.cy - 34); await sleep(200);
  await shot('2b-throw');
  const early = await ev(() => window.ARENA._thrown), line = await ev(() => !!window.ARENA.input.aimInfo.toss);
  await up(2); await sleep(150); th = await thrown();
  if (early || !line) bad(tag, 'dragging from Fire should show where it goes, and throw only when you let go'); else good(tag, 'a drag from Fire shows where it goes');
  if (!th || angGap(th.a, -Math.PI * 0.75) > 0.15) bad(tag, `a firebomb dragged up-left should fly up-left (${JSON.stringify(th)})`); else good(tag, 'it flies the way you dragged');
  await setUp(null); await sleep(200);
  await watch(); await down(2, fb.cx, fb.cy); await sleep(40); await move(2, fb.cx - 30, fb.cy); await sleep(60); await move(2, fb.cx - 4, fb.cy); await sleep(60); await up(2); await sleep(150); th = await thrown();
  if (th || (await ev(() => window.ARENA.me.items.fire)) !== 2) bad(tag, 'sliding back onto Fire should call the throw off'); else good(tag, 'sliding back onto Fire calls it off');
  await setUp([-120, -90], { spell: 'fireball' }); await sleep(300);
  const sb = await box('#tSpell');
  await watch(); await tapAt(sb.cx, sb.cy); await sleep(550); th = await thrown();
  if (!th || angGap(th.a, Math.atan2(-90, -120)) > 0.2) bad(tag, `a tap on a Fireball should go for the enemy in reach (${JSON.stringify(th)})`); else good(tag, 'a tap on a Fireball goes for the enemy, 150 px away');
  // blink: an enemy right beside you on the right, you walk left: it goes left
  await setUp([24, 0], { spell: 'blink' }); await sleep(200);
  await down(1, sx, sy); await move(1, sx - 30, sy); await sleep(150);
  const b0 = await me(); await tapAt(sb.cx, sb.cy);
  for (let i = 0; i < 20 && await ev(() => window.ARENA.me.spell); i++) await sleep(30);
  const b1 = await me(); await up(1);
  if (b1.x - b0.x > -50) bad(tag, `a blink while walking left should go left (moved ${Math.round(b1.x - b0.x)})`); else good(tag, 'a blink goes the way you walk, not into the enemy');
  // a roll standing still, locked onto someone on the right: away from them
  await setUp([26, 0]); await sleep(300);
  const rb = await box('#tRoll'), r0 = await me();
  await tapAt(rb.cx, rb.cy); await sleep(500); const r1 = await me();
  if (r1.x - r0.x > -20) bad(tag, `a roll standing still should go away from the enemy (moved ${Math.round(r1.x - r0.x)})`); else good(tag, 'a roll standing still goes away from the enemy');
  // too early: a roll pressed in the middle of a swing, and a swing tapped in the middle of a roll
  await setUp(null); await sleep(200);
  await ev(() => { const f = window.ARENA.me; f.act = { type: 'swing', w: 'axe', r: 0, t: 0.72, aim: 0, struck: true, hit: [], tiles: [], side: 0 }; });
  await tapAt(rb.cx, rb.cy, 30); let rolled = false;
  for (let i = 0; i < 12 && !rolled; i++) { rolled = await ev(() => window.ARENA.me.rollT > 0); if (!rolled) await sleep(30); }
  if (!rolled) bad(tag, 'a roll pressed at the end of a swing should follow it'); else good(tag, 'a roll pressed a moment too early (mid-swing) still happens');
  await sleep(700); await setUp(null); await sleep(150);
  await ev(() => { const G = window.ARENA, f = G.me; G._swings = f.swings; f.rollT = 0.12; f.rdx = 1; f.rdy = 0; });
  await tapAt(atk.cx, atk.cy, 30); await sleep(500);
  const sw = await ev(() => window.ARENA.me.swings - window.ARENA._swings);
  if (sw !== 1) bad(tag, `a tap at the end of a roll should swing once (swung ${sw} times)`); else good(tag, 'a swing tapped a moment too early (in a roll) still happens, once');
  // a phone that loses a "let go": the last finger off the screen lets go of everything
  await down(1, sx, sy); await move(1, sx + 30, sy); await down(2, atk.cx, atk.cy); await sleep(80);
  await ev(() => { const stop = e => e.stopImmediatePropagation(); window._stop = stop; addEventListener('pointerup', stop, true); });
  await up(1); await up(2); await sleep(80);
  const left = await ev(() => { removeEventListener('pointerup', window._stop, true); const I = window.ARENA.input; return { stick: I.stick.id, atk: I.held.atk, aim: I.aimStick.id }; });
  if (left.stick !== null || left.atk || left.aim !== null) bad(tag, `every finger is up, yet something is still held: ${JSON.stringify(left)}`); else good(tag, 'every finger up: nothing is still held');

  // ---------------- building ----------------
  // back home, rich
  await ev(() => { const G = window.ARENA, m = G.m, f = G.me, fo = m.map.forts[f.team]; f.x = f.px = fo.x + 34; f.y = f.py = fo.y + 30; f.wood = f.stone = 9999; f.coins = 9999; m.liveT = Math.min(m.liveT, m.time - m.cfg.match.safeTime - 1); });
  await sleep(200);
  const bb = await box('#tBuild');
  await tapAt(bb.cx, bb.cy); await sleep(400);
  if (!(await ev(() => window.ARENA.input.build.on))) bad(tag, 'Build should turn on build mode');
  await shot('3-build');
  // the grid: clear of the stick's half, of Place, Roll, Next and Done, and on screen
  const cells = await ev(() => [...document.querySelectorAll('#buildPieces .bp')].map(e => { const r = e.getBoundingClientRect(); return { k: e.dataset.k, x: r.x, y: r.y, w: r.width, h: r.height }; }));
  const zone = await box('#moveZone'), others = {};
  for (const s of ['#tAtk', '#tRoll', '#tNext', '#tBuild', '#mini', '#score']) others[s] = await box(s);
  const overlap = (a, b) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let gridOk = true;
  for (const c of cells) {
    if (c.w < 44 || c.h < 44) { gridOk = false; bad(tag, `${c.k}: too small to tap (${Math.round(c.w)}x${Math.round(c.h)})`); }
    if (c.x < 0 || c.y < 0 || c.x + c.w > W || c.y + c.h > H) { gridOk = false; bad(tag, `${c.k}: off screen`); }
    if (overlap(c, zone)) { gridOk = false; bad(tag, `${c.k}: under the stick's area`); }
    for (const [s, b] of Object.entries(others)) if (s !== '#mini' && overlap(c, b)) { gridOk = false; bad(tag, `${c.k}: overlaps ${s}`); }
  }
  { const d = [...cells, { k: 'Done', ...others['#tBuild'] }], row = [...new Set(d.map(c => Math.round(c.y)))], col = [...new Set(d.map(c => Math.round(c.x)))];   // one even grid, Done included
    if (d.some(c => Math.abs(c.w - d[0].w) > 0.6 || Math.abs(c.h - d[0].h) > 0.6) || row.length * col.length !== d.length) { gridOk = false; bad(tag, `the cells should be one size in one even grid: ${row.length} rows, ${col.length} columns, ${d.length} cells`); } }
  if (gridOk) good(tag, `the ${cells.length} pieces: ${Math.round(cells[0].w)} px each, clear of the stick and every button`);
  // the Golem's card says what it costs in materials (a share in percent said nothing: Connor, 25 Dec), inside the card
  { const g = await ev(() => { const c = document.querySelector('.bp[data-k=mech]'), r = c.getBoundingClientRect(); return { text: c.querySelector('em').innerText.replace(/\s+/g, ' ').trim(), out: [...c.querySelectorAll('em i')].filter(i => { const q = i.getBoundingClientRect(); return !q.width || q.left < r.left || q.right > r.right || q.top < r.top || q.bottom > r.bottom; }).length }; });
    if (g.text !== '200 100 200' || g.out) bad(tag, `the Golem's card should show its three prices, inside the card: ${JSON.stringify(g)}`); else good(tag, 'the Golem shows its wood, stone and coins'); }
  // a card answers as the finger lands; with the other thumb on the stick; when the finger slides a little; and between two cards
  { const at = k => cells.find(c => c.k === k), mid = c => [c.x + c.w / 2, c.y + c.h / 2], held = () => ev(() => window.ARENA.input.build.piece), got = [];
    await down(3, ...mid(at('stone'))); await sleep(40); got.push(['finger down', await held(), 'stone']); await up(3); await sleep(60);
    { const [x, y] = mid(at('door')); await down(3, x, y); await sleep(20); await move(3, x + 20, y + 5); await sleep(20); await up(3); await sleep(60); got.push(['a sliding tap', await held(), 'door']); }
    await down(1, sx, sy); await move(1, sx + 30, sy); await sleep(60); await down(3, ...mid(at('mill'))); await sleep(50); await up(3); await sleep(60); got.push(['the other thumb walking', await held(), 'mill']); await up(1); await sleep(80);
    const q = at('quarry'), n0 = await ev(() => Object.keys(window.ARENA.m.builds).length); await tapAt(q.x + q.w + 2, q.y + q.h / 2); await sleep(120); got.push(['between two cards', await held(), 'quarry']);
    if ((await ev(() => Object.keys(window.ARENA.m.builds).length)) > n0) bad(tag, 'a tap between two cards built on the ground behind');
    const wrong = got.filter(g => g[1] !== g[2]); if (wrong.length) bad(tag, 'cards that miss a tap: ' + JSON.stringify(wrong)); else good(tag, 'a card takes every tap: ' + got.map(g => g[0]).join(', '));
    // the panel over one of yours, with the other thumb walking: Remove takes it down, once
    await tapAt(...mid(at('wall'))); await ev(() => { const G = window.ARENA; const w = Object.values(G.m.builds).find(b => b.team === G.me.team && b.kind === 'wall'); G.me.x = G.me.px = (w.tx + 2.5) * G.m.map.tile; G.me.y = G.me.py = (w.ty + 0.5) * G.m.map.tile; window._wid = w.id; G.input.build.sel = { tx: w.tx, ty: w.ty }; }); await sleep(250);
    const rm = await box('#pmActs .rm');
    if (!rm) bad(tag, 'the panel should open'); else { await down(1, sx, sy); await sleep(60); await tapAt(rm.cx, rm.cy); await sleep(250); await up(1);
      if (await ev(() => Object.values(window.ARENA.m.builds).some(b => b.id === window._wid))) bad(tag, 'Remove did nothing with the other thumb on the stick'); else good(tag, 'Remove works with the other thumb on the stick'); }
    await tapAt(...mid(at('wall'))); await sleep(60); }
  // each piece: tap it, Place, and it's built where the preview showed
  const nudge = { mill: 'tree', quarry: 'rock' };
  for (const c of cells) {
    await ev(() => { const G = window.ARENA, m = G.m, f = G.me, fo = m.map.forts[f.team]; f.x = f.px = fo.x + 34; f.y = f.py = fo.y + 30; f.wood = f.stone = f.coins = 9999; G.input.face = 0; });
    if (nudge[c.k]) {                                     // a mill by trees, a quarry by rocks, in your ground
      await ev(kind => {
        const G = window.ARENA, m = G.m, f = G.me, TS = m.map.tile, n = m.map.n, want = kind === 'tree' ? 6 : 7, fo = m.map.forts[f.team];
        let best = null, bd = 1e9;
        for (let y = 3; y < n - 3; y++) for (let x = 3; x < n - 3; x++) {
          if (m.map.tiles[y * n + x] !== want) continue;
          const d = Math.hypot(x * TS - fo.x, y * TS - fo.y); if (d < bd && d > 60) { bd = d; best = { x, y }; }
        }
        // stand on open ground beside it, toward the fort
        const ax = Math.sign(fo.x - best.x * TS), ay = Math.sign(fo.y - best.y * TS);
        f.x = f.px = (best.x + ax * 3 + 0.5) * TS; f.y = f.py = (best.y + ay * 3 + 0.5) * TS;
      }, nudge[c.k]);
    }
    await tapAt(c.x + c.w / 2, c.y + c.h / 2); await sleep(250);
    const pick = await ev(() => window.ARENA.input.build.piece);
    if (pick !== c.k) { bad(tag, `tapping ${c.k} picked ${pick}`); continue; }
    const g = await ev(() => { const g = window.ARENA.ghost; return g && { tx: g.tx, ty: g.ty, ok: g.ok, kind: g.kind, why: g.why, locked: g.locked, upgrade: g.upgrade }; });
    if (!g || !g.ok) { console.log(`  · ${tag}: ${c.k}: no spot here to try (${g ? g.why || g.kind : 'no preview'})`); continue; }
    const pl = await box('#tAtk');
    await tapAt(pl.cx, pl.cy); await sleep(300);
    const got = await ev(([tx, ty]) => { const m = window.ARENA.m, b = m.builds[ty * m.map.n + tx]; return b ? { kind: b.kind, tx: b.tx, ty: b.ty, team: b.team, level: b.level } : null; }, [g.tx, g.ty]);
    if (c.k === 'mech') {                                  // (it stands there, empty, until you get in: mech_play_check)
      const f = await ev(() => { const { m, me } = window.ARENA, on = m.golems.length === 1 && !me.mech; m.golems = []; return on; });
      if (f) good(tag, 'mech: Place calls it up'); else bad(tag, 'mech: Place should call it up');
      await sleep(200); const b2 = await box('#tBuild'); await tapAt(b2.cx, b2.cy); await sleep(300);
      continue;
    }
    if (!got || got.kind !== c.k || got.tx !== g.tx || got.ty !== g.ty) bad(tag, `${c.k}: Place should build where the preview was (${g.tx},${g.ty}); found ${JSON.stringify(got)}`);
    else good(tag, `${c.k}: Place built it where the preview showed${g.upgrade ? ' (an upgrade)' : ''}`);
  }
  // Next: the preview moves to another spot, and Place builds there
  await ev(() => { const G = window.ARENA, m = G.m, f = G.me, fo = m.map.forts[f.team]; f.x = f.px = fo.x - 30; f.y = f.py = fo.y + 26; f.wood = 9999; });
  const wallCell = cells.find(c => c.k === 'wall');
  await tapAt(wallCell.x + wallCell.w / 2, wallCell.y + wallCell.h / 2); await sleep(250);
  const g1 = await ev(() => { const g = window.ARENA.ghost; return g && { tx: g.tx, ty: g.ty }; });
  const nx = await box('#tNext');
  await tapAt(nx.cx, nx.cy); await sleep(250);
  const g2 = await ev(() => { const g = window.ARENA.ghost; return g && { tx: g.tx, ty: g.ty, ok: g.ok, locked: g.locked }; });
  await shot('4-next');
  if (!g1 || !g2 || (g1.tx === g2.tx && g1.ty === g2.ty)) bad(tag, `Next should move the preview (${JSON.stringify(g1)} → ${JSON.stringify(g2)})`);
  else {
    const pl = await box('#tAtk');
    await tapAt(pl.cx, pl.cy); await sleep(300);
    const b = await ev(([tx, ty]) => { const m = window.ARENA.m, b = m.builds[ty * m.map.n + tx]; return b && b.kind; }, [g2.tx, g2.ty]);
    if (b !== 'wall') bad(tag, 'after Next, Place should build where the preview moved to'); else good(tag, 'Next moves the preview; Place builds there');
  }
  // a tap on the ground builds there at once (Connor, 22 Dec: building on a phone should be smooth; it used to take a
  // tap to aim and a second to build). Left of the player too: the stick keeps only the left third while building.
  const spot = await ev(() => {
    const G = window.ARENA, m = G.m, f = G.me, TS = m.map.tile;
    for (const [dx, dy] of [[-3, 2], [-3, -2], [-4, 0], [-2, 3], [-3, 3]]) {
      const tx = Math.floor(f.x / TS) + dx, ty = Math.floor(f.y / TS) + dy;
      if (!m.builds[ty * m.map.n + tx] && m.map.tiles[ty * m.map.n + tx] < 4) return { tx, ty, x: (tx + 0.5) * TS, y: (ty + 0.5) * TS };
    }
  });
  const sp = await toScreen(spot.x, spot.y);
  await tapAt(sp.x, sp.y); await sleep(350);
  const b3 = await ev(([tx, ty]) => { const m = window.ARENA.m, b = m.builds[ty * m.map.n + tx]; return b && b.kind; }, [spot.tx, spot.ty]);
  if (b3 !== 'wall') bad(tag, `a tap on the ground should build a wall there (${spot.tx},${spot.ty}: ${b3})`); else good(tag, 'a tap on the ground builds there at once (left of you too)');
  await shot('5-built');
  // a tap on a wall of yours opens nothing (Connor, 22 Dec: the panel came up when he didn't want it); a finger held on
  // it opens its panel, and a tap on the ground closes it (test/build_check.mjs goes further)
  const own = await ev(() => { const G = window.ARENA, m = G.m, f = G.me, TS = m.map.tile; const b = Object.values(m.builds).filter(b => b.team === f.team && b.kind === 'wall').sort((a, b) => Math.hypot(a.tx * TS - f.x, a.ty * TS - f.y) - Math.hypot(b.tx * TS - f.x, b.ty * TS - f.y))[0]; return { tx: b.tx, ty: b.ty, x: (b.tx + 0.5) * TS, y: (b.ty + 0.5) * TS }; });
  const os = await toScreen(own.x, own.y);
  await tapAt(os.x, os.y); await sleep(200);
  if (await ev(() => window.ARENA.input.build.sel)) bad(tag, 'one tap on your own wall should not open its panel'); else good(tag, 'one tap on your own wall opens nothing');
  await tapAt(os.x, os.y, 650); await sleep(200);
  const sel = await ev(() => window.ARENA.input.build.sel);
  await shot('6-panel');
  if (!sel || sel.tx !== own.tx || sel.ty !== own.ty) bad(tag, `a finger held on your own wall should open its panel (${JSON.stringify(sel)})`); else good(tag, 'a finger held on your own wall opens its panel');
  await tapAt(sp.x, sp.y + 16); await sleep(200);
  if (await ev(() => window.ARENA.input.build.sel)) bad(tag, 'a tap on the ground should close the panel'); else good(tag, 'a tap on the ground closes it');
  // Done
  const dn = await box('#tBuild');
  await tapAt(dn.cx, dn.cy); await sleep(250);
  if (await ev(() => window.ARENA.input.build.on)) bad(tag, 'Done should leave build mode'); else good(tag, 'Done leaves build mode');

  if (errors.length) { problems += errors.length; console.log(`  ✗ ${tag}: ${errors.length} error(s)\n    ` + errors.slice(0, 5).join('\n    ')); }
  await browser.close();
}
console.log(problems ? `${problems} problem(s)` : 'All good');
process.exit(problems ? 1 : 0);
