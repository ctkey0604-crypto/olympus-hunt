// How busy each of the browser's threads is in a match (Linux), so what runs beside the game (sound, music, the browser's own drawing) shows too:
// a cheap Chromebook has two slow cores for all of it.   node tools/threads.mjs [page or address] [--secs 8] [--mute]
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { readdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'), opt = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : +process.argv.splice(i, 2)[1]; };
const secs = opt('secs', 8), mi = process.argv.indexOf('--mute'), mute = mi > 0 && !!process.argv.splice(mi, 1), file = process.argv[2] || 'public/index.html', sleep = ms => new Promise(r => setTimeout(r, ms));
const srv = await chromium.launchServer(), b = await chromium.connect(srv.wsEndpoint()), p = await b.newPage({ viewport: { width: 1366, height: 681 } }), root = srv.process().pid;
await p.addInitScript(mute => { localStorage.setItem('arena.guide', 'done'); if (mute) delete window.AudioContext; }, mute); await p.goto(/^http/.test(file) ? file : pathToFileURL(file).href); await sleep(900);
for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 800 }).catch(() => {}); await sleep(500); }
const cpu = () => { const o = {}, kids = {}; for (const d of readdirSync('/proc')) if (/^\d+$/.test(d)) try { const s = readFileSync(`/proc/${d}/stat`, 'utf8'); (kids[s.slice(s.lastIndexOf(')') + 2).split(' ')[1]] ||= []).push(+d); } catch { /* gone */ }
  const go = id => { try { const cmd = readFileSync(`/proc/${id}/cmdline`, 'utf8'), kind = (cmd.match(/--type=([\w-]+)/) || [0, 'browser'])[1] + (/audio/.test(cmd) && /utility/.test(cmd) ? '(audio)' : ''); for (const t of readdirSync(`/proc/${id}/task`)) { const s = readFileSync(`/proc/${id}/task/${t}/stat`, 'utf8'), nm = s.slice(s.indexOf('(') + 1, s.lastIndexOf(')')), f = s.slice(s.lastIndexOf(')') + 2).split(' '); o[`${kind}/${+t === id ? 'main' : nm}/${t}`] = (+f[11] + +f[12]) * 10; } } catch { /* gone */ } for (const k of kids[id] || []) go(k); }; go(root); return o; };
const run = async what => { const a = cpu(); await sleep(secs * 1000); const z = cpu(), by = {}; for (const k in z) { const n = k.slice(0, k.lastIndexOf('/')); by[n] = (by[n] || 0) + z[k] - (a[k] || 0); }
  console.log(`${what}: ${Object.entries(by).sort((x, y) => y[1] - x[1]).filter(x => x[1] > secs * 4).map(([k, v]) => `${k} ${(v / secs / 10).toFixed(1)}%`).join(' · ')}`); };
await run('the lobby'); await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play', null, { timeout: 30000 });
await run('a match, its first seconds'); await sleep(4000); await run('later on');
await b.close(); await srv.close();
