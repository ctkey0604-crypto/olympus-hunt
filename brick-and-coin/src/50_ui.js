'use strict';
/* ============================================================================
   UI — top bar, side panel, menus (production web, market, stocks, leaderboard),
   start screen, toasts and the news ticker.
   ========================================================================== */
const $ = s => document.querySelector(s);
const UI = { investTab: 'portfolio', sel: null, sheet: false, modal: null, sideSig: '', modalSig: '', webSel: null, stockSel: 'MB10', stockTF: '1h', mktFilter: 'mine', confirm: '', startPick: 'wood', tpage: 'home', helpPg: 0, mtab: 'help', lbTab: 'all' };

/* ---------- formatting ---------- */
// v0.31: short money for tight spots ("$563k", "$1.2M")
function moneyS(n) { const a = Math.abs(n); return a >= 1e6 ? money(n).replace(/\.?0+([MB])$/, '$1') : a >= 1e4 ? (n < 0 ? '−' : '') + '$' + Math.round(a / 1e3) + 'k' : a >= 1e3 ? (n < 0 ? '−' : '') + '$' + (a / 1e3).toFixed(1).replace(/\.0$/, '') + 'k' : money(n, false); }
function money(n, cents) {
  const neg = n < 0; n = Math.abs(n); let s;
  if (n >= 1e9) s = (n / 1e9).toFixed(2) + 'B';
  else if (n >= 1e6) s = (n / 1e6).toFixed(2) + 'M';
  else if (n >= 100 || cents === false) s = Math.round(n).toLocaleString('en-US');
  else s = n.toFixed(n < 10 ? 2 : 1);
  return (neg ? '−' : '') + '$' + s;
}
function qty(n) { n = n || 0; return n >= 1000 ? Math.round(n).toLocaleString('en-US') : String(Math.round(n * 10) / 10); }
function pctTxt(x) { const s = x * 100, a = Math.abs(s); return (s >= 0 ? '+' : '−') + a.toFixed(a < 10 ? 1 : 0) + '%'; }
function changeOf(arr, n) { if (!arr || arr.length < 2) return 0; const a = arr[Math.max(0, arr.length - 1 - n)], b = arr[arr.length - 1]; return b / a - 1; }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function rateTxt(x) { return (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10) + '/min'; }

/* ---------- per-minute numbers ---------- */
function cyclesPerMin(p, lv, mult) { return 60 / PRODUCTS[p].sec * lv * mult; }
// Inputs you make yourself count at the market's sell price (what they'd fetch). Inputs you don't make count at the
// buy price, since the building has to buy them (v0.04: before, a factory buying everything could show a profit while losing money).
function inputPrice(q, act = activeProducts()) { return act.has(q) ? price(q) : buyPrice(q, factoryMarkup()); }
function estProfit(p, lv = 1, mult = 1) {
  const P = PRODUCTS[p], c = cyclesPerMin(p, lv, mult), act = activeProducts();
  let v = c * P.out * price(p); for (const q in P.rec) v -= c * P.rec[q] * inputPrice(q, act);
  return v - UPKEEP[tierOf(p)] * lv;
}
function lotMult() { return efficiency() * boostMult() * rushMult(); }   // (v0.52: and a Rush)
function recipeHTML(p, small) {
  const P = PRODUCTS[p], sz = small ? 18 : 36;
  if (P.raw) return `<span class="muted">Needs no materials</span> → makes ${P.out} ${iconImg(p, sz, P.name)}`;
  return 'Uses ' + Object.keys(P.rec).map(q => `${P.rec[q]} ${iconImg(q, sz, PRODUCTS[q].name)}`).join(' + ') + ` → makes ${P.out} ${iconImg(p, sz, P.name)}`;
}
function recipeText(p) { const P = PRODUCTS[p]; if (P.raw) return `Needs no materials · makes ${P.name}`; return 'Uses ' + Object.keys(P.rec).map(q => `${P.rec[q]} ${PRODUCTS[q].name}`).join(' + ') + ` → makes ${P.out} ${P.name}`; }

/* ---------- live values: any element with data-live="key:arg" is refreshed every tick ---------- */
const LIVE = {
  inv: p => qty(S.inv[p]),
  price: p => money(price(p)),
  bprice: p => money(buyPrice(p)),
  // v0.20: what a building would add to the company's long-run profit, its own effect on prices counted
  stars: p => starTxt(p),   // v0.21: quality, and what a building makes in bulk for your own factories
  qual: p => quality(p) < .05 ? `none yet: up to +${Math.round(QUAL_BONUS[tierOf(p)] * lmQual() * 100)}% when its materials are your own` : `${starTxt(p)} +${Math.round(qualBonus(p) * 100)}% on its price`,
  feed: p => { const B = bulkMult(p); return B > 1 ? `×${Math.round(B * 10) / 10} · ${qty(feedOf(p))} ready` : lineOutRate(p) > 0 ? `${qty(feedOf(p))} ready for your lines` : `from Level ${BULK_LEVEL.findIndex(x => x > 0)}`; },
  gain(p) { const v = buildGain(p); return { text: (v >= 0 ? '+' : '') + money(v) + '/min', cls: v >= 0 ? 'olive' : 'red' }; },
  rgain(arg) { const [i, p] = arg.split('|'), v = UI.repAll ? lotsOf(S.lots[+i].b).length && repAllGain(S.lots[+i].b, p) : steadyGain(+i, p, 1); return { text: (v >= 0 ? '+' : '') + money(v) + '/min', cls: v >= 0 ? 'olive' : 'red' }; },
  upall() { const P = upgradeAllPlan(); return P.lots.length ? `${P.lots.length} building${P.lots.length === 1 ? '' : 's'} · ${money(P.cost, false)}` : 'nothing to afford yet'; },
  est(arg) { const [p, lv, own] = arg.split('|'); const v = estProfit(p, +lv, own ? lotMult() : boostMult()); return { text: (v >= 0 ? '+' : '') + money(v) + '/min', cls: v >= 0 ? 'olive' : 'red' }; },
  prog(i, el) { const l = S.lots[i]; el.style.width = (l && l.running ? Math.min(100, l.prog * 100) : 0) + '%'; },
  status(i) {
    const l = S.lots[i]; if (!l) return '';
    if (l.stall) return { text: (l.stall === 'storage full' ? 'Stopped: storage full. Sell some, or set output to Auto.' : 'Waiting: ' + l.stall + '.') + ' No upkeep while it waits.', cls: 'status bad' };
    const e = efficiency();
    if (e < 1) return { text: `Running slow: over your factory limit (${Math.round(e * 100)}% speed)`, cls: 'status warn' };
    return { text: 'Running' + (boostPct() > 0 ? ` · startup boost +${boostPct()}%` : ''), cls: 'status ok' };
  },
  rate(i) { const l = S.lots[i]; if (!l) return ''; return rateTxt(cyclesPerMin(l.b, l.lv, lotMult()) * PRODUCTS[l.b].out) + ' ' + PRODUCTS[l.b].name; },
  uses(i) { const l = S.lots[i]; if (!l) return ''; const P = PRODUCTS[l.b]; if (P.raw) return 'no materials'; const c = cyclesPerMin(l.b, l.lv, lotMult()); return Object.keys(P.rec).map(q => rateTxt(c * P.rec[q]) + ' ' + PRODUCTS[q].name).join(', '); },
  lvv: () => money(levelValue(), false),
  lvbar(_, el) { const L = S.level; if (L >= TOP_LEVEL) { el.style.width = '100%'; return; } const a = LEVELS[L].nw, b = LEVELS[L + 1].nw; el.style.width = clamp((levelValue() - a) / (b - a), 0, 1) * 100 + '%'; },
  nw: () => money(netWorth(), false),
  capt: () => `${capUsed()} / ${capMax()}`, wht: () => `${qty(whUsed())} / ${whMax()}`,
  capbar(_, el) { el.style.width = Math.min(100, capUsed() / capMax() * 100) + '%'; el.classList.toggle('over', capUsed() > capMax()); },
  whbar(_, el) { el.style.width = Math.min(100, whUsed() / whMax() * 100) + '%'; el.classList.toggle('over', whUsed() >= whMax()); },
  ppm() { const v = profitMade(); return { text: (v >= 0 ? '+' : '') + money(v) + '/min', cls: v >= 0 ? 'olive' : 'red' }; },
  upkeep() { let u = 0; for (const l of S.lots) if (l && l.b !== 'hq' && !l.stall) u += upkeepPerMin(l); return money(u) + '/min'; },
  bupkeep(i) { const l = S.lots[i]; if (!l) return ''; return l.stall ? 'paused while it waits' : money(upkeepPerMin(l)) + '/min'; },
  spark(p, el) { el.setAttribute('d', sparkPath(S.market[p].hist, 90, 24)); },
  mchg(p) { const c = changeOf(S.market[p].hist, 59); return { text: pctTxt(c), cls: c >= 0 ? 'olive' : 'red' }; },
  crowd(p) {   // v0.07: what the other players are doing to a price; v0.11: and an Auto product waiting for a better price
    const m = crowdOthersMult(p) - 1, held = S.market[p].hold && (S.inv[p] || 0) >= 1, c = Math.abs(m) < .01 ? '' : ' · players ' + pctTxt(m);
    return { text: c + (held ? ' · holding for a better price' : ''), cls: held ? 'gold' : m < 0 ? 'red' : 'olive' };
  },
  aprice: t => money(S.assets[t].p),
  acap: t => { const a = asset(t); return a.shares ? money(a.shares * S.assets[t].p, false) : '—'; },   // v0.33: what the company is worth
  aprof: t => { const a = asset(t); return a.shares && a.yld ? money(a.shares * S.assets[t].p * a.yld / ASSET_PAYOUT) + '/min' : '—'; },
  achg(arg) { const [t, w] = arg.split('|'); const A = S.assets[t]; const c = w === '1d' ? changeOf(A.h300 || [], 287) : w === '4h' ? changeOf(A.h60, 239) : w === '10m' ? changeOf(A.h10, 59) : changeOf(A.h10, 359); return { text: pctTxt(c), cls: c >= 0 ? 'olive' : 'red' }; },
  hq: t => { const h = S.hold[t]; return h && h.q > 0 ? (h.q < 1 ? h.q.toFixed(4) : qty(h.q)) : '0'; },
  hval: t => { const h = S.hold[t]; return money(h ? h.q * S.assets[t].p : 0); },
  hpl(t) { const h = S.hold[t]; if (!h || h.q <= 0) return { text: '—', cls: 'muted' }; const v = h.q * S.assets[t].p - h.cost; return { text: (v >= 0 ? '+' : '') + money(v) + ' (' + pctTxt(v / h.cost) + ')', cls: v >= 0 ? 'olive' : 'red' }; },
  pval: () => money(portfolioValue()),
  ppl() { let v = 0, c = 0; for (const t in S.hold) { v += S.hold[t].q * S.assets[t].p; c += S.hold[t].cost; } const d = v - c; if (!c) return { text: '—', cls: 'muted' }; return { text: (d >= 0 ? '+' : '') + money(d), cls: d >= 0 ? 'olive' : 'red' }; },
  divh() { let d = 0; for (const t in S.hold) d += S.hold[t].q * S.assets[t].p * asset(t).yld * 60; return money(d) + '/hr'; },
  mood() { const c = changeOf(S.assets.MB10.h10, 59); return c > .004 ? { text: 'Rising', cls: 'olive' } : c < -.004 ? { text: 'Falling', cls: 'red' } : { text: 'Calm', cls: 'muted' }; },
  cash: () => money(S.cash, false),
  pv: k => money(propValue(+k), false), prent: k => money(propRent(+k)) + '/min', pbp: k => money(propBuyPrice(+k), false), psp: k => money(propSellPrice(+k), false),
  pback: k => { const h = (S.props[+k].own ? propValue(+k) : propBuyPrice(+k)) / propRent(+k) / 60; return h < 10 ? h.toFixed(1) + ' hours of rent' : Math.round(h) + ' hours of rent'; },
  pyld: k => (propRent(+k) * 60 / propValue(+k) * 100).toFixed(1) + '% of its value per hour',
  pgain(k) { k = +k; const p = S.props[k]; if (!p.own) return ''; const v = propSellPrice(k) - p.paid; return { text: (v >= 0 ? '+' : '') + money(v, false), cls: v >= 0 ? 'olive' : 'red' }; },
  hchg(w) { const H = S.house; const c = w === '1d' ? changeOf(H.h300 || [], 287) : w === '4h' ? changeOf(H.h60, 239) : w === '10m' ? changeOf(H.h10, 59) : changeOf(H.h10, 359); return { text: pctTxt(c), cls: c >= 0 ? 'olive' : 'red' }; },
  revalue: () => money(propertyValue(), false), rerent: () => money(rentPerMin()) + '/min',
  loan: () => loanOf() ? `${money(loanOf(), false)} · ${money(loanOf() * LOAN_RATE)}/min interest` : 'nothing', loanroom: () => money(loanRoom(), false),   // v0.23
  lmgoods(arg) { const [id, p] = arg.split('|'), L = LANDMARKS.find(x => x.id === id), need = L && lmNeed(L); if (!need) return ''; const got = lmPart(id).goods[p] || 0, left = need.goods[p] - got; const ob = lmOwnBought(p), have = ob.own + ob.bought; return { text: left <= 0 ? 'all in' : `${qty(got)} in · ${qty(Math.floor(Math.min(have, left)))} ready of ${qty(left)} more`, cls: left <= 0 ? 'olive' : have >= left ? 'olive' : have >= 1 ? 'gold' : 'muted' }; },
  gbar(a, el) { const P = goalProgress(curGoal(mainCo())); el.style.width = P ? clamp(P.have / P.need, 0, 1) * 100 + '%' : '0'; },   // v0.31
  gprog() { const P = goalProgress(curGoal(mainCo())); return P ? `${money(P.have, false)} of ${money(P.need, false)}: what the company’s worth, plus all you’ve put into your HQ, storage, research and landmarks` : ''; },
  ghint() { return hintTxt(saveHint()); },
  // v0.45: the landmark checklist: each row's status, and the button saying what a tap puts in (or why nothing)
  lmstat(arg) {
    const [id, p] = arg.split('|'), L = LANDMARKS.find(x => x.id === id), need = L && lmNeed(L); if (!need) return '';
    const part = lmPart(id), pv = lmPreview(id);
    if (!p) { const left = need.cash - part.cash; return left <= Math.max(.5, need.cash * 1e-9) ? { text: '✓ in', cls: 'olive' } : pv.cash >= 1 ? { text: `ready: ${money(pv.cash, false)}`, cls: 'gold' } : { text: S.cash < 1 ? `no cash in ${S.company}` : 'its share is in', cls: 'dim' }; }
    const left = need.goods[p] - (part.goods[p] || 0); if (left <= 0) return { text: '✓ in', cls: 'olive' };
    if (pv.goods[p]) return { text: `ready: ${qty(pv.goods[p])}`, cls: 'gold' };
    return { text: 'make or buy more', cls: 'dim' };
  },
  lmnum(arg) { const [id, p] = arg.split('|'), L = LANDMARKS.find(x => x.id === id), need = L && lmNeed(L); if (!need) return ''; const part = lmPart(id);
    return p ? `${qty(Math.min(part.goods[p] || 0, need.goods[p]))} of ${qty(need.goods[p])}` : `${money(part.cash, false)} of ${money(need.cash, false)}`; },
  lmcbar(id, el) { const L = LANDMARKS.find(x => x.id === id), need = L && lmNeed(L); if (!need) return; el.style.width = clamp(lmPart(id).cash / need.cash, 0, 1) * 100 + '%'; },
  lmbtn(id, el) {
    const L = LANDMARKS.find(x => x.id === id), pv = L && lmPreview(id); if (!pv) return '';
    if (pv.full) { el.dataset.block = ''; return 'Finish this stage'; }
    const g = Object.keys(pv.goods).map(p => `${qty(pv.goods[p])} ${PRODUCTS[p].name}`), parts = [...g, pv.cash >= 1 ? money(pv.cash, false) : ''].filter(Boolean);
    if (!parts.length) { el.dataset.block = lmWhyNot(L); return 'Nothing to put in yet'; }
    el.dataset.block = ''; return 'Put in ' + (parts.length > 2 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts.join(' and '));
  },
  lmbar(arg, el) { const [id, p] = arg.split('|'), L = LANDMARKS.find(x => x.id === id), need = L && lmNeed(L); if (!need) return; el.style.width = clamp((lmPart(id).goods[p] || 0) / need.goods[p], 0, 1) * 100 + '%'; },
  lmcash: id => { const L = LANDMARKS.find(x => x.id === id), need = L && lmNeed(L); const left = need ? need.cash - lmPart(id).cash : 0; return need ? `${money(lmPart(id).cash, false)} of ${money(need.cash, false)}${left > .5 ? ` · ${money(left, false)} to go` : ''}` : ''; },   // v0.44: rounding showed a short stage as full
  goalbar(_, el) { el.style.width = '0%'; },
};
function updateLive(root) {
  if (!root) return;
  for (const el of root.querySelectorAll('[data-live]')) {
    const s = el.dataset.live, i = s.indexOf(':'), k = i < 0 ? s : s.slice(0, i), a = i < 0 ? '' : s.slice(i + 1);
    const f = LIVE[k]; if (!f) continue;
    const v = f(a, el); if (v == null) continue;
    const text = typeof v === 'string' ? v : v.text;
    if (el.textContent !== text) el.textContent = text;
    if (typeof v === 'object' && v.cls != null) { const base = el.dataset.base || ''; const c = (base + ' ' + v.cls).trim(); if (el.className !== c) el.className = c; }
  }
  for (const el of root.querySelectorAll('[data-cost]')) {   // not .disabled: an unaffordable button still takes the tap and answers with a "no" sound
    const off = !!el.dataset.block || S.cash < +el.dataset.cost;
    if (el.classList.contains('off') !== off) { el.classList.toggle('off', off); el.setAttribute('aria-disabled', off); }
  }
}
function sparkPath(h, w, ht) {
  if (!h || h.length < 2) return '';
  let lo = Infinity, hi = -Infinity; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const span = hi - lo || 1; let d = '';
  h.forEach((v, i) => { const x = (i / (h.length - 1) * w).toFixed(1), y = (ht - 2 - (v - lo) / span * (ht - 4)).toFixed(1); d += (i ? 'L' : 'M') + x + ' ' + y; });
  return d;
}

