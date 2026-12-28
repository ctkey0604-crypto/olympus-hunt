// Crossplay: one player in the Windows game, one in a browser (framed, as on itch.io), in one party and one match.
//   npx wrangler dev --port 8789       (in arena/, in another window)
//   node windows/test/crossplay_check.mjs [http://127.0.0.1:8789/hearthenfell/]
import { openApp, openWeb, sleep, errors } from './app.mjs';
const site = process.argv[2] || 'http://127.0.0.1:8789/hearthenfell/';
let bad = 0; const ok = (c, t) => { console.log(c ? 'ok  ' : 'BAD ', t); if (!c) bad++; };
const $ = id => `document.getElementById('${id}')`, friends = "document.querySelector('.lobby-nav [data-panel=friends]').click()", net = a => `document.querySelector('[data-net=${a}]').click()`;
let app, web;
try {
  [app, web] = await Promise.all([openApp({ site, name: 'crossplay-app' }), openWeb({ site, name: 'crossplay-web' })]);
  await Promise.all([app, web].map(async p => { await p.until('!!window.ARENA && ARENA.net.ok === true', 15000); await p.start(); }));
  ok(await app.js("/ HearthenfellApp\\//.test(navigator.userAgent)") && !(await web.js("/ HearthenfellApp\\//.test(navigator.userAgent)")), 'one is the Windows game, the other a browser');
  await app.js(friends); await sleep(400); await app.js(net('party')); ok(await app.until(`!!${$('partyCode')}`), 'the Windows game starts a party');
  const code = await app.js($('partyCode') + '.textContent');
  await web.js(friends); if (!(await web.until(`!!${$('joinCode')}`, 6000))) { await web.shot('crossplay-stuck'); throw new Error('the browser has no place to type a code: ' + await web.js("document.body.className + ' | ' + document.getElementById('friends').textContent.slice(0, 200)")); }
  await web.js(`${$('joinCode')}.value = '${code}'; ${net('join')}`);
  ok(await web.until(`!!${$('partyCode')} && ${$('partyCode')}.textContent === '${code}'`), 'the browser joins with its code'); await sleep(600);
  for (const p of [app, web]) await p.js($('panelClose') + '.click()'); await sleep(400);
  await app.js($('playBtn') + '.click()');
  const IN = "ARENA.state === 'play' && ARENA.online && !!ARENA.m && !!ARENA.me";
  const both = await Promise.all([app, web].map(p => p.until(IN, 30000))); ok(both[0] && both[1], 'both are in an online match');
  await sleep(4500);
  // each sees the other: names, team and where they stand
  const look = p => p.js("JSON.stringify({ me: ARENA.me.id, team: ARENA.me.team, land: ARENA.m.map && ARENA.m.map.land, all: ARENA.m.fighters.map(f => ({ id: f.id, team: f.team, x: f.x, y: f.y, bot: !!f.bot })) })").then(JSON.parse);
  const [a, b] = [await look(app), await look(web)], find = (s, id) => s.all.find(f => f.id === id);
  ok(a.me !== b.me && a.team === b.team, `two different fighters on one team (${a.me} and ${b.me}, team ${a.team})`);
  // the browser's fighter walks: the Windows game sees it move
  const at = async (p, id) => p.js(`(() => { const f = ARENA.m.fighters.find(f => f.id === ${JSON.stringify(id)}); return f && [f.x, f.y]; })()`);
  const walk = async (p, id, other) => {
    const was = await at(other, id); let far = 0;
    for (const [key, code, n] of [['d', 'KeyD', 68], ['s', 'KeyS', 83], ['a', 'KeyA', 65], ['w', 'KeyW', 87]]) {
      await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: n }); await sleep(900); await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: n });
      await sleep(250); const now = await at(other, id); if (was && now) far = Math.max(far, Math.hypot(now[0] - was[0], now[1] - was[1]));
    }
    return far;
  };
  const w1 = await walk(web, b.me, app), w2 = await walk(app, a.me, web);
  ok(w1 > 10, `the Windows game sees the browser's fighter walk (${w1.toFixed(0)} pixels)`); ok(w2 > 10, `the browser sees the Windows fighter walk (${w2.toFixed(0)} pixels)`);
  ok(find(a, b.me) && find(b, a.me), 'and both are in each other’s match');
  await app.shot('crossplay-windows'); await web.shot('crossplay-web');
} catch (e) { ok(false, 'stopped: ' + e.message); }
for (const p of [app, web]) if (p) await p.quit();
console.log('page errors', errors.length, errors.slice(0, 3)); process.exit(bad || errors.length ? 1 : 0);
