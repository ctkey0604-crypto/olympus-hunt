/* ============================== TRADES ====================================
   Swap spare cards with another player, card for card: no coins or gems change hands. Find a player by their account
   name, pick up to five of your spares and up to five of theirs, and send the offer; the meter says whether the two sides
   are close enough in value (tradeFair). Offers for you can be accepted (tap twice) or declined. The bank checks every
   rule again and swaps the cards in one go, so a trade either happens whole or not at all.
   On the test page the only other player is Pythia, who takes any fair offer after a moment.
   ========================================================================== */
const TR = { data: null, loading: false, compose: false, name: '', them: null, give: [], get: [], busy: false, armed: null, armT: 0, kb: false };
// On a turned page (a game showing this upright on a sideways phone) the phone's own keyboard comes up sideways, so there
// the name is typed on this little one instead, drawn upright with the page (13 Dec 2026). Account names are a-z, 0-9 and _.
const turned = () => document.documentElement.classList.contains('rot');
const KB_ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm_'];
function kbHtml() {
  return `<div class="kb" role="group" aria-label="Keyboard">${KB_ROWS.map((r, i) => `<div>${[...r].map(ch => `<button type="button" data-key="${ch}">${ch}</button>`).join('')}`
    + (i === KB_ROWS.length - 1 ? '<button type="button" class="wide" data-key="back" aria-label="Delete">Del</button>' : '') + '</div>').join('')}</div>`;
}
function kbPress(k) {
  TR.name = k === 'back' ? TR.name.slice(0, -1) : (TR.name + k).slice(0, 20);
  const inp = $('trName'); if (inp) inp.value = TR.name;
  SFX.tap();
}

async function tradesLoad() {
  if (G.guest) { tradesRender(); return; }
  TR.loading = true; if (!TR.data) tradesRender();
  try { TR.data = await Bank.trades(); } catch (e) { note(e.message); }
  TR.loading = false;
  if (G.state) G.state.trades = TR.data ? TR.data.incoming.length : 0;
  $('tradeDot').hidden = !(TR.data && TR.data.incoming.length);
  if (G.tab === 'trades') tradesRender();
}
// a small card: one canvas, foil or gilded marked; data-look opens it up close
function mini(c, extra = '') {
  const g = Number(c.gild) || 0, at = `data-foil="${c.foil ? 1 : 0}"${g ? ` data-gild="${g}"` : ''}`;
  return `<button class="mini" type="button" data-look="${c.id}" ${at} ${extra} aria-label="${g ? 'Gilded ' : ''}${esc(CARD[c.id].name)}${g ? ` No. ${g}` : c.foil ? ', foil' : ''}"><i data-card="${c.id}" ${at}></i>${g ? `<span class="f g">No. ${g}</span>` : c.foil ? '<span class="f">Foil</span>' : ''}</button>`;
}
const hoursLeft = (at, ms) => fmtLeft(Math.max(0, at + ms - Date.now()));

