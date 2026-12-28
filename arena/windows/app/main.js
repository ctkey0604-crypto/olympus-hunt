// HEARTHENFELL FOR WINDOWS. A program of its own: its own window, its own drawing through DirectX, its own sound. The game in it is the same one the web
// version plays (src/), so everybody meets in the same matches and the rules are written once. Nothing here is a browser.
//   node windows/app/main.js [--page file] [--size 1920x1080] [--site address] [--test port]

import { openWindow, openOutside, alone, bringUp, tellUser, calmWanted, clip } from './window.js';
import { openChip, openScreen } from './chip.js';
import { makeGL } from './gl.js';
import { openPaint, paintPage, showPage, Ui, under_ } from './paint.js';
import { Fonts } from './type.js';
import { Doc, step, PageEvent, fire, again } from './page.js';
import { Media, setMedia, State } from './css.js';
import { furnish, openPage, openStore, Frames, askAgain } from './browser.js';
import { mouse, keyboard, lookUnder, pointerFor, H } from './hands.js';
import { UA } from './ua.js';
import { Ready } from './compile.js';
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

const title = 'Hearthenfell', [sw, sh] = opt('size', '0x0').split('x').map(Number), W = openWindow(title, sw ? { full: false, w: sw, h: sh, bare: !!opt('test', '') } : {});
const C = openChip(), S = openScreen(C, W.hwnd, W.w || 1, W.h || 1);
try { const kept = path.join(folder, 'bin', 'chip.bin'); if (sea.isSea()) unpack(asset('chip')); else if (fs.existsSync(kept)) unpack(fs.readFileSync(kept)); } catch (e) { /* they're made again */ }
function unpack(b) { let p = 0; while (p < b.length) { const k = b.toString('latin1', p, p + 24), n = b.readUInt32LE(p + 24); const m = Buffer.from(new ArrayBuffer(n)); b.copy(m, 0, p + 28, p + 28 + n); Ready.map.set(k, m); p += 28 + n; } }
const pack = () => Buffer.concat([...Ready.map].flatMap(([k, v]) => { const h = Buffer.alloc(28); h.write(k, 'latin1'); h.writeUInt32LE(v.length, 24); return [h, v]; }));
Fonts.list = JSON.parse(asset('fonts', path.join(HERE, 'fonts.json')).toString()); openPaint(C);

const store = openStore(path.join(folder, 'save.json')); let quit = false;
const env = { url: site, agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) HearthenfellApp/3.0', store, focus: () => W.focus, hidden: () => W.small, out: openOutside, reload: () => { /* a newer game: see updates */ }, app: m => { if (m === 'quit') quit = true; else if (m === 'full') W.setFull(!W.full); } };
globalThis.HF_NATIVE = true; furnish(env);
Sound.silent = !!opt('test', ''); const { Worker } = process.getBuiltinModule('node:worker_threads'); Sound.start = (data, move) => { const w = sea.isSea() ? new Worker(asset('speaker').toString(), { eval: true, workerData: data, transferList: move }) : new Worker(new URL('./speaker.js', import.meta.url), { workerData: data, transferList: move, execArgv: ['--no-warnings'] }); w.on('error', e => note('sound:', e)); w.unref(); return w; };
globalThis.AudioContext = NativeAudio; globalThis.OfflineAudioContext = NativeOffline; globalThis.AudioBuffer = NativeSoundBuffer; Doc.hooks.gl = el => makeGL(C, el); Doc.hooks.pics = texs => texs;
const fit = () => { Ui.dpr = W.dpr; Media.w = W.w / W.dpr; Media.h = W.h / W.dpr; Media.calm = calmWanted(); setMedia(); if (W.w && W.h) S.size(W.w, W.h); }; fit();
const page = opt('page', '') ? fs.readFileSync(opt('page', ''), 'utf8') : asset('page', path.join(HERE, '..', '..', 'dist', 'desktop', 'index.html')).toString(), code = openPage(page, UA);
let lw = W.w, lh = W.h, ld = W.dpr, focus = W.focus, small = W.small;
try { vm.runInThisContext(code, { filename: 'hearthenfell.js' }); } catch (e) { note(e); if (sea.isSea()) tellUser('Hearthenfell couldn’t start.\n\n' + e.message, title); }
if (!sea.isSea() && Ready.made) { try { fs.mkdirSync(path.join(folder, 'bin'), { recursive: true }); setTimeout(() => fs.writeFileSync(path.join(folder, 'bin', 'chip.bin'), pack()), 4000); } catch (e) { /* next time, then */ } }
App.pack = pack;

