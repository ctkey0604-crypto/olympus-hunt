'use strict';
/* ============================================================================
   BIGGER GOALS (v0.23): Levels 5 to 10, the Bank, and landmarks.
   - Each level past Gold Hill opens a thing, not just a bigger number (LEVEL_PERKS). Levels count for each company, as
     before; the orders board and mastery go by your best company.
   - Simulated companies and the shared world still stop at Level 4 (MAX_LEVEL): every player, on any version, has to
     see the same Millbrook. Players go to TOP_LEVEL.
   - The Bank (Level 7): a company can borrow against what it's worth and pays interest by the minute. A loan is a debt
     in its value, so borrowing never opens a level or lifts a share price.
   - Landmarks: great buildings north of town, built in three stages that take goods (made or bought, v0.47) as well
     as cash. Each stage helps all your companies. A public company pays at most its fair share (v0.30: lmShare),
     so its shareholders never pay for what helps only your other companies.
   ========================================================================== */
const TOP_LEVEL = 10;
const LEVEL_PERKS = {
  5:  { name: 'Harbour',        perk: 'Taller buildings: up to Lv 6, with HQ room to match. Export orders: one more order at a time, half as big again, paying 10% more' },
  6:  { name: 'Railway',        perk: 'Buildings up to Lv 7. Bulk for your own factories runs half as big again' },
  7:  { name: 'Bank Street',    perk: 'Buildings up to Lv 8. The Bank: borrow against your company, at 3% an hour' },
  8:  { name: 'Research Lab',   perk: 'Buildings up to Lv 9. Mastery comes twice as fast and gives 3% a level (not 2%)' },
  9:  { name: 'Grand Exchange', perk: 'Buildings up to Lv 10. Your goods go to buyers far away: your selling moves Millbrook’s prices half as much' },
  10: { name: 'Tycoon Row',     perk: 'Buildings up to Lv 11. Every building runs 10% faster. You are the Tycoon of Millbrook' },
};
for (let L = 5; L <= TOP_LEVEL; L++) LEVELS[L] = { n: L, name: LEVEL_PERKS[L].name, nw: [0, 0, 0, 0, 0, 5e6, 25e6, 1e8, 5e8, 2.5e9, 1e10][L] };
MARKET_SIZE.push(5.5, 7, 9, 11, 13.5, 16);   // NPC demand keeps growing with the company's level
BULK_LEVEL.push(1, 1.5, 1.5, 1.5, 1.5, 1.5);  // the Railway: bulk half as big again from Level 6
const LOAN_LEVEL = 7, LOAN_MAX = .3, LOAN_RATE = .03 / 60;   // the most a company can owe (of what it's worth), and interest a minute

/* ---------- the perks ---------- */
function lvPerk(L, c = S) { return c.level >= L; }
function topPerk(L) { return topLevel() >= L; }
function lvSpeed(c = S) { return (c.level >= 10 ? 1.1 : 1) * lmSpeed(); }
// v0.23 hooks into the earlier rules
function ordExtraSlots() { return (topPerk(5) ? 1 : 0) + (lmStage('hall') >= 3 ? 1 : 0); }
function ordSize() { return topPerk(5) ? 1.5 : 1; }
function ordMultUp() { return (topPerk(5) ? .1 : 0) + .06 * lmStage('hall'); }
function mastBoost() { return topPerk(8) ? 1.5 : 1; }
function mastRate() { return topPerk(8) ? 2 : 1; }
function crowdOwnShare() { return S && S.level >= 9 ? .5 : 1; }

