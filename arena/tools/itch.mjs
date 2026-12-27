// The itch.io page: the game as a zip to upload there, and its pictures.
//
//   node tools/itch.mjs              dist/hearthenfell-itch.zip, from public/index.html (so build first), and a look at whether it plays in a frame as itch.io shows it
//   node tools/itch.mjs --pictures   itch/cover.png and candidates for the screenshots in dist/itch/ (the good ones are kept in itch/)
//
// itch.io's copy has no server behind it, so it's you and bots. A few words are changed for that: nothing offers a sign-in or a search that can't work, and
// Friends points to the website for online play. The words for the page itself: itch/PAGE.md.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), { chromium, devices } = createRequire(import.meta.url)('playwright'), sleep = ms => new Promise(r => setTimeout(r, ms));
let page = readFileSync(join(ROOT, 'public', 'index.html'), 'utf8');
const cut = (a, b) => { if (page.split(a).length !== 2) throw new Error('The page changed: ' + a); page = page.replace(a, () => b); };

if (!process.argv.includes('--pictures')) {
  cut('if (!/^https?:$/.test(location.protocol)) return (Net.ok = false);', 'return (Net.ok = false);');
  cut("${/^https?:$/.test(location.protocol) ? '<p>The game\\'s server isn\\'t answering", "${false ? '<p>The game\\'s server isn\\'t answering");
  cut('This copy of the game plays on its own: you and bots. To play with friends, go to <b>olympushunt.com/hearthenfell</b>.', 'Here on itch.io every match is you and bots. To play online with friends, free, go to <a href="https://olympushunt.com/hearthenfell/" target="_blank" rel="noopener">olympushunt.com/hearthenfell</a>.');
  cut(' <a href="/account.html">Sign in</a> to keep it on every device.', '');
  cut('<link rel="manifest" href="manifest.webmanifest">\n', ''); cut('<link rel="apple-touch-icon" href="icons/icon-180.png">\n', '');
  const tmp = mkdtempSync(join(tmpdir(), 'itch-')), out = join(ROOT, 'dist', 'hearthenfell-itch.zip'); mkdirSync(join(ROOT, 'dist'), { recursive: true }); rmSync(out, { force: true });
  writeFileSync(join(tmp, 'index.html'), page); execFileSync('zip', ['-q', '-9', '-X', '-j', out, join(tmp, 'index.html')]);
  // Unpacked again and played inside a frame from another address, as itch.io does it.
  const game = execFileSync('unzip', ['-p', out, 'index.html'], { maxBuffer: 1e8 }), missed = [];
  const srv = (port, f) => new Promise(ok => { const s = createServer((q, r) => { const b = f(q.url); r.writeHead(b ? 200 : 404, { 'content-type': 'text/html' }); r.end(b || ''); }); s.listen(port, '127.0.0.1', () => ok(s)); });
  const a = await srv(8931, u => { if (u.startsWith('/html/1/index.html')) return game; missed.push(u); }), b = await srv(8932, u => u === '/' && '<body style="margin:0;background:#222"><iframe src="http://localhost:8931/html/1/index.html" allow="autoplay; fullscreen; gamepad" allowfullscreen style="border:0;width:100vw;height:100vh"></iframe>');
  const br = await chromium.launch(); let bad = 0; const ok = (v, w) => { console.log(v ? 'ok  ' : 'FAIL', w); if (!v) bad++; };
  await Promise.all([['computer, 960 by 600', { viewport: { width: 960, height: 600 } }], ['phone', devices['Pixel 7 landscape']]].map(async ([n, dev]) => {
    const p = await (await br.newContext(dev)).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', c => c.type() === 'error' && errs.push(c.text())); await p.goto('http://127.0.0.1:8932/'); await sleep(1200);
    const f = p.frames()[1], hit = s => (dev.hasTouch ? f.tap(s, { timeout: 1500 }) : f.click(s, { timeout: 1500 })).catch(() => {});
    for (let i = 0; i < 20 && await f.isVisible('#startScreen'); i++) { await hit('#startScreen'); await sleep(400); }
    const words = await f.evaluate(() => document.querySelector('#friends').innerHTML); ok(words.includes('itch.io') && words.includes('_blank'), `${n}: Friends points to the website`);
    ok(!(await f.evaluate(() => document.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, '').includes('account.html'))), `${n}: no sign-in that can't work`);
    await p.screenshot({ path: join(tmpdir(), `itch-${dev.hasTouch ? 'phone' : 'computer'}-lobby.png`) }); await hit('#playBtn'); await f.waitForFunction(() => ARENA.state === 'play' && ARENA.m.phase === 'live', null, { timeout: 40000 }).catch(() => {});
    const at = () => f.evaluate(() => [ARENA.me.x, ARENA.me.y, ARENA.state, ARENA.m.phase]), A = await at(); if (!dev.hasTouch) { await p.keyboard.down('KeyW'); await sleep(900); await p.keyboard.up('KeyW'); } else await sleep(600); const B = await at();
    ok(B[2] === 'play' && B[3] === 'live' && (dev.hasTouch || Math.hypot(A[0] - B[0], A[1] - B[1]) > 10), `${n}: a match with bots starts${dev.hasTouch ? '' : ', and the keys work in the frame'}`);
    await p.screenshot({ path: join(tmpdir(), `itch-${dev.hasTouch ? 'phone' : 'computer'}-play.png`) }); ok(!errs.length, `${n}: no errors ${errs.slice(0, 2).join(' | ').slice(0, 300)}`);
  }));
  ok(!missed.filter(u => u !== '/favicon.ico').length, `it asks for nothing that isn't in the zip ${missed.slice(0, 3)}`);
  await br.close(); a.close(); b.close(); rmSync(tmp, { recursive: true, force: true }); console.log(`${out}, ${(execFileSync('stat', ['-c', '%s', out]) / 1024).toFixed(0)} KB`, bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
}

