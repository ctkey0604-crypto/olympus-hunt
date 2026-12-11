'use strict';
/* ============================================================================
   MADE-UP COMPANIES FOR SALE (v0.50)
   Millbrook's made-up companies (35_world.js) are whole companies now. At any moment each one has a town of its own, worked
   out from the world clock (simCo): the product it makes and what goes into it, buildings of the right levels on the lots
   its level opens, an HQ and storage big enough for them, some goods, and the rest in cash, adding up to exactly what it's
   worth. Invest → For sale lists them, and you can buy one: it becomes one of your companies just as you saw it.
   - Its owner knows what it's worth (simTerms): the best of today's value, the last day's average and where it will be in
     6 hours, so a dip or a jump coming doesn't make it cheap. On top of that a premium for a business that's up and running:
     25%, more if it's growing fast or its product is selling well, 10% when its owner is about to retire. Prices hold for
     10 minutes, and are the same for everyone.
   - Haggling (simOffer): pay the asking price and it's yours. Offer less and they may take it (each owner has a hidden least
     they'll take, 4 to 9% under the asking price, more off when they're about to retire), or make a counter-offer, good for
     10 minutes. Every round they dig in a little more, and after 3 they take a break for half an hour. Under 85% of the
     asking price is an insult: they won't talk to you for half an hour, and for a day they ask you 5% more.
   - One that's in trouble (going bust within a day) or has only just opened isn't for sale.
   - Each one is bought once, first come first served: the server keeps the list (/api/simbuy), every game hides a bought one
     and the news says who bought it. You pay from the company you're in, as with offers for players' companies: what it
     buys is all yours if that one is, or belongs to the public company that pays. Paying never counts as profit or toward a
     level (the new company's put is the price), and closing it gets back less than it cost, so there's nothing to farm.
   - ROOT.grp.simTalk = { sid: { r: rounds, c: counter-offer, cu: until, lock: until, bump: until, at: last talk } } (world
     seconds); ROOT.grp.simBuys = [[sid, company, wt]], what you've bought (for a game with no server, and until it answers).
   ========================================================================== */
const SIM_Q = 600, SIM_PREM = .25, SIM_EARN = 15, SIM_EARN_CAP = .25, SIM_LOWBALL = .85, SIM_LOCK = 1800, SIM_BUMP = 86400, SIM_ROUNDS = 3, SIM_MIN_AGE = 3600, SIM_TROUBLE = 86400;
const SIM_BOUGHT = new Map();   // sim n -> { wt, who }
function simSid(s) { return 's' + s.n; }
function simBuyOf(s) { return SIM_BOUGHT.get(s.n) || null; }
function simGone(s, t) { const b = SIM_BOUGHT.get(s.n); return !!b && b.wt <= t; }
function simBuyEvent(s, b) { return { t: b.wt, j: -1, kind: 'up', jumps: [], sim: s.n, text: `${b.who} buys ${s.co} from ${s.name}` }; }
function simBySid(sid) { return typeof sid === 'string' && /^s\d+$/.test(sid) ? simsAlive(WT).find(s => s.n === +sid.slice(1)) || null : null; }

/* ---------- who has bought which (the server's list, and your own) ---------- */
function simMark(n, wt, who) {
  if (!(n >= 0) || SIM_BOUGHT.has(n) || !Number.isFinite(wt)) return;
  const b = { wt, who: String(who || 'A player').slice(0, 24) }; SIM_BOUGHT.set(n, b); SIM_NOW.t = -1;
  if (!WS.ready) return;
  const s = simOf(n);
  WS.evs = WS.evs.filter(e => !(e.sim === n && e.t > wt));   // nothing more from it after that
  if (wt >= WS.evFrom && wt <= WS.evTo && wt < s.end) { const e = simBuyEvent(s, b); let k = WS.evs.length; while (k > 0 && WS.evs[k - 1].t > e.t) k--; WS.evs.splice(k, 0, e); }
}
function simBuysTake(list) {
  if (Array.isArray(list)) for (const r of list) if (Array.isArray(r) && /^s\d+$/.test(r[0])) simMark(+r[0].slice(1), (+r[3] || 0) / 1000 - WORLD.epoch, r[1]);
  const own = ROOT && ROOT.grp && ROOT.grp.simBuys;
  if (Array.isArray(own)) for (const r of own) if (Array.isArray(r) && /^s\d+$/.test(r[0])) simMark(+r[0].slice(1), +r[2], NET.name || mainCo().company);
}

