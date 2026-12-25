// Facing one way while walking another ("i want that to be less clunky": Connor, 23 Dec): speed comes and goes smoothly, the body
// comes round to the aim instead of jumping, the legs keep square to the body (ahead they walk, back they walk in reverse,
// sideways they sidestep: "the walking animation looks kinda odd when strifing", 24 Dec), also in the middle of a swing, and on a
// phone a run is face first while a walk keeps facing them. And no weapon has holes in it at any angle.   node test/walk_check.mjs   (about 15 s)
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { bundle } from '../build.mjs';
import { writeFileSync, rmSync } from 'node:fs';
const HERE = join(dirname(fileURLToPath(import.meta.url)), '..'), { chromium, devices } = createRequire(import.meta.url)('playwright');
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };

// ---- the rules ----
{ const cfg = makeConfig({}), m = createMatch({ seed: 7, cfg }), f = m.fighters[0], top = cfg.fighter.speed; m.phase = 'live'; for (const g of m.fighters) if (g !== f) { g.alive = false; g.respawnT = 1e9; } m.map.solid && m.map.solid.fill(0);
  const fo = m.map.forts[f.team]; f.x = fo.x; f.y = fo.y + 40; f.vx = f.vy = 0;
  const run = (n, I) => { const v = []; for (let i = 0; i < n; i++) { const x = f.x; stepMatch(m, { [f.id]: { aim: 0, ...I } }); v.push((f.x - x) * 60); } return v; };
  run(10, {}); const up = run(30, { mx: 1 }), back = run(30, { mx: -1 }), x = f.x, stop = run(30, {}), t90 = up.findIndex(v => v > top * 0.9) / 60;
  check(t90 > 0.03 && t90 < 0.12 && Math.abs(up[29] - top) < 1, `up to speed in ${t90.toFixed(2)} s, then the full ${top} px a second`);
  check(back.findIndex(v => v < 0) < 5 && back.findIndex(v => v < -top * 0.9) / 60 < 0.15 && Math.max(...back.slice(1).map((v, i) => Math.abs(v - back[i]))) < top, 'turned right about: through a stop, in no more than 0.15 s');
  check(Math.abs(f.x - x) < 5 && stop[29] === 0, `let go: stopped within ${Math.abs(f.x - x).toFixed(1)} px`); }