function tradesRender() {
  const box = $('tradeBody'), d = TR.data;
  const head = (p = '') => `<div class="ach-head"><div><h2>Trades</h2><p>${p || 'Swap spare cards with other players, card for card.'}</p></div>`
    + (d && d.ready && !TR.compose ? '<button class="btn main" type="button" data-tr="new">New trade</button>' : '') + '</div>';
  if (G.guest) { box.innerHTML = head() + `<div class="guest"><h3>Log in to trade</h3><p>Trade your spare cards with other Inspirapixel players, from either game. Log in to ${esc(CFG.gameName || 'the game')} with your account.</p></div>`; return; }
  if (!d) { box.innerHTML = head(TR.loading ? 'Loading…' : 'Couldn’t load your trades.'); return; }
  if (!d.ready) {
    const R = d.rules || TRADE, bar = (k, have, need) => `<div><span>${k}</span><s><i style="width:${Math.min(100, have / need * 100)}%"></i></s><em>${Math.min(have, need)} / ${need}</em></div>`;
    box.innerHTML = head() + `<div class="guest"><h3>Trading opens soon</h3><p>${esc(d.why)}</p><div class="progress">${bar('Packs opened', d.packs, R.minPacks)}${bar('Coins from playing', d.earned, R.minEarned)}</div></div>`;
    return mountCards(box);
  }
  const R = d.rules || TRADE;
  let out = head(`Swap spare cards with other players, card for card. Up to ${R.max} cards a side, ${R.perDay} trades a day (${d.today} today). Offers last ${R.days} days.`);
  if (d.local) out += `<p class="waiting">This is the test page: the only other player here is <b>Pythia</b>. She takes any fair offer.</p>`;
  if (TR.compose) out += composeHtml();
  const myHas = c => { const o = G.own[c.id], g = gOf(o), sp = spareOf(o ? o.n : 0, o ? o.f : 0, g.length); return c.gild ? g.includes(c.gild) && sp.gild > 0 : c.foil ? sp.foil > 0 : sp.plain > 0; };
  out += `<h3 class="sec-h">Offers for you<small>${d.incoming.length || 'none right now'}</small></h3>`
    + d.incoming.map(t => { const can = t.get.every(myHas), arm = TR.armed === 'accept:' + t.id;
      return `<div class="offer in"><div class="who"><span>From <b>${esc(t.from)}</b></span><span>${hoursLeft(t.at, d.expires)} left</span></div>`
        + `<div class="sides"><div class="side"><h5>You get</h5><div class="minis">${t.give.map(c => mini(c)).join('')}</div></div><div class="swapmark">for</div>`
        + `<div class="side"><h5>You give</h5><div class="minis">${t.get.map(c => mini(c)).join('')}</div></div></div>`
        + `<div class="acts"><button class="btn main${arm ? ' armed' : ''}" type="button" data-tr="accept" data-id="${t.id}"${can ? '' : ' disabled'}>${arm ? 'Tap again to trade' : can ? 'Accept' : 'You don’t have those spares'}</button>`
        + `<button class="btn" type="button" data-tr="decline" data-id="${t.id}">Decline</button></div></div>`; }).join('');
  out += `<h3 class="sec-h">Your offers<small>${d.outgoing.length || 'none waiting'}</small></h3>`
    + d.outgoing.map(t => `<div class="offer"><div class="who"><span>To <b>${esc(t.to)}</b> · waiting for an answer</span><span>${hoursLeft(t.at, d.expires)} left</span></div>`
      + `<div class="sides"><div class="side"><h5>You give</h5><div class="minis">${t.give.map(c => mini(c)).join('')}</div></div><div class="swapmark">for</div>`
      + `<div class="side"><h5>You get</h5><div class="minis">${t.get.map(c => mini(c)).join('')}</div></div></div>`
      + `<div class="acts"><button class="btn" type="button" data-tr="cancel" data-id="${t.id}">Cancel offer</button></div></div>`).join('');
  if (d.past.length) {
    const how = { done: 'Traded', declined: 'Declined', cancelled: 'Cancelled', expired: 'Ran out of time', failed: 'Called off (the spares were gone)' };
    out += `<h3 class="sec-h">Lately</h3><div class="past">` + d.past.map(t => {
      const mine = t.from === (d.me || 'you'), other = mine ? t.to : t.from, gave = mine ? t.give : t.get, got = mine ? t.get : t.give;
      const nm = c => (c.gild ? 'Gilded ' : '') + esc(CARD[c.id].name) + (c.gild ? ` No. ${c.gild}` : '');
      return `<div><b>${how[t.status] || t.status}</b> with ${esc(other)}: ${gave.map(nm).join(', ')} for ${got.map(nm).join(', ')}</div>`;
    }).join('') + '</div>';
  }
  box.innerHTML = out;
  mountCards(box);
  const inp = $('trName'); if (inp && TR.focus) { TR.focus = false; if (!turned()) inp.focus(); }
}
function mountCards(box) { for (const el of box.querySelectorAll('[data-card]')) el.replaceWith(copyCv(el.dataset.miss ? cardMissing(el.dataset.card) : cardFront(el.dataset.card, el.dataset.foil === '1', Number(el.dataset.gild) || 0))); }

