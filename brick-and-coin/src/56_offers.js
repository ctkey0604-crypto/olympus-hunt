'use strict';
/* ============================================================================
   OFFERS (v0.30): buying another player's whole public company, and selling yours. The server's side is in server/index.js.
   - From Invest → Players: offer 10% to 100% over a company's market value (every share at today's price), open for a day.
     The money is set aside at once: from your wallet and the company you're in if that one is all yours (what you buy is then
     all yours), or from the company you're in if it's public (it then owns what it buys, as when it founds one).
   - The owner says yes or no in Invest → Your company. They always own more than half (49% at most is ever sold), so it's
     never a hostile takeover. Nobody can sell their only company, or one that owns others.
   - Yes: the owner's game sends the company (only the company: goals, landmarks, the orders board, your wallet and the shares
     you hold stay with you), the owner's part of the price goes into their wallet, the players who hold shares get the same
     price for theirs, and the buyer's game picks the company up at its next sync. No, ended or called off: the money comes back.
   - mainCo().offers = { out: your open offer { id, ticker, co, amount, by, payer, until }, done: ids this game has settled }.
   ========================================================================== */
const OFFER_KEEP = ['grp', 'orders', 'mast', 'lm', 'goal', 'gdone', 'gskip', 'gsince', 'tut', 'pubTut', 'chainTut', 'ordTut', 'grpTut', 'grpHow', 'settings', 'pubHold', 'pubDivIn', 'offers'];   // yours, not the company's
function offState() { const R = mainCo(); return R.offers || (R.offers = { out: null, done: [] }); }
function offDone(id) { return offState().done.includes(id); }
function offMark(id) { const d = offState().done; if (!d.includes(id)) d.push(id); if (d.length > 40) d.splice(0, d.length - 40); }
function offAck(id) { netCall('/offer/done', { id }).catch(() => {}); }

/* ---------- making one ---------- */
function offerBy() { return S.pub ? 'co' : 'me'; }   // a public company buys with its own money and owns what it buys
function offerMoney() { return offerBy() === 'co' ? Math.max(0, S.cash) : wallet() + (allYours(S) ? Math.max(0, S.cash) : 0); }
function offerPrem() { return clamp(UI.ofrp == null ? 20 : UI.ofrp, OFFER_PREM[0] * 100, OFFER_PREM[1] * 100) / 100; }
function offerQuote(L) { const px = pubPrice(L), value = px * L.total; return { px, value, amount: value * (1 + offerPrem()) }; }
function canOffer(L) { return offerWhyNot(L) || (offerMoney() < offerQuote(L).amount ? (offerBy() === 'co' ? `${S.company} doesn’t have that much cash` : `Not enough: your wallet${allYours(S) ? ` and ${S.company}’s cash` : ''} have ${money(offerMoney(), false)}`) : ''); }
function offerWhyNot(L) {   // everything but the money (that's checked on the tap, so the screen doesn't redraw while you slide)
  if (!NET.token) return 'Log in first (Menu → Online)';
  if (!L) return 'Pick a company';
  if (listedCo() && listedCo().pub.ticker === L.ticker) return 'That’s your own company';
  if (offState().out) return 'You have an offer out already: one at a time';
  const why = nextSlotWhy(); if (why) return why.replace('to found a second company', 'to own a second company').replace('for another', 'to own another');
  return '';
}
async function offerMake(t) {
  const L = pubListing(t), e = canOffer(L); if (e) throw new Error(e);
  const q = offerQuote(L), d = await netCall('/offer', { ticker: t, prem: offerPrem(), price: q.px }), amt = d.amount, by = offerBy();
  if (by === 'co') S.cash -= amt;
  else { const w = Math.min(amt, wallet()); grp().wallet -= w; if (amt - w > 0) { S.cash -= amt - w; S.put = (S.put || 0) - (amt - w); } }   // taken out to you, as when founding (it doesn't move a level)
  offState().out = { id: d.id, ticker: t, co: L.co, owner: L.owner, amount: amt, by, payer: by === 'co' ? coId(S) : null, until: d.until };
  pushNews(`${mainCo().company} offers ${money(amt, false)} for all of ${L.co}`, 'you'); saveLocal(); netSaveNow();
  return `Offer made: ${money(amt, false)} for ${L.co}. ${L.owner} has a day to say yes`;
}
async function offerCancel() {
  const o = offState().out; if (!o) throw new Error('You have no offer out');
  const d = await netCall('/offer/cancel', { id: o.id });
  offersTake(d.offers); if (offState().out && offState().out.id === o.id) { offerRefund({ id: o.id, status: 'cancelled' }); offAck(o.id); }
  return 'Offer called off: the money is back';
}

