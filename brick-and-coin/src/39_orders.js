'use strict';
/* ============================================================================
   ORDERS AND MASTERY (v0.22): something to do, forever.
   - Orders: from Level 2, customers ask for so many of something by a time, for well over the price, and for reputation.
     They're yours, not one company's (ROOT.orders). v0.27: take one and your companies send it what they make, every
     second, until it's filled (each is paid for what it sends, as it goes). Only goods your own buildings made count, so
     an order can't be filled by buying. Each order says how fast you make what it wants, and about how long it will take. Reputation brings bigger customers with bigger orders
     for more kinds of goods (late ones need several towns), up to six at a time.
   - Mastery: from Level 3, every good your companies make teaches you to make it better: each mastery level makes its
     buildings MAST_STEP faster, everywhere. Each level takes twice the making of the one before, with no top.
   ========================================================================== */
const ORD_LEVEL = 2, ORD_EVERY = 150, ORD_LIFE = [25, 50];   // the level they start at, seconds between new ones, minutes they last
const REP_TIERS = [
  { rep: 0,   name: 'Local shops',    slots: 3, size: 1,   items: [1, 1], mult: [1.3, 1.6] },
  { rep: 12,  name: 'Town stores',    slots: 4, size: 1.6, items: [1, 2], mult: [1.35, 1.7] },
  { rep: 40,  name: 'City buyers',    slots: 5, size: 2.5, items: [2, 3], mult: [1.4, 1.85] },
  { rep: 120, name: 'Export houses',  slots: 6, size: 4,   items: [2, 4], mult: [1.5, 2] },
  { rep: 300, name: 'Royal warrants', slots: 6, size: 7,   items: [3, 4], mult: [1.6, 2.2] },
];
const ORD_WHO = ['Millbrook Grocers', 'The Corner Shop', 'Hartley’s Store', 'Penny Market', 'Bramble & Sons', 'Riverside Hotel', 'Station Café',
  'Ironbridge Works', 'Northgate School', 'The Grand Hotel', 'City Furnishers', 'Harbour Traders', 'Royal Household', 'Eastport Exports',
  'Summit Department Store', 'Lakeside Railway', 'Copperfield & Co.', 'Old Mill Bakery', 'Westwood Builders', 'Pemberton’s'];
const MAST_STEP = .02, MAST_LEVEL = 3, MAST_HOUR = 60;   // +2% a level; counted from Level 3; level 1 takes an hour of one building level's making

/* ---------- mastery (ROOT.mast: building-level minutes made of each good, all your companies together) ---------- */
function mastMade(p) { const R = mainCo(); return (R && R.mast && R.mast[p]) || 0; }
function mastLevel(p) { return Math.floor(Math.log2(1 + mastMade(p) / MAST_HOUR)); }
function mastNext(p) { return MAST_HOUR * (Math.pow(2, mastLevel(p) + 1) - 1); }   // building-level minutes for the next level
function mastSpeed(p) { return 1 + MAST_STEP * mastLevel(p) * mastBoost(); }
function mastNote(p, out) { if (S.level < MAST_LEVEL) return; const R = mainCo(); if (!R) return; if (!R.mast) R.mast = {}; R.mast[p] = (R.mast[p] || 0) + out / unitsPerMin(p) * mastRate(); }

