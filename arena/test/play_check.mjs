// Opens the built game in a headless browser, plays a little on a laptop-sized screen and on a phone held sideways,
// checks nothing errors, and saves screenshots to test/shots/ to look at.
//
//   node build.mjs && node test/play_check.mjs

import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { chromium, devices } = createRequire(import.meta.url)('playwright');   // installed globally, so loaded the older way
const PAGE = pathToFileURL(join(HERE, '..', 'public', 'index.html')).href;
const SHOTS = join(HERE, 'shots');
mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let problems = 0;

async function session(name, contextOpts, play) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(contextOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(PAGE);
  await sleep(1200);
  // the start screen: Inspirapixel's name (a tap skips it), then the title waits for a tap
  if (!(await page.isVisible('#startScreen'))) { problems++; console.log(`${name}: the start screen didn't show`); }
  await page.screenshot({ path: join(SHOTS, `${name}-0-start.png`) });
  for (let i = 0; i < 2 && (await page.isVisible('#startScreen')); i++) { if (contextOpts.hasTouch) await page.tap('#startScreen'); else await page.click('#startScreen'); await sleep(i ? 900 : 400); }
  if (await page.isVisible('#startScreen')) { problems++; console.log(`${name}: the start screen didn't go away after a tap`); }
  await play(page, n => page.screenshot({ path: join(SHOTS, `${name}-${n}.png`) }));
  if (errors.length) { problems += errors.length; console.log(`${name}: ${errors.length} error(s)\n  ` + errors.slice(0, 5).join('\n  ')); }
  else console.log(`${name}: no errors`);
  await browser.close();
}

// Laptop: mouse and keyboard.
await session('laptop', { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, async (page, shot) => {
  await shot('1-title');
  await page.click('#playBtn');
  await sleep(1500);
  await shot('2-countdown');
  await sleep(5200);
  // run toward the Cornucopia, swinging
  await page.mouse.move(640, 300);
  await page.keyboard.down('KeyW');
  await sleep(900);
  await page.keyboard.up('KeyW');
  await page.mouse.down(); await sleep(400); await page.mouse.up();
  await shot('3-rush');
  const st = await page.evaluate(() => { const G = window.ARENA; return { phase: G.m.phase, me: { hp: G.me.hp, x: G.me.x | 0, y: G.me.y | 0, weapons: G.me.weapons }, alive: G.m.fighters.filter(f => f.alive).length }; });
  console.log('laptop state:', JSON.stringify(st));
  // every spell scroll, read by hand with R: used up, and it does its thing
  for (const s of ['mend', 'ward', 'frost', 'blink', 'fireball']) {
    await page.waitForFunction(() => { const f = window.ARENA.me; return f.alive && !f.act && f.rollT <= 0; });
    const b = await page.evaluate(s => { const f = window.ARENA.me; f.maxHp = 125; f.hp = 40; f.spell = s; return { x: f.x, y: f.y }; }, s);
    await page.keyboard.press('KeyR'); await sleep(s === 'fireball' ? 480 : 120);   // (a Fireball gathers first)
    const a = await page.evaluate(s => { const G = window.ARENA, f = G.me; return { left: f.spell, hp: f.hp, ward: f.wardT > G.m.time, x: f.x, y: f.y, ball: G.m.projectiles.some(p => p.kind === 'fireball' && p.owner === f.id) || G.m.fires.some(q => q.owner === f.id) }; }, s);   // (in flight, or already burst on a tree: it leaves a fire)
    const did = s === 'mend' ? a.hp > 90 : s === 'ward' ? a.ward : s === 'blink' ? Math.hypot(a.x - b.x, a.y - b.y) > 12 : s === 'fireball' ? a.ball : true;
    if (a.left || !did) { problems++; console.log(`laptop: reading a ${s} scroll with R didn't work`, JSON.stringify({ b, a })); }
    if (s === 'frost') await shot('3-frost');
    await sleep(250);
  }
  // let the bots play out a while, and look at a fight from the bots' side too
  await page.evaluate(() => { const G = window.ARENA; G.me.hp = 99999; G.me.maxHp = 99999; });
  await sleep(6000);
  await shot('4-later');
  await page.keyboard.press('Escape');
  await sleep(300);
  await shot('5-pause');
  await page.keyboard.press('Escape');
  await sleep(300);
  // fall on purpose: the death card must show and the match must keep running
  await page.evaluate(() => { const G = window.ARENA; G.me.hp = G.me.maxHp = 125; G.me.shieldT = 0; G.me.rollT = 0; G.hurtMe(9999); });
  const t0 = await page.evaluate(() => window.ARENA.m.time);
  await sleep(1500);
  const after = await page.evaluate(() => ({ alive: window.ARENA.me.alive, t: window.ARENA.m.time, card: !document.getElementById('respawn').hidden }));
  await shot('6-fallen');
  if (after.alive !== false || !after.card || after.t - t0 < 1) { problems++; console.log('laptop: after falling, the match stopped or you did not fall', JSON.stringify(after)); }
  // run the match fast for a while, so takedowns, callouts, the scoreboard and the guide all get exercised
  await page.evaluate(() => { const G = window.ARENA; G.speed = 6; G.me.ctrl = 'bot'; G.m.liveT -= 150; });   // (past the safe time)
  await page.keyboard.down('Tab');
  await sleep(14000);
  await page.keyboard.up('Tab');
  const falls = await page.evaluate(() => window.ARENA.m.fighters.reduce((a, f) => a + f.deaths, 0));
  console.log('laptop: falls so far', falls);
  if (falls < 3) console.log('laptop: (few takedowns happened, so callouts were barely tested)');
  await shot('7-fast');
});

// Phone held sideways, with touch.
await session('phone', { ...devices['iPhone 13 landscape'] }, async (page, shot) => {
  await shot('1-title');
  await page.tap('#playBtn');
  await sleep(1200);
  await page.touchscreen.tap(200, 250);           // first touch shows the touch controls
  await sleep(6000);
  await shot('2-start');
  const box = await page.locator('#tAtk').boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await sleep(4000);
  await shot('3-play');
  // a spell scroll by touch: the Spell button shows and reads it
  await page.evaluate(() => { const f = window.ARENA.me; f.hp = 60; f.spell = 'mend'; }); await sleep(200);
  if (!(await page.isVisible('#tSpell'))) { problems++; console.log('phone: no Spell button with a scroll in hand'); }
  else { await page.tap('#tSpell'); await sleep(200); const a = await page.evaluate(() => ({ s: window.ARENA.me.spell, hp: window.ARENA.me.hp })); if (a.s || a.hp < 100) { problems++; console.log('phone: the Spell button did not read the scroll', JSON.stringify(a)); } }
  // turned upright: a "turn your phone sideways" screen, and the match pauses
  const vp = page.viewportSize();
  await page.setViewportSize({ width: vp.height, height: vp.width }); await sleep(600);
  const up = await page.evaluate(() => ({ shown: getComputedStyle(document.getElementById('rotate')).display !== 'none', paused: window.ARENA.paused }));
  if (!up.shown || !up.paused) { problems++; console.log('phone: held upright, the match should pause and ask to turn the phone', JSON.stringify(up)); }
  await page.setViewportSize(vp); await sleep(400);
  if (await page.isVisible('#rotate')) { problems++; console.log('phone: the turn-sideways screen stayed after turning back'); }
});

console.log(problems ? `${problems} problem(s)` : 'All good');
process.exit(problems ? 1 : 0);
