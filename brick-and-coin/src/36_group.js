'use strict';
/* ============================================================================
   GROUP (v0.19): your own money, and more than one company.
   - ROOT is your first company, and it is the save. S is the company you're in: ROOT, or one of ROOT.grp.cos. A save with
     one company has no grp at all, so it is exactly what it was before, and a game from before keeps a grp it doesn't know.
   - ROOT.grp = { wallet: your own money (v0.37: only when no company is all yours; see homeCo), active: which one you're in, cos: the others }. It's made the first time it's
     needed (a second company, or taking dividends from a public one).
   - v0.28: every company runs at full speed, the one you're in or not. (Before v0.28 a company you weren't in ran at 60%, and
     you paid to train its manager up to 100%.) v0.34: a company you're not in runs as fast as its manager: MGR_SPEED.
   - v0.29: managers are hired, once, with the company's own cash, and have stars (c.mgr.star: 0 = none, 1..3). The price is a
     share of what the company is worth (MGR_STARS); promoting pays the difference; letting one go refunds nothing. There's no
     cut of the profit any more. A manager acts only for a company you're not in: order 'grow' spends its cash as well as its
     stars allow (mgrGrow), 'home' sends its spare cash to your home company (v0.37; it was your wallet) or its owner. What a manager costs counts toward the
     company's levels like research does, so hiring one neither opens a level nor sets one back.
   - Money moves freely between you and a company that's all yours. Money you put in doesn't count toward its levels
     (c.put); what it makes with it does, and what you take out still counts. A public company pays you dividends instead.
   - A public company can found companies with its own money, and owns them: c.subOf is its owner's gid. Their value and
     profit are part of its own, they pay its shareholders their part, and their money goes to it and comes from it.
   ========================================================================== */
const GRP_MAX = 5, GRP_LEVEL = 3, GRP_MIN = 25000;          // the most companies, the level it takes to found one, and the least to put in
// v0.33: each company more takes a level (your best company's): a 2nd at Level 3, a 3rd at 5, a 4th at 6, a 5th at 8. Until v0.33 a
// 3rd came at Level 4 and a 4th and 5th at $10M and $50M of net worth, so the race was to found five and put a Director in each.
// Companies you have are never taken away.
const GRP_SLOT_LV = [0, 1, GRP_LEVEL, 5, 6, 8];
const GRP_NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth'];
const MGR_EVERY = 10;   // how often a manager acts (seconds)
const MGR_ORDERS = { grow: 'Grow it', home: 'Send profit home' };   // what a hired manager does (v0.28 had 'hold' for no manager: saves keep it)
// v0.29: what each star costs (a share of the company's worth, at least min) and does
const MGR_STARS = [null,
  { name: 'Assistant', share: .02, min: 5000,   does: 'Runs it at 70% speed: upgrades, and builds what it already makes' },
  { name: 'Manager',   share: .10, min: 25000,  does: 'Runs it at 85%, and also researches new products and buys property' },
  { name: 'Director',  share: .30, min: 250000, does: 'Runs it at full speed, and also saves up for the best buys and swaps out weak buildings' }];
