// The lands: node test/land_check.mjs. The rules side of the maps (green and snow), then both on a page: no errors, and what it costs to paint them.
import { generateMap, T, TILE_FLAGS, F } from '../src/shared/map.js';
import { makeConfig } from '../src/shared/config.js';
import { createMatch, stepMatch } from '../src/shared/match.js';
import { botInputs } from '../src/shared/bots.js';
import { keyframe, fromKeyframe } from '../src/shared/net.js';
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
let bad = 0; const ok = (v, what) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what); }, cfg = land => makeConfig({ land });
const sum = m => m.tiles.reduce((h, v) => (Math.imul(h, 31) + v) | 0, 7), solid = (m, i) => TILE_FLAGS[m.tiles[i]] & F.SOLID;
let snow = 0, dunes = 0, same = 0, cut = 0, ice = 0, lost = 0; const N = 60;
for (let s = 1; s <= N; s++) {
  const a = generateMap(s * 7919, cfg('any')), b = generateMap(s * 7919, cfg(a.land)), g = generateMap(s * 7919, cfg('green')), w = generateMap(s * 7919, cfg('snow')), e = generateMap(s * 7919, cfg('desert')); snow += a.land === 'snow'; dunes += a.land === 'desert'; if (sum(e) !== sum(g)) lost++; same += sum(a) === sum(b) && a.land === b.land;
  if (w.tiles.some((v, i) => v === T.SAND)) ice++;
  if (JSON.stringify(g.forts.map(f => [f.tx, f.ty])) !== JSON.stringify(w.forts.map(f => [f.tx, f.ty]))) lost++;
  const seen = new Uint8Array(w.n * w.n), st = [(w.n >> 1) * w.n + (w.n >> 1)]; seen[st[0]] = 1; while (st.length) { const i = st.pop(); for (const j of [i + 1, i - 1, i + w.n, i - w.n]) if (j >= 0 && j < seen.length && !seen[j] && !solid(w, j)) { seen[j] = 1; st.push(j); } }
  if (w.forts.some(f => !seen[(f.ty + 2) * w.n + f.tx]) || w.chests.some(c => !seen[c.ty * w.n + c.tx])) cut++;
}
ok([snow, dunes, N - snow - dunes].every(q => q > N * 0.2 && q < N * 0.5), `about a third each: ${N - snow - dunes} green, ${snow} snow, ${dunes} desert`); ok(same === N, 'the same seed always makes the same one'); ok(ice > N * 0.9, `ponds freeze (${ice} of ${N} have ice to walk on)`); ok(!lost, 'the forts stand in the same places, and the desert is laid out like the green'); ok(!cut, 'every fort and chest in the snow can be reached');
{ const m = createMatch({ seed: 11, cfg: cfg('snow') }), k = fromKeyframe(JSON.parse(JSON.stringify(keyframe(m)))); ok(k.map.land === 'snow' && k.map.tiles.length === m.map.tiles.length, 'online, the page is told which'); for (let i = 0; i < 3600; i++) stepMatch(m, botInputs(m, {})); ok(m.fighters.every(f => Number.isFinite(f.x)) && m.fighters.some(f => f.moving), 'bots play a minute on it'); }
const b = await chromium.launch(), errs = [];
await Promise.all(['green', 'snow', 'desert'].map(async land => {
  const p = await (await b.newContext({ ...devices['Pixel 7 landscape'] })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', c => { if (c.type() === 'error') errs.push(c.text().slice(0, 200)); });
  let v = 0.3; while (generateMap((v * 2 ** 31) | 0, cfg('any')).land !== land) v += 0.01;
  await p.addInitScript(v => { window.same = v; const R = Math.random; Math.random = () => window.same || R(); localStorage.setItem('arena.guide', 'done'); }, v);
  await p.goto('file://' + new URL('../public/index.html', import.meta.url).pathname); await p.waitForTimeout(900); for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await p.tap('#startScreen').catch(() => {}); await p.waitForTimeout(400); }
  if (land === 'green') { const was = await p.evaluate(() => { window.same = 0; window.ARENA.landAt = 0; return window.ARENA.m.map.land; }); await p.waitForTimeout(4500); ok(await p.evaluate(w => window.ARENA.m.map.land !== w && window.ARENA.time - window.ARENA.fadeT > 2.8, was), 'the lobby melts into the next land'); await p.evaluate(v => { window.same = v; }, v); }
  await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play');
  await p.evaluate(() => { window.same = 0; const G = window.ARENA, m = G.m; m.phase = 'live'; m.countdown = 0; m.liveT = m.time; }); await p.waitForTimeout(400);
  // a tree falls, a rock breaks, a boom: everything the land has its own look for
  await p.evaluate(() => { const G = window.ARENA, m = G.m, me = G.me, M = m.map; me.shieldT = 99; const near = [6, 7].map(t => { let best = -1, d = 1e9; for (let i = 0; i < M.tiles.length; i++) if (M.tiles[i] === t) { const x = i % M.n, y = (i - x) / M.n; if (Math.min(x, y, M.n - 1 - x, M.n - 1 - y) < 3) continue; const q = Math.hypot(x * 16 - me.x, y * 16 - me.y); if (q < d) { d = q; best = i; } } return best; });
    const x = near[0] % M.n, y = (near[0] - x) / M.n; me.x = me.px = x * 16 + 8; me.y = me.py = y * 16 + 26; for (const i of near) M.worn[i] = 60000; G.near = near; });
  await p.keyboard.down('KeyW'); for (let i = 0; i < 6; i++) { await p.keyboard.press('Space'); await p.waitForTimeout(250); } await p.keyboard.up('KeyW');
  ok(await p.evaluate(l => window.ARENA.m.map.land === l && document.body.classList.contains('pale') === (l !== 'green'), land), land + ': a match on it'); await p.screenshot({ path: `test/shots/land_${land}.png` });
}));
ok(!errs.length, 'no errors ' + errs.slice(0, 2).join(' | ')); await b.close(); console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
