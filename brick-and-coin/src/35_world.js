'use strict';
/* ============================================================================
   WORLD (v0.05): the shared market. Every copy of the game works out the same
   stock prices, PixCoin, home prices, rival fortunes, news and price swings from
   one world clock and one seed, so everyone in Millbrook sees the same thing at
   the same moment, with no server and no history to replay: the world at any
   second is a pure function of that second.
   - All chance comes from hashing (seed, stream, slot). Nothing here uses
     Math.random or anything about the player. The random numbers use only
     integer maths and + - * /, so every browser gets exactly the same ones.
   - Smooth wandering is "value noise" at several time scales, from 15 seconds to
     3 days. It moves like a real market up close but never drifts off forever,
     so the world can run for months.
   - News happens in 30-second slots. Each slot's event (if any) comes from its
     hash: what it is, what it says, how long it lasts and what it moves.
   - What a player does (their own selling and buying pressure on goods) is
     layered on top in price() and stays on their device for now.
   Changing WORLD.seed, the epoch or the model gives everyone a new world at once.
   ========================================================================== */
const WORLD = { seed: 0x6b1c0a5e, epoch: Date.UTC(2026, 10, 1) / 1000 };
let WT = 0;          // world time: seconds since WORLD.epoch, kept in step with the world clock
let CLOCK_OFF = 0;   // ms to add to this device's clock to match the server's (set by syncClock)
function nowMs() { return Date.now() + CLOCK_OFF; }
function worldNow() { return nowMs() / 1000 - WORLD.epoch; }

/* ---------- shared randomness ---------- */
function mix32(x) { x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16; return x >>> 0; }
function hu(s, i) { return mix32(mix32(i ^ Math.imul(s, 0x9e3779b1)) ^ WORLD.seed) / 4294967296; }   // uniform 0..1 for stream s, slot i
function hn(s, i) { return (hu(4 * s, i) + hu(4 * s + 1, i) + hu(4 * s + 2, i) + hu(4 * s + 3, i) - 2) * 1.7320508075688772; }   // about normal, sd 1
function vn(s, t, L) { const x = t / L, i = Math.floor(x), f = x - i, w = f * f * (3 - 2 * f), a = hn(s, i); return a + (hn(s, i + 1) - a) * w; }
// noise over time scales Ls (seconds), sized to move about sig per sqrt(second) like a random walk, up to the slowest scale
function fbm(s, t, sig, Ls) { let v = 0; for (let k = 0; k < Ls.length; k++) v += vn(s * 16 + k, t, Ls[k]) * Math.sqrt(Ls[k]); return v * sig * W_NOISE; }
const W_NOISE = .62;   // calibrated so the market moves about 1.6% an hour, as it did before v0.05

/* ---------- the models ---------- */
const OCT_F = [15, 60, 240, 960], OCT_S = [3840, 15360, 61440, 245760];   // fast and slow time scales
const OCT_SEC = [240, 960, 3840, 15360, 61440], OCT_ID = [15, 60, 240, 960, 3840, 15360];   // a company's own wander settles within hours
const MKT_SIG = .016 / 60, TREND = .002 / 86400;                          // about 1.6% an hour; a slow climb of 0.2% a day
const SECTORS = ['wood', 'food', 'metal', 'tech'], SECTOR_SIG = { wood: .01 / 60, food: .01 / 60, metal: .01 / 60, tech: .02 / 60 };
const BEAR_LEN = 960, BEAR_ODDS = .2;   // 16-minute spells; one in five is a nervous, sliding one
// Balance (v0.05). News moves fade slowly (half a day) and are modest, so "buy right after a crash, sell a few hours later"
// doesn't beat the trading fees: a shock fades back only a few percent of itself an hour. And because prices wander around
// fair values rather than off forever, the size of the swings sets what simply holding pays on average (the ups outweigh
// the downs): kept to a few percent a day, so parking cash in PixCoin while you sleep isn't a money machine.
// Check with test/market_check.js after changing any of this.
const TAU = { stock: 43200, crypto: 43200, house: 43200 }, JUMP = { stock: .35, crypto: .3, house: .35 };
const IDX_DIV = ASSETS.filter(a => !a.index && !a.crypto).reduce((s, a) => s + a.shares * a.p0, 0) / 100;
const A_IDX = {}; ASSETS.forEach((a, i) => { A_IDX[a.t] = i; });
function isBear(i) { return hu(4, i) < BEAR_ODDS; }
function bearVol(t) {   // volatility is 55% higher in a nervous spell, blended in over two minutes
  const i = Math.floor(t / BEAR_LEN), w = Math.min(1, (t - i * BEAR_LEN) / 120), a = isBear(i - 1) ? 1 : 0, b = isBear(i) ? 1 : 0;
  return 1 + .55 * (a + (b - a) * w);
}