/* ---------- what it's worth, and what its owner asks ---------- */
function simTq(t = WT) { return Math.floor(t / SIM_Q) * SIM_Q; }
const SIM_TERMS = new Map();
function simTerms(s, t = WT) {
  const tq = simTq(t), key = s.n + '|' + tq; let T = SIM_TERMS.get(key); if (T) return T;
  T = simTermsAt(s, tq); SIM_TERMS.set(key, T); if (SIM_TERMS.size > 500) SIM_TERMS.delete(SIM_TERMS.keys().next().value);
  return T;
}
function simRound(v) { const m = Math.pow(10, Math.max(1, Math.floor(Math.log10(Math.max(1, v))) - 2)); return Math.ceil(v / m) * m; }
function simTermsAt(s, tq) {
  const now = simNw(s, tq), p = simProd(s, tq), left = s.end - tq, T = { tq, now, p, left, age: tq - s.born };
  let sum = 0, k = 0, peak = now, ago = now;
  for (let h = 1; h <= 24; h++) { const t = tq - h * 3600; if (t >= s.born + 1800) { const v = simNw(s, t); sum += v; k++; peak = Math.max(peak, v); ago = v; } }
  T.level = Math.max(simLevel(peak), PRODUCTS[p].ring);   // levels only go up, and it has the level its product needs
  T.day = ago > 0 ? now / ago - 1 : 0;                    // how it did over the last day (or since it opened)
  if (tq < s.born || tq >= s.end) { T.no = 'Closed'; return T; }
  if (T.age < SIM_MIN_AGE) { T.no = 'Just opened: its owner isn’t selling yet'; return T; }
  if (s.busts && left < SIM_TROUBLE) { T.no = 'In trouble: its owner is too busy trying to save it to sell'; return T; }
  const avg = k ? sum / k : now, ahead = tq + 6 * 3600 < s.end ? simNw(s, tq + 6 * 3600) : now;
  T.co = simBuild(s, T); T.profit = withCo(T.co, steadyNet); T.cost = simCost(T.co);
  // they know their company: a dip or a rise coming doesn't make it cheap, and they won't take less than it would cost you
  // to set it up yourself (its buildings count 60% of their cost in its value)
  T.fair = Math.max(now, avg, ahead, T.cost);
  const day = tq + 86400 < s.end ? simNw(s, tq + 86400) : now;
  T.growth = day / now - 1;
  T.hot = goodsRatio(p, tq) - 1;
  T.retiring = !s.busts && left < 2 * 86400;
  T.prem = T.retiring ? .1 : SIM_PREM + clamp(T.growth * .4, 0, .2) + (T.hot > .08 ? .1 : 0);
  T.earn = Math.min(SIM_EARN_CAP * T.fair, SIM_EARN * Math.max(0, T.profit)) * (T.retiring ? .5 : 1);   // and what it makes: as investors count it
  T.ask = simRound(T.fair * (1 + T.prem) + T.earn);
  const w = hu(1790, s.n);
  T.walk = T.ask * (T.retiring ? .86 + .04 * w : .91 + .05 * w);   // the least they'll take (never shown)
  T.floor = T.ask * (T.retiring ? .78 : SIM_LOWBALL);               // under this, an offer is an insult
  return T;
}
// the terms as they stand with you: a day's 5% more after an insult, a little firmer every round, a counter-offer on the table
function simTalkOf(s) { const G = ROOT && ROOT.grp; return (G && G.simTalk && G.simTalk[simSid(s)]) || null; }
function simQuote(s) {
  const T = simTerms(s); if (T.no) return T;
  const q = Object.assign({}, T), H = simTalkOf(s);
  if (H && H.bump > WT) { q.ask = simRound(T.ask * 1.05); q.walk *= 1.05; q.floor *= 1.05; q.bumped = true; }
  q.rounds = H && WT - (H.at || 0) < SIM_LOCK ? H.r || 0 : 0;
  q.walk = Math.min(q.ask, q.walk * Math.pow(1.02, q.rounds));
  if (H && H.lock > WT) q.lock = H.lock;
  if (H && H.c > 0 && H.cu > WT) q.counter = Math.min(H.c, q.ask);
  return q;
}
function simTalkPrune() { const G = grp(), o = G.simTalk || (G.simTalk = {}); for (const k in o) if (WT - Math.max(o[k].at || 0, o[k].bump || 0, o[k].lock || 0) > 2 * 86400) delete o[k]; return o; }
// what they say to an offer of amt: { deal: the price } | { counter: their price } | { no: why }
function simOffer(s, amt) {
  const q = simQuote(s); if (q.no) return { no: q.no };
  if (q.lock) return { no: `${s.name} won’t talk to you for another ${leftMin((q.lock - WT) * 1000)}` };
  if (q.counter && amt >= q.counter) return { deal: q.counter };
  if (amt >= q.ask) return { deal: q.ask };
  if (amt >= q.walk) return { deal: Math.round(amt) };
  const k = simSid(s), o = simTalkPrune(), H = o[k] || (o[k] = { r: 0 });
  H.at = WT;
  if (amt < q.floor) { H.lock = WT + SIM_LOCK; H.bump = WT + SIM_BUMP; H.r = 0; H.c = 0; return { no: `${s.name} laughs at ${money(amt, false)} and won’t talk to you for half an hour. For a day they’ll ask you 5% more`, insult: true }; }
  H.r = q.rounds + 1;
  if (H.r > SIM_ROUNDS) { H.lock = WT + SIM_LOCK; H.r = 0; H.c = 0; return { no: `${s.name} has heard enough offers for now: try again in half an hour` }; }
  H.c = Math.min(q.ask, simRound(Math.max(q.walk * 1.02, (amt + q.ask) / 2))); H.cu = WT + SIM_Q;
  return { counter: H.c };
}

