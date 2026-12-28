// node tools/looks/shoot.mjs <page> <out folder> [look,look,…|today] [w h] : each look's lobby and match screen, in the real game. (Put the name "Player" in the pictures, nobody's own.)
import { createRequire } from 'node:module'; import { pathToFileURL, fileURLToPath } from 'node:url'; import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright'), [file, out, which = 'today,fireside,timber,banners', w = '1920', h = '1080'] = process.argv.slice(2), here = dirname(fileURLToPath(import.meta.url)), sleep = ms => new Promise(r => setTimeout(r, ms));
const src = readFileSync(file, 'utf8'), cut = src.lastIndexOf('})();'), page = join(mkdtempSync(join(tmpdir(), 'look')), 'page.html');
writeFileSync(page, src.slice(0, cut) + 'window.MOD={art:__client_art_js,body:__client_body_js,parts:__client_parts_js,data:__shared_data_js};\n' + src.slice(cut));
const b = await chromium.launch({ args: ['--mute-audio'] }), ctx = await b.newContext({ viewport: { width: +w, height: +h }, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36 HearthenfellApp/2.0' });
await Promise.all(which.split(',').map(async id => {
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto(pathToFileURL(page).href); await p.waitForFunction(() => window.ARENA); await sleep(1500);
  for (let i = 0; i < 4 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 900 }).catch(() => {}); await sleep(700); } await p.evaluate(() => { const g = document.getElementById('fsGate'); if (g) g.hidden = true; });
  if (id !== 'today') { await p.addScriptTag({ content: readFileSync(join(here, 'scene.js'), 'utf8') }); await p.addScriptTag({ content: readFileSync(join(here, 'looks.js'), 'utf8') });
    const cost = await p.evaluate(id => { MOD.lookFrame = lookPerson(MOD); const L = wearLook(id, 'lobby'), F = [{ hat: 2, hair: 3 }, { hat: 5, hair: 1 }], S = window.SC = lookScene(MOD, { fire: L.fire, friends: [] }); document.getElementById('lkMe').firstChild.textContent = 'Player';
      const at = (x, y, t, c) => { const e = document.createElement('b'); e.textContent = t; e.className = c || ''; e.style.left = x * S.px + 'px'; e.style.top = y * S.px + 'px'; document.getElementById('lkSpots').append(e); }; at(S.fx - 31, S.fy + 13, 'Player'); at(S.fx + 44, S.fy - 5, 'Invite', 'add'); at(S.fx - 53, S.fy - 27, 'Invite', 'add'); return S.cost().toFixed(2); }, id); console.log(id, 'lobby scene, ms a frame:', cost); await sleep(400); }
  await p.screenshot({ path: join(out, `look-${id}-lobby.png`) });
  await p.evaluate(() => { if (window.SC) SC.stop(); const r = Math.random; let n = 0; Math.random = () => (n++ ? r() : 0.31); document.getElementById('playBtn').click(); setTimeout(() => { Math.random = r; }, 900); });
  await p.waitForFunction(() => window.ARENA.state === 'play' && window.ARENA.m && window.ARENA.m.phase === 'live', null, { timeout: 20000 }).catch(() => {});
  await p.evaluate(() => { const G = ARENA, m = G.m, me = G.me, f = m.map.forts[me.team]; [46, 38, 27].forEach((s, i) => { m.teams[i].score = s; }); m.liveT = m.time - 400; me.weapons = [{ w: 'sword', r: 1 }, { w: 'bow', r: 0 }]; me.coins = 145; me.wood = 60; me.stone = 25; me.armor = 45; me.hp = Math.round(me.maxHp * 0.72); me.herbs = me.herb = 2; me.elixirs = me.elixir = 1; me.x = me.px = f.x + 34; me.y = me.py = f.y + 58;
    const near = m.fighters.filter(x => x !== me); near.forEach((g, i) => { g.ctrl = 'none'; if (i < 6) { g.x = g.px = me.x + [60, -46, 74, 96, -90, 30][i]; g.y = g.py = me.y + [-8, 22, 26, 2, -10, 48][i]; g.weapons = [{ w: ['axe', 'spear', 'sword', 'mace', 'bow', 'dagger'][i], r: 0 }, null]; } }); });
  await sleep(1400); if (id !== 'today') await p.evaluate(id => { wearLook(id, 'match'); }, id); await p.evaluate(() => { if (window.HF_GFX) { HF_GFX.hour = 0.35; } }); await sleep(900);
  await p.evaluate(id => { if (id !== 'today') wearLook(id, 'match'); }, id); await p.screenshot({ path: join(out, `look-${id}-match.png`) }); console.log(id, errs.length ? errs.slice(0, 2) : 'no errors', await p.evaluate(() => { const me = ARENA.me; return Object.keys(me).filter(k => /herb|elix|weap/i.test(k)).join(' '); })); await p.close();
}));
await b.close();