/* ---------- news: one possible event every 30 seconds ---------- */
const EV_SLOT = 30, EV_ODDS = .37;   // about one event every 80 s, as before
const EV_WEATHER = [
  ['Heat wave: farms grow 30% slower', { wheat: .7 }, { wheat: 1.2 }],
  ['Perfect weather: farms grow 30% faster', { wheat: 1.3 }, { wheat: .9 }],
  ['Tunnel collapse: mines dig at half speed', { ore: .5 }, { ore: 1.35 }],
  ['Storm knocks out the sawmills', { planks: .6 }, { planks: 1.25 }],
  ['New furnace tech: smelters run 25% faster', { iron: 1.25, steel: 1.25 }, null],
];
const PROD_PICK = (() => { const w = { 1: 3, 2: 3, 3: 2, 4: 1 }, out = []; let c = 0; for (const p of PIDS) { c += w[PRODUCTS[p].ring] || 1; out.push([c, p]); } return out.map(([x, p]) => [x / c, p]); })();
const COMPANIES = ASSETS.filter(a => !a.index && !a.crypto);
// the event in slot j, or null. Everything about it comes from the slot's hashes.
function slotEvent(j) {
  const out = [];
  if (j * EV_SLOT % BEAR_LEN === 0) {   // a new 16-minute spell starts: nervous or not
    const i = j * EV_SLOT / BEAR_LEN, now = isBear(i), was = isBear(i - 1), t = i * BEAR_LEN;
    if (now) out.push({ t, j, text: was ? '' : 'Markets turn nervous: stocks slide', kind: 'down', jumps: [['mkt', -.008, TAU.stock, BEAR_LEN]] });
    else if (was) out.push({ t, j, text: 'Buyers return: stocks recover', kind: 'up', jumps: [] });
  }
  if (hu(50, j) >= EV_ODDS) return out;
  const u = k => hu(51 + k, j), t = j * EV_SLOT + Math.floor(u(0) * EV_SLOT), r = u(1), e = { t, j, text: '', kind: 'info', jumps: [] };
  const sectorJumps = (b, x) => { COMPANIES.forEach((a, k) => { if (a.sector === b) e.jumps.push([a.t, JUMP.stock * x * (.6 + .8 * u(10 + k)), TAU.stock, 0]); }); };
  if (r < .42) {   // one product booms or slumps
    const p = PROD_PICK.find(([c]) => u(2) < c)[1], up = u(3) < .55, m = up ? 1.3 + .4 * u(4) : .62 + .16 * u(4);
    const list = up ? EV_UP : EV_DOWN;
    Object.assign(e, { dur: 110 + 100 * u(5), mult: { [p]: m }, kind: up ? 'up' : 'down',
      text: list[Math.floor(u(6) * list.length)].replace('{P}', PRODUCTS[p].name) + ` (${up ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)}%)` });
    sectorJumps(PRODUCTS[p].branch, (m - 1) * .08);
  } else if (r < .55) {   // a whole branch booms
    const b = Object.keys(EV_SECTOR)[Math.floor(u(2) * 3)], [text, list] = EV_SECTOR[b], mult = {};
    for (const p of list) mult[p] = 1.22;
    Object.assign(e, { dur: 150, mult, kind: 'up', text: text + ' (+22%)' });
    sectorJumps(b, .035);
  } else if (r < .65) {   // weather and machines: production runs faster or slower
    const [text, speed, mult] = EV_WEATHER[Math.floor(u(2) * EV_WEATHER.length)];
    Object.assign(e, { dur: 120, speed, mult: mult || null, text });
  } else {   // the stock market
    const v = u(2), up = u(3) < (v < .14 ? .55 : v < .3 ? .5 : v < .4 ? .5 : v < .52 ? .5 : .55);   // ups and downs even out over time
    if (v < .14) {
      const x = up ? .05 + .04 * u(4) : -(.06 + .04 * u(4));
      Object.assign(e, { kind: up ? 'up' : 'down', text: up ? 'Housing boom: home prices jump' : 'Housing slump: home prices fall', jumps: [['house', JUMP.house * x, TAU.house, 0]] });
    } else if (v < .3) {
      const x = up ? .015 + .015 * u(4) : -(.02 + .02 * u(4));
      Object.assign(e, { kind: up ? 'up' : 'down', text: up ? 'Strong jobs report lifts the whole market' : 'Interest rate fears rattle the market' });
      ASSETS.forEach((a, k) => { if (!a.index) e.jumps.push([a.t, (a.crypto ? JUMP.crypto * 1.5 : JUMP.stock * a.beta) * x * (.8 + .4 * u(10 + k)), a.crypto ? TAU.crypto : TAU.stock, 0]); });
    } else if (v < .4) {
      const x = up ? .15 + .15 * u(4) : -(.15 + .15 * u(4));
      Object.assign(e, { kind: up ? 'up' : 'down', jumps: [['PXC', JUMP.crypto * x, TAU.crypto, 0]],
        text: up ? 'PixCoin hits the headlines: buyers pile in' : u(5) < .5 ? 'PixCoin exchange hacked: coins stolen' : 'Regulators crack down on PixCoin' });
    } else if (v < .52) {
      const x = up ? .1 + .1 * u(4) : -(.1 + .08 * u(4));
      Object.assign(e, { kind: up ? 'up' : 'down', jumps: [['NOVA', JUMP.stock * x, TAU.stock, 0]], text: up ? 'Nova Robotics unveils a new robot' : 'Nova Robotics recalls 10,000 robots' });
    } else {
      const a = COMPANIES[Math.floor(u(4) * COMPANIES.length)], x = up ? .05 + .06 * u(5) : -(.06 + .07 * u(5)), list = up ? EV_STOCK_UP : EV_STOCK_DOWN;
      Object.assign(e, { kind: up ? 'up' : 'down', jumps: [[a.t, JUMP.stock * x, TAU.stock, 0]], text: list[Math.floor(u(6) * list.length)].replace('{C}', a.name) + ` (${a.t})` });
    }
  }
  out.push(e);
  return out;
}
// every event between two world times, oldest first (v0.07: the simulated companies' news too)
function eventsBetween(t0, t1) {
  const out = [];
  for (let j = Math.floor((t0 - SIM_REACT) / EV_SLOT); j <= Math.floor(t1 / EV_SLOT); j++) for (const e of slotEvent(j)) {
    if (e.t >= t0 && e.t <= t1) out.push(e);
    const r = simReaction(e); if (r && r.t >= t0 && r.t <= t1) out.push(r);   // v0.11: a rival reacts to a boom or slump
  }
  const sims = simEventsBetween(t0, t1);
  if (sims.length) { for (const e of sims) out.push(e); out.sort((a, b) => a.t - b.t); }
  return out;
}
const EV_KEEP = 4 * 86400 + 5 * 3600;   // how far back events still matter (4 fade times: 4 days for news since v0.42) plus the 4-hour charts

