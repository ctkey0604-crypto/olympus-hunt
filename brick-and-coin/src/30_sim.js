'use strict';
/* ============================================================================
   SIM — the economy. Runs in fixed steps; nothing here touches the page.
   ========================================================================== */
let S = null;                     // the company you're in
let ROOT = null;                  // v0.19: your first company, and the save: the others are in ROOT.grp (see 36_group.js)
let MANAGED = 0;                  // v0.19: while another company is being run for you, its manager's speed
let RENT_RATE = 1;                // v0.17: rent is paid in full, left idle too, until RENT_MAX
let AWAY_RATE = 1;                // 1 while someone's playing; OFFLINE_RATE when the game is left idle; 0 once idle past OFFLINE_MAX
const LOG = { onNews: null, onToast: null, onPop: null, onLevel: null, onGoal: null };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const SAVE_V = 4;                 // save format: 1 = v0.01-v0.03, 2 = v0.04 (Gold Hill), 3 = v0.05 (shared world), 4 = v0.08 (public companies). adopt() brings older saves up to date.
function newGame(company, start) {
  S = ROOT = blankCo(company, start); ROOT.born = Date.now();   // v0.48: tells two companies of the same name apart (earlier saves)
  if (!WS.ready) WT = worldNow();
  attachWorld(); prefillGoodsHist();
  pushNews('Welcome to Millbrook. ' + company + ' opens for business.', 'info');
}
function blankCo(company, start) {   // v0.19: a new company, yours or one of yours
  // v0.05: the market, news, rivals and home prices live in the shared world (35_world.js), not in the save
  const c = {
    v: SAVE_V, company, start, cash: START_CASH, t: 0, level: 1, hqLv: 0, whLv: 0, tut: 0, settings: null,
    lots: new Array(LOTS).fill(null), inv: {}, unlocked: { [start]: true }, flow: {}, spent: {},
    market: {}, news: [], goal: 0, gdone: [], stats: { sales: 0, built: 0 }, prof: new Array(60).fill(0), profI: 0, profN: 0,
    hold: {}, divAcc: 0, savedAt: nowMs(), boostShown: false, props: PLOTS.map(() => ({ own: false, reno: 1, paid: 0 })),
    pub: null, pubHold: {},   // v0.08: this company's listing (if public), and shares it holds in other players' companies
  };
  c.lots[HQ_LOT] = { b: 'hq', lv: 1 };
  for (const p of PIDS) c.market[p] = { sat: 0, bp: 0, hist: [] };
  return c;
}

/* ---------------------------------------------------------------- helpers */
function countBuildings(s = S) { return s.lots.filter(l => l && l.b !== 'hq').length; }
function activeProducts(s = S) { const set = new Set(); for (const l of s.lots) if (l && l.b !== 'hq') set.add(l.b); return set; }
function capUsed() { let n = 0; for (const l of S.lots) if (l && l.b !== 'hq') n += l.lv; return n; }
// v0.16: the HQ's slots, with those of the next upgrade bought so far (kept with the HQ level they belong to)
function hqUnits() { return HQ_UNITS[S.hqLv] || []; }
function hqPart() { const P = S.hqPart; return P && P.lv === S.hqLv && hqUnits().length ? clamp(P.n | 0, 0, hqUnits().length - 1) : 0; }
function capMax() { let n = HQ_CAP[S.hqLv]; const k = hqPart(); for (let i = 0; i < k; i++) n += hqUnits()[i][0]; return n; }
// the next n things the HQ sells: how many there are, the slots they add and what they cost
function hqQuote(n = 1) {
  let lv = S.hqLv, i = hqPart(), slots = 0, cost = 0, got = 0;
  while (got < n && lv < hqTop()) { const [q, c] = HQ_UNITS[lv][i]; slots += q; cost += c; got++; if (++i >= HQ_UNITS[lv].length) { lv++; i = 0; } }
  return { n: got, slots, cost };
}
// v0.50, taller buildings: from Level 5 a company's buildings go one level higher per level (Level 10: Lv 11), and its HQ can
// grow to match (one more upgrade per level, each a storey of the whole town)
function bldMax(c = S) { return Math.min(MAX_BLD_TOP, MAX_BLD_LV + Math.max(0, (c.level || 1) - MAX_LEVEL)); }
function hqTop(c = S) { return Math.min(HQ_COST.length, HQ_BASE_TOP + Math.max(0, (c.level || 1) - MAX_LEVEL)); }
function hqMaxed() { return S.hqLv >= hqTop(); }
function hqRoom() { return capUsed() < capMax(); }   // v0.16: a full HQ takes no more building levels (they only slowed everything down)
function efficiency() { const u = capUsed(), m = capMax(); return u > m ? m / u : 1; }
function whUsed() { let n = 0; for (const p in S.inv) n += S.inv[p]; return n; }
function whMax() { return WH_CAP[S.whLv]; }
// v0.16: +50% until Level 2, then fading to nothing over BOOST_FADE (S.boostLeft, set in checkLevel)
function boostMult() { return 1 + (STARTUP_BOOST - 1) * (S.level < 2 ? 1 : clamp((S.boostLeft || 0) / BOOST_FADE, 0, 1)); }
function boostPct() { return Math.round((boostMult() - 1) * 100); }
function buildCost(p) { return BUILD_COST[tierOf(p)]; }
function upgradeCost(l) { return Math.round(buildCost(l.b) * UPGRADE_MULT[l.lv - 1]); }
function researchCost(p) { return RESEARCH[tierOf(p)]; }
function hqUpgradeCost() { return hqQuote(1).cost; }
function whUpgradeCost() { return WH_COST[S.whLv]; }
function upkeepPerMin(l) { return UPKEEP[tierOf(l.b)] * l.lv * shopUpkeep(); }   // v0.35: less with a maintenance crew
function consumersOf(p) { const out = []; for (const id of PIDS) if (PRODUCTS[id].rec[p]) out.push(id); return out; }
function lotUnlocked(i) { return ZONE_LEVEL[Math.floor(i / 12)] <= S.level; }
function marketDepth(p) { const P = PRODUCTS[p]; return 60 * (60 / P.sec) * P.out * MARKET_SIZE[S.level]; }

