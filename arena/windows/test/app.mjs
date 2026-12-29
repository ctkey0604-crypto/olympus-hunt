// For the Windows checks: opens the real Hearthenfell.exe on a hidden desktop (hidden.ps1: it never covers the screen while
// somebody uses the computer), and a web player in the computer's own Chrome or Edge without a window. Both are driven over
// the browser's debugging socket. Needs Windows and Node, no packages.
import { spawn } from 'node:child_process';
import { existsSync, rmSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ARENA = join(HERE, '..', '..');
export const SHOTS = join(ARENA, 'test', 'shots');
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const errors = [];                                  // what any page threw
const QUIET = '--mute-audio --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-features=CalculateNativeWinOcclusion';

// A page on a debugging port, once its address starts with `site`.
// inFrame: the start of the address of a frame inside it: what's asked goes to the page in there.
async function attach(port, site, who, inFrame = '') {
  let t = null;
  for (let i = 0; i < 300 && !t; i++) { await sleep(60); t = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(x => x.type === 'page' && x.url.startsWith(site))).catch(() => null); }
  if (!t) throw new Error(who + ': its page never showed');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const wait = new Map(), worlds = new Map();     // (a frame's id -> where its own scripts run)
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m.result || m); wait.delete(m.id); }
    if (m.method === 'Runtime.executionContextCreated' && m.params.context.auxData.isDefault) worlds.set(m.params.context.auxData.frameId, m.params.context.id);
    if (m.method === 'Runtime.exceptionThrown') errors.push(who + ': ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  });
  const send = (method, params = {}, ms = 15000) => Promise.race([new Promise(r => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); }), sleep(ms).then(() => ({ timeout: method }))]);
  await send('Runtime.enable');
  const inside = async () => { const t = await send('Page.getFrameTree'), f = (t.frameTree.childFrames || []).find(c => c.frame.url.startsWith(inFrame)); if (!f || !worlds.has(f.frame.id)) throw new Error(who + ': the frame isn’t there yet'); return worlds.get(f.frame.id); };
  const js = async e => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true, ...(inFrame ? { contextId: await inside() } : {}) }); if (r.exceptionDetails) throw new Error(who + ': ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result && r.result.value; };
  const until = async (e, ms = 9000) => { const t1 = Date.now(); while (Date.now() - t1 < ms) { if (await js(e).catch(() => false)) return true; await sleep(80); } return false; };
  const shot = async f => { mkdirSync(SHOTS, { recursive: true }); const r = await send('Page.captureScreenshot', { format: 'png' }); if (r.data) writeFileSync(join(SHOTS, f + '.png'), Buffer.from(r.data, 'base64')); };
  // past the title, and past the account page the first time
  const start = async () => {
    await until('!!window.ARENA'); await sleep(300);
    for (let i = 0; i < 6 && await js("document.body.classList.contains('starting')"); i++) { await js("document.getElementById('startScreen').click()"); await sleep(400); }
    await sleep(700); if (await js("!document.getElementById('account').hidden")) { await js("document.getElementById('acSkip').click()"); await sleep(300); }
  };
  const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
  return { send, js, until, shot, start, click, ws };
}

// The app, with a saves folder of its own in `name`. site: this computer's own address only (--site).
// keep: the saves folder of the last opening stays, as on a player's PC.
export const tempOf = name => join(tmpdir(), 'hearthenfell-check', name);
export async function openApp({ site, name = 'app', port = 9341, keep = false, exe = process.env.HF_OLD || join(ARENA, 'dist', 'windows', 'Hearthenfell.exe') }) {   // (HF_OLD: the first Windows game, 1.4 MB, that people still have)
  if (!existsSync(exe)) throw new Error('No ' + exe + ': run windows/build.ps1 first');
  const temp = tempOf(name); if (!keep) rmSync(temp, { recursive: true, force: true }); mkdirSync(temp, { recursive: true });
  const copy = join(temp, 'Hearthenfell.exe'); copyFileSync(exe, copy);
  const proc = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'hidden.ps1'), '-Exe', copy, '-Line', `--site ${site}`],
    { env: { ...process.env, TEMP: temp, TMP: temp, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} ${QUIET}` }, stdio: ['ignore', 'pipe', 'inherit'] });
  let gone = false, pid = 0, began = Date.now(); proc.on('exit', () => { gone = true; }); proc.stdout.on('data', d => { const m = /pid (\d+)/.exec(d); if (m) { pid = +m[1]; began = Date.now(); } });
  const stop = () => { if (!gone && pid) try { process.kill(pid); } catch (e) { /* gone */ } };
  let p; try { p = await attach(port, site, 'the app'); } catch (e) { stop(); throw e; }
  await p.until('!!window.ARENA'); const took = Date.now() - began;
  return { ...p, took, quit: async () => { await p.js("setTimeout(() => window.chrome.webview.postMessage('quit'), 30)").catch(() => {}); for (let i = 0; i < 60 && !gone; i++) await sleep(100); const ok = gone; stop(); p.ws.close(); await sleep(500); return ok; } };
}

const BROWSERS = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
// The web version as itch.io shows it: in a frame inside another page, full screen after a click on the title.
export async function openWeb({ site, name = 'web', port = 9361, w = 1366, h = 768 }) {
  const exe = BROWSERS.find(existsSync); if (!exe) throw new Error('No Chrome or Edge found');
  const dir = join(tmpdir(), 'hearthenfell-check', name); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const outer = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(`<body style="margin:0;background:#130d0b"><iframe style="border:0" width="960" height="540" allowfullscreen allow="autoplay; fullscreen *; gamepad" src="${site}?from=itch"></iframe>`); });
  await new Promise(r => outer.listen(0, '127.0.0.1', r)); const page = `http://127.0.0.1:${outer.address().port}/`;
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', `--window-size=${w},${h}`, ...QUIET.split(' '), page], { stdio: 'ignore' });
  let p; try { p = await attach(port, page, 'the browser', site); } catch (e) { proc.kill(); outer.close(); throw e; }
  await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const start = async () => {
    await p.until('!!window.ARENA', 15000); await sleep(500);
    for (let i = 0; i < 6 && await p.js("document.body.classList.contains('starting')"); i++) { await p.click(480, 270); await sleep(700); }   // (the first click goes full screen or wakes the title)
    await sleep(700); if (await p.js("!document.getElementById('account').hidden")) { await p.js("document.getElementById('acSkip').click()"); await sleep(300); }
  };
  return { ...p, start, quit: async () => { await p.send('Browser.close', {}, 1500); p.ws.close(); proc.kill(); outer.close(); outer.closeAllConnections(); return true; } };
}
