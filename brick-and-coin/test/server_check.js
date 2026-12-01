#!/usr/bin/env node
/* Brick & Coin server check (v0.07): talks to a running copy of server/index.js and checks accounts, saves, the shared
   market and the players' leaderboard.

     Run the server locally first, with the test login switched on (any name, password "secret1") and no OH binding:
       npx wrangler dev -c <a config without "services", with "vars": { "DEV_LOGIN": "1", "DEV_FAST": "1" }>   (DEV_FAST: hour-long waits take 4 s)
     then:  node brick-and-coin/test/server_check.js [http://127.0.0.1:8787]

   It makes its own players (random names), so it can run against the same local database again and again.
   Never point it at brickncoin.com: there the test login doesn't exist. */
const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const problems = [];
function check(ok, msg) { console.log((ok ? '  ok    ' : '  FAIL  ') + msg); if (!ok) problems.push(msg); }
async function call(path, body, token) {
  const h = { 'Content-Type': 'application/json' }; if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + '/api' + path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
  let d = {}; try { d = await r.json(); } catch (e) {}
  return { status: r.status, d };
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

(async () => {
  const tag = Math.random().toString(36).slice(2, 7);
  // goods with made-up names, so earlier runs (still fading on the server) don't mix in. The server takes any lowercase name.
  const L = () => Array.from({ length: 6 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('');
  const wood = 'w' + L(), flour = 'f' + L(), nails = 'n' + L();
  const h = await call('/health'); check(h.status === 200 && h.d.game === 'brick-and-coin', 'health');

  // accounts
  const bad = await call('/login', { name: 'x' + tag, password: 'wrongpw' }); check(bad.status === 401, 'a wrong password is refused');
  const short = await call('/register', { name: 'ab', password: 'secret1' }); check(short.status === 400, 'a 2-letter name is refused');
  const A = (await call('/register', { name: 'Alice_' + tag, password: 'secret1' })).d, B = (await call('/login', { name: 'Bob_' + tag, password: 'secret1' })).d;
  check(A.token && A.name === 'Alice_' + tag, 'Alice creates an account (name kept as typed)');
  check(B.token && B.name === 'Bob_' + tag, 'Bob logs in');
  check((await call('/me', null, 'nonsense')).status === 401, 'a made-up session is refused');
  const me = await call('/me', null, A.token); check(me.status === 200 && me.d.name === A.name && !me.d.company, 'Alice: /me, no company yet');

  // saves
  const save = JSON.stringify({ company: 'Alice Mills', start: 'wood', level: 2, cash: 1234, lots: [], savedAt: Date.now() });
  const sv = await call('/save', { save, company: 'Alice Mills', nw: 15000, level: 2 }, A.token); check(sv.status === 200 && sv.d.savedAt > 0, 'Alice saves');
  const got = await call('/save', null, A.token); check(got.d.save === save, 'the save comes back exactly');
  check((await call('/save', null, B.token)).d.save === null, 'Bob has no save');
  check((await call('/save', { save: 'x'.repeat(400001) }, A.token)).status === 413, 'a huge save is refused');

  // the shared market: Alice sells 100 building-level minutes of wood, Bob 50 of wood and buys 20 of flour
  const s1 = await call('/sync', { company: 'Alice Mills', nw: 15000, level: 2, flow: { [wood]: [100, 0] } }, A.token);
  check(s1.status === 200 && !(s1.d.crowd[wood] && s1.d.crowd[wood][0] > 1), 'Alice syncs: her own selling isn’t in what “others” do');
  const s2 = await call('/sync', { company: 'Bob Foods', nw: 9000, level: 1, flow: { [wood]: [50, 0], [flour]: [0, 20], BAD: [9, 9], wheat: 'x' } }, B.token);
  // the totals are worked out at most every 20 s, so the first look may not have Alice yet: wait for a fresh one
  let others = s2.d.crowd;
  if (!(others[wood] && others[wood][0] > 1)) { await new Promise(r => setTimeout(r, 21000)); others = (await call('/sync', { company: 'Bob Foods', nw: 9000, level: 1, flow: {} }, B.token)).d.crowd; }
  check(others[wood] && near(others[wood][0], 100, 6), `Bob sees Alice's wood selling (${others[wood] && others[wood][0]}), not his own`);
  check(!others.BAD && !others[flour], 'bad product names are ignored; Bob’s own flour buying isn’t in his “others”');
  await new Promise(r => setTimeout(r, 21000));
  const s3 = await call('/sync', { company: 'Alice Mills', nw: 15000, level: 2, flow: {} }, A.token);
  check(s3.d.crowd[wood] && near(s3.d.crowd[wood][0], 50, 8) && s3.d.crowd[flour] && near(s3.d.crowd[flour][1], 20, 3), `Alice sees Bob's wood and flour, fading with a 5-minute half-life (${JSON.stringify(s3.d.crowd)})`);
  const mk = await call('/market'); check(mk.d.crowd[wood] && near(mk.d.crowd[wood][0], 150, 22), `a player with no account sees everyone: wood ${mk.d.crowd[wood] && mk.d.crowd[wood][0]} (150, faded a little)`);
  check(mk.d.online >= 2, `online count (${mk.d.online})`);

  // reports are capped: one sync can't report more than 400 per minute (5 minutes' worth at most)
  await new Promise(r => setTimeout(r, 16000));
  await call('/sync', { company: 'Bob Foods', nw: 9000, level: 1, flow: { [nails]: [1e9, 0] } }, B.token);
  await new Promise(r => setTimeout(r, 21000));
  const capped = (await call('/market')).d.crowd[nails];
  check(capped && capped[0] <= 400 * 5 + 1, `a doctored report is capped (nails ${capped && capped[0]})`);

  // the leaderboard
  const board = mk.d.board || [];
  const a = board.find(r => r[0] === A.name), b = board.find(r => r[0] === B.name);
  check(a && a[1] === 'Alice Mills' && a[2] === 15000 && a[4] === 1, 'Alice is on the players’ leaderboard, online');
  check(b && board.indexOf(a) < board.indexOf(b), 'richer players come first');

  // v0.08, going public. Alice: worth $150k, $1,000/min steady profit. Investors value her at 150k + 15 minutes of profit
  // = $165k (v0.10; at most 25% over her worth), $1.65 a share over her 100,000; she sells 25% in new shares at a 10%
  // discount ($1.485), less the bank's 5%.
  const wait = ms => new Promise(r => setTimeout(r, ms));
  check((await call('/ipo', { f: .25, company: 'Bob Foods', book: 50000, profit: 100 }, B.token)).status === 400, 'a company worth under $100k can’t go public');
  check((await call('/ipo', { f: .6, company: 'Alice Mills', book: 150000, profit: 1000 }, A.token)).status === 400, 'selling more than 49% is refused (v0.30)');
  const ip = await call('/ipo', { f: .25, company: 'Alice Mills', book: 150000, profit: 1000 }, A.token);
  const T = ip.d.ticker, issued = 1e5 * .25 / .75;
  check(ip.status === 200 && /^AMLI\d*$/.test(T), `Alice goes public as ${T}`);
  check(near(ip.d.issued, issued, .01) && near(ip.d.price, 1.485, .001) && near(ip.d.raised, issued * 1.485 * .95, 1), `25% sold: ${Math.round(ip.d.issued)} new shares at $${ip.d.price}, raising $${ip.d.raised}`);
  check(ip.d.mine.own === 1e5 && near(ip.d.mine.total, 1e5 + issued, .01), 'she keeps her 100,000 shares, 75% of the company');
  check((await call('/ipo', { f: .1, company: 'Alice Mills', book: 150000, profit: 1000 }, A.token)).status === 409, 'a company can only go public once');
  // Bob buys 1,000 shares at about today's price; a made-up price and a too-big order are refused; Alice can't trade her own
  const fair = (150000 + ip.d.raised + 60000) / (1e5 + issued);
  const by = await call('/shares', { ticker: T, side: 'buy', shares: 1000, price: fair }, B.token);
  check(by.status === 200 && by.d.holding && by.d.holding[1] === 1000, `Bob buys 1,000 ${T} at $${fair.toFixed(2)}`);
  check((await call('/shares', { ticker: T, side: 'buy', shares: 10, price: fair * 3 }, B.token)).status === 409, 'a price far from the real one is refused');
  const b40 = await call('/shares', { ticker: T, side: 'buy', shares: 40000, price: fair }, B.token); check(b40.status === 400 && /at most 10%/.test(b40.d.error || ''), `you can’t buy past 10% of a company (v0.33: ${b40.d.error})`);
  check((await call('/shares', { ticker: T, side: 'buy', shares: 10, price: fair }, A.token)).status === 400, 'an owner can’t trade her own company as an investor');
  check((await call('/shares', { ticker: T, side: 'sell', shares: 5000, price: fair }, B.token)).status === 400, 'you can’t sell shares you don’t have');
  // v0.17: a trade pays the price it makes: buying a lot and selling it straight back loses money, however it's split up
  const move = (F, fb, fs) => { const D = .05 * F * (1e5 + issued); return Math.min(1.6, Math.max(.6, Math.sqrt((1 + fb / D) / (1 + fs / D)))); };
  const tf = (150000 + ip.d.raised + 15000) / (1e5 + issued); let fb = by.d.price * 1000, fs = 0, net = 0;
  for (const [side, n] of [['buy', 4000], ['buy', 4000], ['sell', 2000], ['sell', 2000], ['sell', 4000], ['buy', 8000], ['sell', 8000]]) {   // (v0.33: within 10%)
    const t = await call("/shares", { ticker: T, side, shares: n, price: tf * move(tf, fb, fs) }, B.token); if (t.status !== 200) { check(false, `trade refused: ${t.d.error}`); break; }
    const v = n * t.d.price; net += side === 'buy' ? -v : v; if (side === 'buy') fb += v; else fs += v;
  }
  check(net < 0, `buying and selling straight back makes nothing ($${Math.round(net)} before fees)`);
  let own = 0; for (let k = 0; k < 3; k++) for (const f of [.4, .25]) { if (f === .4) await wait(4200); own += (await call('/float', { f, book: 210000 + own, profit: 1000 }, A.token)).d.cash; }   // the cash comes into (and goes out of) the company, so into its value
  check(own < 0, `an owner issuing and buying back makes nothing ($${Math.round(own)})`);
  // dividends: Alice's game reports $300 paid to outside shareholders; Bob's part is 1,000 of the 33,333 outside shares
  await wait(16000);
  const ds = await call('/sync', { company: 'Alice Mills', nw: 140000, level: 3, book: 210000, profit: 1000, div: 300, flow: {}, cos: 2, inflow: true }, A.token);   // (v0.30: she has two companies; v0.33: her game collects money for new shares)
  check(ds.status === 200 && ds.d.mine && ds.d.mine.ticker === T, 'Alice’s sync carries her listing');
  check(ds.d.inflow > by.d.price * 1000 - 1, `v0.33: what players paid for new shares comes to her company: +$${ds.d.inflow}`);
  check(!(await call('/sync', { company: 'Alice Mills', nw: 140000, level: 3, book: 210000, profit: 1000, flow: {}, cos: 2, inflow: true }, A.token)).d.inflow, 'once, not twice');
  const bs = await call('/sync', { company: 'Bob Foods', nw: 9000, level: 1, flow: {} }, B.token);
  check(near(bs.d.credit, 300 * 1000 / issued, .05), `Bob gets his part of the dividends: $${bs.d.credit}`);
  check(bs.d.holdings.length === 1 && bs.d.holdings[0][0] === T, 'and his holding comes back with the sync');
  check(near((await call('/sync', { company: 'Bob Foods', nw: 9000, level: 1, flow: {} }, B.token)).d.credit, 0, .001), 'paid once, not twice');
  // more shares, then a buyback (Bob's 1,000 can't be bought back)
  const up = await call('/float', { f: .4, book: 210000, profit: 1000 }, A.token);
  check((await call('/float', { f: .49, book: 310000, profit: 1000 }, A.token)).status === 429, 'one sale of new shares an hour');
  check(up.status === 200 && up.d.cash > 0 && near((up.d.mine.total - up.d.mine.own) / up.d.mine.total, .4, .001), `Alice sells more, to 40% outside: +$${up.d.cash}`);
  check((await call('/float', { f: .6 }, A.token)).status === 400 && (await call('/float', { f: .95 }, A.token)).status === 400, 'never more than 49% outside (v0.30)');
  const back = await call('/float', { f: 0, book: 260000, profit: 1000 }, A.token);
  check(back.status === 200 && back.d.cash < 0 && back.d.mine && near(back.d.mine.total - back.d.mine.own, 1000, .01), `buying everything back leaves Bob's 1,000 shares (cost $${-back.d.cash})`);
  await wait(21000);
  const mk3 = (await call('/market')).d, lst = (mk3.listings || []).find(r => r[0] === T);
  const ab = (mk3.board || []).find(r => r[0] === A.name), bb = (mk3.board || []).find(r => r[0] === B.name);
  check(ab && ab[5] === 2 && bb && bb[5] === 1, 'the leaderboard says how many companies each player has (a game from before v0.30 counts as one)');
  check(lst && lst[12] === 1000 && lst[13] === 1, `${T} is listed, with Bob's 1,000 shares and one player holding`);
  // v0.18: the dividend
  check((await call('/dividend', { rate: .9 }, A.token)).status === 400 && (await call('/dividend', { rate: .5 }, B.token)).status === 400, 'a dividend over 80%, or of a company that isn’t public, is refused');
  const dv = await call('/dividend', { rate: .8 }, A.token); check(dv.status === 200 && dv.d.mine.divr === .8 && near(dv.d.mine.divp, .3, .01), 'Alice sets an 80% dividend; investors still believe in 30% for now');
  check((await call('/dividend', { rate: 0 }, A.token)).status === 429, 'once an hour');
  // an offer to the players who hold her shares (Bob's 1,000)
  const mk2 = ((await call('/market')).d.listings || []).find(r => r[0] === T), px2 = mk2 ? (mk2[5] + Math.min(.25 * mk2[5], 15 * mk2[6])) / mk2[3] : 1;
  check((await call('/tender', { prem: 1.4, price: px2, shares: 1000 }, A.token)).status === 400, 'an offer can’t be more than 25% over the price');
  check((await call('/tender/sell', { ticker: T, shares: 100 }, B.token)).status === 409, 'no offer yet, so nothing to sell into');
  const tn = await call('/tender', { prem: 1.2, price: px2, shares: 5000 }, A.token);
  check(tn.status === 200 && near(tn.d.mine.tn, 1000, .01) && near(tn.d.cost, 1000 * px2 * 1.2 * 1.005, 1), `Alice offers ${tn.d.mine && tn.d.mine.tp} a share for the 1,000 players hold, paying $${tn.d.cost} up front`);
  const ts = await call('/tender/sell', { ticker: T, shares: 400 }, B.token); check(ts.status === 200 && near(ts.d.cash, 400 * px2 * 1.2, 1) && near(ts.d.holding[1], 600, .01), `Bob sells 400 into it: +$${ts.d.cash}, 600 left`);
  const cx = await call('/tender', { cancel: true }, A.token); check(cx.status === 200 && near(cx.d.refund, 600 * px2 * 1.2 * 1.005, 1), `Alice calls it off and gets the rest back: $${cx.d.refund}`);
  check((await call('/tender/sell', { ticker: T, shares: 10 }, B.token)).status === 409, 'a called-off offer is over');
  check((await call('/tender', { prem: 1, price: px2, shares: 10 }, A.token)).status === 429, 'one offer a day');
  await wait(4200);
  await call('/tender', { prem: 1.1, price: px2, shares: 600 }, A.token); await wait(4400);
  const en = await call('/sync', { company: 'Alice Mills', nw: 1e5, level: 3, book: 260000, profit: 1000, flow: {} }, A.token); check(en.d.refund > 0 && near(en.d.refund, 600 * px2 * 1.1 * 1.005, 1.5), `an offer that ends gives back what wasn’t used: $${en.d.refund}`);
  check(!(await call('/sync', { company: 'Alice Mills', nw: 1e5, level: 3, book: 260000, profit: 1000, flow: {} }, A.token)).d.refund, 'once, not twice');
  // two sellers racing for the last of an offer: never more than it's for
  let rt = await call('/tender', { prem: 1, price: px2, shares: 600 }, A.token); if (rt.d.price) rt = await call('/tender', { prem: 1, price: rt.d.price, shares: 600 }, A.token);   // her value has changed since: the server says the price
  check(rt.status === 200, `a new offer once the last has ended ${rt.d.error || ''}`);
  const race = await Promise.all([1, 2, 3, 4].map(() => call('/tender/sell', { ticker: T, shares: 140 }, B.token))), sold = race.filter(r => r.status === 200).reduce((a, r) => a + r.d.shares, 0);
  const hb = (await call('/sync', { company: 'Bob Foods', nw: 9000, level: 1, flow: {} }, B.token)).d.holdings.find(x => x[0] === T);
  check(sold >= 140 && sold <= 560.01 && near((hb ? hb[1] : 0) + sold, 600, .01), `four sells at once by a player with 600: ${sold} sold, ${hb ? hb[1] : 0} left (${race.map(r => r.status).join(' ')})`);
  await call('/tender', { cancel: true }, A.token); await call('/shares', { ticker: T, side: 'buy', shares: 1000, price: px2 }, B.token);
  // a freer IPO, by Cat: her own price, ticker and dividend
  const K = (await call('/login', { name: 'Cat_' + tag, password: 'secret1' })).d; await call('/save', { save, company: 'Cat Cars', nw: 4e5, level: 3 }, K.token);
  const ipo = o => call('/ipo', { f: .4, m: .9, div: .3, company: 'Cat Cars', book: 400000, profit: 2000, growth: 1, ...o }, K.token);   // (a game from before v0.30 still sends its own price)
  check((await ipo({ m: 1.5 })).status === 400 && (await ipo({ m: .5 })).status === 400 && (await ipo({ div: .95 })).status === 400, 'a price or a dividend out of range is refused');
  check((await ipo({ ticker: '1AB' })).status === 400 && (await ipo({ ticker: 'TOOLONG' })).status === 400 && (await ipo({ ticker: 'MB10' })).status === 400 && (await ipo({ ticker: T })).status === 409, 'a bad, reserved or taken ticker is refused');
  const tick = 'C' + tag.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4), ci = await ipo({ m: 1.1, div: .6, ticker: tick });
  check(ci.status === 200 && ci.d.ticker === tick && near(ci.d.taken, .5, .001) && near(ci.d.issued, 1e5 * .4 / .6 * .5, 1), `10% over: investors take half of it, and Cat is ${ci.d.ticker}`);
  const pre = (400000 + Math.min(100000, 15 * 2000 * (.6 + .4 * 2))) / 1e5; check(near(ci.d.raised, 1e5 * .4 / .6 * .5 * pre * 1.1 * .95, 5) && ci.d.mine.divr === .6 && near(ci.d.mine.raised, ci.d.raised, .1), `raising $${ci.d.raised} at $${ci.d.price}, with a 60% dividend`);
  check((await ipo({})).status === 409, 'only once');
  // Dan sells 5%, Bob buys all of it, and Dan's offer takes the lot: the company is private again and the rest of the offer is Dan's
  const D = (await call('/login', { name: 'Dan_' + tag, password: 'secret1' })).d; await call('/save', { save, company: 'Dan Docks', nw: 4e5, level: 3 }, D.token);
  const di = await call('/ipo', { f: .05, m: .9, div: .3, company: 'Dan Docks', book: 400000, profit: 0, growth: 1 }, D.token), T2 = di.d.ticker, n5 = di.d.issued, px5 = (400000 + di.d.raised) / (1e5 + n5);
  const b5 = await call('/shares', { ticker: T2, side: 'buy', shares: n5, price: px5 }, B.token); check(b5.status === 200 && b5.d.holding[1] > n5 - .01, `Bob buys all ${Math.round(n5)} shares Dan sold`);
  check((await call('/float', { f: 0, book: 400000 + di.d.raised + b5.d.price * n5, profit: 0 }, D.token)).status === 200, 'Dan buys the investors’ shares back (v0.33: Bob’s are new ones)');
  const t5 = await call('/tender', { prem: 1.05, price: px5, shares: n5 }, D.token), s5 = await call('/tender/sell', { ticker: T2, shares: n5 }, B.token);
  check(t5.status === 200 && s5.status === 200 && s5.d.holding === null, `and sells them all into Dan's offer: +$${s5.d.cash} ${t5.d.error || ''}`);
  const d5 = await call('/sync', { company: 'Dan Docks', nw: 4e5, level: 3, book: 400000, profit: 0, flow: {} }, D.token); check(d5.d.mine === null, 'Dan Docks is private again');
  check((await call('/ipo', { f: .1, m: .9, div: 0, company: 'Dan Docks', book: 400000, profit: 0, growth: 1 }, D.token)).status === 200, 'and can go public again, paying no dividend');
  // v0.30: one player owns at most 25% of a company (v0.33: 10%), and offers to buy a whole company
  const E = (await call('/login', { name: 'Eve_' + tag, password: 'secret1' })).d, F = (await call('/login', { name: 'Finn_' + tag, password: 'secret1' })).d, G = (await call('/login', { name: 'Gina_' + tag, password: 'secret1' })).d;
  for (const [P, co] of [[E, 'Eve Eggs'], [F, 'Finn Fish'], [G, 'Gina Gems']]) await call('/save', { save, company: co, nw: 5e5, level: 3 }, P.token);
  const syncOf = (P, co, book) => call('/sync', { company: co, nw: 5e5, level: 3, flow: {}, ...(book ? { book, profit: 0 } : {}) }, P.token);   // (an owner's game sends its value: the share price follows it)
  const ei = await call('/ipo', { f: .4, div: .3, company: 'Eve Eggs', book: 400000, profit: 0, growth: 1 }, E.token), TE = ei.d.ticker, totE = ei.d.mine.total, pxE = (400000 + ei.d.raised) / totE;
  check(ei.status === 200 && near(ei.d.price, 3.6, .001) && near(ei.d.issued, 1e5 * .4 / .6, .5), `Eve sells 40% at investors’ price: $${ei.d.price}, 10% under $4.00`);
  const big = await call('/shares', { ticker: TE, side: 'buy', shares: totE * .3, price: pxE }, F.token);
  check(big.status === 400 && /at most 10%/.test(big.d.error || ''), `one player can’t buy past 10% (v0.33: ${big.d.error})`);
  const nF = totE / 9, q25 = await call('/shares', { ticker: TE, side: 'buy', shares: nF, price: pxE }, F.token), totE2 = totE + nF;   // new shares: 10% of the bigger total
  check(q25.status === 200 && near(q25.d.holding[1], nF, .01) && near(q25.d.holding[1] / totE2, .1, 1e-6), 'Finn buys exactly 10%');
  check((await call('/shares', { ticker: TE, side: 'buy', shares: 10, price: pxE * 1.1 }, F.token)).status === 400, 'and no more');
  const offer = async (P, prem) => { let r = await call('/offer', { ticker: TE, prem, price: pxE }, P.token); if (r.status === 409 && r.d.price) r = await call('/offer', { ticker: TE, prem, price: r.d.price }, P.token); return r; };
  check((await offer(F, .05)).status === 400 && (await offer(F, 1.5)).status === 400, 'an offer under 10% or over 100% above the market value is refused');
  check((await call('/offer', { ticker: TE, prem: .2, price: pxE * 5 }, F.token)).status === 409, 'a made-up price is refused');
  check((await offer(E, .2)).status === 400, 'nobody can make an offer for their own company');
  const o1 = await offer(F, .2); check(o1.status === 200 && o1.d.id > 0 && o1.d.amount > 0, `Finn offers $${o1.d.amount} for all of Eve Eggs`);
  check((await offer(F, .3)).status === 409, 'one offer at a time');
  const o2 = await offer(G, .3); check(o2.status === 200, 'Gina offers too');
  const eo = ((await syncOf(E, 'Eve Eggs', 400000 + ei.d.raised)).d.offers || []).filter(o => o.role === 'seller' && o.status === 'open');
  check(eo.length === 2 && eo.some(o => o.buyer === 'Finn_' + tag && near(o.amount, o1.d.amount, .01)), 'Eve’s sync shows both offers, and who made them');
  check((await call('/offer/answer', { id: o1.d.id, accept: true, co: '{}' }, F.token)).status === 409, 'only the owner can answer');
  const cf = await call('/offer/cancel', { id: o1.d.id }, F.token); check(cf.status === 200 && cf.d.offers.some(o => o.id === o1.d.id && o.status === 'cancelled'), 'Finn calls his offer off');
  await call('/offer/done', { id: o1.d.id }, F.token);
  check(!((await syncOf(F, 'Finn Fish')).d.offers || []).some(o => o.id === o1.d.id), 'once his game has its money back, it’s gone');
  check((await call('/offer/answer', { id: o1.d.id, accept: true, co: '{}' }, E.token)).status === 409, 'a called-off offer can’t be accepted');
  const o3 = await offer(F, .25); check(o3.status === 200, 'Finn makes a new offer');
  check((await call('/offer/answer', { id: o2.d.id, accept: false }, E.token)).status === 200, 'Eve turns Gina down');
  check(((await syncOf(G, 'Gina Gems')).d.offers || []).some(o => o.id === o2.d.id && o.status === 'refused'), 'Gina’s game hears no (and takes its money back)');
  const pack = JSON.stringify({ company: 'Eve Eggs', lots: [], cash: 123 });
  const ac = await call('/offer/answer', { id: o3.d.id, accept: true, co: pack }, E.token);
  check(ac.status === 200 && near(ac.d.gets, o3.d.amount * 1e5 / totE2, 1), `Eve accepts: $${ac.d.gets} for her ${Math.round(1e5 / totE2 * 100)}%`);
  check((await call('/offer/answer', { id: o3.d.id, accept: true, co: pack }, E.token)).status === 409, 'and can’t accept it twice');
  const fs2 = await syncOf(F, 'Finn Fish'), gotCo = (fs2.d.offers || []).find(o => o.id === o3.d.id), paid = (fs2.d.paidOut || []).find(x => x[0] === TE);
  check(gotCo && gotCo.status === 'sold' && gotCo.co === pack, 'Finn’s game gets the company itself');
  check(paid && near(paid[2], o3.d.amount * .1, 2), `and the 10% he held is paid at his own price: $${paid && paid[2]}`);
  await call('/offer/done', { id: o3.d.id }, F.token);
  check(!((await syncOf(F, 'Finn Fish')).d.offers || []).length, 'once picked up, it’s gone');
  const es2 = await syncOf(E, 'Eve Eggs', 400000 + ei.d.raised);
  check(es2.d.mine === null && (es2.d.offers || []).some(o => o.id === o3.d.id && o.status === 'sold' && !o.co), 'Eve isn’t listed any more, and her game hears it was sold (without the company)');
  await call('/offer/done', { id: o3.d.id }, E.token);
  check(!((await syncOf(E, 'Eve Eggs', 400000 + ei.d.raised)).d.offers || []).length, 'and once she’s settled it, nothing’s left');
  const gi = await call('/ipo', { f: .2, div: .3, company: 'Gina Gems', book: 300000, profit: 0, growth: 1 }, G.token), pxG = (300000 + gi.d.raised) / gi.d.mine.total;
  const o4 = await call('/offer', { ticker: gi.d.ticker, prem: .1, price: pxG }, F.token); check(o4.status === 200, `Finn offers for Gina Gems ${o4.d.error || ''}`);
  await wait(4500);
  check(((await syncOf(F, 'Finn Fish')).d.offers || []).some(o => o.id === o4.d.id && o.status === 'expired'), 'an offer nobody answers runs out (a day; 4 s here)');
  check((await call('/offer/answer', { id: o4.d.id, accept: true, co: pack }, G.token)).status === 409, 'and can’t be accepted after');
  await call('/offer/done', { id: o4.d.id }, F.token);
  const o5 = await call('/offer', { ticker: gi.d.ticker, prem: .1, price: pxG }, F.token); await call('/save', { clear: true }, F.token);
  check(o5.status === 200 && !((await syncOf(G, 'Gina Gems')).d.offers || []).some(o => o.id === o5.d.id), 'an offer goes when its buyer starts over');

  // v0.33: players buy NEW shares, and the money goes to the company. The owner keeps 51%, one player 10%, players together 20%.
  // (Worked out from the server's own answers: the market list is only refreshed every 20 s.)
  const [Hl, Iv, Jy, Km] = await Promise.all(['Hal', 'Ivy', 'Jay', 'Kim'].map(n => call('/login', { name: n + '_' + tag, password: 'secret1' }).then(r => r.d)));
  for (const [P, co] of [[Hl, 'Hal Hats'], [Iv, 'Ivy Inks'], [Jy, 'Jay Jams'], [Km, 'Kim Kites']]) await call('/save', { save, company: co, nw: 5e5, level: 3 }, P.token);
  const hi = await call('/ipo', { f: .45, div: .3, company: 'Hal Hats', book: 400000, profit: 0, growth: 1 }, Hl.token), TH = hi.d.ticker;
  let tot = hi.d.mine.total, bookH = 400000 + hi.d.raised; const ownH = hi.d.mine.own, buy = (P, n) => call('/shares', { ticker: TH, side: 'buy', shares: n, price: bookH / tot }, P.token);
  const room49 = (.49 * tot - (tot - ownH)) / .51;   // 45% outside: only about 7.8% more can be sold before the owner is down to 51%
  const iv1 = await buy(Iv, room49 + 500);
  check(iv1.status === 400 && /keeps 51%/.test(iv1.d.error || ''), `the owner always keeps 51% (${iv1.d.error})`);
  const iv2 = await buy(Iv, room49 - .01); check(iv2.status === 200, `Ivy buys the ${Math.round(room49)} new shares left ${iv2.d.error || ''}`);
  tot += room49 - .01; bookH += iv2.d.price * (room49 - .01);
  const iv3 = await buy(Iv, 10); check(iv3.status === 400 && /keeps 51%/.test(iv3.d.error || ''), 'and nobody can buy more');
  check(!(await call('/sync', { company: 'Hal Hats', nw: 3e5, level: 3, book: 400000 + hi.d.raised, profit: 0, flow: {} }, Hl.token)).d.inflow, 'a game from before v0.33 isn’t sent the money (it wouldn’t know to collect it): it waits');
  const hs = await call('/sync', { company: 'Hal Hats', nw: 3e5, level: 3, book: 400000 + hi.d.raised, profit: 0, flow: {}, inflow: true }, Hl.token);
  check(near(hs.d.inflow, iv2.d.price * (room49 - .01), 1) && near((hs.d.mine.total - hs.d.mine.own) / hs.d.mine.total, .49, 1e-4), `Hal’s company gets what Ivy paid, $${hs.d.inflow}, and has 51% left`);
  check(!(await call('/sync', { company: 'Hal Hats', nw: 3e5, level: 3, book: bookH, profit: 0, flow: {}, inflow: true }, Hl.token)).d.inflow, 'once, not twice');
  // players together: Hal buys investors' shares back to 5% outside; Ivy and Jay take 10% each, then Kim can't take players past 20%
  await wait(4200);
  const fl = await call('/float', { f: .05, book: bookH, profit: 0 }, Hl.token);
  check(fl.status === 200 && fl.d.mine, `Hal buys investors’ shares back, as far as he can (players keep theirs) ${fl.d.error || ''}`);
  if (fl.d.mine) { tot = fl.d.mine.total; bookH = bookH + fl.d.cash; }
  let ivy = room49 - .01; const ivMore = (.1 * tot - ivy) / .9;
  if (ivMore > 1) { const t = await buy(Iv, ivMore - .01); check(t.status === 200, `Ivy tops up to 10% ${t.d.error || ''}`); tot += ivMore - .01; bookH += t.d.price * (ivMore - .01); ivy += ivMore - .01; }
  // Hal can't buy players' shares back, so Ivy may hold more than 10% now: Jay gets what's left under 10% for him and 20% for players
  const nJ = Math.min(.1 * tot / .9, (.2 * tot - ivy) / .8) - .01, jy = await buy(Jy, nJ); check(jy.status === 200, `Jay buys what players have left ${jy.d.error || ''}`);
  if (jy.status === 200) { tot += nJ; bookH += jy.d.price * nJ; }
  const km = await buy(Km, tot * .05);
  check(km.status === 400 && /Players together can own at most 20%/.test(km.d.error || ''), `players together never own more than 20% (${km.d.error})`);
  check((ivy + nJ) / tot <= .2 + 1e-6, `players hold ${((ivy + nJ) / tot * 100).toFixed(2)}% of Hal Hats`);

  // Alice closes her company: Bob is bought out at today's price on his next sync
  check((await call('/save', { clear: true }, A.token)).status === 200, 'Alice starts over, her company public');
  const out = await call('/sync', { company: 'Bob Foods', nw: 9000, level: 1, flow: {} }, B.token);
  check(out.d.paidOut && out.d.paidOut.length === 1 && out.d.credit > 20 && !out.d.holdings.length, `Bob is bought out: +$${out.d.credit}`);
  await wait(21000);
  check(!((await call('/market')).d.listings || []).some(r => r[0] === T), 'the closed company leaves the listings');

  // v0.34: one copy at a time. Pat's phone and laptop both start from the same save; the laptop saves; the phone, left open on
  // the old copy, is refused (even a sync without a save) until she picks one
  const P = (await call('/register', { name: 'Pat_' + tag, password: 'secret1' })).d;
  const s0 = await call('/save', { company: 'Pat Pies', nw: 100, level: 1, save: '{"company":"Pat Pies","v":1}', tab: 'phone0001', idle: 0 }, P.token);
  check(s0.status === 200 && s0.d.savedAt > 0, 'v0.34: Pat saves from her phone');
  const base0 = s0.d.savedAt;
  const lap = await call('/sync', { company: 'Pat Pies', nw: 200, level: 1, flow: {}, save: '{"company":"Pat Pies","v":2}', tab: 'laptop001', base: base0, idle: 3 }, P.token);
  check(lap.status === 200 && lap.d.savedAt > base0, 'her laptop, started from that save, saves over it');
  const ph = await call('/sync', { company: 'Pat Pies', nw: 100, level: 1, flow: {}, tab: 'phone0001', base: base0, idle: 0 }, P.token);
  check(ph.status === 409 && ph.d.clash && ph.d.clash.nw === 200 && ph.d.clash.savedAt === lap.d.savedAt, `the phone, still on the old copy, is refused, and told what the newer one is (${ph.status} ${JSON.stringify(ph.d.clash)})`);
  const ph2 = await call('/save', { company: 'Pat Pies', nw: 100, level: 1, save: '{"company":"Pat Pies","v":1}', tab: 'phone0001', base: base0, left: true }, P.token);
  check(ph2.status === 409 && JSON.parse((await call('/save', null, P.token)).d.save).v === 2, 'its save on leaving is refused too: the laptop’s copy stays');
  check((await call('/sync', { company: 'Pat Pies', nw: 210, level: 1, flow: {}, tab: 'laptop001', base: base0, idle: 0 }, P.token)).status === 200, 'the laptop carries on (a reply it missed doesn’t matter: it wrote the save)');
  check((await call('/sync', { company: 'Pat Pies', nw: 210, level: 1, flow: {}, save: '{"company":"Pat Pies","v":3}' }, P.token)).status === 200, 'a game from before v0.34 (no base) saves as before');
  const pf = await call('/save', { company: 'Pat Pies', nw: 9e12, level: 1, save: '{"company":"Pat Pies","v":4}', tab: 'phone0001', base: base0, force: true, idle: 0 }, P.token);
  check(pf.status === 200 && JSON.parse((await call('/save', null, P.token)).d.save).v === 4, 'Pat picks the phone’s copy (force): it’s saved');
  check((await call('/sync', { company: 'Pat Pies', nw: 210, level: 1, flow: {}, tab: 'laptop001', base: lap.d.savedAt, idle: 0 }, P.token)).status === 409, 'and now the laptop is the one that’s behind');
  // v0.34: playing, away (the game open, untouched for 5 minutes) and offline (left), on the leaderboard
  const Qn = (await call('/register', { name: 'Quin_' + tag, password: 'secret1' })).d, Ra = (await call('/register', { name: 'Rae_' + tag, password: 'secret1' })).d;
  check((await call('/sync', { company: 'Pat Pies', nw: 9e12, level: 1, flow: {}, tab: 'phone0001', base: pf.d.savedAt, idle: 420 }, P.token)).status === 200, 'Pat leaves her phone open, untouched for 7 minutes');
  await call('/sync', { company: 'Quin Quilts', nw: 8e12, level: 1, flow: {}, idle: 2 }, Qn.token);
  await call('/save', { company: 'Rae Rugs', nw: 7e12, level: 1, save: '{"company":"Rae Rugs"}', idle: 0, left: true }, Ra.token);
  await wait(21000);
  const bd = (await call('/market')).d, row = n => (bd.board || []).find(r => String(r[0]).toLowerCase() === n.toLowerCase()) || [];
  const rp = row('Pat_' + tag), rq = row('Quin_' + tag), rr = row('Rae_' + tag);
  check(rp[6] === 1 && rp[4] === 0 && rp[7] === 7, `Pat shows as away, for 7 minutes, and not as online for a game from before (${JSON.stringify(rp.slice(4))})`);
  check(rq[6] === 2 && rq[4] === 1 && rq[7] === 0, `Quin is playing (${JSON.stringify(rq.slice(4))})`);
  check(rr[6] === 0 && rr[4] === 0 && rr[7] === 0, `Rae left: offline at once, last played just now (${JSON.stringify(rr.slice(4))})`);
  check(bd.online >= 1 && bd.away >= 1, `the counts: ${bd.online} playing, ${bd.away} away`);

  // v0.35: an offer for a company that isn't public. Uma's game sends her two companies; Vic offers for the private one
  const Um = (await call('/register', { name: 'Uma_' + tag, password: 'secret1' })).d, Vi = (await call('/register', { name: 'Vic_' + tag, password: 'secret1' })).d;
  await call('/sync', { company: 'Uma Main', nw: 5e5, level: 4, flow: {}, list: [['cuma1', 'Uma Main', 4, 4e5, 50, 0, 0], ['cuma2', 'Uma Side', 2, 1e5, 10, 0, 0], ['bad id!', 'x', 1, 1, 1, 0, 0]] }, Um.token);
  check((await call('/offer', { seller: 'Uma_' + tag, cid: 'cuma2', prem: .2, value: 50 }, Vi.token)).d.value === 1e5, 'v0.35: an offer at a stale value is refused, with the value now');
  check((await call('/offer', { seller: 'Uma_' + tag, cid: 'nope', prem: .2, value: 1e5 }, Vi.token)).status === 404, 'a company she doesn’t have is refused');
  check((await call('/offer', { seller: 'Vic_' + tag, cid: 'cuma2', prem: .2, value: 1e5 }, Vi.token)).status === 400, 'nobody can offer for their own company');
  const vo = await call('/offer', { seller: 'Uma_' + tag, cid: 'cuma2', prem: .2, value: 1e5 }, Vi.token);
  check(vo.status === 200 && vo.d.amount === 120000, `Vic offers 20% over Uma Side’s $100k: $${vo.d.amount}`);
  const us = await call('/sync', { company: 'Uma Main', nw: 5e5, level: 4, flow: {} }, Um.token), uo = (us.d.offers || []).find(x => x.id === vo.d.id);
  check(uo && uo.role === 'seller' && uo.cid === 'cuma2' && uo.ticker === '' && uo.company === 'Uma Side', `Uma’s game hears about it, and which company (${JSON.stringify(uo)})`);
  const ua = await call('/offer/answer', { id: vo.d.id, accept: true, co: '{"company":"Uma Side","lots":[]}' }, Um.token);
  check(ua.status === 200 && ua.d.gets === 120000, `Uma accepts: all $${ua.d.gets} is hers (no shareholders)`);
  const vs = (await call('/sync', { company: 'Vic Vans', nw: 9e5, level: 4, flow: {} }, Vi.token)).d.offers.find(x => x.id === vo.d.id);
  check(vs && vs.status === 'sold' && /Uma Side/.test(vs.co || ''), 'Vic’s game gets the company');
  await call('/sync', { company: 'Uma Main', nw: 5e5, level: 4, flow: {}, list: [['cuma1', 'Uma Main', 4, 4e5, 50, 0, 0]] }, Um.token);
  check((await call('/offer', { seller: 'Uma_' + tag, cid: 'cuma1', prem: .2, value: 4e5 }, Vi.token)).status === 400, 'and nobody can buy a player’s only company');

  // v0.38: several public companies a player, by level; each reported, priced and run on its own; going private
  const We = (await call('/register', { name: 'Wes_' + tag, password: 'secret1' })).d, Xa = (await call('/register', { name: 'Xan_' + tag, password: 'secret1' })).d;
  const wsync = (level, pubs) => call('/sync', { company: 'Wes Works', nw: 1e6, level, flow: {}, ...(pubs ? { pubs, inflow: true } : {}) }, We.token);
  await wsync(3);
  const ip1 = await call('/ipo', { f: .2, div: .3, cid: 'cwes1', company: 'Wes Works', book: 2e5, profit: 1000, growth: 1 }, We.token);
  check(ip1.status === 200 && ip1.d.mine && ip1.d.mine.cid === 'cwes1', `v0.38: Wes Works goes public, and the listing knows which company (${ip1.d.ticker})`);
  const ip2a = await call('/ipo', { f: .2, div: .3, cid: 'cwes2', company: 'Wes Two', book: 2e5, profit: 1000, growth: 1 }, We.token);
  check(ip2a.status === 409 && /Level 5/.test(ip2a.d.error), `a second public company waits for Level 5 (“${ip2a.d.error}”)`);
  check((await call('/ipo', { f: .2, div: .3, company: 'Wes Two', book: 2e5, profit: 1000, growth: 1 }, We.token)).status === 409, 'a game from before (no company id) still gets one listing');
  await wsync(5);
  const ip2 = await call('/ipo', { f: .3, div: .3, cid: 'cwes2', company: 'Wes Two', book: 3e5, profit: 2000, growth: 1 }, We.token);
  check(ip2.status === 200 && ip2.d.ticker && ip2.d.ticker !== ip1.d.ticker, `at Level 5, a second: ${ip2.d.ticker}`);
  check((await call('/ipo', { f: .2, div: .3, cid: 'cwes2', company: 'Wes Two', book: 3e5, profit: 2000, growth: 1 }, We.token)).status === 409, 'the same company can’t be listed twice');
  const t1 = ip1.d.ticker, t2 = ip2.d.ticker; await new Promise(r => setTimeout(r, 16000));   // reports closer than 15 s apart don't count
  const ws = await wsync(5, [{ ticker: t1, company: 'Wes Works', book: 2.5e5, profit: 1500, growth: 1, div: 0 }, { ticker: t2, company: 'Wes Two', book: 3.5e5, profit: 2500, growth: 1, div: 100 }]);
  check(ws.status === 200 && Array.isArray(ws.d.mines) && ws.d.mines.length === 2 && ws.d.mines.map(m => m.cid).sort().join() === 'cwes1,cwes2', 'a sync reports both, and hears back about both');
  const w2 = ws.d.mines.find(m => m.ticker === t2), w1 = ws.d.mines.find(m => m.ticker === t1);
  check(w2 && w2.paid === 100 && w1 && w1.paid === 0, `each pays its own dividends (${w1 && w1.paid}, ${w2 && w2.paid})`);
  const wdv = await call('/dividend', { rate: .5, ticker: t2 }, We.token);
  check(wdv.status === 200 && wdv.d.mine.ticker === t2 && wdv.d.mine.divr === .5, 'the dividend is set for the one named');
  check((await call('/dividend', { rate: .5, ticker: 'MB10' }, We.token)).status === 400, 'and never for someone else’s');
  // Xan buys new shares of Wes Two
  let tq = await call('/shares', { ticker: t2, side: 'buy', shares: 1000, price: 1e-6 }, Xa.token);
  if (tq.status === 409 && tq.d.price) tq = await call('/shares', { ticker: t2, side: 'buy', shares: 1000, price: tq.d.price }, Xa.token);
  check(tq.status === 200 && tq.d.holding && tq.d.holding[1] === 1000, `Xan buys 1,000 new ${t2} shares`);
  const wown = await call('/shares', { ticker: t1, side: 'buy', shares: 10, price: 1 }, We.token);
  check(wown.status === 400, 'Wes can’t buy shares of any of his own companies');
  // going private: every share outside, at today's price plus 10%; Xan is paid at his next sync
  const gp = await call('/private', { ticker: t2, book: 3.5e5, profit: 2500, growth: 1 }, We.token);
  check(gp.status === 200 && gp.d.cost > 0 && gp.d.shares > 1000, `Wes Two goes private: ${gp.d.shares} shares for $${gp.d.cost}`);
  check((await call('/private', { ticker: t2 }, We.token)).status === 400, 'only once');
  const xs = await call('/sync', { company: 'Xan Ltd', nw: 1e5, level: 2, flow: {} }, Xa.token), po = (xs.d.paidOut || []).find(x => x[0] === t2);
  check(po && near(po[2], 1000 * gp.d.price, 1) && !(xs.d.holdings || []).some(x => x[0] === t2), `Xan’s shares are bought at $${gp.d.price} each ($${po && po[2]})`);
  const ws2 = await wsync(5, [{ ticker: t1, company: 'Wes Works', book: 2.5e5, profit: 1500, growth: 1 }]);
  check(ws2.d.mines.length === 1 && ws2.d.mines[0].ticker === t1, 'Wes’s game hears that only Wes Works is public now');
  const wm = await call('/me', null, We.token); check(wm.d.ticker === t1, 'his first listing is still the one games from before see');
  const ip3 = await call('/ipo', { f: .2, div: .3, cid: 'cwes2', company: 'Wes Two', book: 3e5, profit: 2000, growth: 1 }, We.token);
  check(ip3.status === 200 && ip3.d.ticker !== t2, 'it can list again, under a new ticker');
  const gp1 = await call('/private', { ticker: t1, book: 2.5e5, profit: 1500, growth: 1 }, We.token);
  check(gp1.status === 200 && (await call('/me', null, We.token)).d.ticker === ip3.d.ticker, 'when the first goes private, the next takes its place for games from before');

  // log out
  check((await call('/save', { clear: true }, A.token)).status === 200, 'starting over twice is fine');
  check((await call('/save', null, A.token)).d.save === null, 'her save is gone from the server');
  check((await call('/logout', {}, A.token)).status === 200 && (await call('/me', null, A.token)).status === 401, 'logging out ends the session');

  console.log(problems.length ? `\n${problems.length} FAILED` : '\nall server checks passed');
  process.exit(problems.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