// v0.33: and each takes a salary, a share of its company's profit while it runs it (while you're in another company). A Director
// played about as well as the best player, for one payment, so five companies with a Director each grew on their own. And only
// one Director at a time: more than one from before stay, but no new one until there's none.
const MGR_PAY = [0, .05, .10, .20];
// v0.51 (the owner: "have directors on the other companies while maintaining a balance"): a Director in any company, but each asks
// more: 20% of its company's profit, plus 5% for every Director you already have (DIR_STEP), set when it's hired (c.mgr.pay). Four
// more companies, three game hours (managers_check.js has the first case): from $500k each at Level 2, the old limit (1 Director +
// 3 ★★) made $53M, 4 ★★ $34M, 4 Directors at 20% $86M (too strong), at 20/25/30/35% $71M; from $1.5M at Level 3, $147M, $132M,
// $156M and $155M (2 Directors: $158M).
// A full town nets 100% less the salary under a Director, and 85% × 90% = 76.5% under a ★★, so a third or fourth Director pays
// only while its company is growing. Set at hiring, not from how many you have now, so hiring one never raises what another
// company pays (a public company's shareholders would pay for your other companies' Directors).
const DIR_STEP = .05;
function dirCount(not) { return allCos().filter(x => x !== not && mgrStar(x) === 3).length; }
function dirPayNext(c) { return Math.round((MGR_PAY[3] + DIR_STEP * dirCount(c)) * 100) / 100; }   // what a Director hired for c now would take
function mgrPay(c) { const k = mgrStar(c), p = +mgrOf(c).pay; return k === 3 && p > 0 ? p : MGR_PAY[k]; }   // a Director from before v0.51 takes 20%
// v0.34, from players' real saves (1 Dec): every company ran at full speed with nobody in it, so a third or fourth company was
// simply one more full town (one player made 93% of his profit from three he'd built out in a few hours), and one player in six
// had hired a manager. Now a company you're not in runs as fast as whoever minds it: nobody 50%, ★ 70%, ★★ 85%, ★★★ 100%.
const MGR_SPEED = [.5, .7, .85, 1];
// v0.34: how many moves a manager makes every 10 s. It was one, so a Director with $5M to spend added one building level (or one
// slot of HQ room) at a time, and took over an hour to finish a town, while its cash sat there.
const MGR_ACTS = [0, 2, 5, 10];
// how many minutes of profit each star saves up for a better buy (v0.34: a ★★ 2, so it stops filling a town with the first thing
// it can pay for; a Director 10), never waiting more than 60 turns (10 min)
const MGR_PLAN = [0, 0, 2, 10], MGR_WAIT = 60;
// v0.20: a new company can start further along, with those parts of town open, if it's given enough to use them. Never above
// the level of who founds it. What's put in still doesn't count toward its next level; what it makes does.
const FOUND_MIN = [0, GRP_MIN, 150000, 1500000];

function allCos() {   // every company, the first one first (a test that swaps S for its own copy gets just that)
  if (!ROOT) return S ? [S] : [];
  const l = ROOT.grp && ROOT.grp.cos.length ? [ROOT, ...ROOT.grp.cos] : [ROOT];
  return !S || l.includes(S) ? l : [S];
}
function mainCo() { return allCos()[0] || S; }
function grp() { return ROOT.grp || (ROOT.grp = { wallet: 0, active: 0, cos: [] }); }
function mgrOf(c) { return c.mgr || (c.mgr = { star: 0, order: 'grow', paid: 0, t: 0 }); }
function mgrSpeed(c) { return MGR_SPEED[mgrStar(c)]; }   // v0.34: how fast a company you're not in runs (never 0: MANAGED is also the flag for "being run for you")
function mgrStar(c) { return clamp(mgrOf(c).star | 0, 0, MGR_STARS.length - 1); }
function mgrHired(c) { return mgrStar(c) > 0; }
// do something as another company: every rule in the game works on S
function withCo(c, fn) {
  if (c === S) return fn();
  const was = S, m = MANAGED; S = c; MANAGED = mgrSpeed(c); attachWorld();
  try { return fn(); } finally { c.assets = c.house = c.rivals = undefined; S = was; MANAGED = m; attachWorld(); }
}
function listedCo() { return allCos().find(c => c.pub) || null; }   // the first public one (v0.38: any of them can be)
// v0.38: any of your companies can go public, more of them as your best company's level rises (the server checks the same):
// the 1st at Level 3, a 2nd at 5, a 3rd at 6, a 4th at 7, a 5th at 8. One that goes private waits a day to list again.
const PUB_SLOT_LV = [0, 3, 5, 6, 7, 8], PRIV_WAIT = 24 * 3600e3, PRIVATE_PREM = .1;
function pubCos() { return allCos().filter(c => c.pub); }
function pubSlotWhy(c = S) {
  if (c.pub) return '';
  const n = pubCos().length; if (n >= PUB_SLOT_LV.length - 1) return `You have ${n} public companies, the most there can be`;
  const need = PUB_SLOT_LV[n + 1]; return n && topLevel() < need ? `A ${GRP_NTH[n + 1]} public company takes Level ${need}: your best company is Level ${topLevel()}` : '';
}
function coWorth() { return companyValue() * ownFrac(); }
// companies a public company owns
function parentOf(c) { return (c && c.subOf && allCos().find(x => x.gid === c.subOf)) || null; }
function subsOf(c) { return c && c.gid ? allCos().filter(x => x.subOf === c.gid) : []; }
function withSubs(fn) { let v = fn(); for (const c of subsOf(S)) v += withCo(c, fn) * ownFrac(c); return v; }   // S and what it owns (v0.38: its part, if that one is public too)
function steadyAll() { return withSubs(profitSteady); }
function growthAll() { const a = steadyAll(), b = withSubs(profitLong); return a > 0 && b > 0 ? clamp(a / b, GROWTH_MIN, GROWTH_MAX) : 1; }
function adoptSubs(l) {   // a company that's owned owns none, and its owner has to be there
  delete l[0].subOf; for (const c of l) if (c.subOf) delete c.gid;
  for (const c of l) if (c.subOf && !l.some(x => x.gid === c.subOf)) delete c.subOf;
}
function netWorth() {   // what you're worth: your own money, and your part of every company
  const l = allCos(); if (l.length === 1 && !wallet()) return coWorth();
  let v = wallet(); for (const c of l) if (!parentOf(c)) v += withCo(c, coWorth); return v;
}
function topLevel() { return Math.max(...allCos().map(c => c.level)); }