/* ---------------------------------------------------------------- goods market */
// a good's price: its base, today's shared swing and news (the world), what the crowd of players is selling and buying
// (v0.07, crowdMult() in 37_net.js), then this player's own selling and buying pressure
function evMult(p) { return WS.mult[p] || 1; }
function evSpeed(p) { return WS.speed[p] || 1; }
function price(p) {
  const M = S.market[p], D = marketDepth(p);
  return PRODUCTS[p].base * evMult(p) * Math.exp(WS.noise[p] || 0) * crowdMult(p) * ownImpact(M, D);
}
// what buying costs: by hand, or for a factory's own inputs (FACTORY_MARKUP, v0.15)
function buyPrice(p, markup = NPC_MARKUP) { return price(p) * markup; }
// your own recent selling (sat) and buying (bp), fading with a 2-minute half-life, against a deep market (v0.09)
function ownImpact(M, D) { const K = OWN_DEPTH * D; return clamp(Math.sqrt((1 + M.bp / K) / (1 + M.sat / K)), OWN_MIN, OWN_MAX); }
// the last 5 minutes of prices for the sparklines, from the world (at today's own selling pressure)
function prefillGoodsHist() {
  const now = Math.floor(WT);
  for (const p of PIDS) {
    const M = S.market[p], D = marketDepth(p), own = ownImpact(M, D); M.hist = [];
    for (let k = 59; k >= 0; k--) { const g = goodsAt(now - 5 * k, WS.evs); M.hist.push(+(PRODUCTS[p].base * (g.mult[p] || 1) * Math.exp(g.noise[p]) * own).toFixed(2)); }
  }
}
function sellGoods(p, q, auto, ownQ = 0) {   // ownQ (v0.21): how many of them your own buildings made, which fetch the quality price
  if (q <= 0) return 0;
  const M = S.market[p], D = marketDepth(p), chunk = Math.max(1, D / 25);
  let left = q, rev = 0;
  while (left > 0) { const c = Math.min(left, chunk); rev += c * price(p); M.sat += c; left -= c; }
  if (ownQ > 0) { const b = qualBonus(p); if (b > 0) rev *= 1 + b * Math.min(1, ownQ / q); }
  rev *= shopSell();   // v0.35: the Business shop's sales team
  crowdNote(p, q, 0);
  S.cash += rev; S.stats.sales += rev; addProfit(rev);
  return rev;
}
// v0.21: sell q from storage: the own-made ones in it fetch the quality price
function sellStock(p, q) { const own = Math.min(q, (S.qinv && S.qinv[p]) || 0); S.inv[p] -= q; if (S.inv[p] <= 1e-9) delete S.inv[p]; if (own > 0) S.qinv[p] -= own; qinvFit(p); return sellGoods(p, q, true, own); }
function buyGoods(p, q, markup) {
  const M = S.market[p], D = marketDepth(p), chunk = Math.max(1, D / 25);
  let left = q, cost = 0;
  while (left > 0) { const c = Math.min(left, chunk); cost += c * buyPrice(p, markup); M.bp += c; left -= c; }
  crowdNote(p, 0, q);
  return cost;
}
// v0.16: what to build next: the most profit for its price and for the HQ room it takes (what a slot costs at the next HQ
// upgrade), at usual prices, so a passing boom doesn't decide it. By price alone the cheapest raw material always won.
function usualProfit(p, act = activeProducts()) {
  const P = PRODUCTS[p]; let v = P.out * P.base; for (const q in P.rec) v -= P.rec[q] * PRODUCTS[q].base * (act.has(q) ? 1 : factoryMarkup());
  return v * 60 / P.sec * boostMult() - UPKEEP[tierOf(p)];
}
function slotPrice() { if (hqMaxed()) return HQ_UNITS[Math.max(0, hqTop() - 1)].slice(-1)[0][1]; const Q = hqQuote(1); return Q.cost / Q.slots; }
/* v0.20: the long run. What a company makes once its own selling and buying have moved prices as far as they go: how much of
   each good it sells and buys a second, priced the way the market really prices it (this company's own pressure, plus what
   all your companies and the other players do to the shared price), at usual prices otherwise. Best pick, the Upgrade
   buttons and the grow manager use it. They used to look at usual prices only, so they piled one product onto every lot
   until its price caved in (47 Gift Hampers made $50k a minute against $86k for five products spread out). */
