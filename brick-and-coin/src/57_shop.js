'use strict';
/* ============================================================================
   BUSINESS SHOP (v0.35): upgrades a company buys for itself, in Your companies → Shop. Each has three levels. "Buy for all
   companies" buys the next level in every company that can pay, each from its own cash, so a public company's shareholders
   only ever pay for what helps that company (the rule in 36_group.js). A level's price is a share of what the company is
   worth, with a floor, and counts toward its levels like research does (S.spent.shop), so buying never sets a level back.
   Effects: sellGoods (sales), factoryMarkup (supply), upkeepPerMin (upkeep), bldSpeed (speed).
   ========================================================================== */
const SHOP = {
  sales:  { name: 'Sales team',       icon: 'coin',  lv: [.02, .04, .06],  says: v => `sells everything for ${Math.round(v * 100)}% more` },
  supply: { name: 'Bulk buyer',       icon: 'crate', lv: [.12, .09, .06],  says: v => `factories pay ${Math.round(v * 100)}% over the price for materials they buy (not 15%)` },
  upkeep: { name: 'Maintenance crew', icon: 'gear',  lv: [.15, .30, .45],  says: v => `buildings cost ${Math.round(v * 100)}% less upkeep` },
  speed:  { name: 'Automation',       icon: 'robot', lv: [.03, .06, .09],  says: v => `buildings work ${Math.round(v * 100)}% faster` },
};
const SHOP_PRICE = [[.02, 5000], [.05, 50000], [.10, 500000]];   // level 1, 2, 3: a share of what the company's worth, at least this
function shopLv(c, k) { return clamp((c && c.shop && c.shop[k]) | 0, 0, 3); }
function shopVal(k, c = S) { const n = shopLv(c, k); return n ? SHOP[k].lv[n - 1] : 0; }
function shopSell(c = S) { return 1 + shopVal('sales', c); }
function shopSpeed(c = S) { return 1 + shopVal('speed', c); }
function shopUpkeep(c = S) { return 1 - shopVal('upkeep', c); }
function shopPrice(c, k) { const n = shopLv(c, k); if (n >= 3) return Infinity; const [share, min] = SHOP_PRICE[n]; return Math.max(min, share * Math.max(0, withCo(c, townValue))); }
function canShop(c, k) {
  if (!SHOP[k]) return 'No such upgrade';
  if (shopLv(c, k) >= 3) return `${c.company} has all three levels`;
  if (c.cash < shopPrice(c, k)) return `Not enough cash in ${c.company}`;
  return '';
}
function shopBuy(c, k) {
  const e = canShop(c, k); if (e) return e;
  const p = shopPrice(c, k); c.cash -= p; c.spent = c.spent || {}; c.spent.shop = (c.spent.shop || 0) + p;   // counts toward its levels, like research
  c.shop = c.shop || {}; c.shop[k] = shopLv(c, k) + 1; STEADY_MEMO = null;
  return '';
}
// every company that hasn't all three levels and can pay buys the next one, each from its own cash
function shopAllQuote(k) { let n = 0, cost = 0, short = 0; for (const c of allCos()) { if (shopLv(c, k) >= 3) continue; const p = shopPrice(c, k); if (c.cash >= p) { n++; cost += p; } else short++; } return { n, cost, short }; }
function shopBuyAll(k) {
  const q = shopAllQuote(k); if (!q.n) return q.short ? 'None of your companies has the cash for the next level yet' : 'Every company has all three levels';
  for (const c of allCos()) if (shopLv(c, k) < 3 && c.cash >= shopPrice(c, k)) shopBuy(c, k);
  return '';
}

/* ---------- on screen: Your companies → Shop ---------- */
Object.assign(LIVE, {
  shpp: k => { const p = shopPrice(S, k); return p === Infinity ? '' : money(p, false); },
  shpa: k => { const q = shopAllQuote(k); return q.n ? money(q.cost, false) : ''; },
});
function grpShopTab() {
  const l = allCos(), multi = l.length > 1;
  const rows = Object.keys(SHOP).map(k => {
    const T = SHOP[k], n = shopLv(S, k), e = canShop(S, k), q = shopAllQuote(k);
    const lvls = T.lv.map((v, i) => `<span class="chip ${i < n ? 'gold' : ''}">${i + 1}: ${i < n ? '✓ ' : ''}${Math.round(v * 100)}%</span>`).join('');
    const others = multi ? `<small class="muted">${l.map(c => `${esc(c.company)} ${shopLv(c, k)}/3`).join(' · ')}</small>` : '';
    return `<div class="shoprow">${iconImg(T.icon, 36)}<div class="nm"><b>${T.name}</b><span>${n ? `Now: ${T.says(T.lv[n - 1])}.` : `Each level: ${T.says(T.lv[0]).replace(/\d+%/, T.lv.map(v => Math.round(v * 100) + '%').join(', '))}.`}</span><span class="lvls">${lvls}</span>${others}</div>
      <div class="mgrbtns">${n < 3 ? `<button class="btn small gold" type="button" data-act="shopbuy" data-v="${k}" ${e ? `data-cost="0" data-block="${esc(e)}"` : ''}>${multi ? 'Here · ' : 'Level ' + (n + 1) + ' · '}<b data-live="shpp:${k}"></b></button>` : '<span class="chip olive">All three</span>'}
        ${multi && (q.n || q.short) ? `<button class="btn small" type="button" data-act="shopall" data-v="${k}" ${q.n ? '' : `data-cost="0" data-block="None of your companies has the cash for the next level yet"`}>All companies${q.n ? ` (${q.n}) · ` : ''}<b data-live="shpa:${k}"></b></button>` : ''}</div></div>`;
  }).join('');
  const sig = `shop|${S.company}|${l.map(c => c.company + JSON.stringify(c.shop || 0)).join()}|${Object.keys(SHOP).map(k => (canShop(S, k) ? 0 : 1) + '' + shopAllQuote(k).n).join()}`;
  return { sig, html: `<p class="m-sub">Upgrades for your companies. Each company pays from its own cash and gets the upgrade itself; a level costs a share of what that company is worth, and counts toward its levels like research. <b>All companies</b> buys the next level in every one that can pay.</p>
    <section class="card"><h3>Business shop <span class="muted">for ${esc(S.company)}${multi ? ' (you’re here)' : ''}</span></h3>${rows}</section>` };
}