/* ---------- money between you and your companies ---------- */
const allYours = c => !c.pub && !parentOf(c);
/* v0.37: no wallet. Money that comes to you (a company sold or closed, a manager sending profit home, your own part of a public
   company's dividends, an offer that ends) goes into your home company: your first company that's all yours. Money you pay
   (founding, an offer) comes from the company you're in if it's all yours, or else your home company. As before, it never
   counts as profit or toward a level (c.put), so moving it changes no net worth. grp.wallet is kept only for when none of
   your companies is all yours (all of them public, say); it goes into a home company as soon as there is one. */
function homeCo() { return allCos().find(allYours) || null; }
function wallet() { return ROOT && ROOT.grp && mainCo() === ROOT ? Math.max(0, ROOT.grp.wallet || 0) : 0; }
function toYou(amt) { if (!(amt > 0)) return null; const H = homeCo(); if (H) { H.cash += amt; H.put = (H.put || 0) + amt; return H; } grp().wallet += amt; return null; }
function youWhere() { const H = homeCo(); return H ? H.company : 'your own money'; }   // where money sent to you lands, for the screens
function youPayer() { return allYours(S) ? S : homeCo(); }
function youHave() { const P = youPayer(); return wallet() + (P ? Math.max(0, P.cash) : 0); }
function youPay(amt) { const w = Math.min(amt, wallet()); if (w > 0) grp().wallet -= w; const r = amt - w, P = youPayer(); if (r > 0 && P) { P.cash -= r; P.put = (P.put || 0) - r; } }
function walletSweep() {   // a wallet from before v0.37 (or from when nothing was all yours) goes into the home company
  const H = homeCo(); if (!H) return;
  if (H.mgr && H.mgr.order === 'home') H.mgr.order = 'grow';   // it is home: nowhere to send to
  const w = wallet(); if (w > 0) { ROOT.grp.wallet = 0; toYou(w); }
}
function takeMoney(c, amt) {   // company -> your home company (or the company that owns it)
  if (c.pub) return `${c.company} is public: it pays you dividends instead`;
  const P = parentOf(c); if (P) { amt = Math.min(amt, c.cash); if (!(amt >= 1)) return 'Not enough cash'; c.cash -= amt; c.put = (c.put || 0) - amt; P.cash += amt; return ''; }
  if (c === homeCo()) return `${c.company} is your home company: money sent to you comes here`;
  amt = Math.min(amt, c.cash); if (!(amt >= 1)) return 'Not enough cash';
  c.cash -= amt; c.put = (c.put || 0) - amt; toYou(amt); return '';
}
function putMoney(c, amt) {    // your home company (or the company that owns it) -> company
  if (c.pub) return `${c.company} is public: your own money can’t go into it`;
  const P = parentOf(c); if (P) { amt = Math.min(amt, P.cash); if (!(amt >= 1)) return `${P.company} has no cash`; P.cash -= amt; c.cash += amt; c.put = (c.put || 0) + amt; return ''; }
  const H = homeCo(), fromH = H && H !== c ? Math.max(0, H.cash) : 0;
  amt = Math.min(amt, wallet() + fromH); if (!(amt >= 1)) return H && H !== c ? `${H.company} has no cash` : 'Nothing to put in';
  const w = Math.min(amt, wallet()); if (w > 0) grp().wallet -= w;
  if (amt > w) { H.cash -= amt - w; H.put = (H.put || 0) - (amt - w); }
  c.cash += amt; c.put = (c.put || 0) + amt; return '';
}

