#!/usr/bin/env node
// Joins Arena's source files into one playable page. Needs only Node (no npm packages).
//
//   node build.mjs
//
//   public/index.html   the whole game in one file: open it in a browser, put it on a website, or wrap it in Capacitor.
//                       Fonts are inside it, so it works with no internet.
//   dist/artifact.html  the same page, kept for publishing as a Claude artifact.
//
// The source is written as normal JavaScript modules (import / export), so the rules in src/shared/ can also run on a
// Cloudflare server later without changes. This script puts each module inside its own function and passes along
// only what it exports. Rules for the source, so this stays simple:
//   - imports on one line: import { a, b as c } from './file.js';
//   - export only with: export function / export const / export class / export { a, b }
//   - no "export let" (another file would never see it change: use an object instead), no default exports.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, 'src');
const ENTRY = join(SRC, 'client', 'main.js');
const VERSION = '0.2';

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
    const names = im.names.split(',').map(s => s.trim()).filter(Boolean).map(s => s.replace(/\s+as\s+/, ': '));
    return `const { ${names.join(', ')} } = ${dep.id};`;
  }).join('\n');
  mod.code = `const ${id} = (() => {\n${head}\n${body}\nreturn { ${exported.join(', ')} };\n})();\n`;
  mods.set(path, mod); order.push(mod);
  return mod;
}
load(entry);
return `(() => {\n'use strict';\nconst ARENA_VERSION = ${JSON.stringify(VERSION)};\n${order.map(m => `// ---- ${relative(SRC, m.path)} ----\n${m.code}`).join('\n')}})();\n`;
}

export function buildGame() {
const read = p => readFileSync(join(SRC, p), 'utf8');
const font = name => 'data:font/woff2;base64,' + readFileSync(join(SRC, 'page', 'fonts', name)).toString('base64');
let css = read('page/style.css').replace(/url\(FONT:([\w.-]+)\)/g, (_, n) => `url(${font(n)})`);
css = read('page/fonts/digits.css') + '\n' + css;
const body = read('page/body.html');
const js = bundle(ENTRY);

const TITLE = 'Arena (working title) · Inspirapixel';
const SEARCH = 'A top-down pixel-art battle royale prototype: you against bots in a Greek-flavoured arena. Grab weapons at the Cornucopia or run for the trees, dash out of the way of swings, call in shipments with Favor, and outlast the closing fog. Works with touch, mouse or keyboard.';
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<meta name="theme-color" content="#130d0b">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>${TITLE}</title>
<meta name="claude:search" content="${SEARCH}">
<meta name="description" content="${SEARCH}">
<style>
${css}
</style>
</head>
<body>
${body}
<script>
${js}</script>
</body>
</html>
`;
mkdirSync(join(HERE, 'public'), { recursive: true });
mkdirSync(join(HERE, 'dist'), { recursive: true });
writeFileSync(join(HERE, 'public', 'index.html'), page);
writeFileSync(join(HERE, 'dist', 'artifact.html'), page);
console.log(`public/index.html: ${(Buffer.byteLength(page) / 1024).toFixed(0)} KB, ${(js.match(/^\/\/ ---- /gm) || []).length} source files, version ${VERSION}`);
}
// Run as a command (node build.mjs), build the game; imported by a tool, do nothing until asked.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) buildGame();