// ---- what you see: the page on a clock that's stepped by hand ----
const b = await chromium.launch();
const open = async opt => {
  const p = await (await b.newContext(opt)).newPage(), W = ms => p.waitForTimeout(ms); p.on('pageerror', e => { check(false, 'no errors: ' + e.message); });
  await p.addInitScript(() => localStorage.setItem('arena.guide', 'done')); await p.goto('file://' + join(HERE, 'public/index.html')); await W(800);
  for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { if (opt.hasTouch) await p.tap('#startScreen'); else await p.keyboard.press('Space'); await W(700); }
  await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play'); await W(300);
  await p.evaluate(() => {
    const q = []; let now = performance.now(); window.requestAnimationFrame = f => { q.push(f); return q.length; }; performance.now = () => now;
    window.STEP = (n, look) => { const out = []; for (let i = 0; i < n; i++) { now += 1000 / 60; for (const f of q.splice(0)) f(now); if (look) out.push(look()); } return out; };
    const G = window.ARENA, m = G.m, me = G.me, fo = m.map.forts[me.team]; m.phase = 'live'; m.countdown = 0; m.time = 500; m.liveT = 300; for (const f of m.fighters) if (f !== me) { f.alive = false; f.respawnT = 1e9; }
    window.HOME = () => { me.x = me.px = fo.x + 20; me.y = me.py = fo.y + 112; me.hp = 125; me.stamina = 100; }; window.HOME(); me.weapons[0] = { w: 'sword', r: 0 }; me.slot = 0;
    window.LOOK = () => { const s = G.fx.pose.get(me.id), P = s.pose; return { oct: s.oct, way: s.way, back: s.way === 2, how: P.how, step: P.step, frame: P.frame, aim: me.aim }; };
  }); await W(150); return p;
};
{ const p = await open({ viewport: { width: 1000, height: 600 } }), KEYS = [['KeyD'], ['KeyD', 'KeyS'], ['KeyS'], ['KeyS', 'KeyA'], ['KeyA'], ['KeyA', 'KeyW'], ['KeyW'], ['KeyW', 'KeyD']];
  const aimAt = async i => { const c = await p.evaluate(() => { const G = window.ARENA, w = document.querySelector('canvas').getBoundingClientRect(); return [w.width / 2, w.height / 2]; }); await p.mouse.move(c[0] + Math.cos(i * Math.PI / 4) * 200, c[1] + Math.sin(i * Math.PI / 4) * 200); await p.waitForTimeout(40); };   // (the page gets a moved mouse or finger with its next real frame)
  // For each way to face: the way to walk that plays its sidestep forwards (facing east: toward you; facing you: to the right...).
  const wrong = [], FWD = { 0: 2, 1: 7, 2: 0, 3: 5, 4: 2, 5: 7, 6: 0, 7: 5 };
  for (let face = 0; face < 8; face++) { await aimAt(face); await p.mouse.down(); await p.mouse.up(); await p.evaluate(() => { window.HOME(); window.STEP(60); }); for (let go = 0; go < 8; go++) {
    await p.evaluate(() => window.HOME()); for (const k of KEYS[go]) await p.keyboard.down(k);
    const L = await p.evaluate(() => { window.STEP(14); return window.STEP(16, window.LOOK); }); for (const k of KEYS[go]) await p.keyboard.up(k);
    const l = L[15], rel = Math.min((go - face + 8) % 8, (face - go + 8) % 8), way = rel < 2 ? 0 : rel === 2 ? 1 : 2, n = way === 1 ? 6 : 4;
    let up = 0, down = 0; for (let i = 1; i < 16; i++) { const d = (L[i].step - L[i - 1].step + n) % n; if (d === 1) up++; else if (d === n - 1) down++; else if (d) up = down = 99; }
    const fwd = way === 0 || (way === 1 && FWD[face] === go);
    if (l.oct !== face || l.way !== way || (l.how >= 5) !== (way === 1) || (fwd ? up < 2 || down : down < 2 || up)) wrong.push(`walking ${go}, facing ${face}: shows ${l.oct}, way ${l.way}, steps ${l.how}, ${up} on ${down} back`);
  } }
  check(!wrong.length, `64 ways of walking one way and facing another: the body faces the aim; the legs walk, sidestep or walk backwards under it, the right foot first${wrong.length ? ': ' + wrong.length + ' wrong: ' + wrong.slice(0, +process.argv[2] || 3).join('; ') : ''}`);
  // The mouse held still for a quarter of a minute, then a step aside: you still face where it points. An attack key: keys alone.
  await aimAt(2); await p.mouse.down(); await p.mouse.up(); await p.evaluate(() => { for (let i = 0; i < 15; i++) { window.HOME(); window.STEP(60); } }); await p.keyboard.down('KeyD');
  const H = await p.evaluate(() => { window.STEP(20); return window.LOOK(); }); await p.keyboard.up('KeyD');
  check(H.oct === 2 && H.way === 1, 'the mouse held still for 15 s: a step aside is still a sidestep');
  await aimAt(0); await p.evaluate(() => { window.HOME(); window.STEP(40); }); await aimAt(4);
  const T = await p.evaluate(() => window.STEP(20, window.LOOK)), jumps = T.slice(1).map((v, i) => Math.abs(((v.oct - T[i].oct + 12) % 8) - 4)), done = T.findIndex(v => v.oct === 4);
  check(Math.max(...jumps) <= 2 && new Set(T.map(v => v.oct)).size >= 4 && done >= 3 && done <= 12, `right about: the body comes round past ${new Set(T.map(v => v.oct)).size - 2} views in ${(done / 60).toFixed(2)} s`);
  check(Math.abs(Math.abs(T[2].aim) - Math.PI) < 0.3, 'while the aim itself is there at once');
  // Someone who comes into view already walking, on foot for the first time: drawn, whatever way they go (a missing stride position stopped the page for a frame).
  const N = await p.evaluate(() => { const G = window.ARENA, me = G.me, g = G.m.fighters.find(f => f.team !== me.team), out = []; let err = 0; window.HOME(); Object.defineProperty(g, 'moving', { get: () => true, set() {}, configurable: true });
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; for (const [c, w] of [['mx', Math.cos(a)], ['my', Math.sin(a)]]) Object.defineProperty(g, c, { get: () => w, set() {}, configurable: true }); Object.assign(g, { alive: true, hp: 100, act: null, x: me.x + 30, y: me.y - 20, aim: 0 }); G.fx.pose.delete(g.id);
      try { window.STEP(1); } catch (e) { err++; } const P = (G.fx.pose.get(g.id) || {}).pose; out.push(!!P && Number.isFinite(P.step)); }
    for (const k of ['moving', 'mx', 'my']) Object.defineProperty(g, k, { value: 0, writable: true, enumerable: true, configurable: true }); g.alive = false; g.respawnT = 1e9; return { err, out }; });
  check(!N.err && N.out.every(Boolean), 'someone who comes into view already walking: drawn at once');
  await p.evaluate(() => window.HOME()); await p.keyboard.down('KeyS'); await p.evaluate(() => window.STEP(20)); await p.mouse.down();
  const Sw = await p.evaluate(() => window.STEP(40, window.LOOK)); await p.mouse.up(); await p.keyboard.up('KeyS');
  const mid = Sw.filter(v => ['wind', 'hit', 'hit2'].includes(v.frame)); check(mid.length > 10 && mid.every(v => v.how >= 0) && new Set(mid.map(v => v.step)).size >= 3, 'the legs keep walking through a swing');
  await p.close(); }
{ const p = await open({ ...devices['Pixel 7 landscape'] }), c = await p.context().newCDPSession(p), touch = (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 250 }] }).then(() => p.waitForTimeout(60));
  const near = () => p.evaluate(() => { const G = window.ARENA, me = G.me, g = G.m.fighters.find(f => f.team !== me.team); window.HOME(); window.STEP(1); Object.assign(g, { alive: true, hp: 100, act: null, shieldT: 0 }); const L = window.STEP(24, () => { g.x = g.px = me.x - 50; g.y = g.py = me.y; g.act = null; g.cd = 9; g.revealT = 1e9; return window.LOOK(); }); return { ...L[23], sprint: me.sprinting }; });
  await touch('touchStart', 150); await touch('touchMove', 178); const w = await near(); await touch('touchMove', 225); const r = await near(); await touch('touchEnd');
  check(Math.abs(w.aim) > 2.6 && w.back && !w.sprint, 'a phone: walking away from someone close, you keep facing them, stepping back');
  check(Math.abs(r.aim) < 0.4 && !r.back && r.sprint, 'and running away, you face where you run'); }