// v0.28: one move between any two places money can be: your wallet, or a company. It goes through takeMoney / putMoney, so
// it never changes a net worth or a level. Allowed: your wallet and companies that are all yours, in any direction; and a
// company a public one owns, to and from its owner (its money stays with that company's shareholders).
function canMoveMoney(from, to) {
  if (!from || !to || from === to) return 'Pick two different places';
  const yours = c => c === 'wallet' || allYours(c);
  if (from !== 'wallet' && from.pub && !(parentOf(to) === from && !to.pub)) return `${from.company} is public: money leaves it as dividends (Invest → Your companies)`;
  if (to !== 'wallet' && to.pub && !(parentOf(from) === to && !from.pub)) return `${to.company} is public: your own money can’t go into it`;
  if (from !== 'wallet' && to !== 'wallet' && (parentOf(from) === to || parentOf(to) === from)) return '';   // a company and the one that owns it
  if (from !== 'wallet' && parentOf(from)) return `${from.company} belongs to ${parentOf(from).company}: its money can only go there`;
  if (to !== 'wallet' && parentOf(to)) return `${to.company} belongs to ${parentOf(to).company}: only it can put money in`;
  return yours(from) && yours(to) ? '' : 'Money can’t move between those two';
}
function moneyIn(p) { return p === 'wallet' ? wallet() : Math.max(0, p.cash); }
function moveMoney(from, to, amt) {
  const e = canMoveMoney(from, to); if (e) return e;
  amt = Math.min(amt, moneyIn(from)); if (!(amt >= 1)) return from === 'wallet' ? 'Your wallet is empty' : `${from.company} has no cash`;
  if (from === 'wallet') { if (parentOf(to)) return putMoney(to, amt); grp().wallet -= amt; to.cash += amt; to.put = (to.put || 0) + amt; return ''; }
  if (parentOf(from) === to) return takeMoney(from, amt);
  if (parentOf(to) === from) return putMoney(to, amt);
  from.cash -= amt; from.put = (from.put || 0) - amt;   // company to company: out of one, into the other, neither a profit nor a loss
  if (to === 'wallet') grp().wallet += amt; else { to.cash += amt; to.put = (to.put || 0) + amt; }
  return '';
}

