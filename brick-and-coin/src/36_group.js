'use strict';
/* ============================================================================
   GROUP (v0.19): your own money, and more than one company.
   - ROOT is your first company, and it is the save. S is the company you're in: ROOT, or one of ROOT.grp.cos. A save with
     one company has no grp at all, so it is exactly what it was before, and a game from before keeps a grp it doesn't know.
   - ROOT.grp = { wallet: your own money, active: which one you're in, cos: the others }. It's made the first time it's
     needed (a second company, or taking dividends from a public one).
   - v0.28: every company runs at full speed, the one you're in or not. A manager (c.mgr) is optional automation for a company
     you're not in: order 'hold' is no manager at all (it runs as you left it, no fee); 'grow' spends its cash on room,
     products and buildings; 'home' sends its spare cash to your wallet (or its owner). A manager takes 10% of the profit.
     (Before v0.28 a company you weren't in ran at 60%, and you paid to train its manager up to 100%.)
   - Money moves freely between you and a company that's all yours. Money you put in doesn't count toward its levels
     (c.put); what it makes with it does, and what you take out still counts. A public company pays you dividends instead.
   - A public company can found companies with its own money, and owns them: c.subOf is its owner's gid. Their value and
     profit are part of its own, they pay its shareholders their part, and their money goes to it and comes from it.
   ========================================================================== */
const GRP_MAX = 5, GRP_LEVEL = 3, GRP_MIN = 25000;          // the most companies, the level it takes to found one, and the least to put in
const GRP_WORTH = [0, 0, 0, 1e7, 5e7];                       // your net worth for a 4th and a 5th (a 3rd takes Level 4)
const MGR_FEE = .1, MGR_EVERY = 10;   // a hired manager's share of the profit, and how often it acts (seconds)
const MGR_ORDERS = { hold: 'No manager', grow: 'Grow it', home: 'Send profit home' };   // v0.28: say what they do (the keys stay, for saves)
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
function wallet() { return ROOT && ROOT.grp && mainCo() === ROOT ? ROOT.grp.wallet || 0 : 0; }
function mgrOf(c) { return c.mgr || (c.mgr = { tr: 0, order: 'hold', paid: 0, t: 0 }); }
function mgrSpeed(c) { return 1; }   // v0.28: no slowdown for a company you're not in (MANAGED stays the flag for "being run for you")
function mgrHired(c) { return mgrOf(c).order !== 'hold'; }
// do something as another company: every rule in the game works on S
function withCo(c, fn) {
  if (c === S) return fn();
  const was = S, m = MANAGED; S = c; MANAGED = mgrSpeed(c); attachWorld();
  try { return fn(); } finally { c.assets = c.house = c.rivals = undefined; S = was; MANAGED = m; attachWorld(); }
}
function listedCo() { return allCos().find(c => c.pub) || null; }   // the server keeps one listing a player, so one company can be public
function coWorth() { return companyValue() * ownFrac(); }
// companies a public company owns
function parentOf(c) { return (c && c.subOf && allCos().find(x => x.gid === c.subOf)) || null; }
function subsOf(c) { return c && c.gid ? allCos().filter(x => x.subOf === c.gid) : []; }
function withSubs(fn) { let v = fn(); for (const c of subsOf(S)) v += withCo(c, fn); return v; }   // S and what it owns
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
function takeMoney(c, amt) {   // company -> you (or the company that owns it)
  const P = parentOf(c); if (P) { amt = Math.min(amt, c.cash); if (!(amt >= 1)) return 'Not enough cash'; c.cash -= amt; c.put = (c.put || 0) - amt; P.cash += amt; return ''; }
  if (!allYours(c)) return `${c.company} is public: it pays you dividends instead`;
  amt = Math.min(amt, c.cash); if (!(amt >= 1)) return 'Not enough cash';
  c.cash -= amt; c.put = (c.put || 0) - amt; grp().wallet += amt; return '';
}
function putMoney(c, amt) {    // you (or the company that owns it) -> company
  const P = parentOf(c); if (P) { amt = Math.min(amt, P.cash); if (!(amt >= 1)) return `${P.company} has no cash`; P.cash -= amt; c.cash += amt; c.put = (c.put || 0) + amt; return ''; }
  if (!allYours(c)) return `${c.company} is public: money from your wallet can’t go into it`;
  amt = Math.min(amt, wallet()); if (!(amt >= 1)) return 'Your wallet is empty';
  grp().wallet -= amt; c.cash += amt; c.put = (c.put || 0) + amt; return '';
}

