// Everything on a Chromebook: node test/chromebook_check.mjs. 1366x768, keys and a trackpad, and a screen that can be touched. Every key does its
// job, and going between fingers, keys and pad doesn't lose anything.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
let bad = 0; const ok = (v, what) => { console.log(v ? 'ok  ' : 'FAIL', what); if (!v) bad++; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1366, height: 681 }, hasTouch: true })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
await p.addInitScript(() => localStorage.setItem('arena.guide', 'done')); await p.goto('file://' + new URL('../public/index.html', import.meta.url).pathname); await sleep(700);
for (let i = 0; i < 4 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 700 }).catch(() => {}); await sleep(400); }
await p.touchscreen.tap(...await p.evaluate(() => { const r = document.querySelector('#playBtn').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));   // Play, with a finger
await p.waitForFunction(() => window.ARENA.state === 'play', null, { timeout: 30000 });
await p.evaluate(() => {                                    // an empty field, you in the middle, one enemy to the right
  const G = window.ARENA, m = G.m, me = G.me, t = 16, n = m.map.n; m.phase = 'live'; m.countdown = 0; m.liveT = m.time;
  const f = m.map.forts[me.team]; window.foe = m.fighters.find(q => q.team !== me.team); window.home = [f.tx * t + 8, f.ty * t + 76];
  window.reset = (dx = 26, dy = 0) => { me.x = me.px = window.home[0]; me.y = me.py = window.home[1]; me.act = null; me.cd = 0; me.swapCd = 0; me.rollCd = 0; me.rollT = 0; me.stamina = 100; me.hp = 60; me.alive = true; window.at = [dx, dy]; };
  window.reset(); setInterval(() => { me.shieldT = 0; me.hp = Math.max(me.hp, 40); for (const q of m.fighters) if (q !== me) { q.shieldT = 0; q.act = null; q.alive = true; q.hp = q.maxHp; const on = q === window.foe && window.at; q.x = q.px = on ? me.x + window.at[0] : 20; q.y = q.py = on ? me.y + window.at[1] : 20; } }, 8);
  me.weapons = [{ w: 'sword', r: 0 }, { w: 'bow', r: 0 }]; me.items = { herb: 2, elixir: 1, fire: 2 }; me.coins = 200; me.wood = 200; me.stone = 200;
});
const G = f => p.evaluate(f), mode = () => G(() => window.ARENA.input.mode), key = async (k, ms = 90) => { await p.keyboard.down(k); await sleep(ms); await p.keyboard.up(k); await sleep(120); };
const cv = await G(() => { const G = window.ARENA, s = G.toScreen(G.me.x, G.me.y - 6); return Array.isArray(s) ? s : [s.x, s.y]; }), at = (dx, dy) => p.mouse.move(cv[0] + dx, cv[1] + dy, { steps: 6 });
const slide = async n => { const c = await p.context().newCDPSession(p); for (let i = 0; i < n; i++) { await c.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 600, y: 300, deltaX: 0, deltaY: 12 }); await sleep(12); } await sleep(400); };
// keys alone
await key('KeyD', 60); ok(await mode() === 'keys', 'a key after a tap on the screen: keys (and the thumb buttons go)');
for (const [k, ax, s] of [['KeyW', 'y', -1], ['KeyS', 'y', 1], ['KeyA', 'x', -1], ['KeyD', 'x', 1], ['ArrowUp', 'y', -1], ['ArrowDown', 'y', 1], ['ArrowLeft', 'x', -1], ['ArrowRight', 'x', 1]]) { await G(() => { window.reset(); window.at = null; }); const a = await G(() => [window.ARENA.me.x, window.ARENA.me.y]); await key(k, 220); const z = await G(() => [window.ARENA.me.x, window.ARENA.me.y]), d = (ax === 'x' ? z[0] - a[0] : z[1] - a[1]) * s; if (d < 6) ok(false, k + ' should move you: ' + d); }
ok(true, 'W A S D and the arrows');
await G(() => { window.reset(); window.at = null; }); await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyA'); await sleep(250); ok(await G(() => window.ARENA.me.sprinting), 'Shift sprints'); await p.keyboard.up('KeyA'); await p.keyboard.up('ShiftLeft');
const rolled = () => p.waitForFunction(() => window.ARENA.me.rollT > 0 || window.ARENA.me.rollCd > 0, null, { timeout: 400, polling: 'raf' }).then(() => true, () => false);   // (never lost, but on a busy machine a frame alone can take 60 ms)
for (const k of ['Space', 'KeyK']) { await G(() => window.reset()); await p.keyboard.down(k); ok(await rolled(), k + ' rolls'); await p.keyboard.up(k); await sleep(500); }
const swing = async (what, f, dx, dy, want) => { await G(() => { window.ARENA.me.slot = 0; window.foe.dmgTaken = 0; }); await p.evaluate(a => window.reset(...a), [dx, dy]); await sleep(60); await f(); await sleep(450); const d = await G(() => window.foe.dmgTaken); ok(want ? d > 0 : !d, `${what} (${d} damage)`); };
await G(() => { window.ARENA.me.aim = Math.PI; }); await swing('J swings the way you face: somebody there is hit', () => key('KeyJ'), -24, 0, true); await swing('somebody behind you is not', () => key('KeyJ'), 24, 0, false);
ok(await G(() => !window.ARENA.input.aimInfo.target), 'and nobody is marked');
await p.mouse.move(700, 300); await sleep(300); await G(() => { window.ARENA.input.mouse.t = -99; }); await key('KeyJ'); for (let i = 0; i < 5; i++) { await p.mouse.move(700 + i * 3, 300 + i); await sleep(20); } ok(await mode() === 'keys', 'a palm brushing the pad doesn’t take over');
await G(() => { window.ARENA.me.slot = 0; window.at = null; }); for (const [k, slot] of [['KeyQ', 1], ['KeyL', 0], ['Digit2', 1], ['Digit1', 0]]) { await sleep(350); await key(k); await sleep(250); const s = await G(() => window.ARENA.me.slot); if (s !== slot) ok(false, k + ' should swap: ' + s); } ok(true, 'Q, L, 1 and 2 swap');
await sleep(400); await slide(25); ok(await G(() => window.ARENA.me.slot) === 1, 'two fingers sliding: one swap, not 25'); await slide(25); ok(await G(() => window.ARENA.me.slot) === 0, 'and the next slide swaps back');
await G(() => { window.reset(); window.at = null; window.ARENA.me.hp = 50; }); await p.keyboard.press('KeyH'); await sleep(200); ok(await G(() => !!(window.ARENA.me.act && window.ARENA.me.act.type === 'use')), 'H heals'); await G(() => window.reset());
const nFire = await G(() => window.ARENA.me.items.fire); await G(() => { window.reset(90, 0); }); await sleep(300); await key('KeyG'); await sleep(250); ok(await G(() => window.ARENA.me.items.fire) === nFire - 1, 'G throws a firebomb');
await G(() => { window.reset(0, 80); window.ARENA.me.spell = 'fireball'; window.foe.dmgTaken = 0; }); await sleep(400); await key('KeyR'); await sleep(1100); const fb = await G(() => [window.ARENA.me.spell, window.foe.dmgTaken, window.foe.x - window.ARENA.me.x, window.ARENA.me.aim, window.ARENA.m.projectiles.length]); ok(!fb[0] && fb[1] > 0, `(${fb}) R casts, and a Fireball finds them without pointing`);
const was = await G(() => window.ARENA.me.coins); await G(() => { window.reset(); window.at = null; window.ARENA.me.coins = 200; }); await key('KeyT'); await sleep(150); ok(await G(() => window.ARENA.me.coins) < 200, 'T calls a shipment');
await key('KeyB'); ok(await G(() => window.ARENA.input.build.on), 'B builds'); const nb = await G(() => Object.values(window.ARENA.m.builds).length); await key('Digit1'); await sleep(200); await key('Digit1'); await sleep(200); ok(await G(() => Object.values(window.ARENA.m.builds).length) > nb, 'and a number puts a piece down, no pointing');
await key('Digit4'); const p4 = await G(() => window.ARENA.input.build.piece); await key('Minus'); ok(p4 !== await G(() => window.ARENA.input.build.piece), 'every piece has a key, up to -'); await key('Escape'); ok(!(await G(() => window.ARENA.input.build.on)), 'Esc stops building');
await p.keyboard.down('Tab'); await sleep(300); ok(await p.isVisible('#board'), 'Tab shows the scoreboard'); await p.keyboard.up('Tab'); await sleep(100);
await key('Enter'); await sleep(200); ok(await G(() => document.activeElement && document.activeElement.tagName === 'INPUT'), 'Enter opens chat'); await key('Escape'); await sleep(200);
await key('KeyP'); ok(await p.isVisible('#pause'), 'P pauses (Esc leaves full screen first on a Chromebook)'); await key('KeyP'); await sleep(200);
// the trackpad
await at(150, 0); ok(await mode() === 'mouse', 'moving on the pad takes over from the keys'); await sleep(700);
const click = async () => { await p.mouse.down(); await sleep(90); await p.mouse.up(); };
await swing('a click hits whoever you point at', click, 24, 0, true); await swing('and nobody the other way', click, -24, 0, false); await swing('J goes where the pad points too', () => key('KeyJ'), 24, 0, true); await swing('and nobody the other way', () => key('KeyJ'), -24, 0, false);
ok(await mode() === 'mouse' && await G(() => !window.ARENA.input.aimInfo.target), 'nobody is marked');
await G(() => window.reset()); await p.mouse.down({ button: 'right' }); ok(await rolled(), 'two fingers tapped (right click) rolls'); await p.mouse.up({ button: 'right' }); await sleep(400);
// a finger on the screen, then the pad again, then keys
await p.touchscreen.tap(300, 350); await sleep(200); ok(await mode() === 'touch' && await p.isVisible('#touch'), 'a finger brings the thumb buttons'); await at(-140, 70); await sleep(200); ok(await mode() === 'mouse' && !(await p.isVisible('#touch')), 'the pad takes them away again');
await p.touchscreen.tap(300, 350); await sleep(150); await key('KeyJ'); ok(await mode() === 'mouse', 'and so does J, going where the pad points'); await p.touchscreen.tap(300, 350); await sleep(150); await G(() => { window.ARENA.input.mouse.t = -99; }); await key('KeyJ'); ok(await mode() === 'keys', 'or to keys alone, the pad left alone for a while');
await p.screenshot({ path: 'test/shots/chromebook.png' });
ok(!errs.length, 'no errors ' + errs.join(' | ')); await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
