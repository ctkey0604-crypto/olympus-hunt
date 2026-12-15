// Makes the game's icons from its own emblem (the Hearth with red, blue and yellow flames, drawn in client/lobby.js):
// a 32x32 pixel picture, scaled up in whole steps so the pixels stay sharp.
//   public/icons/icon-32.png ... icon-512.png    browser tab, home screen, Play Store (512)
//   public/icons/maskable-512.png                 Android's round/squircle crop: the emblem sits well inside the safe zone
//   src/page/favicon.txt                          the 32 px icon as text, built into the page so it works offline
//   node build.mjs && node tools/make_icons.mjs && node build.mjs

import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = join(HERE, '..', 'public', 'icons');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(join(HERE, '..', 'public', 'index.html')).href);
await page.waitForTimeout(800);
const pngs = await page.evaluate(() => {
  const em = document.getElementById('emblem');
  // base: N x N pixels (32 for the icon, 36 for the round crop). A dark warm tile, a soft glow in rings behind the
  // fire, the emblem at its true size in the middle (never scaled by an odd amount, so its pixels stay even).
  const base = N => {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'), h = N / 2;
    x.fillStyle = '#130d0b'; x.fillRect(0, 0, N, N);
    const rings = [[15, '#2a1a14'], [12, '#3a2216'], [9, '#4d2b17'], [6, '#5f3317']];
    for (const [r, col] of rings) { x.fillStyle = col; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const dx = i + 0.5 - h, dy = (j + 0.5 - h - 1) * 1.15; if (dx * dx + dy * dy < r * r) x.fillRect(i, j, 1, 1); } }
    x.drawImage(em, h - 12, h - 11);
    return c;
  };
  const up = (c, size) => { const d = document.createElement('canvas'); d.width = d.height = size; const x = d.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, size, size); return d.toDataURL('image/png'); };
  const icon = base(32), mask = base(36);
  return { 32: up(icon, 32), 64: up(icon, 64), 180: up(icon, 180), 192: up(icon, 192), 512: up(icon, 512), mask: up(mask, 512) };
});
await browser.close();
const save = (name, url) => writeFileSync(join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
for (const k of ['32', '64', '180', '192', '512']) save(`icon-${k}.png`, pngs[k]);
save('maskable-512.png', pngs.mask);
writeFileSync(join(HERE, '..', 'src', 'page', 'favicon.txt'), pngs[64] + '\n');
console.log('icons written to public/icons/ and src/page/favicon.txt');
