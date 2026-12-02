'use strict';
/* ============================================================================
   PUBLIC COMPANIES (v0.08): going public, and owning part of other players'
   companies. The server (server/index.js) keeps the share register; cash stays
   in each game, like everything else about a company.
   - A share's price: the company's value plus 15 minutes of its steady profit (at
     most 25% more, v0.10), over all its shares (pubFair); moved by players buying and
     selling it (pubImpact: the square-root law, fading over half an hour), by the
     market's mood (pubMood: the Millbrook 10 over 4 hours) and by the company's own
     wander (pubWander). The last two come from the shared world, so every player
     sees the same price.
   - Going public issues new shares: the cash goes into the company, and the owner's
     part of it shrinks to match. The owner's net worth is their part of the company
     (netWorth = companyValue × ownFrac); areas of town open with the whole company.
   - A public company pays part of its profit as dividends (30%, or what its owner sets: v0.18), split by who owns it. The
     outside shareholders' part leaves the company; players' part reaches them
     through the server (pubTake), even while they're away.
   ========================================================================== */
// a listing from the server: [ticker, company, owner, shares, owner's shares, value, profit/min, buying $, selling $, at, dividends paid, listed, players' shares, holders, owner online, profit trend (v0.11), dividend rate, what it was, when it changed, offer to players: price, shares left, until (v0.18)]
function pubParse(r) { return { ticker: r[0], co: r[1], owner: r[2], total: +r[3], own: +r[4], book: +r[5], profit: +r[6], fb: +r[7], fs: +r[8], ft: +r[9], paid: +r[10], listed: +r[11], held: +r[12], holders: +r[13], online: !!r[14], pres: presenceOf(r[23], r[24], r[14]), growth: r[15] != null ? +r[15] : 1,
  divr: r[16] != null ? +r[16] : PUB_DIV, divp: r[17] != null ? +r[17] : PUB_DIV, divt: +r[18] || 0, tp: +r[19] || 0, tn: +r[20] || 0, tt: +r[21] || 0, locked: !!r[22] }; }
function pubListing(t) { return NET.listings.find(L => L.ticker === t) || null; }
function ownFrac(c = S) { return c && c.pub && c.pub.total > 0 ? clamp(c.pub.own / c.pub.total, 0, 1) : 1; }
function tickerSeed(t) { let h = 7; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) >>> 0; return h; }
// what investors add for profit: 15 minutes of steady profit, scaled by its trend (v0.11), at most 25% of the company's value
// v0.18: and by the dividend investors believe in: 0.6x the minutes at none, 1x at 30% (what every company paid before), 1.67x at 80%
function pubPremium(book, profit, growth = 1, div = PUB_DIV) { return Math.min(PUB_PREM_CAP * Math.max(0, book), PUB_PREMIUM * Math.max(0, profit) * clamp(growth || 1, GROWTH_MIN, GROWTH_MAX) * (.6 + .4 * div / PUB_DIV)); }
// the dividend rate investors believe in moves to a new one over half a day
function divRate(L) { return L.divr != null ? L.divr : PUB_DIV; }
function divSeen(L) { const r = divRate(L), p = L.divp != null ? L.divp : r; return r + (p - r) * Math.pow(.5, Math.max(0, nowMs() - (L.divt || 0)) / DIV_HALF); }
function pubFair(L) { const b = Math.max(0, L.book); return Math.max(.01, (b + pubPremium(b, L.profit, L.growth, divSeen(L))) / L.total); }
// v0.18: how much of an offering investors take at a price (1 = what they think it's worth), and what selling most of it at once costs
function ipoTaken(m, growth) { return clamp((1.3 * (1 + .2 * (clamp(growth, GROWTH_MIN, GROWTH_MAX) - 1)) - m) / .4, 0, 1); }
function bigSale(f) { return 1 - .25 * clamp((f - .5) / .4, 0, 1); }
// players' trading pressure on a share and what's left of it now: it fades with a 30-minute half-life, faster the further it
// had pushed the price (v0.11: Millbrook's investors buy the dips and sell the spikes). The server works it out the same way.
function pubMove(L, fb, fs) { const D = PUB_DEPTH * pubFair(L) * L.total; return clamp(Math.sqrt((1 + fb / D) / (1 + fs / D)), PUB_MOVE[0], PUB_MOVE[1]); }
function pubKeep(L, now) { const s = Math.abs(Math.log(pubMove(L, L.fb, L.fs))) / Math.log(PUB_MOVE[1]); return Math.pow(.5, Math.max(0, now - L.ft) / 1000 / (PUB_HALF / (1 + PUB_REVERT * Math.min(1, s)))); }
function pubPressure(L) { const k = pubKeep(L, nowMs()); return [L.fb * k, L.fs * k]; }
function pubImpact(L) { const [fb, fs] = pubPressure(L); return pubMove(L, fb, fs); }
// v0.17: how many shares that many dollars buys. A trade pays the price it makes, a bit at a time, as the server's fill() does
function pubSharesFor(L, dollars) {
  let [fb, fs] = pubPressure(L), n = 0; const base = pubFair(L) * pubMood() * pubWander(L), dx = dollars / 40;
  for (let k = 0; k < 40; k++) { n += dx / (base * pubMove(L, fb + dx / 2, fs)); fb += dx; }
  return n;
}
function pubMood() { const A = WS.assets.MB10, a = A.h60 && A.h60.length ? A.h60[0] : 0; return a ? clamp(Math.pow(A.p / a, 1.2), .85, 1.18) : 1; }
function pubWander(L, t = WT) { return Math.exp(fbm(950 + tickerSeed(L.ticker) % 97, t, .02 / 60, OCT_ID)); }
/* v0.12: price charts for players' companies. The server keeps each listing's share price every 5 minutes for a day
   (before the market's mood and the company's own wander); the game adds those for each moment, as it does for today's. */