// v0.28: one move between any two places money can be: your wallet, or a company. It goes through takeMoney / putMoney, so
// it never changes a net worth or a level. Allowed: your wallet and companies that are all yours, in any direction; and a
// company a public one owns, to and from its owner (its money stays with that company's shareholders).
function canMoveMoney(from, to) {
  if (!from || !to || from === to) return 'Pick two different places';
  const yours = c => c === 'wallet' || allYours(c);
  if (from !== 'wallet' && to !== 'wallet' && (parentOf(from) === to || parentOf(to) === from)) return '';   // a company and the one that owns it
  if (from !== 'wallet' && from.pub) return `${from.company} is public: money leaves it as dividends (Invest → Your company)`;
  if (to !== 'wallet' && to.pub) return `${to.company} is public: money from your wallet can’t go into it`;
  if (from !== 'wallet' && parentOf(from)) return `${from.company} belongs to ${parentOf(from).company}: its money can only go there`;
  if (to !== 'wallet' && parentOf(to)) return `${to.company} belongs to ${parentOf(to).company}: only it can put money in`;
  return yours(from) && yours(to) ? '' : 'Money can’t move between those two';
}
function moneyIn(p) { return p === 'wallet' ? wallet() : Math.max(0, p.cash); }
function moveMoney(from, to, amt) {
  const e = canMoveMoney(from, to); if (e) return e;
  amt = Math.min(amt, moneyIn(from)); if (!(amt >= 1)) return from === 'wallet' ? 'Your wallet is empty' : `${from.company} has no cash`;
  if (from === 'wallet') return putMoney(to, amt);
  if (to === 'wallet' || parentOf(from) === to) return takeMoney(from, amt);
  if (parentOf(to) === from) return putMoney(to, amt);
  const w = wallet(), e2 = takeMoney(from, amt); if (e2) return e2;   // company to company: through your wallet, which ends as it was
  return putMoney(to, wallet() - w);
}