const HL_OWN = 120 / Math.LN2, HL_CROWD = CROWD_HALF / Math.LN2;   // how far a steady flow builds up your own and the crowd's pressure
function coBoost(c) { return 1 + (STARTUP_BOOST - 1) * (c.level < 2 ? 1 : clamp((c.boostLeft || 0) / BOOST_FADE, 0, 1)); }
// units a second each good is made and used, for a set of lots (the company's own by default), with every building running
function coFlows(c = S, lots = c.lots) {
  const made = {}, used = {}, k = coBoost(c);
  for (const l of lots) { if (!l || l.b === 'hq') continue; const P = PRODUCTS[l.b], n = l.lv * k * bldSpeed(l.b, c) / P.sec;
    made[l.b] = (made[l.b] || 0) + n * P.out; for (const q in P.rec) used[q] = (used[q] || 0) + n * P.rec[q]; }
  return { made, used };
}
// what your other companies sell (+) and buy (−) a second, under their managers: they share the market with this one
let OTHERS_MEMO = null;
function othersFlows() {
  const key = allCos().indexOf(S) + '|' + Math.floor(WT), M = OTHERS_MEMO;
  if (M && M.key === key && M.s === S) return M.v;
  const v = {};
  for (const c of allCos()) if (c !== S) { const f = marketFlows(c).net, m = mgrSpeed(c); for (const q in f) v[q] = (v[q] || 0) + f[q] * m; }
  OTHERS_MEMO = { key, s: S, v }; return v;
}
// a good's long-run price for this company, given what it sells (s) and buys (b) a second, and what your other companies do (o)
function steadyPrice(q, s, b, o = 0) {
  const u = unitsPerMin(q), cr = crowdOthers(q), os = Math.max(0, o), ob = Math.max(0, -o);
  const cm = crowdMove(cr[0] + (s + os) / u * HL_CROWD, cr[1] + (b + ob) / u * HL_CROWD);
  const K = OWN_DEPTH * marketDepth(q), own = clamp(Math.sqrt((1 + b * HL_OWN / K) / (1 + s * HL_OWN / K)), OWN_MIN, OWN_MAX);
  return PRODUCTS[q].base * cm * own;
}
// the company's profit a minute in the long run, for a set of lots: what it sells, less what it buys and the upkeep
function steadyNet(lots = S.lots) {
  const F = marketFlows(S, lots), o = othersFlows(), mk = factoryMarkup(), memo = {}; let v = 0;   // v0.21: after the feed and lines, quality paid
  for (const q in F.net) {
    const net = F.net[q]; if (Math.abs(net) < 1e-12) continue;
    v += net > 0 ? net * steadyPrice(q, net, 0, o[q]) * (1 + QUAL_BONUS[tierOf(q)] * lmQual() * qualCalc(q, S, F.made, F.used, memo)) : net * steadyPrice(q, 0, -net, o[q]) * mk;
  }
  for (const l of lots) if (l && l.b !== 'hq') v -= UPKEEP[tierOf(l.b)] * l.lv / 60;
  return v * 60;
}
let STEADY_MEMO = null;
function steadyNow() { const key = S.lots.map(l => l ? l.b + l.lv : '').join() + '|' + Math.floor(WT) + '|' + S.level; if (!STEADY_MEMO || STEADY_MEMO.s !== S || STEADY_MEMO.key !== key) STEADY_MEMO = { s: S, key, v: steadyNet() }; return STEADY_MEMO.v; }
// what putting this building (or nothing) on lot i would add to the company's long-run profit a minute
function steadyGain(i, b, lv) { const lots = S.lots.slice(); lots[i] = b ? { b, lv } : null; return steadyNet(lots) - steadyNow(); }
function freeLot() { for (let i = 0; i < S.lots.length; i++) if (!S.lots[i] && lotUnlocked(i)) return i; return -1; }
function buildGain(p) { let i = freeLot(); if (i < 0) i = S.lots.length; const lots = S.lots.slice(); lots[i] = { b: p, lv: 1 }; return steadyNet(lots) - steadyNow(); }
function bestPick(list, act = activeProducts(), anyCash = false) {   // anyCash (v0.31): what it would be, cash or not
  const slot = slotPrice(); let best = null, bs = 0;
  for (const p of list) { if ((!act.has(p) && act.size >= MAX_ACTIVE_PRODUCTS) || (!anyCash && S.cash < buildCost(p))) continue; const sc = buildGain(p) / (buildCost(p) + slot); if (sc > bs) { bs = sc; best = p; } }
  return best;
}
// v0.31: with nothing worth buying in reach, what you're saving up for and about how long it takes at today's profit
// ({ what, cost, min }), or null. At the start of a new area there used to be ten minutes and more with nothing to tap and
// nothing saying why. Worked out at most every 2 game seconds.
let HINT = null;
function saveHint() {
  const now = S.t; if (HINT && HINT.s === S && now >= HINT.at && now - HINT.at < 2) return HINT.v;   // game seconds
  HINT = { s: S, at: now, v: null }; if (S.tut < TUT_DONE) return null;
  const act = activeProducts(), room = hqRoom(), lot = freeLot() >= 0, opts = [];
  const g = S === mainCo() ? curGoal(S) : null, ring = g && { lv2prod: 2, lv3prod: 3, lv4prod: 4 }[g.id];
  const canGet = p => !S.unlocked[p] && /^$|^Not enough cash$/.test(canUnlock(p)) && (act.size < MAX_ACTIVE_PRODUCTS);
  if (ring) {   // the goal asks for a new product: its research and its first building (said even when smaller buys are in reach)
    const own = PIDS.find(p => PRODUCTS[p].ring === ring && S.unlocked[p] && !PRODUCTS[p].raw);
    const list = own ? [own] : PIDS.filter(p => PRODUCTS[p].ring === ring && !PRODUCTS[p].raw && canGet(p)).sort((a, b) => researchCost(a) - researchCost(b));
    if (list.length) { const p = list[0]; opts.push({ what: own ? `a ${PRODUCTS[p].bld}` : PRODUCTS[p].name, cost: buildCost(p) + (own ? 0 : researchCost(p)), goal: 1 }); }   // its research and first building
  }
  if (lot && room) { const p = bestPick(PIDS.filter(x => S.unlocked[x]), act, true); if (p) opts.push({ what: `a ${PRODUCTS[p].bld}`, cost: buildCost(p) }); }
  if (room) { let c = Infinity; for (const l of S.lots) if (l && l.b !== 'hq' && l.lv < bldMax()) c = Math.min(c, upgradeCost(l)); if (c < Infinity) opts.push({ what: 'an upgrade', cost: c }); }
  else if (!hqMaxed()) opts.push({ what: 'more room in your HQ', cost: hqUpgradeCost() });
  { const r = PIDS.filter(canGet).sort((a, b) => researchCost(a) - researchCost(b))[0]; if (r) opts.push({ what: `${PRODUCTS[r].name} research`, cost: researchCost(r) }); }
  const goal = opts.find(x => x.goal && x.cost > S.cash);
  if (!goal && (!opts.length || opts.some(o => o.cost <= S.cash))) return null;   // something worth buying is in reach
  const o = goal || opts.sort((a, b) => a.cost - b.cost)[0], pm = profitMade();
  HINT.v = { what: o.what, cost: o.cost, goal: !!o.goal, min: pm > 0 ? (o.cost - S.cash) / pm : null };
  return HINT.v;
}
function hintTxt(h) { return h ? `Saving for ${h.what}: ${money(h.cost, false)}${h.min == null ? '' : h.min < 1 ? ' · under a minute' : ` · about ${Math.ceil(h.min)} min`}` : ''; }
// v0.20: one level more on every building that's worth it, best first, as far as the cash and the HQ's room go
function upgradeAllPlan(cash = S.cash) {
  const slot = slotPrice(), c = [];
  S.lots.forEach((l, i) => { if (l && l.b !== 'hq' && l.lv < bldMax()) { const g = steadyGain(i, l.b, l.lv + 1); if (g > 0) c.push({ i, cost: upgradeCost(l), r: g / (upgradeCost(l) + slot) }); } });
  c.sort((a, b) => b.r - a.r);
  const out = []; let room = capMax() - capUsed(), cost = 0;
  for (const x of c) { if (room <= 0) break; if (cost + x.cost > cash) continue; out.push(x.i); cost += x.cost; room--; }
  return { lots: out, cost };
}
function upgradeAll() { const P = upgradeAllPlan(); if (!P.lots.length) return !hqRoom() ? HQ_FULL : 'Nothing worth upgrading that you can afford'; let n = 0; for (const i of P.lots) if (!upgrade(i)) n++; return n ? '' : 'Not enough cash'; }
// v0.20: Best pick on every empty lot, as far as the cash and the room go
function fillAll() {
  let n = 0;
  for (let k = 0; k < LOTS; k++) { const i = freeLot(); if (i < 0 || !hqRoom()) break; const p = bestPick(PIDS.filter(q => S.unlocked[q])); if (!p || build(i, p)) break; n++; STEADY_MEMO = null; }
  return n;
}
// does making p still pay if every input you don't make yourself is bought from the market?
function buysPay(p) {
  const P = PRODUCTS[p]; if (P.raw) return false;
  const act = activeProducts(); let cost = 0; for (const q in P.rec) cost += P.rec[q] * (act.has(q) ? price(q) : buyPrice(q, factoryMarkup()));
  return P.out * price(p) - cost > upkeepPerMin({ b: p, lv: 1 }) * P.sec / 60;
}
// v0.09: sell everything in storage except what your own factories need (two minutes of it), Keep products included
function sellAllSpare() {
  let got = 0, n = 0;
  for (const p in S.inv) {
    let use = 0; for (const l of S.lots) if (l && l.b !== 'hq') { const r = PRODUCTS[l.b].rec[p]; if (r) use += r * 60 / PRODUCTS[l.b].sec * l.lv; }
    const q = Math.floor(S.inv[p] - (use > 0 ? Math.max(20, use * 2) : 0));
    if (q >= 1) { got += sellStock(p, q); n += q; }
  }
  return { got, n };
}
function quoteBuy(p, q, markup) { const M = S.market[p], D = marketDepth(p); return q * buyPrice(p, markup) * Math.sqrt(1 + q / (OWN_DEPTH * D) / 2); }
// v0.11: what the company made while the game was closed isn't this minute's profit: it used to land in one second of the
// ledger, so $/min (and the steady profit investors value) jumped for a while after every return
let PROFIT_OFF = false;
function addProfit(x) { if (!PROFIT_OFF) S.prof[S.profI] += x; }
function profitPerMin() { let s = 0; for (const v of S.prof) s += v; const n = Math.min(60, Math.max(1, S.profN)); return s * 60 / n; }
// profit per minute averaged over about 10 minutes: what investors value a company on, so one big sale or a bulk buy of
// inputs doesn't swing its share price (v0.10)
// v0.31: what the top bar calls profit: money in and out, plus goods put into storage (or taken out) at their normal price.
// Auto holds goods back while prices are low, and factories stock up on inputs: counted as cash alone, a busy late town read
// -$60k/min for minutes at a time while its storage filled with goods worth millions. Over time it comes to the same.
function stockValue() { let v = 0; for (const p in S.inv) if (PRODUCTS[p]) v += (S.inv[p] || 0) * PRODUCTS[p].base; return v; }
function profitMade() { const V = S.profV; if (!V) return profitPerMin(); let s = 0; for (let k = 0; k < 60; k++) s += S.prof[k] + (V[k] || 0); const n = Math.min(60, Math.max(1, S.profN)); return s * 60 / n; }
function stockTick() { const v = stockValue(); if (!S.profV || S.profV.length !== 60) S.profV = new Array(60).fill(0); S.profV[S.profI] = S._iv == null ? 0 : v - S._iv; S._iv = v; }
function profitSteady() { return S.profAvg == null ? profitPerMin() : S.profAvg; }
// v0.11: profit averaged over the last hour, and the trend investors see: steady profit against it (0.5 to 1.5)
function profitLong() { return S.profLong == null ? profitSteady() : S.profLong; }
function profitGrowth() { const a = profitSteady(), b = profitLong(); return a > 0 && b > 0 ? clamp(a / b, GROWTH_MIN, GROWTH_MAX) : 1; }
// v0.11: a good's price against its usual one, and whether an Auto product is waiting in storage for a better price
function priceRatio(p) { return price(p) / PRODUCTS[p].base; }
function autoHold(p) {
  const M = S.market[p];
  if (flowOf(p) !== 'auto' || CROWD_OFF) return (M.hold = false);   // CROWD_OFF: the game was closed (plain prices)
  const r = priceRatio(p), roomy = whUsed() < whMax() * HOLD_ROOM;
  return (M.hold = roomy && (M.hold ? r < HOLD_UNTIL : r < HOLD_BELOW));
}

/* how much of a product we want to keep in storage before selling the rest */
function flowOf(p) { return S.flow[p] || 'auto'; }
function keepBuffer(p) {
  const f = flowOf(p);
  if (f === 'keep') return Infinity;
  if (f === 'sell') { const o = ordHold(p); return (o > 0 ? o + Math.max(0, (S.inv[p] || 0) - ownStock(S, p)) : 0) + lmHold(p); }   // v0.27: a taken order still gets its goods (v0.47: a landmark takes any)
  let use = 0;
  for (const l of S.lots) if (l && l.b !== 'hq') { const r = PRODUCTS[l.b].rec[p]; if (r) use += r * 60 / PRODUCTS[l.b].sec * l.lv; }
  const need = use > 0 ? Math.max(20, use * 2) : 0;   // two minutes of what your own factories eat
  const o = ordHold(p), hold = (o > 0 ? o + Math.max(0, (S.inv[p] || 0) - ownStock(S, p)) : 0) + lmHold(p);   // v0.22: and what your taken orders still need, of your own making (v0.47: landmarks, any)
  return (autoHold(p) ? Math.max(need, whMax() * HOLD_ROOM) : need) + hold;   // v0.11: or all of it, while the price is low
}