/* ---------- the Bank ---------- */
function loanOf(c = S) { return Math.max(0, c.loan || 0); }
function loanRoom() { return Math.max(0, townValue() * LOAN_MAX - loanOf()); }   // (its value already has the loan taken off)
function borrow(amt) {
  if (S.level < LOAN_LEVEL) return `The Bank opens at Level ${LOAN_LEVEL}`;
  amt = Math.min(amt, loanRoom()); if (!(amt >= 1000)) return 'The Bank won’t lend more against this company';
  S.loan = loanOf() + amt; S.cash += amt; return '';
}
function repay(amt) { amt = Math.min(amt, loanOf(), Math.max(0, S.cash)); if (!(amt >= 1)) return loanOf() ? 'Not enough cash' : 'You owe nothing'; S.loan = loanOf() - amt; S.cash -= amt; if (S.loan < 1) delete S.loan; return ''; }
/* ---------- v0.46: loans between your companies ----------
   Money can't simply move into or out of a public company (part of it is its shareholders'), so one of your companies can
   lend to another: the borrower gets the money at once and pays the lender ICL_RATE interest until it pays it back. The loan
   is in both values (owed to the lender, owed by the borrower), so lending changes no net worth and no level, and neither
   company's shareholders lose. A borrower owes at most ICL_MAX times what it's worth. ROOT.grp.loans = [{ a: lender cid, b: borrower cid, amt }]. */
const ICL_RATE = .01 / 60;   // a minute: 1% an hour, a third of the Bank's
function icLoans() { return (ROOT && ROOT.grp && ROOT.grp.loans) || []; }
function icLent(c = S) { let n = 0; if (c && c.cid) for (const L of icLoans()) if (L.a === c.cid) n += L.amt; return n; }
function icOwed(c = S) { let n = 0; if (c && c.cid) for (const L of icLoans()) if (L.b === c.cid) n += L.amt; return n; }
const ICL_MAX = 4;   // a borrower owes at most 4x what it's worth (with its loans taken off, which borrowing doesn't change)
function icRoom(b) { return Math.max(0, ICL_MAX * withCo(b, townValue) - icOwed(b)); }
function canLend(a, b) {
  if (!a || !b || a === b) return 'Pick two different companies';
  if (!allCos().includes(a) || !allCos().includes(b)) return 'No such company';
  if (!canMoveMoney(a, b)) return `Use Move money: ${a.company}’s money can go straight to ${b.company}`;
  if (a.cash < 1000) return `${a.company} has no cash to lend`;
  if (icRoom(b) < 1000) return `${b.company} can’t borrow more: it owes ${ICL_MAX} times what it’s worth`;
  return '';
}
function lend(a, b, amt) {
  const e = canLend(a, b); if (e) return e;
  amt = Math.min(amt, a.cash, icRoom(b)); if (!(amt >= 1000)) return 'Lend at least $1,000';
  const G = grp(), la = coId(a), lb = coId(b); G.loans = G.loans || [];
  const L = G.loans.find(x => x.a === la && x.b === lb) || (G.loans.push({ a: la, b: lb, amt: 0 }), G.loans[G.loans.length - 1]);
  a.cash -= amt; b.cash += amt; L.amt += amt; return '';
}
function icRepay(k, amt) {
  const L = icLoans()[k]; if (!L) return 'No such loan';
  const A = coById(L.a), B = coById(L.b); if (!A || !B) return 'No such loan';
  amt = Math.min(amt, L.amt, Math.max(0, B.cash)); if (!(amt >= 1)) return `${B.company} has no cash to pay back with`;
  B.cash -= amt; A.cash += amt; L.amt -= amt; if (L.amt < 1) { A.cash += L.amt; B.cash -= L.amt; ROOT.grp.loans.splice(k, 1); }
  return '';
}
function icInterest(dt) {   // S pays interest on what it owes; the lender's profit, the borrower's cost
  if (!S.cid) return;
  for (const L of icLoans()) if (L.b === S.cid) { const A = coById(L.a); if (!A) continue; const i = L.amt * ICL_RATE * dt / 60; S.cash -= i; addProfit(-i); A.cash += i; if (!PROFIT_OFF && A.prof) A.prof[A.profI] += i; }
}
function icTidy() { const G = ROOT && ROOT.grp; if (G && G.loans) G.loans = G.loans.filter(L => L.amt >= 1 && coById(L.a) && coById(L.b)); }   // a company gone: its loans go too
function payInterest(dt) { const L = loanOf(); if (!L) return; const i = L * LOAN_RATE * dt / 60; S.cash -= i; addProfit(-i); }