const PUBH = {};
function pubMoodAt(t) { const a = marketAt(t - 14400, WS.evs).p.MB10, b = marketAt(t, WS.evs).p.MB10; return a ? clamp(Math.pow(b / a, 1.2), .85, 1.18) : 1; }
async function pubHistLoad(tk) {
  const H = PUBH[tk] || (PUBH[tk] = { at: 0, raw: [], busy: false });
  if (!NET_API || H.busy || Date.now() - H.at < 60e3) return;
  H.busy = true;
  try { const d = await (await fetch(NET_API + '/pubhist?t=' + encodeURIComponent(tk), { cache: 'no-store' })).json(); H.raw = (d.pts || []).filter(p => p[1] > 0); } catch (e) {}
  H.at = Date.now(); H.busy = false;
}
// v0.36: the market's mood at each 5-minute mark, worked out once and kept for every chart. Each chart used to work out all
// of a day's on opening (and again every minute), 0.1 s on a laptop and several times that on a phone: the screen froze.
// Now it's a few at a time between frames, newest first, and the chart fills in as they come.
const MOODC = new Map(), MOOD_Q = new Set(), MOOD_SLOT = 300e3; let MOOD_BUSY = false;
function moodAtMs(ms) {
  const k = Math.round(ms / MOOD_SLOT) * MOOD_SLOT, v = MOODC.get(k); if (v != null) return v;
  MOOD_Q.add(k); if (!MOOD_BUSY) { MOOD_BUSY = true; setTimeout(moodPump, 0); }
  return null;
}
function moodPump() {
  const t0 = performance.now(), ks = [...MOOD_Q].sort((a, b) => b - a);
  for (const k of ks) { if (performance.now() - t0 > 6) break; MOOD_Q.delete(k); if (!MOODC.has(k)) MOODC.set(k, pubMoodAt(k / 1000 - WORLD.epoch)); }
  if (MOODC.size > 1200) for (const k of MOODC.keys()) { if (k < Date.now() - 30 * 3600e3) MOODC.delete(k); }
  if (MOOD_Q.size) setTimeout(moodPump, 16); else MOOD_BUSY = false;
}
// v0.13: the game also notes every player company's price every 10 seconds while it runs (kept in this browser for 4 hours),
// so a chart moves as you watch and its recent part is fine-grained; the server's 5-minute prices fill in the rest of the day.
const PUBL = {}, PUBL_EVERY = 10e3, PUBL_KEEP = 4 * 3600e3, PUBL_KEY = 'brick-and-coin/share-prices';
let PUBL_AT = 0, PUBL_SAVED = 0;
try { const o = JSON.parse(localStorage.getItem(PUBL_KEY) || '{}'); for (const k in o) if (Array.isArray(o[k])) PUBL[k] = o[k]; } catch (e) {}
function pubSampleTick() {
  const now = Date.now(); if (now - PUBL_AT < PUBL_EVERY || !NET.listings.length) return; PUBL_AT = now;
  for (const L of NET.listings) { const a = PUBL[L.ticker] || (PUBL[L.ticker] = []); a.push([now, +pubPrice(L).toPrecision(6)]); while (a.length && a[0][0] < now - PUBL_KEEP) a.shift(); }
  if (now - PUBL_SAVED > 60e3) { PUBL_SAVED = now; try { localStorage.setItem(PUBL_KEY, JSON.stringify(PUBL)); } catch (e) {} }
}
// the chart's prices, as [time, price]: this browser's 10-second ones where it has them, the server's 5-minute ones around them
// v0.36: and no gaps. The server only notes prices while someone plays, so a quiet night was one straight line. A share's
// price is its company's part (which only moves when its owner plays) times the market's mood and its own wander, and those
// two come from the shared world, so the gap is filled every 5 minutes with them, the company's part going evenly from one
// side of the gap to the other. Every player sees the same.
function pubSeries(tk, tf) {
  const L = pubListing(tk); if (!L) return [];
  pubHistLoad(tk);
  const now = Date.now(), from = now - (tf === '4h' ? 4 : 24) * 3600e3, wd = ms => pubWander(L, ms / 1000 - WORLD.epoch);
  const live = (PUBL[tk] || []).filter(p => p[0] >= from), raw = ((PUBH[tk] || {}).raw || []).filter(p => p[0] >= from);
  const pts = [];   // { t, v: price or null (not worked out yet), b: the company's part }
  for (const [t, v] of live) { const m = moodAtMs(t); pts.push({ t, v, b: m ? v / (m * wd(t)) : null }); }
  let j = 0;
  for (const [t, b] of raw) {   // the server's, where this browser has none within 5 minutes
    while (j < live.length && live[j][0] < t - MOOD_SLOT) j++;
    if (j < live.length && live[j][0] <= t + MOOD_SLOT) continue;
    const m = moodAtMs(t); pts.push({ t, v: m ? b * m * wd(t) : null, b });
  }
  pts.sort((a, b) => a.t - b.t);
  const nowB = pubFair(L) * pubImpact(L); pts.push({ t: now, v: pubPrice(L), b: nowB });
  const out = [];
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k], n = pts[k + 1];
    if (a.v != null) out.push([a.t, a.v]);
    if (!n || n.t - a.t < 1.5 * MOOD_SLOT || a.b == null || n.b == null) continue;
    for (let t = Math.ceil((a.t + MOOD_SLOT / 2) / MOOD_SLOT) * MOOD_SLOT; t < n.t - MOOD_SLOT / 2; t += MOOD_SLOT) {
      const m = moodAtMs(t); if (m) out.push([t, (a.b + (n.b - a.b) * (t - a.t) / (n.t - a.t)) * m * wd(t)]);
    }
  }
  return out;
}
// a smooth, full-resolution chart of [time, price] points (the players' charts): a line through every point, joined straight
// across any gap, stretched to fill the width from the first point to now
function drawSmoothChart(c, pts) {
  const k = Math.min(2, window.devicePixelRatio || 1), W = Math.max(160, Math.floor(c.clientWidth * k)), H = Math.max(80, Math.floor(c.clientHeight * k));
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const ctx = c.getContext('2d'); ctx.clearRect(0, 0, W, H);
  if (pts.length < 2) return;
  const t0 = pts[0][0], t1 = pts[pts.length - 1][0] || t0 + 1, vs = pts.map(p => p[1]);
  let lo = Math.min(...vs), hi = Math.max(...vs); const pad = (hi - lo) * .12 || hi * .01; lo -= pad; hi += pad;
  const X = t => 3 * k + (t - t0) / Math.max(1, t1 - t0) * (W - 6 * k), Y = v => H - 4 * k - (v - lo) / (hi - lo) * (H - 8 * k);
  const up = vs[vs.length - 1] >= vs[0], col = up ? '#9bbb55' : '#ff8a7a';
  ctx.fillStyle = '#2a1e19'; for (let g = 1; g < 4; g++) { const y = Math.round(H * g / 4); for (let x = 0; x < W; x += 3 * k) ctx.fillRect(x, y, k, k); }
  ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])));
  ctx.lineTo(X(t1), H); ctx.lineTo(X(t0), H); ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, up ? 'rgba(155,187,85,.32)' : 'rgba(255,138,122,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])));
  ctx.strokeStyle = col; ctx.lineWidth = 2 * k; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  const y0 = Y(vs[0]); ctx.fillStyle = '#85735d'; for (let x = 0; x < W; x += 6 * k) ctx.fillRect(x, y0, 3 * k, k);
  const last = pts[pts.length - 1]; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(last[0]), Y(last[1]), 3.5 * k, 0, Math.PI * 2); ctx.fill();
}
function pubPrice(L) { return pubFair(L) * pubImpact(L) * pubMood() * pubWander(L); }
// this company's own listing, with its value and profit right now (the server's copy is up to a minute old)
function pubMineL() {
  if (!S || !S.pub) return null;
  const L = pubListing(S.pub.ticker) || { ticker: S.pub.ticker, fb: 0, fs: 0, ft: 0, held: 0, holders: 0, paid: 0 };
  const { divr, divp, divt, tp, tn, tt } = S.pub, put = { divr, divp, divt, tp, tn, tt }; for (const k in put) if (put[k] == null) delete put[k];
  return { ...L, ...put, total: S.pub.total, own: S.pub.own, book: companyValue(), profit: steadyAll(), growth: growthAll() };
}
// v0.39: shares in other players' companies belong to the company that bought them (you buy with the cash of the company you're
// in). The server keeps one holding per player and ticker; holdTotal is all of yours, and payTicker shares out what a ticker
// paid between your companies by how many each holds.
function holdOf(c, t) { const h = c && c.pubHold && c.pubHold[t]; return h && h.q > 0 ? h : null; }
function holdTotal(t) { let n = 0; for (const c of allCos()) { const h = holdOf(c, t); if (h) n += h.q; } return n; }
function holdMerge(to, from) {   // a company that leaves (sold, closed) hands its shares to another of yours: the server's are the player's
  if (!to || !from || !from.pubHold) return; to.pubHold = to.pubHold || {};
  for (const t in from.pubHold) { const h = from.pubHold[t]; if (!(h && h.q > 0)) continue; const g = to.pubHold[t] || (to.pubHold[t] = { q: 0, cost: 0, p: h.p }); g.q += h.q; g.cost += h.cost || 0; }
  from.pubHold = {};
}
function payIn(c, v) { c.cash += v; withCo(c, () => { if (v <= Math.max(100, 3 * Math.abs(profitSteady()))) addProfit(v); }); c.pubDivIn = (c.pubDivIn || 0) + v; }   // dividends count as profit, but not a pile from time away (v0.11)
function payTicker(t, v) {
  if (!(v > 0)) return 0; const l = allCos().filter(c => holdOf(c, t)), n = l.reduce((a, c) => a + c.pubHold[t].q, 0);
  if (!n) { payIn(mainCo(), v); return v; }
  for (const c of l) payIn(c, v * c.pubHold[t].q / n); return v;
}
// shares this company holds in other players' companies, at today's prices (the last known one if a company drops off the list)
function pubHoldValue() {
  if (!S || !S.pubHold) return 0;
  let v = 0; for (const t in S.pubHold) { const h = S.pubHold[t], L = pubListing(t); if (L) h.p = pubPrice(L); v += h.q * (h.p || 0); }
  return v;
}
// dividends: the outside shareholders' part leaves the company (every 10 s, from step())
function pubPayDividends(dtMin) {
  const L = S.pub ? S : parentOf(S); if (!L || !L.pub) return;   // v0.19: a company that a public one owns pays its shareholders too
  const out = 1 - ownFrac(L), p = profitPerMin(); if (out <= 0 || p <= 0) return;
  const d = divRate(L.pub) * p * dtMin * out; if (d <= 0) return;
  if (L.takeDiv && ROOT && ROOT.grp) { const mine = d / out * (1 - out), P = parentOf(L); S.cash -= mine; if (P) P.cash += mine; else toYou(mine); L.pubMine = (L.pubMine || 0) + mine; }   // v0.38: into your home company, or (a public company another owns) its owner   // v0.19: your own part, if you take it
  S.cash -= d; L.pub.paid = (L.pub.paid || 0) + d; if (NET.token) NET.divs[L.pub.ticker] = (NET.divs[L.pub.ticker] || 0) + d;   // v0.38: for each listing
}
// what the server says about this company's listing and holdings, dividends received and buyouts (from netTake)
function pubTake(d) {
  // v0.33: money players paid for your new shares: the server sends it once, so it's taken before anything that skips a reply
  if (d.inflows) for (const t in d.inflows) { const c = allCos().find(x => x.pub && x.pub.ticker === t) || mainCo(), v = +d.inflows[t] || 0; if (v > 0) { c.cash += v; pushNews(`Players bought new ${t} shares: +${money(v, false)} into ${c.company}`, 'up'); } }   // v0.38: each listing's
  if (d.refunds) for (const t in d.refunds) { const c = allCos().find(x => x.pub && x.pub.ticker === t) || mainCo(), v = +d.refunds[t] || 0; if (v > 0) { c.cash += v; pushNews(`${c.company}’s offer to buy shares ended: ${money(v, false)} wasn’t used and is back`, 'info'); } }
  if (!d.inflows && d.inflow > 0) { const c = (d.mine && allCos().find(x => x.pub && x.pub.ticker === d.mine.ticker)) || listedCo() || mainCo(); c.cash += d.inflow; pushNews(`Players bought new ${d.mine ? d.mine.ticker : ''} shares: +${money(d.inflow, false)} into ${c.company}`, 'up'); }   // (not profit: like money from investors)
  // v0.34: a charge the server holds for this game (once): paid by the public company, like a buyback (not a loss of profit)
  if (d.debit > 0) { const c = (d.mine && allCos().find(x => x.pub && x.pub.ticker === d.mine.ticker)) || listedCo() || mainCo(); c.cash -= d.debit; pushNews(`${c.company} paid ${money(d.debit, false)} for the shares it bought back (Take back control)`, 'info'); }
  if (!('mine' in d) || (d._t0 || 0) < (NET.pubAt || 0)) return;   // not a sync, or one that started before a trade
  // v0.19: the listing is whichever company of yours is public (v0.38: any of them); v0.39: shares belong to the company that bought them
  const c = d.mine ? allCos().find(x => x.pub && x.pub.ticker === d.mine.ticker) || listedCo() || mainCo() : null, H = mainCo();
  if (Array.isArray(d.mines)) {   // v0.38: every listing of yours; a company whose listing has gone is private again
    for (const m of d.mines) { const x = allCos().find(y => y.pub && y.pub.ticker === m.ticker) || (m.cid && coById(m.cid)) || null; if (x) x.pub = { ...m, paid: Math.max(x.pub && x.pub.ticker === m.ticker ? x.pub.paid || 0 : 0, m.paid || 0) }; }
    for (const x of allCos()) if (x.pub && !d.mines.some(m => m.ticker === x.pub.ticker)) x.pub = null;
  } else if (c) c.pub = { ...d.mine, paid: Math.max(c.pub && c.pub.ticker === d.mine.ticker ? c.pub.paid || 0 : 0, d.mine.paid || 0) }; else for (const x of allCos()) x.pub = null;
  if (!d.refunds && d.refund > 0) { (c || H).cash += d.refund; pushNews(`Your offer to buy shares ended: ${money(d.refund, false)} wasn’t used and is back`, 'info'); }   // v0.18
  // v0.39: what each ticker paid goes to the companies that hold it (before the holdings below drop any bought out); the rest, the first's
  let left = Math.max(0, +d.credit || 0); if (d.credits) for (const t in d.credits) left -= payTicker(t, Math.min(left, +d.credits[t] || 0));
  if (left > .005) payIn(H, left);
  if (Array.isArray(d.holdings)) {   // the server's count, per player: each company keeps its part (more than before: the first gets it)
    const srv = {}; for (const [t, q, cost] of d.holdings) srv[t] = { q: +q, cost: +cost };
    const ts = new Set(Object.keys(srv)); for (const c of allCos()) for (const t in c.pubHold || {}) ts.add(t);
    for (const t of ts) {
      const L = pubListing(t), p = L ? pubPrice(L) : 0, want = srv[t] ? srv[t].q : 0, have = holdTotal(t);
      if (!(want > 0)) { for (const c of allCos()) if (c.pubHold) delete c.pubHold[t]; continue; }
      const tol = Math.max(.01, want * 1e-6);   // the server rounds to 4 decimals: no reshuffle for that
      if (have > want + tol) { const k = want / have; for (const c of allCos()) { const h = holdOf(c, t); if (h) { h.q *= k; h.cost *= k; } } }
      else if (want > have + tol) { const T = allCos().filter(c => holdOf(c, t)).sort((a, b) => b.pubHold[t].q - a.pubHold[t].q)[0] || H;   // to whichever holds most (none: the first)
        T.pubHold = T.pubHold || {}; const h = T.pubHold[t] || (T.pubHold[t] = { q: 0, cost: 0, p }); let c0 = 0; for (const c of allCos()) { const g = holdOf(c, t); if (g) c0 += g.cost; } h.q += want - have; h.cost += Math.max(0, srv[t].cost - c0); }
      for (const c of allCos()) { const h = holdOf(c, t); if (h && p) h.p = p; else if (c.pubHold && c.pubHold[t] && !(c.pubHold[t].q > 0)) delete c.pubHold[t]; }
    }
  }
  for (const [t, co, cash] of d.paidOut || []) pushNews(`${co} (${t}) has closed: your shares were bought out for ${money(cash, false)}`, 'info');
}

