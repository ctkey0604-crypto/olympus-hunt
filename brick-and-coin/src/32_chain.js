'use strict';
/* ============================================================================
   CHAINS (v0.21): making things together.
   - Bulk: from Level 3 up, what a building makes for your OWN factories comes out in bulk (BULK, by how deep the good is,
     growing with the company's level), so one Lumber Camp can feed a row of sawmills. It goes into the company's feed
     (S.feed): a store only your factories and supply lines draw from. It can't be sold, so the market and the early game are
     as they were. A building's cycle splits: the part that fills the feed runs in bulk, the rest is sold as before.
   - Supply lines: one of your companies sends a good to another (ROOT.grp.lines), free, into its feed. Only between
     companies with the same owners (free), or (v0.47) with different owners, where the receiver pays market price, so no value slips past
     shareholders. Each line shows what's moving and what's short.
   - Quality: a good made from your own goods all the way down (in this company or sent by a line) sells for more, up to
     QUAL_BONUS for its level, with a star rating. Only what your buildings made gets it: bought goods resell at the price.
   - Specialities: each company picks one from Level 3 (SPECS): a branch it runs faster, cheaper materials, or higher rent.
   ========================================================================== */
const BULK = [30, 20, 10, 5, 1];               // by tier: raw, Level 1, 2, 3, 4 goods
const BULK_LEVEL = [0, 0, 0, .5, 1];           // how much of it a company gets, by its level (full from Level 4)
const FEED_MIN = 2;                            // minutes of use the feed tries to hold
const QUAL_BONUS = [0, 0, .1, .25, .55];       // the most a good sells over the price, by tier
const LINE_MAX = 12, LINE_EVERY = 1;           // the most supply lines, and how often they move goods (seconds)
const SPECS = {
  wood:  { name: 'Wood',     icon: 'wood',  about: 'Wood goods are made 25% faster' },
  food:  { name: 'Food',     icon: 'wheat', about: 'Food goods are made 25% faster' },
  metal: { name: 'Metal',    icon: 'ore',   about: 'Metal goods are made 25% faster' },
  trade: { name: 'Trade',    icon: 'coin',  about: 'Factories buy materials at 5% over the price (not 15%)' },
  property: { name: 'Property', icon: 'house', about: 'Rent from its property is 30% higher' },
};
const SPEC_SPEED = 1.25, SPEC_MARKUP = 1.05, SPEC_RENT = 1.3, SPEC_LEVEL = 3, SPEC_CHANGE = .05;   // a change after the first: 5% of what the company's worth

function bulkMult(p, c = S) { const k = BULK_LEVEL[Math.min(c.level, BULK_LEVEL.length - 1)]; return 1 + (BULK[tierOf(p)] - 1) * k * lmBulk(); }   // v0.23: the Railway and the Grand Station
function factoryMarkup(c = S) { const m = c.spec === 'trade' ? SPEC_MARKUP : FACTORY_MARKUP, k = shopLv(c, 'supply'); return k ? Math.min(m, 1 + SHOP.supply.lv[k - 1]) : m; }   // v0.35: the Business shop's bulk buyer
function specSpeed(p, c = S) { return c.spec && c.spec === PRODUCTS[p].branch ? SPEC_SPEED : 1; }
function specRent(c = S) { return c.spec === 'property' ? SPEC_RENT : 1; }
function canSpec(c, k) {
  if (!SPECS[k] && k !== '') return 'Pick one';
  if (c.level < SPEC_LEVEL) return `Specialities open at Level ${SPEC_LEVEL}`;
  if ((c.spec || '') === k) return 'It has that already';
  if (c.specSet && c.cash < specCost(c)) return `${c.company} needs ${money(specCost(c), false)}`;
  return '';
}
function specCost(c) { return c.specSet ? Math.round(withCo(c, townValue) * SPEC_CHANGE / 1000) * 1000 : 0; }
function setSpec(c, k) { const e = canSpec(c, k); if (e) return e; c.cash -= specCost(c); c.spec = k || null; c.specSet = 1; if (c === S) STEADY_MEMO = null; return ''; }

