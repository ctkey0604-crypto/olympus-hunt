// HEARTHENFELL FOR WINDOWS. A program of its own: its own window, its own drawing through DirectX, its own sound. The game in it is the same one the web
// version plays (src/), so everybody meets in the same matches and the rules are written once. Nothing here is a browser.
//   node windows/app/main.js [--page file] [--size 1920x1080] [--site address] [--test port]

import { openWindow, openOutside, alone, bringUp, tellUser, calmWanted, clip } from './window.js';
import { openChip, openScreen } from './chip.js';
import { makeGL } from './gl.js';
import { openPaint, paintPage, showPage, Ui, under_ } from './paint.js';
import { Fonts } from './type.js';
import { borrowed } from './sysfont.js';
import { Doc, step, PageEvent, fire, again } from './page.js';
import { Media, setMedia, State } from './css.js';
import { furnish, openPage, openStore, Frames, askAgain } from './browser.js';
import { mouse, keyboard, lookUnder, pointerFor, H } from './hands.js';
import { UA } from './ua.js';
import { Ready } from './compile.js';
import { lib } from './win.js';
import { choose, keepUp, itWorks, giveUp, Update } from './update.js';
import { Sound, NativeAudio, NativeOffline, NativeSoundBuffer } from './sound.js';

const fs = process.getBuiltinModule('node:fs'), path = process.getBuiltinModule('node:path'), os = process.getBuiltinModule('node:os'), vm = process.getBuiltinModule('node:vm'), sea = process.getBuiltinModule('node:sea');
process.removeAllListeners('warning'); process.on('warning', () => {});
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const HERE = sea.isSea() ? '' : path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), asset = (n, dev) => (sea.isSea() ? Buffer.from(sea.getAsset(n)) : fs.readFileSync(dev));
let site = 'https://olympushunt.com/hearthenfell/', folder = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Hearthenfell'); const local = opt('site', ''); if (/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(local)) { site = local; folder = path.join(os.tmpdir(), 'HearthenfellTest' + new URL(local).port); } else if (opt('test', '')) site = 'http://127.0.0.1:9/hearthenfell/';   // (a test never talks to the real server: no address, no server at all)
if (opt('folder', '')) folder = opt('folder', '');
export const App = { errors: [], frames: 0, times: [] };
const note = (...a) => { const s = a.map(x => (x && x.stack) || String(x)).join(' '); App.errors.push(s.slice(0, 1500)); if (App.errors.length > 200) App.errors.shift(); if (!sea.isSea() || args.includes('--test')) process.stderr.write(s + '\n'); };
console.error = note; process.on('uncaughtException', note); process.on('unhandledRejection', note);

const title = 'Hearthenfell';
if (!opt('test', '') && !args.includes('--again') && !alone('Hearthenfell.InspiraPixel.Program')) { bringUp(title); process.exit(0); }   // (already open: that one comes to the front)
const [sw, sh] = opt('size', '0x0').split('x').map(Number), W = openWindow(title, sw ? { full: false, w: sw, h: sh, bare: !!opt('test', ''), scale: opt('test', '') ? +opt('scale', 0) : 0 } : {});   // (scale: a check says how large the menus are, or they'd be as this computer's screen has them)
const C = openChip(), S = openScreen(C, W.hwnd, W.w || 1, W.h || 1);
try { const kept = path.join(folder, 'bin', 'chip.bin'); if (sea.isSea()) unpack(asset('chip')); if (fs.existsSync(kept)) unpack(fs.readFileSync(kept)); } catch (e) { /* they're made again */ }
function unpack(b) { let p = 0; while (p < b.length) { const k = b.toString('latin1', p, p + 24), n = b.readUInt32LE(p + 24); const m = Buffer.from(new ArrayBuffer(n)); b.copy(m, 0, p + 28, p + 28 + n); Ready.map.set(k, m); p += 28 + n; } }
const pack = () => Buffer.concat([...Ready.map].filter(([k]) => Ready.used.has(k)).flatMap(([k, v]) => { const h = Buffer.alloc(28); h.write(k, 'latin1'); h.writeUInt32LE(v.length, 24); return [h, v]; }));
Fonts.list = JSON.parse(asset('fonts', path.join(HERE, 'fonts.json')).toString()); Fonts.system = borrowed; openPaint(C);