/* ---------- the world at one moment ---------- */
// jump sums: how much the news of the last hours still moves each thing
function jumpSums(t, evs) {
  const J = { mkt: 0, house: 0 };
  for (const e of evs) {
    if (e.t > t) break;
    const age = t - e.t;
    for (const [k, x, tau, ramp] of e.jumps) {
      if (age > 4 * tau) continue;
      J[k] = (J[k] || 0) + x * (ramp ? Math.min(1, age / ramp) : 1) * Math.exp(-Math.max(0, age - ramp) / tau);
    }
  }
  return J;
}
/* ---------- v0.42: the random-walk market ----------
   Up to v0.41 every price was noise around a fixed level (value noise up to 3 days, plus news that faded right back): a rise
   was usually given back, so buying after one, or holding, lost (PixCoin fell 16% in November, and players said things
   "crash when you buy"). From MKT_SWITCH on, prices move like real ones: a random walk (a Brownian path built from the world
   seed, the same everywhere, worked out for any second without replaying history), a drift up that grows with the risk
   (ASSET_MU), swings that come in calm and nervous spells, and news that mostly sticks (a quarter of a shock is overreaction
   that fades within the hour; the rest fades over days). It starts from each price as it was at MKT_SWITCH, so nothing
   jumps. So that a world running for months can't run off to absurd prices, a walk is eased once it has gone a long way
   (STRETCH: about 30x for a stock, 200x for PixCoin, either way: a year or more away); within that, it's a plain walk. Homes keep the old model. */
const MKT_SWITCH = 2728800;   // 2 Dec 2026, 14:00 UTC (world seconds): v0.42 went live just before
const RW = { sigM: .015, sigSec: { wood: .01, food: .01, metal: .01, tech: .02 }, sigPxc: .08, own: .6, salt: 28, hype: .25, tauHype: 3600, tauNews: 86400, news: .2, newsPxc: .35,   // news: how much of an old-sized shock lands (they stick now)
  STRETCH: { stock: Math.log(30), crypto: Math.log(200) } };
