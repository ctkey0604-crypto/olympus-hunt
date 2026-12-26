// How long a frame takes on a slow phone, for a fair comparison of two builds: the same busy moment of the same match,
// held still, with your fighter pushed to and fro so the camera moves. The two are measured in turns, on an otherwise idle
// computer. (An emulated phone: no real graphics chip, 60 Hz.)
// The middle turn counts, not the average: something else on the computer slows one now and then.
//   node tools/bench_view.mjs old/public/index.html public/index.html [more.html ...] [--rate 6] [--turns 5] [--secs 2] [--seed 0.32: a snowy map] [--late 300: played on to that second first] [--calm: a quiet walk, nobody near] [--mechs: three Golems in the fight, in builds that have them; or only for one file: path/index.html+mechs]
// The pages waiting their turn are frozen: they used to go on drawing, and in a slow turn their work was counted as this one's.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const opt = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : +process.argv.splice(i, 2)[1]; };
const late = opt('late', 0);                            // (--late 300: the match is played on to that second first, by bots, so the forts are built up)
const seed = opt('seed', 0.3);                          // (which map: 0.3 is green, 0.32 snow)
const calm = process.argv.includes('--calm') && !!process.argv.splice(process.argv.indexOf('--calm'), 1), allMechs = process.argv.includes('--mechs') && !!process.argv.splice(process.argv.indexOf('--mechs'), 1), rate = opt('rate', 6), turns = opt('turns', 5), secs = opt('secs', 2), files = process.argv.slice(2), mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1], sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch();
async function open(name) {
  const file = name.replace(/\+(mechs|mortars|man|spells|skins)$/, ''), skins = name.endsWith('+skins'), mechs = allMechs || skins || name.endsWith('+mechs'), man = name.endsWith('+man'), mortars = man || name.endsWith('+mortars'), spells = skins || name.endsWith('+spells');   // (+man: those, and you at a mortar aiming, with the wider view)
  const ctx = await b.newContext({ ...devices['Pixel 7 landscape'] }), p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERROR', e.message)); p.on('console', c => { if (c.type() === 'error') console.log('ERROR (the numbers below are no good)', c.text().slice(0, 300)); });
  await p.addInitScript(pick => { window.pick = pick; let s = 5; window.same = true; Math.random = () => { if (window.same) return window.pick; s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }, seed);
  let url = file; if (late) { const h = readFileSync(file, 'utf8'), cut = h.lastIndexOf('})();'); url = join(mkdtempSync(join(tmpdir(), 'bench')), 'page.html'); writeFileSync(url, h.slice(0, cut) + 'window.MOD={match:__shared_match_js,bots:__shared_bots_js};\n' + h.slice(cut)); }
  await p.goto(pathToFileURL(url).href ); await sleep(900);
  for (let i = 0; i < 3 && await p.isVisible('#startScreen'); i++) { await p.tap('#startScreen', { timeout: 800 }).catch(() => {}); await sleep(700); }
  await p.evaluate(() => document.querySelector('#playBtn').click()); await p.waitForFunction(() => window.ARENA.state === 'play');
  await p.evaluate(() => { window.same = false; });                // (until here Math.random gave one number: the same map in every build)
  await p.waitForFunction(() => window.ARENA.soundTest.TAKES.size > 40, null, { timeout: 30000 });   // (the sounds are recorded in the background first)
  await p.touchscreen.tap(300, 200);
  if (late) console.log(name.slice(-30), await p.evaluate(s => { const m = window.ARENA.m, me = window.ARENA.me, t0 = performance.now(); let n = 0; while (m.time < s && m.phase !== 'over') { MOD.match.stepMatch(m, MOD.bots.botInputs(m, {})); me.hp = me.maxHp; n++; } const L = Object.values(m.builds); return `at ${m.time.toFixed(0)} s: ${L.length} buildings, ${L.filter(b => b.team === me.team).length} of yours · the match and its bots ${((performance.now() - t0) / n).toFixed(3)} ms a tick`; }, late));
  await p.evaluate(({ calm, mechs, mortars, man, spells, skins }) => {
    const G = window.ARENA, m = G.m, me = G.me; m.phase = 'live'; m.countdown = 0; m.liveT = m.time;
    const h = Object.values(m.builds).find(b => b.kind === 'hearth' && b.team === me.team) || m.map.forts[me.team], x0 = h.tx * 16 + 8, y0 = h.ty * 16 + 40;
    m.fighters.forEach((f, i) => { const a = i * 2.4, d = 14 + 5 * i; f.x = f.px = x0 + Math.cos(a) * d; f.y = f.py = y0 + Math.sin(a) * d * 0.6; f.moving = true; f.shieldT = 0; if (calm && f !== me) { f.x = f.px = x0 + 900; } });
    if (!calm) [[-60, 0], [50, 30], [10, -40]].forEach(([x, y], i) => m.fires.push({ id: 900 + i, x: x0 + x, y: y0 + y, r: 22, t: 1, max: 1, team: 1, owner: 0, acc: 0 }));
    if (mechs && m.cfg.mech) m.fighters.filter(f => f !== me).filter((f, i) => i % 6 === 0).slice(0, 3).forEach((f, i) => { f.mech = { hp: 1500 - i * 400, max: 2600, boltT: 1e9, wakeT: 0 }; f.r = 11; f.x = f.px = x0 + [-50, 45, 5][i]; f.y = f.py = y0 + [10, 20, -45][i]; f.aim = [0, 3, 1.6][i]; });
    // (file.html+skins: +spells and +mechs with every one of the 18 in an aura and skins, swinging twice a second, and a dozen arrows about)
    if (skins) { m.fighters.forEach((f, i) => { f.look = { ...f.look, skins: [1 + i % 10, 1 + i % 10, 1 + (i + 9) % 10, 1 + i % 10, 1 + i % 9, 1 + i % 13, 1 + i % 12] }; if (f.mech) f.mech.skin = 1 + i % 10; }); Object.values(m.builds).forEach((b, i) => { b.by = m.fighters[i % 18].id; }); }
    const sk = skins ? { skin: 10 } : {}, x = me.x, y = me.y; let n = 0;
    window.hfPause(); document.getElementById('pause').style.display = 'none'; G.recs = [];
    // (file.html+mortars: three shells in the air and three bursts, all the time: far more than a match ever has)
    const three = mortars ? [0, 1, 2] : [], shells = three.map(i => ({ id: 9e5 + i, kind: 'mortar', high: true, owner: 0, team: (me.team + 1) % 3, max: 0.8, dodged: [], fx: x + 90 - i * 60, fy: y - 50 + i * 20, tx: x - 60 + i * 60, ty: y + 30 - i * 30 })), booms = three.map(i => ({ x: x - 70 + i * 70, y: y - 30 + i * 25, r: 32, max: 0.42, star: true }));
    m.projectiles.push(...shells);
    const fall = () => {
      shells.forEach((q, i) => { const k = ((n + i * 16) % 48) / 48; q.life = q.max * (1 - k); q.vx = (q.tx - q.fx) / q.max; q.vy = (q.ty - q.fy) / q.max; q.x = q.px = q.fx + (q.tx - q.fx) * k; q.y = q.py = q.fy + (q.ty - q.fy) * k; });
      booms.forEach((o, i) => { o.life = o.max * (1 - ((n + i * 8) % 25) / 25) + 0.001; if (!G.fx.booms.includes(o)) G.fx.booms.push(o); });
    };
    // (file.html+spells: a Fireball going off twice a second, a frost, a mending and a ward, all the time)
    const arrows = skins ? m.fighters.slice(0, 12).map((f, i) => ({ id: 95e4 + i, kind: 'arrow', owner: f.id, team: f.team, vx: 400 * Math.cos(i), vy: 400 * Math.sin(i), life: 9, max: 9, dodged: [], x: x - 90 + i * 16, y: y + 30 - i * 5, px: x - 90 + i * 16, py: y + 30 - i * 5 })) : []; m.projectiles.push(...arrows);
    const swings = () => { m.fighters.forEach((f, i) => { if ((sn + i * 5) % 30 === 0) G.fx.slashes.push({ x: f.x, y: f.y, aim: i, w: ['sword', 'axe', 'scythe', 'spear', 'mace', 'dagger'][i % 6], side: i % 2 ? 1 : -1, age: 0, max: [7, 8, 9, 10, 11, 12, 6].includes(1 + i % 13) ? 0.42 : 0.14, skin: f.look.skins[5], col: '#9bbb55' }); }); };
    let sn = 0; const cast = () => {
      sn++; if (skins) swings(); const F = G.fx, on = { id: me.id }; me.wardT = m.time + 3;
      if (sn % 30 === 1) { F.spells.push({ k: 'fireball', x: x + 60, y, r: 36, turn: sn % 6, life: 0.95, max: 0.95, ...sk }); F.booms.push({ x: x + 60, y: y - 6, r: 40, life: 0.42, max: 0.42 }); for (let i = 0; i < 4; i++) F.booms.push({ x: x + 60 + Math.cos(i * 1.7) * 29, y: y - 6 + Math.sin(i * 1.7) * 20, r: 15, life: 0.35 + i * 0.06, max: 0.26 }); }
      if (sn % 60 === 5) F.spells.push({ k: 'frost', x: x - 20, y, life: 1.6, max: 1.6, ...sk }, { k: 'mend', x: x - 50, y: y + 20, life: 1, max: 1, ...sk });
    };
    const go = () => { n++; if (mortars) fall(); if (spells) cast(); if (man) { me.act = { type: 'man', t: 1, id: -1, i: -1, x: me.x, y: me.y - 20, ready: 1e9, still: true }; Object.assign(G.input.toss, { id: 1, act: 'cast', dragged: true, x: 40, y: -30 }); } me.x = me.px = x + Math.sin(n / 40) * 40; me.y = me.py = y + Math.cos(n / 55) * 25; requestAnimationFrame(go); }; go();
  }, { calm, mechs, mortars, man, spells, skins });
  return { ctx, p, cdp: await ctx.newCDPSession(p), turns: [], by: {} };
}
const S = []; for (const f of files) S.push(await open(f));
if (late) await sleep(9000);   // (every page's sounds recorded first: the first one opened had a head start, and looked a quarter quicker for it)
for (let k = 0; k < turns; k++) for (const s of S) {
  for (const o of S) if (o !== s) await o.cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
  await s.cdp.send('Page.setWebLifecycleState', { state: 'active' }); await s.p.bringToFront(); await s.cdp.send('Emulation.setCPUThrottlingRate', { rate }); await sleep(400);
  s.by = {};
  const ev = [], add = d => ev.push(...d.value); s.cdp.on('Tracing.dataCollected', add);
  await s.cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'toplevel'] } });
  const t = await s.p.evaluate(s => new Promise(d => { const t = []; let l = 0; const t0 = performance.now(); const go = n => { if (l) t.push(n - l); l = n; n - t0 < s * 1000 ? requestAnimationFrame(go) : d(t); }; console.timeStamp('bench'); requestAnimationFrame(go); }), secs);
  const done = new Promise(r => s.cdp.once('Tracing.tracingComplete', r)); await s.cdp.send('Tracing.end'); await done; s.cdp.off('Tracing.dataCollected', add);
  await s.cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const mark = ev.find(e => e.name === 'TimeStamp' && e.args.data && e.args.data.message === 'bench'), main = mark.pid + ':' + mark.tid, stack = [];
  for (const e of ev.filter(e => e.ph === 'X' && e.dur && e.pid + ':' + e.tid === main).sort((x, y) => x.ts - y.ts || y.dur - x.dur)) {
    while (stack.length && stack[stack.length - 1].end <= e.ts) stack.pop();
    if (stack.length) s.by[stack[stack.length - 1].name] -= e.dur;
    s.by[e.name] = (s.by[e.name] || 0) + e.dur; stack.push({ end: e.ts + e.dur, name: e.name });
  }
  const n = t.length, by = Object.fromEntries(Object.entries(s.by).map(([k, v]) => [k, v / 1000 / n])); t.sort((a, b) => a - b);
  s.turns.push({ by, fps: 1000 * n / t.reduce((a, v) => a + v, 0), p95: t[Math.floor(n * 0.95)], all: Object.values(by).reduce((a, v) => a + v, 0) });
}
S.forEach((s, i) => {
  const keys = Object.keys(s.turns[0].by).sort((a, b) => s.turns[0].by[b] - s.turns[0].by[a]).slice(0, 7);
  console.log(`${files[i].split('/').slice(-3).join('/')}: ${mid(s.turns.map(t => t.fps)).toFixed(1)} fps, 95th percentile ${mid(s.turns.map(t => t.p95)).toFixed(0)} ms, busy ${mid(s.turns.map(t => t.all)).toFixed(1)} ms a frame: ` + keys.map(k => `${k} ${mid(s.turns.map(t => t.by[k] || 0)).toFixed(2)}`).join(' · ') + `\n    each turn: ${s.turns.map(t => `${t.fps.toFixed(0)} fps ${t.all.toFixed(1)} ms`).join(', ')}`);
});
await b.close();