/* ---------------------------------------------------------------- production */
// v0.20: how fast one product's buildings run in a company, before the world's news and the HQ's limit
function bldSpeed(p, c = S) { return specSpeed(p, c) * mastSpeed(p) * lvSpeed(c) * shopSpeed(c); }   // (v0.35: and the Business shop's automation)   // v0.21 speciality, v0.22 mastery, v0.23 Level 10 and landmarks
// v0.52: Rush and Golden Hour (Trading Cards power-ups): every building runs twice as fast while ROOT.rush (seconds of play) lasts.
// Only while someone's playing: it doesn't run, or run down, while the game is idle or closed. It never touches the shared world.
function rushMult(rate = 1) { return rate === 1 && ROOT && ROOT.rush > 0 ? 2 : 1; }
// v0.52: Overtime (a power-up): the next catch-up after the game was closed counts up to 4 hours instead of 2
const OVERTIME_MAX = 4 * 3600;
function offlineCap() { return ROOT && ROOT.overtime ? OVERTIME_MAX : OFFLINE_MAX; }
function stepProduction(dt, offlineRate = 1, live = offlineRate === 1) {   // live (v0.19): minding prices as it goes, as a managed company does too
  const eff = efficiency() * boostMult() * offlineRate * rushMult(offlineRate);
  if (S.boostLeft > 0) S.boostLeft = Math.max(0, S.boostLeft - dt * offlineRate);   // idle or closed, it fades as slowly as the town runs
  for (let i = 0; i < S.lots.length; i++) {
    const l = S.lots[i]; if (!l || l.b === 'hq') continue;
    const P = PRODUCTS[l.b];
    if (!l.running) {
      // gather inputs for the next cycle
      let ok = true; const miss = [];
      for (const q in P.rec) if (hasInput(q) < P.rec[q]) { ok = false; miss.push(q); }
      if (!ok && l.autoBuy) {
        // v0.11: wait out a price spike if buying now would lose money; stock up when an input is cheap and there's room
        const spike = live && miss.find(q => priceRatio(q) > BUY_WAIT);
        if (spike && !buysPay(l.b)) { l.stall = `${PRODUCTS[spike].name} costs ${Math.round((priceRatio(spike) - 1) * 100)}% more than usual: it waits for the price to come down`; continue; }
        const amt = {}; let cost = 0, extra = 0;
        for (const q of miss) {
          const need = P.rec[q] - hasInput(q), cheap = live && priceRatio(q) < BUY_CHEAP && whUsed() + extra + P.rec[q] * BUY_STOCK < whMax() * HOLD_ROOM;
          amt[q] = need + (cheap ? P.rec[q] * (BUY_STOCK - 1) : 0); extra += amt[q]; cost += quoteBuy(q, amt[q], factoryMarkup());
        }
        if (S.cash < cost * 3) { cost = 0; for (const q of miss) { amt[q] = P.rec[q] - hasInput(q); cost += quoteBuy(q, amt[q], factoryMarkup()); } }   // short of cash: just this cycle
        if (S.cash >= cost) { for (const q of miss) { const c = buyGoods(q, amt[q], factoryMarkup()); S.cash -= c; addProfit(-c); S.inv[q] = (S.inv[q] || 0) + amt[q]; } ok = true; }
      }
      if (!ok) { l.stall = 'needs ' + miss.map(q => PRODUCTS[q].name).join(' + '); continue; }
      for (const q in P.rec) takeInput(q, P.rec[q]);   // v0.21: the feed first, then storage
      l.running = true; l.prog = 0; l.stall = '';
    }
    l.prog += dt * eff * l.lv * evSpeed(l.b) * bldSpeed(l.b) / P.sec;
    if (l.prog >= 1) {
      const out = bulkSplit(l.b, P.out);   // v0.21: what your own factories and lines need goes to the feed, in bulk
      const buf = keepBuffer(l.b), have = S.inv[l.b] || 0;
      let keep = Math.max(0, Math.min(out, buf - have));
      const room = whMax() - whUsed();
      if (keep > room) keep = Math.max(0, room);
      const sell = out - keep;
      if (flowOf(l.b) === 'keep' && sell > 1e-9) { l.prog = 1; l.stall = 'storage full'; continue; }
      if (keep > 0) { S.inv[l.b] = have + keep; qinvAdd(l.b, keep); }
      let rev = 0; if (sell > 1e-9) rev = sellGoods(l.b, sell, true, sell);
      mastNote(l.b, P.out);   // v0.22
      if (LOG.onPop && live && !MANAGED) LOG.onPop(i, l.b, rev);
      l.running = false; l.prog = 0; l.stall = '';
    }
  }
}
// v0.04: a building that's stopped (waiting for materials, or storage full) pays no upkeep. Before, a company whose
// factories had run out of materials and cash sank into debt forever, offline too.
function stepUpkeep(dt, rate = 1) {
  let u = 0; for (const l of S.lots) if (l && l.b !== 'hq' && !l.stall) u += upkeepPerMin(l);
  const c = u / 60 * dt * rate; S.cash -= c; addProfit(-c);
}
function sellSurplus() {
  for (const p in S.inv) {
    const f = flowOf(p); if (f === 'keep') continue;
    const extra = S.inv[p] - keepBuffer(p);
    // v0.11: an Auto product sells a pile it held back a little at a time (about a minute's worth of the market a second), so
    // it doesn't knock its own price straight back down
    const step = f === 'auto' ? Math.max(5, marketDepth(p) / 20) : Infinity;
    if (extra >= 1) { const q = Math.floor(Math.min(extra, step)); sellStock(p, q); }
  }
}

