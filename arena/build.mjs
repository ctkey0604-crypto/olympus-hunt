#!/usr/bin/env node
// Joins Hearthenfell's source files into one playable page. Needs only Node (no npm packages).
//
//   node build.mjs
//
//   public/index.html   the whole game in one file: open it in a browser, put it on a website, or wrap it in Capacitor.
//                       Fonts are inside it, so it works with no internet.
//   dist/artifact.html  the same page, kept for publishing as a Claude artifact.
//   dist/desktop/index.html  the Windows version: the same game with graphics of its own (src/desktop/). Not in public/ yet: nothing sends it to players.
//   dist/itch/index.html  the itch.io version: full screen only, online over the live server (src/client/itch.js).
//
// The source is written as normal JavaScript modules (import / export), so the rules in src/shared/ can also run on a
// Cloudflare server later without changes. This script puts each module inside its own function and passes along
// only what it exports. Rules for the source, so this stays simple:
//   - imports on one line: import { a, b as c } from './file.js';
//   - export only with: export function / export const / export class / export { a, b }
//   - no "export let" (another file would never see it change: use an object instead), no default exports.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { createRequire } from 'node:module'; import { brotliCompressSync, constants } from 'node:zlib'; import { createHash } from 'node:crypto';
import { dirname, resolve, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, 'src');
const ENTRY = join(SRC, 'client', 'main.js');
const VERSION = JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8')).version;   // the one version number: package.json (the Android app reads it too)

// The finished script made small: half the size, so it comes down and starts sooner on a school Chromebook. esbuild comes with wrangler (npm install). Without it, or with --plain (for the
// tools that say which function the time went to), it stays as written. The first lines stay readable: the Windows game people already have looks for `const ARENA_VERSION = "` before it takes a new page.
function small(code) {
  if (process.argv.includes('--plain')) return code; let es; try { es = createRequire(import.meta.url)('esbuild'); } catch (e) { console.log('NOT MADE SMALL: esbuild isn’t here (npm install). Don’t put this build live.'); return code; }
  const line = 'const ARENA_ITCH = false;\n', at = code.indexOf(line), cut = at + line.length, end = code.lastIndexOf('})();'); if (at < 0 || end < 0) throw new Error('the script doesn’t begin as expected');
  return code.slice(0, cut) + es.transformSync(`(() => {\n${code.slice(cut, end)}})();`, { minify: true, target: 'es2020', charset: 'utf8', legalComments: 'none' }).code + '})();\n';
}
// Joins one entry file and everything it imports into one script.
export function bundle(entry) {
const mods = new Map();          // path -> { id, deps, code }
const order = [];
function load(path, stack = []) {
  if (mods.has(path)) return mods.get(path);
  if (stack.includes(path)) throw new Error('These files import each other in a loop: ' + [...stack, path].map(p => relative(SRC, p)).join(' -> '));
  const src = readFileSync(path, 'utf8'), id = '__' + relative(SRC, path).replace(/[^a-z0-9]/gi, '_');
  const mod = { id, path, code: '' };
  const imports = [];
  let body = src.replace(/^import\s*\{([^}]*)\}\s*from\s*['"](.+?)['"];?[ \t]*$/gm, (_, names, from) => {
    imports.push({ names, from: resolve(dirname(path), from) });
    return '';
  });
  if (/^\s*import\s/m.test(body)) throw new Error(`${relative(SRC, path)}: only "import { ... } from '...'" on one line is supported`);
  if (/^export\s+(let|var|default)\b/m.test(body)) throw new Error(`${relative(SRC, path)}: "export let", "export var" and "export default" aren't supported`);
  const exported = [];
  body = body.replace(/^export\s+(async\s+function\*?|function\*?|class|const)\s+([A-Za-z_$][\w$]*)/gm, (_, kw, name) => { exported.push(name); return kw + ' ' + name; });
  body = body.replace(/^export\s*\{([^}]*)\};?[ \t]*$/gm, (_, list) => { for (const n of list.split(',')) { const t = n.trim(); if (t) exported.push(t); } return ''; });
  if (/^export\s/m.test(body)) throw new Error(`${relative(SRC, path)}: an export the build doesn't understand`);
  stack = [...stack, path];
  const head = imports.map(im => {
    const dep = load(im.from, stack);
    const list = im.names.split(',').map(s => s.trim()).filter(Boolean), lost = list.map(s => s.split(/\s+as\s+/)[0]).filter(n => !dep.exported.includes(n));
    if (lost.length) throw new Error(`${relative(SRC, path)} imports ${lost.join(', ')} from ${relative(SRC, im.from)}, which doesn't export that (only the first name of "export const a = 1, b = 2" counts: one name per line)`);
    const names = list.map(s => s.replace(/\s+as\s+/, ': '));
    return `const { ${names.join(', ')} } = ${dep.id};`;
  }).join('\n');
  mod.code = `const ${id} = (() => {\n${head}\n${body}\nreturn { ${exported.join(', ')} };\n})();\n`;
  mod.exported = exported;
  mods.set(path, mod); order.push(mod);
  return mod;
}
load(entry);
return `(() => {\n'use strict';\nconst ARENA_VERSION = ${JSON.stringify(VERSION)};\nconst ARENA_ITCH = false;\n${order.map(m => `// ---- ${relative(SRC, m.path).replace(/\\/g, '/')} ----\n${m.code}`).join('\n')}})();\n`;
}