/* ---------- answering one ---------- */
function offersFor() { return (NET.offers || []).filter(o => o.role === 'seller' && o.status === 'open' && o.until > Date.now()); }
function canSell(c) {
  if (!c || !c.pub) return 'It isn’t public';
  if (allCos().length < 2) return 'You can only sell a company while you have another one: found one first (Your companies → New company)';
  if (subsOf(c).length) return `${c.company} owns other companies: close them first`;
  return '';
}
async function offerAnswer(id, yes) {
  const o = (NET.offers || []).find(x => x.id === id); if (!o) throw new Error('That offer has ended');
  if (!yes) { await netCall('/offer/answer', { id, accept: false }); NET.offers = NET.offers.filter(x => x !== o); return `You turned down ${o.buyer}’s offer`; }
  const c = allCos().find(x => x.pub && x.pub.ticker === o.ticker), e = canSell(c); if (e) throw new Error(e);
  const d = await netCall('/offer/answer', { id, accept: true, co: offerPack(c) }); NET.pubAt = Date.now();
  offerSold({ ...o, status: 'sold', gets: d.gets }); offAck(id); NET.offers = NET.offers.filter(x => x !== o);
  return `Sold ${o.company} to ${o.buyer} for ${money(o.amount, false)}: ${money(d.gets, false)} of it, for your shares, is in your wallet`;
}
// the company alone, as the buyer will get it: nothing of yours goes with it
function offerPack(c) {
  const o = plainCo(c); for (const k of OFFER_KEEP) delete o[k];
  for (const k of ['subOf', 'gid', 'cid', 'takeDiv', 'pubMine']) delete o[k];
  Object.assign(o, { pub: null, pubHold: {}, tut: TUT_DONE, goal: GOALS.length, pubTut: 1, savedAt: nowMs(), v: SAVE_V });
  return JSON.stringify(o);
}
// seller: the company leaves, and your part of the price comes in (once)
function offerSold(o) {
  if (offDone(o.id)) return;
  const c = allCos().find(x => x.pub && x.pub.ticker === o.ticker); if (c) coLeave(c);
  grp().wallet += Math.max(0, o.gets || 0); offMark(o.id);
  pushNews(`You sold ${o.company} to ${o.buyer} for ${money(o.amount, false)}`, 'you'); saveLocal(); netSaveNow();
}
// a company leaves your hands. If it was your first one, the next one takes over what's yours (goals, wallet, landmarks...)
function coLeave(c) {
  const G = ROOT.grp; if (!G) return;
  if (c === ROOT) {
    const n = G.cos.find(x => !x.subOf) || G.cos[0]; if (!n) return;
    for (const k of OFFER_KEEP) if (k in ROOT) n[k] = ROOT[k];
    G.cos = G.cos.filter(x => x !== n); n.grp = G; ROOT = n;
  } else G.cos = G.cos.filter(x => x !== c);
  if (G.lines && c.cid) G.lines = G.lines.filter(L => L.a !== c.cid && L.b !== c.cid);
  if (S === c) { S = ROOT; attachWorld(); prefillGoodsHist(); }
  G.active = Math.max(0, allCos().indexOf(S));
}

/* ---------- the buyer's side, at sync ---------- */
function offerArrive(o) {   // the company you bought comes in (once)
  if (offDone(o.id)) return true;
  let c = null; try { c = JSON.parse(o.co); } catch (e) {}
  if (!c || !Array.isArray(c.lots) || typeof c.company !== 'string') return false;
  if (allCos().length >= GRP_MAX) return false;   // can't happen: founding waits while an offer is out
  c.pub = null; c.pubHold = {}; for (const k of ['subOf', 'gid', 'cid']) delete c[k];
  while (allCos().some(x => x.company.toLowerCase() === c.company.toLowerCase())) c.company = c.company.slice(0, 21) + ' II';
  const out = offState().out, mine = out && out.id === o.id;
  if (mine && out.by === 'co') { const P = allCos().find(x => x.cid === out.payer); if (P && P.pub) { P.gid = P.gid || 'g' + Math.floor(nowMs()).toString(36); c.subOf = P.gid; } }
  grp().cos.push(c); withCo(c, adoptCo);
  if (mine) offState().out = null; offMark(o.id);
  pushNews(`${mainCo().company} buys ${c.company} from ${o.seller} for ${money(o.amount, false)}`, 'you');
  if (LOG.onToast) LOG.onToast(`${c.company} is yours! Find it in Your companies`, 'big', 'level');
  saveLocal(); netSaveNow(); return true;
}
function offerRefund(o) {   // turned down, ended or called off: the money comes back (once)
  if (offDone(o.id)) return;
  const out = offState().out;
  if (out && out.id === o.id) {
    const P = out.by === 'co' ? allCos().find(x => x.cid === out.payer) : null;
    if (P) P.cash += out.amount; else grp().wallet += out.amount;
    offState().out = null;
    pushNews(`Your offer for ${out.co} ${o.status === 'refused' ? 'was turned down' : o.status === 'expired' ? 'ran out' : 'ended'}: ${money(out.amount, false)} is back${P ? ` in ${P.company}` : ' in your wallet'}`, 'info');
  }
  offMark(o.id); saveLocal();
}
// what the server says about offers (from netTake, before the listing itself: a sold company's listing is gone)
function offersTake(list) {
  if (!Array.isArray(list) || !ROOT) return;
  const was = S, seen = NET.offSeen || (NET.offSeen = {}); NET.offers = list;
  for (const o of list) {
    if (o.role === 'buyer') {
      if (o.status === 'sold' && o.co) { if (offerArrive(o)) offAck(o.id); }
      else if (o.status !== 'open' && o.status !== 'sold') { offerRefund(o); offAck(o.id); }
    } else if (o.status === 'sold') { offerSold(o); offAck(o.id); }
    else if (o.status === 'open' && !seen[o.id]) { seen[o.id] = 1; pushNews(`${o.buyer} offers ${money(o.amount, false)} for all of ${o.company}: see Invest → Your company`, 'up'); if (LOG.onToast) LOG.onToast(`An offer for ${o.company}: ${money(o.amount, false)}`, 'good', 'letter'); }
  }
  if (S !== was && running) afterSwitch();
}