// a Brownian path for stream s, in days (sd 1 after one day), at world time t. Day ends: a running sum of daily steps (kept);
// inside a day: a Brownian bridge, halved 14 times (down to about 5 s), then a straight line. With vol, the in-day steps are
// bigger in nervous spells and smaller in calm ones.
const BW_DAY = 86400, BW_LV = 14, BW_SUM = new Map();
function bwDay(s, d) {   // the path at the start of day d (d >= 0)
  let a = BW_SUM.get(s); if (!a) BW_SUM.set(s, a = [0]);
  while (a.length <= d) a.push(a[a.length - 1] + hn(5000 + s, a.length - 1));
  return a[d];
}
const BW_VOL_MEAN = 1.17;   // what volMul averages, so a day's swing stays what it says
function volMul(t) { return Math.exp(.35 * vn(3, t, 1800)) * bearVol(t) / BW_VOL_MEAN; }
function bw(s, t, vol) {
  const d = Math.floor(t / BW_DAY); let a = d * BW_DAY, b = a + BW_DAY, wa = bwDay(s, d), wb = bwDay(s, d + 1), node = 1;
  for (let lv = 0; lv < BW_LV; lv++) {
    const m = (a + b) / 2, z = hn(6000 + s, d * 32768 + node) * Math.sqrt((b - a) / BW_DAY / 4) * (vol ? volMul(m) : 1), wm = (wa + wb) / 2 + z;
    if (t < m) { b = m; wb = wm; node = node * 2; } else { a = m; wa = wm; node = node * 2 + 1; }
  }
  return wa + (wb - wa) * (t - a) / (b - a);
}
const BW_AT_SWITCH = new Map();
function bwFrom(s, t, vol) { s += RW.salt * 256; let z = BW_AT_SWITCH.get(s); if (z == null) BW_AT_SWITCH.set(s, z = bw(s, MKT_SWITCH, vol)); return bw(s, t, vol) - z; }
// news since v0.42: a quarter of it fades within the hour (the first rush), the rest over days. Worked out from running sums
// (jumpPre: one pass over the news list, kept until it changes), so a price is a quick search, not a pass over every headline.
const JP = { evs: null, n: -1, last: NaN, d: null };
function jumpPre(evs) {
  const n = evs.length, last = n ? evs[n - 1].t : 0;
  if (JP.evs === evs && JP.n === n && JP.last === last) return JP.d;
  if (n && last - evs[0].t > 150 * 3600) { JP.evs = evs; JP.n = n; JP.last = last; return JP.d = null; }   // a long list (tests): the sums would overflow, so add up every headline
  const keys = {}, ramps = [];
  for (const e of evs) for (const j of e.jumps) { if (j[3]) ramps.push([e.t, j[0], j[1], j[2], j[3]]); else (keys[j[0]] || (keys[j[0]] = [])).push(e.t, j[1]); }
  const d = { last, ramps, k: {} };
  for (const k in keys) {
    const a = keys[k], m = a.length / 2, T = new Float64Array(m), H = new Float64Array(m + 1), N = new Float64Array(m + 1), O = new Float64Array(m + 1);
    for (let i = 0; i < m; i++) { const te = a[2 * i], x = a[2 * i + 1]; T[i] = te; H[i + 1] = H[i] + x * Math.exp((te - last) / RW.tauHype); N[i + 1] = N[i] + x * Math.exp((te - last) / RW.tauNews); O[i + 1] = O[i] + x * Math.exp((te - last) / TAU.house); }
    d.k[k] = { T, H, N, O };
  }
  JP.evs = evs; JP.n = n; JP.last = last; JP.d = d; return d;
}
function firstAtLeast(T, t) { let lo = 0, hi = T.length; while (lo < hi) { const m = (lo + hi) >> 1; if (T[m] < t) lo = m + 1; else hi = m; } return lo; }
function firstAfter(T, t) { let lo = 0, hi = T.length; while (lo < hi) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m + 1; else hi = m; } return lo; }
function jumpSums2Slow(t, evs) {
  const J = { mkt: 0 };
  for (const e of evs) {
    if (e.t > t) break;
    const age = t - e.t; if (age > 4 * RW.tauNews) continue;
    for (const [k, x, tau, ramp] of e.jumps) {
      if (k === 'house') continue;
      const r = ramp ? Math.min(1, age / ramp) : 1, a = Math.max(0, age - ramp);
      J[k] = (J[k] || 0) + x * (k === 'PXC' ? RW.newsPxc : k === 'mkt' ? 1 : RW.news) * r * (RW.hype * Math.exp(-a / RW.tauHype) + (1 - RW.hype) * Math.exp(-a / RW.tauNews));
    }
  }
  return J;
}
function jumpSums2(t, evs) {
  const d = jumpPre(evs); if (!d) return jumpSums2Slow(t, evs);
  const J = { mkt: 0 }, fh = Math.exp((d.last - t) / RW.tauHype), fn = Math.exp((d.last - t) / RW.tauNews), cut = t - 4 * RW.tauNews;
  for (const k in d.k) {
    if (k === 'house') continue;
    const q = d.k[k], i = firstAfter(q.T, t), i0 = firstAtLeast(q.T, cut); if (i <= i0) continue;
    J[k] = (J[k] || 0) + (k === 'PXC' ? RW.newsPxc : k === 'mkt' ? 1 : RW.news) * (RW.hype * fh * (q.H[i] - q.H[i0]) + (1 - RW.hype) * fn * (q.N[i] - q.N[i0]));
  }
  for (const [te, k, x, , ramp] of d.ramps) {   // the nervous spells (slide in over their length)
    if (te > t || k === 'house') continue; const age = t - te; if (age > 4 * RW.tauNews) continue;
    const a = Math.max(0, age - ramp);
    J[k] = (J[k] || 0) + x * (k === 'PXC' ? RW.newsPxc : k === 'mkt' ? 1 : RW.news) * Math.min(1, age / ramp) * (RW.hype * Math.exp(-a / RW.tauHype) + (1 - RW.hype) * Math.exp(-a / RW.tauNews));
  }
  return J;
}
// the old model's news, for homes (and the market part they follow): the same as jumpSums, from the running sums
function houseJumps(t, evs) {
  const d = jumpPre(evs); if (!d) { const o = jumpSums(t, evs); return { mkt: o.mkt, house: o.house }; }
  const J = { mkt: 0, house: 0 }, q = d.k.house;
  if (q) { const i = firstAfter(q.T, t), i0 = firstAtLeast(q.T, t - 4 * TAU.house); if (i > i0) J.house = Math.exp((d.last - t) / TAU.house) * (q.O[i] - q.O[i0]); }
  for (const [te, k, x, tau, ramp] of d.ramps) { if (k !== 'mkt' || te > t) continue; const age = t - te; if (age > 4 * tau) continue; J.mkt += x * Math.min(1, age / ramp) * Math.exp(-Math.max(0, age - ramp) / tau); }
  return J;
}
const stretch = (x, A) => A * Math.tanh(x / A);
// each asset's log price at the switch, less the news then (so the new model starts exactly where the old one was)
let MKT_BASE = null;
function mktBase() {
  if (MKT_BASE) return MKT_BASE;
  const evs = eventsBetween(MKT_SWITCH - EV_KEEP, MKT_SWITCH), old = marketAtOld(MKT_SWITCH, evs).p, J = jumpSums2(MKT_SWITCH, evs), B = {};
  ASSETS.forEach(a => { if (!a.index) B[a.t] = Math.log(old[a.t]) - (J[a.t] || 0) - (a.crypto ? .4 : a.beta) * J.mkt; });
  return MKT_BASE = B;
}
function marketAt(t, evs) {
  if (t < MKT_SWITCH) return marketAtOld(t, evs);
  const B = mktBase(), J = jumpSums2(t, evs), days = (t - MKT_SWITCH) / 86400;
  const M = RW.sigM * bwFrom(1000, t, true), sec = {};
  SECTORS.forEach((s, k) => { sec[s] = RW.sigSec[s] * bwFrom(1010 + k, t, true); });
  const p = {}; let idx = 0;
  ASSETS.forEach((a, k) => {
    if (a.index) return;
    const mu = ASSET_MU[a.risk] || .003, own = (a.crypto ? RW.sigPxc : a.vol * RW.own) * bwFrom(1100 + k, t, !!a.crypto);   // own: a company's own swing per day, a share of its listed vol
    const x = mu * days + (a.crypto ? .4 * M : a.beta * M + a.gamma * sec[a.sector]) + own;
    p[a.t] = Math.exp(B[a.t] + stretch(x, a.crypto ? RW.STRETCH.crypto : RW.STRETCH.stock) + (J[a.t] || 0) + (a.crypto ? .4 : a.beta) * J.mkt);
    if (!a.crypto) idx += a.shares * p[a.t];
  });
  p.MB10 = idx / IDX_DIV;
  return { p, house: houseAt(t, evs) };
}
// homes: as before v0.42
function houseAt(t, evs) {
  const J = houseJumps(t, evs), slow = fbm(2, t, MKT_SIG, OCT_S) + J.mkt;
  return clamp(Math.exp(TREND * t + .25 * slow + fbm(140, t, .008 / 60, [960, 3840, 15360, 61440, 245760]) + J.house), .4, 6);
}
// prices of every asset, the housing index and the market at world time t (evs must cover the hours before t): the model up to v0.41
function marketAtOld(t, evs) {
  const J = jumpSums(t, evs), vol = Math.exp(.35 * vn(3, t, 1800)) * bearVol(t);
  const mkt = fbm(1, t, MKT_SIG, OCT_F) * vol + fbm(2, t, MKT_SIG, OCT_S) + J.mkt, slow = fbm(2, t, MKT_SIG, OCT_S) + J.mkt, trend = TREND * t;
  const sec = {}; SECTORS.forEach((s, k) => { sec[s] = fbm(20 + k, t, SECTOR_SIG[s], OCT_SEC); });
  const p = {}; let idx = 0;
  ASSETS.forEach((a, k) => {
    if (a.index) return;
    let L;
    if (a.crypto) L = Math.log(a.p0) + trend + .4 * mkt + fbm(100 + k, t, .05 / 60, OCT_ID) * Math.exp(.4 * vn(130, t, 900));
    else L = Math.log(a.p0) + trend + a.beta * mkt + a.gamma * sec[a.sector] + fbm(100 + k, t, a.vol / 60, OCT_ID) * Math.sqrt(vol);
    p[a.t] = Math.exp(L + (J[a.t] || 0));
    if (!a.crypto) idx += a.shares * p[a.t];
  });
  p.MB10 = idx / IDX_DIV;
  const house = clamp(Math.exp(trend + .25 * slow + fbm(140, t, .008 / 60, [960, 3840, 15360, 61440, 245760]) + J.house), .4, 6);
  return { p, house };
}
// rivals' fortunes rise and fall with their companies' shares, and wander a little on their own
function rivalsAt(t, p) {
  return RIVALS.map((R, i) => {
    let nw = R.nw * Math.exp(fbm(200 + i, t, .0003, OCT_S));
    if (R.link) { const a = ASSETS[A_IDX[R.link]]; nw *= Math.pow(p[R.link] / a.p0, R.k); }
    return Math.max(1000, nw);
  });
}
/* ---------- simulated companies (v0.07) ----------
   Besides the established tycoons above, Millbrook has a steady stream of made-up companies that live like real players:
   one opens about every 6 hours, grows at a human pace (most play a little, a few a lot), moves into new areas of town as
   it gets richer, levels off where its owner stops improving (most stay small, a few get rich, like real players), and
   after a few days either sells up or (three in ten) goes bust. They're all worked out from the world clock, so every
   player sees the same ones, and they're marked as simulated on the leaderboard. */
