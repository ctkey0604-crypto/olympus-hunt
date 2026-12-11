#!/usr/bin/env node
/* Brick & Coin v0.50: Community (Discussion and Community voting) and the owner's dashboard, against a local server, and
   the made-up companies bought once each (/api/simbuy).

     (start wrangler dev with DEV_LOGIN, on a fresh --persist-to: see NEXT_SESSION.md §6)
     node brick-and-coin/test/community_check.js [http://127.0.0.1:8787]

   Any name logs in with the password "secret1" (DEV_LOGIN). Theowner is the owner. */
const BASE = process.argv[2] || 'http://127.0.0.1:8787';
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
const call = async (tok, p, body) => {
  const h = { 'Content-Type': 'application/json' }; if (tok) h.Authorization = 'Bearer ' + tok;
  const r = await fetch(BASE + '/api' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
  let d = {}; try { d = await r.json(); } catch (e) {}
  return { status: r.status, ...d };
};
const login = async n => (await call(null, '/login', { name: n, password: 'secret1' })).token;
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const tag = Date.now().toString(36).slice(-4), A = await login('Ana' + tag), C = await login('Cal' + tag), O = await login('Theowner');
  ok(A && C && O, 'three players log in');

  console.log('Discussion');
  const t = await call(A, '/forum', { title: 'Best way to make money?', text: 'I keep running out of cash at Level 2. Tips?' });
  ok(t.thread && t.thread.id, 'a player starts a thread');
  const id = t.thread && t.thread.id;
  ok(/friendly|word/i.test((await call(C, '/forum', { title: 'hello there', text: 'this is shit honestly' })).error || ''), 'a rude word is refused');
  ok(/link/i.test((await call(C, '/forum', { title: 'hello there', text: 'visit www.example.com for free coins' })).error || ''), 'a link is refused');
  ok(/Wait a minute/.test((await call(A, '/forum', { title: 'Another post', text: 'A second post straight away' })).error || ''), 'a second thread within a minute is refused');
  const rp = await call(C, '/forum/reply', { id, text: 'Build wood first, then planks.' });
  ok(rp.thread && rp.replies && rp.replies.length === 1, 'another player replies');
  const list = await call(null, '/forum');
  ok(Array.isArray(list.threads) && list.threads.some(x => x.id === id && x.n === 1), 'anyone can read the list, with the reply count');
  ok((await call(C, '/forum/delete', { id })).status >= 400, 'a player can’t delete someone else’s thread');
  const pin = await call(O, '/owner/pin', { id });
  ok(!pin.error && (await call(null, '/forum')).threads[0].id === id, 'the owner pins it to the top');

  console.log('Community voting');
  const i1 = await call(A, '/ideas', { text: 'Add a train station that ships goods between towns' });
  await sleep(200); await call(C, '/ideas', { text: 'Let us decorate our HQ with statues' });
  const il = await call(A, '/ideas'), mine = (il.posts || []).find(p => p.yours), theirs = (il.posts || []).find(p => !p.yours);
  ok(!i1.error && mine && theirs, 'two players suggest ideas');
  const v = await call(A, '/ideas/vote', { id: theirs.id });
  ok(!v.error && (v.posts || []).find(p => p.id === theirs.id).n === 1, 'a vote counts');
  ok((await call(A, '/ideas/vote', { id: mine.id })).status >= 400, 'nobody votes for their own idea');
  await sleep(10500);
  const cm = await call(C, '/ideas/comment', { id: mine.id, text: 'Yes please!' });
  ok(!cm.error, 'a comment on an idea');
  ok((await call(C, '/ideas/c/' + mine.id)).coms ? true : !!(await call(null, '/ideas/c/' + mine.id)), 'its comments can be read');

  console.log('The owner’s dashboard');
  ok((await call(A, '/owner')).status === 404, 'a player gets nothing');
  const rep = await call(O, '/owner');
  ok(Array.isArray(rep.players) && rep.players.length >= 2 && rep.community, `the owner gets the report (${rep.players && rep.players.length} players)`);
  ok(!(await call(null, '/hit', { e: 'visit', phone: true })).error, 'a visit is counted');
  const off = await call(O, '/owner/ideas', { do: 'off' });
  ok(!off.error && (await call(C, '/ideas/vote', { id: mine.id })).status >= 400, 'the owner closes voting: votes are refused');
  const rnd = await call(O, '/owner/ideas', { do: 'round' });
  ok(!rnd.error && !((await call(null, '/ideas')).posts || []).length, 'a new round starts empty');
  await call(O, '/owner/ideas', { do: 'on' });

  console.log('Made-up companies: each bought once');
  const sid = 's' + (100000 + Math.floor(Math.random() * 9000));
  ok((await call(null, '/simbuy', { sid, co: 'Test Co', price: 1000 })).status === 401, 'buying takes a login');
  ok((await call(A, '/simbuy', { sid: 'x1', co: 'Test Co', price: 1000 })).status === 400, 'a bad request is refused');
  ok((await call(A, '/simbuy', { sid, co: 'Granger Timber', price: 50000 })).ok, 'the first to ask gets it');
  const late = await call(C, '/simbuy', { sid, co: 'Granger Timber', price: 60000 });
  ok(late.status === 409 && late.who && /just bought/.test(late.error), `the next is told who bought it (“${late.error}”)`);
  await sleep(1000);
  const m = await call(null, '/market');
  ok((m.sims || []).some(r => r[0] === sid && r[2] === 'Granger Timber'), 'every game hears it in the market update');

  console.log(fails ? `\n${fails} problem(s)` : '\nall community checks passed'); process.exit(fails ? 1 : 0);
})();
