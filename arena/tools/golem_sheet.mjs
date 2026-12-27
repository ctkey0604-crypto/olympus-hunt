// Every picture of the Golem's slam from all five views, large (test/shots/golem.png), and a check that its arms are never longer than they are.
//   node tools/golem_sheet.mjs [skin]
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bundle } from '../build.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '..', 'test', 'shots'), ENTRY = join(HERE, 'golem_sheet_page.js'); mkdirSync(OUT, { recursive: true });
const html = join(OUT, 'golem.html'); writeFileSync(html, `<!doctype html><body style="margin:0;background:#222"><script>window.SKIN=${+process.argv[2] || 0}</script><script>${bundle(ENTRY)}</script>`);
const { chromium } = createRequire(import.meta.url)('playwright'), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1400, height: 1000 } }), errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto(pathToFileURL(html).href); await p.locator('canvas').first().screenshot({ path: join(OUT, 'golem.png') }); const long = await p.evaluate(() => window.LONG); await b.close();
console.log(errs.length ? errs : `test/shots/golem.png. The longest an arm is ever drawn: ${long.now.toFixed(1)} px (it is ${long.is} px long)`); if (errs.length || long.now > long.is + 0.01) process.exit(1);