const SIM_EVERY = 6 * 3600, SIM_LIFE = 14 * 86400;   // one opens about every 6 h (about 25 around at once); none lasts over 14 days
const SIM_MEMO = new Map();
/* v0.50: more of them, for longer, and they can be bought (42_simco.js). From 9 Dec 2026 a new one opens about every 4 hours
   (every 6 before), lives 4 to 21 days (two weeks at most before), goes bust a little less often (one in five, three in ten
   before) and can grow bigger ($30k to $12M). Their names don't repeat among those around at once. The ones that opened before
   carry on as they were. One a player buys leaves the stream then: the news says who bought it, and it's theirs from then on. */
const SIM2_AT = 3283200, SIM2_EVERY = 4 * 3600, SIM2_LIFE = 22 * 86400, SIM2_N = 100000, SIM1_END = Math.floor(SIM2_AT / SIM_EVERY);
const SIM2_SUR = SIM_SUR.concat(['Ainsley', 'Beckett', 'Calloway', 'Darrow', 'Ellery', 'Fenwick', 'Garrick', 'Hartwell', 'Ingram', 'Jessop', 'Kingsley',
  'Lockwood', 'Marlowe', 'Newbury', 'Osgood', 'Prescott', 'Quill', 'Rowntree', 'Sutton', 'Thorne', 'Upton', 'Vickery', 'Wexley', 'Yates', 'Ashby', 'Bellamy']);
const SIM2_KIND = { wood: SIM_KIND.wood.concat(['Joinery', 'Carpentry', 'Forest Products', 'Sawyers']), wheat: SIM_KIND.wheat.concat(['Provisions', 'Kitchens', 'Harvest Co.', 'Milling']),
  ore: SIM_KIND.ore.concat(['Foundry', 'Steel', 'Engineering', 'Smelting']) };
