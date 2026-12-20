// Walks every screen (lobby, each panel, countdown, building, a fight, falling, scoreboard, pause, results) on a laptop,
// a Chromebook, a Pixel 7 and an iPhone 13 held sideways, and saves screenshots to test/shots/audit/.
//   node build.mjs && node tools/audit.mjs [laptop|chromebook|pixel7|iphone13]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const PAGE = pathToFileURL(join(HERE, '..', 'public', 'index.html')).href;
const OUT = process.env.OUT || join(HERE, '..', 'test', 'shots', 'audit');
mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SIZES = {
  laptop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  chromebook: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 },
  pixel7: { ...devices['Pixel 7 landscape'] },
  iphone13: { ...devices['iPhone 13 landscape'] },
};
const only = process.argv[2];
for (const [name, opts] of Object.entries(SIZES)) {
  if (only && only !== name) continue;
  const touch = !!opts.hasTouch;
  const browser = await chromium.launch();
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(PAGE); await sleep(400);
  const shot = n => page.screenshot({ path: `${OUT}/${name}-${n}.png` });
  const tap = async sel => { if (touch) await page.tap(sel); else await page.click(sel); };
  await shot('00-studio'); await sleep(2200); await shot('00-title');   // the start screen: Inspirapixel, then the title
  await tap('#startScreen'); await sleep(1000);
  await shot('01-lobby');
  for (const p of ['locker', 'friends', 'howto', 'settings']) {
    await tap(`[data-panel="${p}"]`); await sleep(400); await shot(`02-panel-${p}`);
  }
  await tap('#panelClose'); await sleep(300);
  await tap('#playBtn'); await sleep(1200);
  if (touch) await page.touchscreen.tap(300, 200);
  await shot('03-countdown');
  await sleep(4500);
  await shot('04-start');
  // build mode
  if (touch) await tap('#tBuild'); else await page.keyboard.press('KeyB');
  await sleep(600);
  if (!touch) await page.mouse.move(opts.viewport.width / 2 + 60, opts.viewport.height / 2);
  await sleep(300);
  await shot('05-build');
  if (touch) await tap('#tBuild'); else await page.keyboard.press('KeyB');   // (on a phone, Done is the Build button's cell of the grid)
  await sleep(300);
  // let a bot play for you, sped up, to see a fight
  await page.evaluate(() => { const G = window.ARENA; G.me.ctrl = 'bot'; G.speed = 4; G.me.hp = G.me.maxHp = 9999; });
  await sleep(9000);
  await page.evaluate(() => { const G = window.ARENA; G.speed = 1; });
  await sleep(800);
  await shot('06-midgame');
  await page.evaluate(() => { const G = window.ARENA; G.speed = 4; G.m.liveT -= 150; });
  await sleep(8000);
  await page.evaluate(() => { const G = window.ARENA; G.speed = 1; });
  await sleep(500);
  await shot('07-fight');
  await page.evaluate(() => { const G = window.ARENA; G.me.ctrl = 'human'; G.me.hp = G.me.maxHp = 125; G.me.shieldT = 0; G.me.rollT = 0; G.hurtMe(9999); });
  await sleep(1800);
  await shot('08-fallen');
  await sleep(5000);
  // scoreboard
  if (touch) { await page.evaluate(() => { window.ARENA.boardTap = true; }); }
  else await page.keyboard.down('Tab');
  await sleep(700); await shot('09-scoreboard');
  if (touch) await page.evaluate(() => { window.ARENA.boardTap = false; }); else await page.keyboard.up('Tab');
  // pause
  await tap('#pauseBtn'); await sleep(400); await shot('10-pause');
  await tap('#pControls'); await sleep(400); await shot('11-pause-controls');
  await tap('#pResume'); await sleep(300);
  // end the match: give your team the win
  await page.evaluate(() => { const G = window.ARENA; G.m.teams[G.me.team].score = G.m.cfg.match.killsToWin; });
  await sleep(1200); await shot('12-win-moment');
  await sleep(4500); await shot('13-results');
  await sleep(3000); await shot('14-results-later');
  await tap('#rMenu'); await sleep(1200); await shot('15-lobby-after');
  console.log(name, errors.length ? 'ERRORS: ' + errors.slice(0, 5).join(' | ') : 'no errors');
  await browser.close();
}
