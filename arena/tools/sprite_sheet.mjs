// Draws every fighter frame large and saves a picture of it (test/shots/sprites.png; every hairstyle and hat: hats.png), for checking the art.
//   node tools/sprite_sheet.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bundle } from '../build.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '..', 'test', 'shots');
mkdirSync(OUT, { recursive: true });
const html = join(OUT, 'sheet.html');
writeFileSync(html, `<!doctype html><body style="margin:0;background:#222"><script>${bundle(join(HERE, '..', 'src', 'client', 'sheet.js'))}</script>`);
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1400, height: 2000 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto(pathToFileURL(html).href); await p.waitForTimeout(300);
await p.locator('canvas').first().screenshot({ path: join(OUT, 'sprites.png') }); await p.locator('#hats').screenshot({ path: join(OUT, 'hats.png') });
await b.close();
console.log(errs.length ? errs : 'test/shots/sprites.png, hats.png');