function sim2Of(n) {
  const m = n - SIM2_N, u = k => hu(1700 + k, m), pick = (a, k) => a[Math.floor(u(k) * a.length)];
  const branch = ['wood', 'wheat', 'ore'][Math.floor(u(1) * 3)], busts = u(3) < .2, born = SIM2_AT + m * SIM2_EVERY + Math.floor(u(0) * SIM2_EVERY);
  const first = pick(SIM_FIRST, 5), tag = pick(SIM_TAG, 6), style = u(7);
  const name = style < .4 ? first + tag : style < .7 ? (first + tag).toLowerCase() + (10 + Math.floor(u(8) * 89)) : first + '_' + tag;
  const NS = SIM2_SUR.length, c = (m * 97) % (NS * 8);   // 400 names in turn: no two of those around at once share one
  return { n, born, branch, busts, name, co: SIM2_SUR[c % NS] + ' ' + SIM2_KIND[branch][Math.floor(c / NS)],
    k: .2 + 1.2 * u(2) * u(2), cap: 3e4 * Math.pow(400, Math.pow(u(11), 1.3)),
    end: born + (busts ? 3600 * (10 + 140 * u(4)) : 86400 * (4 + 17 * u(4))) };
}
// every made-up company that could be open at some time in [t0, t1]
function simEach(t0, t1, fn) {
  for (let n = Math.max(0, Math.floor((t0 - SIM_LIFE) / SIM_EVERY) - 1); n <= Math.min(SIM1_END - 1, Math.floor(t1 / SIM_EVERY)); n++) fn(simOf(n));
  if (t1 >= SIM2_AT) for (let m = Math.max(0, Math.floor((t0 - SIM2_LIFE - SIM2_AT) / SIM2_EVERY) - 1); m <= Math.floor((t1 - SIM2_AT) / SIM2_EVERY); m++) fn(simOf(SIM2_N + m));
}
function simOf(n) {
  let s = SIM_MEMO.get(n); if (s) return s;
  if (n >= SIM2_N) { s = sim2Of(n); SIM_MEMO.set(n, s); if (SIM_MEMO.size > 900) SIM_MEMO.delete(SIM_MEMO.keys().next().value); return s; }
  const u = k => hu(700 + k, n), pick = (a, k) => a[Math.floor(u(k) * a.length)];
  const branch = ['wood', 'wheat', 'ore'][Math.floor(u(1) * 3)], busts = u(3) < .3, born = n * SIM_EVERY + Math.floor(u(0) * SIM_EVERY);
  const first = pick(SIM_FIRST, 5), tag = pick(SIM_TAG, 6), style = u(7);
  const name = style < .4 ? first + tag : style < .7 ? (first + tag).toLowerCase() + (10 + Math.floor(u(8) * 89)) : first + '_' + tag;
  s = { n, born, branch, busts, name, co: pick(SIM_SUR, 9) + ' ' + pick(SIM_KIND[branch], 10),
    k: .15 + .95 * u(2) * u(2),                                                     // hours played per hour: most a little, a few a lot
    cap: 2e4 * Math.pow(250, Math.pow(u(11), 1.5)),                                 // where it levels off: $20k to $5M, most nearer the bottom
    end: born + (busts ? 3600 * (5 + 100 * u(4)) : 86400 * (3 + 11 * u(4))) };       // bust within days, or sell up after 3-14 days
  SIM_MEMO.set(n, s); if (SIM_MEMO.size > 600) SIM_MEMO.delete(SIM_MEMO.keys().next().value);
  return s;
}
// net worth by hours played: about $10k after 30 min, $100k after 3 h, $1M after a long day (like the playtest bot), levelling
// off at the company's own ceiling
function simCurve(x, cap) { const nw = Math.pow(10, 3.3 + .714 * Math.log(1 + x / .3)); return nw * cap / (nw + cap); }
/* v0.11: smarter rivals. Each one makes a main product in its branch and reviews it every 6 hours: it moves to whichever
   product it can make (by its level) is selling best right then, favouring the more valuable ones, and sticks with what it
   has unless the new one is clearly better (15%). Its fortunes rise and fall with that product's prices, and it reacts to
   the news: when its product booms it runs flat out, when it slumps it cuts back. Everything comes from the world clock and
   the world's news, so every player sees the same rivals making the same choices. */