const store = openStore(path.join(folder, 'save.json')); let quit = false, up = null; const again_ = path.join(folder, 'again.json');
const Threads = process.getBuiltinModule('node:worker_threads');
const session = new Map(); if (args.includes('--again')) { try { for (const [k, v] of JSON.parse(fs.readFileSync(again_, 'utf8'))) session.set(k, v); fs.rmSync(again_); } catch (e) { /* from the start, then */ } }   // (begun again by itself: where you were)
// The newest game is here now, and nobody's in the middle of anything: the program begins again with it, and this one goes when that one's window is up.
function beginAgain() { if (up) up.stop(); store.now(); try { fs.writeFileSync(again_, JSON.stringify([...session])); } catch (e) { /* fine */ } const more = args.filter(a => a !== '--again'); const child = process.getBuiltinModule('node:child_process').spawn(process.execPath, [...(sea.isSea() ? [] : ['--no-warnings', process.argv[1]]), ...more, '--again'], { detached: true, stdio: 'ignore' }); child.unref(); App.next = child.pid; setTimeout(() => { quit = true; }, 1400); }
const env = { url: site, agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) HearthenfellApp/3.0', store, focus: () => W.focus, hidden: () => W.small, out: openOutside, session: { getItem: k => session.get(k) ?? null, setItem: (k, v) => { session.set(k, String(v)); }, removeItem: k => { session.delete(k); }, clear: () => session.clear() }, reload: beginAgain, app: m => { if (m === 'quit') quit = true; else if (m === 'full') W.setFull(!W.full); } };
// A HELPER THREAD for the game, on another core of the processor: it runs code the game gives it, with postMessage and onmessage as in a page's Worker, and has no more powers than the game itself (no files, no programs).
const HELPER = "(() => { const { parentPort: p, workerData: code } = process.getBuiltinModule('node:worker_threads'), vm = process.getBuiltinModule('node:vm'), g = globalThis; for (const k of ['process', 'require', 'module', 'exports', 'global', '__filename', '__dirname']) delete g[k]; g.self = g; g.onmessage = null; g.postMessage = (m, t) => p.postMessage(m, t); p.on('message', data => { if (g.onmessage) g.onmessage({ data }); }); vm.runInThisContext(code); })()";
const helper = code => { const w = new Threads.Worker(HELPER, { eval: true, workerData: code, execArgv: ['--no-warnings'] }), H = { onmessage: null, onerror: null, postMessage: (m, t) => w.postMessage(m, t), terminate: () => { w.terminate(); } }; w.on('message', data => { if (H.onmessage) H.onmessage({ data }); }); w.on('error', e => { note('a helper:', e); if (H.onerror) H.onerror(e); }); w.unref(); return H; };
let cap = 0; globalThis.HF_NATIVE = { chipMs: () => C.ms, full: on => W.setFull(on), isFull: () => W.full, cap: n => { cap = n; }, helper }; furnish(env);   // (what Settings can change here. cap: 0 as fast as the screen, -1 no limit, or so many a second)
Sound.silent = !!opt('test', ''); const { Worker } = Threads; Sound.start = (data, move) => { const w = sea.isSea() ? new Worker(asset('speaker').toString(), { eval: true, workerData: data, transferList: move }) : new Worker(new URL('./speaker.js', import.meta.url), { workerData: data, transferList: move, execArgv: ['--no-warnings'] }); w.on('error', e => note('sound:', e)); w.unref(); return w; };
globalThis.AudioContext = NativeAudio; globalThis.OfflineAudioContext = NativeOffline; globalThis.AudioBuffer = NativeSoundBuffer; Doc.hooks.gl = el => makeGL(C, el); Doc.hooks.pics = texs => texs;
const fit = () => { Ui.dpr = W.dpr; Media.w = W.w / W.dpr; Media.h = W.h / W.dpr; Media.calm = calmWanted(); setMedia(); if (W.w && W.h) S.size(W.w, W.h); }; fit();
const own = { bin: asset('game', path.join(HERE, '..', '..', 'public', 'windows', 'game.bin')), about: JSON.parse(asset('about', path.join(HERE, '..', '..', 'public', 'windows', 'latest.json')).toString()) }, page = opt('page', '') ? fs.readFileSync(opt('page', ''), 'utf8') : choose(folder, own), code = openPage(page, UA);
let lw = W.w, lh = W.h, ld = W.dpr, focus = W.focus, small = W.small;
// The game comes from the site, so it gets a page's powers and no more: it can draw, play sound and talk to the server, not touch files or start programs.
if (sea.isSea()) for (const k of ['process', 'require', 'module', 'exports', 'global']) delete globalThis[k];   // (process is the way to files and programs. Buffer and setImmediate stay: Node's own fetch needs them, and they reach nothing)
try { vm.runInThisContext(code, { filename: 'hearthenfell.js' }); } catch (e) { note(e); if (Update.from === 'the site') { giveUp(folder); setTimeout(beginAgain, 50); } else if (sea.isSea()) tellUser('Hearthenfell couldn’t start.\n\n' + e.message, title); }
// (What this start had to get ready for the chip is kept, in the finished program too: an update brings new light, and it took a second or two at every start after it, not only the first.)
if (Ready.made) { try { fs.mkdirSync(path.join(folder, 'bin'), { recursive: true }); setTimeout(() => { try { fs.writeFileSync(path.join(folder, 'bin', 'chip.bin'), pack()); } catch (e) { /* next time, then */ } }, 4000); } catch (e) { /* next time, then */ } }
App.pack = pack; setTimeout(() => itWorks(folder), 8000).unref();
if (!opt('page', '')) up = keepUp({ site, folder, own, tell: m => env.tell(m), every: opt('test', '') ? 3 : 20 * 60, note });