/* ---------- the company itself ---------- */
// the product it makes and what goes into it, nearest first, as many as a company can make (5)
function simChain(main) {
  const out = [main], q = [main];
  while (q.length && out.length < MAX_ACTIVE_PRODUCTS) { const p = q.shift(); for (const r in PRODUCTS[p].rec) if (!out.includes(r) && out.length < MAX_ACTIVE_PRODUCTS) { out.push(r); q.push(r); } }
  return out;
}
// how many building levels of each it needs for one of the main product's, to keep up
function simWeights(chain) {
  const w = {}, per = (p, q) => PRODUCTS[p].rec[q] * PRODUCTS[q].sec / (PRODUCTS[p].sec * PRODUCTS[q].out);
  const of = (q, d) => { if (q === chain[0]) return 1; if (d > 6) return 0; let v = 0; for (const p of chain) if (PRODUCTS[p].rec[q]) v += of(p, d + 1) * per(p, q); return v; };
  for (const p of chain) w[p] = Math.max(.2, of(p, 0));
  return w;
}
function simBldCost(p, lv) { const b = buildCost(p); let v = b; for (let j = 0; j < lv - 1; j++) v += Math.round(b * UPGRADE_MULT[j]); return v; }
// its buildings for about `budget` spent, as a sensible owner would have them: of all the ways to make its product (on its own,
// or with some of what goes into it made too, in the right numbers, at the levels a company like it builds to, on the lots
// its level opens and with the HQ room they need), the one that makes the most money in the long run (steadyNet). What
// it doesn't spend is its cash.
function simLay(c, s, main, L, budget) {
  const full = simChain(main), lots = [];
  for (let i = 0; i < LOTS; i++) if (i !== HQ_LOT && ZONE_LEVEL[Math.floor(i / 12)] <= L) lots.push(i);
  lots.sort((a, b) => ZONE_LEVEL[Math.floor(a / 12)] - ZONE_LEVEL[Math.floor(b / 12)] || a - b);   // Main Street first
  const hqFor = u => {   // the HQ room it needs, bought as you would (a slot at a time from 40 slots up)
    let cap = HQ_CAP[0], v = 0; if (cap >= u) return { h: 0, n: 0, v };
    for (let h = 0; h < HQ_BASE_TOP; h++) for (let k = 0; k < HQ_UNITS[h].length; k++) { cap += HQ_UNITS[h][k][0]; v += HQ_UNITS[h][k][1]; if (cap >= u) return k + 1 < HQ_UNITS[h].length ? { h, n: k + 1, v } : { h: h + 1, n: 0, v }; }
    return null;
  };
  const order = n => Object.keys(n).sort((a, b) => tierOf(a) - tierOf(b) || PIDS.indexOf(a) - PIDS.indexOf(b));   // raw materials nearest the middle
  const place = (n, lv, full) => {
    const arr = new Array(LOTS).fill(null); arr[HQ_LOT] = { b: 'hq', lv: 1 }; let i = 0;
    for (const p of order(n)) for (let j = 0; j < n[p]; j++) arr[lots[i++]] = full ? { b: p, lv, prog: 0, running: false, stall: '', autoBuy: false, spent: simBldCost(p, lv) } : { b: p, lv };
    return arr;
  };
  let best = null;
  const tryChain = chain => {
    const w = simWeights(chain);
    for (let lv = [1, 1, 1, 2, 3][L]; lv <= [1, 2, 3, 5, 5][L]; lv++) {
      let last = -Infinity, drops = 0;
      for (let j = 1; j <= 2 * LOTS; j++) {
        const n = {}, k = j / 2; let cnt = 0, cost = 0;
        for (const p of chain) { n[p] = Math.max(1, Math.round(k * w[p])); cnt += n[p]; cost += n[p] * simBldCost(p, lv); }
        if (cnt > lots.length) break;
        const hq = hqFor(cnt * lv); if (!hq) break;
        cost += hq.v; if (cost > budget) break;
        const pr = steadyNet(place(n, lv, false));
        if (!best || pr > best.pr + 1e-6) best = { cost, n, lv, hq, pr };
        if (pr < last) { if (++drops >= 2) break; } else drops = 0;   // past what its market will take
        last = pr;
      }
    }
  };
  withCo(c, () => {
    for (let m = 1; m <= full.length; m++) tryChain(full.slice(0, m));
    if (!best || best.pr <= 0) tryChain([s.branch]);   // nothing pays: its raw material, as it started
  });
  if (!best) {   // a start-up: a few of its raw material
    const p = s.branch, m = clamp(Math.floor(budget / buildCost(p)), 0, 6);
    best = { n: m ? { [p]: m } : {}, lv: 1, hq: { h: 0, n: 0, v: 0 } };
  }
  c.lots = place(best.n, best.lv, true);
  c.unlocked = { [s.branch]: true }; c.inv = {};
  const ord = order(best.n); for (const p of ord) c.unlocked[p] = true;
  c.hqLv = best.hq.h; c.hqPart = best.hq.n ? { lv: best.hq.h, n: best.hq.n } : null; c.whLv = [0, 0, 0, 1, 2][L];
  c.spent = { hq: best.hq.v, wh: WH_COST.slice(0, c.whLv).reduce((a, x) => a + x, 0) };
  c.stats = { sales: 0, built: c.lots.filter(l => l && l.b !== 'hq').length };
  const room = WH_CAP[c.whLv] * .5 / Math.max(1, ord.length);
  ord.forEach((p, k) => { const q = Math.floor(room * (.3 + .7 * hu(1795 + k, s.n))); if (q > 0) c.inv[p] = q; });
  return ord;
}
// the company: built from what it was worth at the hour (so it doesn't change minute to minute), with the rest in cash, so
// that its value in your game is exactly what it's worth now
function simBuild(s, T) {
  const nw = T.now, L = T.level, c = blankCo(s.co, s.branch);
  Object.assign(c, { level: L, tut: TUT_DONE, goal: GOALS.length, pubTut: 1, mgr: { star: 0, order: 'grow', paid: 0, t: 0 } });
  if (L > 1) c.boostLeft = 0;
  const th = Math.max(s.born, Math.floor(T.tq / 3600) * 3600);
  let budget = 1.4 * Math.max(500, Math.min(simBase(s, th), nw));
  for (let k = 0; k < 8; k++) {
    simLay(c, s, T.p, L, budget); c.cash = 0;
    const cash = nw - withCo(c, townValue);
    if (cash >= nw * .08 || budget < 400) { c.cash = Math.max(0, Math.round(cash)); break; }
    budget *= .8;
  }
  withCo(c, () => { for (const l of c.lots) if (l && l.b !== 'hq') l.autoBuy = buysPay(l.b); });   // as a new building of yours would
  return c;
}
// what it would cost you to set it up yourself: its cash and goods, and everything that's gone into it in full
function simCost(c) { return withCo(c, () => { let v = c.cash + c.spent.hq + c.spent.wh + researchSpent(); for (const l of c.lots) if (l && l.b !== 'hq') v += l.spent; for (const p in c.inv) v += c.inv[p] * price(p); return v; }); }
function simCo(s, t = WT) { return simBuild(s, simTerms(s, t)); }   // a fresh one, to buy
function simCoView(s) { const T = simTerms(s); if (!T.co) { T.co = simBuild(s, T); T.profit = withCo(T.co, steadyNet); } return { c: T.co, profit: T.profit }; }

