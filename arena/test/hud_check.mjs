// Nothing on the match screen sits on anything else, with a full pack. On phones held sideways (Pixel 7, iPhone 13, a
// Galaxy S9+ (the narrowest, 658 wide), an iPhone SE (3rd gen) and a short Galaxy Z Flip), a touch tablet, and on a
// laptop, a Chromebook and a big monitor, the fighter
// gets everything (two named weapons, herbs, an elixir, firebombs, a spell scroll, armor, coins for a shipment) and
// the screen is measured in each situation:
//   items     just playing, everything in the pack (and a pile of coins: 5 digits; wood and stone at their cap)
//   chest     standing at a chest (the Open button or prompt)
//   armory    at your armory (Take and Upgrade, the row of its weapons)
//   busy      kill feed, messages and chat lines all showing, the first-match guide too
//   build     build mode
//   down      the card while you're down, at its biggest (an armory's weapons, Outposts to come back at, a big message
//             behind it): on the screen, and on nothing but the field
//   scores    the scoreboard, with the kill feed, messages and guide behind it (none of them half covered)
//   pause     the pause menu with Controls open, and results: the whole card on the screen, its title showing
// Every visible HUD box is checked against every other: any two that overlap are a problem (listed with where).
// Screenshots go to test/shots/hud-*.png.
//
//   node build.mjs && node test/hud_check.mjs [device name part]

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

const DEVICES = [
  ['pixel7', { ...devices['Pixel 7 landscape'] }],
  ['iphone13', { ...devices['iPhone 13 landscape'] }],
  ['galaxyS9', { ...devices['Galaxy S9+ landscape'] }],
  ['iphoneSE3', { ...devices['iPhone SE (3rd gen) landscape'] }],   // (the 2016 SE, 568 wide, is below what we lay out for)
  ['flip', { ...devices['Galaxy Z Flip 7 landscape'] }],
  ['tablet', { ...devices['Galaxy Tab S9 landscape'] }],
  ['laptop', { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }],
  ['chromebook', { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }],
  ['window', { viewport: { width: 1366, height: 625 }, deviceScaleFactor: 1 }],     // (a Chromebook with the browser's bars showing)
  ['monitor', { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }],   // (the HUD at its biggest zoom)
];

// The boxes that must stay apart. (Parents and their own children are never compared.)
const PARTS = [
  '#score .tm', '#clockBox', '#hLeft .cnt', '#pauseBtn', '#fsBtn', '#chatBtn', '#mini', '#perf', '#feed > div', '#guide',
  '#toasts > div', '#bars', '#slots .slot', '#pack .item', '#armoryPick', '#prompt', '#buildBar .bp', '#buildInfo', '#buildTip',
  '#touch button', '#stickBase', '#chatLog', '#pieceMenu',
];

// Measures every visible part, and returns the pairs that overlap (by more than a pixel each way).
function measure(parts) {
  const out = [];
  for (const sel of parts) for (const el of document.querySelectorAll(sel)) {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (sel === '#chatLog' && !el.textContent.trim()) continue;
    const round = parseFloat(getComputedStyle(el).borderTopLeftRadius) >= Math.min(r.width, r.height) / 2 - 1;   // a round button: measured as a circle
    out.push({ el, round, name: sel.replace(/ .*/, '') + (el.id && !sel.startsWith('#' + el.id) ? '#' + el.id : el.dataset.k ? '[' + el.dataset.k + ']' : sel.includes(' ') ? ' ' + sel.split(' ').pop() + (el.textContent.trim() ? '"' + el.textContent.trim().slice(0, 14) + '"' : '') : ''), r });
  }
  const bad = [], offscreen = [];
  for (const a of out) if (a.r.left < -1 || a.r.top < -1 || a.r.right > innerWidth + 1 || a.r.bottom > innerHeight + 1) offscreen.push(`${a.name} [${[a.r.left, a.r.top, a.r.right, a.r.bottom].map(Math.round)}]`);
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const a = out[i], b = out[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 1 && h > 1 && (a.round || b.round)) {
      // circle against circle, or against a box: the nearest point of the one to the other's centre
      const c = a.round ? a.r : b.r, o = a.round ? b : a, cx = c.left + c.width / 2, cy = c.top + c.height / 2, rad = c.width / 2;
      if (o.round) { if (Math.hypot(o.r.left + o.r.width / 2 - cx, o.r.top + o.r.height / 2 - cy) >= rad + o.r.width / 2 - 1) continue; }
      else { const nx = Math.max(o.r.left, Math.min(cx, o.r.right)), ny = Math.max(o.r.top, Math.min(cy, o.r.bottom)); if (Math.hypot(nx - cx, ny - cy) >= rad - 1) continue; }
    }
    if (w > 1 && h > 1) bad.push(`${a.name} × ${b.name} (${Math.round(w)}x${Math.round(h)} at ${Math.round(Math.max(a.r.left, b.r.left))},${Math.round(Math.max(a.r.top, b.r.top))})`);
  }
  return { bad, offscreen, n: out.length };
}