/* ---------- what a company's factories use, a minute (cached each second) ---------- */
const USE_C = new WeakMap(), QUAL_C = new WeakMap();
function useRates(c = S) {
  const key = Math.floor(c.t || 0), m = USE_C.get(c); if (m && m.k === key && m.n === c.lots) return m.v;
  const u = {}, f = coFlows(c); for (const q in f.used) u[q] = f.used[q] * 60;
  USE_C.set(c, { k: key, n: c.lots, v: u }); return u;
}
// how much of a good the feed should hold: two minutes of what your own factories use (once it runs in bulk) and of what
// your supply lines carry away
function feedWant(p, c = S) { return FEED_MIN * ((bulkMult(p, c) > 1 ? useRates(c)[p] || 0 : 0) + lineOutRate(p, c)); }
function feedOf(p, c = S) { return (c.feed && c.feed[p]) || 0; }
function feedAdd(p, q, c = S) { if (!(q > 0)) return; if (!c.feed) c.feed = {}; c.feed[p] = (c.feed[p] || 0) + q; }
// take up to q of a good for a factory: from the feed first, then storage. Returns what it got.
function takeInput(p, q) {
  const f = Math.min(feedOf(p), q); if (f > 0) { S.feed[p] -= f; if (S.feed[p] <= 1e-9) delete S.feed[p]; }
  const r = q - f; if (r > 0) { S.inv[p] -= r; if (S.inv[p] <= 1e-9) delete S.inv[p]; qinvFit(p); }
  return q;
}
function hasInput(p) { return (S.inv[p] || 0) + feedOf(p); }
// a finished batch: how much of it goes to the feed (in bulk), and what's left of it to store or sell as before
function bulkSplit(p, out) {
  const B = bulkMult(p), want = feedWant(p) - feedOf(p); if (!(want > 0)) return out;
  const f = Math.min(out * B, want); feedAdd(p, f); return out * (1 - f / (out * B));
}

/* ---------- quality ---------- */
// own-made units in storage (only they fetch the quality price)
function qinvFit(p, c = S) { if (c.qinv && c.qinv[p] > (c.inv[p] || 0)) { c.qinv[p] = c.inv[p] || 0; if (!c.qinv[p]) delete c.qinv[p]; } }
function qinvAdd(p, q) { if (!(q > 0)) return; if (!S.qinv) S.qinv = {}; S.qinv[p] = (S.qinv[p] || 0) + q; qinvFit(p); }
// 0..1: how much of a good's making, all the way down, is your own (this company's buildings, or your supply lines). made and
// used are units a second (from coFlows), so the long-run model can ask it about lots that aren't built yet.
function lineInRate(p, c = S) { let r = 0; for (const L of linesInto(c, p)) r += Math.max(0, L.rate || 0); return r; }
function qualCalc(p, c, made, used, memo) {
  if (PRODUCTS[p].raw) return 1; if (memo[p] != null) return memo[p]; memo[p] = 0;   // (recipes only point down: the 0 just guards)
  const P = PRODUCTS[p]; let w = 0, v = 0;
  for (const r in P.rec) {
    const wr = P.rec[r] * PRODUCTS[r].base, need = used[r] || 0, cap = (made[r] || 0) * bulkMult(r, c);
    let lin = 0, lq = 0; for (const L of linesInto(c, r)) { const A = coById(L.a), m = Math.max(0, L.rate || 0); lin += m; lq += m * (A ? quality(r, A) : 0); }
    const own = Math.min(cap, need), from = Math.min(lin, Math.max(0, need - own)), cov = need > 0 ? (own + from) / need : 0;
    const qr = own + from > 0 ? (own * qualCalc(r, c, made, used, memo) + (lin > 0 ? from * lq / lin : 0)) / (own + from) : 0;
    w += wr; v += wr * cov * qr;
  }
  return (memo[p] = w > 0 ? clamp(v / w, 0, 1) : 0);
}
function quality(p, c = S) {
  if (PRODUCTS[p].raw) return 1;
  const key = Math.floor(c.t || 0); let m = QUAL_C.get(c); if (!m || m.k !== key || m.n !== c.lots) { const f = coFlows(c); m = { k: key, n: c.lots, f, memo: {} }; QUAL_C.set(c, m); }
  return qualCalc(p, c, m.f.made, m.f.used, m.memo);
}
function qualBonus(p, c = S) { return QUAL_BONUS[tierOf(p)] * quality(p, c) * lmQual(); }   // v0.23: the Opera House
function stars(p, c = S) { return PRODUCTS[p].raw || !QUAL_BONUS[tierOf(p)] ? -1 : Math.round(quality(p, c) * 5); }
function starTxt(p, c = S) { const n = stars(p, c); return n < 0 ? '' : '★'.repeat(n) + '☆'.repeat(5 - n); }

