'use strict';
/* ============================================================================
   OFFERS (v0.30): buying another player's whole public company, and selling yours. The server's side is in server/index.js.
   - From Invest → Players: offer 10% to 100% over a company's market value (every share at today's price), open for a day.
     The money is set aside at once: from the company you're in if that one is all yours, else your home company (v0.37; it was your wallet) (what you buy is then
     all yours), or from the company you're in if it's public (it then owns what it buys, as when it founds one).
   - The owner says yes or no in Invest → Your company. They always own more than half (49% at most is ever sold), so it's
     never a hostile takeover. Nobody can sell their only company, or one that owns others.
   - Yes: the owner's game sends the company (only the company: goals, landmarks, the orders board and the shares
     you hold stay with you), the owner's part of the price goes into their home company (v0.37), the players who hold shares get the same
     price for theirs, and the buyer's game picks the company up at its next sync. No, ended or called off: the money comes back.
   - mainCo().offers = { out: your open offer { id, ticker, co, amount, by, payer, until }, done: ids this game has settled }.
   - v0.35: an offer can be for ANY of a player's companies, not only their public one (pick it in Invest → Players: "Not
     public"). Each game's sync sends a short list of its companies (netList); a private company's price is its value, and the
     whole of it goes to its owner. You pick who pays: you, or your public company (which then owns what it buys).
     A target is a listing (its ticker), or '@owner:cid' for a company that isn't public (offerTarget).
   ========================================================================== */
const OFFER_KEEP = ['grp', 'orders', 'mast', 'lm', 'goal', 'gdone', 'gskip', 'gsince', 'tut', 'pubTut', 'chainTut', 'ordTut', 'grpTut', 'grpHow', 'settings', 'pubHold', 'pubDivIn', 'offers'];   // yours, not the company's
function offState() { const R = mainCo(); return R.offers || (R.offers = { out: null, done: [] }); }
function offDone(id) { return offState().done.includes(id); }
function offMark(id) { const d = offState().done; if (!d.includes(id)) d.push(id); if (d.length > 40) d.splice(0, d.length - 40); }
function offAck(id) { netCall('/offer/done', { id }).catch(() => {}); }