/* ---------- actions (each returns a promise of a message, or throws one) ---------- */
// what the owner has picked on the Go public screen (whole numbers: %), and on Your company
function ipoPick() { return UI.ipo || (UI.ipo = { f: 25, m: 90, d: Math.round(PUB_DIV * 100), t: '' }); }
// v0.30: investors set the price (10% under what they think it's worth, as IPOs usually are) and take every share; at most 49%
function ipoQuote() {
  const o = ipoPick(), f = clamp(o.f, PUB_MIN * 100, PUB_MAX * 100) / 100, cv = companyValue(), g = growthAll(), fair = cv + pubPremium(cv, steadyAll(), g, o.d / 100);
  const n = f / (1 - f), raised = fair * n * IPO_DISCOUNT * (1 - IPO_FEE), out = n / (1 + n);
  return { fair, raised, taken: 1, out, nwAfter: netWorth() - coWorth() + (cv + raised) * (1 - out) };
}
function floatQuote(target) {
  const L = pubMineL(); if (!L) return null;
  const out = L.total - L.own, more = target > out / L.total, m = pubImpact(L), price = pubFair(L) * (more ? Math.min(1, m) : Math.max(1, m));   // v0.17: never at a price players have pushed your way
  if (more) { const n = (target * L.total - out) / (1 - target); return { n, cash: n * price * bigSale(n / (L.total + n)) * (1 - ISSUE_FEE), target }; }
  const n = Math.max(0, Math.min(out - (L.held || 0), (out - target * L.total) / (1 - target)));
  return { n, cash: -n * price * (1 + BUYBACK_FEE), target: (out - n) / Math.max(1e-9, L.total - n) };
}
function tenderQuote() {
  const L = pubMineL(); if (!L) return null;
  const o = UI.tnd || (UI.tnd = { p: 10, q: 100 }), price = pubPrice(L) * (1 + o.p / 100), most = TENDER_MAX * companyValue() / (price * (1 + BUYBACK_FEE)) * .99, n = Math.min((L.held || 0) * o.q / 100, most);
  return { price, n, cost: n * price * (1 + BUYBACK_FEE), capped: (L.held || 0) * o.q / 100 > most };
}
const leftMin = ms => { const m = Math.max(0, Math.ceil(ms / 60e3)); return m < 90 ? m + ' min' : Math.round(m / 60) + ' h'; };
// v0.38: the company picked in Invest → Your companies (the one you're in, until you pick another)
function pubPick() { return allCos()[UI.pubCo] || S; }
const NTH_PUB = n => ['', 'first', 'second', 'third', 'fourth', 'fifth'][n] || '';
// what stops a company going public now ('' if nothing), and what it needs
function pubWhyNot(c = S) {
  return withCo(c, () => {
    if (S.pub) return `${S.company} is already public`;
    const slot = pubSlotWhy(S); if (slot) return slot;
    if (S.privAt && nowMs() - S.privAt < PRIV_WAIT) return `${S.company} went private: investors want a day before it lists again (${leftMin(S.privAt + PRIV_WAIT - nowMs())})`;
    if (S.level < PUB_LEVEL) return `Reach Level ${PUB_LEVEL} (${LEVELS[PUB_LEVEL].name}) with ${S.company} first`;
    if (companyValue() < LEVELS[PUB_LEVEL].nw) return `${S.company} needs to be worth ${money(LEVELS[PUB_LEVEL].nw, false)} to go public`;   // v0.16: Level 3 can come sooner; the server asks for this
    return '';
  });
}
async function pubGoPublic(c = S) {
  const body = withCo(c, () => {
    const why = pubWhyNot(S); if (why) throw new Error(why);
    if (!NET.token) throw new Error('Log in first (Menu → Online): going public needs the server');
    const o = ipoPick(), t = (o.t || '').trim().toUpperCase();
    if (t && !/^[A-Z][A-Z0-9]{1,4}$/.test(t)) throw new Error('A ticker is 2 to 5 letters or numbers, starting with a letter');
    return { f: clamp(o.f, PUB_MIN * 100, PUB_MAX * 100) / 100, div: o.d / 100, ticker: t, cid: coId(S), level: topLevel(), company: S.company, book: Math.round(companyValue()), profit: steadyAll(), growth: growthAll() };   // v0.30: no price: investors set it
  });
  if (!NET.lastSave) await netSync(true);   // the server needs the company before it can list it
  const d = await netCall('/ipo', body);
  NET.pubAt = Date.now();
  return withCo(c, () => {
    S.pub = { ...d.mine, paid: 0 }; ipoPay(d.raised); mainCo().pubTut = 1; delete S.privAt;   // v0.30: all at once
    const sold = Math.round((1 - ownFrac()) * 1000) / 10;
    pushNews(`${S.company} goes public as ${d.ticker}: ${sold}% sold to investors for ${money(d.raised, false)}`, 'up');
    saveLocal(); netSaveNow();
    return `${S.company} is public as ${d.ticker}! ${sold}% sold: +${money(d.raised, false)} into the company`;
  });
}
const pubBody = () => ({ ticker: S.pub.ticker, book: Math.round(companyValue()), profit: steadyAll(), growth: growthAll() });
async function pubFloat(target, c = S) {
  const body = withCo(c, () => {
    const q = floatQuote(target); if (!q) throw new Error(`${S.company} isn’t public`);
    if (target > 1 - ownFrac() + 1e-9 && target > PUB_MAX + 1e-9) throw new Error(`Outside shareholders can own at most ${PUB_MAX * 100}%: you always keep more than half`);   // v0.30
    if (target > 1 - ownFrac() + 1e-9 && S.pub.locked) throw new Error('You took back control: the company can’t sell new shares any more');   // v0.33
    if (q.cash < 0 && S.cash < -q.cash) throw new Error(`Not enough cash: buying back costs about ${money(-q.cash, false)}`);
    return { ...pubBody(), f: target };
  });
  const d = await netCall('/float', body);
  NET.pubAt = Date.now();
  return withCo(c, () => {
    if (d.cash > 0) { ipoPay(d.cash); S.cash += d.refund || 0; } else S.cash += d.cash + (d.refund || 0); const paid = S.pub.paid || 0; S.pub = d.mine ? { ...d.mine, paid } : null; UI.flt = null;   // v0.24
    if (!S.pub) S.takeDiv = false;
    saveLocal(); netSaveNow();
    return d.cash >= 0 ? `Sold new shares: +${money(d.cash, false)} into ${S.company}` : d.mine ? `Bought shares back for ${money(-d.cash, false)}` : `${S.company} is private again`;
  });
}
// v0.33: take back control. A company sold past 49% under the old rules (up to v0.29) buys Millbrook's investors' shares back
// at what it got for each share outside on average, until you own 51% again. Players keep theirs. Once only: after it the
// company can never sell new shares (the server checks all of this; reclaimQuote is what the screen shows).
function reclaimQuote() {
  if (!S || !S.pub || S.pub.locked) return null;
  const out = S.pub.total - S.pub.own; if (!(out / S.pub.total > PUB_MAX + 1e-9)) return null;
  const L = pubMineL(), n = Math.min((1 - PUB_MAX) * S.pub.total - S.pub.own, out - (L.held || 0)); if (!(n > 1e-6)) return null;
  const px = (S.pub.raised || 0) > 0 ? S.pub.raised / out : pubFair(L);
  return { n, px, cost: n * px * (1 + BUYBACK_FEE), now: pubPrice(L) };
}
async function pubReclaim(c = S) {
  const t = withCo(c, () => { const q = reclaimQuote(); if (!q) throw new Error('There’s nothing to take back');
    if (S.cash < q.cost) throw new Error(`Not enough cash: taking back control costs about ${money(q.cost, false)}`); return S.pub.ticker; });
  const d = await netCall('/reclaim', { ticker: t }); NET.pubAt = Date.now();
  return withCo(c, () => {
    S.cash += d.cash; S.pub = { ...d.mine, paid: S.pub.paid || 0 }; UI.flt = null;
    pushNews(`${S.company} takes back control: ${qty(d.shares)} shares bought back from investors for ${money(-d.cash, false)}`, 'up');
    saveLocal(); netSaveNow();
    return `You own ${Math.round(ownFrac() * 1000) / 10}% of ${S.company} again`;
  });
}
// v0.38: go private: every share outside bought back at today's price (never one players have pushed down) plus 10%. Millbrook's
// investors are paid now, players at their next sync. The server works it out; this is what the screen shows.
function privateQuote() {
  if (!S || !S.pub) return null;
  const L = pubMineL(), out = S.pub.total - S.pub.own, px = pubFair(L) * Math.max(1, pubImpact(L)) * (1 + PRIVATE_PREM);
  return { n: out, px, cost: out * px * (1 + BUYBACK_FEE), held: L.held || 0 };
}
async function pubPrivate(c = S) {
  const body = withCo(c, () => { const q = privateQuote(); if (!q) throw new Error(`${S.company} isn’t public`);
    if (S.cash < q.cost) throw new Error(`Not enough cash: going private costs about ${money(q.cost, false)} (${esc(S.company)} has ${money(S.cash, false)})`);
    return { ...pubBody(), most: Math.min(S.cash, q.cost * 1.03) }; });
  const d = await netCall('/private', body); NET.pubAt = Date.now();
  return withCo(c, () => {
    const t = S.pub.ticker; S.cash += (d.refund || 0) - d.cost; S.pub = null; S.takeDiv = false; S.privAt = nowMs(); UI.flt = UI.divp = null;
    pushNews(`${S.company} goes private: ${qty(d.shares)} ${t} shares bought back for ${money(d.cost, false)}`, 'up');
    saveLocal(); netSaveNow();
    return `${S.company} is private again: ${money(d.cost, false)} paid for every share outside`;
  });
}
// v0.41: a special dividend: a one-off payout from a public company's cash. Its money can't simply be sent to you, because part
// of it is its shareholders'; a dividend pays everyone their part at once. Yours goes to your home company (or, for a public
// company another one owns, to its owner); the shareholders' goes with the next sync. Like moving money, it changes no level.
const SPECIAL_PICKS = [.1, .25, .5];
function specialQuote(f) { const D = Math.max(0, S.cash) * f, out = 1 - ownFrac(); return { D, outside: D * out, mine: D * (1 - out) }; }
function pubSpecial(f, c = S) {
  if (!NET.token) return 'Log in first (Menu → Online): dividends go through the server';
  return withCo(c, () => {
    if (!S.pub) return `${S.company} isn’t public`;
    if (!SPECIAL_PICKS.includes(f)) return 'Pick how much';
    const q = specialQuote(f); if (q.D < 1) return `${S.company} has no cash to pay out`;
    const P = parentOf(S), t = S.pub.ticker;
    S.cash -= q.D; S.put = (S.put || 0) - q.D; S.pub.paid = (S.pub.paid || 0) + q.outside;
    NET.specials[t] = (NET.specials[t] || 0) + q.outside;
    if (P) { P.cash += q.mine; P.put = (P.put || 0) + q.mine; } const H = P ? null : toYou(q.mine);
    pushNews(`${S.company} pays a special dividend of ${money(q.D, false)}: ${money(q.mine, false)} of it is yours`, 'up');
    NET.lastSync = 0; saveLocal();
    UI.specMsg = `${money(q.mine, false)} went into ${P ? P.company : H ? H.company : 'your own money'}; shareholders get ${money(q.outside, false)}`;
    return '';
  });
}
// v0.18: the dividend, and offers to buy shares from the players who hold them
async function pubDividend(rate, c = S) {
  const t = withCo(c, () => S.pub.ticker);
  const d = await netCall('/dividend', { rate, ticker: t }); NET.pubAt = Date.now();
  return withCo(c, () => {
    S.pub = { ...d.mine, paid: S.pub.paid || 0 }; UI.divp = null; saveLocal();
    pushNews(`${S.company} now pays ${Math.round(rate * 100)}% of its profit as dividends`, 'info');
    return `Dividend set to ${Math.round(rate * 100)}% of profit`;
  });
}
async function pubTender(c = S) {
  const body = withCo(c, () => { const L = pubMineL(), q = tenderQuote(); if (!q || q.n < 1e-3) throw new Error('No player holds your shares');
    if (S.cash < q.cost) throw new Error(`Not enough cash: the offer costs ${money(q.cost, false)} up front`);
    return { ticker: S.pub.ticker, prem: 1 + UI.tnd.p / 100, price: pubPrice(L), shares: q.n }; });
  const d = await netCall('/tender', body); NET.pubAt = Date.now();
  return withCo(c, () => { S.cash += (d.refund || 0) - d.cost; S.pub = { ...d.mine, paid: S.pub.paid || 0 }; saveLocal(); netSaveNow();
    return `Offer made: ${money(d.mine.tp)} a share for up to ${qty(d.mine.tn)} shares`; });
}
async function pubTenderEnd(c = S) {
  const t = withCo(c, () => S.pub.ticker);
  const d = await netCall('/tender', { cancel: true, ticker: t }); NET.pubAt = Date.now();
  return withCo(c, () => { S.cash += d.refund || 0; S.pub = { ...d.mine, paid: S.pub.paid || 0 }; saveLocal(); netSaveNow();
    return `Offer called off: ${money(d.refund || 0, false)} is back`; });
}
async function pubTenderSell(t, part) {   // v0.39: the company you're in sells its own shares
  const H = S, L = pubListing(t), h = holdOf(H, t); if (!L || !h) throw new Error(`${H.company} owns none`);
  const d = await netCall('/tender/sell', { ticker: t, shares: h.q * part }); NET.pubAt = Date.now();
  if (d.credit > 0) payTicker(t, d.credit); H.cash += d.cash;
  const k = Math.max(0, 1 - d.shares / h.q); h.q -= d.shares; h.cost *= k; if (!(h.q > 1e-6)) delete H.pubHold[t];
  L.tn = Math.max(0, L.tn - d.shares); L.total -= d.shares; L.held -= d.shares; saveLocal();
  return `Sold ${qty(d.shares)} ${t} shares to ${L.co}: +${money(d.cash, false)}`;
}
// v0.33: players buy NEW shares from the company, so what they pay goes to it. How many you can buy (the server's buyRoom): the
// owner keeps 51%, you hold at most 10% and players together 20%, each counted with the new shares; none from a company whose
// owner took back control. why = the tightest of those.
function buyRoomOf(L) {
  if (L.locked) return { n: 0, why: `${L.co}’s owner took back control: it sells no new shares` };
  const mine = holdTotal(L.ticker), out = L.total - L.own, r = [   // (one player: all your companies together)
    [(PUB_MAX * L.total - out) / (1 - PUB_MAX), `${L.co}’s owner keeps 51%: no new shares are for sale`],
    [(STAKE_MAX * L.total - mine) / (1 - STAKE_MAX), `One player can own at most ${STAKE_MAX * 100}% of a company`],
    [(PLAYERS_MAX * L.total - (L.held || 0)) / (1 - PLAYERS_MAX), `Players together can own at most ${PLAYERS_MAX * 100}% of a company`]];
  r.sort((a, b) => a[0] - b[0]); return { n: Math.max(0, r[0][0]), why: r[0][1] };
}
function stakeRoom(L) { return buyRoomOf(L).n; }   // shares you can still buy
function newFree(L) { return L.locked ? 0 : Math.max(0, (PUB_MAX * L.total - (L.total - L.own)) / (1 - PUB_MAX)); }   // new shares the company can still sell
// v0.33: buy buttons that grow with your cash: the three biggest round amounts you can pay, then half and all of it
function buyAmts(cash) { const a = [100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9].filter(v => v <= cash); return (a.length ? a : [100]).slice(-3); }
const cashBand = c => Math.floor(Math.log10(Math.max(1, c)));
async function pubTrade(t, side, v) {   // v0.39: with the cash of the company you're in, which then owns the shares
  const H = S, L = pubListing(t); if (!L) throw new Error('Pick a company first');
  if (!NET.token) throw new Error('Log in first (Menu → Online) to trade players’ shares');
  const price = pubPrice(L), fee = FEE.stock;
  let shares;
  if (side === 'buy') {
    const dollars = Math.min(v, H.cash); if (dollars < 1) throw new Error(`Not enough cash in ${H.company}`);
    const R = buyRoomOf(L); if (R.n < 1e-3) throw new Error(R.why);   // v0.33
    shares = Math.min(pubSharesFor(L, dollars / (1 + fee) * .9995), R.n);
  } else {
    const h = holdOf(H, t); if (!h) throw new Error(`${H.company} owns none: go to the company that bought them to sell`);
    shares = h.q * v;
  }
  const d = await netCall('/shares', { ticker: t, side, shares, price });
  NET.pubAt = Date.now();
  const amt = shares * d.price;
  if (side === 'buy') H.cash -= amt * (1 + fee); else H.cash += amt * (1 - fee);
  if (d.credit > 0) payTicker(t, d.credit);   // dividends owed on the holding, to whichever companies held it
  const had = holdTotal(t) > 0; H.pubHold = H.pubHold || {};
  if (side === 'buy') { const h = H.pubHold[t] || (H.pubHold[t] = { q: 0, cost: 0, p: d.price }); h.q += shares; h.cost += amt * (1 + fee); h.p = d.price; }
  else { const h = H.pubHold[t], k = Math.max(0, 1 - shares / h.q); h.q -= shares; h.cost *= k; if (!(h.q > 1e-6)) delete H.pubHold[t]; }
  L.holders += (holdTotal(t) > 0 ? 1 : 0) - (had ? 1 : 0);
  const k = pubKeep(L, nowMs());   // show the move at once, before the next sync
  L.fb *= k; L.fs *= k; L.ft = nowMs(); if (side === 'buy') { L.fb += amt; L.held += shares; L.total += shares; L.book += amt; } else { L.fs += amt; L.held -= shares; }   // v0.33: new shares
  saveLocal();
  return side === 'buy' ? `${H.company} bought ${qty(shares)} new ${t} shares: ${money(amt, false)} went to ${L.co}` : `${H.company} sold ${qty(shares)} ${t} shares: +${money(amt * (1 - fee), false)}`;
}
async function pubAct(promise, kind) {
  try { const msg = await promise; if (msg) toast(msg, kind === 'ipo' ? 'big' : 'good', kind === 'ipo' ? 4200 : 2600); sfx(kind === 'sell' ? 'sell' : kind === 'buy' ? 'buy' : 'goal'); }
  catch (e) { toast(e.message, 'bad'); sfx('error'); }
  UI.modalSig = ''; UI.sideSig = ''; if (running) { renderModal(); renderSide(); updateTop(); }
}

