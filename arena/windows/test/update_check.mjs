// The Windows game opens the copy that's on the computer and updates it while it's open: against the local servers behind one
// address this check can change, break and switch off. Each part has its own folder and ports, so they can run side by side.
//   node build.mjs, windows/build.ps1, and both local servers: Hearthenfell's on 8789, and Olympus Hunt's on 8788 (only "live"
//   needs that one, to make an account)
//   node windows/test/update_check.mjs <live | off | odd | party | match>      (15 to 80 seconds each)
import { spawn } from 'node:child_process'; import { createServer, request } from 'node:http'; import { connect } from 'node:net'; import { readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'; import { join } from 'node:path';
import { openApp, tempOf, ARENA, sleep, errors } from './app.mjs';
const part = process.argv[2], N = { live: 0, off: 1, odd: 2, party: 3, match: 4 }[part]; if (N === undefined) { console.log('Which part? live, off, odd, party or match'); process.exit(1); }
const PORT = 8801 + N, DBG = 9341 + N + 10, SITE = `http://127.0.0.1:${PORT}/hearthenfell/`, NOW = JSON.parse(readFileSync(join(ARENA, 'package.json'), 'utf8')).version;
const data = join(tempOf('update-' + part), 'HearthenfellTest');
let bad = 0; const ok = (c, t) => { console.log(c ? 'ok  ' : 'BAD ', t); if (!c) bad++; };
const html = readFileSync(join(ARENA, 'public', 'index.html'), 'utf8'), as = v => html.replace(/const ARENA_VERSION = "[^"]+"/, `const ARENA_VERSION = "${v}"`).replaceAll('v' + NOW, 'v' + v);
let ver = '9.0.1', mode = '', socks = new Set(), srv = null;
const to = u => (u.startsWith('/hearthenfell') ? 8789 : 8788);
const up = () => new Promise(res => { srv = createServer((q, r) => {
  if (mode === 'hang') return;                                        // (a site that takes the call and never says anything)
  if (q.url.split('?')[0] === '/hearthenfell/') { r.writeHead(mode === '500' ? 500 : 200, { 'content-type': 'text/html; charset=utf-8' }); const h = as(ver); r.end(mode === 'half' ? h.slice(0, h.length / 2) : mode === 'hotel' ? '<html>Log in to the Wi-Fi</html>' : h); return; }
  const o = request({ host: '127.0.0.1', port: to(q.url), path: q.url, method: q.method, headers: { ...q.headers, host: '127.0.0.1:' + to(q.url) } }, a => { r.writeHead(a.statusCode, a.headers); a.pipe(r); }); o.on('error', () => { r.statusCode = 502; r.end(); }); q.pipe(o); });
  srv.on('upgrade', (q, s, head) => { const c = connect(to(q.url), '127.0.0.1', () => { c.write(`${q.method} ${q.url} HTTP/1.1\r\n` + Object.entries({ ...q.headers, host: '127.0.0.1:' + to(q.url) }).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n'); c.write(head); s.pipe(c); c.pipe(s); }); c.on('error', () => s.destroy()); s.on('error', () => c.destroy()); });
  srv.on('connection', s => { socks.add(s); s.on('close', () => socks.delete(s)); }); srv.listen(PORT, '127.0.0.1', res); });
const down = () => new Promise(r => { srv.close(r); for (const s of socks) s.destroy(); });
const wiped = new Set(), open = () => { const keep = wiped.has(part); wiped.add(part); return openApp({ site: SITE, name: 'update-' + part, port: DBG, keep }); };
const V = "(document.getElementById('ver') || {}).textContent", LOBBY = "!!window.ARENA && ARENA.state === 'title' && !document.body.classList.contains('starting')", has = v => `(${V} || '').includes('${v}')`, MSG = "document.getElementById('lobbyMsg').hidden ? '' : document.getElementById('lobbyMsg').textContent", ONLINE = "!!window.ARENA && ARENA.net.ok === true", name = 'w' + Math.random().toString(36).slice(2, 9);
const same = "window.__same === 1", keepMark = 'window.__same = 1';
try {
if (part === 'live') {
  await up(); let a = await open(); ok(await a.until(has('9.0.1'), 6000), 'opened with internet: the newest one is there by itself, on the title: ' + await a.js(V)); ok(await a.js("document.body.classList.contains('starting')"), 'and the title still waits for a press'); await a.until(ONLINE); await a.start();
  await a.js("document.getElementById('acctBtn').click()"); await sleep(400); await a.js(`document.querySelector('[data-ac=create]').click(); (() => { const f = document.getElementById('acForm').elements; f.name.value = '${name}'; f.password.value = '${name + name}'; document.querySelector('#acForm .big').click(); })()`); ok(await a.until(`document.querySelector('#acctBtn span').textContent === '${name}'`), 'online: an account made in it'); await sleep(700); await a.js("(document.querySelector('[data-ac=close]') || document.getElementById('acSkip')).click()"); await sleep(300);
  await sleep(9000); ver = '9.0.2'; ok(await a.until(has('9.0.2') + ' && ' + LOBBY, 12000), 'a new version while the lobby is open: there by itself, still in the lobby'); await sleep(900); ok((await a.js(MSG)).includes('9.0.2'), 'and it says so: ' + await a.js(MSG)); await a.shot('self-updated'); ok(await a.until(`document.querySelector('#acctBtn span').textContent === '${name}'`), 'still logged in');
  await sleep(9000); await a.js("document.querySelector('.lobby-nav [data-panel=locker]').click()"); await a.js(keepMark); ver = '9.0.3'; await sleep(7000); ok(await a.js(same), 'changing your look: it waits'); await a.js("document.getElementById('panelClose').click()"); ok(await a.until(has('9.0.3') + ' && ' + LOBBY, 5000), 'closed: updated');
  ok(await a.quit(), 'quits');
}
if (part === 'party') {
  await up(); let a = await open(); await a.until(has('9.0.1'), 6000); await a.until(ONLINE); await a.start(); await sleep(8000);
  await a.js("document.querySelector('.lobby-nav [data-panel=friends]').click()"); await sleep(400); await a.js("document.querySelector('[data-net=party]').click()"); ok(await a.until("!!document.getElementById('partyCode')"), 'a party starts'); await a.js("document.getElementById('panelClose').click()"); await a.js(keepMark); ver = '9.0.4'; await sleep(7000); ok(await a.js(same + ' && !!ARENA.net.room'), 'in a party: it waits');
  await a.js("document.querySelector('.lobby-nav [data-panel=friends]').click()"); await sleep(300); await a.js("document.querySelector('[data-net=leave]').click()"); await sleep(300); await a.js("document.getElementById('panelClose').click()"); ok(await a.until(has('9.0.4') + ' && ' + LOBBY, 6000), 'party left: updated');
  ok(await a.quit(), 'quits');
}
if (part === 'match') {
  await up(); let a = await open(); await a.until(has('9.0.1'), 6000); await a.until(ONLINE); await a.start(); await a.js("localStorage.setItem('arena.records.v2', JSON.stringify({ matches: 9, guide: 99 })); location.reload()"); await sleep(3000); await a.until(ONLINE); await a.start(); await sleep(5000);   // (somebody who has played before: a first match is the lesson, against bots)
  await a.js("document.getElementById('playBtn').click()"); ok(await a.until("ARENA.state === 'play' && ARENA.online", 30000), 'an online match starts'); await a.js(keepMark); ver = '9.0.5'; await sleep(7000); ok(await a.js(same + " && ARENA.state === 'play' && ARENA.online"), 'in a match: it waits'); await a.js("document.getElementById('pMenu').click()"); ok(await a.until(has('9.0.5') + ' && ' + LOBBY, 8000), 'back in the lobby: updated');
  ok(await a.quit(), 'quits');
}
if (part === 'off') {
  let a = await open(); console.log('     opens in ' + a.took + ' ms'); ok((await a.js(V)).includes(NOW), 'first start ever, no internet: the game that came with it: ' + await a.js(V)); await a.start(); ok(await a.js('ARENA.net.ok === false'), 'it knows there’s no server'); await a.js("document.querySelector('.lobby-nav [data-panel=friends]').click()"); await sleep(400); ok((await a.js("document.getElementById('friends').textContent")).includes('back online by itself'), 'Friends says it goes back online by itself'); await a.shot('self-friends');
  await up(); ver = NOW; ok(await a.until(ONLINE + ' && ' + LOBBY, 14000), 'internet comes, nothing newer: online by itself'); await sleep(900); ok((await a.js(MSG)).includes('back online'), 'and it says so: ' + await a.js(MSG)); await a.quit(); await down();
  a = await open(); await a.start(); await a.js("document.getElementById('playBtn').click()"); ok(await a.until("ARENA.state === 'play'"), 'no internet: a match against bots'); await a.js(keepMark); ver = '9.1.0'; await up(); await sleep(8000); ok(await a.js(same + " && ARENA.state === 'play'"), 'internet comes in the middle of it, with a new version: the match goes on'); await a.js("document.getElementById('pMenu').click()"); ok(await a.until(has('9.1.0') + ' && ' + LOBBY + ' && ' + ONLINE, 9000), 'after it: updated and online'); await a.quit(); await down();
  a = await open(); ok((await a.js(V)).includes('9.1.0'), 'no internet again: opens the version it last got: ' + await a.js(V)); await a.quit();
  mode = 'hang'; await up(); a = await open(); console.log('     opens in ' + a.took + ' ms'); ok(a.took < 6000 && (await a.js(V)).includes('9.1.0'), 'a site that never answers doesn’t hold it up'); await a.start(); await a.js("document.getElementById('playBtn').click()"); ok(await a.until("ARENA.state === 'play'", 12000), 'and a match starts'); await a.quit(); await down();
}
if (part === 'odd') {
  const put = (v, mark) => { mkdirSync(data, { recursive: true }); writeFileSync(join(data, 'game.html'), as(v)); if (!mark) rmSync(join(data, 'game.from'), { force: true }); };
  put('0.17.2'); let a = await open(); ok((await a.js(V)).includes(NOW), 'an older copy left by the first app: the one that came with this app is newer, and opens: ' + await a.js(V)); await a.quit();
  put('9.9.9'); a = await open(); ok((await a.js(V)).includes('9.9.9'), 'a newer copy left there: that one opens: ' + await a.js(V)); await a.quit();
  for (const m of ['half', 'hotel', '500']) { mode = m; ver = '9.9.10'; await up(); a = await open(); await sleep(6000); ok((await a.js(V)).includes('9.9.9'), `the site gives ${{ half: 'half a page', hotel: 'a Wi-Fi log-in page', 500: 'an error' }[m]}: ignored`); await a.quit(); await down(); }
  mode = ''; await up(); a = await open(); ok(await a.until(has('9.9.10'), 8000), 'and once it’s all right: updated'); await a.quit(); ver = '9.9.8'; a = await open(); ok(await a.until(has('9.9.8'), 8000), 'the site goes back a version: so does the app'); await a.quit(); await down(); a = await open(); ok((await a.js(V)).includes('9.9.8'), 'and it stays there with no internet: ' + await a.js(V)); await a.quit();
  // something holds the file (a virus scanner) while the new version comes in
  ver = '9.9.11'; const hold = spawn('powershell', ['-NoProfile', '-Command', "$f = [IO.File]::Open('" + join(data, 'game.html') + "', 'Open', 'Read', 'Read'); 'held'; Start-Sleep 5; $f.Close()"], { stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => hold.stdout.once('data', r)); await up(); a = await open(); ok(await a.until(has('9.9.11'), 5000), 'the copy on the disk is held by another program: the new version plays anyway'); await sleep(7000); await a.quit(); await down(); a = await open(); ok((await a.js(V)).includes('9.9.11'), 'and it was kept once the file was free: ' + await a.js(V)); await a.quit();
  writeFileSync(join(data, 'game.html'), 'broken'); a = await open(); ok((await a.js(V)).includes(NOW), 'a broken copy on the disk: the one that came with the app opens'); await a.quit();
}
} catch (e) { ok(false, 'stopped: ' + e.message); }
console.log('page errors', errors.length, errors.slice(0, 2)); process.exit(bad || errors.length ? 1 : 0);