let problems = 0;
const todo = DEVICES.filter(([tag]) => !only || tag.toLowerCase().includes(only.toLowerCase()));
async function run([tag, opts]) {
  const lines = [], say = s => lines.push(s);            // (printed together: three devices are measured at a time)
  const touch = !!opts.hasTouch;
  const browser = await chromium.launch();
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(PAGE);
  await sleep(1200);
  for (let i = 0; i < 2 && (await page.isVisible('#startScreen')); i++) { if (touch) await page.tap('#startScreen'); else await page.click('#startScreen'); await sleep(900); }
  if (touch) await page.tap('#playBtn'); else await page.click('#playBtn');
  await sleep(1200);
  if (touch) await page.touchscreen.tap(Math.round(opts.viewport.width * 0.25), Math.round(opts.viewport.height * 0.6));
  await sleep(5800);                                                     // (the count; the start banner goes by)
  const W = opts.viewport.width, H = opts.viewport.height;
  // Everything in the pack, nobody else moving, nothing can hurt you.
  await ev(() => {
    const G = window.ARENA, f = G.me;
    for (const g of G.m.fighters) if (g !== f) g.ctrl = 'off';
    f.hp = f.maxHp = 99999;
    f.weapons = [{ w: 'sword', r: 3 }, { w: 'bow', r: 2 }]; f.slot = 0;
    f.items = { herb: 3, elixir: 2, fire: 2 }; f.spell = 'fireball'; f.armor = 60;
    f.coins = 99999; f.wood = 300; f.stone = 300;
  });
  await sleep(4000);                                                      // (past the start banner)
  const check = async state => {
    await sleep(350);
    const r = await ev(measure, PARTS);
    await page.screenshot({ path: join(SHOTS, `hud-${tag}-${state}.png`) });
    if (r.bad.length || r.offscreen.length) {
      problems += r.bad.length + r.offscreen.length;
      say(`  ✗ ${tag} ${state}: ${r.bad.length} overlap(s)${r.offscreen.length ? ', off screen: ' + r.offscreen.join(', ') : ''}`);
      for (const b of r.bad) say('      ' + b);
    } else say(`  ✓ ${tag} ${state}: ${r.n} parts, none overlap`);
  };
  say(`${tag} (${W}x${H}${touch ? ', touch' : ''})`);
  await check('items');

  // at a chest
  await ev(() => {
    const G = window.ARENA, m = G.m, f = G.me;
    let best = null, bd = 1e9;
    for (const c of m.chests) { const d = Math.hypot(c.x - f.x, c.y - f.y); if (!c.opened && d < bd) { bd = d; best = c; } }
    f.x = f.px = best.x - 14; f.y = f.py = best.y + 6;
  });
  await check('chest');

  // at your armory: built with the real controls (Build, the armory, Place; or B, 4, 4), then you stand by it
  await ev(() => { const G = window.ARENA, m = G.m, f = G.me, fo = m.map.forts[f.team]; f.x = f.px = fo.x + 40; f.y = f.py = fo.y + 30; f.stone = 999; f.coins = 999; f.wood = 999; });
  await sleep(200);
  const tapBox = async sel => { const b = await page.locator(sel).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(250); };
  if (touch) { await tapBox('#tBuild'); await tapBox('#buildPieces .bp[data-k=armory]'); await tapBox('#tAtk'); await tapBox('#tBuild'); }
  else { for (const k of ['KeyB', 'Digit4', 'Digit4', 'KeyB']) { await page.keyboard.press(k); await sleep(250); } }
  await ev(() => {
    const G = window.ARENA, m = G.m, f = G.me;
    const a = Object.values(m.builds).find(b => b.team === f.team && b.kind === 'armory');
    if (a) { f.x = f.px = (a.tx + 1) * m.map.tile; f.y = f.py = (a.ty + 2) * m.map.tile + 8; }
    f.stone = 300; f.coins = 99999; f.wood = 300;
  });
  await sleep(300);
  const armory = await ev(() => !!Object.values(window.ARENA.m.builds).find(b => b.team === window.ARENA.me.team && b.kind === 'armory'));
  if (!armory) { problems++; say(`  ✗ ${tag}: couldn't build an armory to stand at`); }
  else await check('armory');

  // busy: the feed, messages and chat lines, back in the open
  await ev(() => {
    const G = window.ARENA, m = G.m, f = G.me, fo = m.map.forts[f.team];
    f.x = f.px = fo.x + 50; f.y = f.py = fo.y - 40;
    const n = m.fighters.filter(g => g.team !== f.team);
    for (let i = 0; i < 4; i++) G.feed(`<b>${n[i].name}</b> took down <b>${n[i + 4].name}</b>`);
    G.toast('A wooden wall of yours was destroyed', 'bad'); G.toast('Outpost built. Your team can come back here. Build it anywhere, even in their territory, for a raid', 'gold');
    G.say = [{ text: 'Push with me!', all: false }, { text: 'Need wood', all: false }, { text: 'gg everyone, that was a close one', all: true }];
  });
  await check('busy');

  // build mode
  if (touch) { const b = await page.locator('#tBuild').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); }
  else await page.keyboard.press('KeyB');
  await check('build');
  if (touch) await tapBox('#tBuild'); else await page.keyboard.press('KeyB');

  // down: the card
  await ev(() => {
    const G = window.ARENA, m = G.m, f = G.me, fo = m.map.forts[f.team], a = Object.values(m.builds).find(b => b.team === f.team && b.kind === 'armory');
    for (const [i, x] of [[1, 24], [2, -24]]) m.builds[90000 + i] = { ...a, id: 90000 + i, kind: 'outpost', tx: fo.tx + x, ty: fo.ty };
    const k = m.fighters.find(g => g.team !== f.team); k.name = 'WWWWWWWWWWWW'; G.death = { by: k.id, w: 'axe', coins: 1234 }; f.alive = false; f.respawnT = 60; f.act = null;
    m.teams[f.team].hearth = false; document.querySelector('#banner').hidden = false;
  });
  await sleep(500);
  const fell = await ev(() => {
    const b = document.querySelector('#respawn').getBoundingClientRect(), out = [];
    if (b.width < 50) return ['the card did not open'];
    if (document.querySelectorAll('#weaponPick button').length < 7 || document.querySelectorAll('#spawnPick button').length < 3) out.push('nothing to pick on it');
    if (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) out.push(`off screen [${[b.left, b.top, b.right, b.bottom].map(Math.round)}]`);
    for (const sel of ['#banner', '#mini', '#hLeft .cnt', '#score .tm', '#clockBox', '#touch button', '#bars', '#slots .slot', '#pauseBtn', '#chatBtn', '#feed > div', '#toasts > div', '#chatLog > p']) for (const el of document.querySelectorAll(sel)) {
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const r = el.getBoundingClientRect(), w = Math.min(r.right, b.right) - Math.max(r.left, b.left), h = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
      if (r.width > 2 && w > 1 && h > 1) out.push(`${sel}${el.id ? ' ' + el.id : ''} (${Math.round(w)}x${Math.round(h)})`);
    }
    return out;
  });
  await page.screenshot({ path: join(SHOTS, `hud-${tag}-down.png`) });
  if (fell.length) { problems += fell.length; say(`  ✗ ${tag} down: on the card, or it on them: ${fell.join(', ')}`); } else say(`  ✓ ${tag} down: the card is on the screen, on nothing else`);
  await ev(() => { const G = window.ARENA, f = G.me; for (const i of [1, 2]) delete G.m.builds[90000 + i]; G.m.teams[f.team].hearth = true; f.alive = true; f.hp = f.maxHp; G.death = null; document.querySelector('#banner').hidden = true; });
  await sleep(200);

  // the scoreboard: nothing of the match's messages half under it
  await ev(() => { const G = window.ARENA, n = G.m.fighters; for (let i = 0; i < 4; i++) G.feed(`<b>${n[i].name}</b> took down <b>${n[i + 6].name}</b>`); G.toast('A wooden wall of yours was destroyed', 'bad'); G.boardTap = true; });
  await sleep(500);
  const under = await ev(() => {
    const b = document.querySelector('#board').getBoundingClientRect(), out = [];
    if (b.width < 50) return ['the scoreboard did not open'];
    if (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) out.push('off screen');
    for (const sel of ['#guide', '#feed > div', '#toasts > div', '#chatLog', '#mini', '#hLeft .cnt', '#score .tm', '#clockBox', '#touch button', '#bars', '#slots .slot']) for (const el of document.querySelectorAll(sel)) {
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || (sel === '#chatLog' && !el.textContent.trim())) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 2 && Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1) out.push(sel );
    }
    return out;
  });
  await page.screenshot({ path: join(SHOTS, `hud-${tag}-scores.png`) });
  if (under.length) { problems += under.length; say(`  ✗ ${tag} scores: under the scoreboard: ${under.join(', ')}`); } else say(`  ✓ ${tag} scores: nothing half under it`);
  await ev(() => { window.ARENA.boardTap = false; });

  // a card that covers the match: all of it on the screen, from its title to its last line (what's inside may scroll)
  const card = async (state, sel, title) => {
    await sleep(500);
    const r = await ev(([sel, title]) => {
      const c = document.querySelector(sel).getBoundingClientRect(), t = document.querySelector(title).getBoundingClientRect();
      return { ok: c.width > 50 && c.top >= -1 && c.left >= -1 && c.bottom <= innerHeight + 1 && c.right <= innerWidth + 1 && t.top >= c.top - 1 && t.bottom <= innerHeight, at: [c.left, c.top, c.right, c.bottom].map(Math.round) };
    }, [sel, title]);
    await page.screenshot({ path: join(SHOTS, `hud-${tag}-${state}.png`) });
    if (r.ok) say(`  ✓ ${tag} ${state}: on the screen`); else { problems++; say(`  ✗ ${tag} ${state}: runs off the screen [${r.at}] of ${W}x${H}`); }
  };
  if (touch) await page.tap('#pauseBtn'); else await page.keyboard.press('Escape');
  await sleep(300);
  if (touch) await page.tap('#pControls'); else await page.click('#pControls');
  await card('pause', '#pause .card', '#pause h2');
  if (touch) await page.tap('#pResume'); else await page.click('#pResume');
  await ev(() => { const G = window.ARENA; G.m.teams[G.me.team].kills += 100; G.m.teams[G.me.team].score += 100; });
  await page.waitForSelector('#results:not([hidden])', { timeout: 15000 }).catch(() => {});
  await sleep(2500);
  await card('results', '#results .card', '#rTitle');
  if (errors.length) { problems += errors.length; say(`  ✗ ${tag}: ${errors.length} error(s)\n    ` + errors.slice(0, 5).join('\n    ')); }
  await browser.close();
  console.log(lines.join('\n'));
}
await Promise.all([0, 1, 2].map(async () => { while (todo.length) await run(todo.shift()); }));
console.log(problems ? `${problems} problem(s)` : 'All good');
process.exit(problems ? 1 : 0);
