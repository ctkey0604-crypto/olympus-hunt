// Closing a menu: it fades out at the size it was, with what was in it, and nothing's left over. On a phone and a laptop.
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
let bad = 0; const ok = (v, what) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what); };
const b = await chromium.launch();
await Promise.all([['phone', devices['Pixel 7 landscape']], ['laptop', { viewport: { width: 1366, height: 768 } }]].map(async ([n, d]) => {
  const p = await (await b.newContext(d)).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => localStorage.setItem('arena.guide', 'done')); await p.goto(process.argv[2] || 'file://' + new URL('../public/index.html', import.meta.url).pathname); await p.waitForTimeout(700);
  for (let i = 0; i < 6 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 700 }).catch(() => {}); await p.waitForTimeout(400); }
  for (const k of ['locker', 'crates', 'friends']) for (const how of ['x', 'escape']) {
    const r = await p.evaluate(async ([k, how]) => {
      const P = document.querySelector('#lobbyPanel'), B = document.querySelector(`.lobby-nav [data-panel=${k}]`) || document.querySelector(`[data-panel=${k}]`), wait = ms => new Promise(r => setTimeout(r, ms));
      B.click(); await wait(400); const size = () => P.offsetWidth + 'x' + P.offsetHeight + ':' + P.scrollHeight, was = size(), seen = new Set(), fade = [];
      if (how === 'x') document.querySelector('#panelClose').click(); else dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      for (const t0 = performance.now(); performance.now() - t0 < 600 && !P.hidden;) { seen.add(size()); fade.push(+getComputedStyle(P).opacity); await new Promise(requestAnimationFrame); }
      return { was, seen: [...seen], hidden: P.hidden, open: P.dataset.open, fade: fade.length && Math.min(...fade), side: !document.querySelector('#menu').classList.contains('panel-open') && !document.querySelector('#menu').dataset.page };
    }, [k, how]);
    ok(r.seen.every(s => s === r.was) && r.hidden && !r.open && r.side && r.fade < 0.9, `${n}: ${k} (${how}) fades out whole${r.seen.every(s => s === r.was) ? '' : ': ' + r.was + ' became ' + r.seen.join(', ')}`);
  }
  // swapping Duos, Squads and Sixes: you and the ground you stand on stay where they are, every frame (it jumped 11 to 20 px: Connor, 25 Dec)
  await p.waitForTimeout(1300);
  const jump = await p.evaluate(async () => {
    const at = () => ['#lobbyBg', '.lobby-play', '#playBtn', '#spots .add'].map(s => { const q = document.querySelector(s); if (!q) return ''; const e = q.getBoundingClientRect(); return Math.round(e.x) + ',' + Math.round(e.y) + ',' + Math.round(e.width); }).join(' '), was = at(), seen = new Set([was]);
    for (const k of [0, 1, 2, 0, 2]) { document.querySelectorAll('#modePick button')[k].click(); for (let i = 0; i < 12; i++) { await new Promise(requestAnimationFrame); seen.add(at()); } }
    return [...seen];
  });
  ok(jump.length === 1, `${n}: swapping modes moves nothing on the stage${jump.length > 1 ? ': ' + jump.join(' | ') : ''}`);
  // no match runs behind the lobby: your fort does the showing, and costs next to nothing
  { const r = await p.evaluate(async () => { const G = window.ARENA, c = document.querySelector('#lobbyBg'), shot = () => c.toDataURL().length, a = shot(); await new Promise(q => setTimeout(q, 700)); return [G.m === null, c.width, a !== shot()]; }); ok(r[0] && r[1] < 700 && r[2], `${n}: your fort by the fire, alive, and no match behind it (${r[1]} pixels wide)`);
  }
  // closed and opened again at once: open, and it stays
  const q = await p.evaluate(async () => { const P = document.querySelector('#lobbyPanel'), B = document.querySelector('.lobby-nav [data-panel=locker]'), C = document.querySelector('.lobby-nav [data-panel=crates]'), X = document.querySelector('#panelClose'), wait = ms => new Promise(r => setTimeout(r, ms)); B.click(); await wait(300); X.click(); X.click(); await wait(60); C.click(); await wait(500); return !P.hidden && P.dataset.open === 'crates' && +getComputedStyle(P).opacity === 1; });
  ok(q, n + ': another opened while one fades stays open'); ok(!errs.length, n + ': no errors ' + errs.join(' | '));
}));
await b.close(); console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
