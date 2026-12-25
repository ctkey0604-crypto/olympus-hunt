// Closing a menu: it fades out at the size it was, with what was in it, and nothing's left over. On a phone and a laptop.
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
let bad = 0; const ok = (v, what) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what); };
const b = await chromium.launch();
await Promise.all([['phone', devices['Pixel 7 landscape']], ['laptop', { viewport: { width: 1366, height: 768 } }]].map(async ([n, d]) => {
  const p = await (await b.newContext(d)).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => localStorage.setItem('arena.guide', 'done')); await p.goto(process.argv[2] || 'file://' + new URL('../public/index.html', import.meta.url).pathname); await p.waitForTimeout(700);
  for (let i = 0; i < 6 && await p.isVisible('#startScreen'); i++) { await p.click('#startScreen', { timeout: 700 }).catch(() => {}); await p.waitForTimeout(400); }
  for (const k of ['locker', 'crates', 'friends', 'howto', 'settings', 'progress']) for (const how of ['x', 'again']) {
    const r = await p.evaluate(async ([k, how]) => {
      const P = document.querySelector('#lobbyPanel'), B = document.querySelector(`.lobby-nav [data-panel=${k}]`) || document.querySelector(`[data-panel=${k}]`), wait = ms => new Promise(r => setTimeout(r, ms));
      B.click(); await wait(400); const size = () => P.offsetWidth + 'x' + P.offsetHeight + ':' + P.scrollHeight, was = size(), seen = new Set(), fade = [];
      if (how === 'x') document.querySelector('#panelClose').click(); else B.click();
      for (const t0 = performance.now(); performance.now() - t0 < 600 && !P.hidden;) { seen.add(size()); fade.push(+getComputedStyle(P).opacity); await new Promise(requestAnimationFrame); }
      return { was, seen: [...seen], hidden: P.hidden, open: P.dataset.open, fade: fade.length && Math.min(...fade), side: !!document.querySelector('.lobby-side #levelCard') };
    }, [k, how]);
    ok(r.seen.every(s => s === r.was) && r.hidden && !r.open && r.side && r.fade < 0.9, `${n}: ${k} (${how}) fades out whole${r.seen.every(s => s === r.was) ? '' : ': ' + r.was + ' became ' + r.seen.join(', ')}`);
  }
  // closed and opened again at once: open, and it stays
  const q = await p.evaluate(async () => { const P = document.querySelector('#lobbyPanel'), B = document.querySelector('.lobby-nav [data-panel=locker]'), C = document.querySelector('.lobby-nav [data-panel=crates]'), X = document.querySelector('#panelClose'), wait = ms => new Promise(r => setTimeout(r, ms)); B.click(); await wait(300); X.click(); X.click(); await wait(60); C.click(); await wait(500); return !P.hidden && P.dataset.open === 'crates' && +getComputedStyle(P).opacity === 1; });
  ok(q, n + ': another opened while one fades stays open'); ok(!errs.length, n + ': no errors ' + errs.join(' | '));
}));
await b.close(); console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
