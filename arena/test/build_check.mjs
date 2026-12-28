// Building: a piece's panel (upgrade, take down) opens only when asked for, never while you're building.
//   phone   a tap on the ground builds right there; a drag draws a line of walls (shown as you drag, built when you let
//           go); a tap on one of your walls builds nothing and opens nothing; Place opens nothing; a finger held still on
//           it opens its panel (a ring fills first), and letting go then builds nothing; a tap elsewhere closes it
//   laptop  a click on one of your walls doesn't open it; a right-click does (and again closes it); a right-click on
//           open ground stops building; a line dragged from one of your walls carries on from it, no complaint
//
//   node build.mjs && node test/build_check.mjs

import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const PAGE = pathToFileURL(join(HERE, '..', 'public', 'index.html')).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let problems = 0;
const check = (ok, tag, what) => { if (ok) console.log(`  ✓ ${tag}: ${what}`); else { problems++; console.log(`  ✗ ${tag}: ${what}`); } };

async function start(opts, touch) {
  const browser = await chromium.launch(), ctx = await browser.newContext(opts), page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(PAGE); await sleep(1200);
  for (let i = 0; i < 2 && (await page.isVisible('#startScreen')); i++) { if (touch) await page.tap('#startScreen'); else await page.click('#startScreen'); await sleep(900); }
  if (touch) await page.tap('#playBtn'); else await page.click('#playBtn');
  await sleep(1200);
  if (touch) await page.touchscreen.tap(300, 200);
  await sleep(5600);
  // nobody else moves; at home with plenty of wood; a wall of yours just east, built by the rules
  const wall = await page.evaluate(() => {
    const G = window.ARENA, m = G.m, f = G.me, TS = m.map.tile, fo = m.map.forts[f.team];
    for (const g of m.fighters) if (g !== f) g.ctrl = 'off';
    f.hp = f.maxHp = 99999; f.wood = f.stone = 9999;
    // (clear ground from where you stand to six tiles east, nothing built and nobody on it: every match has its own map, and a rock there isn't a fault)
    for (const g of m.fighters) if (g !== f) { g.x = g.px = 24; g.y = g.py = 24; }
    const n = m.map.n, clear = (x, y) => { const v = m.map.tiles[y * n + x]; return (v === 0 || v === m.map.tiles[Math.floor((fo.y + 36) / TS) * n + Math.floor((fo.x + 40) / TS)] && v < 4) && !m.builds[y * n + x] && !m.chests.some(c => Math.abs(c.x / TS - x - 0.5) < 1.5 && Math.abs(c.y / TS - y - 0.5) < 1.5); };
    let at = null; for (let r = 0; r < 9 && !at; r++) for (let j = -r; j <= r && !at; j++) for (let i = -r; i <= r && !at; i++) { const x = Math.floor((fo.x + 40) / TS) + i, y = Math.floor((fo.y + 36) / TS) + j; let ok = Math.hypot(x - fo.x / TS, y - fo.y / TS) > 2; for (let k = -1; k <= 6 && ok; k++) for (let q = -1; q <= 1 && ok; q++) ok = clear(x + k, y + q); if (ok) at = [x, y]; }
    const [tx, ty] = at || [Math.floor((fo.x + 40) / TS), Math.floor((fo.y + 36) / TS)]; f.x = f.px = (tx + 0.5) * TS; f.y = f.py = (ty + 0.5) * TS;
    return { tx: tx + 3, ty };
  });
  return { browser, page, errors, wall };
}
const panelOpen = page => page.evaluate(() => !document.getElementById('pieceMenu').hidden && !!window.ARENA.input.build.sel);
const screenOf = (page, tx, ty) => page.evaluate(([tx, ty]) => window.ARENA.toScreen((tx + 0.5) * 16, (ty + 0.5) * 16), [tx, ty]);
// where a tile is on the screen once the camera has come to rest (it follows the mouse too, and takes longer on a busy computer: a click meant for one tile landed on the next)
const steady = async (page, tx, ty) => { let a = await screenOf(page, tx, ty); for (let i = 0, still = 0; i < 40 && still < 3; i++) { await page.mouse.move(a.x, a.y); await sleep(80); const b = await screenOf(page, tx, ty); still = Math.hypot(b.x - a.x, b.y - a.y) < 1 ? still + 1 : 0; a = b; } return a; };
const builtAt = (page, tx, ty) => page.evaluate(([tx, ty]) => { const m = window.ARENA.m, b = m.builds[ty * m.map.n + tx]; return b ? b.kind : null; }, [tx, ty]);

