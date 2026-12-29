// The lobby's party chat, in real browsers against the local server (npx wrangler dev): two people in one party (one on a
// computer, one on a phone lying down) read each other's lines, nothing shows while you're on your own, the lines are
// still there after a match, bad words are starred, nothing covers the Play button, and leaving the party clears it.
//   npx wrangler dev &   then   node test/party_chat_check.mjs [http://127.0.0.1:8787] [folder for pictures]
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const URL = (process.argv[2] || 'http://127.0.0.1:8787') + '/hearthenfell/', PICS = process.argv[3];
let problems = 0; const ok = (good, s) => { if (!good) problems++; console.log(good ? 'ok  ' : 'PROBLEM', s); };
const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks'] });
const PLAIN = (await import('../tools/plain.mjs')).plainPage();
const { code } = await (await fetch(URL + 'api/room', { method: 'POST' })).json();
async function open(name, opts) {
  const p = await (await b.newContext(opts)).newPage();  p.setDefaultTimeout(6000); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem('arena.guide', 'done'));
  await p.route(u => u.pathname === '/hearthenfell/', async r => {   // (the page as it's written, with two of its parts within reach)
    const response = await r.fetch(), html = PLAIN, cut = html.lastIndexOf('})();');
    r.fulfill({ response, body: html.slice(0, cut).replace(/function play\(name[^{]*\{/, f => f + '(window.SND = window.SND || []).push(name);') + 'window.MOD={online:__client_online_js,lobby:__client_lobby_js};\n' + html.slice(cut) });
  });
  await p.goto(URL); await p.waitForTimeout(900);
  for (let i = 0; i < 4 && await p.isVisible('#startScreen'); i++) { await p.keyboard.press('Space'); await p.waitForTimeout(500); }
  p.join = c => p.evaluate(([c, name]) => { MOD.online.joinRoom(c, { name, look: {} }); }, [c, name]);
  p.heard = async () => (await p.evaluate(() => { const s = window.SND || []; window.SND = []; return s; })).filter(n => /^(party|chat)/.test(n)).join(' ');   // (since last asked)
  p.lines = () => p.$$eval('#pcLines p', L => L.map(l => l.textContent));
  p.pic = async n => { if (PICS) await p.screenshot({ path: `${PICS}/chat-${n}.png` }); };
  p.say = async (t, how) => { await p.click('#pcIn'); await p.fill('#pcIn', t); if (how === 'enter') await p.keyboard.press('Enter'); else await p.click('#pcForm button'); };
  return p;
}
const A = await open('Ann', { viewport: { width: 1280, height: 720 } }), B = await open('Bob', { ...devices['Pixel 7 landscape'] });
ok(!await A.isVisible('#partyChat'), 'on your own, no chat shows');
await A.join(code); await A.waitForTimeout(700);
ok(!await A.isVisible('#partyChat'), 'in a party of one, no chat shows');
ok(await A.heard() === '', 'and no sound for making one');
await B.join(code); await B.waitForTimeout(1200);
ok(await A.isVisible('#partyChat') && await B.isVisible('#partyChat'), 'two in the party: both see the chat');
{ const a = await A.heard(), c = await B.heard(); ok(a === 'partyJoin' && c === 'partyJoin', `someone joins: both hear it, once (${a} | ${c})`); }
await A.pic('desktop-empty'); await B.pic('phone-empty');
await A.say('ready when you are', 'enter'); await B.say('one sec'); await A.waitForTimeout(500);
await B.pic('phone-typing');
{ const a = await A.heard(), c = await B.heard(); ok([a, c].every(h => h.split(' ').sort().join() === 'chatGet,chatSend'), `a sound for sending a line and for getting one (${a} | ${c})`); }
ok(await B.evaluate(() => document.activeElement.id === 'pcIn'), 'on a phone, Send keeps the keyboard up');
ok(await B.evaluate(() => { const r = document.getElementById('partyChat').getBoundingClientRect(); return r.bottom < innerHeight / 2; }), 'while typing on a phone, the chat is in the top half, clear of the keyboard');
await B.keyboard.press('Escape'); await A.keyboard.press('Escape');
await A.say('<b>shit</b> & <img src=x>', 'enter'); await A.waitForTimeout(500);
const want = ['Ann ready when you are', 'Bob one sec', 'Ann <b>****</b> & <img src=x>'];
for (const [n, p] of [['Ann', A], ['Bob', B]]) ok(JSON.stringify(await p.lines()) === JSON.stringify(want), n + ' reads ' + JSON.stringify(await p.lines()));
await A.pic('desktop'); await B.pic('phone');
for (const [n, p] of [['computer', A], ['phone', B]]) ok(await p.evaluate(() => { const r = id => document.querySelector(id).getBoundingClientRect(), c = r('#partyChat'); return ['.lobby-play', '#meName', '#meLv', '.lobby-nav', '.lobby-info'].every(q => { const o = r(q); return !o.width || o.right <= c.left || o.left >= c.right || o.bottom <= c.top || o.top >= c.bottom; }) && c.left >= 0 && c.right <= innerWidth && c.bottom <= innerHeight; }), 'the chat covers nothing on the ' + n);
await A.evaluate(() => document.activeElement.blur());
await A.heard(); await B.heard(); await A.click('#playBtn');
await A.waitForFunction(() => document.getElementById('menu').hidden, null, { timeout: 20000 }); await A.waitForTimeout(800);
ok(!await A.isVisible('#partyChat') && !await B.isVisible('#partyChat'), 'in a match, the lobby chat is away');
for (const p of [A, B]) await p.evaluate(() => MOD.online.Net.on.back());
await A.waitForTimeout(2000);
ok(await A.isVisible('#partyChat') && (await A.lines()).length === 3, 'back in the lobby, the lines are still there: ' + (await A.lines()).length);
{ const a = await A.heard(), c = await B.heard(); ok(!/party/.test(a + c), `off to a match and back: nobody "left" or "joined" (${a} | ${c})`); }
await A.waitForTimeout(4000);
await B.evaluate(() => { MOD.online.leaveRoom(); MOD.lobby.showRoom(); }); await A.waitForTimeout(700);
ok(!await A.isVisible('#partyChat') && !await B.isVisible('#partyChat'), 'one left: no chat for either');
{ const a = await A.heard(); ok(a === 'partyLeave', `someone leaves: a sound (${a})`); }
ok((await B.lines()).length === 0 || !await B.isVisible('#pcLines'), 'leaving clears it');
ok(!A.errors.length && !B.errors.length, 'no errors ' + [...A.errors, ...B.errors].join(' | '));
await b.close(); console.log(problems ? problems + ' problem(s)' : 'The party chat works'); process.exit(problems ? 1 : 0);