/* ---------------------------------------------------------------- actions (return an error string or '') */
function canUnlock(p) {
  const P = PRODUCTS[p];
  if (S.unlocked[p]) return 'Already unlocked';
  if (P.ring > S.level) return `Needs Level ${P.ring} (${LEVELS[P.ring].name})`;
  if (!P.raw && !Object.keys(P.rec).some(q => S.unlocked[q])) return 'Unlock one of its inputs first';
  if (S.cash < researchCost(p)) return 'Not enough cash';
  return '';
}
function unlock(p) { const e = canUnlock(p); if (e) return e; S.cash -= researchCost(p); S.unlocked[p] = true; pushNews(`${S.company} can now make ${PRODUCTS[p].name}.`, 'you'); return ''; }
const HQ_FULL = 'Your HQ is full: add room to it, or replace a building';
function canBuild(i, p) {
  if (!lotUnlocked(i)) return 'Area locked';
  if (S.lots[i]) return 'Lot taken';
  if (!S.unlocked[p]) return 'Unlock it first';
  const act = activeProducts(); if (!act.has(p) && act.size >= MAX_ACTIVE_PRODUCTS) return `Product limit ${MAX_ACTIVE_PRODUCTS}/${MAX_ACTIVE_PRODUCTS}`;
  if (!hqRoom()) return HQ_FULL;
  if (S.cash < buildCost(p)) return 'Not enough cash';
  return '';
}
function build(i, p) {
  const e = canBuild(i, p); if (e) return e;
  // v0.09: a new factory buys missing inputs from the market by default, as long as that still makes a profit
  S.cash -= buildCost(p); S.lots[i] = { b: p, lv: 1, prog: 0, running: false, stall: '', autoBuy: buysPay(p), spent: buildCost(p) };
  S.stats.built++; return '';
}
function canUpgrade(i) { const l = S.lots[i]; if (!l || l.b === 'hq') return 'No building'; if (l.lv >= bldMax()) return bldMax() < MAX_BLD_TOP ? `Max level: Level ${Math.max(5, S.level + 1)} lets buildings grow taller` : 'Max level'; if (!hqRoom()) return HQ_FULL; if (S.cash < upgradeCost(l)) return 'Not enough cash'; return ''; }
function upgrade(i) { const e = canUpgrade(i); if (e) return e; const l = S.lots[i], c = upgradeCost(l); S.cash -= c; l.spent += c; l.lv++; return ''; }
function demolish(i) { const l = S.lots[i]; if (!l || l.b === 'hq') return 'No building'; S.cash += Math.round(l.spent * TEAR_DOWN); S.lots[i] = null; return ''; }
// v0.36: tear down several at once (never the HQ), and put them back as they were (the banner's Undo, for a few seconds)
function tearDown(list) {
  const lots = []; let got = 0;
  for (const i of list) { const l = S.lots[i]; if (!l || l.b === 'hq') continue; const g = Math.round(l.spent * TEAR_DOWN); S.cash += g; got += g; S.lots[i] = null; lots.push([i, l]); }
  return { co: S, got, lots };
}
function tearDownGain(b) { let g = 0; for (const i of lotsOf(b)) g += Math.round(S.lots[i].spent * TEAR_DOWN); return g; }
function canUndoTear(u) {
  if (!u || !u.lots.length) return 'Nothing to put back';
  if (u.co !== S) return `Go back to ${u.co.company} first`;
  if (u.lots.some(([i]) => S.lots[i])) return 'Something new is on that lot now';
  if (S.cash < u.got) return 'You’ve spent the money it gave back';
  const act = activeProducts(); for (const [, l] of u.lots) act.add(l.b);
  if (act.size > MAX_ACTIVE_PRODUCTS) return LIMIT_TXT;
  return '';
}
function undoTear(u) { const e = canUndoTear(u); if (e) return e; for (const [i, l] of u.lots) S.lots[i] = l; S.cash -= u.got; u.lots = []; return ''; }
// v0.16: swap a building for a new Lv 1 one in one go. What was spent on the old one counts 75% towards the new one; whatever
// is left over comes back as if torn down. (Never a gain: a building counts 60% in the company's value.)
function replaceCost(i, p) { const l = S.lots[i], c = buildCost(p), used = Math.min(l.spent, c / TRADE_IN); return Math.round(c - used * TRADE_IN - (l.spent - used) * TEAR_DOWN); }   // below 0: money back
function canReplace(i, p) {
  const l = S.lots[i]; if (!l || l.b === 'hq') return 'No building';
  if (l.b === p) return 'It makes that already';
  if (!S.unlocked[p]) return 'Unlock it first';
  const rest = new Set(); S.lots.forEach((x, j) => { if (x && x.b !== 'hq' && j !== i) rest.add(x.b); });
  if (!rest.has(p) && rest.size >= MAX_ACTIVE_PRODUCTS) return `Product limit ${MAX_ACTIVE_PRODUCTS}/${MAX_ACTIVE_PRODUCTS}`;
  if (S.cash < replaceCost(i, p)) return 'Not enough cash';
  return '';
}
function replaceBld(i, p) {
  const e = canReplace(i, p); if (e) return e;
  S.cash -= replaceCost(i, p); S.lots[i] = { b: p, lv: 1, prog: 0, running: false, stall: '', autoBuy: false, spent: buildCost(p) };
  S.lots[i].autoBuy = buysPay(p); S.stats.built++; return '';
}
// v0.20: every building of one kind swapped for another in one go
function lotsOf(b) { const out = []; S.lots.forEach((l, i) => { if (l && l.b === b) out.push(i); }); return out; }
function replaceAllCost(from, to) { return lotsOf(from).reduce((a, i) => a + replaceCost(i, to), 0); }
function canReplaceAll(from, to) {
  if (from === to) return 'It makes that already';
  if (!S.unlocked[to]) return 'Unlock it first';
  const rest = activeProducts(); rest.delete(from); if (!rest.has(to) && rest.size >= MAX_ACTIVE_PRODUCTS) return `Product limit ${MAX_ACTIVE_PRODUCTS}/${MAX_ACTIVE_PRODUCTS}`;
  if (S.cash < replaceAllCost(from, to)) return 'Not enough cash';
  return '';
}
function replaceAll(from, to) {
  const e = canReplaceAll(from, to); if (e) return e;
  for (const i of lotsOf(from)) { S.cash -= replaceCost(i, to); S.lots[i] = { b: to, lv: 1, prog: 0, running: false, stall: '', autoBuy: buysPay(to), spent: buildCost(to) }; S.stats.built++; }
  return '';
}
function upgradeHQ(n = 1) {
  if (hqMaxed()) return hqTop() < HQ_COST.length ? `HQ is full: Level ${Math.max(5, S.level + 1)} adds a storey of room` : 'HQ is maxed';
  const Q = hqQuote(n); if (S.cash < Q.cost) return 'Not enough cash';
  S.cash -= Q.cost; S.spent.hq = (S.spent.hq || 0) + Q.cost;
  let lv = S.hqLv, i = hqPart() + Q.n; while (lv < HQ_COST.length && i >= HQ_UNITS[lv].length) { i -= HQ_UNITS[lv].length; lv++; }
  S.hqLv = lv; S.hqPart = i > 0 ? { lv, n: i } : null; return '';
}
function upgradeWH() { if (S.whLv >= WH_COST.length) return 'Storage is maxed'; const c = whUpgradeCost(); if (S.cash < c) return 'Not enough cash'; S.cash -= c; S.whLv++; S.spent.wh = (S.spent.wh || 0) + c; return ''; }
function manualSell(p, q) { q = Math.min(q, Math.floor(S.inv[p] || 0)); if (q <= 0) return 'Nothing to sell'; sellStock(p, q); return ''; }
function maxBuy(p) {   // v0.35: as many as storage and cash allow
  let hi = Math.floor(whMax() - whUsed()); if (!(hi > 0)) return 0;
  if (quoteBuy(p, hi) <= S.cash) return hi;
  let lo = 0; while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (quoteBuy(p, m) <= S.cash) lo = m; else hi = m; }
  return lo;
}
function manualBuy(p, q) {
  if (whUsed() + q > whMax()) return 'Storage full';
  const est = quoteBuy(p, q); if (S.cash < est) return 'Not enough cash';
  const c = buyGoods(p, q); S.cash -= c; addProfit(-c); S.inv[p] = (S.inv[p] || 0) + q; return '';
}