/* ---------- buying one ---------- */
function simWhyNot(s) {   // everything but the money
  if (NET_API && !NET.token) return 'Log in first (Menu → Online): each company can be bought once, by the first player to ask';
  if (!s) return 'Pick a company';
  if (simGone(s, WT)) return 'Another player has bought it';
  const why = nextSlotWhy(); if (why) return why.replace('to found a second company', 'to own a second company');
  if (mainCo().offers && mainCo().offers.out) return 'You have an offer out for a company: wait for the answer, or call it off';
  return '';
}
function simCantPay(amt) { return S.cash < amt ? `${S.company} has ${money(Math.max(0, S.cash), false)}: not enough (you pay from the company you’re in)` : ''; }
function simPct() { return clamp(UI.simo == null ? 95 : UI.simo, 70, 100); }
function simOfferAmt(q) { return Math.round(q.ask * simPct() / 100); }
async function simBuy(s, price) {
  const e = simWhyNot(s) || simCantPay(price); if (e) throw new Error(e);
  const P = S, put = allYours(P), O = offerOwner(P), sid = simSid(s);
  P.cash -= price; if (put) P.put = (P.put || 0) - price;   // out to you first, as an offer is (it doesn't move a level)
  if (NET_API) {
    try { await netCall('/simbuy', { sid, co: s.co, price: Math.round(price) }); }
    catch (er) {
      P.cash += price; if (put) P.put = (P.put || 0) + price;
      if (er.status === 409) simMark(s.n, WT, (er.data && er.data.who) || 'Another player');
      throw er;
    }
  }
  const c = simCo(s);
  while (allCos().some(x => x.company.toLowerCase() === c.company.toLowerCase())) c.company = c.company.slice(0, 21) + ' II';
  Object.assign(c, { put: price, savedAt: nowMs(), simFrom: { sid, owner: s.name, price: Math.round(price), wt: Math.floor(WT) } });
  const pr = withCo(c, steadyNet); if (pr > 0) Object.assign(c, { prof: new Array(60).fill(pr / 60), profN: 60, profAvg: pr, profLong: pr });   // it's been running: its profit shows from the start
  if (O) { O.gid = O.gid || 'g' + Math.floor(nowMs()).toString(36); c.subOf = O.gid; }
  grp().cos.push(c); withCo(c, adoptCo);
  const G = grp(), wt = WS.ready ? Math.min(WT, WS.evTo) : WT;   // (the news so far runs to WS.evTo: it goes in now)
  (G.simBuys || (G.simBuys = [])).push([sid, s.co, wt]); if (G.simBuys.length > 60) G.simBuys.splice(0, G.simBuys.length - 60);
  if (G.simTalk) delete G.simTalk[sid];
  simMark(s.n, wt, NET.name || mainCo().company);
  pushNews(`${(O || mainCo()).company} buys ${c.company} from ${s.name} for ${money(price, false)}`, 'you');
  if (LOG.onToast) LOG.onToast(`${c.company} is yours! Find it in Your companies`, 'big', 'level');
  saveLocal(); netSaveNow();
  return '';
}
// the buttons: an offer at the slider, the asking price, or their counter-offer
async function simTalkAct(kind) {
  const s = simBySid(UI.simSel); if (!s) throw new Error('Pick a company');
  const q = simQuote(s); if (q.no) throw new Error(q.no);
  const amt = kind === 'ask' ? q.ask : kind === 'counter' && q.counter ? q.counter : simOfferAmt(q);
  const e = simWhyNot(s) || simCantPay(amt); if (e) throw new Error(e);
  const r = simOffer(s, amt);
  if (r.deal) return simBuy(s, r.deal);
  saveLocal();
  if (r.counter) return `${s.name} won’t take ${money(amt, false)}, but would take ${money(r.counter, false)}`;
  throw new Error(r.no);
}