const SIM_BRANCH = { wood: 'wood', wheat: 'food', ore: 'metal' }, SIM_REVIEW = 6 * 3600, SIM_STICK = 1.15, SIM_REACT = 20, SIM_SAYS = .25;
// a good's price against normal at world time t, from the world alone (its swing and any boom or slump)
function goodsRatio(p, t) {
  let r = Math.exp(goodsNoise(p, t));
  for (let j = Math.floor((t - 300) / EV_SLOT); j <= Math.floor(t / EV_SLOT); j++)
    for (const e of slotEvent(j)) if (e.mult && e.mult[p] && e.dur && t >= e.t && t < e.t + e.dur) r *= evMultAt(e, p, t);
  return r;
}
function simBase(s, t) { return simCurve((t - s.born) / 3600 * s.k, s.cap); }
// what s is making at world time t: its plan of switches, worked out (and kept) up to t
function simProd(s, t) {
  if (!s.plan) { s.plan = [{ t: s.born, p: s.branch }]; s.reviewed = s.born; }   // every company starts with its raw material
  const until = Math.min(t, s.end);
  while (s.reviewed + SIM_REVIEW <= until) {
    const td = s.reviewed += SIM_REVIEW, cur = s.plan[s.plan.length - 1].p, L = simLevel(simBase(s, td));
    const score = p => goodsRatio(p, td) * (1 + .06 * PRODUCTS[p].ring);
    let best = cur, bs = score(cur) * SIM_STICK;
    for (const p of PIDS) if (PRODUCTS[p].branch === SIM_BRANCH[s.branch] && PRODUCTS[p].ring <= L && p !== cur) { const v = score(p); if (v > bs) { best = p; bs = v; } }
    if (best !== cur && simBase(s, td) > 5000) s.plan.push({ t: td, p: best, up: Math.round((goodsRatio(best, td) - 1) * 100) });
  }
  for (let k = s.plan.length - 1; k > 0; k--) if (s.plan[k].t <= t) return s.plan[k].p;
  return s.plan[0].p;
}
// a rival's reaction to a boom or slump in a product: one company making it says what it's doing, 20 s after the news
// (for one in four of them, so the news isn't all rivals)
function simReaction(e) {
  if (!e.mult || !e.dur || e.speed || (e.kind !== 'up' && e.kind !== 'down') || hu(781, e.j) >= SIM_SAYS) return null;
  const ps = Object.keys(e.mult); if (ps.length !== 1) return null;
  const p = ps[0], makers = simsAlive(e.t).filter(s => simProd(s, e.t) === p && simBase(s, e.t) > 20000); if (!makers.length) return null;
  const s = makers[Math.floor(hu(780, e.j) * makers.length)], P = PRODUCTS[p];
  return { t: e.t + SIM_REACT, j: -1, kind: e.kind, jumps: [],
    text: e.kind === 'up' ? `${s.co} runs its ${P.bld} day and night while ${P.name.toLowerCase()} prices are high` : `${s.co} cuts back on ${P.name.toLowerCase()} until prices recover` };
}
function simHoursTo(nw, cap) { if (nw >= cap * .9) return Infinity; const raw = nw * cap / (cap - nw); return .3 * (Math.exp((Math.log10(raw) - 3.3) / .714) - 1); }
function simNw(s, t) {
  if (t < s.born || t >= s.end) return 0;
  // v0.11: its fortunes follow its main product's prices (its slower swings, about ±10%)
  const p = simProd(s, t), k = 300 + 3 * PIDS.indexOf(p), fortune = Math.exp(2.5 * (.03 * vn(k + 1, t, 80) + .035 * vn(k + 2, t, 320)));
  let nw = simBase(s, t) * fortune * Math.exp(fbm(900 + s.n % 61, t, .0005, OCT_F));
  if (s.busts && s.end - t < 7200) nw *= Math.max(.05, (s.end - t) / 7200);   // a failing company slides for its last two hours
  return Math.max(800, nw);
}
function simLevel(nw) { let L = 1; while (L < MAX_LEVEL && nw >= LEVELS[L + 1].nw) L++; return L; }
function simsAlive(t) {
  const out = [];
  simEach(t, t, s => { if (t >= s.born && t < s.end && !simGone(s, t)) out.push(s); });   // v0.50: not one a player has bought
  return out;
}
// the simulated companies right now, with their net worth and level (kept for 5 s: the leaderboard reads it often)
let SIM_NOW = { t: -1, list: [] };
function simBoard(t) {
  t = Math.floor(t / 5) * 5; if (SIM_NOW.t === t) return SIM_NOW.list;
  const list = simsAlive(t).map(s => { const nw = simNw(s, t); return { name: s.name, co: s.co, nw, lv: simLevel(nw), sim: true }; });
  SIM_NOW = { t, list }; return list;
}
// their news: opening, each new area of town, and selling up or going bust
const SIM_AREA = { 2: 'grows into Market Row', 3: 'builds in the Industrial Park', 4: 'moves up to Gold Hill' };
function simEventsBetween(t0, t1) {
  const out = [];
  simEach(t0, t1, s => {
    if (s.end < t0 || s.born > t1) return;
    const b = simBuyOf(s), ev = (t, text, kind) => { if (t >= t0 && t <= t1 && !(b && t > b.wt)) out.push({ t, j: -1, text, kind, jumps: [], sim: s.n }); };   // v0.50: none after it's bought
    ev(s.born, `New in town: ${s.co} opens on Main Street`, 'info');
    simProd(s, t1);   // v0.11: its product switches
    for (let k = 1; k < s.plan.length; k++) { const x = s.plan[k]; ev(x.t, `${s.co} switches to ${PRODUCTS[x.p].name.toLowerCase()}${x.up >= 3 ? `: prices are up ${x.up}%` : ''}`, 'info'); }
    for (let L = 2; L <= MAX_LEVEL; L++) {
      const h = simHoursTo(LEVELS[L].nw * 1.02, s.cap); if (!Number.isFinite(h)) break;
      const t = s.born + Math.round(h / s.k * 3600);
      if (t < s.end - (s.busts ? 7200 : 0)) ev(t, `${s.co} ${SIM_AREA[L]}`, 'up');
    }
    ev(s.end, s.busts ? `${s.co} goes bust` : `${s.name} sells ${s.co} and retires`, s.busts ? 'down' : 'info');
    if (b && b.wt >= t0 && b.wt <= t1 && b.wt < s.end) out.push(simBuyEvent(s, b));
  });
  return out;
}

// goods: shared price swings (about ±4%) and any news that is boosting or cutting prices or production speed
function goodsNoise(p, t) { const s = 300 + 3 * PIDS.indexOf(p); return .025 * vn(s, t, 20) + .03 * vn(s + 1, t, 80) + .035 * vn(s + 2, t, 320); }
// v0.11: a boom or slump eases as it goes on (rivals pile in to sell at the high price, or stop making a good that's gone
// cheap): by the time it ends, half of it is gone
const EV_EASE = .5;
function evMultAt(e, q, t) { return 1 + (e.mult[q] - 1) * (1 - EV_EASE * clamp((t - e.t) / e.dur, 0, 1)); }
function goodsAt(t, evs) {
  const noise = {}, mult = {}, speed = {};
  PIDS.forEach(p => { noise[p] = goodsNoise(p, t); });
  for (let n = evs.length - 1; n >= 0; n--) {
    const e = evs[n]; if (e.t > t) continue; if (t - e.t > 300) break;
    if (!e.dur || t >= e.t + e.dur) continue;
    if (e.mult) for (const q in e.mult) mult[q] = (mult[q] || 1) * evMultAt(e, q, t);
    if (e.speed) for (const q in e.speed) speed[q] = (speed[q] || 1) * e.speed[q];
  }
  return { noise, mult, speed };
}
// everything at once, for tests and anyone checking that two devices agree
function worldSnapshot(t) {
  t = Math.floor(t);
  const evs = eventsBetween(t - EV_KEEP, t), m = marketAt(t, evs), g = goodsAt(t, evs), r = rivalsAt(t, m.p), f = (x, d) => +x.toFixed(d);
  const o = { t, prices: {}, house: f(m.house, 5), rivals: r.map(x => Math.round(x)), goods: {}, news: evs.filter(e => e.text).slice(-5).map(e => e.text) };
  for (const k in m.p) o.prices[k] = f(m.p[k], 2);
  for (const p of PIDS) o.goods[p] = [f(g.noise[p], 5), f(g.mult[p] || 1, 4), f(g.speed[p] || 1, 4)];
  return o;
}

