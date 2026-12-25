// The trailer: the real game, filmed a frame at a time on a clock we hold, so it's perfectly smooth however slow this machine is, with the
// game's own sounds and battle music mixed under it. What happens in each shot: tools/trailer/shots.js.
//
//   node tools/trailer.mjs out.mp4                       all of it, 1920x1080, 60 frames a second (needs ffmpeg; about ten minutes)
//   node tools/trailer.mjs out.mp4 --fps 30 --only march,golem
//   node tools/trailer.mjs tall.mp4 --tall               upright, 1080x1920, for phones: every shot framed anew, no black bars
//   node tools/trailer.mjs sheet.png --sheet             three stills of every shot, to look over (under a minute)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { bundle } from '../build.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; }, flag = k => { const i = args.indexOf('--' + k); if (i >= 0) args.splice(i, 1); return i >= 0; };
const FPS = +opt('fps', 60), only = opt('only', ''), TALL = flag('tall'), W = +opt('w', TALL ? 1080 : 1920), H = +opt('h', TALL ? 1920 : 1080), JOBS = +opt('jobs', 3), SHEET = flag('sheet'), OUT = resolve(args[0] || 'trailer.mp4');
const { chromium } = createRequire(import.meta.url)('playwright'), tmp = mkdtempSync(join(tmpdir(), 'trailer-'));

// The page, with four small doors cut in it: who does what, where the camera is, what sounds play, and the modules.
let page = readFileSync(join(HERE, '..', 'public', 'index.html'), 'utf8');
const cut = (a, b) => { if (page.split(a).length !== 2) throw new Error('The page changed: ' + a); page = page.replace(a, () => b); };
cut('const inputs = botInputs(m, {});', 'const inputs = window.GOING ? window.GOING(m) : botInputs(m, {});');
cut('widen(); moveCam(dt);', 'if (window.CAMERA) { const c = window.CAMERA(); G.cam.x = c.x - V.w / 2; G.cam.y = c.y - V.h / 2; } else { widen(); moveCam(dt); }');
cut('window.ARENA = G;', 'window.ARENA = G; window.GO = m => beginMatch(m, null);');
cut('function play(name, vol = 1, pan = 0) {', 'function play(name, vol = 1, pan = 0) {\n  if (window.HEARD) window.HEARD.push([window.VT, name, vol, pan]);');
if (TALL) cut('V.scale = s; V.dpr = dpr;', 's = Math.max(1, Math.round(pw / 360)); V.scale = s; V.dpr = dpr;');
const mods = [...page.matchAll(/^const (__shared_(\w+)_js) = /gm)].map(x => `${x[2]}: ${x[1]}`).join(', '), end = page.lastIndexOf('})();');
page = page.slice(0, end) + `window.MOD = { ${mods}, lobby: __client_lobby_js };\n` + page.slice(end);
const file = join(tmp, 'page.html'); writeFileSync(file, page);

const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
async function open(name) {
  const p = await ctx.newPage(); p.on('pageerror', e => console.log(name, 'ERROR', e.message)); p.on('console', c => c.type() === 'error' && console.log(name, c.text().slice(0, 200)));
  await p.addInitScript(() => {
    let now = 1000, q = [], seed = 12345; const real = window.requestAnimationFrame.bind(window); localStorage.setItem('arena.guide', 'done'); localStorage.setItem('arena.muted', '0');
    performance.now = () => now; window.requestAnimationFrame = f => q.push(f); window.cancelAnimationFrame = () => {};
    Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.STEP = ms => { now += ms; const l = q; q = []; for (const f of l) f(now); }; window.PAINT = () => new Promise(r => real(() => r())); window.VT = 0;
  });
  await p.goto('file://' + file);
  await p.addStyleTag({ content: `body>*:not(#film):not(#over){display:none!important} #film{position:fixed;inset:0;overflow:hidden;transform-origin:50% 50%} #film canvas{filter:none!important}
#over{position:fixed;inset:0;z-index:99;color:#f6ead2;font-family:"Jersey 10";text-align:center} #dark,#warm,#black{position:absolute;inset:0} #dark{background:radial-gradient(ellipse 46% 50% at 50% 50%,rgba(20,8,4,0) 0,rgba(12,8,14,.72) 55%,rgba(6,5,10,1) 100%)}
#black{background:#000} .edge{position:absolute;left:0;right:0;height:11.5%;background:#000} #cap{position:absolute;left:0;right:0;bottom:15%;font-size:108px;line-height:1;letter-spacing:.02em;text-shadow:0 6px 0 #000,0 0 30px #000,0 0 60px #000a}
#card{position:absolute;inset:0;background:rgba(6,5,10,.72);display:grid;place-content:center;justify-items:center;gap:14px} #card canvas{image-rendering:pixelated;width:264px;height:374px;margin-bottom:-6px} #card h1{font:400 230px/0.8 "Jersey 10";margin:0;color:#ffe2a4;text-shadow:0 9px 0 #000,0 0 80px #ff8a3a88} #card p{margin:0;font-size:64px;text-shadow:0 4px 0 #000} #card .url{font-size:76px;color:#ffc65c}${TALL ? '.edge{display:none} #cap{bottom:27%;font-size:104px} #dark{background:radial-gradient(ellipse 90% 46% at 50% 48%,rgba(20,8,4,0) 0,rgba(12,8,14,.72) 60%,rgba(6,5,10,1) 100%)} #card h1{font-size:222px} #card p{font-size:58px} #card .url{font-size:70px}' : ''}` });
  await p.addScriptTag({ content: `(() => { const f = document.createElement('div'); f.id = 'film'; for (const id of ['game','gameMe','gameMarks']) f.append(document.getElementById(id)); document.body.append(f); const o = document.createElement('div'); o.id = 'over'; o.innerHTML = '<div id="dark"></div><div id="cap"></div><div id="card" hidden></div><div class="edge" style="top:0"></div><div class="edge" style="bottom:0"></div><div id="black"></div>'; document.body.append(o); })();` });
  await p.addScriptTag({ path: join(HERE, 'trailer', 'shots.js') });
  await p.evaluate(async () => { await document.fonts.load('40px "Jersey 10"'); await document.fonts.ready; });
  return p;
}
const probe = await open('list'), list = await probe.evaluate(() => SHOTS.ORDER.map(n => ({ name: n, secs: SHOTS[n].bars * SHOTS.BAR }))); await probe.close();
{ let at = 0; for (const s of list) { s.at = at; at += s.secs; } }
const total = list.at(-1).at + list.at(-1).secs, shots = only ? list.filter(s => only.split(',').includes(s.name)) : list;