/* ---------- on screen: Invest → For sale ---------- */
let SIM_SER = null;
function simSeries(sid) {   // what it's been worth, the last two days (each point the average of the two hours before it: the trend, not every wobble)
  const s = simBySid(sid); if (!s) return [];
  const key = sid + '|' + Math.floor(WT / 60); if (SIM_SER && SIM_SER.key === key) return SIM_SER.pts;
  const t1 = WT, t0 = Math.max(s.born, t1 - 2 * 86400), out = [], step = Math.max(300, (t1 - t0) / 96);
  const avg = t => { let v = 0, n = 0; for (let k = 0; k < 12; k++) { const u = t - k * 600; if (u >= s.born) { v += simNw(s, u); n++; } } return n ? v / n : simNw(s, t); };
  for (let t = t0 + step; t < t1; t += step) out.push([t, avg(t)]);
  out.push([t1, avg(t1)]); SIM_SER = { key, pts: out }; return out;
}
Object.assign(LIVE, {
  simo: () => { const s = simBySid(UI.simSel), q = s && simQuote(s); return q && !q.no ? `${money(simOfferAmt(q), false)} (${simPct()}% of the asking price)` : ''; },
  simcu: () => { const s = simBySid(UI.simSel), H = s && simTalkOf(s); return H && H.cu > WT ? leftMin((H.cu - WT) * 1000) + ' left' : ''; },
  simlock: () => { const s = simBySid(UI.simSel), H = s && simTalkOf(s); return H && H.lock > WT ? leftMin((H.lock - WT) * 1000) : ''; },
});
function simAgeTxt(sec) { return agoTxt(Math.round(sec / 60)); }
function simSaleView(tabs) {
  simBuysTake(null);
  const list = simsAlive(WT).map(s => ({ s, q: simQuote(s) })).sort((a, b) => (a.q.no ? 1 : 0) - (b.q.no ? 1 : 0) || b.q.now - a.q.now);
  if (!list.some(x => simSid(x.s) === UI.simSel)) UI.simSel = list.length ? simSid(list[0].s) : null;
  const X = list.find(x => simSid(x.s) === UI.simSel), conf = UI.confirm;
  const sig = `sale|${UI.simSel}|${simTq()}|${list.map(x => x.s.n).join()}|${conf}|${cashBand(S.cash)}|${S.company}|${NET.token ? 1 : 0}|${X ? JSON.stringify(simTalkOf(X.s) || {}) : ''}|${allCos().length}`;
  const intro = `<p class="m-sub">Millbrook’s other companies, run by people who aren’t players. New ones open every few hours and grow at their own pace. Buy one and it becomes one of your companies, with its buildings, goods and cash, just as you see it here. Each can be bought once: the first player to agree a price gets it.</p>`;
  if (!X) return { sig, title: 'Invest', html: tabs + intro + lockCard('house', 'Nothing for sale right now', 'New companies open every few hours. Look again soon.') };
  const rows = list.map(({ s, q }) => `<button type="button" class="st-row ${simSid(s) === UI.simSel ? 'sel' : ''}" data-act="simsel" data-t="${simSid(s)}">${iconImg(q.p, 36)}
      <span class="nm"><b>${esc(s.co)}</b><small>${esc(s.name)} · Lv ${q.level} · ${PRODUCTS[q.p].name}</small></span>
      <span class="px2"><b>${money(q.now, false)}</b><small class="${q.no ? 'red' : q.retiring ? 'olive' : 'muted'}">${q.no ? 'not for sale' : q.retiring ? 'retiring' : 'asks ' + money(q.ask, false)}</small></span></button>`).join('');
  const { s, q } = X, V = simCoView(s), c = V.c, P = PRODUCTS[q.p];
  const bl = {}; for (const l of c.lots) if (l && l.b !== 'hq') { const k = l.b + '|' + l.lv; bl[k] = (bl[k] || 0) + 1; }
  const blds = Object.keys(bl).map(k => { const [p, lv] = k.split('|'); return `<div class="sc-b">${iconImg(p, 24)}<span><b>${bl[k]} × ${PRODUCTS[p].bld}</b> <small class="muted">Lv ${lv}</small></span></div>`; }).join('') || '<p class="muted" style="font-size:13px">No buildings yet: it’s all in cash.</p>';
  let gv = 0; withCo(c, () => { for (const p in c.inv) gv += c.inv[p] * price(p) * .9; });
  const nb = c.lots.filter(l => l && l.b !== 'hq').length, made = Object.keys(c.unlocked).filter(p => p !== s.branch || c.lots.some(l => l && l.b === p));
  const why = simWhyNot(s);
  let buy;
  if (q.no) buy = `<p style="font-size:13px"><b class="red">Not for sale.</b> ${esc(q.no)}.</p>`;
  else if (q.lock) buy = `<p style="font-size:13px">${esc(s.name)} won’t talk to you for another <b data-live="simlock"></b>.${q.bumped ? ' After that, for the rest of the day, they’ll ask you 5% more.' : ''}</p>`;
  else {
    const block = e => e ? ` data-cost="0" data-block="${esc(e)}"` : '';
    buy = `<div class="kv"><span>Worth (its value in your game)</span><b>${money(q.now, false)}</b><span>To set it up yourself</span><b>${money(q.cost, false)}</b><span>Asking price</span><b class="gold">${money(q.ask, false)}</b>
        <span>Paid from</span><b>${esc(S.company)} (cash <b data-live="cash"></b>)${offerOwner() ? `, owned by ${esc(offerOwner().company)}` : ''}</b></div>
      <p class="muted" style="font-size:12px;margin:6px 0">${q.retiring ? `${esc(s.name)} wants to retire soon, so asks only 10% over what it would cost you to set up, and a little for its profit.` : `What it would cost you to set up, ${Math.round(q.prem * 100)}% more for a business that’s up and running${q.growth > .1 ? ' and growing fast' : ''}${q.hot > .08 ? ` with ${P.name.toLowerCase()} selling well` : ''}, and about ${SIM_EARN} minutes of its profit.`}${q.bumped ? ' 5% more for you today, after your last offer.' : ''} Owners know what their company is worth and where it’s heading, and they haggle a little, but offer too little and they’ll take offence.</p>
      ${q.counter ? `<p style="font-size:13px"><b>${esc(s.name)}</b> would take <b class="gold">${money(q.counter, false)}</b>. <span class="muted" data-live="simcu"></span></p>
        <div class="trade"><button class="btn ${conf === 'simc' ? 'danger' : 'gold'} small" type="button" data-act="simcounter"${block(why || simCantPay(q.counter))}>${conf === 'simc' ? `Tap again: pay ${money(q.counter, false)}` : `Accept ${money(q.counter, false)}`}</button></div>` : ''}
      ${slide('simo', 'Your offer', 'simo', 70, 100, 1, simPct())}
      <div class="trade"><button class="btn ${conf === 'simo' ? 'danger' : ''} small" type="button" data-act="simoffer"${block(why)}>${conf === 'simo' ? 'Tap again: make the offer' : 'Make this offer'}</button>
        <button class="btn ${conf === 'sima' ? 'danger' : 'gold'} small" type="button" data-act="simask"${block(why || simCantPay(q.ask))}>${conf === 'sima' ? `Tap again: pay ${money(q.ask, false)}` : `Pay the asking price`}</button></div>
      ${why ? `<p class="muted" style="font-size:12px">${esc(why)}</p>` : ''}`;
  }
  return { sig, title: 'Invest', html: tabs + intro + `<div class="st-wrap"><div class="st-list">${rows}</div><div class="st-detail">
      <div class="side-head">${iconImg(q.p, 54)}<div style="flex:1"><h2>${esc(s.co)}</h2><span class="muted">run by <b>${esc(s.name)}</b> · opened ${simAgeTxt(q.age)} ago · ${LEVELS[q.level].name}</span></div>
        <div style="text-align:right"><b class="num gold" style="font-size:30px;line-height:1">${money(q.now, false)}</b><br><span class="${q.day >= 0 ? 'olive' : 'red'}">${pctTxt(q.day)}</span> <span class="muted" style="font-size:12px">${q.age < 86400 ? 'since it opened' : '1d'}</span></div></div>
      <canvas id="stChart" class="st-chart smooth" role="img" aria-label="${esc(s.co)}: what it’s been worth"></canvas>
      <div class="stat-grid">${pubStat('Makes', P.name)}${pubStat('Profit', 'about ' + money(V.profit, false) + '/min')}${pubStat('Level', `${q.level} · ${LEVELS[q.level].name}`)}${pubStat('Buildings', nb)}</div>
      <section class="card"><h3>What you get</h3><div class="sc-bl">${blds}</div>
        <div class="kv" style="margin-top:8px"><span>Cash</span><b>${money(c.cash, false)}</b><span>Goods</span><b>${money(gv, false)}</b><span>HQ</span><b>room for ${withCo(c, capMax)} building levels</b><span>Research</span><b>${made.map(p => PRODUCTS[p].name).join(', ')}</b></div>
        <p class="muted" style="font-size:12px">No manager comes with it: hire one in Your companies, or step in and run it yourself. Its goals and landmarks stay yours.</p></section>
      <section class="card"><h3>Buy ${esc(s.co)}</h3>${buy}</section></div></div>` };
}