/* ---------- making one ---------- */
// v0.35: who pays. 'co': your public company, which owns what it buys; 'me': you (the company you're in if it's all yours, or your home company: v0.37)
// v0.39: an offer is paid by the company you're in. What it buys is yours if that one is all yours; a public one (or one a
// public company owns) buys for that public company, which owns it, so outside shareholders pay only for what's theirs.
function offerBy() { return 'co'; }
function offerPayer() { return S; }
function offerOwner(P = S) { return P.pub ? P : parentOf(P); }   // who will own what it buys (null: you)
function offerMoney() { return Math.max(0, S.cash); }
function offerPrem() { return clamp(UI.ofrp == null ? 20 : UI.ofrp, OFFER_PREM[0] * 100, OFFER_PREM[1] * 100) / 100; }
// v0.35: the other players' companies that aren't public, from the leaderboard (each player's game sends its list)
function privCos() {
  const me = (NET.name || '').toLowerCase(), out = [];
  for (const r of NET.board) {
    if (String(r[0]).toLowerCase() === me || !Array.isArray(r[8]) || r[8].length < 2) continue;
    for (const e of r[8]) if (Array.isArray(e) && !e[5] && !e[6]) out.push({ priv: true, key: `@${r[0]}:${e[0]}`, owner: r[0], cid: e[0], co: e[1], level: e[2], value: +e[3] || 0, profit: +e[4] || 0, pres: presenceOf(r[6], r[7], r[4]) });
  }
  return out;
}
function offerTarget(k) { return typeof k === 'string' && k[0] === '@' ? privCos().find(x => x.key === k) || null : pubListing(k); }
function offerQuote(T) { if (T && T.priv) return { px: 0, value: T.value, amount: T.value * (1 + offerPrem()) }; const px = pubPrice(T), value = px * T.total; return { px, value, amount: value * (1 + offerPrem()) }; }
function canOffer(L) { return offerWhyNot(L) || (offerMoney() < offerQuote(L).amount ? `${S.company} has ${money(offerMoney(), false)}: not enough (an offer is paid by the company you’re in)` : ''); }
function offerWhyNot(L) {   // everything but the money (that's checked on the tap, so the screen doesn't redraw while you slide)
  if (!NET.token) return 'Log in first (Menu → Online)';
  if (!L) return 'Pick a company';
  if (L.priv ? L.owner.toLowerCase() === (NET.name || '').toLowerCase() : pubCos().some(c => c.pub.ticker === L.ticker)) return 'That’s your own company';
  if (offState().out) return 'You have an offer out already: one at a time';
  const why = nextSlotWhy(); if (why) return why.replace('to found a second company', 'to own a second company').replace('for another', 'to own another');
  return '';
}
async function offerMake(t) {
  const L = offerTarget(t), e = canOffer(L); if (e) throw new Error(e);
  const q = offerQuote(L), body = L.priv ? { seller: L.owner, cid: L.cid, prem: offerPrem(), value: L.value } : { ticker: t, prem: offerPrem(), price: q.px };
  let d; try { d = await netCall('/offer', body); }
  catch (er) {
    if (L.priv && er.status === 409 && er.data && er.data.value) { L.value = er.data.value; body.value = er.data.value; if (offerMoney() < offerQuote(L).amount) throw new Error('Its value went up: you don’t have enough now'); d = await netCall('/offer', body); }
    else if (!L.priv && er.status === 409 && er.data && er.data.price > 0) {   // v0.41: the price had moved: once more at the server's (the share list here can be a little behind)
      body.price = er.data.price; const amt = er.data.price * L.total * (1 + offerPrem()); if (offerMoney() < amt) throw new Error(`The price went up: it’s ${money(amt, false)} now, more than ${S.company} has`);
      d = await netCall('/offer', body);
    } else throw er;
  }
  const amt = d.amount, P = S, put = allYours(P);
  P.cash -= amt; if (put) P.put = (P.put || 0) - amt;   // taken out to you, as when founding (it doesn't move a level); a public company's is its own buy
  offState().out = { id: d.id, ticker: L.priv ? '' : t, cid: L.cid, co: L.co, owner: L.owner, amount: amt, by: 'co', payer: coId(P), put, until: d.until };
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
// v0.35: the company an offer is for: a private one by its id, the public one by its ticker
function offerCo(o) { return o.cid ? coById(o.cid) : allCos().find(x => x.pub && x.pub.ticker === o.ticker) || null; }
function canSellFor(o) {
  const c = offerCo(o); if (!c) return 'That company isn’t yours any more';
  if (!o.ticker && c.pub) return `${c.company} is public now: they can make an offer for its shares`;
  if (!o.ticker && parentOf(c)) return `${c.company} belongs to ${parentOf(c).company}: it can’t be sold on its own`;
  return canSell(c, !o.ticker);
}
function canSell(c, priv) {
  if (!c || (!priv && !c.pub)) return 'It isn’t public';
  if (allCos().length < 2) return 'You can only sell a company while you have another one: found one first (Your companies → New company)';
  if (subsOf(c).length) return `${c.company} owns other companies: close them first`;
  if (icLent(c) >= 1 || icOwed(c) >= 1) return `${c.company} has loans with your other companies: settle them first (Your companies → Loans)`;   // v0.46
  return '';
}
async function offerAnswer(id, yes) {
  const o = (NET.offers || []).find(x => x.id === id); if (!o) throw new Error('That offer has ended');
  if (!yes) { await netCall('/offer/answer', { id, accept: false }); NET.offers = NET.offers.filter(x => x !== o); return `You turned down ${o.buyer}’s offer`; }
  const c = offerCo(o), e = canSellFor(o); if (e) throw new Error(e);
  const d = await netCall('/offer/answer', { id, accept: true, co: offerPack(c) }); NET.pubAt = Date.now();
  offerSold({ ...o, status: 'sold', gets: d.gets }); offAck(id); NET.offers = NET.offers.filter(x => x !== o);
  const to = homeCo() ? homeCo().company : 'your money'; return o.ticker ? `Sold ${o.company} to ${o.buyer} for ${money(o.amount, false)}: ${money(d.gets, false)} of it, for your shares, went into ${to}` : `Sold ${o.company} to ${o.buyer}: ${money(d.gets, false)} went into ${to}`;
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
  if (NET.name) bakLocalDrop(NET.name.toLowerCase());   // v0.48: earlier saves still have it: they go (the server drops its own)
  const c = offerCo(o); if (c) { const to = allCos().find(x => x !== c && allYours(x)) || allCos().find(x => x !== c); holdMerge(to, c); coLeave(c); }   // v0.39: its shares in other players' companies stay yours
  const H = toYou(Math.max(0, o.gets || 0)); o.to = H ? H.company : ''; offMark(o.id);   // v0.37: into your home company
  pushNews(`You sold ${o.company} to ${o.buyer} for ${money(o.amount, false)}`, 'you'); saveLocal(); netSaveNow();
}
// a company leaves your hands. If it was your first one, the next one takes over what's yours (goals, landmarks...)
function coLeave(c) {
  const G = ROOT.grp; if (!G) return;
  if (c === ROOT) {
    const n = G.cos.find(x => !x.subOf) || G.cos[0]; if (!n) return;
    const nh = n.pubHold; for (const k of OFFER_KEEP) if (k in ROOT) n[k] = ROOT[k];
    if (nh) { const tmp = { pubHold: nh }; holdMerge(n, tmp); }   // v0.39: its own shares too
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
  if (mine && out.by === 'co') { const P0 = allCos().find(x => x.cid === out.payer), P = P0 && offerOwner(P0); if (P) { P.gid = P.gid || 'g' + Math.floor(nowMs()).toString(36); c.subOf = P.gid; } }   // v0.39: a public payer (or the public company that owns it) owns it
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
    const H = P ? null : toYou(out.amount); if (P) { P.cash += out.amount; if (out.put) P.put = (P.put || 0) + out.amount; }
    offState().out = null;
    pushNews(`Your offer for ${out.co} ${o.status === 'refused' ? 'was turned down' : o.status === 'expired' ? 'ran out' : 'ended'}: ${money(out.amount, false)} is back${P ? ` in ${P.company}` : H ? ` in ${H.company}` : ''}`, 'info');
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
    else if (o.status === 'open' && !seen[o.id]) { seen[o.id] = 1; pushNews(`${o.buyer} offers ${money(o.amount, false)} for all of ${o.company}: see Invest → Your companies`, 'up'); if (LOG.onToast) LOG.onToast(`An offer for ${o.company}: ${money(o.amount, false)}`, 'good', 'letter'); }
  }
  if (S !== was && running) afterSwitch();
}

/* ---------- on screen ---------- */
Object.assign(LIVE, {
  ofrp: () => Math.round(offerPrem() * 100) + '% over',
  oframt: t => { const L = offerTarget(t); return L ? money(offerQuote(L).amount, false) : ''; },
  ofrval: t => { const L = offerTarget(t); return L ? money(offerQuote(L).value, false) : ''; },
  ofrleft: () => { const o = offState().out; return o ? leftMin(o.until - Date.now()) + ' left' : ''; },
});
// Invest → Players, for a company that isn't yours
function offerCard(L) {
  const out = offState().out, conf = UI.confirm;
  if (out) return `<section class="card"><h3>Your offer</h3><p style="font-size:13px"><b class="gold">${money(out.amount, false)}</b> for all of <b>${esc(out.co)}</b>. ${esc(out.owner || 'Its owner')} decides. <span class="muted" data-live="ofrleft"></span></p>
    <p class="muted" style="font-size:12px">The money is set aside. It comes back if they say no, or when the day is up.${(L.priv ? out.cid !== L.cid : out.ticker !== L.ticker) ? ' One offer at a time.' : ''}</p>
    <div class="trade"><button class="btn ${conf === 'ofrx' ? 'danger' : 'ghost'} small" type="button" data-act="ofrcancel">${conf === 'ofrx' ? 'Tap again: call it off' : 'Call it off'}</button></div></section>`;
  const e = offerWhyNot(L), by = offerBy(), P = offerPayer(), k = L.priv ? L.key : L.ticker, pubCo = null;
  return `<section class="card"><h3>Buy the whole company</h3>
    <p class="muted" style="font-size:13px">${L.priv ? `Offer to buy ${esc(L.co)}, one of ${esc(L.owner)}’s companies.` : `Offer to buy every share of ${esc(L.co)}.`} ${esc(L.owner)} decides within a day. On a yes it becomes one of your companies${offerOwner() ? `, owned by ${esc(offerOwner().company)}` : ''}${L.priv ? ', with its buildings, cash and goods' : ', and everyone who holds its shares gets your price too'}.</p>
    ${slide('ofrp', 'Offer', 'ofrp', OFFER_PREM[0] * 100, OFFER_PREM[1] * 100, 5, Math.round(offerPrem() * 100))}
    <div class="kv"><span>${L.priv ? 'What it’s worth (its owner’s game, last sync)' : 'Market value (every share at today’s price)'}</span><b data-live="${L.priv ? 'ofrval:' + k : 'pubcap:' + k}"></b><span>You offer</span><b class="gold" data-live="oframt:${k}"></b>
      <span>Paid now from</span><b>${esc(S.company)}${offerOwner() ? ` (${esc(offerOwner().company)} will own it)` : ' (it will be all yours)'}</b></div>
    <div class="trade"><button class="btn ${conf === 'ofr' ? 'danger' : 'gold'} small" type="button" data-act="ofrmake" ${e && conf !== 'ofr' ? `data-cost="0" data-block="${esc(e)}"` : ''}>${conf === 'ofr' ? 'Tap again: make the offer' : 'Make an offer'}</button></div>
    <p class="muted" style="font-size:12px">The money is set aside now, and comes back if they say no or don’t answer in a day.</p></section>`;
}
// Invest → Your company: offers for it
function offersCard() {   // v0.35: offers for any of your companies
  const list = offersFor(); if (!list.length) return '';
  const conf = UI.confirm;
  return `<section class="card"><h3>Offers for your companies</h3>${list.map(o => { const c = offerCo(o), e = canSellFor(o), own = o.ticker && c ? withCo(c, ownFrac) : 1;
      return `<div class="mgrrow"><div class="nm"><b>${esc(o.buyer)} offers <span class="gold">${money(o.amount, false)}</span> for ${esc(o.company)}</b>
      <span>${o.ticker ? `for all of it · you’d get ${money(o.amount * own, false)} for your ${Math.round(own * 1000) / 10}%` : 'it isn’t public: all of it comes to you'} · ${leftMin(o.until - Date.now())} left${e ? ` · <b class="red">${esc(e)}</b>` : ''}</span></div>
      <div class="mgrbtns"><button class="btn ${conf === 'ofry' + o.id ? 'danger' : 'gold'} small" type="button" data-act="ofryes" data-k="${o.id}" ${e ? `data-cost="0" data-block="${esc(e)}"` : ''}>${conf === 'ofry' + o.id ? 'Tap again: sell it' : 'Accept'}</button>
        <button class="btn ghost small" type="button" data-act="ofrno" data-k="${o.id}">Turn down</button></div></div>`; }).join('')}
    <p class="muted" style="font-size:12px">If you accept, the company goes to them with its buildings, cash and goods. Your goals, landmarks and shares in other companies stay with you, and your part of the price goes into ${esc(youWhere())}${homeCo() && offersFor().some(o => offerCo(o) === homeCo()) ? ' (or your next company that’s all yours, if you sell that one)' : ''}.</p></section>`;
}