async function film(s) {
  const p = await open(s.name), f0 = Math.ceil(s.at * FPS - 1e-6), f1 = Math.ceil((s.at + s.secs) * FPS - 1e-6), n = f1 - f0;
  await p.evaluate(({ name, last, first, tall }) => {
    const S0 = SHOTS, S = SHOTS[name], m = S.set(), $ = id => document.getElementById(id), ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }; let T = 0; window.HEARD = [];
    window.GOING = m => S.go(m, T) || {}; window.CAMERA = () => S.cam(T);
    if (S.card) { $('card').hidden = false; $('card').innerHTML = '<canvas id="flame" width="24" height="34"></canvas><h1>Hearthenfell</h1><p>Play with friends, on your phone or computer</p><p class="url">olympushunt.com/hearthenfell</p>'; }
    // a moment of play before the cut, so nothing starts from a standstill of dust and dice; then it's filmed
    window.SHOOT = (t, dt) => {                          // t: seconds into the shot; dt: since the last picture
      T = t; window.VT = t; const N = Math.max(1, Math.round(dt * 60)); for (let i = 0; i < N; i++) window.STEP((dt / N) * 1000 * (S.rate ? S.rate(t) : 1));
      ARENA.state = 'play'; ARENA.paused = false; const z = tall ? S0.tall(name, t) : S.zoom ? S.zoom(t) : 1; $('film').style.transform = `scale(${z})`;
      $('dark').style.opacity = S.dark ? S.dark(t) : 0.28;
      const L = [S.line, S.line2].find(l => l && t >= l[1] - 0.01 && t <= l[2]), c = $('cap'); if (L) { const a = Math.min(ease((t - L[1]) / 0.22), ease((L[2] - t) / 0.3)); if (c.textContent !== L[0]) c.textContent = L[0]; c.style.opacity = a; c.style.transform = `translateY(${(1 - ease((t - L[1]) / 0.3)) * 26}px)`; } else c.style.opacity = 0;
      if (S.card) { MOD.lobby.drawEmblem($('flame'), t + 1); $('card').style.opacity = ease((t - 0.35) / 0.8); }
      $('black').style.opacity = Math.max(first ? 1 - ease(t / 1.6) : 0, last ? ease((t - last + 1.3) / 1.1) : 0);
    };
  }, { name: s.name, last: s === list.at(-1) ? s.secs : 0, first: s === list[0], tall: TALL });
  const shoot = i => p.evaluate(async ([t, dt]) => { window.SHOOT(t, dt); await window.PAINT(); }, [(f0 + i) / FPS - s.at, 1 / FPS]);
  if (SHEET) { const pics = []; let k = 0; const want = [0.2, 0.55, 0.9].map(q => Math.floor(q * n)); for (let i = 0; i <= want[2]; i++) { if (i === want[k]) { await shoot(i); pics.push(await p.screenshot({ type: 'jpeg', quality: 80 })); k++; } else await p.evaluate(([t, dt]) => window.SHOOT(t, dt), [(f0 + i) / FPS - s.at, 1 / FPS]); } await p.close(); pics.forEach((b, j) => writeFileSync(join(tmp, `${String(list.indexOf(s)).padStart(2, '0')}${j}.jpg`), b)); return; }
  s.file = join(tmp, s.name + '.mp4');
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', s.file], { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise(r => ff.on('close', r));
  for (let i = 0; i < n; i++) { await shoot(i); const b = await p.screenshot({ type: 'jpeg', quality: 95 }); if (!ff.stdin.write(b)) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await done; s.heard = await p.evaluate(() => window.HEARD); await p.close(); console.log(`${s.name}: ${n} pictures, ${s.heard.length} sounds`);
}
const queue = [...shots]; await Promise.all(Array.from({ length: JOBS }, async () => { for (let s; (s = queue.shift());) await film(s); }));