/* ---------- founding and closing ---------- */
function coSlots() { let n = 1; for (let k = 2; k <= GRP_MAX; k++) if (topLevel() >= GRP_SLOT_LV[k]) n = k; return n; }   // v0.33: by level
function nextSlotWhy() {
  const n = allCos().length; if (n < coSlots()) return '';
  return n >= GRP_MAX ? `You have ${GRP_MAX} companies, the most there can be.` : n === 1 ? `Reach Level ${GRP_LEVEL} to found a second company.` : `Reach Level ${GRP_SLOT_LV[n + 1]} for a ${GRP_NTH[n + 1]}.`;
}
function foundBy(by) { return S.pub && by !== 'me' ? 'co' : 'me'; }   // a public company founds with its own money and owns it, or you do with yours
function foundMoney(by) { return foundBy(by) === 'co' ? Math.max(0, S.cash) : youHave(); }   // v0.37: the company you're in if it's all yours, or your home company
function foundTop(by) { return Math.min(FOUND_MIN.length - 1, foundBy(by) === 'co' ? S.level : topLevel()); }   // the highest level it can start at
function canFound(name, start, amt, by, lv = 1) {
  const why = nextSlotWhy(); if (why) return why;
  if (mainCo().offers && mainCo().offers.out) return 'You have an offer out for a company: wait for the answer, or call it off';   // v0.30: its place is kept
  if (!(lv >= 1 && lv <= foundTop(by))) return `It can start at Level ${foundTop(by)} at most`;
  if (!(amt >= FOUND_MIN[lv])) return `Starting at Level ${lv} takes at least ${money(FOUND_MIN[lv], false)}`;
  if (!(typeof name === 'string' && name.length >= 2 && name.length <= 24)) return 'Give it a name (2–24 letters)';
  if (allCos().some(c => c.company.toLowerCase() === name.toLowerCase())) return 'You have a company called that';
  if (!PRODUCTS[start] || !PRODUCTS[start].raw) return 'Pick what it starts with';
  if (!(amt >= GRP_MIN)) return `It takes at least ${money(GRP_MIN, false)}`;
  if (foundMoney(by) < amt) return foundBy(by) === 'me' && !allYours(S) ? (homeCo() ? `${homeCo().company} doesn’t have that much` : 'You don’t have that much') : 'Not enough cash';
  return '';
}
function foundCo(name, start, amt, by, lv = 1) {
  const e = canFound(name, start, amt, by, lv); if (e) return e;
  const G = grp(), owned = foundBy(by) === 'co';
  if (owned) { S.cash -= amt; S.gid = S.gid || 'g' + Math.floor(nowMs()).toString(36); }   // its value is still the company's: nothing to take off its levels
  else youPay(amt);
  const c = blankCo(name, start); Object.assign(c, { cash: amt, put: amt, tut: TUT_DONE, goal: GOALS.length, pubTut: 1 }); if (owned) c.subOf = S.gid;   // goals and the tutorials are yours, not the company's
  c.mgr = { star: 0, order: 'grow', paid: 0, t: 0 };   // v0.29: no manager until you hire one (v0.28 gave every new company one, free)
  if (lv > 1) { c.level = lv; c.boostLeft = 0; }   // v0.20: no startup boost for one that starts further along
  G.cos.push(c); pushNews(`${(owned ? S : mainCo()).company} founds ${name}`, 'you');
  return '';
}
function closeValue(c) { return withCo(c, () => { let v = S.cash + portfolioValue() * .99 + propertyValue() * (1 - PROP_SELL_FEE); for (const l of S.lots) if (l && l.b !== 'hq') v += l.spent * TEAR_DOWN; for (const p in S.inv) v += S.inv[p] * price(p) * .8; return Math.max(0, v); }); }
function closeCo(c) {
  if (c === mainCo()) return 'Your first company can’t be closed';
  if (c.pub) return 'Buy all its shares back first';
  if (subsOf(c).length) return `Close the companies ${c.company} owns first`;
  if (icLent(c) >= 1 || icOwed(c) >= 1) return `${c.company} has loans with your other companies: settle them first`;   // v0.46
  const v = closeValue(c), G = grp(), P = parentOf(c); if (S === c) goCo(P || mainCo());
  G.cos = G.cos.filter(x => x !== c); if (P) P.cash += v; else toYou(v); G.active = allCos().indexOf(S);
  holdMerge(P || homeCo() || mainCo(), c);   // v0.39: its shares in other players' companies stay yours (the server's are the player's)
  if (G.lines && c.cid) G.lines = G.lines.filter(L => L.a !== c.cid && L.b !== c.cid);   // v0.21: its supply lines go with it
  return '';
}
// step into another company
function goCo(c) {
  if (!c || c === S || !allCos().includes(c)) return false;
  S.assets = S.house = S.rivals = undefined; S = c; grp().active = allCos().indexOf(c); attachWorld(); prefillGoodsHist(); return true;
}