// one thing Windows told us
const told = e => { if (e.t === 'close') { quit = true; return; } if (e.t === 'key') { if (e.code === 'F4' && e.alt) { quit = true; e.no = true; return; } if ((e.code === 'F11' || (e.code === 'Enter' && e.alt)) && !e.rep) { W.setFull(!W.full); e.no = true; return; } } if (e.t === 'key' || e.t === 'keyup' || e.t === 'char') keyboard(e); else mouse(e); };
const rest = ms => new Promise(r => setTimeout(r, ms)), breathe = () => new Promise(r => setImmediate(r));
export function frame(ts) {
  if (W.w !== lw || W.h !== lh || W.dpr !== ld) { lw = W.w; lh = W.h; ld = W.dpr; if (lw && lh) { fit(); Doc.root.flag = 2; Doc.needStyle = true; again(Doc.root); fire(globalThis, new PageEvent('resize')); askAgain(); } }
  if (W.focus !== focus) { focus = W.focus; if (!focus) { H.buttons = 0; State.active = null; } fire(globalThis, new PageEvent(focus ? 'focus' : 'blur')); } if (W.small !== small) { small = W.small; fire(document, new PageEvent('visibilitychange', { bubbles: true })); }
  step(ts / 1000); const list = [...Frames.list.values()]; Frames.list.clear(); for (const f of list) try { f(ts); } catch (e) { note(e); } const t1 = performance.now(); if (Doc.focus && Doc.focus.sel) Doc.needPaint = true; if (paintPage()) lookUnder(); pointerFor(W); showPage(S, W.w, W.h); return t1;
}
const T = App.times; let last = 0;
async function run() {
  while (!quit && !W.gone) {
    W.events(told); if (quit || W.gone) break; if (W.small || !W.w) { await rest(50); frame(performance.now()); continue; }
    if (!S.ready(50)) { await breathe(); continue; } const ts = performance.now(); C.begin(); const t1 = frame(ts), t2 = performance.now(); C.end(); const seen = S.show(1); App.frames++; T.push([ts - last, t1 - ts, t2 - t1, performance.now() - t2]); if (T.length > 600) T.shift(); last = ts; if (seen === 0x087a0001) await rest(8); await breathe(); if (C.lost()) { note('the graphics chip was lost'); break; }
  }
  store.now(); W.close(); process.exit(0);
}
if (opt('test', '')) {                                       // for the checks: somebody on this computer may ask what's going on in here
  const http = process.getBuiltinModule('node:http'); http.createServer((q, r) => { let b = ''; q.on('data', d => { b += d; }); q.on('end', async () => { const send = (o, t = 'application/json') => { r.writeHead(200, { 'content-type': t }); r.end(t === 'application/json' ? JSON.stringify(o ?? null) : o); }; try { if (q.url === '/eval') { let f; try { f = new vm.Script(`(async()=>(${b}\n))()`); } catch (e) { f = new vm.Script(`(async()=>{${b}\n})()`); } send(await f.runInThisContext()); } else if (q.url === '/input') { for (const e of JSON.parse(b)) { if (e.wait) await rest(e.wait); else told({ shift: false, ctrl: false, alt: false, ...e }); } send(true); } else if (q.url === '/shot') { const px = C.read(shot(), W.w, W.h); send(Buffer.concat([Buffer.from(new Uint32Array([W.w, W.h]).buffer), px]), 'application/octet-stream'); } else if (q.url === '/state') send({ frames: App.frames, errors: App.errors, times: T.slice(-300), chip: C.name, chipMs: C.ms, soft: C.soft, w: W.w, h: W.h, dpr: W.dpr, focus: W.focus, sound: Sound.live ? { on: Sound.ready, at: Sound.live.currentTime, loudest: Sound.live.T[1] } : null, quads: Ui.n, runs: Ui.runs.length, heap: process.memoryUsage().rss }); else if (q.url === '/quit') { send(true); quit = true; } else send(null); } catch (e) { r.writeHead(500); r.end(String(e.stack || e)); } }); }).listen(+opt('test'), '127.0.0.1');
}
let shotTex = null; const shot = () => { if (!shotTex) shotTex = C.texture(W.w, W.h, { target: true }); C.size(shotTex, W.w, W.h); C.clear(shotTex, 0, 0, 0, 1); showPage(shotTex, W.w, W.h); return shotTex.tex; };
run();