/* ---------- supply lines ---------- */
function coId(c) { if (!c.cid) c.cid = 'c' + Math.floor(nowMs()).toString(36) + Math.floor(Math.random() * 1296).toString(36); return c.cid; }
function coById(id) { return allCos().find(c => c.cid === id) || null; }
function lines() { return (ROOT && ROOT.grp && ROOT.grp.lines) || []; }
function famOf(c) { return c.pub ? c : parentOf(c) || null; }   // who owns it: you (null), or a public company and its shareholders
function lineOk(L) { const A = coById(L.a), B = coById(L.b); return !!A && !!B && A !== B; }   // v0.47: any two of your companies (it was: the same owners only)
// v0.47: a line between companies with different owners (each public one, with what it owns, is its own owner) is a sale: the
// receiving company pays the sending one the market price, so neither one's shareholders give the other anything
function lineSold(L) { const A = coById(L.a), B = coById(L.b); return !!A && !!B && famOf(A) !== famOf(B); }
function linesInto(c, p) { return lines().filter(L => L.b === c.cid && L.p === p && lineOk(L)); }
function lineOutRate(p, c = S) {   // units a minute your lines from this company carry away of a good (what the other end uses)
  if (!c.cid) return 0; let r = 0;
  for (const L of lines()) if (L.a === c.cid && L.p === p && lineOk(L)) { const B = coById(L.b); r += B ? (useRates(B)[p] || 0) / Math.max(1, linesInto(B, p).length) : 0; }
  return r;
}
function canLine(a, b, p) {
  if (!a || !b) return 'Pick both companies';
  if (a === b) return 'Pick two different companies';
  if (!PRODUCTS[p]) return 'Pick what it carries';
  if (lines().length >= LINE_MAX) return `${LINE_MAX} lines at most`;
  if (lines().some(L => L.a === a.cid && L.b === b.cid && L.p === p)) return 'That line runs already';
  if (lines().some(L => L.a === b.cid && L.b === a.cid && L.p === p)) return 'A line runs the other way';
  return '';
}
function addLine(a, b, p) { const e = canLine(a, b, p); if (e) return e; const G = grp(); if (!G.lines) G.lines = []; G.lines.push({ a: coId(a), b: coId(b), p, rate: 0, short: 0 }); return ''; }
function dropLine(k) { const G = grp(); if (!G.lines || !G.lines[k]) return 'No such line'; G.lines.splice(k, 1); return ''; }
// each second: every line moves what the other end needs (two minutes of its use, less what it has) out of what this end has
// to spare (its feed, then what's in storage beyond its own two minutes)
let LINE_T = 0;
function lineStep(dt) {
  LINE_T += dt; if (LINE_T < LINE_EVERY) return; const T = LINE_T; LINE_T = 0;
  const k = 1 - Math.exp(-T / 30);   // what's moving and what's short, averaged over about half a minute
  for (const L of lines()) {
    if (!lineOk(L)) { L.rate = L.short = 0; continue; }
    const A = coById(L.a), B = coById(L.b), p = L.p, use = (useRates(B)[p] || 0) / Math.max(1, linesInto(B, p).length);
    const want = Math.max(0, FEED_MIN * use - feedOf(p, B));
    const keepA = FEED_MIN * (useRates(A)[p] || 0), spare = feedOf(p, A) + Math.max(0, (A.inv[p] || 0) - keepA);
    let q = Math.min(want, spare), px = 0;
    if (q > 0 && famOf(A) !== famOf(B)) { px = withCo(A, () => price(p)); q = Math.min(q, Math.max(0, B.cash) / Math.max(1e-9, px)); }   // v0.47: B buys it from A, as far as its cash goes
    if (q > 0) {
      const f = Math.min(feedOf(p, A), q); if (f > 0) { A.feed[p] -= f; if (A.feed[p] <= 1e-9) delete A.feed[p]; }
      const r = q - f; if (r > 0) { A.inv[p] -= r; if (A.inv[p] <= 1e-9) delete A.inv[p]; qinvFit(p, A); }
      feedAdd(p, q, B);
      if (px > 0) { const pay = q * px; B.cash -= pay; A.cash += pay; if (!PROFIT_OFF) { if (B.prof) B.prof[B.profI] -= pay; if (A.prof) A.prof[A.profI] += pay; } A.stats.sales = (A.stats.sales || 0) + pay; L.paid = (L.paid || 0) + pay; }
    }
    L.rate = (L.rate || 0) + (q / T - (L.rate || 0)) * k;                                   // units a second
    L.short = Math.max(0, use / 60 - L.rate) * (feedOf(p, B) < use * .5 ? 1 : 0);             // what the other end still lacks (only while its feed runs low)
  }
}

/* ---------- the long-run model's view of a company: what reaches the market ---------- */
// units a second each good goes to the market (+ sold, − bought), once the feed (in bulk) and the supply lines have taken theirs
function marketFlows(c = S, lots = c.lots) {
  const { made, used } = coFlows(c, lots), net = {};
  for (const q of new Set([...Object.keys(made), ...Object.keys(used)])) {
    const m = made[q] || 0, u = used[q] || 0, B = bulkMult(q, c), lo = lineOutRate(q, c) / 60, li = lineInRate(q, c);
    const own = Math.max(0, u - li), R = (B > 1 ? own : 0) + lo, served = Math.min(R, m * B), rest = m > 0 ? m * (1 - served / (m * B)) : 0;
    net[q] = rest - (own - (B > 1 ? Math.min(own, served) : 0));
  }
  return { net, made, used };
}