/* ---------- top bar ---------- */
function updateTop() {
  $('#coName').textContent = S.company; renderCobar();
  { const t = `LV ${S.level}<span class="lv-area"> · ${LEVELS[S.level].name.toUpperCase()}</span>`, e = $('#lvChip'); if (e.dataset.t !== t) { e.dataset.t = t; e.innerHTML = t; } }   // v0.53: phones show just the level, so the name has room
  const bc = $('#boostChip'), bp = boostPct(); bc.hidden = bp <= 0; if (bp > 0) bc.textContent = `Startup boost +${bp}%`;
  $('#cash').textContent = money(S.cash, false); $('#cash').style.color = S.cash < 0 ? 'var(--pink)' : '';   // red when in debt
  const v = profitMade(), pp = $('#ppm'); pp.textContent = (v >= 0 ? '+' : '') + (isPhone() ? moneyS(v) + '/min' : money(v) + '/min profit'); pp.className = v >= 0 ? 'olive' : 'red';
  const nw = netWorth(); $('#nw').textContent = money(nw, false);
  const L = S.level, bar = $('#lvBar');
  if (L < TOP_LEVEL) { const a = LEVELS[L].nw, b = LEVELS[L + 1].nw; const lv = levelValue(); bar.style.width = clamp((lv - a) / (b - a), 0, 1) * 100 + '%'; $('#lvNext').textContent = `Level ${L + 1}: ${money(lv, false)} of ${money(b, false)}`; $('#lvShort').textContent = `Level ${L + 1}: ${moneyS(lv)} of ${moneyS(b)}`; $('#lvPl').innerHTML = `<i>LV ${L + 1}: </i>${Math.floor(clamp((lv - a) / (b - a), 0, 1) * 100)}%`; }
  else { bar.style.width = '100%'; $('#lvNext').textContent = `Level ${TOP_LEVEL}: the Tycoon of Millbrook`; $('#lvShort').textContent = `Level ${TOP_LEVEL}: Tycoon`; $('#lvPl').textContent = 'Tycoon'; }
  $('#lvBarWrap').setAttribute('aria-label', 'Progress to next level');
  $('#cap').textContent = `${capUsed()} / ${capMax()}`; $('#capPl').textContent = `${capUsed()}/${capMax()}`;   // v0.54: phones have room for the numbers, not the words
  { const ob = document.querySelector('#nav [data-act=orders]'); if (ob) { const on = ordersOpen(), n = on && mainCo().orders ? mainCo().orders.list.filter(o => !o.took && !o.seen && WT <= o.due).length : 0;   /* v0.31: open, not taken, not seen (it counted every one since you last looked) */ ob.classList.toggle('dim', !on); let bd = ob.querySelector('.badge'); if (n && !bd) { bd = document.createElement('i'); bd.className = 'badge'; ob.appendChild(bd); } if (bd) { if (n) bd.textContent = n; else bd.remove(); } } }   // v0.22
  const cb = $('#capBar'); cb.style.width = Math.min(100, capUsed() / capMax() * 100) + '%'; cb.classList.toggle('over', capUsed() > capMax());
  // v0.09: say what needs doing: over the limit, factories waiting for materials, or an HQ that's full
  const waiting = S.lots.filter(l => l && l.b !== 'hq' && l.stall && l.stall !== 'storage full').length, note = $('#capNote');
  note.textContent = capUsed() > capMax() ? `Over the limit: all factories at ${Math.round(efficiency() * 100)}% speed`
    : waiting ? `${waiting} waiting for materials: tap to see`
    : capUsed() >= capMax() && !hqMaxed() ? `Full: ${hqQuote(1).slots > 1 ? `+${hqQuote(1).slots} at your HQ` : 'add a slot'}, ${money(hqUpgradeCost())}`
    : 'one per building level';
  note.classList.toggle('red', capUsed() > capMax() || waiting > 0);
  $('#wh').textContent = `${qty(whUsed())} / ${whMax()}`; $('#whPl').textContent = whMax() < 1000 ? `${Math.floor(whUsed())}/${whMax()}` : `${Math.floor(whUsed() / whMax() * 100)}%`;
  const wb = $('#whBar'); wb.style.width = Math.min(100, whUsed() / whMax() * 100) + '%'; wb.classList.toggle('over', whUsed() >= whMax());
}