/* ---------------------------------------------------------------- net worth, levels, rank */
// v0.08: the company's whole value, and the owner's net worth (their part of it, once outside shareholders own some)
function companyValue() { return withSubs(townValue); }   // v0.19: and what it owns
function townValue() {
  let nw = S.cash;
  nw -= loanOf();   // v0.23: what it owes the Bank
  nw += icLent() - icOwed();   // v0.46: and its loans with your other companies
  nw += ipoHeld();  // v0.24: investors' money still to come through
  for (const l of S.lots) if (l && l.b !== 'hq') nw += l.spent * .6;
  nw += ((S.spent.hq || 0) + (S.spent.wh || 0)) * .5;
  for (const p in S.inv) nw += S.inv[p] * price(p) * .9;
  nw += portfolioValue() + propertyValue() + pubHoldValue();
  return nw;
}
// v0.16: what opens areas of town: the company's value, plus the half of the HQ and storage it leaves out, plus research. Before,
// putting money into them pushed the next level further away.
function researchSpent() { let v = 0; for (const p in S.unlocked) if (p !== S.start && PRODUCTS[p]) v += researchCost(p); return v; }
// v0.18: money from investors doesn't count (selling most of a company would open the next level on the spot); what's made with it does
function levelValue() { return companyValue() + ((S.spent.hq || 0) + (S.spent.wh || 0)) * .5 + researchSpent() - (S.pub ? Math.max(0, S.pub.raised || 0) : 0) - (S.put || 0) + putBuilt() + (S.spent.lm || 0) + (S.spent.mgr || 0) + (S.spent.shop || 0); }   // v0.23: and what's gone into landmarks counts in full, like research (v0.29: and hiring managers)   // v0.19: nor does your own money put in (and what you've taken out still counts)
// v0.20: money put into a company and spent on its buildings no longer sets it back: a building counts 60% of its cost in the
// company's value, so a new company given $3M went backwards with every building it bought, and sat at Level 2 for hours
function putBuilt() { if (!(S.put > 0)) return 0; let b = 0; for (const l of S.lots) if (l && l.b !== 'hq') b += l.spent || 0; return Math.min(b, S.put) * .4; }
// rank among the real players (v0.07: the leaderboard is players only)
function playerRank(s = S) { const nw = netWorth(); let r = 1; for (const x of netOthers()) if (x.nw > nw) r++; return r; }
function checkLevel() {
  const nw = levelValue();   // areas of town open with the whole company (v0.08), investment included (v0.16)
  while (S.level < TOP_LEVEL && nw >= LEVELS[S.level + 1].nw) {   // v0.23: players go past Level 4 (simulated companies don't)
    S.level++;
    if (S.level === 2) S.boostLeft = BOOST_FADE;
    pushNews(`${S.company} reaches Level ${S.level}: ${LEVELS[S.level].name} is open!`, 'you');
    if (MANAGED) { if (LOG.onToast) LOG.onToast(`${S.company} reaches Level ${S.level}`, 'good'); } else if (LOG.onLevel) LOG.onLevel(S.level);
  }
}
// v0.31: the goal to show: the first not done, passing over side goals that have stepped aside while others are left
function curGoal(c = S) {
  if (!c || c.goal >= GOALS.length) return null;
  const d = new Set(c.gdone || []), sk = new Set(c.gskip || []), left = GOALS.filter(g => !d.has(g.id));
  return left.find(g => !sk.has(g.id)) || left[0] || null;
}
function checkGoals() {
  if (S !== mainCo() || S.goal >= GOALS.length) return;   // v0.19: goals are yours: your first company keeps them
  if (!Array.isArray(S.gdone)) S.gdone = [];
  const d = new Set(S.gdone);
  if (!Array.isArray(S.gskip)) S.gskip = [];
  for (const g of GOALS) {
    if (d.has(g.id)) continue;
    if (g.done(S)) {
      S.gdone.push(g.id); d.add(g.id); S.cash += g.reward; S.goal = S.gdone.length;
      S.gskip = S.gskip.filter(id => id !== g.id);
      // a level reached: side goals before it that are still open step aside, so the next step on the main path shows now
      if (g.lv) for (const x of GOALS.slice(0, GOALS.indexOf(g))) if (x.side && !d.has(x.id) && !S.gskip.includes(x.id)) S.gskip.push(x.id);
      if (LOG.onToast) LOG.onToast(`Goal complete: +$${g.reward.toLocaleString()}`, 'good');
      if (LOG.onGoal) LOG.onGoal(g);
    } else if (!g.side) break;   // a goal on the main path that isn't done holds up the ones after it, as before
  }
  // something new every 20 minutes: a side goal left undone steps aside for the next one; a main goal that's been up that
  // long takes turns with a side goal that stepped aside earlier
  const c = curGoal(S), k = S.gsince;
  if (!c) return;
  if (!k || k.id !== c.id) { S.gsince = { id: c.id, t: S.t }; return; }
  if (S.t - k.t <= GOAL_STEP_ASIDE) return;
  if (c.side && GOALS.some(g => !d.has(g.id) && g !== c && !S.gskip.includes(g.id))) { S.gskip.push(c.id); S.gsince = null; }
  else if (!c.side && S.gskip.length) { S.gskip.shift(); S.gsince = null; }   // its turn: the oldest one that stepped aside shows again
}
// what a level goal has got to, in the money levels count: "$563,000 of $1,000,000"
function goalProgress(g) {
  if (!g || !(g.lv || g.nw)) return null;
  const need = g.nw || LEVELS[g.lv].nw, have = g.lv > 4 ? Math.max(...allCos().map(c => withCo(c, levelValue))) : withCo(mainCo(), levelValue);
  return { have, need };
}

/* ---------------------------------------------------------------- news */
// the company's own news (the world's news comes from 35_world.js; the ticker shows both)
function pushNews(text, kind = 'info') { S.news.unshift({ text, kind, wt: WT }); if (S.news.length > 12) S.news.length = 12; if (LOG.onNews && !MANAGED) LOG.onNews(text, kind); }

/* ---------------------------------------------------------------- stock market (prices come from the shared world) */
function asset(t) { return ASSETS.find(a => a.t === t); }
function holding(t) { return S.hold[t] || (S.hold[t] = { q: 0, cost: 0 }); }
function portfolioValue() { let v = 0; for (const t in S.hold) v += S.hold[t].q * S.assets[t].p; return v; }
function feeOf(t) { return asset(t).crypto ? FEE.crypto : FEE.stock; }
function buyAsset(t, dollars) {
  dollars = Math.min(dollars, S.cash); if (dollars < 1) return 'Not enough cash';
  const h = holding(t), p = S.assets[t].p; h.q += dollars * (1 - feeOf(t)) / p; h.cost += dollars; S.cash -= dollars; return '';
}
function sellAsset(t, frac) {
  const h = holding(t); if (h.q <= 0) return 'You own none';
  const q = h.q * frac, p = S.assets[t].p; S.cash += q * p * (1 - feeOf(t)); h.cost *= (1 - frac); h.q -= q; if (h.q < 1e-9) { h.q = 0; h.cost = 0; } return '';
}
function payDividends(dtMin) { let d = 0; for (const t in S.hold) { const h = S.hold[t]; if (h.q > 0) d += h.q * S.assets[t].p * asset(t).yld * dtMin; } if (d > 0) { S.cash += d; addProfit(d); } }

