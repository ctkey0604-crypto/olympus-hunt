/* Brick & Coin v0.49, against wrangler dev (DEV_FAST: the 10-minute wait is 4 s): a listing its owner's game no longer reports
   is closed; one it reports stays; a game that reports none (from before v0.38) closes nothing.  node brick-and-coin/test/lost_check.js */
const B = process.argv[2] || 'http://127.0.0.1:8787';
const call = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(B + '/api' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, d: await r.json().catch(() => null) }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => { let fails = 0; const ok = (c, m) => { console.log((c ? '  ok    ' : '  FAIL  ') + m); if (!c) fails++; };
  const tag = Date.now().toString(36).slice(-5);
  const O = (await call('/register', { name: 'Ody_' + tag, password: 'secret1' })).d, K = (await call('/register', { name: 'Keep_' + tag, password: 'secret1' })).d;
  const ipo = async (u, company, cid) => { await call('/save', { save: JSON.stringify({ company }), company, nw: 5e6, level: 5 }, u.token); const r = await call('/ipo', { f: .25, company, book: 5e6, profit: 1000, cid, ticker: company.slice(0, 3).toUpperCase() + tag.slice(-1).toUpperCase() }, u.token); if (!(r.d && r.d.ticker)) console.log('ipo', r.status, JSON.stringify(r.d)); return r.d && r.d.ticker; };
  const tO = await ipo(O, 'Odysseus LLC', 'cold1'), tK = await ipo(K, 'Keeper Co', 'ckeep1');
  console.log('listed', tO, tK);
  await wait(4500);
  // Odysseus's game now has a new company (nothing public); Keeper's still reports its listing
  const syncO = () => call('/sync', { company: 'Odysseus LLC', nw: 1e6, level: 5, pubs: [], list: [['cnew1', 'Odysseus LLC', 5, 1e6, 10, 0, 0]] }, O.token);
  const syncK = () => call('/sync', { company: 'Keeper Co', nw: 1e6, level: 5, pubs: [{ ticker: tK, company: 'Keeper Co', book: 5e6, profit: 1000, growth: 1 }] }, K.token);
  await syncO(); await syncK(); await wait(21000);
  let m = (await call('/market')).d; ok(m.listings.some(L => L[0] === tO), 'the first sync that misses it closes nothing');
  await syncO(); await syncK(); await wait(21000);
  m = (await call('/market')).d;
  ok(!m.listings.some(L => L[0] === tO), 'missed for the whole wait: Odysseus’s old listing is closed');
  ok(m.listings.some(L => L[0] === tK), 'a listing its game reports stays');
  // a game from before v0.38 (no pubs) closes nothing
  const P = (await call('/register', { name: 'Old_' + tag, password: 'secret1' })).d, tP = await ipo(P, 'Oldgame Co', 'cold9');
  await wait(4500); await call('/sync', { company: 'Oldgame Co', nw: 1e6, level: 5 }, P.token); await wait(4500); await call('/sync', { company: 'Oldgame Co', nw: 1e6, level: 5 }, P.token); await wait(21000);
  m = (await call('/market')).d; ok(m.listings.some(L => L[0] === tP), 'a game that doesn’t report its listings closes nothing');
  console.log(fails ? fails + ' failed' : 'All good.'); process.exit(fails ? 1 : 0);
})();