export function buildGame() {
const read = p => readFileSync(join(SRC, p), 'utf8');
const font = name => 'data:font/woff2;base64,' + readFileSync(join(SRC, 'page', 'fonts', name)).toString('base64');
let css = read('page/style.css').replace(/url\(FONT:([\w.-]+)\)/g, (_, n) => `url(${font(n)})`);
css = read('page/fonts/digits.css') + '\n' + css;
const about = read('page/about.html').replaceAll('{{VERSION}}', VERSION);   // credits and privacy: in Settings, and as privacy.html
const body = read('page/body.html').replace('{{ABOUT}}', about).replaceAll('{{VERSION}}', VERSION);
const all = bundle(ENTRY), js = small(all), side = small(bundle(join(SRC, 'client', 'foley_worker.js')));   // (side: works out sounds on a thread of its own, audio.js)
const favicon = read('page/favicon.txt').trim();   // made by tools/make_icons.mjs

const TITLE = 'Hearthenfell · InspiraPixel';
const SEARCH = 'Hearthenfell: colors v colors. A pixel-art team battle for phones and the web. Chop trees, build a fort round your Hearth, forge weapons at your Armory, then raid the other colors and put out their fire. First team to 100 points wins. Plays with touch, mouse or keyboard.';
const page = `<!doctype html>
<html lang="en" class="early">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<meta name="theme-color" content="#130d0b">
<meta name="color-scheme" content="dark">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>${TITLE}</title>
<link rel="icon" type="image/png" href="${favicon}">
LINKS
<meta name="claude:search" content="${SEARCH}">
<meta name="description" content="${SEARCH}">
<style>
${css}
</style>
</head>
<body>
${body}
<script type="text/plain" id="foleyWorker">${side}</script>
<script>
${js}</script>
</body>
</html>
`;
mkdirSync(join(HERE, 'public'), { recursive: true });
mkdirSync(join(HERE, 'dist'), { recursive: true });
// The hosted page also points at the install file and the big icons next to it (public/); the single-file copy for the
// artifact has only the built-in tab icon (it can't reach other files).
writeFileSync(join(HERE, 'public', 'index.html'), page.replace('LINKS', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icons/icon-180.png">'));
writeFileSync(join(HERE, 'dist', 'artifact.html'), page.replace('LINKS\n', ''));
const desk = small(bundle(join(SRC, 'desktop', 'main.js'))) + `globalThis.HF_SIDE=${JSON.stringify(side).replace(/<\//g, '<\\/').replace(/\}\)\(\);/g, '})()\\u003b')};      // (what a helper runs: helpers.js. After the game's own code, and its end written another way, so the checks find the game's)\n`, deskPage = page.replace('LINKS\n', '').replace(js, () => desk).replace(`<script type="text/plain" id="foleyWorker">${side}</script>\n`, '');   // the Windows version
mkdirSync(join(HERE, 'dist', 'desktop'), { recursive: true });
writeFileSync(join(HERE, 'dist', 'desktop', 'index.html'), deskPage);
// ... and where the Windows program finds the newest one, on the site (windows/app/update.js): packed small, with a note of which it is.
mkdirSync(join(HERE, 'public', 'windows'), { recursive: true });
const packed = brotliCompressSync(Buffer.from(deskPage), { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 22 } }), sha = createHash('sha256').update(packed).digest('hex'), noteAt = join(HERE, 'public', 'windows', 'latest.json'); let was = {}; try { was = JSON.parse(readFileSync(noteAt, 'utf8')); } catch (e) { /* the first one */ }
if (was.sha !== sha) { writeFileSync(join(HERE, 'public', 'windows', 'game.bin'), packed); writeFileSync(noteAt, JSON.stringify({ version: VERSION, sha, bytes: packed.length, at: Math.floor(Date.now() / 1000) }) + '\n'); }
// The itch.io version: full screen only, online over the live server (src/client/itch.js). Zip dist/itch and upload it. (All of them: the sound worker brings the same line along, and comes first. With only that one changed the file stayed on itch.io, with bots: test/start_check.mjs.)
mkdirSync(join(HERE, 'dist', 'itch'), { recursive: true });
writeFileSync(join(HERE, 'dist', 'itch', 'index.html'), page.replace('LINKS\n', '').replace('<html lang="en" class="early">', '<html lang="en" class="early itch">').replaceAll('const ARENA_ITCH = false;', 'const ARENA_ITCH = true;'));
// The privacy policy as its own page (the Play Store asks for a link to one), in the game's colours and fonts.
writeFileSync(join(HERE, 'public', 'privacy.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hearthenfell · Privacy and credits</title><link rel="icon" type="image/png" href="${favicon}">
<style>${css.match(/@font-face\{[^}]*Pixelify[^}]*\}/)[0]}
body{margin:0;background:#130d0b;color:#f0e4cc;font:16px/1.6 "Pixelify Sans",system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:32px 20px 48px}h1{font-size:32px;color:#ebc152;margin:0 0 8px}
h3{color:#ebc152;margin:28px 0 6px}b{color:#fff}.hint{color:#a89a85;font-size:14px}a{color:#ebc152}
</style></head><body><main><h1>Hearthenfell</h1>${about}</main></body></html>
`);
writeFileSync(join(HERE, 'public', 'manifest.webmanifest'), JSON.stringify({
  name: 'Hearthenfell', short_name: 'Hearthenfell', description: SEARCH, id: './', start_url: './', scope: './',
  display: 'fullscreen', orientation: 'landscape', background_color: '#130d0b', theme_color: '#130d0b', version: VERSION,
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2) + '\n');
console.log(`public/index.html: ${(Buffer.byteLength(page) / 1024).toFixed(0)} KB, ${(all.match(/^\/\/ ---- /gm) || []).length} source files, version ${VERSION}; the Windows one ${(Buffer.byteLength(deskPage) / 1024).toFixed(0)} KB`);
}
// Run as a command (node build.mjs), build the game; imported by a tool, do nothing until asked.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) buildGame();