/* ---------------------------------------------------------------- main step */
function step(dt) {
  WT += dt;
  worldTick();   // the shared world, once a world second
  coStep(dt, AWAY_RATE);
  for (const c of allCos()) if (c !== S) withCo(c, () => coStep(dt, AWAY_RATE * MANAGED));   // v0.19: the others, under their managers
  if (ROOT && ROOT.grp && ROOT.grp.lines && ROOT.grp.lines.length) lineStep(dt);               // v0.21: supply lines between them
  ORD_T += dt; if (ORD_T >= 1) { ORD_T = 0; if (ROOT) { ordersTick(); if (ROOT.grp) { walletSweep(); icTidy(); } } }   // v0.22: the orders board (v0.37: and no money left outside a company)
  if (ROOT && ROOT.rush > 0 && AWAY_RATE === 1) { ROOT.rush = Math.max(0, ROOT.rush - dt); if (!ROOT.rush && LOG.onToast) LOG.onToast('Rush is over: your buildings are back to their usual speed', 'good'); }   // v0.52
}
let ORD_T = 0;
// one company's step (S), at a rate: 1 while you're in it
function coStep(dt, rate) {
  S.t += dt;
  for (const p of PIDS) { const M = S.market[p], k = Math.exp(-dt * Math.LN2 / 120); M.sat *= k; M.bp *= k; }
  if (!MANAGED || mgrTick()) stepProduction(dt, AWAY_RATE, AWAY_RATE === 1);   // left idle, the company runs like it does while closed (v0.05)
  stepUpkeep(dt, rate);
  payInterest(dt);   // v0.23: the Bank
  icInterest(dt);    // v0.46: loans between your companies
  payRent(dt, RENT_RATE);
  S.divAcc += dt; if (S.divAcc >= 10) { if (AWAY_RATE === 1) payDividends(S.divAcc / 60); pubPayDividends(S.divAcc / 60); S.divAcc = 0; }
  S._sec = (S._sec || 0) + dt;
  if (S._sec >= 1) {
    S._sec -= 1;
    sellSurplus();
    for (const p of PIDS) { const M = S.market[p]; M._h = (M._h || 0) + 1; if (M._h >= 5) { M._h = 0; M.hist.push(+price(p).toFixed(2)); if (M.hist.length > 60) M.hist.shift(); } }
    // v0.15: left idle, the averages investors look at wait, as they do while the game is closed. They used to take in the
    // quarter-speed profit, so a company whose owner stepped away looked like it was failing.
    stockTick();   // v0.31 (v0.36: first, so the averages below see this second's goods too)
    if (AWAY_RATE === 1) {
      // v0.19: a managed company is valued on what it makes at full speed, so stepping out of one isn't a slump to investors
      // v0.36: and on profitMade()'s figures (money plus goods put into storage or taken out, at their normal price), as the
      // top bar is since v0.31. Money alone read hugely negative for 10+ minutes after a big build, while new factories
      // stocked up on inputs and Auto held goods back: investors saw a slump that wasn't there.
      const rent = rentPerMin(), raw = (S.prof[S.profI] + (S.profV[S.profI] || 0)) * 60, now = MANAGED ? (raw - rent) / MANAGED + rent : raw;
      S.profAvg = profitSteady() + (now - profitSteady()) * (1 - Math.exp(-1 / PROF_AVG));
      S.profLong = profitLong() + (now - profitLong()) * (1 - Math.exp(-1 / PROF_LONG));
    }
    if (MANAGED) mgrSecond();
    ipoRelease(1);   // v0.24: investors' money comes through as the company earns
    S.profI = (S.profI + 1) % 60; S.prof[S.profI] = 0; S.profN++;
    checkLevel(); checkGoals(); townAid();
  }
}
// v0.53: no dead ends. A player's only company with nothing built, nothing to sell and too little cash for any building could
// never earn again (spend the first $2,000 on the HQ and storage): the town council makes it up to one building. It counts as
// money put in, so it opens no level. Not with a Bank loan: the town would end up paying its interest, second by second.
function townAid() {
  if (!ROOT || S !== mainCo() || allCos().length > 1 || S.pub || loanOf() || countBuildings()) return;
  const need = Math.min(...PIDS.filter(p => S.unlocked[p]).map(buildCost));
  if (!(S.cash < need) || wallet() >= 1 || PIDS.some(p => (S.inv[p] || 0) >= 1) || portfolioValue() + propertyValue() + pubHoldValue() >= 1) return;
  const add = need - S.cash; S.cash = need; S.put = (S.put || 0) + add;
  pushNews(`The town council helps ${S.company} back on its feet: ${money(add, false)} for a building.`, 'you');
  if (LOG.onToast) LOG.onToast(`The town council lends a hand: ${money(add, false)} for a building`, 'good', 'coins');
}
// Production while the game was closed: a quarter speed, for up to 2 hours, at plain prices. Booms, slumps and weather
// are left out (v0.05): the world's news is public and timed, so a return could otherwise be timed to a boom.
function offlineCatchUp(sec) {   // v0.19: every company, each at a quarter speed
  const r = offlineCatchUp0(sec);
  if (r && ROOT && ROOT.overtime && sec >= 600) { ROOT.overtime = 0; r.overtime = true; }   // v0.52: Overtime is used up by the first real absence
  return r;
}
function offlineCatchUp0(sec) {
  if (lines().length) return groupCatchUp(sec);   // v0.21: with supply lines they run side by side
  const r = coCatchUp(sec); if (!r) return r;
  for (const c of allCos()) if (c !== S) { const o = withCo(c, () => coCatchUp(sec)); if (o) { r.earned += o.earned; r.rent += o.rent; if (o.rent > 0) r.sec = Math.max(r.sec, o.sec); r.cos = (r.cos || 1) + 1; } }
  return r;
}
function coCatchUp(sec) {
  const gone = sec; sec = Math.min(sec, offlineCap()); if (!(sec >= 30)) return null;
  const cash0 = S.cash, stepN = Math.ceil(sec / 5), dt = sec / stepN, keep = [WS.mult, WS.speed, WS.noise];
  WS.mult = {}; WS.speed = {}; WS.noise = {}; CROWD_OFF = true;   // plain prices: no news, and no crowd (v0.07)
  PROFIT_OFF = true;                                              // v0.11: and none of it counts as this minute's profit
  for (let i = 0; i < stepN; i++) {
    stepProduction(dt, OFFLINE_RATE); stepUpkeep(dt, OFFLINE_RATE); payInterest(dt); icInterest(dt); payRent(dt);   // v0.17: rent in full
    for (const p of PIDS) { const M = S.market[p], k = Math.exp(-dt * Math.LN2 / 120); M.sat *= k; M.bp *= k; }
    sellSurplus();
  }
  [WS.mult, WS.speed, WS.noise] = keep; CROWD_OFF = false;
  const rentSec = Math.min(gone, RENT_MAX); payRent(rentSec - sec);   // and it goes on after the factories stop
  PROFIT_OFF = false; S._iv = null;   // v0.31: what came in while away isn't this minute's either
  const rent = rentPerMin() / 60 * rentSec;
  return { sec: rent > 0 ? rentSec : sec, earned: S.cash - cash0, rent };
}
function groupCatchUp(sec) {
  const gone = sec; sec = Math.min(sec, offlineCap()); if (!(sec >= 30)) return null;
  const cos = allCos(), cash0 = cos.map(c => c.cash), stepN = Math.ceil(sec / 5), dt = sec / stepN, keep = [WS.mult, WS.speed, WS.noise];
  WS.mult = {}; WS.speed = {}; WS.noise = {}; CROWD_OFF = true; PROFIT_OFF = true;
  try {
    for (let i = 0; i < stepN; i++) {
      for (const c of cos) withCo(c, () => { stepProduction(dt, OFFLINE_RATE); stepUpkeep(dt, OFFLINE_RATE); payInterest(dt); icInterest(dt); payRent(dt); for (const p of PIDS) { const M = S.market[p], k = Math.exp(-dt * Math.LN2 / 120); M.sat *= k; M.bp *= k; } sellSurplus(); });
      lineStep(dt);
    }
  } finally { [WS.mult, WS.speed, WS.noise] = keep; CROWD_OFF = false; }
  const rentSec = Math.min(gone, RENT_MAX); let rent = 0;
  for (const c of cos) withCo(c, () => { payRent(rentSec - sec); rent += rentPerMin() / 60 * rentSec; S._iv = null; });
  PROFIT_OFF = false;
  return { sec: rent > 0 ? rentSec : sec, earned: cos.reduce((a, c, i) => a + c.cash - cash0[i], 0), rent, cos: cos.length > 1 ? cos.length : undefined };
}
function awayText(r) { const m = r.sec / 60; return `${r.overtime ? 'Overtime! ' : ''}While you were away (${m < 120 ? Math.round(m) + ' min' : Math.round(m / 6) / 10 + ' h'}): ${r.earned >= 0 ? '+' : ''}${money(r.earned, false)}${r.cos ? ` from ${r.cos} companies` : ''}${r.rent > 0 ? `, ${money(r.rent, false)} of it rent` : ''}`; }

/* ---------------------------------------------------------------- save / load */
// the save holds the company only: the shared world (S.assets, S.house, S.rivals) is worked out, never stored
// v0.19: your first company is the save, as it always was; the others and your own money are in its grp, if there's one at all
function plainCo(c) { const { assets, house, rivals, grp: g, ...own } = c; return own; }
function serialize() {
  const R = mainCo(); R.savedAt = nowMs(); const o = plainCo(R);
  if (NET.token) { o.netTab = NET.tab; o.netBase = NET.base; o.netAcct = (NET.name || '').toLowerCase(); } else { delete o.netTab; delete o.netBase; delete o.netAcct; }   // (v0.48: and whose)   // v0.34: which copy wrote it, built on which server save
  if (R.grp) o.grp = { ...R.grp, active: Math.max(0, allCos().indexOf(S)), cos: R.grp.cos.map(plainCo) };
  return JSON.stringify(o);
}
function saveLocal() {
  if (!S || NET.clash) return false;
  try {
    const id = saveId(mainCo());
    if (LOCAL_ID !== id) { const old = localStorage.getItem(SAVE_KEY); if (old) { let oid = ''; try { oid = saveId(JSON.parse(old)); } catch (e) {} if (oid !== id) bakLocalPush(old, 'new'); } LOCAL_ID = id; }   // v0.48: another company's save is about to go
    localStorage.setItem(SAVE_KEY, serialize()); return true;
  } catch (e) { return false; }
}
/* v0.48: earlier saves in this browser (the owner: players "accidentally overriding save files"). Before this browser's save is
   replaced by a different company (a new one, the other one of two, a save code, Start over, an earlier save, the newer copy
   from another device), it's kept here: the BAK_LOCAL newest. The server keeps its own (GET /api/backups). Title page "saves". */