/* ---------- investors pay in parts (v0.24) ----------
   Selling 90% of a company used to drop about five times its worth into its cash at once, and a fresh Level 3 company could
   buy a whole finished town the same minute. Now a quarter comes at once; the rest is held for the company (S.ipoHeld) and
   comes through as it earns: each $1 of profit brings IPO_UNLOCK dollars more, and at least IPO_DRIP of what's left a minute.
   Held money is the company's, so it counts in its value and share price exactly as before; the server's numbers don't change. */
const IPO_NOW = .25, IPO_UNLOCK = 2, IPO_DRIP = .0025;
function ipoPay(v) { if (v > 0) S.cash += v; }   // v0.30: all at once again (a company sells 49% at most now); money held from before still comes through
function ipoHeld(c = S) { return Math.max(0, c.ipoHeld || 0); }
function ipoRelease(dt) {   // each second, from coStep: this second's profit, and the drip
  const H = ipoHeld(); if (!H) return;
  if (!S.pub) { S.cash += H; S.ipoHeld = 0; return; }   // private again: it's all the company's to use
  const earned = Math.max(0, S.prof[S.profI] || 0), r = Math.min(H, earned * IPO_UNLOCK + H * IPO_DRIP * dt / 60);
  S.cash += r; S.ipoHeld = H - r; if (S.ipoHeld < 1) { S.cash += S.ipoHeld; S.ipoHeld = 0; }
}