/* ---- making an offer ---- */
function composeHtml() {
  let out = `<div class="compose"><h3 class="sec-h">New trade</h3><form class="find" data-find><input id="trName" placeholder="Player’s name" value="${esc(TR.name)}" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="20" aria-label="Player’s name"${turned() ? ' readonly inputmode="none"' : ''}>`
    + `<button class="btn" type="submit">Find</button><button class="btn" type="button" data-tr="close">Cancel</button></form>` + (turned() && TR.kb ? kbHtml() : '');
  const T = TR.them;
  if (T) {
    const vg = tradeValue(TR.give), vt = tradeValue(TR.get), fair = tradeFair(vg, vt), both = TR.give.length && TR.get.length;
    const total = Math.max(1, vg + vt);
    out += `<div class="sides"><div class="side"><h5>You give (${TR.give.length}/${TRADE.max}) · worth ${vg}</h5><div class="picked" data-empty="Pick from your spares below">${TR.give.map((c, i) => mini(c, `data-unpick="give:${i}"`)).join('')}</div></div>`
      + `<div class="swapmark">for</div><div class="side"><h5>You get (${TR.get.length}/${TRADE.max}) · worth ${vt}</h5><div class="picked" data-empty="Pick from ${esc(T.name)}’s spares below">${TR.get.map((c, i) => mini(c, `data-unpick="get:${i}"`)).join('')}</div></div></div>`
      + `<div class="meter${both && !fair ? ' bad' : ''}"><em>Yours ${vg}</em><span class="bar2"><i style="left:0;width:${vg / total * 100}%"></i></span><em>Theirs ${vt}</em></div>`
      + `<p class="lead-p" style="margin:0">${!both ? 'Pick at least one card on each side. Values are what the cards sell for, in gems.' : fair ? 'That’s a fair trade.' : 'Too one-sided: neither side can be worth more than about twice the other.'}</p>`
      + `<div><button class="btn main" type="button" data-tr="send"${both && fair ? '' : ' disabled'}>Send offer to ${esc(T.name)}</button></div>`
      + `<h3 class="sec-h">Your spares<small>tap to add</small></h3><div class="pick">${pickHtml(mySpares(), TR.give, 'give')}</div>`
      + `<h3 class="sec-h">${esc(T.name)}’s spares<small>tap to add</small></h3><div class="pick">${T.spares.length ? pickHtml(T.spares, TR.get, 'get') : `<p class="lead-p">${esc(T.name)} has no spares right now.</p>`}</div>`;
  }
  return out + '</div>';
}
function mySpares() {
  const out = [];
  for (const c of CARDS) { const o = G.own[c.id]; if (o) { const g = gOf(o), sp = spareOf(o.n, o.f, g.length); if (sp.plain + sp.foil + sp.gild) out.push({ id: c.id, plain: sp.plain, foil: sp.foil, gild: g.slice(g.length - sp.gild) }); } }
  return out;
}
// every spare as a card to pick; the badge says how many more of it can still go in. Each gilded copy is its own card.
function pickHtml(list, chosen, side) {
  return list.flatMap(s => [
    ...(s.gild || []).map(no => {
      const used = chosen.some(c => c.id === s.id && c.gild === no);
      return mini({ id: s.id, gild: no }, `data-pick="${side}" data-id="${s.id}" data-g="${no}"${used ? ' disabled' : ''}`).replace('class="mini"', `class="mini${used ? ' on' : ''}"`);
    }),
    ...[[s, false, s.plain], [s, true, s.foil]].filter(x => x[2] > 0).map(([s2, foil, n]) => {
      const used = chosen.filter(c => c.id === s2.id && !c.gild && c.foil === foil).length, left = n - used;
      return mini({ id: s2.id, foil }, `data-pick="${side}" data-id="${s2.id}" data-f="${foil ? 1 : 0}"${left ? '' : ' disabled'}`).replace('</button>', `<span class="n">${left}</span></button>`)
        .replace('class="mini"', `class="mini${used ? ' on' : ''}"`);
    })]).join('');
}
async function tradeFind(name) {
  name = String(name || '').trim(); TR.name = name; TR.kb = false;
  if (!name) return refuse('Type the name of the player you want to trade with.');
  try { const r = await Bank.spares(name); TR.them = r; TR.give = []; TR.get = []; SFX.tap(); if (!r.ready) note(`${r.name} can’t trade yet: they need ${TRADE.minPacks} packs opened and ${TRADE.minEarned} coins earned by playing.`, 4500); }
  catch (e) { refuse(e.message); }
  tradesRender();
}
function tradePick(side, id, foil, gild = 0) {
  const list = side === 'give' ? TR.give : TR.get;
  if (list.length >= TRADE.max) return refuse(`Up to ${TRADE.max} cards a side.`);
  if (gild && list.some(c => c.id === id && c.gild === gild)) return;
  list.push(gild ? { id, foil: false, gild } : { id, foil }); SFX.pick(true); tradesRender();
}
function tradeUnpick(side, i) { (side === 'give' ? TR.give : TR.get).splice(i, 1); SFX.pick(false); tradesRender(); }
async function tradeSend() {
  if (TR.busy) return; TR.busy = true;
  try {
    TR.data = await Bank.offer(TR.them.name, TR.give, TR.get);
    SFX.sent(); note(`Offer sent to ${TR.them.name}. It waits for their answer for ${TRADE.days} days.`, 4200);
    TR.compose = false; TR.them = null; TR.give = []; TR.get = [];
  } catch (e) { refuse(e.message); }
  TR.busy = false; tradesRender();
}
async function tradeAct(act, id) {
  if (act === 'accept') {
    if (TR.armed !== 'accept:' + id) { TR.armed = 'accept:' + id; SFX.arm(); clearTimeout(TR.armT); TR.armT = setTimeout(() => { TR.armed = null; if (G.tab === 'trades') tradesRender(); }, 3800); return tradesRender(); }
    TR.armed = null;
  }
  if (TR.busy) return; TR.busy = true;
  try {
    const r = await Bank[act](id);
    TR.data = r;
    if (act === 'accept') {
      ownIn(r.own);
      SFX.traded(); note(`Traded! You got ${r.got.map(c => CARD[c.id].name).join(', ')}.`, 4200);
      $('prog').textContent = progText();
    } else if (act === 'decline') { SFX.declined(); note('Offer declined.'); }
    else { SFX.declined(); note('Offer cancelled.'); }
  } catch (e) { refuse(e.message); await tradesLoad(); }
  TR.busy = false;
  if (G.state) G.state.trades = TR.data ? TR.data.incoming.length : 0;
  $('tradeDot').hidden = !(TR.data && TR.data.incoming.length);
  tradesRender();
}
// the test page's pretend player answered (LocalBank)
function tradeSettled(t) {
  SFX.traded(); note(`Pythia took your offer: you got ${t.get.map(c => CARD[c.id].name).join(', ')}.`, 4200);
  $('prog').textContent = progText();
  if (G.tab === 'trades') tradesLoad(); else if (G.tab === 'shop') shopRender(); else if (G.tab === 'library') libraryRender();
}