/* ---------- side panel ---------- */
function sideView() {
  if (!UI.sel) return homeView();
  const i = UI.sel.i;
  if (i >= 200) return lmView(i - 200);   // v0.23
  if (i >= 100) return propView(i - 100);
  const l = S.lots[i];
  if (l && l.b === 'hq') return hqView();
  if (l) return UI.rep === i ? replaceView(i, l) : bldView(i, l);
  if (!lotUnlocked(i)) return lockedView(i);
  return emptyView(i);
}
function homeView() {
  const g = curGoal(mainCo()), act = activeProducts(), sub = S !== mainCo();   // v0.19: goals are your first company's
  const sig = `home|${S.company}|${S.goal}|${g ? g.id : ''}|${Object.keys(S.unlocked).join()}|${[...act].join()}|${JSON.stringify(S.flow)}`;
  const prods = PIDS.filter(p => S.unlocked[p]).map(p => `
    <div class="prow">${iconImg(p, 36)}<div class="nm"><b>${PRODUCTS[p].name} ${act.has(p) && stars(p) >= 0 ? `<span class="stars" data-live="stars:${p}"></span>` : ''}</b><span>${act.has(p) ? 'Have' : 'Not built yet · have'} <b data-live="inv:${p}"></b> · <b data-live="price:${p}"></b></span></div>
    ${flowSeg(p, true)}</div>`).join('');
  return { sig, html: `
    ${sub ? `<section class="card"><h3>${esc(S.company)}</h3><p>One of your companies. While you’re here you run it, at full speed. The others run as fast as their managers: half speed with none, up to full speed with a ★★★ Director.</p><button class="btn small" type="button" data-act="group">Your companies</button></section>`
    : `<section class="card"><h3>Goal ${S.goal < GOALS.length ? `<span class="muted">${S.goal + 1} of ${GOALS.length}</span>` : ''}</h3>
      ${g ? `<p>${noKeys(g.text)}</p>${g.lv || g.nw ? `<div class="bar"><i data-live="gbar"></i></div><span class="muted" style="font-size:12px" data-live="gprog"></span>` : ''}
        <span class="muted" style="font-size:12px" data-live="ghint"></span><span class="chip gold" style="align-self:flex-start">Reward ${money(g.reward, false)}</span>` : '<p>Every goal done. You run Millbrook now.</p>'}</section>`}
    <section class="card"><h3>Your products <span class="muted">${act.size} of ${MAX_ACTIVE_PRODUCTS} running</span></h3>${prods}
      <p class="muted" style="font-size:12px">Auto keeps what your own factories need and sells the rest, but holds it back while the price is well below normal and sells it once the price recovers. Sell sells everything. Keep stores it all.</p></section>
    <section class="card"><h3>How to play</h3>
      <p class="tip">Tap an <b>empty lot</b> to build. Tap a <b>building</b> to upgrade it. Drag the map to look around${isTouch() ? ', with two fingers to zoom' : ''}. The <b>hammer</b> at the bottom right tears buildings down.</p>
      <p class="tip">Open <b>Production</b> to unlock new products, <b>Market</b> to trade goods, <b>Invest</b> for stocks and real estate.</p>
      <p class="tip">Grow your <b>company</b> to open new areas of town and deeper products.</p></section>` };
}
function flowSeg(p, compact) {
  const f = flowOf(p);
  return `<div class="seg" role="group" aria-label="What to do with ${PRODUCTS[p].name}">${['auto', 'sell', 'keep'].map(v =>
    `<button type="button" data-act="flow" data-p="${p}" data-v="${v}" aria-pressed="${f === v}">${v === 'auto' ? 'Auto' : v === 'sell' ? 'Sell' : 'Keep'}</button>`).join('')}</div>`;
}
const LIMIT_TXT = `Product limit ${MAX_ACTIVE_PRODUCTS}/${MAX_ACTIVE_PRODUCTS}: tear down another product first`;
function emptyView(i) {
  const act = activeProducts();
  const list = PIDS.filter(p => S.unlocked[p]);
  const full = !hqRoom(), sig0 = `empty|${i}|${list.join()}|${[...act].join()}|${S.level}|${full ? capMax() + ',' + S.hqLv : ''}`;
  const best = bestPick(list, act);
  const cards = list.map(p => {
    const c = buildCost(p), blocked = !act.has(p) && act.size >= MAX_ACTIVE_PRODUCTS;
    return `<div class="bcard"><img class="px" src="${buildingPreview(p)}" alt="">
      <div class="info"><b>${PRODUCTS[p].bld} ${p === best ? '<span class="chip gold">Best pick</span>' : ''}</b><span>${recipeText(p)}</span>
      <span>${rateTxt(cyclesPerMin(p, 1, boostMult()) * PRODUCTS[p].out)} · upkeep ${money(UPKEEP[tierOf(p)])}/min</span>
      <span>Adds about <b data-live="gain:${p}" data-base=""></b> in the long run</span></div>
      <div class="act">${blocked ? `<span class="why">${LIMIT_TXT}</span>` : '<span></span>'}
      <button class="btn small" type="button" data-act="build" data-p="${p}" data-cost="${c}" ${blocked ? `data-block="${LIMIT_TXT}"` : full ? `data-block="${HQ_FULL}"` : ''}>Build ${money(c, false)}</button></div></div>`;
  }).join('');
  const sig = sig0 + '|' + best;
  return { sig, html: `
    <div class="side-head"><div><h2>Empty lot</h2><span class="muted">${ZONE_NAME[Math.floor(i / 12)]}</span></div></div>
    ${full ? hqFullCard() : ''}
    ${cards || '<p class="muted">You have no products unlocked yet.</p>'}
    <button class="btn ghost wide" type="button" data-act="prod">${iconImg('gear', 18)} Unlock more products</button>
    <button class="btn ghost wide" type="button" data-act="deselect">Back</button>` };
}
function lockedView(i) {
  const b = Math.floor(i / 12), L = ZONE_LEVEL[b];
  return { sig: `locked|${b}|${S.level}`, html: `
    <div class="side-head">${iconImg('lock', 54)}<div><h2>${ZONE_NAME[b]}</h2><span class="muted">Opens at Level ${L} (${LEVELS[L].name})</span></div></div>
    <section class="card"><p>Grow your company to <b class="gold">${money(LEVELS[L].nw, false)}</b> to build here. You're at <b data-live="lvv"></b>: its value, plus all you’ve put into your HQ, storage and research.</p>
    <div class="bar"><i data-live="lvbar"></i></div>
    <p class="muted" style="font-size:13px">A new level also unlocks deeper products in the Production web, and the market gets bigger so prices hold up when you sell more.</p></section>
    <button class="btn ghost wide" type="button" data-act="deselect">Back</button>` };
}
// buy HQ room: a whole upgrade early on, then a slot (or a few) at a time
function hqBtns() {
  if (hqMaxed()) return hqTop() < HQ_COST.length ? `<span class="chip gold">HQ full for now</span> <span class="muted" style="font-size:12px">Level ${Math.max(5, S.level + 1)} adds a storey of room</span>` : '<span class="chip gold">HQ fully upgraded</span>';
  const q = hqQuote(1), b = (n, cls) => { const Q = hqQuote(n); return `<button class="btn ${cls}" type="button" data-act="hqup" data-n="${n}" data-cost="${Q.cost}">+${Q.slots} slot${Q.slots === 1 ? '' : 's'} · ${money(Q.cost, false)}</button>`; };
  if (q.slots > 1) return `<button class="btn" type="button" data-act="hqup" data-n="1" data-cost="${q.cost}">Upgrade HQ to ${capMax() + q.slots} slots · ${money(q.cost, false)}</button>`;
  return `<div class="hqbuy">${b(1, '')}${hqQuote(5).n > 1 ? b(5, 'ghost') : ''}</div>`;
}
function hqFullCard() { return `<section class="card"><h3>Your HQ is full <span class="muted" data-live="capt"></span></h3><p class="muted" style="font-size:13px">${!hqMaxed() ? 'Add room, or' : 'Open a building to'} <b>replace</b> ${!hqMaxed() ? 'a building with a better one (tap it on the map)' : 'it with a better one'}.</p>${hqBtns()}</section>`; }
function hqView() {
  const sig = `hq|${S.hqLv}|${hqPart()}|${S.whLv}|${S.level}|${capUsed() > capMax()}|${countBuildings()}|${UI.confirm}|${[...activeProducts()].map(p => p + lotsOf(p).length).join()}|${hqRoom()}|${freeLot() >= 0}|${!!loanOf()}|${lmStages()}|${topLevel()}`;
  const whNext = S.whLv < WH_COST.length;
  return { sig, html: `
    <div class="side-head"><img class="px big-prev" src="${buildingPreview('hq', hqTier())}" alt=""><div><h2>${esc(S.company)} HQ</h2><span class="muted">Level ${S.level} · ${LEVELS[S.level].name}</span></div></div>
    <section class="card"><h3>Factory limit <span data-live="capt"></span></h3><div class="bar"><i data-live="capbar"></i></div>
      <p class="muted" style="font-size:13px">Every building level uses one slot. When it’s full, add room here, or open a building and <b>replace</b> it with a better one.${capUsed() > capMax() ? ' You’re over the limit, so <b>all</b> your factories run slower.' : ''}</p>
      ${hqBtns()}</section>
    <section class="card"><h3>Build out <span class="muted">${countBuildings()} buildings</span></h3>
      <p class="muted" style="font-size:13px">Do it all at once: Best pick on every empty lot, or one more level on every building worth it, best first, as far as your cash and room go.</p>
      ${freeLot() >= 0 ? `<button class="btn ghost" type="button" data-act="fillall" ${hqRoom() ? '' : `data-cost="0" data-block="${HQ_FULL}"`}>Build Best pick on every empty lot</button>` : ''}
      <button class="btn ghost" type="button" data-act="upall" ${hqRoom() ? '' : `data-cost="0" data-block="${HQ_FULL}"`}>Upgrade all: <span data-live="upall"></span></button></section>
    ${tearAllCard()}
    ${hqLevelCard()}
    <section class="card"><h3>Storage <span data-live="wht"></span></h3><div class="bar"><i data-live="whbar"></i></div>
      <p class="muted" style="font-size:13px">Goods you keep wait here for your other factories. When it's full, Auto products sell their extra.</p>
      ${whNext ? `<button class="btn ghost" type="button" data-act="whup" data-cost="${whUpgradeCost()}">Bigger warehouse (${WH_CAP[S.whLv + 1]}) · ${money(whUpgradeCost(), false)}</button>` : '<span class="chip gold">Warehouse fully upgraded</span>'}</section>
    <section class="card"><h3>Company</h3><div class="kv">
      <span>Profit</span><b data-live="ppm" data-base=""></b>
      <span>Upkeep</span><b data-live="upkeep"></b>
      <span>Buildings</span><b>${countBuildings()}</b>
      <span>Products running</span><b>${activeProducts().size} / ${MAX_ACTIVE_PRODUCTS}</b>
      <span>Net worth</span><b data-live="nw"></b>
      <span>Rank</span><b>#${playerRank()}</b></div></section>
    <button class="btn ghost wide" type="button" data-act="deselect">Back</button>` };
}
function bldView(i, l) {
  const P = PRODUCTS[l.b], up = l.lv < bldMax(), uc = up ? upgradeCost(l) : 0, conf = UI.confirm === 'tearall' + l.b, nKind = lotsOf(l.b).length;
  const stallKind = !l.stall ? '' : l.stall === 'storage full' ? 'full' : l.stall.startsWith('needs') ? 'needs' : 'price';
  const full = up && !hqRoom(), sig = `bld|${i}|${l.b}|${l.lv}|${l.autoBuy}|${flowOf(l.b)}|${conf}|${stallKind}|${full ? capMax() + ',' + S.hqLv : ''}|${nKind}`;
  let fix = '';
  if (stallKind === 'needs') { const miss = Object.keys(P.rec).filter(q => (S.inv[q] || 0) < P.rec[q]); const canMake = miss.filter(q => S.unlocked[q]).map(q => PRODUCTS[q].bld);
    fix = `<section class="card s-fix"><h3>Missing inputs</h3><p class="muted" style="font-size:13px">${canMake.length ? `Build a ${canMake.join(' or ')} to supply it, or buy` : 'You don’t make this yet. Buy'} it from the market automatically.</p>${l.autoBuy ? '' : `<button class="btn gold" type="button" data-act="fixbuy" data-i="${i}">Buy inputs automatically</button>`}</section>`; }
  if (stallKind === 'full') fix = `<section class="card s-fix"><h3>Storage is full</h3><button class="btn gold" type="button" data-act="flow" data-p="${l.b}" data-v="auto">Sell the extra automatically</button></section>`;
  const pips = Array.from({ length: bldMax() }, (_, k) => `<i class="${k < l.lv ? 'on' : ''}"></i>`).join('');
  return { sig, html: `
    <div class="side-head"><img class="px big-prev" src="${buildingPreview(l.b, l.lv)}" alt=""><div><h2>${P.bld}</h2>
      <span class="muted">Makes ${P.name} · Level ${P.ring} product</span><div style="display:flex;gap:6px;align-items:center;margin-top:4px"><span class="pips" aria-label="Level ${l.lv} of ${bldMax()}">${pips}</span><span class="muted" style="font-size:12px">Lv ${l.lv}</span></div></div></div>
    <p data-live="status:${i}" data-base="status"></p>
    <div class="bar olive"><i data-live="prog:${i}"></i></div>
    ${fix}
    <section class="card"><div class="kv">
      <span>Makes</span><b data-live="rate:${i}"></b>
      <span>Uses</span><b data-live="uses:${i}"></b>
      <span>Upkeep</span><b data-live="bupkeep:${i}"></b>
      <span>Profit</span><b data-live="est:${l.b}|${l.lv}|own" data-base=""></b>
      <span>Sells for</span><b data-live="price:${l.b}"></b>
      ${stars(l.b) >= 0 ? `<span>Quality</span><b class="gold" data-live="qual:${l.b}"></b>` : ''}
      ${consumersOf(l.b).length ? `<span>Bulk, for your own factories</span><b data-live="feed:${l.b}"></b>` : ''}
      <span>Mastery</span><b data-live="mast:${l.b}"></b>
      <span>In storage</span><b data-live="inv:${l.b}"></b></div>
      <div style="font-size:13px">${recipeHTML(l.b, true)}</div></section>
    <section class="card"><h3>Output</h3>${flowSeg(l.b)}
      <p class="muted" style="font-size:12px">${flowOf(l.b) === 'auto' ? 'Keeps what your own factories need, sells the rest.' : flowOf(l.b) === 'sell' ? 'Sells everything as it is made.' : 'Stores everything. The factory stops when storage is full.'}</p>
      ${P.raw ? '' : `<label class="check"><input type="checkbox" data-act="autobuy" data-i="${i}" ${l.autoBuy ? 'checked' : ''}> Buy missing inputs from the market (costs ${Math.round((factoryMarkup() - 1) * 100)}% more than making them)</label>`}</section>
    <p class="muted" style="font-size:13px">${BLURB[l.b]}</p>
    ${full ? `<div class="s-act">${hqFullCard()}</div>` : ''}
    ${up ? `<button class="btn s-act" type="button" data-act="upgrade" data-cost="${uc}" ${full ? `data-block="${HQ_FULL}"` : ''}>Upgrade to Lv ${l.lv + 1} · ${money(uc, false)}${(() => { const g = steadyGain(i, l.b, l.lv + 1); return g > 0 ? ` · +${money(g)}/min` : ' · won’t add profit now'; })()}</button><span class="muted" style="font-size:12px">Each level makes it faster and fancier: ${['street lamps', 'banner flags', 'gold roof trim', 'a gold crown', 'a taller tower', 'a taller tower', 'two side turrets', 'taller turrets', 'a gold spire', 'the tallest spire'][l.lv - 1]} next.</span>` : bldMax() < MAX_BLD_TOP ? `<span class="chip gold">Max level for now</span><span class="muted" style="font-size:12px">${S.level < 5 ? 'From Level 5, every level lets buildings grow one level taller' : `Level ${S.level + 1} lets it grow to Lv ${bldMax() + 1}`}.</span>` : '<span class="chip gold">Max level: the tallest in Millbrook</span>'}
    <button class="btn ghost" type="button" data-act="repopen">Replace with another building</button>
    <div class="trade"><button class="btn ghost" type="button" data-act="demolish" style="flex:1">Tear down · ${money(l.spent * TEAR_DOWN, false)} back</button>${nKind > 1 ? `<button class="btn ${conf ? 'danger' : 'ghost'}" type="button" data-act="tearall" data-p="${l.b}" style="flex:1">${conf ? `Tap again: all ${nKind}` : `All ${nKind} of them`}</button>` : ''}</div>
    <button class="btn ghost" type="button" data-act="deselect">Back</button>` };
}
// v0.16: pick what to put here instead; v0.20: or instead of every building like it, and say what each choice adds in the long run
function repAllGain(from, to) { const lots = S.lots.map(l => l && l.b === from ? { b: to, lv: 1 } : l); return steadyNet(lots) - steadyNow(); }
function replaceView(i, l) {
  const P = PRODUCTS[l.b], list = PIDS.filter(p => S.unlocked[p] && p !== l.b), n = lotsOf(l.b).length, all = !!UI.repAll && n > 1;
  const why = p => all ? canReplaceAll(l.b, p) : canReplace(i, p), cost = p => all ? replaceAllCost(l.b, p) : replaceCost(i, p), gain = p => all ? repAllGain(l.b, p) : steadyGain(i, p, 1);
  let best = null, bs = 0; for (const p of list) { const e = why(p); if (e && e !== 'Not enough cash') continue; const v = gain(p); if (v > bs) { bs = v; best = p; } }
  const cards = list.map(p => {
    const e = why(p), blocked = e && e !== 'Not enough cash', c = cost(p), conf = UI.confirm === `rep${i}${p}${all ? 'all' : ''}`;
    return `<div class="bcard"><img class="px" src="${buildingPreview(p)}" alt="">
      <div class="info"><b>${PRODUCTS[p].bld} ${p === best ? '<span class="chip gold">Earns more</span>' : ''}</b><span>${recipeText(p)}</span>
      <span>In the long run <b data-live="rgain:${i}|${p}" data-base=""></b></span></div>
      <div class="act">${blocked ? `<span class="why">${e}</span>` : '<span></span>'}
      <button class="btn small ${conf ? 'danger' : ''}" type="button" data-act="replace" data-p="${p}" data-cost="${Math.max(0, c)}" ${blocked ? `data-block="${e}"` : ''}>${conf ? 'Tap again: ' : ''}${c >= 0 ? `Replace${all ? ' all' : ''} ${money(c, false)}` : `Replace${all ? ' all' : ''}, get ${money(-c, false)} back`}</button></div></div>`;
  }).join('');
  return { sig: `rep|${i}|${l.b}|${l.lv}|${list.join()}|${[...activeProducts()].join()}|${best}|${UI.confirm}|${all}|${n}`, html: `
    <div class="side-head"><img class="px big-prev" src="${buildingPreview(l.b, l.lv)}" alt=""><div><h2>Replace ${P.bld}</h2><span class="muted">Level ${l.lv} · profit about <b data-live="est:${l.b}|${l.lv}|own" data-base=""></b></span></div></div>
    ${n > 1 ? `<div class="seg" role="group" aria-label="Which to replace"><button type="button" data-act="repall" data-v="0" aria-pressed="${!all}">This one</button><button type="button" data-act="repall" data-v="1" aria-pressed="${all}">All ${n} of them</button></div>` : ''}
    <p class="muted" style="font-size:13px">The new building${all ? 's start' : ' starts'} at level 1. What you spent on ${all ? 'the old ones' : 'this one'} counts ${TRADE_IN * 100}% towards ${all ? 'them' : 'it'}; anything left over comes back at ${TEAR_DOWN * 100}%. “In the long run” is what it adds to your profit once its selling has settled the price.</p>
    ${cards || '<p class="muted">Unlock another product first.</p>'}
    <button class="btn ghost wide" type="button" data-act="repclose">Back</button>` };
}
// v0.23: what the next level opens, the Bank, and the landmarks
function hqLevelCard() {
  const L = S.level, nx = LEVEL_PERKS[L + 1], bank = S.level >= LOAN_LEVEL, open = LANDMARKS.filter(lmOpen);
  const got = Object.keys(LEVEL_PERKS).filter(k => +k <= L);
  return `<section class="card"><h3>Next level <span class="muted">now ${L} · ${LEVELS[L].name}</span></h3>
    ${L < TOP_LEVEL ? `<p style="font-size:13px"><b>${LEVELS[L + 1].name}</b> at <b class="gold">${money(LEVELS[L + 1].nw, false)}</b>${nx ? `<br><span class="muted">${nx.perk}.</span>` : ''}</p><div class="bar"><i data-live="lvbar"></i></div>` : '<p class="muted" style="font-size:13px">You are the Tycoon of Millbrook.</p>'}
    ${got.length ? `<details><summary class="muted" style="font-size:12px;cursor:pointer">What your levels give you (${got.length})</summary>${got.map(k => `<p class="tip"><b>${LEVEL_PERKS[k].name}:</b> ${LEVEL_PERKS[k].perk}.</p>`).join('')}</details>` : ''}</section>
    ${bank ? `<section class="card"><h3>The Bank</h3><div class="kv"><span>You owe</span><b data-live="loan"></b><span>It will lend</span><b data-live="loanroom"></b></div>
      <p class="muted" style="font-size:12px">Borrow up to ${LOAN_MAX * 100}% of what ${esc(S.company)} is worth, at 3% an hour, paid by the minute. A loan is a debt in its value, so it never opens a level by itself.</p>
      <div class="trade"><button class="btn ghost small" type="button" data-act="borrow" data-v=".5">Borrow half of it</button><button class="btn ghost small" type="button" data-act="borrow" data-v="1">Borrow all of it</button>${loanOf() ? '<button class="btn small" type="button" data-act="repay">Pay back</button>' : ''}</div></section>` : ''}
    ${open.length ? `<section class="card"><h3>Landmarks <span class="muted">${lmStages()} of ${LANDMARKS.length * 3} stages</span></h3>${open.map(x => `<div class="trade"><span style="flex:1"><b>${x.name}</b> <span class="muted">stage ${Math.min(3, lmStage(x.id) + (lmStage(x.id) < 3 ? 1 : 0))} of 3${lmStage(x.id) >= 3 ? ', finished' : ''}</span></span><button class="btn ghost small" type="button" data-act="lmgo" data-k="${x.id}">Show</button></div>`).join('')}</section>` : ''}`;
}
function lmView(k) {
  const L = LANDMARKS[k], st = lmStage(L.id), need = lmNeed(L), part = lmPart(L.id), mine = allYours(S), share = mine || !lmFairShare() ? 1 : lmShare(S);   // v0.44
  const sig = `lm|${k}|${st}|${!!part.hold}|${mine}|${Math.round(share * 100)}|${JSON.stringify(part.goods)}|${Math.floor(part.cash)}`;
  return { sig, html: `
    <div class="side-head"><img class="px" src="${landmarkSprite(L.id, st > 0 || !need ? Math.max(st, need ? 0 : 3) : 3).toDataURL()}" width="78" height="108" alt="" style="flex:none;image-rendering:pixelated${st > 0 || !need ? '' : ';opacity:.4;filter:grayscale(.7)'}" title="${st > 0 || !need ? '' : 'What it will look like'}"><div><h2>${L.name}</h2>
      <span class="muted">${st >= 3 ? '<b class="gold">Finished</b>' : `Stage ${st + 1} of 3`} · a landmark of ${esc(mainCo().company)}</span></div></div>
    <p class="muted" style="font-size:13px">${L.about}</p>
    ${need ? `<section class="card lmcard"><h3>Stage ${st + 1} of 3 needs <span class="pips" aria-label="${st} of 3 stages built">${[0, 1, 2].map(i => `<i class="${i < st ? 'on' : ''}"></i>`).join('')}</span></h3>
      <div class="lmrow">${iconImg('coin', 28)}<div class="nm"><b>Cash <span class="muted" data-live="lmnum:${L.id}"></span></b><div class="bar"><i data-live="lmcbar:${L.id}"></i></div></div><span class="chip" data-live="lmstat:${L.id}" data-base="chip"></span></div>
      ${Object.keys(need.goods).map(p => `<div class="lmrow">${iconImg(p, 28)}<div class="nm"><b>${PRODUCTS[p].name} <span class="muted" data-live="lmnum:${L.id}|${p}"></span></b><div class="bar olive"><i data-live="lmbar:${L.id}|${p}"></i></div></div><span class="chip" data-live="lmstat:${L.id}|${p}" data-base="chip"></span></div>`).join('')}
      <button class="btn gold wide" type="button" data-act="lmgive" data-k="${L.id}" data-cost="0" data-live="lmbtn:${L.id}" data-base="btn gold wide">Put in what you have</button>
      <div class="pickrow lmkeep"><span class="lab">Store goods for it</span><div class="seg" role="group" aria-label="Store goods for it"><button type="button" data-act="lmholdset" data-k="${L.id}" data-v="1" aria-pressed="${!!part.hold}">On</button><button type="button" data-act="lmholdset" data-k="${L.id}" data-v="0" aria-pressed="${!part.hold}">Off</button></div></div>
      <p class="muted" style="font-size:12px">${part.hold ? 'On: your buildings keep what they make of these goods for it, instead of selling it.' : 'Off: your buildings sell what they make as usual. Turn it on to save these goods up for it.'}</p>
      <details class="how"><summary>What counts</summary><p class="muted" style="font-size:12px">Goods in storage in any of your companies, made by your buildings or bought at the Market (bought ones go in first, so what you made stays for orders). Cash comes from the company you’re in.${mine ? '' : share >= .995 ? (lmFairShare() ? ` ${esc(S.company)} is public, and it’s all of what you own, so it can pay for all of it.` : ' None of your companies is all yours, so your public companies pay for all of it.') : ` ${esc(S.company)} is public, so it pays at most its fair share: ${Math.round(share * 100)}% of each stage (its part of what all your companies are worth).`} What goes in counts toward your next level, like research.</p></details></section>`
      : '<span class="chip gold">Finished: it helps all your companies</span>'}
    <button class="btn ghost" type="button" data-act="deselect">Back</button>` };
}
function propView(k) {
  const pl = PLOTS[k], P = PROPS[pl.t], pr = S.props[k], locked = P.lvl > S.level, conf = UI.confirm === 'psell' + k;
  const sig = `prop|${k}|${pr.own}|${pr.reno}|${locked}|${conf}`;
  const reno = pr.own && pr.reno < PROP_MAX_RENO;
  return { sig, html: `
    <div class="side-head"><img class="px" src="${housePreview(pl.t, pr.own ? pr.reno : 1)}" width="96" height="116" alt="" style="margin:-16px -6px -8px -10px;flex:none"><div><h2>${P.name}</h2>
      <span class="muted">${PLOT_WHERE(k)[0].toUpperCase() + PLOT_WHERE(k).slice(1)} · ${pr.own ? `<b class="gold">You own it</b> · renovation ${pr.reno}/${PROP_MAX_RENO}` : locked ? `Opens at Level ${P.lvl}` : 'For sale'}</span></div></div>
    <section class="card"><div class="kv">
      <span>Value</span><b data-live="pv:${k}"></b>
      <span>Rent</span><b class="olive" data-live="prent:${k}"></b>
      <span>Return</span><span data-live="pyld:${k}"></span>
      <span>Pays for itself in</span><span data-live="pback:${k}"></span>
      ${pr.own ? `<span>You paid</span><b>${money(pr.paid, false)}</b><span>Gain if sold</span><b data-live="pgain:${k}" data-base=""></b>` : ''}</div></section>
    ${pr.own ? `
      ${reno ? `<button class="btn s-act" type="button" data-act="preno" data-k="${k}" data-cost="${Math.ceil(renoCost(k))}">Renovate · ${money(renoCost(k), false)}</button>
        <span class="muted" style="font-size:12px">Rent +${RENO_RENT * 100}%, value +${RENO_VALUE * 100}% of the base price, and it gets ${pr.reno === 1 ? 'a picket fence and flowers' : 'a lamp post and a gold flag'}.</span>` : '<span class="chip gold">Fully renovated</span>'}
      <button class="btn ${conf ? 'danger' : 'ghost'}" type="button" data-act="psell" data-k="${k}">${conf ? 'Tap again to sell for ' : 'Sell for '}<span data-live="psp:${k}"></span></button>`
    : locked ? `<p class="why">Reach Level ${P.lvl} (${LEVELS[P.lvl].name}) to buy this one.</p>`
    : `<button class="btn gold s-act" type="button" data-act="pbuy" data-k="${k}" data-cost="${Math.ceil(propBuyPrice(k))}">Buy for <span data-live="pbp:${k}"></span></button>
       <span class="muted" style="font-size:12px">Includes a ${PROP_BUY_FEE * 100}% closing fee. Selling later has a ${PROP_SELL_FEE * 100}% fee.</span>`}
    <section class="card"><h3>Housing market <span data-live="hchg:1h" data-base=""></span></h3>
      <p class="muted" style="font-size:13px">Home prices over the last hour. They drift up slowly, slide when the stock market turns, and jump on boom or slump news. Rent stays the same either way.</p></section>
    <p class="muted" style="font-size:13px">${P.about}</p>
    <button class="btn ghost" type="button" data-act="deselect">Back</button>` };
}
// v0.54: a section folded open stays open when the screen is drawn again (each is known by its heading). It used to fold shut
// under whoever was reading it, and "Add a line by hand" did at every choice made in it.
const foldKey = d => (d.dataset.i || '') + '|' + (d.querySelector('summary') || d).textContent.replace(/[\d.,$]+/g, '#');
function drawKeep(el, html) {
  const was = new Map([...el.querySelectorAll('details')].map(d => [foldKey(d), d.open]));
  el.innerHTML = html;
  if (was.size) for (const d of el.querySelectorAll('details')) { const o = was.get(foldKey(d)); if (o !== undefined && o !== d.open) d.open = o; }
}
function renderSide(force) {
  const v = sideView();
  if (!force && v.sig !== UI.sideSig && pressing()) return;   // v0.48: not under a finger or a mouse button that's down
  if (force || v.sig !== UI.sideSig) { const el = $('#side'), top = el.scrollTop; drawKeep(el, `<div class="sheet-bar"><span class="grab"></span><b class="sb-t">${(v.html.match(/<h2>([\s\S]*?)<\/h2>/) || ['', esc(S.company)])[1]}</b><button class="btn ghost small" type="button" data-act="sheetclose">Close</button></div>` + v.html); updateLive(el); el.scrollTop = v.sig.split('|')[1] === (UI.sideSig.split('|')[1]) ? top : 0; UI.sideSig = v.sig; }
  updateLive($('#side'));
}