/* ---------- managers: a company you're not in ---------- */
// v0.19: is this a tick a managed company's buildings work in? A manager at 90% sits out one tick in ten. (Slower ticks came out
// slower than they said: a batch that ends partway through a tick loses the rest of it.)
function mgrTick() { const m = mgrOf(S), a = (+m.a || 0) + MANAGED, go = a >= 1 - 1e-9; m.a = clamp(go ? a - 1 : a, 0, 1); return go; }
// each second (from coStep, S is the managed company): every 10 s, its salary (v0.33) and its order
function mgrSecond() {
  const m = mgrOf(S), k = mgrStar(S); if (!k) return;   // no manager: it runs as you left it
  if (AWAY_RATE < 1) return;   // left idle, managers keep things running but don't spend
  const home = m.order === 'home' && !S.pub && S !== homeCo();
  m.t = (m.t || 0) + 1;
  if (m.t >= MGR_EVERY) {
    m.t = 0;
    const pay = mgrPay(S) * Math.max(0, profitPerMin()) * MGR_EVERY / 60;   // v0.33: its share of the profit it's making (v0.51: a Director's is its own)
    if (pay > 0) { S.cash -= pay; addProfit(-pay); m.paid = (m.paid || 0) + pay; }
    if (home) { const keep = Math.max(2000, townValue() * .05); if (S.cash > keep + 1) takeMoney(S, S.cash - keep); }
  }
  if (home) return;
  // v0.34: growing it: MGR_ACTS moves every 10 s, spread out (one a second at most, so a big town doesn't stutter the game); with
  // nothing to do, or saving up, it looks again in 10 s
  if (m.rest > 0) { m.rest--; return; }
  m.mv = Math.min(MGR_ACTS[k], (+m.mv || 0) + MGR_ACTS[k] / MGR_EVERY);
  if (m.mv >= 1 - 1e-9) { if (mgrMove(k)) m.mv -= 1; else { m.mv = 0; m.rest = MGR_EVERY - 1; } }
}
/* v0.41: what a manager may do, per company (players: a Director swapped out buildings that were part of their plan). what:
   'same' builds only products the company makes now, 'have' anything it has researched, 'new' may research more (★★ and up).
   swap (★★★): replace buildings that drag; off unless you allow it. keep: % of the town's value it keeps back in cash. */