/* ---------- founding and closing ---------- */
function coSlots() { let n = topLevel() >= 4 ? 3 : topLevel() >= GRP_LEVEL ? 2 : 1; const w = netWorth(); for (let k = 3; k < GRP_WORTH.length; k++) if (topLevel() >= 4 && w >= GRP_WORTH[k]) n = k + 1; return Math.min(GRP_MAX, n); }
function nextSlotWhy() {
  const n = allCos().length; if (n < coSlots()) return '';
  return n >= GRP_MAX ? `You have ${GRP_MAX} companies, the most there can be.` : n === 1 ? `Reach Level ${GRP_LEVEL} to found a second company.` : n === 2 ? 'Reach Level 4 for a third.' : `Be worth ${money(GRP_WORTH[n], false)} for another.`;
}
function foundBy(by) { return S.pub && by !== 'me' ? 'co' : 'me'; }   // a public company founds with its own money and owns it, or you do with yours
function foundMoney(by) { return foundBy(by) === 'co' ? Math.max(0, S.cash) : wallet() + (allYours(S) ? Math.max(0, S.cash) : 0); }   // yours, and what the company you're in has if it's all yours
function foundTop(by) { return Math.min(FOUND_MIN.length - 1, foundBy(by) === 'co' ? S.level : topLevel()); }   // the highest level it can start at
function canFound(name, start, amt, by, lv = 1) {
  const why = nextSlotWhy(); if (why) return why;
  if (!(lv >= 1 && lv <= foundTop(by))) return `It can start at Level ${foundTop(by)} at most`;
  if (!(amt >= FOUND_MIN[lv])) return `Starting at Level ${lv} takes at least ${money(FOUND_MIN[lv], false)}`;
  if (!(typeof name === 'string' && name.length >= 2 && name.length <= 24)) return 'Give it a name (2–24 letters)';
  if (allCos().some(c => c.company.toLowerCase() === name.toLowerCase())) return 'You have a company called that';
  if (!PRODUCTS[start] || !PRODUCTS[start].raw) return 'Pick what it starts with';
  if (!(amt >= GRP_MIN)) return `It takes at least ${money(GRP_MIN, false)}`;
  if (foundMoney(by) < amt) return foundBy(by) === 'me' && !allYours(S) ? 'Your wallet doesn’t have that much' : 'Not enough cash';
  return '';
}
function foundCo(name, start, amt, by, lv = 1) {
  const e = canFound(name, start, amt, by, lv); if (e) return e;
  const G = grp(), owned = foundBy(by) === 'co', mine = owned ? 0 : Math.min(amt, wallet()); G.wallet -= mine;
  if (owned) { S.cash -= amt; S.gid = S.gid || 'g' + Math.floor(nowMs()).toString(36); }   // its value is still the company's: nothing to take off its levels
  else if (amt > mine) { S.cash -= amt - mine; S.put = (S.put || 0) - (amt - mine); }
  const c = blankCo(name, start); Object.assign(c, { cash: amt, put: amt, tut: TUT_DONE, goal: GOALS.length, pubTut: 1 }); if (owned) c.subOf = S.gid;   // goals and the tutorials are yours, not the company's
  c.mgr = { tr: 0, order: 'grow', paid: 0, t: 0 };   // v0.28: a new company's manager builds with its money while you're away (on Hold it just sat on it)
  if (lv > 1) { c.level = lv; c.boostLeft = 0; }   // v0.20: no startup boost for one that starts further along
  G.cos.push(c); pushNews(`${(owned ? S : mainCo()).company} founds ${name}`, 'you');
  return '';
}
function closeValue(c) { return withCo(c, () => { let v = S.cash + portfolioValue() * .99 + propertyValue() * (1 - PROP_SELL_FEE); for (const l of S.lots) if (l && l.b !== 'hq') v += l.spent * TEAR_DOWN; for (const p in S.inv) v += S.inv[p] * price(p) * .8; return Math.max(0, v); }); }
function closeCo(c) {
  if (c === mainCo()) return 'Your first company can’t be closed';
  if (c.pub) return 'Buy all its shares back first';
  if (subsOf(c).length) return `Close the companies ${c.company} owns first`;
  const v = closeValue(c), G = grp(), P = parentOf(c); if (S === c) goCo(P || mainCo());
  G.cos = G.cos.filter(x => x !== c); if (P) P.cash += v; else G.wallet += v; G.active = allCos().indexOf(S);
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
// each second (from coStep, S is the managed company): the fee on this second's profit, and every 10 s, its order
function mgrSecond() {
  const m = mgrOf(S), p = S.prof[S.profI]; if (p > 0 && m.order !== 'hold') { const f = p * MGR_FEE; S.cash -= f; S.prof[S.profI] -= f; m.paid = (m.paid || 0) + f; }   // v0.28: no manager, no fee
  m.t = (m.t || 0) + 1; if (m.t < MGR_EVERY || AWAY_RATE < 1) return; m.t = 0;   // left idle, managers keep things running but don't spend
  if (m.order === 'home' && !S.pub) { const keep = Math.max(2000, townValue() * .05); if (S.cash > keep + 1) takeMoney(S, S.cash - keep); }
  else if (m.order === 'grow') mgrGrow();
}
// v0.20: the grow manager weighs everything it could do by what it adds to the company's long-run profit for what it costs (the
// HQ room it takes included): build Best pick, upgrade, research a better product, or replace a building that drags. It used
// to put the same product on every lot, and a company given millions sat at Level 2 with its money unspent.
function mgrGrow() {
  const free = S.cash - Math.max(2500, townValue() * .1); if (free <= 0) return;   // what it keeps back: factories buy their materials with it
  if (!hqRoom()) { if (S.hqLv < HQ_COST.length && free >= hqQuote(1).cost) { upgradeHQ(1); return; } }
  const act = activeProducts(), slot = slotPrice(), room = hqRoom(), lot = freeLot(); let best = null, br = 0;
  const consider = (r, f) => { if (r > br) { br = r; best = f; } };
  if (room && lot >= 0) for (const p of PIDS) {
    if (!S.unlocked[p] && !(PRODUCTS[p].ring <= S.level && Object.keys(PRODUCTS[p].rec).some(q => S.unlocked[q]))) continue;
    if (!act.has(p) && act.size >= MAX_ACTIVE_PRODUCTS) continue;
    const res = S.unlocked[p] ? 0 : researchCost(p), c = buildCost(p) + res; if (c > free) continue;
    const g = steadyGain(lot, p, 1); consider(g / (buildCost(p) + slot + res / 3), () => { if (res) unlock(p); build(lot, p); });
  }
  if (room) S.lots.forEach((l, i) => { if (l && l.b !== 'hq' && l.lv < MAX_BLD_LV && upgradeCost(l) <= free) consider(steadyGain(i, l.b, l.lv + 1) / (upgradeCost(l) + slot), () => upgrade(i)); });
  if (lot < 0 || !room) S.lots.forEach((l, i) => {   // a full town: swap what drags for what pays
    if (!l || l.b === 'hq') return;
    for (const p of PIDS) if (S.unlocked[p] && p !== l.b && !canReplace(i, p)) { const c = replaceCost(i, p); if (c <= free) consider(steadyGain(i, p, 1) / (Math.max(c, buildCost(p) * .25) + slot), () => replaceBld(i, p)); }
  });
  if (!room && !best && S.hqLv < HQ_COST.length && free >= hqQuote(1).cost) { upgradeHQ(1); return; }
  if (best) { best(); STEADY_MEMO = null; return; }
  // v0.24: a town with nothing left worth building puts its spare cash into property (rent), best return first
  let pk = -1, pr = 0, reno = false;
  for (let k = 0; k < S.props.length; k++) {
    const p = S.props[k];
    if (!p.own && !canBuyProp(k) && propBuyPrice(k) <= free) { const r = propRent(k) / propBuyPrice(k); if (r > pr) { pr = r; pk = k; reno = false; } }
    else if (p.own && p.reno < PROP_MAX_RENO && renoCost(k) <= free) { const r = propRent(k) * RENO_RENT / (1 + RENO_RENT * (p.reno - 1)) / renoCost(k); if (r > pr) { pr = r; pk = k; reno = true; } }
  }
  if (pk >= 0) { if (reno) renovate(pk); else buyProp(pk); }
}