// ---------------- phone ----------------
{
  const tag = 'phone';
  console.log('Pixel 7, held sideways');
  const { browser, page, errors, wall } = await start({ ...devices['Pixel 7 landscape'] }, true);
  const cdp = await page.context().newCDPSession(page);
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const tap = async (x, y) => { await touch('touchStart', x, y); await sleep(60); await touch('touchEnd'); await sleep(250); };
  const box = async sel => { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const count = () => page.evaluate(() => Object.values(window.ARENA.m.builds).filter(b => b.team === window.ARENA.me.team && (b.kind === 'wall' || b.kind === 'stone')).length);
  let b = await box('#tBuild'); await tap(b.x, b.y);
  // one tap on the ground: a wall, right there
  let s = await screenOf(page, wall.tx, wall.ty); await tap(s.x, s.y); await sleep(150);
  check(await builtAt(page, wall.tx, wall.ty) === 'wall', tag, 'one tap on the ground builds a wall right there');
  // a tap on it: nothing more, no panel
  let n0 = await count();
  s = await screenOf(page, wall.tx, wall.ty); await tap(s.x, s.y); await sleep(150);
  check(!(await panelOpen(page)) && (await count()) === n0, tag, 'a tap on one of your walls: no panel, nothing built');
  // Place: builds on the gold corners, no panel
  b = await box('#tAtk'); await tap(b.x, b.y); await sleep(200);
  check(!(await panelOpen(page)), tag, 'Place: no panel');
  // a finger held still on your wall: the ring, then the panel; letting go builds nothing
  n0 = await count();
  s = await screenOf(page, wall.tx, wall.ty);
  await touch('touchStart', s.x, s.y); await sleep(200);
  const ring = await page.isVisible('#holdRing');
  await sleep(450);
  const open = await panelOpen(page);
  await touch('touchEnd'); await sleep(250);
  check(ring, tag, 'holding a finger on your wall shows the ring');
  check(open && await panelOpen(page), tag, 'held a moment: its panel opens (and stays when you let go)');
  check((await count()) === n0, tag, 'letting go after the panel opened builds nothing');
  // a tap on open ground closes the panel (and builds there)
  const g = await screenOf(page, wall.tx, wall.ty + 3);
  await tap(g.x, g.y); await sleep(150);
  check(!(await panelOpen(page)), tag, 'a tap elsewhere closes the panel');
  // a finger held on open ground: no ring, no panel
  const g2 = await screenOf(page, wall.tx - 2, wall.ty + 3);
  await touch('touchStart', g2.x, g2.y); await sleep(700); const ring2 = await page.isVisible('#holdRing'); await touch('touchEnd'); await sleep(200);
  check(!ring2 && !(await panelOpen(page)), tag, 'a finger held on open ground: no ring, no panel');
  // a drag draws a line: shown while dragging, built when you let go
  const a = await screenOf(page, wall.tx - 3, wall.ty - 2), z = await screenOf(page, wall.tx + 1, wall.ty - 2);
  await touch('touchStart', a.x, a.y);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', a.x + ((z.x - a.x) * i) / 8, a.y); await sleep(40); }
  await sleep(150);
  const shown = await page.evaluate(() => { const g = window.ARENA.ghost; return g && g.line ? g.line.length : 0; });
  const before = await count();
  await touch('touchEnd'); await sleep(700);
  const built = [];
  for (let x = wall.tx - 3; x <= wall.tx + 1; x++) built.push(await builtAt(page, x, wall.ty - 2));
  check(shown >= 4, tag, `while dragging, the line shows (${shown} spots)`);
  check(built.filter(k => k === 'wall').length >= 4 && (await count()) - before >= 4, tag, `letting go builds the line (${built.map(k => k ? 'W' : '.').join('')})`);
  // a line drawn from one of your walls carries on from it
  const c0 = await screenOf(page, wall.tx, wall.ty), c1 = await screenOf(page, wall.tx + 2, wall.ty);
  await touch('touchStart', c0.x, c0.y);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', c0.x + ((c1.x - c0.x) * i) / 6, c0.y); await sleep(40); }
  await touch('touchEnd'); await sleep(600);
  check(await builtAt(page, wall.tx + 1, wall.ty) === 'wall' && await builtAt(page, wall.tx + 2, wall.ty) === 'wall' && !(await panelOpen(page)), tag, 'a line drawn from your wall carries on from it (no panel)');
  if (errors.length) { problems += errors.length; console.log('  ✗ errors:\n    ' + errors.slice(0, 5).join('\n    ')); }
  await browser.close();
}

// ---------------- laptop ----------------
{
  const tag = 'laptop';
  console.log('Laptop, mouse');
  const { browser, page, errors, wall } = await start({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, false);
  await page.keyboard.press('KeyB'); await sleep(250);
  let s = await steady(page, wall.tx, wall.ty);
  await page.mouse.move(s.x, s.y); await sleep(150); await page.mouse.click(s.x, s.y); await sleep(250);
  check(await builtAt(page, wall.tx, wall.ty) === 'wall', tag, 'a click builds a wall');
  await page.mouse.move(s.x + 1, s.y); await sleep(150);
  await page.mouse.click(s.x + 1, s.y); await sleep(250);
  check(!(await panelOpen(page)), tag, 'a click on one of your walls: no panel');
  await page.mouse.click(s.x, s.y, { button: 'right' }); await sleep(250);
  check(await panelOpen(page), tag, 'a right-click on it opens its panel');
  await page.mouse.click(s.x, s.y, { button: 'right' }); await sleep(250);
  check(!(await panelOpen(page)), tag, 'a right-click again closes it');
  // a line dragged from your wall, three tiles further east: built, and no "Already built"
  const toasts = [];
  await page.exposeFunction('_toast', t => toasts.push(t));
  await page.evaluate(() => { const T = document.getElementById('toasts'); new MutationObserver(() => { for (const d of T.children) window._toast(d.textContent); }).observe(T, { childList: true }); });
  const e = await screenOf(page, wall.tx + 2, wall.ty);   // (two more: the build reach is about 6 tiles)
  await page.mouse.move(s.x, s.y); await page.mouse.down(); await sleep(120);
  for (let i = 1; i <= 6; i++) { await page.mouse.move(s.x + ((e.x - s.x) * i) / 6, s.y); await sleep(60); }
  await sleep(300); await page.mouse.up(); await sleep(300);
  const line = [];
  for (let i = 1; i <= 2; i++) line.push(await builtAt(page, wall.tx + i, wall.ty));
  check(line.every(k => k === 'wall'), tag, `a line dragged from your wall carries on from it (${line.join(', ')})`);
  check(!toasts.some(t => /already/i.test(t)), tag, 'no "Already built" on the way');
  check(!(await panelOpen(page)), tag, 'and no panel');
  // a right-click on open ground stops building
  const g = await screenOf(page, wall.tx, wall.ty - 3);   // (above: the build bar covers the bottom of the screen)
  await page.mouse.click(g.x, g.y, { button: 'right' }); await sleep(250);
  check(!(await page.evaluate(() => window.ARENA.input.build.on)), tag, 'a right-click on open ground stops building');
  if (errors.length) { problems += errors.length; console.log('  ✗ errors:\n    ' + errors.slice(0, 5).join('\n    ')); }
  await browser.close();
}
console.log(problems ? `${problems} problem(s)` : 'All good');
process.exit(problems ? 1 : 0);
