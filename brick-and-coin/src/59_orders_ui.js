'use strict';
/* ============================================================================
   ORDERS SCREEN (v0.22; v0.27: orders fill themselves): the orders board, and mastery on a building. The rules are in
   39_orders.js.
   ========================================================================== */
function timeLeft(s) { s = Math.max(0, s); if (s >= 3600) return Math.floor(s / 3600) + ' h ' + Math.floor(s % 3600 / 60) + ' min'; if (s >= 60) return Math.floor(s / 60) + ' min'; return Math.floor(s) + ' s'; }
Object.assign(LIVE, {
  // v0.27: a taken order fills itself, so it shows what's delivered; one not taken yet shows how fast you make each good
  ordhave(arg) {
    const [id, p] = arg.split('|'), o = ordersOf().list.find(x => x.id === +id); if (!o) return '';
    if (o.took) { const got = o.got[p] || 0, all = o.items[p]; return { text: got >= all ? 'all delivered' : `${qty(Math.floor(got))} of ${qty(all)} delivered`, cls: got >= all ? 'olive' : 'gold' }; }
    const r = ordRate(p); return r > 0 ? { text: `you make about ${rateTxt(r)}`, cls: 'muted' } : { text: 'none of your companies make it right now', cls: 'red' };
  },
  ordbar(arg, el) { const [id, p] = arg.split('|'), o = ordersOf().list.find(x => x.id === +id); if (!o) return; el.style.width = clamp((o.got[p] || 0) / o.items[p], 0, 1) * 100 + '%'; },
  orddue(id) { const o = ordersOf().list.find(x => x.id === +id); if (!o) return ''; const s = o.due - WT; return { text: timeLeft(s) + ' left', cls: s < 300 ? 'red' : 'muted' }; },
  ordeta(id) {
    const o = ordersOf().list.find(x => x.id === +id); if (!o) return ''; const m = ordEta(o), left = (o.due - WT) / 60;
    if (!Number.isFinite(m)) return { text: o.took ? 'Waiting: something it needs isn’t being made. Build it, or drop the order.' : 'You don’t make all of it right now.', cls: 'red' };
    const t = m < 1 ? 'under a minute' : `about ${Math.ceil(m)} min`;
    if (o.took) return { text: m <= 0 ? 'Finishing…' : `Filling as you make it: ${t} to go`, cls: m <= left ? 'olive' : 'red' };
    return m <= left * .8 ? { text: `At today’s rate: ${t} to fill.`, cls: 'olive' } : { text: `At today’s rate: ${t} to fill, and it only has ${Math.floor(left)} min. Make more first, or skip it.`, cls: 'red' };
  },
  mast(p) { const L = mastLevel(p), m = mastMade(p); if (S.level < MAST_LEVEL && !m) return `from Level ${MAST_LEVEL}`; return `Lv ${L} · +${Math.round((mastSpeed(p) - 1) * 100)}% speed · ${Math.floor(m / mastNext(p) * 100)}% to Lv ${L + 1}`; },
});
Object.assign(MODAL, {
  orders() {
    const O = ordersOf(), t = repTier(), T = REP_TIERS[t], N = REP_TIERS[t + 1], open = ordersOpen(); O.fresh = 0; for (const o of O.list) o.seen = 1;   // v0.31: the badge counts the ones you haven't seen
    const card = o => {
      const conf = UI.confirm === 'odrop' + o.id;
      return `<section class="card ord${o.took ? ' took' : ''}"><div class="corow"><h3>${esc(o.who)} ${o.took ? '<span class="chip gold">TAKEN</span>' : ''}</h3><span data-live="orddue:${o.id}" data-base=""></span></div>
        ${Object.keys(o.items).map(p => `<div class="orow">${iconImg(p, 28)}<div class="nm"><b>${qty(o.items[p])} ${PRODUCTS[p].name}</b><span data-live="ordhave:${o.id}|${p}" data-base=""></span>${o.took ? `<div class="bar olive"><i data-live="ordbar:${o.id}|${p}"></i></div>` : ''}</div></div>`).join('')}
        <div class="kv"><span>Pays</span><b class="gold">${money(o.pay, false)} <span class="muted">(${o.mult}× the usual price)</span></b><span>Reputation</span><b>+${o.rep}</b></div>
        <p data-live="ordeta:${o.id}" data-base="" style="font-size:13px;margin:0"></p>
        <div class="trade">${o.took ? `<button class="btn ${conf ? 'danger' : 'ghost'} small" type="button" data-act="odrop" data-k="${o.id}">${conf ? 'Tap again to drop it' : 'Drop it'}</button>`
          : `<button class="btn small gold" type="button" data-act="otake" data-k="${o.id}">Take it</button>`}</div></section>`;
    };
    const list = O.list.slice().sort((a, b) => (b.took - a.took) || a.due - b.due);
    const sig = `ord|${list.map(o => o.id + (o.took ? 't' : '')).join()}|${t}|${UI.confirm}|${open}|${Math.floor(WT / 5)}`;
    return { sig, title: 'Orders', html: !open ? lockCard('hamper', `Orders open at Level ${ORD_LEVEL}`, `Shops and stores will ask for batches of the goods you make, and pay well over the market price for them. Bigger customers come as your reputation grows.`, ORD_LEVEL) : `
      <p class="m-sub">Customers pay well over the price. <b>Take</b> an order and your companies send it what they make, every second, until it’s filled: you’re paid as it goes. Only goods your own buildings make count. If its time runs out, you lose a little reputation.</p>
      <section class="card"><div class="kv"><span>Reputation</span><b class="gold">${O.rep} · ${T.name}</b><span>Delivered</span><b>${O.done} order${O.done === 1 ? '' : 's'}</b>
        <span>Next</span><b>${N ? `${N.name} at ${N.rep}: bigger orders, more kinds of goods, up to ${N.slots} at a time` : 'the most trusted name in Millbrook'}</b></div></section>
      ${list.length ? `<div class="ordgrid">${list.map(card).join('')}</div>` : '<p class="muted" style="margin-top:14px">No orders right now. New ones come in every few minutes.</p>'}` };
  },
});