/* ---------- keeping the live world up to date ---------- */
// WS is what the game reads: S.assets, S.house and S.rivals point at its parts (they're never saved).
const WS = { ready: false, sec: null, evs: [], evFrom: 0, evTo: -1, assets: {}, house: { i: 1, h10: [], h60: [], h300: [] }, rivals: RIVALS.map(r => ({ name: r.name, nw: r.nw })),
  noise: {}, mult: {}, speed: {}, i10: 0, i60: 0, lastNews: -1 };
for (const a of ASSETS) WS.assets[a.t] = { p: a.p0, h10: [], h60: [], h300: [] };   // v0.42: h300, a day in 5-minute steps
function attachWorld() { if (!WS.ready) worldReset(); S.assets = WS.assets; S.house = WS.house; S.rivals = WS.rivals; }
// keep the event list covering [now − EV_KEEP, now]
function worldEventsTo(t) {
  const from = t - EV_KEEP;
  if (from < WS.evFrom || t < WS.evTo || t - WS.evTo > EV_KEEP) { WS.evs = eventsBetween(from, t); WS.evFrom = from; WS.evTo = t; return; }
  if (t > WS.evTo) { for (const e of eventsBetween(WS.evTo + 1e-6, t)) WS.evs.push(e); WS.evTo = t; }
  let n = 0; while (n < WS.evs.length && WS.evs[n].t < from) n++;
  if (n) WS.evs.splice(0, n);
  WS.evFrom = from;
}
// start over at the current world time: events, the 1-hour and 4-hour charts, today's prices
function worldReset() {
  const s = Math.floor(WT);
  WS.ready = true; WS.sec = null; WS.evFrom = Infinity; worldEventsTo(s);
  for (const a of ASSETS) { WS.assets[a.t].h10 = []; WS.assets[a.t].h60 = []; WS.assets[a.t].h300 = []; }
  WS.house.h10 = []; WS.house.h60 = []; WS.house.h300 = [];
  const fill = (key, step, n) => { const top = Math.floor(s / step); for (let k = n - 1; k >= 0; k--) { const m = marketAt((top - k) * step, WS.evs); for (const a of ASSETS) WS.assets[a.t][key].push(+m.p[a.t].toPrecision(6)); WS.house[key].push(+m.house.toPrecision(6)); } };
  fill('h10', 10, 360); fill('h60', 60, 240); fill('h300', 300, 288);
  WS.i10 = Math.floor(s / 10); WS.i60 = Math.floor(s / 60); WS.i300 = Math.floor(s / 300);
  worldTick();
}
// once a world second: today's prices, rivals, goods swings and news effects; a chart point every 10 s and 60 s
function worldTick() {
  const s = Math.floor(WT);
  if (s === WS.sec) return;
  WS.sec = s;
  worldEventsTo(s);
  const m = marketAt(s, WS.evs), g = goodsAt(s, WS.evs), r = rivalsAt(s, m.p);
  for (const a of ASSETS) WS.assets[a.t].p = m.p[a.t];
  WS.house.i = m.house;
  r.forEach((nw, i) => { WS.rivals[i].nw = nw; });
  WS.noise = g.noise; WS.mult = g.mult; WS.speed = g.speed;
  const push = (arr, v, max) => { arr.push(+v.toPrecision(6)); if (arr.length > max) arr.shift(); };
  if (Math.floor(s / 10) > WS.i10) { WS.i10 = Math.floor(s / 10); for (const a of ASSETS) push(WS.assets[a.t].h10, m.p[a.t], 360); push(WS.house.h10, m.house, 360); }
  if (Math.floor(s / 60) > WS.i60) { WS.i60 = Math.floor(s / 60); for (const a of ASSETS) push(WS.assets[a.t].h60, m.p[a.t], 240); push(WS.house.h60, m.house, 240); }
  if (Math.floor(s / 300) > WS.i300) { WS.i300 = Math.floor(s / 300); for (const a of ASSETS) push(WS.assets[a.t].h300, m.p[a.t], 288); push(WS.house.h300, m.house, 288); }
  const last = worldNews(1)[0];
  if (last && last.wt !== WS.lastNews) { const first = WS.lastNews < 0; WS.lastNews = last.wt; if (!first && LOG.onNews) LOG.onNews(last.text, last.kind); }
}
// the latest world headlines, newest first
function worldNews(n) { const out = []; for (let k = WS.evs.length - 1; k >= 0 && out.length < n; k--) { const e = WS.evs[k]; if (e.text && e.t <= WT) out.push({ text: e.text, kind: e.kind, wt: e.t }); } return out; }

/* ---------- the world clock ---------- */
// Ask the server what time it is (the Date header of this page; static files cost nothing on Cloudflare). If this device's
// clock is more than 2 s out, use the server's. Offline earnings use this clock too, so moving a device's clock doesn't pay.
let clockSynced = false;
const clockReady = (async () => {
  try {
    if (!/^https?:$/.test(location.protocol)) return;
    const t0 = Date.now(), r = await fetch(location.href, { method: 'HEAD', cache: 'no-store' }), t1 = Date.now();
    const d = Date.parse(r.headers.get('Date') || ''); if (!d) return;
    const off = d + 500 - (t0 + t1) / 2;   // the header is to the second: aim for the middle of it
    if (Math.abs(off) > 2000) CLOCK_OFF = off;
    clockSynced = true;
  } catch (e) {}
})();