const MGR_KEEP = [10, 25, 50];
function mgrRules(c) {
  const m = mgrOf(c), r = m.rules || (m.rules = {}), k = mgrStar(c);
  return { what: r.what === 'same' || r.what === 'have' || (r.what === 'new' && k >= 2) ? r.what : k >= 2 ? 'new' : 'have',
    up: r.up !== false, hq: r.hq !== false, swap: k >= 3 && r.swap === true, prop: k >= 2 && r.prop !== false, keep: MGR_KEEP.includes(r.keep) ? r.keep : 10 };
}
function setMgrRule(c, key, v) {
  const r = mgrOf(c).rules || (mgrOf(c).rules = {});
  if (key === 'what') r.what = v; else if (key === 'keep') r.keep = +v; else if (['up', 'hq', 'swap', 'prop'].includes(key)) r[key] = v === '1'; else return 'No such rule';
  mgrOf(c).w = 0; return '';
}
/* ---------- hiring (v0.29) ---------- */
function mgrCost(c, k) { const T = MGR_STARS[k]; return T ? Math.max(T.min, T.share * Math.max(0, withCo(c, townValue))) : 0; }
function mgrPrice(c, k) { return Math.max(0, mgrCost(c, k) - mgrCost(c, mgrStar(c))); }   // promoting pays the difference
function canHire(c, k) {
  if (!c || !allCos().includes(c)) return 'No such company';
  if (!(k >= 1 && k < MGR_STARS.length)) return 'No such manager';
  if (k <= mgrStar(c)) return `${c.company} already has a ${'★'.repeat(mgrStar(c))} ${MGR_STARS[mgrStar(c)].name}`;
  if (c.cash < mgrPrice(c, k)) return `Not enough cash in ${c.company} for a ${MGR_STARS[k].name} yet: move money in, or let it grow`;
  return '';
}
function hireMgr(c, k) {
  const e = canHire(c, k); if (e) return e;
  const p = mgrPrice(c, k), m = mgrOf(c);
  if (k === 3) m.pay = dirPayNext(c); else delete m.pay;   // v0.51: a Director's salary, set now
  c.cash -= p; c.spent = c.spent || {}; c.spent.mgr = (c.spent.mgr || 0) + p;   // counts toward its levels, like research
  m.star = k; m.paid = (m.paid || 0) + p; m.t = 0; m.w = 0; m.mv = 0; m.rest = 0; if (!MGR_ORDERS[m.order] || (m.order === 'home' && c.pub)) m.order = 'grow';
  return '';
}
function fireMgr(c) { const m = mgrOf(c); if (!mgrStar(c)) return `${c.company} has no manager`; m.star = 0; m.w = 0; delete m.pay; return ''; }
// v0.20: the grow manager weighs everything it could do by what it adds to the company's long-run profit for what it costs (the
// HQ room it takes included): build Best pick, upgrade, research a better product, or replace a building that drags. It used
// to put the same product on every lot, and a company given millions sat at Level 2 with its money unspent.
// v0.29: by its stars. ★ builds only what the company already has and upgrades; ★★ also researches, and buys property once
// there's nothing left to build; ★★★ also replaces what drags, and saves up for a better buy instead of spending on the first
// one it can afford. (Spending at once filled a $100k company with bread and pasta: $6M after 3 hours, against $40M saving up.)
function mgrGrow(k = 2) { for (let i = 0; i < MGR_ACTS[k]; i++) if (!mgrMove(k)) break; }   // v0.34: several moves a turn, while there's money
function mgrMove(k) {   // one move; false when there's nothing to do now (or it's saving up)
  const m = mgrOf(S), R = mgrRules(S), free = S.cash - Math.max(2500, townValue() * R.keep / 100); if (free <= 0) return false;   // what it keeps back: factories buy their materials with it (v0.41: you pick how much)
  const plan = MGR_PLAN[k] > 0 && (m.w | 0) < MGR_WAIT, reach = plan ? free + MGR_PLAN[k] * Math.max(0, profitSteady()) : free;
  if (!hqRoom() && R.hq) { if (!hqMaxed() && free >= hqQuote(1).cost) { upgradeHQ(1); m.w = 0; return true; } }
  const act = activeProducts(), slot = slotPrice(), room = hqRoom(), lot = freeLot(); let best = null, br = 0, bc = 0;
  const consider = (r, f, c) => { if (r > br) { br = r; best = f; bc = c; } };
  if (room && lot >= 0) for (const p of PIDS) {
    if (R.what === 'same' && act.size && !act.has(p)) continue;   // v0.41: only what it makes now
    if (!S.unlocked[p] && (R.what !== 'new' || !(PRODUCTS[p].ring <= S.level && Object.keys(PRODUCTS[p].rec).some(q => S.unlocked[q])))) continue;
    if (!act.has(p) && act.size >= MAX_ACTIVE_PRODUCTS) continue;
    const res = S.unlocked[p] ? 0 : researchCost(p), c = buildCost(p) + res; if (c > reach) continue;
    const g = steadyGain(lot, p, 1); consider(g / (buildCost(p) + slot + res / 3), () => { if (res) unlock(p); build(lot, p); }, c);
  }
  if (room && R.up) S.lots.forEach((l, i) => { const c = l && l.b !== 'hq' && l.lv < bldMax() ? upgradeCost(l) : Infinity; if (c <= reach) consider(steadyGain(i, l.b, l.lv + 1) / (c + slot), () => upgrade(i), c); });
  if (R.swap && (lot < 0 || !room)) S.lots.forEach((l, i) => {   // a full town: swap what drags for what pays (v0.41: only if you allow it)
    if (!l || l.b === 'hq') return;
    for (const p of PIDS) if (S.unlocked[p] && p !== l.b && !canReplace(i, p) && (R.what !== 'same' || act.has(p))) { const c = replaceCost(i, p); if (c <= reach) consider(steadyGain(i, p, 1) / (Math.max(c, buildCost(p) * .25) + slot), () => replaceBld(i, p), c); }
  });
  if (!room && !best && R.hq && !hqMaxed() && free >= hqQuote(1).cost) { upgradeHQ(1); m.w = 0; return true; }
  if (best && bc > free) { m.w = (m.w | 0) + 1; return false; }   // it waits for the better buy
  if (best) { best(); STEADY_MEMO = null; m.w = 0; return true; }
  if (k < 2 || !R.prop) return false;
  // v0.24: a town with nothing left worth building puts its spare cash into property (rent), best return first
  let pk = -1, pr = 0, reno = false;
  for (let k = 0; k < S.props.length; k++) {
    const p = S.props[k];
    if (!p.own && !canBuyProp(k) && propBuyPrice(k) <= free) { const r = propRent(k) / propBuyPrice(k); if (r > pr) { pr = r; pk = k; reno = false; } }
    else if (p.own && p.reno < PROP_MAX_RENO && renoCost(k) <= free) { const r = propRent(k) * RENO_RENT / (1 + RENO_RENT * (p.reno - 1)) / renoCost(k); if (r > pr) { pr = r; pk = k; reno = true; } }
  }
  if (pk >= 0) { if (reno) renovate(pk); else buyProp(pk); return true; }
  return false;
}
