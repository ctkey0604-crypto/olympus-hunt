// Does the ping climb in the Windows program? (Connor, 31 Dec 2026: 27000 on good internet.) A minute online on this computer's own server, where the true answer is a few milliseconds: at full speed, and slowed to
// about 30 pictures a second as on a weak computer. First 0.22.0, where it should climb when slowed (or this shows nothing), then the version in public/windows/, which must not. About five minutes, nothing on the screen.
//   npx wrangler dev --port 8789       (in arena/, in another window)
//   node windows/test/ping_watch.mjs [the .exe] [the commit to compare with: b780995]
import { execFileSync } from 'node:child_process'; import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { brotliDecompressSync } from 'node:zlib'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { start, sleep, ARENA } from './native.mjs'; const exe = process.argv[2] || '', OLD = process.argv[3] || 'b780995', SECS = 60, SITE = 'http://127.0.0.1:8789/hearthenfell/', dir = mkdtempSync(join(tmpdir(), 'hearth-ping-')); let bad = 0;
const page = (name, bin) => { const f = join(dir, name + '.html'); writeFileSync(f, brotliDecompressSync(bin)); return f; };
const pages = [['0.22.0', page('old', execFileSync('git', ['show', OLD + ':arena/public/windows/game.bin'], { cwd: ARENA, maxBuffer: 1 << 26 }))], ['this one', page('new', readFileSync(join(ARENA, 'public', 'windows', 'game.bin')))]];
async function go(name, file, slow) { const g = await start({ size: '1920x1080', exe, page: file, site: SITE }); try {
  await sleep(1500); await g.js("localStorage.setItem('arena.records.v2', JSON.stringify({ matches: 9, guide: 99 })); setTimeout(() => location.reload(), 50); 1"); await sleep(2500); if (!(await g.until('ARENA.net.ok === true', 9000))) throw new Error('no server: npx wrangler dev --port 8789');
  for (let i = 0; i < 5 && await g.js("!document.getElementById('startScreen').hidden"); i++) { await g.click(960, 300); await sleep(700); } await g.js("document.getElementById('account').hidden = true; document.getElementById('menu').inert = false; 1"); await sleep(400);
  await g.js("document.querySelector('.lobby-nav [data-panel=friends]').click()"); await sleep(500); await g.js("document.querySelector('[data-net=party]').click()"); if (!(await g.until("!!document.getElementById('partyCode')", 9000))) throw new Error('no party'); await sleep(300);
  await g.js("document.getElementById('playBtn').click()"); if (!(await g.until("ARENA.state === 'play' && ARENA.m && ARENA.m.phase === 'live' && !!ARENA.online", 30000))) throw new Error('no match: ' + await g.js("ARENA.state + ' ' + !!ARENA.online"));
  await g.js(`(() => { window.PICS = 0; const f = () => { PICS++; const till = performance.now() + ${slow}; while (performance.now() < till); requestAnimationFrame(f); }; requestAnimationFrame(f); return 1; })()`);
  const L = [], t0 = Date.now(); while (Date.now() - t0 < SECS * 1000) { await sleep(10000); L.push(await g.js('ARENA.online ? ARENA.net.ping : -1')); } const fps = (await g.js('PICS')) / ((Date.now() - t0) / 1000);
  console.log(`${name.padEnd(28)} ${fps.toFixed(0)} pictures a second · ping every 10 s: ${L.join('  ')} ms`); return L;
} catch (e) { bad++; console.log(name, 'DID NOT RUN:', String(e.message).slice(0, 300)); return null; } finally { await g.stop(); } }
const R = {}; for (const [v, file] of pages) for (const [how, slow] of [['full speed', 0], ['slowed', 30]]) R[v + how] = await go(`${v}, ${how}`, file, slow);
if (!bad) { const top = L => Math.max(...L.slice(-3)), climbs = top(R['0.22.0slowed']) > 1000, lost = [...R['this onefull speed'], ...R['this oneslowed']].some(p => p < 0), high = Math.max(top(R['this onefull speed']), top(R['this oneslowed']));
  if (!climbs) { bad++; console.log('PROVES NOTHING: 0.22.0 did not climb here either'); } if (lost || high > 250) { bad++; console.log(`PROBLEM: this version ${lost ? 'lost its line' : 'reached ' + high + ' ms'}`); } if (!bad) console.log(`all good: 0.22.0 climbed to ${top(R['0.22.0slowed'])} ms, this one stayed under ${high + 1}`); }
process.exit(bad ? 1 : 0);
