// Facing one way while walking another ("i want that to be less clunky": Connor, 23 Dec): speed comes and goes smoothly, the body
// comes round to the aim instead of jumping, the legs step the way you walk (backwards when you back away), also in the
// middle of a swing, and on a phone a run is face first while a walk keeps facing them.   node test/walk_check.mjs   (about 15 s)
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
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
    window.LOOK = () => { const s = G.fx.pose.get(me.id), P = s.pose; return { oct: s.oct, loct: s.loct, back: !!s.back, how: P.how, step: P.step, frame: P.frame, aim: me.aim }; };
  }); await W(150); return p;
};
{ const p = await open({ viewport: { width: 1000, height: 600 } }), KEYS = [['KeyD'], ['KeyD', 'KeyS'], ['KeyS'], ['KeyS', 'KeyA'], ['KeyA'], ['KeyA', 'KeyW'], ['KeyW'], ['KeyW', 'KeyD']];
  const aimAt = async i => { const c = await p.evaluate(() => { const G = window.ARENA, w = document.querySelector('canvas').getBoundingClientRect(); return [w.width / 2, w.height / 2]; }); await p.mouse.move(c[0] + Math.cos(i * Math.PI / 4) * 200, c[1] + Math.sin(i * Math.PI / 4) * 200); await p.waitForTimeout(40); };   // (the page gets a moved mouse or finger with its next real frame)
  let wrong = [], still = 0;
  for (let go = 0; go < 8; go++) for (const face of [0, 2, 4, 6].map(k => (go + k) % 8)) {
    await aimAt(face); await p.evaluate(() => window.HOME()); for (const k of KEYS[go]) await p.keyboard.down(k);
    const L = await p.evaluate(() => { window.STEP(24); return window.STEP(16, window.LOOK); }); for (const k of KEYS[go]) await p.keyboard.up(k);
    const l = L[15], off = (go - face + 8) % 8, back = off === 4, want = back ? (go + 4) % 8 : go;
    if (Math.abs(((l.oct - face + 12) % 8) - 4) > 1 || l.loct !== want || l.back !== back) wrong.push(`walking ${go}, facing ${face}: shows ${l.oct}, legs ${l.loct}${l.back ? ' back' : ''}`);
    if (new Set(L.map(v => v.step)).size < 2) still++;
  }
  check(!wrong.length && !still, `32 ways of walking one way and facing another: the body faces the aim, the legs step the way you go${wrong.length ? ': ' + wrong.slice(0, +process.argv[2] || 3).join('; ') : ''}${still ? `, ${still} with frozen legs` : ''}`);
  await aimAt(0); await p.evaluate(() => { window.HOME(); window.STEP(40); }); await aimAt(4);
  const T = await p.evaluate(() => window.STEP(20, window.LOOK)), jumps = T.slice(1).map((v, i) => Math.abs(((v.oct - T[i].oct + 12) % 8) - 4)), done = T.findIndex(v => v.oct === 4);
  check(Math.max(...jumps) <= 2 && new Set(T.map(v => v.oct)).size >= 4 && done >= 3 && done <= 12, `right about: the body comes round past ${new Set(T.map(v => v.oct)).size - 2} views in ${(done / 60).toFixed(2)} s`);
  check(Math.abs(Math.abs(T[2].aim) - Math.PI) < 0.3, 'while the aim itself is there at once');
  await p.evaluate(() => window.HOME()); await p.keyboard.down('KeyS'); await p.evaluate(() => window.STEP(20)); await p.mouse.down();
  const Sw = await p.evaluate(() => window.STEP(40, window.LOOK)); await p.mouse.up(); await p.keyboard.up('KeyS');
  const mid = Sw.filter(v => ['wind', 'hit', 'hit2'].includes(v.frame)); check(mid.length > 10 && mid.every(v => v.how >= 0) && new Set(mid.map(v => v.step)).size >= 3, 'the legs keep walking through a swing');
  await p.close(); }
{ const p = await open({ ...devices['Pixel 7 landscape'] }), c = await p.context().newCDPSession(p), touch = (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 250 }] }).then(() => p.waitForTimeout(60));
  const near = () => p.evaluate(() => { const G = window.ARENA, me = G.me, g = G.m.fighters.find(f => f.team !== me.team); window.HOME(); window.STEP(1); Object.assign(g, { alive: true, hp: 100, act: null, shieldT: 0 }); const L = window.STEP(24, () => { g.x = g.px = me.x - 50; g.y = g.py = me.y; g.act = null; g.cd = 9; g.revealT = 1e9; return window.LOOK(); }); return { ...L[23], sprint: me.sprinting }; });
  await touch('touchStart', 150); await touch('touchMove', 178); const w = await near(); await touch('touchMove', 225); const r = await near(); await touch('touchEnd');
  check(Math.abs(w.aim) > 2.6 && w.back && !w.sprint, 'a phone: walking away from someone close, you keep facing them, stepping back');
  check(Math.abs(r.aim) < 0.4 && !r.back && r.sprint, 'and running away, you face where you run'); }
await b.close();
console.log(bad ? bad + ' problem(s)' : 'Walking and facing work'); process.exit(bad ? 1 : 0);