/* ---------- on screen ---------- */
Object.assign(LIVE, {
  ofrp: () => Math.round(offerPrem() * 100) + '% over',
  oframt: t => { const L = pubListing(t); return L ? money(offerQuote(L).amount, false) : ''; },
  ofrleft: () => { const o = offState().out; return o ? leftMin(o.until - Date.now()) + ' left' : ''; },
});
// Invest → Players, for a company that isn't yours
function offerCard(L) {
  const out = offState().out, conf = UI.confirm;
  if (out) return `<section class="card"><h3>Your offer</h3><p style="font-size:13px"><b class="gold">${money(out.amount, false)}</b> for all of <b>${esc(out.co)}</b>. ${esc(out.owner || 'Its owner')} decides. <span class="muted" data-live="ofrleft"></span></p>
    <p class="muted" style="font-size:12px">The money is set aside. It comes back if they say no, or when the day is up.${out.ticker !== L.ticker ? ' One offer at a time.' : ''}</p>
    <div class="trade"><button class="btn ${conf === 'ofrx' ? 'danger' : 'ghost'} small" type="button" data-act="ofrcancel">${conf === 'ofrx' ? 'Tap again: call it off' : 'Call it off'}</button></div></section>`;
  const e = offerWhyNot(L), by = offerBy();
  return `<section class="card"><h3>Buy the whole company</h3>
    <p class="muted" style="font-size:13px">Offer to buy every share of ${esc(L.co)}. ${esc(L.owner)} decides within a day. On a yes it becomes one of your companies${by === 'co' ? `, owned by ${esc(S.company)}` : ''}, and everyone who holds its shares gets your price too.</p>
    ${slide('ofrp', 'Offer', 'ofrp', OFFER_PREM[0] * 100, OFFER_PREM[1] * 100, 5, Math.round(offerPrem() * 100))}
    <div class="kv"><span>Market value (every share at today’s price)</span><b data-live="pubcap:${L.ticker}"></b><span>You offer</span><b class="gold" data-live="oframt:${L.ticker}"></b>
      <span>Paid now from</span><b>${by === 'co' ? esc(S.company) : allYours(S) ? `your wallet, then ${esc(S.company)}` : 'your wallet'}</b></div>
    <div class="trade"><button class="btn ${conf === 'ofr' ? 'danger' : 'gold'} small" type="button" data-act="ofrmake" ${e && conf !== 'ofr' ? `data-cost="0" data-block="${esc(e)}"` : ''}>${conf === 'ofr' ? 'Tap again: make the offer' : 'Make an offer'}</button></div>
    <p class="muted" style="font-size:12px">The money is set aside now, and comes back if they say no or don’t answer in a day.</p></section>`;
}
// Invest → Your company: offers for it
function offersCard() {
  const list = offersFor(); if (!list.length || !S.pub) return '';
  const conf = UI.confirm, own = ownFrac(), e = canSell(S);
  return `<section class="card"><h3>Offers for ${esc(S.company)}</h3>${list.map(o => `<div class="mgrrow"><div class="nm"><b>${esc(o.buyer)} offers <span class="gold">${money(o.amount, false)}</span></b>
      <span>for all of it · you’d get ${money(o.amount * own, false)} for your ${Math.round(own * 1000) / 10}% · ${leftMin(o.until - Date.now())} left</span></div>
      <div class="mgrbtns"><button class="btn ${conf === 'ofry' + o.id ? 'danger' : 'gold'} small" type="button" data-act="ofryes" data-k="${o.id}" ${e ? `data-cost="0" data-block="${esc(e)}"` : ''}>${conf === 'ofry' + o.id ? 'Tap again: sell it' : 'Accept'}</button>
        <button class="btn ghost small" type="button" data-act="ofrno" data-k="${o.id}">Turn down</button></div></div>`).join('')}
    <p class="muted" style="font-size:12px">${e ? esc(e) + '. ' : ''}If you accept, ${esc(S.company)} goes to them with its buildings, cash and goods. Your goals, landmarks, wallet and shares in other companies stay with you, and your part of the price goes into your wallet.</p></section>`;
}