/* ---------- orders ---------- */
function ordersOf() { const R = mainCo(); if (!R.orders) R.orders = { list: [], rep: 0, next: 0, done: 0, n: 0 }; return R.orders; }
function repTier(rep = ordersOf().rep) { let t = 0; for (let i = 0; i < REP_TIERS.length; i++) if (rep >= REP_TIERS[i].rep) t = i; return t; }
function ordersOpen() { return topLevel() >= ORD_LEVEL; }
function ordSlots() { return REP_TIERS[repTier()].slots + ordExtraSlots(); }
// what your companies make a minute of each good (their regular output, all of them)
function groupMade() { const m = {}; for (const c of allCos()) { const f = coFlows(c); for (const q in f.made) m[q] = (m[q] || 0) + f.made[q] * 60; } return m; }
function ordRand(o, k) { const x = Math.sin((o + 1) * 9301 + k * 49297) * 233280; return x - Math.floor(x); }   // steady for one order
function newOrder() {
  const O = ordersOf(), T = REP_TIERS[repTier()], id = ++O.n, r = k => ordRand(id + Math.floor(WT), k);
  const made = groupMade(), can = new Set(), mk = new Set(); for (const c of allCos()) { for (const p in c.unlocked) if (c.unlocked[p] && PRODUCTS[p]) can.add(p); for (const p of activeProducts(c)) mk.add(p); }
  // v0.24: only what your companies make (an order for something none of them builds was a dead end)
  const src = mk.size >= 2 ? mk : can; let pool = [...src].filter(p => !PRODUCTS[p].raw || src.size < 4); if (!pool.length) pool = [...src]; if (!pool.length) return null;
  const want = Math.min(pool.length, T.items[0] + Math.floor(r(1) * (T.items[1] - T.items[0] + 1)));
  const w = p => Math.pow(1 + PRODUCTS[p].ring, 1.5), items = {};
  for (let k = 0; k < want; k++) {
    const left = pool.filter(p => !items[p]); if (!left.length) break;
    let tot = 0; for (const p of left) tot += w(p); let x = r(10 + k) * tot, pick = left[0]; for (const p of left) { x -= w(p); if (x <= 0) { pick = p; break; } }
    const rate = Math.max(unitsPerMin(pick), made[pick] || 0), mins = (3 + r(20 + k) * 5) * T.size * ordSize() / Math.sqrt(want);
    items[pick] = Math.max(5, nice(rate * mins));
  }
  const mult = T.mult[0] + r(3) * (T.mult[1] - T.mult[0]) + ordMultUp(); let worth = 0; for (const p in items) worth += items[p] * PRODUCTS[p].base;
  const n = Object.keys(items).length, life = (ORD_LIFE[0] + r(4) * (ORD_LIFE[1] - ORD_LIFE[0])) * Math.sqrt(n) * 60;
  return { id, who: ORD_WHO[Math.floor(r(5) * ORD_WHO.length)], items, got: {}, pay: Math.round(worth * mult), mult: +mult.toFixed(2), rep: n * (1 + repTier()), due: WT + life, life, took: false };
}
function nice(x) { if (x < 20) return Math.round(x); const m = Math.pow(10, Math.floor(Math.log10(x)) - 1); return Math.round(x / m / 5) * 5 * m; }
function ordLeft(o, p) { return Math.max(0, o.items[p] - (o.got[p] || 0)); }
function ordUnits(o) { let n = 0; for (const p in o.items) n += o.items[p]; return n; }
function ordPayUnit(o, p) { return o.pay * (o.items[p] * PRODUCTS[p].base) / Object.keys(o.items).reduce((a, q) => a + o.items[q] * PRODUCTS[q].base, 0) / o.items[p]; }
// what the taken orders still need of a good: your companies keep that much in storage instead of selling it
function ordHold(p) { if (!S || !mainCo() || !mainCo().orders) return 0; let n = 0; for (const o of ordersOf().list) if (o.took && o.items[p]) n += ordLeft(o, p); return n; }
// own-made units of a good in a company's storage (what an order can take)
function ownStock(c, p) { return Math.min((c.qinv && c.qinv[p]) || 0, c.inv[p] || 0); }
function ordHave(o, p) { let n = 0; for (const c of allCos()) n += ownStock(c, p); return n; }
function takeOrder(id) { const o = ordersOf().list.find(x => x.id === id); if (!o) return 'That order is gone'; if (o.took) return 'You’ve taken it'; if (ordersOf().list.filter(x => x.took).length >= 3 + Math.floor(repTier() / 2)) return 'You have as many orders on as you can hold'; o.took = true; return ''; }
function dropOrder(id) { const O = ordersOf(), o = O.list.find(x => x.id === id); if (!o) return 'That order is gone'; if (o.took && Object.keys(o.got).length) O.rep = Math.max(0, O.rep - 1); O.list = O.list.filter(x => x !== o); return ''; }
// deliver what your companies have of it (the company you're in first); each company is paid for its own goods
function deliver(id, auto) {   // auto (v0.27): from ordersTick, every second, for a taken order
  const O = ordersOf(), o = O.list.find(x => x.id === id); if (!o) return { err: 'That order is gone' };
  let sent = 0, paid = 0; const cos = [S, ...allCos().filter(c => c !== S)];
  for (const p in o.items) {
    for (const c of cos) {
      const q = Math.min(ordLeft(o, p), Math.floor(ownStock(c, p))); if (q <= 0) continue;
      const v = q * ordPayUnit(o, p);
      withCo(c, () => { S.inv[p] -= q; if (S.inv[p] <= 1e-9) delete S.inv[p]; S.qinv[p] -= q; qinvFit(p); S.cash += v; S.stats.sales += v; addProfit(v); });
      o.got[p] = (o.got[p] || 0) + q; sent += q; paid += v;
    }
  }
  if (!sent) return auto ? { err: '', sent: 0 } : { err: 'None of it is in your storage yet (only goods your own buildings made count)' };
  const done = Object.keys(o.items).every(p => ordLeft(o, p) <= 0);
  if (done) { O.rep += o.rep; O.done++; O.list = O.list.filter(x => x !== o); pushNews(`${mainCo().company} delivers a big order to ${o.who}.`, 'you'); }
  return { err: '', sent, paid, done, rep: done ? o.rep : 0 };
}
// each second: orders that ran out of time go (a taken one costs a little reputation), and new ones come in
function ordersTick() {
  if (!ordersOpen()) return; const O = ordersOf();
  for (const o of O.list.slice()) if (o.took && WT <= o.due) {   // v0.27: taken orders fill themselves as your companies make the goods
    const r = deliver(o.id, true);
    if (r.done && LOG.onToast) LOG.onToast(`Order for ${o.who} delivered: ${money(o.pay, false)} in all, +${o.rep} reputation`, 'big', 'deliver');
  }
  for (const o of O.list.slice()) if (WT > o.due) { if (o.took) O.rep = Math.max(0, O.rep - 2); O.list = O.list.filter(x => x !== o); if (o.took && LOG.onToast) LOG.onToast(`${o.who}’s order ran out of time`, 'bad', 'error'); }
  if (O.list.length < ordSlots() && WT >= (O.next || 0)) { const o = newOrder(); if (o) { O.list.push(o); O.fresh = (O.fresh || 0) + 1; } O.next = WT + ORD_EVERY * (.6 + .8 * ordRand(O.n, 7)) / (O.list.length < 2 ? 3 : 1); }
}

// v0.52: New orders (a Trading Cards power-up): every empty slot on the board fills now. How many came (0: the board is full or not open yet).
function ordersFillNow() {
  if (!ordersOpen()) return 0; const O = ordersOf(); let n = 0;
  while (O.list.length < ordSlots()) { const o = newOrder(); if (!o) break; O.list.push(o); O.fresh = (O.fresh || 0) + 1; n++; }
  if (n) O.next = WT + ORD_EVERY;
  return n;
}

/* ---------- how long an order will take (v0.27) ---------- */
let ORD_RATE = null;
function ordRate(p) {   // what all your companies make of a good, a minute (cached each second)
  const k = Math.floor(WT); if (!ORD_RATE || ORD_RATE.k !== k) ORD_RATE = { k, m: groupMade() };
  return ORD_RATE.m[p] || 0;
}
// minutes to fill what's left at today's rate, after what's already in storage (Infinity if something isn't made at all)
function ordEta(o) { let m = 0; for (const p in o.items) { const left = Math.max(0, ordLeft(o, p) - ordHave(o, p)); if (left <= 0) continue; const r = ordRate(p); m = Math.max(m, r > 0 ? left / r : Infinity); } return m; }