// ---- weapons: solid at every angle (the sword's blade was two lines that didn't quite meet: "random black lines runing in the middle") ----
{ const src = join(HERE, 'src/client/_weapons_test.js'); writeFileSync(src, "import { drawWeapon } from './render.js';\nwindow.DRAW = drawWeapon;\n"); let code; try { code = bundle(src); } finally { rmSync(src); }
  const p = await b.newPage(); p.on('pageerror', e => check(false, 'no errors: ' + e.message)); await p.goto('about:blank'); await p.addScriptTag({ content: code });
  const R = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d', { willReadFrequently: true }), out = {};
    for (const w of ['sword', 'spear', 'dagger', 'axe', 'mace', 'scythe']) { let holes = 0, off = 0; for (let k = 0; k < 144; k++) { const a = (k / 144) * Math.PI * 2; x.clearRect(0, 0, 48, 48); window.DRAW(x, w, 0, 24, 24, a, 0, 0); const d = x.getImageData(0, 0, 48, 48).data;
      const is = (X, Y, f) => f(d[(Y * 48 + X) * 4 + 3] ? d[(Y * 48 + X) * 4] + d[(Y * 48 + X) * 4 + 1] + d[(Y * 48 + X) * 4 + 2] : -1), dark = v => v < 200, metal = v => v > 600; let far = 0;
      for (let Y = 1; Y < 47; Y++) for (let X = 1; X < 47; X++) { if (is(X, Y, dark) && ((is(X - 1, Y, metal) && is(X + 1, Y, metal)) || (is(X, Y - 1, metal) && is(X, Y + 1, metal)))) holes++;
        if (!is(X, Y, v => v < 0)) far = Math.max(far, Math.abs((X - 24) * -Math.sin(a) + (Y - 24) * Math.cos(a))); }
      if (far > ({ axe: 9.5, mace: 7, scythe: 14 }[w] || 4)) off++; } out[w] = [holes, off]; } return out; });
  check(Object.values(R).every(([h]) => !h), `no holes in a blade at any of 144 angles (${Object.entries(R).map(([w, [h]]) => w + ' ' + h).join(', ')})`);
  check(Object.values(R).every(([, o]) => !o), `and each lies along the way it points${Object.values(R).some(([, o]) => o) ? ': ' + JSON.stringify(R) : ''}`); }
await b.close();
console.log(bad ? bad + ' problem(s)' : 'Walking and facing work'); process.exit(bad ? 1 : 0);