if (SHEET) execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-pattern_type', 'glob', '-i', join(tmp, '*.jpg'), '-vf', TALL ? 'scale=270:-1,tile=14x3' : `scale=640:-1,tile=6x${Math.ceil(shots.length / 2)}`, '-frames:v', '1', OUT]);
else {
  // the sound: every one the game played, at its moment, over the battle music as it builds
  const secs = shots.reduce((a, s) => a + s.secs, 0), all = []; let at = 0; const cuts = {}; for (const s of shots) { cuts[s.name] = at; for (const [t, n, v, pan] of s.heard) all.push([at + t, n, v, pan]); at += s.secs; }
  const p = await browser.newPage(); await p.goto('about:blank'); await p.evaluate(() => { window.setTimeout = () => 0; }); await p.addScriptTag({ content: bundle(join(HERE, 'listen.js')) });
  const b64 = await p.evaluate(async ({ all, secs, cuts }) => {
    const L = window.LISTEN, sr = 44100, ac = new OfflineAudioContext(2, Math.ceil(sr * (secs + 0.05)), sr); L.A.recording = true; L.wire(ac);
    const on = n => cuts[n] ?? 1e9, feel = t => (t < on('build') ? 0.3 : t < on('march') ? 0.55 : t < on('clash') ? 0.7 : t < on('hearth') + 4 ? 1 : 0);
    const go = L.stream('match', feel), M = L.A.music.gain, base = M.value, h = on('hearth'); if (h < 1e8) { M.setValueAtTime(base, h + 3.3); M.linearRampToValueAtTime(base * 0.12, h + 3.9); M.setValueAtTime(base * 0.12, on('keep') - 0.05); M.linearRampToValueAtTime(base * 1.1, on('keep') + 1.2); }
    M.setValueAtTime(base * 1.1, secs - 2.6); M.linearRampToValueAtTime(0.0001, secs - 0.1); go(0.6);
    // the quiet shots: their Hearth crackling (as ambience() in audio.js makes it, which doesn't play into a recording)
    const fire = (from, to, v) => { if (!(from < secs)) return; const R = Math.random, n = Math.floor(sr * (to - from)), y = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = R() * 2 - 1; a += (w - a) * 0.06; b += (a - b) * 0.06; y[i] = b * 3.2 * (0.7 + 0.3 * Math.sin(i / sr * 2.1)); }
      for (let t = 0; t < n - 4000;) { t += Math.floor(sr * (R() < 0.4 ? 0.003 + R() * 0.022 : 0.03 + R() * 0.12)); const big = R() < 0.05, u = big ? 0.5 + R() * 0.4 : 0.05 + R() ** 3 * 0.35, len = big ? 60 + R() * 120 : 6 + R() * 30; let lp = 0; for (let i = 0; i < len * 5 && t + i < n; i++) { const w = R() * 2 - 1; lp += (w - lp) * (big ? 0.35 : 0.7); y[t + i] += lp * u * Math.exp(-i / len); } }
      const bf = ac.createBuffer(1, n, sr), q = ac.createBufferSource(), g = ac.createGain(); bf.copyToChannel(y, 0); q.buffer = bf; q.connect(g); g.connect(L.A.fx); g.gain.setValueAtTime(0.0001, from); g.gain.linearRampToValueAtTime(v, from + 0.8); g.gain.setValueAtTime(v, to - 0.9); g.gain.linearRampToValueAtTime(0.0001, to - 0.02); q.start(from); };
    fire(on('ember'), Math.min(secs, on('ember') + 5), 0.5); fire(on('keep'), secs, 0.5);
    const at = new Map(), add = (t, f) => { const k = Math.max(1, Math.round(t * sr / 128)); if (!at.has(k)) at.set(k, []); at.get(k).push(f); };
    for (let k = 0.5; k < secs - 0.6; k += 0.5) add(k, () => go(k + 0.6)); for (const [t, n, v, pan] of all) if (t > 0.01 && t < secs - 0.1) add(t, () => L.play(n, v, pan));
    for (const [k, l] of at) ac.suspend(k * 128 / sr).then(() => { for (const f of l) f(); ac.resume(); });
    const buf = await ac.startRendering(), a = buf.getChannelData(0), b = buf.getChannelData(1), o = new Int16Array(a.length * 2); for (let i = 0; i < a.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, a[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, b[i])) * 32767; }
    let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s);
  }, { all, secs, cuts });
  const pcm = join(tmp, 'a.pcm'), names = join(tmp, 'list.txt'); writeFileSync(pcm, Buffer.from(b64, 'base64')); writeFileSync(names, shots.map(s => `file '${s.file}'`).join('\n'));
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', names, '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', pcm, '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', OUT]);
}
await browser.close(); rmSync(tmp, { recursive: true, force: true });
console.log(OUT, SHEET ? '' : `${shots.reduce((a, s) => a + s.secs, 0).toFixed(1)} s`);