function tradeClick(e) {
  const t = e.target;
  const b = t.closest('[data-tr]');
  if (b) {
    const a = b.dataset.tr;
    if (a === 'new') { TR.compose = true; TR.focus = true; TR.kb = turned(); SFX.tap(); return tradesRender(); }
    if (a === 'close') { TR.compose = false; TR.them = null; TR.give = []; TR.get = []; TR.kb = false; SFX.tap(); return tradesRender(); }
    if (a === 'send') return tradeSend();
    return tradeAct(a, b.dataset.id);
  }
  const kb = t.closest('[data-key]'); if (kb) return kbPress(kb.dataset.key);
  if (t.id === 'trName' && turned() && !TR.kb) { TR.kb = true; return tradesRender(); }
  const p = t.closest('[data-pick]'); if (p) return tradePick(p.dataset.pick, p.dataset.id, p.dataset.f === '1', Number(p.dataset.g) || 0);
  const u = t.closest('[data-unpick]'); if (u) { const [side, i] = u.dataset.unpick.split(':'); return tradeUnpick(side, Number(i)); }
  const l = t.closest('[data-look]'); if (l) return inspectOpen(l.dataset.look, l.dataset.foil === '1', Number(l.dataset.gild) || 0);
}
function tradeSubmit(e) { if (e.target.closest('[data-find]')) { e.preventDefault(); tradeFind($('trName').value); } }