/* ---------- Invest → Players and Invest → Your company ---------- */
Object.assign(LIVE, {
  pubp(t) { const L = pubListing(t); return L ? money(pubPrice(L)) : '—'; },
  pubchg(t) { const h = pubSeries(t, UI.pubTF || '1d'); if (h.length < 2) return { text: '', cls: '' }; const m = h[h.length - 1][1] / h[0][1] - 1; return { text: pctTxt(m), cls: m >= 0 ? 'olive' : 'red' }; },
  pubimp(t) { const L = pubListing(t); if (!L) return { text: '', cls: '' }; const m = pubImpact(L) - 1; return Math.abs(m) < .005 ? { text: 'steady', cls: 'muted' } : { text: 'players ' + pctTxt(m), cls: m >= 0 ? 'olive' : 'red' }; },
  pubcap(t) { const L = pubListing(t); return L ? money(pubPrice(L) * L.total, false) : '—'; },
  pubfree(t) { const L = pubListing(t); return !L ? '—' : L.locked ? 'none (owner took back control)' : newFree(L) < 1 ? 'none (owner keeps 51%)' : qty(newFree(L)) + ' new shares'; },   // v0.33
  pubroom(t) { const L = pubListing(t); return L ? qty(stakeRoom(L)) + ' shares' : '—'; },   // v0.33: as the server counts it
  pubhq: t => { const h = holdOf(S, t); return h ? qty(h.q) : '0'; },   // v0.39: what the company you're in holds
  pubhv: t => { const h = holdOf(S, t), L = pubListing(t); return money(h && L ? h.q * pubPrice(L) : 0); },
  pubhpl(t) { const h = holdOf(S, t), L = pubListing(t); if (!h || !L || h.q <= 0) return { text: '—', cls: 'muted' }; const v = h.q * pubPrice(L) - h.cost; return { text: (v >= 0 ? '+' : '') + money(v) + ' (' + pctTxt(v / h.cost) + ')', cls: v >= 0 ? 'olive' : 'red' }; },
  hcash: () => money(mainCo().cash, false),
  mypx() { const L = pubMineL(); return L ? money(pubPrice(L)) : '—'; },
  mycap() { const L = pubMineL(); return L ? money(pubPrice(L) * L.total, false) : '—'; },
  mynw: () => money(netWorth(), false), mycv: () => money(companyValue(), false), mysteady: () => money(steadyAll()) + '/min',
  mytrend: () => trendTxt(growthAll()), pubtrend: t => { const L = pubListing(t); return L ? trendTxt(L.growth) : '—'; },
  myprem() { const L = pubMineL(); if (!L) return '—'; const v = pubPrice(L) * L.total / Math.max(1, companyValue()) - 1; return (v >= 0 ? '+' : '−') + Math.round(Math.abs(v) * 100) + '%'; },
  ipoval: () => money(ipoQuote().fair, false),
  iporaise: () => `+${money(ipoQuote().raised, false)}, all at once`,
  ipoheld: () => money(ipoHeld(), false),   // v0.24
  iponw: () => money(ipoQuote().nwAfter, false),
  // v0.18: the Go public screen's sliders, and what they come to
  ipof: () => ipoPick().f + '%', ipom: () => { const m = ipoPick().m - 100; return m === 0 ? 'at what they think it’s worth' : Math.abs(m) + '% ' + (m < 0 ? 'under' : 'over'); }, ipod: () => ipoPick().d + '% of profit',
  ipotake() { const q = ipoQuote().taken; return { text: q >= .995 ? 'all of them' : q <= .005 ? 'none: too high' : 'about ' + Math.round(q * 100) + '% of them', cls: q >= .995 ? 'olive' : q <= .25 ? 'red' : '' }; },
  ipokeep: () => Math.round((1 - ipoQuote().out) * 1000) / 10 + '% of ' + S.company, ipoout: () => Math.round(ipoQuote().out * ipoPick().d * 10) / 10 + '% of your profit',
  fltv: () => fltPick() + '% outside', divv: () => divPick() + '% of profit', tndp: () => (UI.tnd || { p: 10 }).p + '% over',
  fltq() { const L = pubMineL(); if (!L) return ''; const v = fltPick() / 100, out = 1 - ownFrac(); if (Math.abs(v - out) < .0051) return { text: 'no change', cls: 'muted' }; const q = floatQuote(v); return q.n < 1e-6 ? { text: 'players hold the rest', cls: 'muted' } : { text: (q.cash >= 0 ? '+' : '−') + money(Math.abs(q.cash), false), cls: q.cash >= 0 ? 'olive' : 'red' }; },
  tndq() { const q = tenderQuote(); return q ? `${money(q.price)} a share · up to ${qty(q.n)} shares` : ''; }, tndc() { const q = tenderQuote(); return q ? money(q.cost, false) + (q.capped ? ' (the most in one offer)' : '') : ''; },
  tleft: t => { const L = t === 'mine' ? S.pub : pubListing(t); return L && L.tn > 0 ? `${qty(L.tn)} shares · ${leftMin(L.tt - nowMs())} left` : 'ended'; },
});
// v0.11: a profit trend in words: climbing, steady or sliding, with how much investors make of it
function trendTxt(g) { return { text: Math.abs(g - 1) < .05 ? 'steady' : (g > 1 ? 'climbing +' : 'sliding −') + Math.round(Math.abs(g - 1) * 100) + '%', cls: Math.abs(g - 1) < .05 ? '' : g > 1 ? 'olive' : 'red' }; }
function pubStat(k, v, live) { return `<div class="stat"><span>${k}</span><b${live ? ` data-live="${live}"` : ''}>${v || ''}</b></div>`; }
function pubPlayersView(tabs) {
  // v0.11: your own company is in the list too, marked YOU, just as other players see it (the server's copy: up to a minute old)
  const mines = pubCos().map(c => c.pub.ticker), mine = mines.includes(UI.pubSel) ? UI.pubSel : mines[0] || null, list = NET.listings.slice(), H = S, priv = privCos();   // v0.39: the company you're in buys   // v0.38: any of yours   // v0.35: and companies that aren't public
  if (!list.find(L => L.ticker === UI.pubSel) && !priv.find(x => x.key === UI.pubSel)) UI.pubSel = (list.find(L => !mines.includes(L.ticker)) || list[0] || priv[0] || {}).ticker || (priv[0] ? priv[0].key : null);
  const L = pubListing(UI.pubSel), PV = priv.find(x => x.key === UI.pubSel), out = offState().out, sig = `pub|${list.map(x => x.ticker + x.held).join()}|${priv.map(x => x.key + x.level).join()}|${offerBy()}|${UI.pubSel}|${NET.token ? 1 : 0}|${Object.keys(H.pubHold).join()}|${mine}|${UI.pubTF}|${L && L.tn > 0 && H.pubHold[L.ticker] ? L.tp : ''}|${S.company}|${out ? out.id : ''}|${UI.confirm}|${L && NET.token && !out ? offerWhyNot(L) : ''}|${offerBy()}|${cashBand(H.cash)}|${L ? L.locked : ''}`;   // v0.30: and the offer card (v0.33: and the buy buttons)
  const intro = `<p class="m-sub">Real players’ companies that have gone public (yours too, marked YOU, as other players see it). A share’s price follows its company’s value and profit, the market’s mood, and players buying and selling it. Each company pays part of its profit as dividends (its owner sets how much), and you get your part while you hold its shares, even while you’re away.${NET_API ? '' : ' Open the game at brickncoin.com to see them.'}</p>`;
  const privRows = priv.length ? `<div class="st-sub">Not public: offers only</div>` + priv.map(x => `<button type="button" class="st-row ${x.key === UI.pubSel ? 'sel' : ''}" data-act="pubsel" data-t="${esc(x.key)}">${iconImg('house', 36)}
      <span class="nm"><b>${esc(x.co)}</b><small>by ${esc(x.owner)} · Lv ${x.level} · ${presenceTxt(x.pres)}</small></span>
      <span class="px2"><b>${money(x.value, false)}</b><small>${money(x.profit)}/min</small></span></button>`).join('') : '';
  if (PV) return { sig, title: 'Invest', html: tabs + intro + `<div class="st-wrap"><div class="st-list">${list.map(x => pubRowHTML(x, mines.includes(x.ticker) ? x.ticker : null)).join('')}${privRows}</div><div class="st-detail">
      <div class="side-head">${iconImg('house', 54)}<div style="flex:1"><h2>${esc(PV.co)}</h2><span class="muted">one of <b>${esc(PV.owner)}</b>’s companies · not public · ${presenceTxt(PV.pres)}</span></div></div>
      <div class="stat-grid">${pubStat('Worth', money(PV.value, false))}${pubStat('Profit', money(PV.profit) + '/min')}${pubStat('Level', PV.level)}</div>
      <p class="muted" style="font-size:12px;margin:4px 0 8px">What its owner’s game said at its last sync. It isn’t public, so there are no shares to buy: you can offer for the whole company.</p>
      ${NET.token ? offerCard(PV) : '<p class="muted" style="font-size:13px">Log in (Menu → Online) to make an offer.</p>'}</div></div>` };
  if (!L) return { sig, title: 'Invest', html: tabs + intro + lockCard('bars', 'No player companies yet', `When a player takes their company public, it shows up here. ${mainCo().level >= PUB_LEVEL ? 'Yours could be the first: see Your companies.' : `From Level ${PUB_LEVEL} yours could be the first.`}`) };   // v0.31
  const rows = list.map(x => pubRowHTML(x, mines.includes(x.ticker) ? x.ticker : null)).join('') + privRows;
  const t = L.ticker, buy = buyAmts(H.cash).map(v => `<button class="btn small" type="button" data-act="pubbuy" data-v="${v}" data-cost="${v}">${money(v, false)}</button>`).join('')
    + '<button class="btn small" type="button" data-act="pubbuy" data-v="half">Half</button><button class="btn small" type="button" data-act="pubbuy" data-v="all" title="As many as you can buy">All</button>';   // v0.33
  const sell = [[.25, '25%'], [.5, '50%'], [1, 'All']].map(([v, l]) => `<button class="btn ghost small" type="button" data-act="pubsell" data-v="${v}">${l}</button>`).join('');
  return { sig, title: 'Invest', html: tabs + intro + `<div class="st-wrap"><div class="st-list">${rows}</div><div class="st-detail">
      <div class="side-head">${iconImg('house', 54)}<div style="flex:1"><h2>${esc(L.co)}</h2><span class="muted">by <b>${esc(L.owner)}</b> · ${t} · public since ${new Date(L.listed).toLocaleDateString()}</span></div>
        <div style="text-align:right"><b class="num gold" style="font-size:30px;line-height:1" data-live="pubp:${t}"></b><br><span data-live="pubchg:${t}" data-base=""></span> <span class="muted" style="font-size:12px">${UI.pubTF || '1d'}</span> <span data-live="pubimp:${t}" data-base=""></span></div></div>
      <div style="display:flex;justify-content:flex-end"><div class="seg" role="group" aria-label="Chart range">${['4h', '1d'].map(v => `<button type="button" data-act="pubtf" data-v="${v}" aria-pressed="${(UI.pubTF || '1d') === v}">${v}</button>`).join('')}</div></div>
      <canvas id="stChart" class="st-chart smooth" role="img" aria-label="${esc(L.co)} share price chart"></canvas>
      <p class="muted" style="font-size:12px;margin:-4px 0 8px">Every 10 seconds while you play, and every 5 minutes before that. A company that’s just gone public fills its chart in as the day goes on.</p>
      <div class="stat-grid">${pubStat('Market value', '', 'pubcap:' + t)}${pubStat('Owner keeps', Math.round(L.own / L.total * 100) + '%')}${pubStat('Profit', money(L.profit) + '/min')}${pubStat('Profit trend', '', 'pubtrend:' + t)}
        ${pubStat('Pays out', Math.round(divRate(L) * 100) + '% of profit')}${pubStat('Dividends paid', money(L.paid, false))}${pubStat('Players hold', `${qty(L.held)} · ${L.holders} player${L.holders === 1 ? '' : 's'}`)}${pubStat('For sale', '', 'pubfree:' + t)}
        ${t === mine ? '' : pubStat(`${esc(H.company)} owns`, '', 'pubhq:' + t) + pubStat('Worth', '', 'pubhv:' + t) + pubStat('Profit / loss', '', 'pubhpl:' + t) + pubStat('You can buy', '', 'pubroom:' + t)}</div>
      ${t !== mine && L.tn > 0 && holdOf(H, t) && L.tt > nowMs() ? `<section class="card"><h3>An offer for your shares</h3><p style="font-size:13px"><b>${esc(L.co)}</b> offers <b class="gold">${money(L.tp)}</b> a share for shares players hold (${esc(H.company)} has ${qty(holdOf(H, t).q)}) (today’s price is <b data-live="pubp:${t}"></b>). <span class="muted" data-live="tleft:${t}"></span></p>
        <div class="trade"><span class="muted" style="font-size:13px">Sell into it</span>${[[.25, '25%'], [.5, '50%'], [1, 'All']].map(([v, l]) => `<button class="btn ghost small" type="button" data-act="pubtsell" data-v="${v}">${l}</button>`).join('')}</div></section>` : ''}
      ${t === mine ? `<section class="card"><h3>This is your company</h3><p class="muted" style="font-size:13px">This is how ${esc(L.co)} looks to other players: what investors see, from the server, up to a minute old. You can’t trade your own shares here. To sell more of the company or buy shares back, go to Your companies.</p>
        <div class="trade"><button class="btn small" type="button" data-act="pubgo" data-t="${t}">Your companies</button></div></section>`
      : `<section class="card"><h3>Trade <span class="muted">with ${esc(H.company)}’s cash <b data-live="cash"></b> · ${FEE.stock * 100}% fee</span></h3>
        ${NET.token ? `<div class="trade"><span class="muted" style="font-size:13px">Buy</span>${buy}</div><div class="trade"><span class="muted" style="font-size:13px">Sell</span>${sell}</div>`
          : '<p class="muted" style="font-size:13px">Log in (Menu → Online) to buy and sell players’ shares.</p>'}<p class="muted" style="font-size:12px">${esc(H.company)} buys <b>new shares</b> with its own cash and owns them (to buy with another company’s cash, go there); the money goes to the company it buys from; you sell to Millbrook’s investors. A big order moves the price as it goes through, so you pay (or get) the average along the way. The owner always keeps 51%, one player can own at most ${STAKE_MAX * 100}% and all players together ${PLAYERS_MAX * 100}%.</p></section>
      ${NET.token ? offerCard(L) : ''}`}
      <p class="muted" style="font-size:12px">Dividends ${esc(H.company)} has had from players’ companies: ${money(H.pubDivIn || 0, false)}.</p></div></div>` };
}
function pubRowHTML(x, mine) {
  return `<button type="button" class="st-row ${x.ticker === UI.pubSel ? 'sel' : ''}" data-act="pubsel" data-t="${x.ticker}">${iconImg('house', 36)}
      <span class="nm"><b>${esc(x.co)}${x.ticker === mine ? ' <span class="chip gold">YOU</span>' : ''}</b><small>by ${esc(x.owner)} · ${x.ticker} · ${presenceTxt(x.pres)}</small></span>
      <span class="px2"><b data-live="pubp:${x.ticker}"></b><small data-live="pubimp:${x.ticker}" data-base=""></small></span></button>`;
}
// a slider with its value next to it: it keeps its place while the numbers round it change
const slide = (k, label, live, min, max, step, v) => `<label class="sld"><span>${label}</span><b data-live="${live}"></b><input type="range" data-slide="${k}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${label}"></label>`;
function fltPick() { const now = Math.round((1 - ownFrac()) * 100); return UI.flt == null ? now : UI.flt; }
function divPick() { return UI.divp == null ? Math.round(divRate(S.pub || {}) * 100) : UI.divp; }
// v0.18: how it works, in short, on the screen itself
// v0.30: as it works in real life, in five lines
const PUB_HOW = `<details class="how"><summary>How going public works</summary><ol>
  <li>You sell <b>new shares</b> to investors, and the money goes into the company, all at once. You then own a smaller part of a bigger company: the part you sold, and its share of all the profit from now on, belongs to the shareholders.</li>
  <li><b>Investors set the price</b>: 10% under what the company’s worth, as new listings usually are. The bank keeps 5%.</li>
  <li>You can sell <b>at most ${PUB_MAX * 100}%</b>, so you always own more than half and nobody can take it from you.</li>
  <li><b>Dividend:</b> the part of the profit you pay out. Shareholders get their share, and investors pay more for a company that pays more.</li>
  <li>Any of your companies can be public: one from Level 3, a 2nd at Level 5, a 3rd at 6, a 4th at 7 and a 5th at 8. <b>Go private</b> buys every share back at today’s price plus 10%.</li>
  <li><b>Players</b> buy <b>new shares</b> from your company, and their money goes into it, while you keep 51%: up to ${STAKE_MAX * 100}% each, ${PLAYERS_MAX * 100}% all together. They can also <b>offer to buy the whole company</b>: you say yes or no. The leaderboard counts your part.</li></ol></details>`;