// one thing Windows told us
const told = e => { if (e.t === 'close') { quit = true; return; } if (e.t === 'key') { if (e.code === 'F4' && e.alt) { quit = true; e.no = true; return; } if ((e.code === 'F11' || (e.code === 'Enter' && e.alt)) && !e.rep) { W.setFull(!W.full); e.no = true; return; } } if (e.t === 'key' || e.t === 'keyup' || e.t === 'char') keyboard(e); else mouse(e); };
const rest = ms => new Promise(r => setTimeout(r, ms)), breathe = () => new Promise(r => setImmediate(r));
export function frame(ts) {
  if (W.w !== lw || W.h !== lh || W.dpr !== ld) { lw = W.w; lh = W.h; ld = W.dpr; if (lw && lh) { fit(); Doc.root.flag = 2; Doc.needStyle = true; again(Doc.root); fire(globalThis, new PageEvent('resize')); askAgain(); } }
  if (W.focus !== focus) { focus = W.focus; if (!focus) { H.buttons = 0; State.active = null; } fire(globalThis, new PageEvent(focus ? 'focus' : 'blur')); } if (W.small !== small) { small = W.small; fire(document, new PageEvent('visibilitychange', { bubbles: true })); }
  step(ts / 1000); const list = [...Frames.list.values()]; Frames.list.clear(); for (const f of list) try { f(ts); } catch (e) { note(e); } const t1 = performance.now(); if (Doc.focus && Doc.focus.sel) Doc.needPaint = true; if (paintPage()) lookUnder(); pointerFor(W); showPage(S, W.w, W.h); return t1;
}
const T = App.times, nap = new Int32Array(new SharedArrayBuffer(4)); let last = 0, due = 0, busy = 0, idle = 0, readyMs = 0, breathMs = 0; try { lib('winmm.dll', { timeBeginPeriod: ['uint32', 'uint32'] }).timeBeginPeriod(1); } catch (e) { /* only for even waits */ }
async function run() {
  while (!quit && !W.gone) {
    W.events(told); if (quit || W.gone) break; if (W.small || !W.w) { await rest(50); frame(performance.now()); continue; }
    const t00 = performance.now(); if (!S.ready(50)) { await breathe(); continue; } const ts = performance.now(); readyMs = ts - t00; C.begin(); const t1 = frame(ts), t2 = performance.now(); C.end(); const seen = S.show(cap === 0 ? 1 : 0); App.frames++; if (cap > 0) { due = Math.max(due + 1000 / cap, performance.now() - 4); for (let left; (left = due - performance.now()) > 0.2;) if (left > 1.6) Atomics.wait(nap, 0, 0, left - 1.2); } T.push([ts - last, t1 - ts, t2 - t1, performance.now() - t2, readyMs, breathMs]); if (T.length > 600) T.shift();
    // side by side or in turns: with a limit (or the screen's beat) that both can keep one after the other, in turns, the quickest under your hand; else side by side
    { const need = (performance.now() - ts) + C.ms, room = cap > 0 ? 1000 / cap : cap === 0 ? W.beat || 1000 / 60 : 0; if (need > room * 0.85) { busy++; idle = 0; } else { idle++; busy = 0; } if (args.includes('--turns')) S.atOnce(1); else if (busy > 20) S.atOnce(2); else if (idle > 240) S.atOnce(1); } last = ts; if (seen === 0x087a0001 && !args.includes('--awake')) await rest(8);      // (nobody can see it. --awake: for a check on a hidden desktop that wants to know how fast it goes)
    // between two pictures: what came over the internet, and timers
    { const b0 = performance.now(); await breathe(); breathMs = performance.now() - b0; } if (C.lost()) { note('the graphics chip was lost'); break; }
  }
  store.now(); W.close(); process.exit(0);
}
if (opt('test', '')) {                                       // for the checks: somebody on this computer may ask what's going on in here
  const http = process.getBuiltinModule('node:http'), srv = http.createServer((q, r) => { let b = ''; q.on('data', d => { b += d; }); q.on('end', async () => { const send = (o, t = 'application/json') => { r.writeHead(200, { 'content-type': t }); r.end(t === 'application/json' ? JSON.stringify(o ?? null) : o); }; try { if (q.url === '/eval') { let f; try { f = new vm.Script(`(async()=>(${b}\n))()`); } catch (e) { f = new vm.Script(`(async()=>{${b}\n})()`); } send(await f.runInThisContext()); } else if (q.url === '/input') { for (const e of JSON.parse(b)) { if (e.wait) await rest(e.wait); else told({ shift: false, ctrl: false, alt: false, ...e }); } send(true); } else if (q.url === '/shot') { const px = C.read(shot(), W.w, W.h); send(Buffer.concat([Buffer.from(new Uint32Array([W.w, W.h]).buffer), px]), 'application/octet-stream'); } else if (q.url === '/state') send({ frames: App.frames, errors: App.errors, times: T.slice(-300), chip: C.name, chipMs: C.ms, soft: C.soft, w: W.w, h: W.h, dpr: W.dpr, focus: W.focus, update: { from: Update.from, sha: Update.sha, version: Update.version, asked: Update.asked, found: Update.found, last: Update.last, bad: Update.bad }, next: App.next, sound: Sound.live ? { on: Sound.ready, at: Sound.live.currentTime, loudest: Sound.live.T[1] } : null, quads: Ui.n, runs: Ui.runs.length, heap: process.memoryUsage().rss }); else if (q.url === '/quit') { send(true); quit = true; } else send(null); } catch (e) { r.writeHead(500); r.end(String(e.stack || e)); } }); }), hear = () => srv.listen(+opt('test'), '127.0.0.1'); srv.on('error', () => setTimeout(hear, 250)); hear();
}
let shotTex = null; const shot = () => { if (!shotTex) shotTex = C.texture(W.w, W.h, { target: true }); C.size(shotTex, W.w, W.h); C.clear(shotTex, 0, 0, 0, 1); showPage(shotTex, W.w, W.h); return shotTex.tex; };
run();