const BAK_KEY = SAVE_KEY + '_bak', BAK_LOCAL = 5;
let LOCAL_ID;   // which company this browser's save is (saveId), once known
function saveId(o) { return o ? `${o.company}|${o.start}|${o.born || ''}` : ''; }
function bakLocalList() { try { const a = JSON.parse(localStorage.getItem(BAK_KEY) || '[]'); return Array.isArray(a) ? a.filter(b => b && typeof b.save === 'string') : []; } catch (e) { return []; } }
function bakLocalPush(str, why) {
  let o; try { o = JSON.parse(str); } catch (e) { return; } if (!o || !o.company) return;
  const a = bakLocalList(); if (a[0] && a[0].save === str) return;
  a.unshift({ t: o.savedAt || Date.now(), company: o.company, level: o.level || 1, cos: 1 + ((o.grp && o.grp.cos && o.grp.cos.length) || 0), cash: o.cash || 0, why, acct: o.netAcct || null, save: str });
  while (a.length > BAK_LOCAL) a.pop();
  for (;;) { try { localStorage.setItem(BAK_KEY, JSON.stringify(a)); return; } catch (e) { if (a.length <= 1) return; a.pop(); } }   // full: keep fewer
}
function bakLocalDrop(acct) { try { localStorage.setItem(BAK_KEY, JSON.stringify(bakLocalList().filter(b => b.acct !== acct))); } catch (e) {} }   // sold a company: no getting it back
function bakLocalNow(why) { try { const cur = localStorage.getItem(SAVE_KEY); if (cur) bakLocalPush(cur, why); } catch (e) {} }
function loadLocal() { try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function adopt(obj) {
  ROOT = obj;
  if (!Array.isArray(ROOT.cardGrants)) ROOT.cardGrants = [];   // v0.52: Trading Cards power-ups this save has had (63_cards.js)
  ROOT.rush = Math.max(0, Math.min(4 * 3600, +ROOT.rush || 0)); ROOT.overtime = ROOT.overtime ? 1 : 0;
  if (ROOT.grp) { ROOT.grp.cos = (Array.isArray(ROOT.grp.cos) ? ROOT.grp.cos : []).filter(c => c && Array.isArray(c.lots) && c.company).slice(0, GRP_MAX - 1); ROOT.grp.wallet = Math.max(0, +ROOT.grp.wallet || 0); }
  adoptSubs([ROOT, ...(ROOT.grp ? ROOT.grp.cos : [])]);
  for (const c of [ROOT, ...(ROOT.grp ? ROOT.grp.cos : [])]) { S = c; adoptCo(); }
  S = ROOT; S = allCos()[ROOT.grp ? ROOT.grp.active | 0 : 0] || ROOT;
  if (ROOT.grp) walletSweep();   // v0.37: the wallet goes into your home company
  if (!WS.ready) WT = worldNow();
  attachWorld(); prefillGoodsHist();
}
function adoptCo() {   // bring one company (S) up to date
  for (const p of PIDS) if (!S.market[p]) S.market[p] = { sat: 0, bp: 0, hist: [] };
  if (!S.props) S.props = PLOTS.map(() => ({ own: false, reno: 1, paid: 0 }));
  while (S.props.length < PLOTS.length) S.props.push({ own: false, reno: 1, paid: 0 });
  if (typeof S.tut !== 'number') S.tut = countBuildings(S) > 0 ? TUT_DONE : 0;   // v0.03: players from older saves skip the tutorial
  if (S.settings === undefined) S.settings = null;                                // v0.03: sound settings (filled in by the page)
  while (S.lots.length < LOTS) S.lots.push(null);                                 // v0.04: 12 Gold Hill lots
  if (!(S.v >= 2)) {
    // v0.04 put two Gold Hill goals (13, 14) before "top 5" and "richest". Saves that were past goal 12 go to the
    // Gold Hill goals first; any that had already won "top 5" or "richest" can earn those rewards once more later.
    S.goal = Math.min(S.goal, 13);
  }
  if (!Array.isArray(S.gdone)) {   // v0.31: goals by id. Before, the first S.goal goals (in their old order) were done
    S.gdone = GOAL_OLD_IDS.slice(0, Math.max(0, Math.min(+S.goal || 0, GOAL_OLD_IDS.length)));
    S.goal = S.gdone.length;
  }
  if (!(S.v >= 3)) {
    // v0.05: the market moved to the shared world. Drop the old private one (prices, charts, events, rivals) and old news.
    for (const k of ['assets', 'house', 'rivals', 'events', 'nextEvent', 'regime', 'mVar', 'cryptoMode', 'cryptoT', 'stockAcc', 'histAcc10', 'histAcc60', 'sect', 'idxDiv']) delete S[k];
    for (const p of PIDS) delete S.market[p].n;
    S.news = [];
  }
  if (S.divAcc == null) S.divAcc = 0;
  if (S.pub === undefined) S.pub = null;            // v0.08
  if (!S.pubHold) S.pubHold = {};
  if (S.mgr && S.mgr.star == null) {   // v0.29: managers have stars. One working before (on Grow it or Send profit home) stays, as a ★★ Manager, free
    S.mgr.star = S.mgr.order === 'grow' || S.mgr.order === 'home' ? 2 : 0;
    if (!MGR_ORDERS[S.mgr.order]) S.mgr.order = 'grow'; S.mgr.paid = 0; delete S.mgr.tr; delete S.mgr.a;   // (paid was its 10% cut)
  }
  S.v = SAVE_V;
}
function encodeSave() { return btoa(unescape(encodeURIComponent(serialize()))); }
function decodeSave(str) { const o = JSON.parse(decodeURIComponent(escape(atob(str.trim())))); if (!o || !o.lots || !o.company) throw new Error('bad'); return o; }

/* ---------------------------------------------------------------- real estate (the housing index comes from the shared world) */
function propBase(k) { return PROPS[PLOTS[k].t].price; }
function propValue(k) { const p = S.props[k]; return propBase(k) * S.house.i * (1 + RENO_VALUE * (p.reno - 1)); }
function propRent(k) { const p = S.props[k], P = PROPS[PLOTS[k].t]; return P.price * P.yld * (1 + RENO_RENT * (p.reno - 1)) * specRent() * lmRent(); }   // per minute
function propertyValue() { let v = 0; if (!S.props) return 0; for (let k = 0; k < S.props.length; k++) if (S.props[k].own) v += propValue(k); return v; }
function rentPerMin() { let r = 0; if (!S.props) return 0; for (let k = 0; k < S.props.length; k++) if (S.props[k].own) r += propRent(k); return r; }
function payRent(dt, rate = 1) { const r = rentPerMin() / 60 * dt * rate; if (r > 0) { S.cash += r; addProfit(r); } }
function propBuyPrice(k) { return propValue(k) * (1 + PROP_BUY_FEE); }
function propSellPrice(k) { return propValue(k) * (1 - PROP_SELL_FEE); }
function renoCost(k) { return propBase(k) * RENO_COST * S.props[k].reno; }
function canBuyProp(k) {
  const p = S.props[k], P = PROPS[PLOTS[k].t];
  if (p.own) return 'You own it';
  if (P.lvl > S.level) return `Needs Level ${P.lvl} (${LEVELS[P.lvl].name})`;
  if (S.cash < propBuyPrice(k)) return 'Not enough cash';
  return '';
}
function buyProp(k) { const e = canBuyProp(k); if (e) return e; const c = propBuyPrice(k); S.cash -= c; Object.assign(S.props[k], { own: true, paid: c }); pushNews(`${S.company} buys the ${PROPS[PLOTS[k].t].name.toLowerCase()} ${PLOT_WHERE(k)}.`, 'you'); return ''; }
function sellProp(k) { const p = S.props[k]; if (!p.own) return 'You don’t own it'; S.cash += propSellPrice(k); Object.assign(p, { own: false, reno: 1, paid: 0 }); return ''; }
function renovate(k) { const p = S.props[k]; if (!p.own) return 'Buy it first'; if (p.reno >= PROP_MAX_RENO) return 'Fully renovated'; const c = renoCost(k); if (S.cash < c) return 'Not enough cash'; S.cash -= c; p.paid += c; p.reno++; return ''; }