// v0.38: Invest → Your companies: every company you own, public or not, and what you can do with the one you pick
function pubStatusTxt(c) {
  if (c.pub) return `public as ${c.pub.ticker} · you own ${Math.round(withCo(c, ownFrac) * 1000) / 10}%${parentOf(c) ? ` through ${esc(parentOf(c).company)}` : ''}`;
  const why = pubWhyNot(c); return `private${parentOf(c) ? ` · owned by ${esc(parentOf(c).company)}` : ''} · ${why ? 'not yet' : '<b class="olive">can go public</b>'}`;
}
function pubCoList() {
  const l = allCos(), k = pubPick(); if (l.length < 2) return '';
  return `<div class="colist pubcos" role="group" aria-label="Your companies">${l.map((c, i) => `<button type="button" class="corow2${c === k ? ' sel' : ''}" data-act="pubco" data-i="${i}" aria-pressed="${c === k}">
      <span class="nm"><b>${esc(c.company)}</b><span class="chip">Lv ${c.level}</span>${c.pub ? `<span class="chip blue">${esc(c.pub.ticker)}</span>` : ''}${c === S ? '<span class="chip gold">HERE</span>' : ''}<small>${pubStatusTxt(c)}</small></span></button>`).join('')}</div>
    <p class="muted" style="font-size:12px;margin:-4px 0 10px">${pubCos().length} of ${PUB_SLOT_LV.filter((v, i) => i && topLevel() >= v).length} public so far: one at Level ${PUB_SLOT_LV[1]}, a 2nd at ${PUB_SLOT_LV[2]}, a 3rd at ${PUB_SLOT_LV[3]}, a 4th at ${PUB_SLOT_LV[4]} and a 5th at ${PUB_SLOT_LV[5]} (your best company’s level).</p>`;
}
function pubMineView(tabs) {
  const c = pubPick(), list = pubCoList(), v = withCo(c, () => pubOneView()), lsig = allCos().map(x => x.company + x.level + (x.pub ? x.pub.ticker + Math.round(x.pub.own / x.pub.total * 1000) : pubWhyNot(x) ? 0 : 1) + (x === S)).join();
  return { sig: v.sig + '|' + lsig + '|' + UI.pubCo, title: 'Invest', html: tabs + offersCard() + list + v.html };
}
function pubOneView() {
  const conf = UI.confirm;
  if (!S.pub) {
    const o = ipoPick(), ok = S.level >= PUB_LEVEL && companyValue() >= LEVELS[PUB_LEVEL].nw, P = parentOf(S);
    const w = pubWhyNot(S), why = w ? esc(w) + '.' + (!ok && S.level >= PUB_LEVEL ? ` Going public needs a company value of ${money(LEVELS[PUB_LEVEL].nw, false)} (above): HQ and storage count half there, and research doesn’t.` : '')
      : !NET_API ? 'Open the game at brickncoin.com to go public.' : !NET.token ? 'Log in (Menu → Online) to go public: the server keeps the share register.' : '';
    const other = 0;
    const steps = PUB_STEPS.map(x => `<button type="button" data-act="ipof" data-v="${x}">${Math.round(x * 100)}%</button>`).join('');
    return { sig: `mine|ipo|${S.company}|${why}|${ok}|${NET.token ? 1 : 0}|${conf}|${offersFor().map(o => o.id + canSellFor(o)).join()}`, html: `
      <p class="m-sub">Going public sells part of ${esc(S.company)} to investors in new shares. The money goes into the company to grow with. You keep more than half, so you keep running it.${P ? ` ${esc(P.company)} owns ${esc(S.company)}, so ${esc(P.company)} keeps the part you don’t sell, and its shareholders share in that part.` : ''}</p>
      <section class="card"><h3>Go public</h3>
        <div class="stat-grid">${pubStat('Company value', '', 'mycv')}${pubStat('Investors value it at', '', 'ipoval')}</div>
        ${slide('ipo.f', 'How much to sell', 'ipof', PUB_MIN * 100, PUB_MAX * 100, 1, Math.min(o.f, PUB_MAX * 100))}<div class="seg" role="group" aria-label="Quick picks">${steps}</div>
        <div class="kv"><span>You get (after the bank’s 5%)</span><b class="olive" data-live="iporaise"></b>
          <span>You keep</span><b data-live="ipokeep"></b>
          <span>Your net worth right after</span><b data-live="iponw"></b></div>
        ${slide('ipo.d', 'Dividend', 'ipod', 0, DIV_MAX * 100, 5, o.d)}
        <div class="kv"><span>Paid to shareholders</span><b data-live="ipoout"></b></div>
        <label class="sld"><span>Ticker</span><b></b><input type="text" data-slide="ipo.t" maxlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="made from your name" value="${esc(o.t)}" aria-label="Ticker"></label>
        ${why ? `<p class="why">${why}</p>` : `<button class="btn ${conf === 'ipo' ? 'danger' : 'gold'}" type="button" data-act="ipo" style="align-self:flex-start">${conf === 'ipo' ? 'Tap again to go public' : 'Go public'}</button>`}
        <p class="muted" style="font-size:12px">Investors value it at what it’s worth plus up to ${PUB_PREMIUM} minutes of steady profit (more while profit climbs and for a higher dividend), at most ${PUB_PREM_CAP * 100}% more, and pay 10% under that.</p></section>
      ${PUB_HOW}` };
  }
  const L = pubMineL(), out = 1 - ownFrac(), t = S.pub.ticker, held = L.held || 0, now = nowMs(), rq = reclaimQuote(), lk = !!S.pub.locked;   // v0.33
  const wait = (S.pub.issuet || 0) + ISSUE_WAIT - now, dwait = (S.pub.divt || 0) + DIV_WAIT - now, offer = S.pub.tn > 0 && S.pub.tt > now, twait = (S.pub.tt || 0) - now, o = UI.tnd || (UI.tnd = { p: 10, q: 100 });
  const pq = privateQuote(), P = parentOf(S);
  return { sig: `mine|pub|${t}|${S.pub.total}|${S.pub.own}|${conf}|${cashBand(S.cash)}|${held}|${S.pub.divr}|${offer ? S.pub.tp : twait > 0}|${wait > 0}|${dwait > 0}|${S.takeDiv ? 1 : 0}|${offersFor().map(o => o.id + canSellFor(o)).join()}|${canSell(S)}|${lk}|${rq ? Math.round(rq.n) : ''}`, html: `
    <div class="side-head">${iconImg('house', 54)}<div style="flex:1"><h2>${esc(S.company)}</h2><span class="muted">public as <b>${t}</b> since ${new Date(S.pub.listed).toLocaleDateString()}</span></div>
      <div style="text-align:right"><b class="num gold" style="font-size:30px;line-height:1" data-live="mypx"></b><br><span class="muted" style="font-size:12px">a share</span></div></div>
    <div class="stat-grid">${pubStat('Company value', '', 'mycv')}${pubStat('Market value', '', 'mycap')}${pubStat('Market vs company', '', 'myprem')}${pubStat('Profit trend', '', 'mytrend')}
      ${pubStat('You own', Math.round(ownFrac() * 1000) / 10 + '%')}${pubStat('Your net worth', '', 'mynw')}${pubStat('Dividends paid', money(S.pub.paid || 0, false))}${ipoHeld() >= 1 ? pubStat('Investors’ money still to come', '', 'ipoheld') : ''}</div>
    ${ipoHeld() >= 1 ? `<p class="muted" style="font-size:12px;margin:0">Money from your earlier sale of shares still comes through in parts, as ${esc(S.company)} earns: each $1 of profit brings $${IPO_UNLOCK} more, and at least ${IPO_DRIP * 100}% of what’s left comes every minute. It counts in the company’s value all along. (New sales pay all at once.)</p>` : ''}
    <p class="muted" style="font-size:12px;margin:8px 0 12px">A share is priced at the company value plus up to ${PUB_PREMIUM} minutes of steady profit (more while profit climbs and for a higher dividend; at most ${PUB_PREM_CAP * 100}% more), split over all ${qty(S.pub.total)} shares (you hold ${qty(S.pub.own)}), then moved by the market’s mood and players’ trading. Your net worth, and the leaderboard, count your ${Math.round(ownFrac() * 1000) / 10}% of the company value.</p>
    ${rq ? `<section class="card"><h3>Take back control</h3><p style="font-size:13px">Up to v0.29 you could sell 90% of a company, and ${esc(S.company)} sold ${Math.round(out * 1000) / 10}%. Now nobody can sell past ${PUB_MAX * 100}%, so you can buy Millbrook’s investors’ shares back <b>at what they paid</b>, until you own 51% again.</p>
      <div class="kv"><span>Shares you get back</span><b>${qty(rq.n)}</b><span>Price</span><b>${money(rq.px)} a share <span class="muted">(today ${money(rq.now)})</span></b><span>Cost, with the 0.5% fee</span><b class="gold">${money(rq.cost, false)}</b><span>You’ll own</span><b>${Math.round((S.pub.own + rq.n) / S.pub.total * 1000) / 10}%</b></div>
      <p class="muted" style="font-size:12px">Once only. Players keep their shares. Afterwards ${esc(S.company)} can never sell new shares again, to investors or players.</p>
      <div class="trade"><button class="btn ${conf === 'reclaim' ? 'danger' : 'gold'} small" type="button" data-act="reclaim" data-cost="${Math.ceil(rq.cost)}">${conf === 'reclaim' ? 'Tap again to take back control' : 'Take back control'}</button></div></section>` : ''}
    <section class="card"><h3>Shares outside</h3><p class="muted" style="font-size:13px">Outside shareholders own ${Math.round(out * 1000) / 10}%: Millbrook’s investors, and players (${qty(held)} shares, ${L.holders || 0} player${(L.holders || 0) === 1 ? '' : 's'}). ${lk ? ` You took back control, so ${esc(S.company)} sells no new shares, to investors or players. Slide down to buy shares back from investors at today’s price (players keep theirs).` : ` Slide up to sell new shares (up to ${PUB_MAX * 100}%, 5% fee, once an hour), down to buy back from investors (players keep theirs).${out > PUB_MAX + .005 ? ` More than ${PUB_MAX * 100}% was sold before the rules changed: take back control above, or buy back at today’s price.` : ''} Players buy new shares from you too, and their money comes into the company.`}</p>
      ${slide('flt', 'Owned by others', 'fltv', 0, lk ? Math.ceil(out * 100) : Math.max(PUB_MAX * 100, Math.ceil(out * 100)), 1, fltPick())}
      <div class="trade"><button class="btn ${conf === 'float' ? 'danger' : 'ghost'} small" type="button" data-act="pubfloat">${conf === 'float' ? 'Tap again: ' : ''}Change it <b data-live="fltq" data-base=""></b></button>${wait > 0 && !lk ? `<span class="muted" style="font-size:12px">More can be sold in ${leftMin(wait)}.</span>` : ''}</div></section>
    <section class="card"><h3>Dividend</h3><p class="muted" style="font-size:13px">You pay out ${Math.round(divRate(S.pub) * 100)}% of profit: outside shareholders get ${Math.round(divRate(S.pub) * out * 1000) / 10}% of it all. Investors pay more for a higher one, once they believe it (about half a day).</p>
      ${slide('divp', 'Pay out', 'divv', 0, DIV_MAX * 100, 5, divPick())}
      <label class="check"><input type="checkbox" data-act="takediv" ${S.takeDiv ? 'checked' : ''}> Take my own part too (${Math.round(divRate(S.pub) * (1 - out) * 1000) / 10}% of profit), into ${esc(P ? P.company : youWhere())}${S.takeDiv ? '' : '. Off: it stays in the company'}</label>
      <div class="trade"><button class="btn ghost small" type="button" data-act="pubdiv" ${dwait > 0 ? `data-cost="0" data-block="You can change it again in ${leftMin(dwait)}"` : ''}>Set the dividend</button></div></section>
    <section class="card"><h3>Send money to ${esc(P ? P.company : youWhere())}</h3><p class="muted" style="font-size:13px">A public company’s money is partly its shareholders’ (${Math.round(out * 1000) / 10}% of ${esc(S.company)} is theirs), so it can’t simply be moved to you. A <b>special dividend</b> pays everyone their part at once: yours (${Math.round((1 - out) * 1000) / 10}%) goes into ${esc(P ? P.company : youWhere())}, the rest to the shareholders. The share price drops by what’s paid out, so nobody loses.</p>
      <div class="trade"><span class="lab">Pay out</span>${SPECIAL_PICKS.map(f => { const q = specialQuote(f), k = 'spec' + f; return `<button class="btn ${conf === k ? 'danger' : 'ghost'} small" type="button" data-act="pubspec" data-v="${f}" ${q.D < 1 ? 'data-cost="0" data-block="No cash to pay out"' : ''}>${conf === k ? `Tap again: you get ${money(q.mine, false)}` : `${Math.round(f * 100)}% of its cash`}</button>`; }).join('')}</div>
      <p class="muted" style="font-size:12px">${esc(S.company)} has <b data-live="cash"></b>. It doesn’t change its level progress, like moving money.</p></section>
    ${offer ? `<section class="card"><h3>Your offer to players</h3><p style="font-size:13px"><b class="gold">${money(S.pub.tp)}</b> a share. <span class="muted" data-live="tleft:mine"></span></p><p class="muted" style="font-size:12px">What isn’t used comes back to you when it ends.</p>
      <div class="trade"><button class="btn ${conf === 'tend' ? 'danger' : 'ghost'} small" type="button" data-act="pubtend">${conf === 'tend' ? 'Tap again: call it off' : 'Call it off'}</button></div></section>`
    : held > 1e-3 ? `<section class="card"><h3>Buy shares from players</h3><p class="muted" style="font-size:13px">Offer the players who hold ${t} a price for a day. Shares you buy are cancelled, so you own more. You pay for all of it up front, and what isn’t used comes back.</p>
      ${slide('tnd.p', 'Offer', 'tndp', 0, 25, 1, o.p)}<div class="kv"><span data-live="tndq"></span><b data-live="tndc"></b></div>
      <div class="trade"><button class="btn ${conf === 'tender' ? 'danger' : 'ghost'} small" type="button" data-act="pubtender" ${twait > 0 ? `data-cost="0" data-block="One offer a day: the next in ${leftMin(twait)}"` : ''}>${conf === 'tender' ? 'Tap again: make the offer' : 'Make the offer'}</button></div></section>` : ''}
    ${pq ? `<section class="card"><h3>Go private</h3><p class="muted" style="font-size:13px">Buy back every share outside, ${qty(pq.n)} of them, at today’s price plus ${PRIVATE_PREM * 100}%: Millbrook’s investors are paid now, and players who hold ${t} (${qty(pq.held)} shares) at their next sync. ${esc(S.company)} pays, and is all ${P ? esc(P.company) + '’s' : 'yours'} again. It can go public again after a day.</p>
      <div class="kv"><span>Price</span><b>about ${money(pq.px)} a share</b><span>Cost, with the 0.5% fee</span><b class="gold">${money(pq.cost, false)}</b><span>${esc(S.company)} has</span><b data-live="cash"></b></div>
      <div class="trade"><button class="btn ${conf === 'priv' ? 'danger' : 'ghost'} small" type="button" data-act="pubpriv" ${S.cash < pq.cost ? `data-cost="${Math.ceil(pq.cost)}" data-block="Not enough cash: going private costs about ${money(pq.cost, false)}"` : ''}>${conf === 'priv' ? 'Tap again: go private' : 'Go private'}</button></div></section>` : ''}
    ${PUB_HOW}` };
}