/* ---------- modals ---------- */
function openModal(kind) { if (kind === 'market') UI.mktKeep = null; UI.modal = kind; UI.modalSig = ''; UI.confirm = ''; $('#modal').hidden = false; renderModal(true); $('#modal .sheet').scrollTop = 0; placeToasts(); const b = $('#modal .m-head .btn'); if (b) b.focus({ preventScroll: true }); }
function closeModal() { UI.modal = null; $('#modal').hidden = true; placeToasts(); }
// v0.27: someone typing in a box on this screen (a company name, a ticker, a save code): it isn't redrawn under them, which
// lost the box's focus, and closed the keyboard on a phone, every time the money on the screen changed
// v0.48: a button being pressed isn't redrawn away: a tap (or click) whose press and release land on two different drawings of
// the screen is lost, or lands on whatever moved under it. A player's Chromebook lost the Market's Sell all taps this way.
// Between pointerdown and its click (at most 1.5 s), redraws wait; the numbers (data-live) still update.
let PRESS_T = 0;
for (const ev of ['pointerdown']) addEventListener(ev, e => { if (e.target && e.target.closest && e.target.closest('#modal, #side')) PRESS_T = performance.now(); }, true);
for (const ev of ['click', 'pointercancel', 'dragstart']) addEventListener(ev, () => { PRESS_T = 0; }, true);   // (the click itself redraws at once; a press that never clicks waits 1.5 s at most)
function pressing() { return PRESS_T > 0 && performance.now() - PRESS_T < 1500; }
function typingIn(root) { const a = document.activeElement; return !!a && !!root && root.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|search|password|email|)$/.test(a.type))); }
// v0.38: Invest → Your companies shows the company picked there, which needn't be the one you're in
function modalLive() { if (UI.modal === 'stocks' && UI.investTab === 'mine') withCo(pubPick(), () => updateLive($('#mBody'))); else updateLive($('#mBody')); }
function renderModal(force) {
  if (!UI.modal) return;
  const v = MODAL[UI.modal]();
  if (!force && v.sig !== UI.modalSig && (typingIn($('#mBody')) || pressing())) { modalLive(); return; }
  if (force || v.sig !== UI.modalSig) {
    const sh = $('#modal .sheet'), top = sh.scrollTop, box = $('#loadBox'), typed = box ? box.value : '';   // v0.04: a pasted save code survives the redraw
    $('#mTitle').textContent = v.title; drawKeep($('#mBody'), v.html); modalLive(); sh.scrollTop = top; UI.modalSig = v.sig;   // grey before first drawn: no flash
    if (typed && $('#loadBox')) $('#loadBox').value = typed;
    if (v.after) v.after();
    foldIntro();
  }
  modalLive();
  if (UI.modal === 'stocks') drawStockChart();
}
// v0.54: on a phone, a window's opening words took a third of the screen: the first line or two show, and a tap shows the rest
function foldIntro() {
  for (const p of document.querySelectorAll('#mBody .m-sub')) {
    p.classList.remove('cut', 'all'); if (!isPhone()) continue;
    if (UI.introOpen === introKey()) p.classList.add('all'); else if (p.scrollHeight > p.clientHeight + 3) p.classList.add('cut');
  }
}
const introKey = () => UI.modal + (UI.modal === 'stocks' ? UI.investTab : '');
document.addEventListener('click', e => { const p = e.target.closest && e.target.closest('#mBody .m-sub.cut, #mBody .m-sub.all'); if (!p || e.target.closest('button, a')) return; UI.introOpen = p.classList.contains('cut') ? introKey() : ''; foldIntro(); });
const WEBPOS = { wood: [-110, 72], wheat: [10, 72], ore: [130, 72], planks: [-135, 128], charcoal: [185, 128], flour: [10, 128],
  chair: [-120, 188], paper: [-75, 188], bread: [-5, 188], pasta: [35, 188], iron: [165, 188], nails: [125, 188],
  sofa: [-130, 248], books: [-95, 248], lunchbox: [-40, 248], canned: [70, 248], steel: [150, 248], tools: [190, 248],
  piano: [-115, 305], hamper: [15, 305], car: [170, 305] };
const WEB = 680, WC = WEB / 2;   // the web's size and middle (v0.04: grew from 560 for the Gold Hill ring)
// v0.53: on an upright phone the web is a chart instead: a row for each level (raw goods first)
const TREE = { wheat: [1, 0], wood: [2.5, 0], ore: [3.5, 0], flour: [1, 1], charcoal: [2.5, 1], planks: [4.5, 1],   // placed so no line runs behind another product
  bread: [0, 2], paper: [1, 2], pasta: [2, 2], iron: [3, 2], nails: [4, 2], chair: [5, 2],
  lunchbox: [0, 3], books: [1, 3], canned: [2, 3], steel: [3, 3], tools: [4, 3], sofa: [5, 3], hamper: [1, 4], car: [3.5, 4], piano: [4.5, 4] };
const TREE_LBL = [[1, 0], [2, 2], [3, 3], [4, 4]], // v0.54: the rows share the height there is, so a phone shows the whole chart. Sideways it has the left side, with the product picked beside it
  treeRow = () => isFlat() ? clamp((VIEW.H - 130) / 4.6, 56, 80) : clamp((VIEW.H - 210) / 4.7, 74, 104), treeY = r => (isFlat() ? 26 : 56) + r * treeRow();
function treeW() { return isFlat() ? Math.round(Math.min(430, VIEW.W * .54)) : VIEW.W <= 620 && VIEW.H > VIEW.W ? VIEW.W - 24 : 0; }   // its width, or 0 for the web
function webXY(p) {
  const tw = treeW(); if (tw) { const [c, r] = TREE[p]; return [(c + .5) * tw / 6, treeY(r)]; } const [a, r] = WEBPOS[p], t = a * Math.PI / 180; return [WC + Math.cos(t) * r, WC + Math.sin(t) * r]; }
