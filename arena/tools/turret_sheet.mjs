// A turret from one shot to the next, large, in two teams’ colours (test/shots/turret.png).
//   node tools/turret_sheet.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bundle } from '../build.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '..', 'test', 'shots'), ENTRY = join(HERE, 'turret_sheet_page.js'); mkdirSync(OUT, { recursive: true });
const html = join(OUT, 'turret.html'); writeFileSync(html, `<!doctype html><body style="margin:0;background:#222"><script>${bundle(ENTRY)}</script>`);
const { chromium } = createRequire(import.meta.url)('playwright'), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 2000, height: 1000 } }), errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto(pathToFileURL(html).href); await p.locator('canvas').first().screenshot({ path: join(OUT, 'turret.png') }); await b.close();
console.log(errs.length ? errs : `test/shots/turret.png.`); if (errs.length) process.exit(1);