/* ---------- Invest → Portfolio (v0.09): everything you own in one place, what it's worth and what it pays ---------- */
Object.assign(LIVE, {
  pftotal: () => money(portfolioValue() + pubHoldValue() + propertyValue(), false),
  pfstk: () => money(portfolioValue(), false), pfpub: () => money(pubHoldValue(), false), pfre: () => money(propertyValue(), false),
  pfinc() { let d = 0; for (const t in S.hold) d += S.hold[t].q * S.assets[t].p * asset(t).yld * 60; return '+' + money(d + rentPerMin() * 60) + '/hr'; },
  pfshare() { const nw = netWorth(), v = (portfolioValue() + pubHoldValue() + propertyValue()) * ownFrac(); return nw > 0 ? Math.round(v / nw * 100) + '% of your net worth' : ''; },
});
function portfolioView(tabs) {
  const rows = [], row = (ic, name, sub, val, pl, extra, act) => `<button type="button" class="st-row" ${act}>${ic}
      <span class="nm"><b>${name}</b><small>${sub}</small></span>
      <span class="px2"><b data-live="${val}"></b><small data-live="${pl}" data-base=""></small>${extra ? `<small class="olive">${extra}</small>` : ''}</span></button>`;
  for (const a of ASSETS) { const h = S.hold[a.t]; if (!h || h.q <= 0) continue;
    rows.push(row(iconImg(a.icon, 36), a.name, `${a.crypto ? 'Crypto' : a.index ? 'Index fund' : 'Shares'} · ${h.q < 1 ? h.q.toFixed(4) : qty(h.q)} ${a.t}`, 'hval:' + a.t, 'hpl:' + a.t,
      a.yld ? `${money(h.q * S.assets[a.t].p * a.yld * 60)}/hr` : '', `data-act="pfgo" data-v="stocks" data-t="${a.t}"`)); }
  for (const t in S.pubHold) { const h = S.pubHold[t], L = pubListing(t);
    rows.push(row(iconImg('house', 36), L ? esc(L.co) : t, `Player company · ${qty(h.q)} ${t}`, 'pubhv:' + t, 'pubhpl:' + t, 'dividends', `data-act="pfgo" data-v="players" data-t="${t}"`)); }
  S.props.forEach((p, k) => { if (!p.own) return;
    rows.push(row(`<img class="px" src="${housePreview(PLOTS[k].t, p.reno)}" width="36" height="44" alt="" style="margin:-6px 0">`, PROPS[PLOTS[k].t].name, `Property · ${PLOT_SIDE(k)} · renovated ${p.reno - 1}×`, 'pv:' + k, 'pgain:' + k, '', `data-act="pshow" data-k="${k}"`)); });
  const sig = `pf|${rows.length}|${Object.keys(S.hold).filter(t => S.hold[t].q > 0).join()}|${Object.keys(S.pubHold).join()}|${S.props.map(p => p.own ? p.reno : 0).join('')}`;
  const stat = (k, live) => `<div class="stat"><span>${k}</span><b data-live="${live}"></b></div>`;
  return { sig, title: 'Invest', html: tabs + `
    <p class="m-sub">Everything you own besides your factories: what it’s worth now, how it’s done since you bought it, and what it pays you. Tap one to trade it.</p>
    <div class="stat-grid">${stat('All investments', 'pftotal')}${stat('Pays you', 'pfinc')}${stat('Stocks & PixCoin', 'pfstk')}${stat('Players’ companies', 'pfpub')}${stat('Property', 'pfre')}
      <div class="stat"><span>Share of your wealth</span><b data-live="pfshare"></b></div></div>
    ${rows.length ? `<div class="st-list" style="margin-top:12px">${rows.join('')}</div>`
      : `<section class="card" style="margin-top:12px"><h3>Nothing here yet</h3><p class="muted" style="font-size:13px">Spare cash can work for you: shares and the index fund pay dividends, homes pay rent every second, and other players’ companies pay part of their profit. Start in Stocks or Real estate.</p>
        <div class="trade"><button class="btn small" type="button" data-act="itab" data-v="stocks">Stocks</button><button class="btn ghost small" type="button" data-act="itab" data-v="re">Real estate</button></div></section>`}` };
}