const MODAL = {
  prod() {
    const act = activeProducts(), sel = UI.webSel || S.start;
    const tw = treeW(), sig = `prod|${tw}|${tw ? Math.round(treeRow()) : ''}|${Object.keys(S.unlocked).join()}|${[...act].join()}|${S.level}|${sel}`;
    let lines = '';
    for (const p of PIDS) for (const q in PRODUCTS[p].rec) {
      const [x1, y1] = webXY(q), [x2, y2] = webXY(p), on = S.unlocked[p] && S.unlocked[q];
      lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${on ? BRANCH[PRODUCTS[q].branch].color : '#3e2c24'}" stroke-width="${on ? 3 : 2}" ${on ? '' : 'stroke-dasharray="4 4"'}/>`;
    }
    const rings = tw ? '' : [[100], [158], [218], [277]].map(([r]) => `<circle cx="${WC}" cy="${WC}" r="${r}" fill="none" stroke="#2a1e19" stroke-width="2" stroke-dasharray="2 6"/>`).join('');
    const nodes = PIDS.map(p => {
      const [x, y] = webXY(p), P = PRODUCTS[p], own = S.unlocked[p], err = canUnlock(p), avail = !own && (err === '' || err === 'Not enough cash');
      const cls = own ? (act.has(p) ? 'active' : 'own') : avail ? 'avail' : 'locked';
      const tag = own ? '' : avail ? money(researchCost(p), false) : (P.ring > S.level ? 'LV ' + P.ring : '');
      return `<button type="button" class="node ${cls} ${sel === p ? 'sel' : ''}" style="left:${x}px;top:${y}px" data-act="webnode" data-p="${p}" aria-label="${P.name}${own ? ', unlocked' : ''}">${iconImg(p, 36)}${tag ? `<span class="tag">${tag}</span>` : ''}</button>`;
    }).join('');
    const ringLbl = tw && isFlat() ? '' : tw ? TREE_LBL.map(([l, r]) => `<span class="ringlbl" style="left:${tw / 2}px;top:${treeY(r) - Math.min(42, treeRow() / 2 - 8)}px">LV ${l} · ${LEVELS[l].name.toUpperCase()}</span>`).join('') : [[100, 'LV 1 · MAIN STREET'], [188, 'LV 2 · MARKET ROW'], [248, 'LV 3 · INDUSTRIAL PARK'], [305, 'LV 4 · GOLD HILL']].map(([r, t]) => `<span class="ringlbl" style="left:${WC}px;top:${WC + r}px">${t}</span>`).join('');
    // detail pane
    const P = PRODUCTS[sel], own = S.unlocked[sel], err = canUnlock(sel), cost = researchCost(sel);
    const usedBy = consumersOf(sel).map(q => `${iconImg(q, 18)} ${PRODUCTS[q].name}`).join(', ') || 'Sold to customers only';
    const detail = `
      <div class="side-head"><img class="px big-prev" src="${buildingPreview(sel)}" alt=""><div><h2 class="disp" style="font-size:34px">${P.name}</h2>
        <span class="muted">${P.bld} · ${BRANCH[P.branch].name} · LV ${P.ring} ${LEVELS[P.ring].name}</span></div></div>
      <section class="card"><div style="font-size:14px">${recipeHTML(sel)}</div><div class="kv">
        <span>One building makes</span><b>${rateTxt(cyclesPerMin(sel, 1, 1) * P.out)}</b>
        <span>Sells for now</span><b data-live="price:${sel}"></b>
        <span>Profit per building</span><b data-live="est:${sel}|1" data-base=""></b>
        <span>Build cost</span><b>${money(buildCost(sel), false)}</b>
        <span>Used to make</span><span>${usedBy}</span></div></section>
      <p class="muted" style="font-size:13px">${BLURB[sel]}</p>
      <div class="wd-act">${own ? `<span class="chip ${act.has(sel) ? 'gold' : 'olive'}">${act.has(sel) ? 'Running' : `Unlocked: ${isTouch() ? 'tap' : 'click'} an empty lot to build it`}</span>`
        : (err === '' || err === 'Not enough cash') ? `<button class="btn" type="button" data-act="unlock" data-p="${sel}" data-cost="${cost}">Unlock ${P.name} · ${money(cost, false)}</button>`
        : `<p class="why">${err}</p>`}</div>
      <p class="muted" style="font-size:12px">You can run ${MAX_ACTIVE_PRODUCTS} products at once (${act.size} now), so pick a direction. Lines show what each product is made from.</p>`;
    return { sig, title: 'Production', html: `
      <p class="m-sub">${tw ? 'Raw goods are at the top. Every level opens the next row, and the lower rows need goods from other branches. Tap one to see what it takes.' : 'Start in the middle, grow outward. Every level opens the next ring, and the outer rings need goods from other branches.'}</p>
      <div class="web-wrap"><div class="web-scroll"><div class="web${tw ? ' tree' : ''}" id="web"${tw ? ` style="width:${tw}px;height:${treeY(4) + 44}px"` : ''}>
        <svg width="${tw || WEB}" height="${tw ? treeY(4) + 44 : WEB}" viewBox="0 0 ${tw || WEB} ${tw ? treeY(4) + 44 : WEB}" aria-hidden="true">${rings}${lines}</svg>
        ${ringLbl}
        ${tw ? '' : `<div style="position:absolute;left:${WC}px;top:${WC}px;transform:translate(-50%,-50%);text-align:center;font-size:12px;color:var(--bone-dim)">${iconImg('house', 36)}<br>${esc(S.company)}</div>`}
        ${nodes}</div></div>
        <div class="web-detail">${detail}</div></div>`,
      after() { if (tw) return; const w = $('#web'), wrap = w.closest('.web-wrap'); let k = Math.min(1, (wrap.clientWidth) / WEB); if (VIEW.W <= 900) k = Math.max(.74, k); w.style.transform = k < 1 ? `scale(${k})` : ''; w.style.marginBottom = k < 1 ? `${-WEB * (1 - k)}px` : ''; w.style.marginRight = k < 1 ? `${-WEB * (1 - k)}px` : ''; const sc = w.parentElement, sel = w.querySelector('.node.sel'); if (sc.scrollWidth > sc.clientWidth && sel) sc.scrollLeft = Math.max(0, parseFloat(sel.style.left) * k - sc.clientWidth / 2); } };
  },
  market() {
    // v0.48: "Your goods" holds still: a good you had once stays listed while the Market is open (inputs your factories buy and
    // use up came and went, and the rows below jumped under the player's finger)
    const keep = UI.mktKeep || (UI.mktKeep = new Set()); for (const p of PIDS) if ((S.inv[p] || 0) >= 1) keep.add(p);
    const f = UI.mktFilter, list = PIDS.filter(p => f === 'all' || S.unlocked[p] || keep.has(p));
    const mq = mktQ(), ql = mq === 'max' ? 'max' : qty(mq), sig = `mkt|${f}|${list.join()}|${JSON.stringify(S.flow)}|${mq}`;   // v0.35: how many at a time
    const rows = list.map(p => {
      const P = PRODUCTS[p], own = S.unlocked[p];
      return `<div class="mrow"><div class="good">${iconImg(p, 36)}<div><b>${P.name}</b><small>LV ${P.ring} · ${BRANCH[P.branch].name}<span data-live="crowd:${p}"></span></small></div></div>
        <b class="sellp gold" data-live="price:${p}"></b><span class="buyp muted" data-live="bprice:${p}"></span>
        <span class="chg" data-live="mchg:${p}" data-base="chg"></span>
        <span class="trend"><svg width="90" height="24" viewBox="0 0 90 24" aria-hidden="true"><path data-live="spark:${p}" fill="none" stroke="#ebc152" stroke-width="1.5"/></svg></span>
        <span class="have" data-live="inv:${p}"></span>
        <span class="flow">${own ? flowSeg(p) : '<span class="muted" style="font-size:12px">not unlocked</span>'}</span>
        <span class="acts">${mq === 'max' ? '' : `<button class="btn ghost small" type="button" data-act="sell" data-p="${p}" data-q="${mq}">Sell ${ql}</button>`}<button class="btn ghost small" type="button" data-act="sell" data-p="${p}" data-q="all">Sell all</button><button class="btn small" type="button" data-act="buy" data-p="${p}" data-q="${mq}">Buy ${ql}</button></span></div>`;
    }).join('');
    return { sig, title: 'Market', html: `
      <p class="m-sub">Prices move with the news, the same for every player. Dumping a big pile, or many players selling (“players”), pushes a price down for a few minutes. Buying by hand costs ${Math.round((NPC_MARKUP - 1) * 100)}% more than selling; your factories pay ${Math.round((factoryMarkup() - 1) * 100)}% more for their materials.</p>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
        <div class="seg" role="group" aria-label="Which goods"><button type="button" data-act="mktf" data-v="mine" aria-pressed="${f === 'mine'}">Your goods</button><button type="button" data-act="mktf" data-v="all" aria-pressed="${f === 'all'}">All goods</button></div>
        <span class="muted" style="font-size:13px"><span class="mk-w">Storage </span><b data-live="wht"></b> <button class="btn ghost small" type="button" data-act="sellspare" title="Sells everything in storage except what your own factories need">Sell all spare</button></span></div>
      <div class="pickrow mktq"><span class="lab">At a time</span><div class="seg wrap" role="group" aria-label="How many to buy or sell at a time">${MKT_QS.map(v => `<button type="button" data-act="mktq" data-v="${v}" aria-pressed="${String(v) === String(mq)}">${v === 'max' ? 'Max' : qty(v)}</button>`).join('')}</div></div>
      <div class="mlist"><div class="mrow mhead"><span class="good">GOOD</span><span class="sellp">SELL</span><span class="buyp">BUY</span><span class="chg">5 MIN</span><span class="trend">TREND</span><span class="have">YOU HAVE</span><span class="flow">OUTPUT</span><span class="acts"></span></div>${rows}</div>` };
  },
  stocks() {
    const it = UI.investTab, tabs = `<div class="seg itabs" role="group" aria-label="Invest in" style="margin-bottom:12px">${[['portfolio', 'Portfolio'], ['stocks', 'Stocks'], ['re', 'Real estate'], ['players', 'Players'], ['sale', 'For sale'], ['mine', 'Your companies']]
      .map(([v, l]) => `<button type="button" data-act="itab" data-v="${v}" aria-pressed="${it === v}">${l}</button>`).join('')}</div>`;
    if (it === 'portfolio') return portfolioView(tabs);  // v0.09 (55_pub.js)
    if (it === 'players') return pubPlayersView(tabs);   // v0.08 (55_pub.js)
    if (it === 'mine') return pubMineView(tabs);
    if (it === 'sale') return simSaleView(tabs);   // v0.50: the made-up companies (56b_simco.js)
    if (UI.investTab === 're') {
      const tf = UI.stockTF, own = S.props.map(p => p.own ? p.reno : 0).join('');
      const rows = PLOTS.map((pl, k) => {
        const P = PROPS[pl.t], pr = S.props[k], locked = P.lvl > S.level;
        return `<button type="button" class="st-row" data-act="pshow" data-k="${k}"><img class="px" src="${housePreview(pl.t, pr.own ? pr.reno : 1)}" width="36" height="44" alt="" style="margin:-6px 0">
          <span class="nm"><b>${P.name}</b><small>${PLOT_SIDE(k)} · ${pr.own ? 'yours' : locked ? 'Level ' + P.lvl : 'for sale'}</small></span>
          <span class="px2"><b data-live="pv:${k}"></b><small class="olive" data-live="prent:${k}"></small></span></button>`;
      }).join('');
      return { sig: `re|${tf}|${own}|${S.level}`, title: 'Invest', html: tabs + `
        <p class="m-sub">Buy homes and offices on the edges of town. They pay rent every second, in full even while you’re away (for up to ${RENT_MAX / 3600} hours), and renovating them raises the rent. Their value moves slowly with the housing market. Tap one to see it on the map.</p>
        <div class="st-wrap"><div class="st-list">${rows}</div>
          <div class="st-detail">
            <div class="side-head">${iconImg('house', 54)}<div style="flex:1"><h2>Housing market</h2><span class="muted">Average home price in Millbrook</span></div>
              <div style="text-align:right"><span data-live="hchg:${tf}" data-base=""></span> <span class="muted" style="font-size:12px">${tf}</span></div></div>
            <div style="display:flex;justify-content:flex-end"><div class="seg" role="group" aria-label="Chart range">${['10m', '1h', '4h', '1d'].map(v => `<button type="button" data-act="sttf" data-v="${v}" aria-pressed="${tf === v}">${v}</button>`).join('')}</div></div>
            <canvas id="stChart" class="st-chart" role="img" aria-label="Housing market chart"></canvas>
            <div class="stat-grid">
              <div class="stat"><span>You own</span><b>${S.props.filter(p => p.own).length} of ${PLOTS.length}</b></div>
              <div class="stat"><span>Worth</span><b data-live="revalue"></b></div>
              <div class="stat"><span>Rent</span><b class="olive" data-live="rerent"></b></div></div>
          </div></div>` };
    }
    const t = UI.stockSel, a = asset(t), tf = UI.stockTF;
    const sig = `stk|${t}|${tf}|${cashBand(S.cash)}`;   // v0.33: the buy buttons follow your cash
    const list = ASSETS.map(x => `<button type="button" class="st-row ${x.t === t ? 'sel' : ''}" data-act="stsel" data-t="${x.t}">${iconImg(x.icon, 36)}
      <span class="nm"><b>${x.name}</b><small>${x.owner ? 'by ' + x.owner : x.kind} · ${x.t}</small></span>
      <span class="px2"><b data-live="aprice:${x.t}"></b><small data-live="achg:${x.t}|1h" data-base=""></small></span></button>`).join('');
    const sub = a.owner ? `by <b>${a.owner}</b> · ${a.kind}` : a.kind;
    const fee = Math.round(feeOf(t) * 1000) / 10;
    return { sig, title: 'Invest', html: tabs + `
      <p class="m-sub">Millbrook’s other companies, the index fund and PixCoin. Prices move every second, the same for everyone in Millbrook. Most companies pay part of their profit as dividends while you hold them, 4% to 7% of what you hold an hour. Players’ companies are under Players.</p>
      <div class="st-wrap"><div style="display:flex;flex-direction:column;gap:12px">
        <div class="st-list">${list}</div>
        <section class="card"><h3>Your portfolio <b class="gold" data-live="pval"></b></h3><div class="kv">
          <span>Profit / loss</span><b data-live="ppl" data-base=""></b><span>Dividends</span><b data-live="divh"></b><span>Market mood</span><b data-live="mood" data-base=""></b></div></section></div>
        <div class="st-detail">
          <div class="side-head">${iconImg(a.icon, 54)}<div style="flex:1"><h2>${a.name}</h2><span class="muted">${sub} · ${a.t}</span></div>
            <div style="text-align:right"><b class="num gold" style="font-size:30px;line-height:1" data-live="aprice:${t}"></b><br><span data-live="achg:${t}|${tf}" data-base=""></span> <span class="muted" style="font-size:12px">${tf}</span></div></div>
          <div style="display:flex;justify-content:flex-end"><div class="seg" role="group" aria-label="Chart range">${['10m', '1h', '4h', '1d'].map(v => `<button type="button" data-act="sttf" data-v="${v}" aria-pressed="${tf === v}">${v}</button>`).join('')}</div></div>
          <canvas id="stChart" class="st-chart" role="img" aria-label="${a.name} price chart"></canvas>
          <div class="stat-grid">
            ${a.shares ? `<div class="stat"><span>Company value</span><b data-live="acap:${t}"></b></div>
            <div class="stat"><span>Profit</span><b data-live="aprof:${t}">${a.yld ? '' : 'all reinvested'}</b></div>
            <div class="stat"><span>Pays out</span><b>${a.yld ? Math.round(ASSET_PAYOUT * 100) + '% of profit' : 'nothing: it grows'}</b></div>` : ''}
            <div class="stat"><span>Risk</span><b class="${a.risk === 'Low' ? 'olive' : a.risk === 'Medium' ? 'gold' : 'red'}">${a.risk}</b></div>
            <div class="stat"><span>Dividend</span><b>${a.yld ? (a.yld * 60 * 100).toFixed(1) + '% an hour' : 'None'}</b></div>
            <div class="stat"><span>You own</span><b data-live="hq:${t}"></b></div>
            <div class="stat"><span>Worth</span><b data-live="hval:${t}"></b></div>
            <div class="stat"><span>Profit / loss</span><b data-live="hpl:${t}" data-base=""></b></div></div>
          <section class="card"><h3>Trade <span class="muted">cash <b data-live="cash"></b> · ${fee}% fee</span></h3>
            <div class="trade tbuy"><span class="muted" style="font-size:13px">Buy</span>${buyAmts(S.cash).map(v => `<button class="btn small" type="button" data-act="stbuy" data-v="${v}" data-cost="${v}">${money(v, false)}</button>`).join('')}
              <button class="btn small" type="button" data-act="stbuy" data-v="half">Half</button><button class="btn small" type="button" data-act="stbuy" data-v="all">All</button></div>
            <div class="trade"><span class="muted" style="font-size:13px">Sell</span>${[[.25, '25%'], [.5, '50%'], [1, 'All']].map(([v, l]) => `<button class="btn ghost small" type="button" data-act="stsell" data-v="${v}">${l}</button>`).join('')}</div>
            <p class="muted" style="font-size:12px">The ${fee}% fee means you start ${fee}% down. Prices climb over days on average, more for riskier ones${a.risk === 'Extreme' ? `, but ${a.name} can lose a quarter in a day` : a.risk === 'High' ? `, but ${a.name} can lose a tenth in a day` : ''}: the 1d chart shows the trend.</p></section>
          <p class="muted" style="font-size:13px">${a.about || `A company run by ${a.owner}. Its price follows the whole market, the ${a.sector === 'tech' ? 'tech' : a.sector} business and its own news.`}</p></div></div>` };
  },
  board() {   // v0.07: real players only. Simulated companies live in the town's news, never here.
    // v0.30: every row alike: the player, then their company (the public one if any, as the server has it) and how many more, and their best level
    const me = netWorth(), you = { name: NET.name || 'You', co: (listedCo() || mainCo()).company, nw: me, lv: topLevel(), cos: allCos().length, you: true, player: !!NET.token };
    const all = netOthers().concat([you]);
    all.sort((a, b) => b.nw - a.nw);
    const at = all.findIndex(x => x.you), show = all.map((x, k) => ({ x, k })).filter(({ k }) => k < 10 || Math.abs(k - at) <= 2);
    const lvl = nw => { let L = 1; while (L < TOP_LEVEL && nw >= LEVELS[L + 1].nw) L++; return L; };
    let last = -1;
    const rows = show.map(({ x, k }) => {
      const gap = k > last + 1 ? '<div class="lb-gap">···</div>' : ''; last = k;
      // v0.34: playing, away (the game open but left alone), or when they last played; not played for 3 days: inactive, faded
      const idle = !x.you && x.st === 0 && x.mins >= INACTIVE_DAYS * 1440;
      const tag = x.you ? '<span class="chip gold">YOU</span>' : x.st === 2 ? '<span class="chip olive"><i class="dot"></i>PLAYING</span>' : x.st === 1 ? '<span class="chip"><i class="dot away"></i>AWAY</span>' : `<span class="chip">${idle ? 'INACTIVE' : 'OFFLINE'}</span>`;
      return gap + `<div class="lb-row ${x.you ? 'you' : ''} ${k < 3 ? 'top' : ''}${idle ? ' idle' : ''}"><span class="rk">#${k + 1}</span>${iconImg('house', 36)}
        <div style="min-width:0"><b>${esc(x.name)}</b><br><span class="muted" style="font-size:12px">${esc(x.co || '')}${(x.cos || 1) > 1 ? ` and ${x.cos - 1} more` : ''} · best LV ${x.lv || lvl(x.nw)}${x.you ? '' : ' · ' + presenceTxt(x)}</span></div>
        <span class="nw">${money(x.nw, false)}</span><span class="lb-tag">${tag}</span></div>`;
    }).join('');
    const sub = !NET_API ? 'Real players only. This copy of the game was opened as a file: open it at brickncoin.com to see the other players.'
      : `Real players only, by <b>net worth</b>: your part of every company you own (all of one that’s all yours, your % of a public one). It’s what the companies are worth (cash, buildings, goods, investments, less loans), not their share price. LV is each player’s best company.${NET.players ? ` ${NET.players} player${NET.players === 1 ? '' : 's'} · <b class="olive">${NET.online} playing now</b>${NET.away ? ` · ${NET.away} away` : ''}. Away: the game is open, but nobody has touched it for 5 minutes. Not played for ${INACTIVE_DAYS} days: inactive.` : ''}${NET.token ? '' : ' <b>Log into your Inspirapixel account (Menu → Online) so other players see you here.</b>'}`;
    return { sig: `board|${show.map(({ x, k }) => k + x.name + (x.st || '') + (x.mins || '')).join()}|${NET.token ? 1 : 0}|${NET.players}|${NET.online}|${NET.away}|${Math.floor(S.t / 2)}`, title: 'Leaderboard', html: `<p class="m-sub">${sub}</p><div class="lb">${rows}</div>` };
  },
  menu() {   // v0.06: sections down the side
    const tab = UI.mtab, conf = UI.confirm === 'reset';
    const tabs = [['help', 'How to Play'], ['settings', 'Settings'], ['save', 'Save & Transfer'], ['online', 'Online'], ['news', 'What’s New'], ['about', 'About']];
    const stat = (k, v) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`;
    const nav = `<nav class="mnav" aria-label="Menu sections"><button class="btn gold" type="button" data-act="close">Resume</button>
      ${tabs.map(([v, l]) => `<button type="button" class="mtab" data-act="mtab" data-v="${v}" aria-pressed="${tab === v}">${l}</button>`).join('')}
      <button type="button" class="mtab" data-act="community">Community</button>${cardsOn() ? '<button type="button" class="mtab" data-act="cards">Trading Cards</button>' : ''}${cmOwner() ? '<button type="button" class="mtab" data-act="owner">Dashboard</button>' : ''}
      <hr><button type="button" class="mtab" data-act="mainmenu">Main Menu</button></nav>`;
    let pane = '';
    if (tab === 'help') pane = `<h3>How to Play</h3>${helpHTML()}${tutActive() ? '' : '<button class="btn ghost small" type="button" data-act="tutreplay" style="align-self:flex-start">Replay the tutorial</button>'}`;
    else if (tab === 'settings') pane = `<h3>Settings</h3>${settingsHTML()}`;
    else if (tab === 'news') { seenNews(); pane = `<h3>What’s New</h3>${wnHTML()}`; }   // v0.50
    else if (tab === 'save') {
      let saved = false; try { saved = !!localStorage.getItem(SAVE_KEY); } catch (e) {}
      pane = `<h3>Save &amp; Transfer</h3>
        <p class="muted" style="font-size:13px">${NET.token ? `You’re online as <b>${esc(NET.name)}</b>: ${esc(S.company)} is saved on the server every few minutes and when you leave, and in this browser.` : saved ? 'Your game saves itself in this browser every few seconds.' : 'This browser isn’t saving. Export your save code to keep your progress.'} A save code moves your company to any device or browser.</p>
        <div class="trade"><button class="btn" type="button" data-act="savenow">Save now</button><button class="btn ghost" type="button" data-act="copysave">Export save code</button></div>
        <label class="muted" style="font-size:13px" for="loadBox">Paste a save code here to import it</label><textarea id="loadBox" class="savebox" spellcheck="false"></textarea>
        <button class="btn ghost" type="button" data-act="loadsave" style="align-self:flex-start">Import save code</button>
        <section class="card" style="margin-top:8px"><h3 style="font:600 15px/1.2 var(--font-ui);color:var(--bone)">Start over</h3><p class="muted" style="font-size:13px">Deletes ${allCos().length > 1 ? 'all your companies, ' : ''}${esc(S.company)} and its save for good. Export a save code first if you might want it back.</p>
          <div class="trade"><button class="btn ${conf ? 'danger' : 'ghost'}" type="button" data-act="reset">${conf ? `Tap again to start over (${allCos().length > 1 ? 'they go' : esc(S.company) + ' goes'} to Earlier saves)` : 'Start a new company'}</button>
          ${conf ? '<button class="btn ghost" type="button" data-act="resetno">Keep my company</button>' : ''}</div></section>`;
    } else if (tab === 'online') {   // v0.07
      const ago = NET.lastSave ? Math.max(0, Math.round((Date.now() - NET.lastSave) / 60000)) : -1;
      pane = NET.token ? `<h3>Online</h3><p class="muted" style="font-size:13px">Logged into your Inspirapixel account as <b>${esc(NET.name)}</b>. ${esc(S.company)} is saved on the server every few minutes and when you leave, so you can carry on from any device. Your selling and buying count in the shared market, and you’re on the players’ leaderboard.</p>
          <div class="mstats">${stat('Playing now', NET.online)}${stat('Away', NET.away)}${stat('Players', NET.players || '—')}${stat('Saved online', ago < 0 ? 'not yet' : ago === 0 ? 'just now' : ago + ' min ago')}</div>
          <div class="trade"><button class="btn" type="button" data-act="netsave">Save online now</button><button class="btn ghost" type="button" data-act="logout">Log out</button></div>
          <p class="muted" style="font-size:13px">Add an email for password recovery on your <a href="https://olympushunt.com/account.html" target="_blank" rel="noopener" class="linkbtn">Inspirapixel account page</a>.</p>`
        : NET_API ? `<h3>Play online</h3><p class="muted" style="font-size:13px">Log into your <b>Inspirapixel account</b>, or create one: one account for every Inspirapixel game (it’s the same as your Olympus Hunt account), just a name and a password. Then ${esc(S.company)} is saved on the server (play it on any device), you join the players’ leaderboard, and your selling and buying count in the shared market.</p>
          <button class="btn gold" type="button" data-act="acctpage" style="align-self:flex-start">Log in or create your Inspirapixel account</button>
          <p class="muted" style="font-size:13px">No account? Keep playing: ${esc(S.company)} stays saved in this browser.</p>`
        : `<h3>Play online</h3><p class="muted" style="font-size:13px">This copy of the game was opened as a file, so it plays offline. Open it at brickncoin.com to play online.</p>`;
    } else {
      pane = `<h3>${esc(S.company)}</h3><div class="mstats">
          ${stat('Level', `${S.level} · ${LEVELS[S.level].name}`)}${stat('Net worth', money(netWorth(), false))}${stat('Rank', '#' + playerRank())}
          ${stat('Buildings', countBuildings())}${stat('Goals done', `${S.goal} of ${GOALS.length}`)}${stat('Time played', playTime(S.t))}</div>`;
    }
    return { sig: `menu|${tab}|${UI.helpPg}|${conf}|${AUD.set.musicOn}|${AUD.set.sfxOn}|${S.tut}|${!!document.fullscreenElement}|${tab === 'about' ? Math.floor(S.t / 60) : ''}|${NET.token}|${tab === 'online' ? NET.online + '|' + NET.away + '|' + Math.floor(NET.lastSave / 60000) : ''}`,
      title: 'Menu', html: `<div class="mwrap">${nav}<section class="mpane">${pane}</section></div>` };
  },
};

/* ---------- stock chart (drawn at half resolution for a pixel look) ---------- */
function drawStockChart() {
  const c = $('#stChart'); if (!c) return;
  const W = Math.max(120, Math.floor(c.clientWidth / 2)), H = 120;
  if (c.width !== W) { c.width = W; c.height = H; }
  if (UI.investTab === 'players') return drawSmoothChart(c, pubSeries(UI.pubSel, UI.pubTF || '1d'));   // v0.13: a player's company
  if (UI.investTab === 'sale') return drawSmoothChart(c, simSeries(UI.simSel));   // v0.50: a made-up one, for sale
  let h;
  {
    const A = UI.investTab === 're' ? { p: S.house.i, h10: S.house.h10, h60: S.house.h60, h300: S.house.h300 } : S.assets[UI.stockSel], tf = UI.stockTF;
    h = (tf === '10m' ? A.h10.slice(-60) : tf === '1h' ? A.h10.slice(-360) : tf === '1d' ? (A.h300 || []).slice(-288) : A.h60.slice(-240)).concat([A.p]);   // v0.42: a day
  }
  const ctx = c.getContext('2d'); ctx.clearRect(0, 0, W, H);
  if (h.length < 2) return;
  let lo = Math.min(...h), hi = Math.max(...h); const pad = (hi - lo) * .08 || hi * .01; lo -= pad; hi += pad;
  const up = h[h.length - 1] >= h[0], col = up ? '#9bbb55' : '#ff8a7a';
  ctx.fillStyle = '#2a1e19'; for (let g = 1; g < 4; g++) { const y = Math.round(H * g / 4); for (let x = 0; x < W; x += 3) ctx.fillRect(x, y, 1, 1); }
  const Y = v => Math.round((H - 4) - (v - lo) / (hi - lo) * (H - 8));
  let prev = Y(h[0]);
  for (let x = 0; x < W; x++) {
    const i = Math.round(x / (W - 1) * (h.length - 1)), y = Y(h[i]);
    ctx.fillStyle = up ? 'rgba(155,187,85,.16)' : 'rgba(255,138,122,.14)'; ctx.fillRect(x, y, 1, H - y);
    ctx.fillStyle = col; ctx.fillRect(x, Math.min(y, prev), 1, Math.abs(y - prev) + 1); prev = y;
  }
  const y0 = Y(h[0]); ctx.fillStyle = '#85735d'; for (let x = 0; x < W; x += 4) ctx.fillRect(x, y0, 2, 1);
}

/* ---------- toasts & ticker ---------- */
function toast(text, kind = '', ms = 2600) {
  const box = $('#toasts'), el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = text;
  for (const t of [...box.children]) if (t.textContent === text) t.remove();   // v0.53: said again, it shows once
  box.appendChild(el); setTimeout(() => el.remove(), ms); trimToasts(); placeToasts();
}
function trimToasts() { const box = $('#toasts'), most = isPhone() ? 2 : 4; while (box.children.length > most) (box.querySelector(':scope > :not(.undo)') || box.firstChild).remove(); }   // v0.53: two at most on a phone; Undo stays
// v0.31: just under the top bar, so a banner never covers your cash or net worth. v0.36: measured from the page's layout,
// not the screen: founding a company with the phone's keyboard open measured a scrolled-away top bar, and the banner sat on
// the cash once the keyboard closed. Placed again whenever the window changes size.
function placeToasts() {
  const top = $('#top'), box = $('#toasts'), inGame = top && !$('#app').hidden && top.offsetHeight;
  // v0.53: with a window open they sit at the bottom, not over what you're reading; otherwise clear of the tutorial's card
  const low = !!(inGame && UI.modal); box.classList.toggle('low', low);
  // v0.54: beside a sideways phone's panel, not over it (they covered its Close button)
  const sd = $('#side'), by = inGame && !low && isFlat() && UI.sheet && sd.offsetWidth ? VIEW.W - sd.offsetWidth : 0, x0 = by ? $('#mapwrap').offsetLeft + $('#main').offsetLeft : 0;
  box.style.left = by ? (x0 + by) / 2 + 'px' : ''; box.style.maxWidth = by ? by - x0 - 16 + 'px' : '';
  if (low) { box.style.top = ''; return; }
  let y = inGame ? top.offsetTop + top.offsetHeight + 10 : 12;
  if (inGame && box.children.length) for (const co of [$('#coach'), $('#goalPill'), $('#cobar')]) {   // v0.54: the goal line and the companies' names too
    if (co.hidden || !co.offsetHeight || co.offsetTop > 120) continue;
    const c = boxOf(co), b = boxOf(box);
    if (b.left < c.right + 8 && b.right > c.left - 8) y = Math.max(y, co.offsetTop + $('#main').offsetTop + co.offsetHeight + 12);
  }
  box.style.top = y + 'px';
}
addEventListener('resize', placeToasts);
if (window.visualViewport) visualViewport.addEventListener('resize', placeToasts);
/* v0.36: tearing down, made easy: a Tear down mode on the map (one tap on a building tears it down), Tear down all of one kind
   (the HQ and a building's panel), and an Undo on the banner for a few seconds after each. Never the HQ. */
const TEAR = { undo: [], el: null, timer: 0, ms: 6000 };
function tearMode(on) {
  UI.tear = !!on; if (on) { selectLot(-1); closeModal(); }
  const b = $('#tearBtn'); b.setAttribute('aria-pressed', UI.tear); b.querySelector('.mt-l').textContent = UI.tear ? 'Done' : 'Tear down';
  const bar = $('#tearBar'); bar.hidden = !UI.tear;
  if (UI.tear) bar.innerHTML = `<span><b>Tear down:</b> tap a building<span class="tb-long"> to tear it down. You get ${TEAR_DOWN * 100}% of what it cost back, and can undo it for a few seconds</span>.</span><button class="btn small" type="button" data-act="tearmode">Done</button>`;
  renderGoalPill();
}
function tearDone(u, what, quiet) {
  if (!u.lots.length) return;
  TEAR.undo.push(u); if (TEAR.undo.length > 30) TEAR.undo.shift();
  if (!quiet) sfx('demolish');
  for (const [i] of u.lots) { const { x, y } = lotXY(i); for (let k = 0; k < 6; k++) emitSmoke(x + 8 + Math.random() * (LOT - 16), y + LOT - 10 - Math.random() * 12, true); }
  tearToast(`${what} torn down: +${money(u.got, false)} back`);
}
function tearToast(text) {
  clearTimeout(TEAR.timer);
  let el = TEAR.el;
  if (!el || !el.isConnected) { el = TEAR.el = document.createElement('div'); el.className = 'toast good undo'; $('#toasts').appendChild(el); trimToasts(); placeToasts(); }
  el.innerHTML = `<span>${esc(text)}</span><button class="btn small" type="button" data-act="tearundo">Undo${TEAR.undo.length > 1 ? ` (${TEAR.undo.length})` : ''}</button>`;
  TEAR.timer = setTimeout(() => { el.remove(); TEAR.undo.length = 0; }, TEAR.ms);
}
function tearUndo() {
  const u = TEAR.undo[TEAR.undo.length - 1], e = undoTear(u); if (e) return e;
  TEAR.undo.pop();
  if (TEAR.undo.length) tearToast(`Put back. ${TEAR.undo.length} more you can undo`);
  else { clearTimeout(TEAR.timer); if (TEAR.el) TEAR.el.remove(); toast('Put back as it was', 'good'); }
  return '';
}
// a tap on the map while Tear down is on
function tearTap(i) {
  if (i < 0 || i >= 100) return;
  const l = S.lots[i];
  if (!l) { toast('Tap a building to tear it down, or Done to stop', ''); return; }
  if (l.b === 'hq') { toast('Your HQ stays: it runs everything else', 'bad'); sfx('error'); return; }
  tearDone(tearDown([i]), PRODUCTS[l.b].bld);
  UI.sideSig = ''; updateTop();
}
function tearAllCard() {
  const kinds = [...activeProducts()].sort((a, b) => lotsOf(b).length - lotsOf(a).length);
  if (!kinds.length) return '';
  return `<section class="card"><h3>Tear down</h3>
    <p class="muted" style="font-size:13px">Turn on <b>Tear down</b> and tap buildings on the map, or tear down every building of one kind. You get ${TEAR_DOWN * 100}% of what they cost back, and can undo it for a few seconds.</p>
    <button class="btn ghost" type="button" data-act="tearmode">Tear down on the map</button>
    ${kinds.map(p => { const n = lotsOf(p).length, conf = UI.confirm === 'tearall' + p;
      return `<div class="trade"><span style="flex:1;font-size:13px">${iconImg(p, 20)} ${n} ${PRODUCTS[p].bld}${n === 1 ? '' : 's'} <span class="muted">· ${money(tearDownGain(p), false)} back</span></span><button class="btn small ${conf ? 'danger' : 'ghost'}" type="button" data-act="tearall" data-p="${p}">${conf ? 'Tap again' : n === 1 ? 'Tear down' : 'Tear down all'}</button></div>`; }).join('')}</section>`;
}
function renderTicker() {   // the world's headlines and the company's own news, newest first
  if (!S) return;
  const n = worldNews(3).concat(S.news.slice(0, 3).map(x => ({ text: x.text, kind: x.kind, wt: x.wt == null ? -1e12 : x.wt }))).sort((a, b) => b.wt - a.wt);
  if (!n.length) return;
  const chip = k => k === 'up' ? '<span class="chip olive">UP</span>' : k === 'down' ? '<span class="chip red">DOWN</span>' : k === 'you' ? '<span class="chip gold">YOU</span>' : '<span class="chip blue">NEWS</span>';
  // v0.40: all of them, scrolling (it used to show the newest and one more, cut off with "…"). Rebuilt only when they change,
  // so the scroll doesn't jump back every time something else redraws.
  const box = $('#ticker'), key = n.map(x => x.kind + x.text).join('|');
  if (key === TICK.key && box.querySelector('.tk-run')) return; TICK.key = key;
  box.innerHTML = `<div class="tk-track"><span class="tk-run">${n.map((x, i) => `<span class="tk-item${i ? ' old' : ''}">${chip(x.kind)}<span class="tk-txt">${esc(x.text)}</span></span>`).join('<span class="tk-sep">·</span>')}</span></div>`;
  fitTicker();
}
// scroll only if it doesn't fit: a second copy follows the first, and the pair moves left by one copy's width, at a reading pace
const TICK = { key: '', w: 0, room: 0, speed: 40 };   // speed: pixels a second
function fitTicker() {
  const box = $('#ticker'), tr = box && box.querySelector('.tk-track'), run = tr && tr.querySelector('.tk-run'); if (!run) return;
  const w = run.offsetWidth, room = box.clientWidth; if (!room) return;   // hidden: done again when it shows
  if (w === TICK.w && room === TICK.room && tr.dataset.done) return; TICK.w = w; TICK.room = room; tr.dataset.done = 1;
  tr.querySelectorAll('.tk-run.dup').forEach(e => e.remove()); tr.classList.remove('go'); box.classList.remove('rolling');
  if (w <= room) return; box.classList.add('rolling');   // soft edges while it moves
  const d = run.cloneNode(true); d.classList.add('dup'); d.setAttribute('aria-hidden', 'true'); tr.appendChild(d);
  tr.style.setProperty('--tk-dur', Math.max(10, w / TICK.speed).toFixed(1) + 's'); void tr.offsetWidth; tr.classList.add('go');
}
addEventListener('resize', () => { clearTimeout(TICK.t); TICK.t = setTimeout(fitTicker, 150); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { TICK.w = 0; fitTicker(); });
// v0.31: a screen that isn't open yet, or has nothing in it yet: a picture, what it's for, and (for a level) how far off it is
function lockCard(icon, title, text, lv) {
  const L = lv && LEVELS[lv], v = L ? Math.min(1, Math.max(0, levelValue() / L.nw)) : 0;
  return `<section class="card lockcard">${iconImg(icon, 54)}<div><h3>${title}</h3><p class="muted">${text}</p>
    ${L && S.level < lv ? `<div class="bar"><i style="width:calc(${(v * 100).toFixed(1)}% - 2px)"></i></div><small class="muted">${money(levelValue(), false)} of ${money(L.nw, false)} for Level ${lv} (${L.name})</small>` : ''}</div></section>`;
}
function renderNav() {
  const b = (act, icon, label, short, key) => `<button class="btn ghost" type="button" data-act="${act}" aria-label="${label}" title="${label}">${iconImg(icon, 36)}<span class="lg">${label}</span><span class="sm">${short}</span> <kbd>${key}</kbd></button>`;
  $('#nav').innerHTML = b('prod', 'gear', 'Production', 'Produce', 'P') + b('market', 'crate', 'Market', 'Market', 'M') + b('stocks', 'bars', 'Invest', 'Invest', 'S') + b('orders', 'hamper', 'Orders', 'Orders', 'O') + b('board', 'trophy', 'Leaderboard', 'Ranks', 'L') + b('hq', 'house', 'HQ', 'HQ', 'H');
  $('#coinIcon').innerHTML = iconImg('coin', 36, 'Cash');
  $('#fullIcon').innerHTML = iconImg('full', 27);
  $('#fullBtn').hidden = isHandset() && !canFull();   // v0.54: an iPhone has no full screen to go to
  { const t = $('#turnBtn'), up = VIEW.want === 'side'; t.hidden = !isHandset(); t.title = up ? 'Play upright' : 'Play sideways'; t.setAttribute('aria-label', t.title); $('#turnIcon').innerHTML = iconImg('turn', 27); }
  document.querySelectorAll('#top .pi').forEach(e => { e.innerHTML = iconImg(e.dataset.pi, 16); });
  renderSoundBtn();
}
function renderSoundBtn() {
  const on = soundOn(), b = $('#soundBtn');
  if (b.dataset.on === String(on)) return;
  b.dataset.on = on; b.setAttribute('aria-pressed', on); b.title = on ? 'Sound is on: tap to mute' : 'Sound is off: tap to turn it on';
  $('#soundIcon').innerHTML = iconImg(on ? 'sound' : 'mute', 27);
}

/* ---------- shared by both menus: How to Play and settings ---------- */
// v0.35: how many the Market's Buy and Sell buttons move (Max: as many as your storage and cash allow)
const MKT_QS = [1, 10, 50, 100, 500, 1000, 5000, 'max'];
function mktQ() { const v = mainCo().mktQ; return MKT_QS.includes(v) ? v : 10; }
const HELP = [
  { art: () => bigArt(buildingPreview('wood', 2)), t: 'Build', p: [
    'Tap an <b>empty lot</b> in town and pick a building.',
    '<b>Raw producers</b> (wood, wheat, ore) need nothing: they make goods and sell them for you, so your cash goes up on its own.',
    'Tap a building to <b>upgrade</b> it. Each level is faster, and the building grows.',
    ...(isTouch() ? ['<b>Drag</b> the map to look around, and use <b>two fingers</b> to zoom. ' + (isHandset() ? 'The game plays sideways; the <b>turn button</b> at the top switches it to upright and back.' : '')] : [])] },
  { art: () => bigArt(buildingPreview('planks', 3)), t: 'Make better goods', p: [
    'Open <b>Production</b> (P) to unlock new products.',
    '<b>Factories</b> turn goods into better goods: wood → planks → chairs → furniture → grand pianos.',
    'A factory short of materials can <b>buy them</b> from the market, at 15% more.'] },
  { art: () => bigArt(buildingPreview('hq', 4)), t: 'Grow', p: [
    'Your <b>HQ</b> can run a limited number of building levels. Add room to it to grow, or <b>replace</b> a building with a better one (or all of one kind).',
    'To <b>tear down</b> buildings, tap the <b>hammer</b> at the bottom right of the map (or press D), then tap each one; you get 40% of what it cost back, and <b>Undo</b> puts it back for a few seconds. Your HQ’s Tear down card takes away all of one kind at once.',
    'Your HQ can also <b>upgrade all</b> and fill every empty lot with <b>Best pick</b> in one tap. Best pick counts how your own selling lowers prices.',
    'You can make <b>5 different products</b> at once, so pick a direction.',
    'Buildings go up to <b>Lv 5</b>. From <b>Level 5</b> they can grow one level higher for each level (Lv 11 at Level 10), and your HQ can add a storey of room to match.',
    'Buildings cost a little <b>upkeep</b> each minute, but nothing while they wait for materials.',
    'Out of money with nothing built and nothing to sell? The <b>town council</b> pays for a first building.'] },
  { art: () => icoArt('trophy'), t: 'Open the town', p: [
    'Growing your <b>company</b> opens new parts of town: its value, plus all you put into your HQ, storage and research.',
    `<b>Market Row</b> at ${money(LEVELS[2].nw, false)}, <b>Industrial Park</b> at ${money(LEVELS[3].nw, false)}, <b>Gold Hill</b> at ${money(LEVELS[4].nw, false)}.`,
    'Follow the <b>goals</b> for cash rewards: they point you to each new thing as it opens, show how far a level has got, and say what you’re saving for.'] },
  { art: () => icoArt('bars'), t: 'Markets', p: [
    'Sell a lot of one thing and its <b>price drops</b>, so spread out. Booms and slumps in the news move prices too. In <b>Invest</b>, Millbrook’s stocks and PixCoin climb over days on average (the riskier, the more, with bigger swings), and buying or selling them never moves their price. Pick how many the Market’s <b>Buy</b> and <b>Sell</b> move at a time, up to <b>Max</b> (all your storage and cash allow).',
    'Your <b>profit</b> counts goods made into storage at their normal price, so holding them back for a better price isn’t a loss.',
    '<b>Invest</b> (S) in Millbrook’s companies (dividends of 4% to 7% an hour), the index fund or PixCoin, and buy homes that pay <b>rent</b>.',
    'The stock market and the news are <b>the same for every player</b>, live.'] },
  { art: () => bigArt(buildingPreview('hq', 3)), t: 'Several companies', p: [
    'At <b>Level 3</b> you can found a second company, at Level 5 a third, Level 6 a fourth and Level 8 a fifth: tap the <b>▾ at the top left</b>. Each has its own town, HQ and products. Give it enough and it can <b>start at Level 2 or 3</b>.',
    'Tap a name on the map (or press <b>1</b> to <b>5</b>) to switch. The one you’re in runs at <b>full speed</b>; the others as fast as their <b>manager</b>: half speed with none, 70% with a ★, 85% with a ★★, full speed with a ★★★. The <b>leaderboard</b> counts them all: your part of each.',
    'For one you’re not in, <b>hire a manager</b> to <b>grow it</b> or <b>send profit home</b>. You hire one from that company’s cash: a <b>★ Assistant</b> builds what it already makes, a <b>★★ Manager</b> also researches new products, a <b>★★★ Director</b> also saves up for the best buys. Each makes several moves at once when it has money to spend. Under <b>What it may do</b> you choose what it builds, whether it upgrades, adds HQ room, buys property or (★★★) replaces weak buildings, and how much cash it keeps. It never replaces a building unless you say yes. While it runs the company it takes a <b>salary</b> of 5%, 10% or 20% of the profit, and each Director after your first asks 5% more (25%, 30%, …), kept from when you hire it. In a company that’s fully built, a ★★ often pays better than a third Director; Directors pay most while a company grows. Without one, it runs at half speed, as you left it. Money that comes to you (a company sold or closed, profit sent home, your own dividends) goes into your <b>home company</b>: your first one that’s all yours. <b>Move money</b> from one company to another; money moved in doesn’t count toward a company’s levels. A public company’s money can’t simply move (part of it is its shareholders’), but one company can <b>lend</b> to another: the borrower pays 1% an hour until it pays it back.',
    'A <b>public</b> company can found one with <b>its own money</b>, and owns it: your part is the same as your part of that company.',
    'The <b>Business shop</b> (Your companies → Shop) sells upgrades: a sales team, a bulk buyer, a maintenance crew and automation, three levels each. Each company pays for its own; <b>All companies</b> buys the next level everywhere at once.'] },
  { art: () => bigArt(buildingPreview('sofa', 4)), t: 'Working together', p: [
    'From <b>Level 3</b>, what a building makes <b>for your own factories</b> (and your supply lines) comes out <b>in bulk</b>: a Lumber Camp can feed a whole row of sawmills. What’s sold is made as before.',
    'A <b>supply line</b> (Your companies) sends a good from one of your companies to another as fast as it’s used, free between companies with the same owners. Between ones with different owners (two public companies, say) the one receiving pays the market price. So one town can make what another needs.',
    'Goods made from your own goods <b>all the way down</b> sell for more: up to +55% for a Grand Piano, with ★ stars. Each company can pick a <b>speciality</b> at Level 3.'] },
  { art: () => icoArt('hamper'), t: 'Orders and mastery', p: [
    'From <b>Level 2</b>, customers send <b>orders</b> (O): so many of something by a time, for well over the price. <b>Take</b> one and your companies send it what they make until it’s filled, and you’re paid as it goes. Only goods your own buildings made count.',
    'Delivering builds <b>reputation</b>: bigger customers, bigger orders, more kinds of goods at once. Letting a taken order run out costs some.',
    'From <b>Level 3</b>, every good you make builds <b>mastery</b>: each level makes its buildings 2% faster, in all your companies, with no top.'] },
  { art: () => icoArt('trophy'), t: 'Past Gold Hill', p: [
    'Your company keeps growing past Gold Hill: <b>six more levels</b>, up to the Tycoon of Millbrook at $10B. Each one opens something new (your HQ lists them).',
    '<b>Landmarks</b> rise north of town from Level 4. Tap one: each of its three stages takes cash and goods (made by your buildings or bought at the Market), and helps all your companies.',
    'From <b>Level 7</b> the Bank lends against your company, at 3% an hour.'] },
  { art: () => icoArt('house'), t: 'Going public', p: [
    'At Level 3, worth $100,000, your company can <b>go public</b> (Invest → Your companies): sell <b>5% to 49%</b> of it to investors in new shares. The money goes into the company, <b>all at once</b>. <b>Any</b> of your companies can go public, including one another company owns: the first at Level 3, a second at Level 5, a third at 6, a fourth at 7 and a fifth at 8 (your best company’s level). <b>Go private</b> buys every share back at today’s price plus 10%. A public company’s money can’t simply be moved to you (part of it is its shareholders’): pay a <b>special dividend</b> and your part goes into your home company.',
    '<b>Investors set the price</b>: 10% under what it’s worth, and the bank keeps 5%. You pick the <b>ticker</b> and the <b>dividend</b>: how much of the profit you pay out.',
    'What you sold belongs to the shareholders, with their share of the profit. You keep more than half, so you always run it. The leaderboard counts <b>your part</b>, and investors’ money doesn’t count toward the next level.',
    'Players buy <b>new shares</b> from your company too, and their money comes into it, while you keep 51%. Sold more than 49% before the rules changed? <b>Take back control</b> in Invest → Your companies: buy investors’ shares back at what they paid, up to 51%, once. After that the company sells no new shares.'] },
  { art: () => icoArt('trophy'), t: 'Players’ companies', p: [
    'Buy <b>other players’ shares</b> in Invest → Players, with the cash of the company you’re in, which owns them and gets their dividends: they’re <b>new shares</b>, so the money goes to that company. The owner always keeps 51%; you can own up to <b>10%</b> of a company, all players together 20%. You get your part of the dividends, even while you’re away. A big order moves the price as it goes through.',
    '<b>Buy a whole company:</b> any of a player’s companies, public or not (Invest → Players), paid by the company you’re in (a public one owns what it buys). Offer its owner 10% to 100% over its market value. They have a day to say yes. On a yes it becomes one of your companies, and its shareholders get your price too. On a no, your money comes back.',
    'An owner can <b>offer</b> players a price for their shares, or <b>buy shares back</b> from investors. Offers for your own company show up in Invest → Your companies: you decide.'] },
  { art: () => icoArt('house'), t: 'Companies for sale', p: [
    'Millbrook’s other companies, run by people who aren’t players, open every few hours and grow at their own pace. <b>Invest → For sale</b> lists them, with what each makes, its buildings, cash and profit.',
    '<b>Buy one</b> and it becomes one of your companies, just as you saw it (you need room for another company). The company you’re in pays; a public one owns what it buys. It comes without a manager.',
    'Owners know what their company is worth: they ask at least what it would cost you to set it up, more for a business that’s running and growing, and some of its profit. You can <b>haggle</b>: they may take a little less, or say what they would take. Offer far too little and they won’t talk to you for half an hour. Each one can be bought once: first come, first served.'] },
  { art: () => icoArt('coin'), t: 'While you’re away', p: [
    'Closed, or left untouched for 10 minutes, your company keeps running at <b>25% speed</b> for up to 2 hours. <b>Rent</b> from your property keeps coming in full, for up to 8.',
    'Your game saves itself in this browser. A <b>save code</b> (Menu → Save &amp; Transfer) moves your company to another device. When a save is replaced (a new company, Start over, a save code, a copy from another device), the old one is kept under <b>Earlier saves</b> on the main menu, so you can get it back.',
    'Online, your company is saved on the server. If it’s open on two devices or tabs, the one that’s behind <b>stops</b> and asks which copy to keep, so an old copy never overwrites a newer one.',
    'The <b>leaderboard</b> shows who’s <b>playing</b> now, who’s <b>away</b> (the game is open, but nobody has touched it for 5 minutes), and when everyone else last played.'] },
  { art: () => icoArt('bars'), t: 'Community', p: [
    '<b>Community</b> (main menu, or Menu → Community) is where players talk. The <b>Discussion</b> board is for questions, tips and news; posts from the game’s maker are marked.',
    'In <b>Community voting</b>, suggest an idea for the game, vote for the one you want most (you can change your vote), and comment on any of them.',
    'Log in (Menu → Online) to post. Keep it friendly: rude words and links aren’t allowed.'] },
  ...(CARDS_OPEN ? [{ art: () => icoArt('trophy'), t: 'Trading Cards', p: [
    '<b>Trading Cards</b> (main menu, or Menu → Trading Cards) are packs of five pixel-art cards: Millbrook’s goods, buildings, tycoons and landmarks, and Olympus Hunt’s monsters and gods. One collection, on your Inspirapixel account, in both games.',
    'A pack costs <b>100 coins</b>. Coins come from playing: reaching levels, your first producer and factory, orders, going public, landmarks, and three <b>bounties</b> a day plus one a week. Your first visit brings 300.',
    'Coins pop up as you earn them. The <b>Library</b> keeps every card you’ve found, with the odds for each pack.',
    'Extra copies of a card are <b>spares</b>. Sell them in the <b>Shop</b> for <b>gems</b>, which buy <b>power-ups</b> (Rush, New orders, Overtime and Golden Hour, for Brick & Coin; others for Olympus Hunt) and forge cards you’re missing. A power-up arrives in your company within a few seconds.',
    'In <b>Trades</b> you can swap spares with other players, card for card. Both sides have to be close in value.'] }] : []),
];
const noKeys = t => isTouch() ? t.replace(/ \(or press [^)]*\)| \([A-Z]\)/g, '') : t;   // v0.54: a phone has no P to press
function bigArt(src) { return `<img src="${src}" alt="">`; }
function icoArt(name) { return `<img class="ico" src="${iconURL(name)}" alt="">`; }
function helpHTML() {
  const n = HELP.length, k = UI.helpPg = clamp(UI.helpPg, 0, n - 1), h = HELP[k];
  return `<div class="hpage"><div class="hart">${h.art()}</div><div><h3>${h.t}</h3>${h.p.map(x => `<p>${noKeys(x)}</p>`).join('')}</div></div>
    <div class="hnav"><button class="btn ghost small" type="button" data-act="helppg" data-v="-1" ${k === 0 ? 'disabled' : ''}>Back</button>
      <span class="hdots" role="img" aria-label="Page ${k + 1} of ${n}">${HELP.map((_, i) => `<i class="${i === k ? 'on' : ''}"></i>`).join('')}</span>
      <button class="btn small" type="button" data-act="helppg" data-v="1" ${k === n - 1 ? 'disabled' : ''}>Next</button></div>`;
}
function settingsHTML() {
  const A = AUD.set, onOff = k => `<div class="seg" role="group" aria-label="${k === 'musicOn' ? 'Music' : 'Sound effects'}">${[[true, 'On'], [false, 'Off']].map(([v, l]) =>
    `<button type="button" data-act="aset" data-k="${k}" data-v="${v ? 1 : 0}" aria-pressed="${A[k] === v}">${l}</button>`).join('')}</div>`;
  return `<div class="sets">
    <div class="setrow"><span>Music</span>${onOff('musicOn')}<input type="range" min="0" max="10" step="1" value="${Math.round(A.music * 10)}" data-set="music" aria-label="Music volume"></div>
    <div class="setrow"><span>Sound effects</span>${onOff('sfxOn')}<input type="range" min="0" max="10" step="1" value="${Math.round(A.sfx * 10)}" data-set="sfx" aria-label="Sound effects volume"></div>
    ${isHandset() ? `<div class="setrow"><span>Hold your phone</span><div class="seg" role="group" aria-label="Which way up to play">${[['side', 'Sideways'], ['up', 'Upright']].map(([v, l]) => `<button type="button" data-act="${VIEW.want === v ? '' : 'flip'}" aria-pressed="${VIEW.want === v}">${l}</button>`).join('')}</div></div>` : ''}
    ${isHandset() && !canFull() ? '' : `<div class="setrow"><span>Full screen</span><button class="btn ghost small" type="button" data-act="full">${document.fullscreenElement || document.webkitFullscreenElement ? 'Leave full screen' : 'Go full screen'}</button></div>`}
    <p class="muted" style="font-size:12px">Each part of town has its own tune. Sound settings are kept on this device.</p></div>`;
}
function playTime(sec) { const m = Math.floor(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; }

/* ---------- the starting menu (v0.06): a town drifting by behind the logo, the menu, the live market ---------- */
const START_INFO = {
  wood: { leads: 'Planks, Charcoal, Chairs, Paper, Books, Furniture, Pianos' },
  wheat: { leads: 'Flour, Bread, Pasta, Lunch Boxes, Canned Food, Gift Hampers' },
  ore: { leads: 'Iron, Nails, Steel, Tools, Motor Cars' },
};
// v0.48: why an earlier save was kept
const BAK_WHY = { new: 'replaced by another company', kept: 'replaced by another copy', older: 'replaced by a newer copy', over: 'Start over', restore: 'replaced by an earlier save', code: 'replaced by a save code' };
function bakOnlineFetch() { if (!NET.token) return; UI.bakOnl = undefined; netCall('/backups').then(d => { UI.bakOnl = Array.isArray(d.list) ? d.list : []; }, () => { UI.bakOnl = []; }).then(() => { if (UI.tpage === 'saves' && !running) renderTitle('saves'); }); }
let TITLE_SAVE = null, TITLE_TOWN = null;   // the company saved in this browser (shown on Continue), the backdrop picture
const TPAGES = {
  new() {
    const pick = UI.startPick, ex = TITLE_SAVE === 'both' ? NET.cloud : TITLE_SAVE;
    const cards = ['wood', 'wheat', 'ore'].map(p => `<button type="button" class="pick" data-act="pick" data-p="${p}" aria-pressed="${pick === p}">
      <img class="px prev" src="${buildingPreview(p)}" alt=""><span class="pk-txt"><b>${PRODUCTS[p].name}</b><span>${PRODUCTS[p].bld}</span><span>Leads to: ${START_INFO[p].leads}</span></span></button>`).join('');
    return `<h2>New company</h2><form class="start-form" id="startForm">
      <label>Company name<input id="coInput" maxlength="24" autocomplete="off" placeholder="e.g. Oakline Co." value=""></label>
      <div class="muted" style="font-size:14px">Pick your starting material. It decides your first direction. You can branch out later.</div>
      <div class="picks">${cards}</div>
      <div class="start-err" id="startErr"></div>
      ${ex ? `<div class="twarn">This replaces ${esc(ex.company)} ${NET.token ? 'online and in this browser' : 'in this browser'}. You can get it back from <b>Earlier saves</b> on the main menu.</div>` : ''}
      <div class="tfoot"><button class="btn ghost" type="button" data-act="tpage" data-v="home">Back</button>
        <button class="btn gold" type="submit" id="tgo" style="font-size:18px;padding:12px 28px">Open for business</button></div></form>`;
  },
  account() {   // v0.07: log into or create an Inspirapixel account (the same accounts as Olympus Hunt: a name and a password)
    if (NET.token) return `<h2>Your Inspirapixel account</h2><p>Logged in as <b>${esc(NET.name)}</b>. Your company is saved on the server, so you can carry on from any device, and you’re on the players’ leaderboard.</p>
      <div class="tfoot"><button class="btn ghost" type="button" data-act="tpage" data-v="home">Back</button><button class="btn" type="button" data-act="logout">Log out</button></div>`;
    return `<h2>Log into your Inspirapixel account</h2><form class="start-form" id="acctForm">
      <p class="muted" style="font-size:14px">One Inspirapixel account works in every Inspirapixel game: if you play Olympus Hunt, it’s the same name and password. New here? Fill these in and press <b>Create account</b>. Online, your company is saved on the server, you join the players’ leaderboard, and your selling moves the shared market.</p>
      <label>Name<input id="acName" maxlength="20" autocomplete="username" autocapitalize="off" spellcheck="false"></label>
      <label>Password<input id="acPw" type="password" maxlength="100" autocomplete="current-password"></label>
      <div class="start-err" id="acErr"></div>
      <div class="tfoot"><button class="btn ghost" type="button" data-act="tpage" data-v="home">Back</button>
        <button class="btn ghost" type="button" data-act="register" id="acNew">Create account</button>
        <button class="btn gold" type="submit" id="acGo" style="font-size:18px;padding:12px 28px">Log in</button></div>
      <p class="muted" style="font-size:13px"><a href="https://olympushunt.com/account.html?forgot" target="_blank" rel="noopener" class="linkbtn">Forgot password?</a> Names are 3 to 20 letters, numbers or underscores. Once you’re in, add an email on your <a href="https://olympushunt.com/account.html" target="_blank" rel="noopener" class="linkbtn">account page</a> so a forgotten password can be reset. No account? You can still play: your company is saved in this browser.</p></form>`;
  },
  pick() {   // v0.07: the account's online company and this browser's are different companies
    const L = loadLocal(), C = NET.cloud, card = (o, v, where) => o ? `<button type="button" class="tbtn" data-act="usesave" data-v="${v}">${where}<small>${esc(o.company)} · Lv ${o.level} · ${money(o.cash, false)}</small></button>` : '';
    return `<h2>Which company?</h2><p class="muted" style="font-size:14px">Your account has a company saved online, and this browser has a different one. Pick the one to play. The other one isn’t lost: it’s kept under <b>Earlier saves</b> on the main menu.</p>
      <nav class="tmenu" aria-label="Companies">${card(C, 'cloud', 'Online')}${card(L, 'local', 'This browser')}</nav>
      <div class="tfoot"><button class="btn ghost" type="button" data-act="tpage" data-v="home">Back</button></div>`;
  },
  clash() {   // v0.34: another tab or device saved this company after this copy was opened (NET.clash: what the server has)
    const c = NET.clash || {}, ago = c.savedAt ? Math.max(0, Math.round((nowMs() - c.savedAt) / 60000)) : null, sure = UI.confirm === 'clashkeep';
    const when = ago == null ? '' : ago < 1 ? 'just now' : `${agoTxt(ago)} ago`, R = S ? mainCo() : null;
    return `<h2>Saved somewhere else</h2><p class="muted" style="font-size:14px">Another tab or device saved <b>${esc(c.company || 'your company')}</b> ${when}, after this copy was opened. So that one copy can’t overwrite the other, this one has stopped. Pick the one to carry on with.</p>
      <nav class="tmenu" aria-label="Which copy">
        <button type="button" class="tbtn main" data-act="clashload">Load the newer copy<small>${esc(c.company || '')} · Lv ${c.level || '?'} · ${money(c.nw || 0, false)}${c.cos > 1 ? ` · ${c.cos} companies` : ''} · saved ${when}</small></button>
        ${R ? `<button type="button" class="tbtn" data-act="clashkeep">${sure ? 'Tap again to replace it' : 'Keep this copy instead'}<small>${sure ? 'The newer copy goes to Earlier saves' : `${esc(R.company)} · Lv ${topLevel()} · ${money(netWorth(), false)}${allCos().length > 1 ? ` · ${allCos().length} companies` : ''}`}</small></button>` : ''}</nav>
      <div class="start-err" id="clashErr"></div>`;
  },
  saves() {   // v0.48: earlier saves: this browser's and (logged in) the server's, newest first
    const me = (NET.name || '').toLowerCase(), loc = bakLocalList().map((b, i) => ({ ...b, k: 'l:' + i })).filter(b => !NET.token || !b.acct);   // logged in: the server has your account's own, and another account's stay with it
    const onl = NET.token ? (UI.bakOnl || []).map(b => ({ ...b, k: 'o:' + b.id })) : [];
    const row = (b, where) => { const sure = UI.confirm === 'bak' + b.k, ago = Math.max(0, Math.round((nowMs() - b.t) / 60000));
      return `<button type="button" class="tbtn${sure ? ' danger' : ''}" data-act="bakuse" data-v="${b.k}">${sure ? `Tap again to play ${esc(b.company)}` : `${esc(b.company)} · Lv ${b.level || 1}${b.cos > 1 ? ` · ${b.cos} companies` : ''}${b.nw ? ` · ${money(b.nw, false)}` : ''}`}
        <small>${sure ? `What you have now is kept here instead` : `${where} · ${BAK_WHY[b.why] || 'replaced'} ${ago < 1 ? 'just now' : agoTxt(ago) + ' ago'}`}</small></button>`; };
    const list = [...onl.map(b => row(b, 'Online')), ...loc.map(b => row(b, 'This browser'))].join('');
    return `<h2>Earlier saves</h2><p class="muted" style="font-size:14px">When a company’s save is replaced (a new company, the other of two, Start over, a save code, a copy from another device), the one it replaced is kept here for a while. Tap one to play it again.</p>
      <nav class="tmenu" aria-label="Earlier saves">${list || `<p class="muted" style="font-size:14px">${NET.token && UI.bakOnl === undefined ? 'Loading…' : 'None yet: nothing has been replaced.'}</p>`}</nav>
      <div class="start-err" id="bakErr"></div>
      <div class="tfoot"><button class="btn ghost" type="button" data-act="tpage" data-v="home">Back</button></div>`;
  },
  help() { return `<h2>How to play</h2>${helpHTML()}<div class="tfoot"><button class="btn ghost" type="button" data-act="tpage" data-v="home">Main menu</button></div>`; },
  settings() { return `<h2>Settings</h2>${settingsHTML()}<div class="tfoot"><button class="btn ghost" type="button" data-act="tpage" data-v="home">Back</button></div>`; },
  news() {   // What's New (v0.50: release notes with a list of releases beside the one picked); reading it clears the NEW badge
    seenNews();
    return `<h2>What’s new</h2>${wnHTML()}<div class="tfoot"><button class="btn ghost" type="button" data-act="tpage" data-v="home">Back</button></div>`;
  },
};
function renderTitle(page) {
  if (page) UI.tpage = page;
  if (UI.tpage === 'home' && cardsOn()) cardsPeek();   // v0.52: the Trading Cards line (asked at most every 30 s)
  const st = $('#start'), pg = UI.tpage, both = TITLE_SAVE === 'both', ex = both ? null : TITLE_SAVE;
  if (!$('#tbox')) {   // built once, so changing pages doesn't restart the drifting town
    st.innerHTML = `<div class="ttown" id="ttown"></div><div class="tshade"></div><div class="tbox" id="tbox"></div><footer class="tmarket" id="tmarket" aria-label="The live market"></footer>`;
    paintTitleTown();
  }
  const head = `<header class="thead"><div class="brand">INSPIRAPIXEL</div><h1 class="title">Brick &amp; <span class="shine">Coin</span></h1><div class="ver">${VERSION}</div></header>`;
  const home = `<nav class="tmenu" aria-label="Main menu">
    ${ex ? `<button type="button" class="tbtn main" data-act="continue">Continue<small>${esc(ex.company)} · Lv ${ex.level} ${LEVELS[ex.level] ? LEVELS[ex.level].name : ''} · ${money(ex.cash, false)}${NET.token ? ' · online' : ''}</small></button>` : ''}
    ${both ? '<button type="button" class="tbtn main" data-act="tpage" data-v="pick">Continue<small>Choose a company</small></button>' : ''}
    <button type="button" class="tbtn ${ex || both ? '' : 'main'}" data-act="tpage" data-v="new">New Company</button>
    <div class="tgrid">
      <button type="button" class="tbtn" data-act="tpage" data-v="help">How to Play</button>
      <button type="button" class="tbtn" data-act="tpage" data-v="community">Community</button>
      <button type="button" class="tbtn" data-act="tpage" data-v="news">What's New${newsUnseen() ? '<span class="tnew chip gold">NEW</span>' : ''}</button>
      <button type="button" class="tbtn" data-act="tpage" data-v="settings">Settings</button>
    </div>
    ${cardsOn() ? `<button type="button" class="tbtn" data-act="cards">Trading Cards<small>${esc(cardsLine())}</small></button>` : ''}
    ${NET.token || bakLocalList().length ? '<button type="button" class="tbtn" data-act="tpage" data-v="saves">Earlier saves<small>Get back a company that was replaced</small></button>' : ''}
    ${!NET_API ? '' : NET.token ? `<div class="tacct">Inspirapixel account: <b>${esc(NET.name)}</b> · <button type="button" class="linkbtn" data-act="tpage" data-v="account">Account</button>${cmOwner() ? ' · <button type="button" class="linkbtn" data-act="tpage" data-v="owner">Dashboard</button>' : ''}</div>`
      : '<button type="button" class="tbtn" data-act="tpage" data-v="account">Play Online<small>Log into your Inspirapixel account</small></button>'}
    ${isHandset() ? `<button type="button" class="tturn" data-act="flip">${iconImg('turn', 18)} ${VIEW.want === 'side' ? 'Play holding the phone upright' : 'Play sideways'}</button>` : ''}</nav>`;
  const box = $('#tbox');
  box.className = 'tbox' + (pg === 'home' ? '' : ' sub');
  box.innerHTML = head + (pg === 'home' ? home : `<section class="tpanel${pg === 'owner' || pg === 'news' ? ' wide' : ''}">${TPAGES[pg]()}</section>`);
  if (pg === 'community') cmStart();   // v0.50
  if (pg === 'owner') owLoad();
  if (pg === 'new') $('#startForm').addEventListener('submit', e => { e.preventDefault(); startNew(); });
  if (pg === 'account' && $('#acctForm')) $('#acctForm').addEventListener('submit', e => { e.preventDefault(); doLogin(false); });
  renderTitleMarket();
}
// the NEW badge on What's New: shown until this device has opened the latest notes
const NEWS_KEY = 'inspirapixel_bizgame_seen';
function newsUnseen() { try { return localStorage.getItem(NEWS_KEY) !== WHATS_NEW[0].v; } catch (e) { return false; } }
function seenNews() { try { localStorage.setItem(NEWS_KEY, WHATS_NEW[0].v); } catch (e) {} }
/* v0.50: What's New, laid out like release notes (the owner: "cleaned up so it looks more professional"). Releases down the side
   (on a phone, along the top), grouped by month; the one picked on the right: its title, date and a tag on every change (New,
   Improved, Fixed, Balance, Note: WHATS_NEW[].k, one per item), each change's bold lead as its heading. Picking another only
   redraws the notes (#wnBody), so the list keeps its place. Used by the main menu and the game's Menu. */
const WN_TAGS = { new: ['New', 'olive'], imp: ['Improved', 'blue'], fix: ['Fixed', 'red'], bal: ['Balance', 'violet'], note: ['Note', 'dim'] };
const WN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function wnDate(d, long) { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number); return long ? `${WN_MONTHS[m - 1]} ${dd}, ${y}` : `${WN_MONTHS[m - 1].slice(0, 3)} ${dd}`; }
function wnGroup(r) { if (!r.date) return 'Earlier updates'; const [y, m] = r.date.split('-').map(Number); return `${WN_MONTHS[m - 1]} ${y}`; }
function wnTags(r) { return (r.k || '').split(' ').filter(Boolean); }
function wnNotes(v) {
  const r = WHATS_NEW.find(x => x.v === v) || WHATS_NEW[0], tags = wnTags(r), count = {};
  for (const t of tags) count[t] = (count[t] || 0) + 1;
  const sum = ['new', 'imp', 'fix', 'bal'].filter(t => count[t]).map(t => `${count[t]} ${WN_TAGS[t][0].toLowerCase()}`).join(' · ');
  const item = (x, i) => { const t = WN_TAGS[tags[i]] || WN_TAGS.new, m = x.match(/^<b>([\s\S]*?)<\/b>\s*([\s\S]*)$/);
    const head = m ? m[1].replace(/[:.]\s*$/, '') : '', body = m ? m[2].replace(/^[a-z]/, c => c.toUpperCase()) : x;
    return `<li class="wn-item"><span class="chip ${t[1]} wn-tag">${t[0]}</span><div>${head ? `<b class="wn-h">${head}</b>` : ''}${body ? `<p>${body}</p>` : ''}</div></li>`; };
  return `<header class="wn-top"><div class="wn-meta"><span class="chip gold">${r.v}</span>${r === WHATS_NEW[0] ? '<span class="chip olive">Latest</span>' : ''}${r.date ? `<span class="muted">${wnDate(r.date, true)}</span>` : ''}</div>
      <h3>${r.title}</h3>${sum ? `<p class="muted wn-sum">${sum}</p>` : ''}</header><ul class="wn-list">${r.items.map(item).join('')}</ul>`;
}
function wnHTML() {
  const sel = UI.wnSel && WHATS_NEW.some(r => r.v === UI.wnSel) ? UI.wnSel : WHATS_NEW[0].v; let g = '', rail = '';
  for (const r of WHATS_NEW) {
    const grp = wnGroup(r); if (grp !== g) { g = grp; rail += `<li class="wn-grp">${grp}</li>`; }
    rail += `<li><button type="button" class="wn-rel${r.v === sel ? ' on' : ''}" data-wn="${r.v}" aria-pressed="${r.v === sel}"><span class="wn-v">${r.v}</span><span class="wn-t">${r.title}</span>${r.date ? `<span class="wn-d">${wnDate(r.date)}</span>` : ''}</button></li>`;
  }
  return `<div class="wn2"><nav class="wn-rail" aria-label="Releases"><ul>${rail}</ul></nav><article class="wn-body" id="wnBody">${wnNotes(sel)}</article></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-wn]'); if (!b) return;
  UI.wnSel = b.dataset.wn; sfx('tap');
  document.querySelectorAll('.wn-rel').forEach(x => { const on = x.dataset.wn === UI.wnSel; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
  const body = $('#wnBody'); if (body) { body.innerHTML = wnNotes(UI.wnSel); body.scrollTop = 0; }
});
// the live market along the bottom: the same prices and news every player sees right now
function renderTitleMarket() {
  const el = $('#tmarket'); if (!el || !WS.ready) return;
  const q = t => { const A = WS.assets[t], c = changeOf(A.h10, 359); return `<span class="tq">${iconImg(asset(t).icon, 18)}<b>${t}</b> ${money(A.p)} <span class="${c >= 0 ? 'olive' : 'red'}">${pctTxt(c)}</span></span>`; };
  const n = worldNews(1)[0];
  el.innerHTML = `<span class="chip gold">LIVE MARKET</span>${q('MB10')}${q('PXC')}${q('NOVA')}${n ? `<span class="tnews">${esc(n.text)}</span>` : ''}`;
}
// the backdrop: a busy Millbrook (every area open, buildings at every level), drawn once and scaled up in whole pixels
function paintTitleTown() {
  const el = $('#ttown'); if (!el) return;
  if (!TITLE_TOWN) TITLE_TOWN = townPostcard();
  const k = Math.max(1, Math.floor(VIEW.H / 300));
  el.style.backgroundImage = `url(${TITLE_TOWN})`; el.style.backgroundSize = `${WORLD_W * k}px ${WORLD_H * k}px`;
}
function townPostcard() {
  const c = document.createElement('canvas'); c.width = WORLD_W; c.height = WORLD_H;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  drawBackground(MAX_LEVEL); x.drawImage(BG, 0, 0); BG_LEVEL = -1;   // the game draws its own town again when it starts
  const plan = { 1: ['wood', 'wheat', 'ore', 'planks', 'flour', 'charcoal', 'wood', 'wheat', 'planks', 'ore'], 0: ['chair', 'paper', 'bread', 'pasta', 'iron', 'nails', 'chair', 'bread', 'iron'],
    2: ['sofa', 'books', 'lunchbox', 'canned', 'steel', 'tools', 'steel', 'sofa', 'canned'], 3: ['piano', 'hamper', 'car', 'piano', 'car', 'hamper', 'car', 'piano', 'hamper', 'car'] };
  const spots = [];
  for (let b = 0; b < 4; b++) { let k = 0; for (let i = b * 12; i < b * 12 + 12; i++) { if (i === HQ_LOT) { spots.push({ i, b: 'hq', lv: 5 }); continue; } const t = plan[b][k++]; if (t) spots.push({ i, b: t, lv: 1 + (i * 7) % 5 }); } }
  PLOTS.forEach((pl, k) => spots.push({ i: 100 + k, house: pl.t, reno: 1 + k % 3, own: k % 3 !== 1 }));
  spots.sort((a, b) => spotXY(a.i).y - spotXY(b.i).y);
  const P = Painter(x, TX, TY);
  for (const s of spots) {
    const { x: lx, y: ly } = spotXY(s.i);
    if (s.house) {
      x.drawImage(houseSprite(s.house, s.reno), TX + lx - 6, TY + ly - 14);
      if (s.own) { P.r(lx + PLOT - 6, ly - 10, 1, 9, K); P.r(lx + PLOT - 5, ly - 10, 5, 4, K); P.r(lx + PLOT - 5, ly - 9, 4, 2, '#ebc152'); }
      continue;
    }
    const tier = s.lv;
    x.drawImage(buildingSprite(s.b, tier), TX + lx - SPR_OX, TY + ly - SPR_OY);
    if (BUILD[s.b].anim) BUILD[s.b].anim(Painter(x, TX + lx, TY + ly), .35 + s.i * .37);
    if (tier >= 2) decorAnim(Painter(x, TX + lx, TY + ly), s.b, tier, s.i * .37);
    if (s.b !== 'hq') for (let k = 0; k < s.lv; k++) { P.r(lx + 1 + k * 4, ly + LOT - 4, 4, 4, K); P.r(lx + 2 + k * 4, ly + LOT - 3, 2, 2, '#ebc152'); }
  }
  for (let k = 0; k < 14; k++) {   // people out walking
    const h = k % 3 !== 0, v = ROAD_V[k % 2];
    drawWalker(P, { x: h ? -150 + k * 61 % 760 : v.x + 3 + k % 8, y: h ? ROAD_H.y + 3 + k % 7 : -60 + k * 47 % 520, shirt: SHIRTS[k % SHIRTS.length], hair: ['#3a2416', '#140d0b', '#8a5a34', '#ebc152'][k % 4] }, k * .3);
  }
  return c.toDataURL();
}