/* ---------- landmarks ---------- */
const LANDMARKS = [
  { id: 'clock',   name: 'Clock Tower',      lvl: 4, x: 214, about: 'Millbrook keeps time by it. Every building in all your companies runs 3% faster for each stage.',
    stages: [{ cash: 1e6, goods: { chair: 400, iron: 400, planks: 1500 } }, { cash: 4e6, goods: { sofa: 150, steel: 300, tools: 120 } }, { cash: 15e6, goods: { piano: 80, car: 60, tools: 400 } }] },
  { id: 'station', name: 'Grand Station',    lvl: 5, x: 350, about: 'Trains to everywhere. What your buildings make for your own factories comes out 15% bigger in bulk for each stage.',
    stages: [{ cash: 3e6, goods: { iron: 1500, steel: 300, nails: 3000 } }, { cash: 12e6, goods: { steel: 1200, tools: 400, charcoal: 6000 } }, { cash: 40e6, goods: { car: 250, steel: 3000, tools: 1200 } }] },
  { id: 'opera',   name: 'Opera House',      lvl: 6, x: 20,  about: 'The finest seats in town. Goods made from your own goods fetch 10% more of their quality price for each stage.',
    stages: [{ cash: 10e6, goods: { sofa: 400, books: 1500, paper: 8000 } }, { cash: 40e6, goods: { piano: 300, books: 4000, chair: 3000 } }, { cash: 120e6, goods: { piano: 1000, sofa: 1500, hamper: 600 } }] },
  { id: 'hall',    name: 'Exhibition Hall',  lvl: 7, x: 420, about: 'Buyers from far away come to see. Orders pay 6% more for each stage, and the last stage brings one more order at a time.',
    stages: [{ cash: 30e6, goods: { hamper: 400, canned: 1500, lunchbox: 1500 } }, { cash: 100e6, goods: { hamper: 1200, books: 5000, car: 300 } }, { cash: 300e6, goods: { hamper: 4000, car: 1200, piano: 1200 } }] },
  { id: 'tower',   name: 'Tycoon Tower',     lvl: 9, x: 90,  about: 'The tallest thing for a hundred miles, with your name on top. Every building runs 4% faster and rent is 10% higher for each stage.',
    stages: [{ cash: 500e6, goods: { steel: 20000, tools: 6000, car: 2000 } }, { cash: 1.5e9, goods: { piano: 4000, car: 4000, hamper: 6000 } }, { cash: 4e9, goods: { piano: 12000, car: 12000, hamper: 15000, sofa: 10000 } }] },
];
const LM_Y = -100, LM_W = 52, LM_H = 72;   // where they stand, north of town (town px): a 52 x 72 site each, x as above
function lmOf() { const R = mainCo(); return (R && R.lm) || {}; }
function lmStage(id) { return lmOf()[id] ? lmOf()[id].st || 0 : 0; }
function lmStages() { let n = 0; for (const L of LANDMARKS) n += lmStage(L.id); return n; }
function lmDone() { return LANDMARKS.filter(L => lmStage(L.id) >= 3).length; }
function lmOpen(L) { return topLevel() >= L.lvl; }
function lmSpeed() { return (1 + .03 * lmStage('clock')) * (1 + .04 * lmStage('tower')); }
function lmBulk() { return 1 + .15 * lmStage('station'); }
function lmQual() { return 1 + .1 * lmStage('opera'); }
function lmRent() { return 1 + .1 * lmStage('tower'); }
// what's been put into the stage being built: { cash, goods: {p: n} }
function lmPart(id) { const R = mainCo(); if (!R.lm) R.lm = {}; return R.lm[id] || (R.lm[id] = { st: 0, cash: 0, goods: {} }); }
function lmNeed(L) { const st = lmStage(L.id); return st >= 3 ? null : L.stages[st]; }
function lmPayers() { return allCos(); }   // v0.30: every company, a public one up to its fair share (it was only companies all yours)
// v0.30: a landmark helps all your companies, so a public company (with the ones it owns) pays at most its fair share of each
// stage: its part of what all your companies are worth. Its shareholders pay only for what helps their company, and a player
// whose only company is public can still build them. (Before, public money couldn't go in at all.)
function lmShare(c) {
  const F = famOf(c); if (!F) return 1;
  let a = 0, b = 0; for (const x of allCos()) { const v = Math.max(0, withCo(x, townValue)); b += v; if (famOf(x) === F) a += v; }
  return b > 0 ? a / b : 1;
}
// v0.44: only while one of your companies is all yours, which pays the rest. With every company public (possible since v0.38),
// nobody could: a stage stayed a little short for good. Then the public companies pay all of it, as one did when it was all you owned.
function lmFairShare() { return allCos().some(allYours); }
function lmRoom(part, need, c, p) {   // what company c may still put in of this stage: cash (p undefined) or good p
  const F = famOf(c); if (!F || !lmFairShare()) return Infinity;
  const by = (part.by || {})[coId(F)] || {}, k = lmShare(c);
  return Math.max(0, p ? need.goods[p] * k - ((by.goods || {})[p] || 0) : need.cash * k - (by.cash || 0));
}
function lmNote(part, c, p, n) { const F = famOf(c); if (!F) return; part.by = part.by || {}; const by = part.by[coId(F)] || (part.by[coId(F)] = { cash: 0, goods: {} }); if (p) by.goods[p] = (by.goods[p] || 0) + n; else by.cash += n; }
// v0.47: goods in storage, made or bought (the owner: "allow players to buy items to make the landmarks"); bought ones go first,
// so what your buildings made stays for orders (which take only those). lmStock: what a company has of a good for a landmark.
function lmStock(c, p) { return Math.max(0, c.inv[p] || 0); }
// put in what you can: cash from the company you're in, goods from every company's storage (a public one up to
// its share). Returns what went in; the stage finishes once it's all there.
function lmGive(id) {
  const L = LANDMARKS.find(x => x.id === id); if (!L) return { err: 'No such landmark' };
  if (!lmOpen(L)) return { err: `Opens at Level ${L.lvl}` };
  const need = lmNeed(L); if (!need) return { err: 'It’s finished' };
  const part = lmPart(id); let gave = 0, cash = 0;
  if (lmFull(need, part)) return lmFinish(L, part, 0, 0);   // v0.44: everything's in already: finish it (a stage could be left full but unfinished)
  const c = Math.min(need.cash - part.cash, Math.max(0, S.cash), lmRoom(part, need, S)); if (c > 0) { S.cash -= c; S.spent.lm = (S.spent.lm || 0) + c; part.cash += c; cash = c; lmNote(part, S, null, c); }
  for (const p in need.goods) for (const co of lmPayers()) {
    const q = Math.floor(Math.min(need.goods[p] - (part.goods[p] || 0), lmStock(co, p), lmRoom(part, need, co, p))); if (q <= 0) continue;
    withCo(co, () => { S.spent.lm = (S.spent.lm || 0) + q * price(p) * .9; S.inv[p] -= q; if (S.inv[p] <= 1e-9) delete S.inv[p]; qinvFit(p); if (S._iv != null) S._iv -= q * PRODUCTS[p].base; });   // bought ones first: qinvFit keeps what's left your own   // what they were worth still counts toward levels (v0.31: and it isn't a loss in the profit figure)
    part.goods[p] = (part.goods[p] || 0) + q; gave += q; lmNote(part, co, p, q);
  }
  if (!gave && !cash) return { err: famOf(S) && lmRoom(part, need, S) < 1 && need.cash > part.cash + .5 ? `${S.company} has put in its share (${Math.round(lmShare(S) * 100)}%) of this stage: the rest comes from your companies that are all yours` : lmWhyNot(L) };
  return lmFinish(L, part, gave, cash);
}
function lmFull(need, part) { return part.cash >= need.cash - Math.max(.5, need.cash * 1e-9) && Object.keys(need.goods).every(p => (part.goods[p] || 0) >= need.goods[p] - 1e-6); }
function lmFinish(L, part, gave, cash) {
  const done = lmFull(L.stages[part.st], part);
  if (done) { part.st++; part.cash = 0; part.goods = {}; part.by = {}; pushNews(`${mainCo().company} finishes stage ${part.st} of the ${L.name}.`, 'you'); STEADY_MEMO = null; }
  return { err: '', gave, cash, done, st: part.st };
}
// v0.43: why nothing went in, in plain words (v0.47: bought goods count now)
function lmOwnBought(p) { let own = 0, all = 0; for (const c of lmPayers()) { own += ownStock(c, p); all += Math.max(0, c.inv[p] || 0); } return { own, bought: Math.max(0, all - own) }; }
function lmWhyNot(L) {
  const need = lmNeed(L), part = lmPart(L.id), none = [];
  for (const p in need.goods) if ((part.goods[p] || 0) < need.goods[p] && lmOwnBought(p).own + lmOwnBought(p).bought < 1) none.push(PRODUCTS[p].name);
  const and = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];
  const why = [need.cash > part.cash + .5 && S.cash < 1 ? `${S.company} has no cash, and ${money(need.cash - part.cash, false)} more is needed (cash comes from the company you’re in)` : '',
    none.length ? `no ${and(none)} in storage: make them, or buy them at the Market` : ''].filter(Boolean);
  if (!why.length && famOf(S)) why.push(`${S.company} has put in its share; the rest comes from your other companies`);
  return `Nothing to put in yet: ${why.join('; ')}.${part.hold ? '' : ' Turn on Store goods for it and your buildings save what they make for it.'}`;
}
// v0.45: what a tap would put in right now, without putting it in (the panel's button says it), as lmGive works it out
function lmPreview(id) {
  const L = LANDMARKS.find(x => x.id === id), need = L && lmNeed(L); if (!need) return null;
  const part = lmPart(id), goods = {};
  const cash = Math.max(0, Math.min(need.cash - part.cash, Math.max(0, S.cash), lmRoom(part, need, S)));
  for (const p in need.goods) { let left = need.goods[p] - (part.goods[p] || 0), n = 0;
    for (const co of lmPayers()) { if (left < 1) break; const q = Math.floor(Math.min(left, lmStock(co, p), lmRoom(part, need, co, p))); if (q > 0) { n += q; left -= q; } }
    if (n > 0) goods[p] = n; }
  return { cash, goods, full: lmFull(need, part) };
}
// a taken landmark keeps goods back like a taken order does (ROOT.lm[id].hold)
function lmHold(p) { let n = 0; for (const L of LANDMARKS) { const part = lmOf()[L.id], need = lmNeed(L); if (part && part.hold && need && need.goods[p]) n += Math.max(0, need.goods[p] - (part.goods[p] || 0)); } return n; }