// ---- The pictures: the game itself, on a clock we hold. Nothing painted on but the cover's title, in the game's own letters. ----
cut('const inputs = botInputs(m, {});', 'const inputs = window.GOING ? window.GOING(m) : botInputs(m, {});');
cut('widen(); moveCam(dt);', 'if (window.CAMERA) { const c = window.CAMERA(); G.cam.x = c.x - V.w / 2; G.cam.y = c.y - V.h / 2; } else { widen(); moveCam(dt); }');
cut('V.scale = s; V.dpr = dpr;', 's = window.ZOOM || s; V.scale = s; V.dpr = dpr;');   // (ZOOM: how many of the picture's pixels one of the game's takes)
cut('window.ARENA = G;', 'window.ARENA = G; window.GO = m => beginMatch(m, null);');
{ const mods = [...page.matchAll(/^const (__shared_(\w+)_js) = /gm)].map(x => `${x[2]}: ${x[1]}`).join(', '), end = page.lastIndexOf('})();'); page = page.slice(0, end) + `window.MOD = { ${mods}, lobby: __client_lobby_js };\n` + page.slice(end); }
const tmp = mkdtempSync(join(tmpdir(), 'itch-')), file = join(tmp, 'page.html'), OUT = join(ROOT, 'dist', 'itch'); mkdirSync(OUT, { recursive: true }); mkdirSync(join(ROOT, 'itch'), { recursive: true }); writeFileSync(file, page);
const br = await chromium.launch();
async function open(w, h, scale, seed, zoom = 0) {
  const p = await (await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale })).newPage(); p.on('pageerror', e => console.log('ERROR', e.message));
  await p.addInitScript(seed => {
    let now = 1000, q = [], s = seed; const real = window.requestAnimationFrame.bind(window); localStorage.setItem('arena.guide', 'done'); localStorage.setItem('arena.muted', '1');
    performance.now = () => now; window.requestAnimationFrame = f => q.push(f); window.cancelAnimationFrame = () => {}; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    window.STEP = ms => { now += ms; const l = q; q = []; for (const f of l) f(now); }; window.PAINT = () => new Promise(r => real(() => real(r)));
  }, seed);
  await p.addInitScript(z => { window.ZOOM = z; }, zoom); await p.goto('file://' + file); await p.evaluate(async () => { await document.fonts.load('40px "Jersey 10"'); await document.fonts.ready; const s = document.getElementById('startScreen'); if (s) s.hidden = true; }); return p;
}
async function cover() {
  const p = await open(630, 500, 2, 7, 6); await p.addScriptTag({ path: join(ROOT, 'tools', 'trailer', 'shots.js') });
  await p.addStyleTag({ content: `body>*:not(#game):not(#gameMe):not(#gameMarks):not(#cov){display:none!important} #cov{position:fixed;inset:0;z-index:99;text-align:center;font-family:"Jersey 10";background:linear-gradient(#0a0608f4 0,#0a0608e0 28%,#0a060800 48%,#0a060800 84%,#0a060899 100%)}
#cov canvas{image-rendering:pixelated;width:66px;margin-top:10px;display:block;margin-inline:auto} #cov h1{font:400 104px/0.8 "Jersey 10";margin:2px 0 0;color:#ffd98a;text-shadow:0 5px 0 #1a0d08,0 0 26px #ff8a3090}` });
  await p.addScriptTag({ content: `{ const o = document.createElement('div'); o.id = 'cov'; o.innerHTML = '<canvas width="24" height="34"></canvas><h1>Hearthenfell</h1>'; document.body.append(o); MOD.lobby.drawEmblem(o.firstChild, 1.4); }` });
  await p.evaluate(() => { const S = SHOTS.golem; S.set(); window.T = 0; window.GOING = m => S.go(m, window.T) || {}; window.CAMERA = () => { const c = S.cam(window.T); return { x: c.x + 2, y: c.y - 14 }; }; });
  for (let i = 0, k = 0; i < 230; i++) { await p.evaluate(i => { window.T = i / 60; window.STEP(1000 / 60); ARENA.state = 'play'; ARENA.paused = false; }, i); if (i > 100 && i % 10 === 0) { await p.evaluate(() => window.PAINT()); await p.screenshot({ path: join(OUT, `cover-${String(k++).padStart(2, '0')}.png`) }); } }
}
// The trailer's scenes without its words: [scene, seconds in].
async function scenes(list) {
  const p = await open(1280, 720, 1.5, 7, 6); await p.addScriptTag({ path: join(ROOT, 'tools', 'trailer', 'shots.js') }); await p.addStyleTag({ content: 'body>*:not(#game):not(#gameMe):not(#gameMarks){display:none!important}' });
  for (const [name, times] of list) {
    await p.evaluate(name => { const S = SHOTS[name]; S.set(); window.T = 0; window.GOING = m => S.go(m, window.T) || {}; window.CAMERA = () => S.cam(window.T); }, name);
    for (let i = 0; i <= times.at(-1) * 60; i++) { await p.evaluate(i => { window.T = i / 60; window.STEP(1000 / 60); ARENA.state = 'play'; ARENA.paused = false; }, i); if (times.some(t => Math.round(t * 60) === i)) { await p.evaluate(() => window.PAINT()); await p.screenshot({ path: join(OUT, `scene-${name}-${(i / 60).toFixed(1)}.png`) }); } }
  }
}
// Whole matches, you played by a bot, the screen as a player has it: a picture whenever there's a lot going on near you.
async function match(land, seed) {
  const p = await open(1280, 720, 1.5, seed); let k = 0; await p.addStyleTag({ content: '#toasts,#banner,#callout,#guide,#perfBox,#perf{display:none!important}' });   // (without the passing messages: played this fast, they pile up)
  await p.evaluate(([land, seed]) => { const m = MOD.match.createMatch({ seed, cfg: MOD.config.makeConfig({ land }), people: [{ name: 'Ember' }] }); window.GO(m); window.BUSY = () => {
    const G = ARENA, me = G.me; if (!me.alive || G.m.phase !== 'live') return 0; const near = G.m.fighters.filter(f => f.alive && Math.abs(f.x - me.x) < 190 && Math.abs(f.y - me.y) < 100); const foes = near.filter(f => f.team !== me.team).length;
    return Math.min(foes, 6) * 2 + near.length + near.filter(f => f.mech).length * 6 + Object.values(G.m.builds).filter(b => { const c = MOD.build.pieceCenter(G.m, b); return Math.abs(c.x - me.x) < 190 && Math.abs(c.y - me.y) < 100 && (b.size || ['mortar', 'turret', 'tower', 'armory', 'hearth'].includes(b.kind)); }).length * 1.5; }; }, [land, seed]);
  const best = []; for (let t = 0; t < 330; t += 0.5) {
    const s = await p.evaluate(() => { ARENA.me.ctrl = 'bot'; for (let i = 0; i < 10; i++) window.STEP(50); return window.BUSY(); });
    if (s > 15 && k < 10 && (!best.length || t - best.at(-1) > 9)) { best.push(t); await p.evaluate(() => { for (let i = 0; i < 6; i++) window.STEP(1000 / 60); return window.PAINT(); }); await p.screenshot({ path: join(OUT, `${land}-${seed}-${String(k++).padStart(2, '0')}.png`) }); }
  }
  console.log(land, seed, best.map(t => t.toFixed(0)).join(' '));
}
await Promise.all([cover(), scenes([['mortar', [1.6, 1.8, 2.9, 3.1]], ['golem', [2.4, 2.7, 3, 3.3]], ['brawl', [0.7, 1, 1.4, 2]], ['fire', [0.6, 0.8, 1, 1.4]], ['hearth', [2.4, 3, 3.6, 4]]])]); await Promise.all([match('green', 41), match('snow', 52), match('desert', 63)]); await br.close(); rmSync(tmp, { recursive: true, force: true }); console.log(OUT);
