'use strict';
/* ============================================================================
   YOUR COMPANIES (v0.19; tabs since v0.24): the screen behind your company's name, and the names on the map. The rules are in
   36_group.js and 32_chain.js.
   ========================================================================== */
function fndPick() { return UI.fnd || (UI.fnd = { name: '', start: 'wood', amt: GRP_MIN, by: 'co', lv: 1 }); }
Object.assign(LIVE, {
  wallet: () => money(wallet(), false),
  cow: i => { const c = allCos()[+i]; return c ? money(withCo(c, companyValue), false) : ''; },
  coc: i => { const c = allCos()[+i]; return c ? money(c.cash, false) : ''; },
  // v0.50: how far each company is toward its next level, and what that leaves out (money from your other companies, investors')
  colv: i => { const c = allCos()[+i]; return !c ? '' : withCo(c, () => { const L = LEVELS[S.level + 1]; return L ? `${money(levelValue(), false)} of ${money(L.nw, false)}` : 'Tycoon of Millbrook'; }); },
  colvo(i, el) { const c = allCos()[+i], L = c && LEVELS[c.level + 1], o = L ? withCo(c, () => lvOutTxt(L.nw)) : ''; el.hidden = !o; return o ? `${o[0].toUpperCase() + o.slice(1)}: money that comes in from elsewhere doesn’t count toward a level, only what the company makes with it.` : ''; },
  cop(i) { const c = allCos()[+i]; if (!c) return ''; const v = withCo(c, profitMade); return { text: (v >= 0 ? '+' : '') + money(v) + '/min', cls: v >= 0 ? 'olive' : 'red' }; },
  fndamt: () => money(fndPick().amt, false), fndhave: () => money(foundMoney(fndPick().by), false),
  coclv: i => { const c = allCos()[+i]; return c ? money(closeValue(c), false) : ''; },
  mvhave: () => { const { from } = mvPick(); return from ? money(moneyIn(from), false) : ''; },   // v0.28
  mgrp: a => { const [i, k] = a.split(':'), c = allCos()[+i]; return c ? money(mgrPrice(c, +k), false) : ''; },   // v0.29: a manager's price, as the company's worth moves
  // v0.21: supply lines
  lnr: k => { const L = lines()[+k]; return L ? rateTxt((L.rate || 0) * 60) : ''; },
  lns: k => { const L = lines()[+k]; if (!L) return ''; const s = (L.short || 0) * 60; return s >= .5 ? { text: `short ${rateTxt(s)}`, cls: 'red' } : { text: lineOk(L) ? 'enough' : 'paused', cls: lineOk(L) ? 'olive' : 'red' }; },
});
function lnPick() { const l = allCos(), f = UI.ln || (UI.ln = { a: Math.min(1, l.length - 1), b: 0, p: '' }); f.a = clamp(f.a | 0, 0, l.length - 1); f.b = clamp(f.b | 0, 0, l.length - 1); return f; }
function lineGoods(a, b) {   // what a can send b: what a makes, the goods b's factories use first
  if (!a) return []; const made = [...activeProducts(a)], use = b ? useRates(b) : {};
  return made.sort((x, y) => (use[y] ? 1 : 0) - (use[x] ? 1 : 0) || PRODUCTS[x].ring - PRODUCTS[y].ring);
}
// the names on the map: one tap to switch. Only with two or more companies
function renderCobar() {
  const el = $('#cobar'); if (!el) return;
  const l = allCos(), sig = l.length < 2 ? '' : l.map(c => c.company + (c === S ? '*' : '')).join('|') + (UI.sheet && isPhone() ? 's' : '');
  if (el.dataset.sig === sig) return; el.dataset.sig = sig; el.hidden = !sig || (UI.sheet && isPhone());
  el.innerHTML = l.length < 2 ? '' : l.map((c, i) => `<button type="button" data-act="gogo" data-i="${i}" aria-pressed="${c === S}" title="${esc(c.company)}">${esc(c.company)}</button>`).join('') + '<button type="button" data-act="group" title="Your companies" aria-label="Your companies">☰</button>';
}
Object.assign(MODAL, {
  // v0.24: three tabs. Companies: a short list, and one company's settings at a time. Supply lines: what's moving, and the lines
  // worth adding. New company: founding.
  group() {
    const l = allCos(), multi = l.length > 1;
    if (!UI.gtab) UI.gtab = multi ? 'cos' : 'new';
    if (!multi && UI.gtab === 'lines') UI.gtab = 'cos';
    const sel = l[UI.gsel] && UI.gsel != null ? UI.gsel : l.indexOf(S); UI.gsel = sel;
    const tabs = `<div class="seg gtabs" role="tablist" aria-label="Your companies">${[['cos', `Companies${multi ? ' · ' + l.length : ''}`], ...(multi ? [['lines', `Supply lines${lines().length ? ' · ' + lines().length : ''}`]] : []), ['shop', 'Shop'], ['new', 'New company']].map(([k, t]) => `<button type="button" role="tab" data-act="gtab" data-v="${k}" aria-pressed="${UI.gtab === k}">${t}</button>`).join('')}</div>`;
    const body = UI.gtab === 'lines' ? grpLinesTab() : UI.gtab === 'new' ? grpNewTab() : UI.gtab === 'shop' ? grpShopTab() : grpCosTab(sel);   // v0.35: the Business shop
    return { sig: `grp|${UI.gtab}|${body.sig}`, title: 'Your companies', html: tabs + body.html };
  },
});
const pcTxt = c => Math.round(ownFrac(c) * 1000) / 10 + '%';
function ownTxt(c) { const P = parentOf(c); return P ? `owned by ${esc(P.company)}` : c.pub ? `public · ${pcTxt(c)} yours` : 'all yours'; }

function mgrLabel(c, o) { const P = parentOf(c); return o === 'home' ? `Send profit to ${P ? P.company : youWhere()}` : MGR_ORDERS[o] || MGR_ORDERS.grow; }
function mgrOrders(c) { return Object.keys(MGR_ORDERS).filter(o => o !== 'home' || (!c.pub && c !== homeCo())); }   // a public company pays dividends instead; your home company is where it would send to
function mgrSays(c) {
  const o = mgrOf(c).order, P = parentOf(c);
  if (o === 'home' && !c.pub && c !== homeCo()) return `keeps enough to run on and sends the rest to ${esc(P ? P.company : youWhere())}`;
  const R = mgrRules(c), k = mgrStar(c), does = [R.up && 'upgrades its buildings', R.what === 'same' ? 'builds only what it makes now' : R.what === 'have' ? 'builds what it has researched' : 'builds and researches new products',
    R.hq && 'adds HQ room', R.swap && 'swaps out buildings that drag', R.prop && 'buys property when there’s nothing left to build'].filter(Boolean);
  return `${does.slice(0, -1).join(', ')}${does.length > 1 ? ' and ' : ''}${does[does.length - 1]}${k >= 3 ? ', saving up for the best buys' : ''}, keeping ${R.keep}% of the town’s value in cash${R.swap ? '' : '. It never replaces a building'}`;
}
// v0.41: what you let it do (players: it swapped out buildings that were part of their plan)
function mgrRulesHTML(c, i) {
  const R = mgrRules(c), k = mgrStar(c), b = (key, v, txt, on, lock) => `<button type="button" data-act="mrule" data-i="${i}" data-k="${key}" data-v="${v}" aria-pressed="${on}" ${lock ? `data-cost="0" data-block="${esc(lock)}"` : ''}>${txt}</button>`;
  const tog = (key, txt, lock) => `<div class="pickrow"><span class="lab">${txt}</span><div class="seg" role="group" aria-label="${txt}">${b(key, '1', 'Yes', !lock && R[key], lock)}${b(key, '0', 'No', !lock && !R[key], lock)}</div></div>`;
  const need = n => k < n ? `A ${mgrStarTxt(n)} ${MGR_STARS[n].name} can do this` : '';
  return `<details class="mgrrules" data-i="${i}"${mgrOf(c).rulesOpen ? ' open' : ''}><summary class="muted" style="font-size:12px;cursor:pointer">What it may do</summary>
    <div class="pickrow"><span class="lab">Builds</span><div class="seg wrap" role="group" aria-label="What it builds">${b('what', 'same', 'Only what it makes now', R.what === 'same')}${b('what', 'have', 'Anything researched', R.what === 'have')}${b('what', 'new', 'Researches new ones too', R.what === 'new', need(2))}</div></div>
    ${tog('up', 'Upgrades buildings')}${tog('hq', 'Adds HQ room')}${tog('swap', 'Replaces weak buildings', need(3))}${tog('prop', 'Buys property', need(2))}
    <div class="pickrow"><span class="lab">Keeps in cash</span><div class="seg" role="group" aria-label="Keeps in cash">${MGR_KEEP.map(v => b('keep', v, v + '% of its value', R.keep === v)).join('')}</div></div>
    <p class="muted" style="font-size:12px">It never tears anything down, and it only replaces a building if you say yes above.</p></details>`;
}
const MGR_SAYS = ['', 'upgrades its buildings and builds more of what it already makes',
  'upgrades, builds and researches new products; with nothing left to build, it buys property',
  'plans ahead: saves up for the best buys, researches, and swaps out weak buildings'];
const mgrStarTxt = k => '★'.repeat(k);
// what each row says a company is doing right now
const spdTxt = c => Math.round(mgrSpeed(c) * 100) + '%';   // v0.34
function coStatus(c) { return c === S ? 'You’re here: full speed' : mgrHired(c) ? `${mgrStarTxt(mgrStar(c))} ${MGR_STARS[mgrStar(c)].name}: ${mgrLabel(c, mgrOf(c).order).toLowerCase()} · ${spdTxt(c)}` : `No manager: runs at ${spdTxt(c)}`; }

/* ---------- Companies: how it works (v0.31: three short lines), the list, moving money, then the one picked ---------- */
function grpCosTab(sel) {
  const l = allCos(), c = l[sel], conf = UI.confirm, how = !mainCo().grpHow;
  const rows = l.map((x, i) => `<button type="button" class="corow2${i === sel ? ' sel' : ''}" data-act="gsel" data-i="${i}" aria-pressed="${i === sel}">
      <span class="nm"><b>${esc(x.company)}</b><span class="chip">Lv ${x.level}</span>${x.pub ? `<span class="chip blue">${esc(x.pub.ticker)}</span>` : ''}<small>${coStatus(x)}${parentOf(x) ? ` · owned by ${esc(parentOf(x).company)}` : ''}</small></span>
      <span class="fig"><b data-live="cop:${i}" data-base=""></b><small>cash <b data-live="coc:${i}"></b></small></span></button>`).join('');
  const mv = l.length > 1 ? moveCard() : { html: '', sig: '' }, ic = l.length > 1 ? loanCard() : { html: '', sig: '' };   // v0.46
  const hire = c && l.length > 1 ? MGR_STARS.map((T, k) => T ? (canHire(c, k) ? 0 : 1) : '').join('') : '';   // v0.29: which managers it can pay for now
  const sig = `cos|${sel}|${how}|${l.map(x => x.company + x.level + (x === S) + (x.pub ? x.pub.ticker : '') + (x.subOf || '') + (x.spec || '') + JSON.stringify(x.mgr || 0).replace(/"(paid|t|a|w|mv|rest)":[^,}]*/g, '')).join()}|${conf}|${c ? (c.specSet ? specCost(c) : '') : ''}|${hire}|${mv.sig}|${ic.sig}`;
  return { sig, html: `
    ${how ? `<section class="card howto"><div class="corow"><h3>How your companies work</h3><button class="btn small" type="button" data-act="grphow">Got it</button></div>
      <ul><li>Each company is <b>its own town</b>. The one you’re in runs at <b>full speed</b>; the others as fast as their manager: <b>half speed</b> with none. Switch with the names on the map${matchMedia('(pointer: coarse)').matches ? '' : ' or keys 1 to 5'}.</li>
      <li>For one you’re not in, <b>hire a manager</b>: ★ runs it at 70%, ★★ at 85%, ★★★ at 100%, and grows it or sends you its profit. You hire from its cash, and it takes a salary from the profit.</li>
      <li>Money that comes to you (a company sold or closed, profit a manager sends home) goes into your <b>home company</b>${homeCo() ? `, ${esc(homeCo().company)}` : ''}: your first one that’s all yours. <b>Move money</b> from one company to another.</li></ul></section>` : ''}
    <div class="cogrid"><div class="coside">
      <div class="gsum"><span>Your net worth <b data-live="nw"></b></span>${wallet() >= 1 ? '<span>Your money <b class="gold" data-live="wallet"></b></span>' : homeCo() && l.length > 1 ? `<span>Home company <b class="gold">${esc(homeCo().company)}</b></span>` : ''}${how ? '' : '<button class="linkbtn" type="button" data-act="grphow" data-v="0">How it works</button>'}</div>
      <div class="colist">${rows}</div>
      ${mv.html}${ic.html}</div>
    <div class="comain">${c ? coDetail(c, sel, conf) : ''}</div></div>` };   // v0.31: the list (and Move money) beside the one picked, on a wide screen
}
// one form for every money move: from, to, and how much of what's there
function mvPick() {
  const l = allCos(), f = UI.mv || (UI.mv = { from: String(Math.max(0, l.indexOf(allYours(S) ? S : homeCo() || S))), to: '' }), w = wallet() >= 1;   // v0.37: no wallet (only money left over when no company was all yours)
  const at = k => k === 'w' ? 'wallet' : k === '' ? null : l[+k] || null;   // v0.50: '' is nowhere (+'' is 0: it was your first company, so the reasons below never showed)
  if (!at(f.from) || (f.from === 'w' && !w)) f.from = '0';
  const fromP = at(f.from), tos = [...(w ? ['w'] : []), ...l.map((_, i) => String(i))].filter(k => k !== f.from && !canMoveMoney(fromP, at(k)));
  if (!tos.includes(f.to)) f.to = tos[0] || '';
  return { f, from: fromP, to: at(f.to), tos, at };
}
// v0.31: a row of pixel buttons in place of a browser dropdown
function chips(key, opts, cur, label) { return `<div class="seg wrap chips" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-act="chpick" data-pick="${key}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`; }
function moveCard() {
  const l = allCos(), { f, from, to, tos } = mvPick();
  const name = k => k === 'w' ? `Your money` : esc(l[+k].company);
  const froms = [...(wallet() >= 1 ? ['w'] : []), ...l.map((_, i) => String(i))];
  // v0.50: from a company that's all yours when every other one is public (Odysseus: four public, one not), say what does work
  const why = !to ? (from === 'wallet' ? 'Nothing it can go into' : from.pub ? `${from.company} is public: lend it to another company (below), or pay a special dividend (Invest → Your companies)` : l.length > 1 && l.every(c => c === from || c.pub) ? `Your other companies are public, so your own money can’t go into them: ${from.company} can lend to one instead (below)` : 'Nowhere this money can go') : moneyIn(from) < 1 ? (from === 'wallet' ? 'Nothing there' : `${from.company} has no cash`) : '';
  const sig = `mv|${f.from}|${f.to}|${tos.join()}|${!!why}`;
  return { sig, html: `<section class="card"><h3>Move money</h3>
    <div class="pickrow"><span class="lab">From</span>${chips('mv.from', froms.map(k => [k, name(k)]), f.from, 'From')}</div>
    <div class="pickrow"><span class="lab">To</span>${tos.length ? chips('mv.to', tos.map(k => [k, name(k)]), f.to, 'To') : `<span class="muted" style="font-size:12px">${from && from !== 'wallet' && !from.pub && l.length > 1 && l.every(c => c === from || c.pub) ? 'none: your others are public (lend below)' : 'nowhere'}</span>`}</div>
    <div class="trade"><span class="lab">Move</span>${[[.25, '25%'], [.5, 'Half'], [1, 'All']].map(([v, t]) => `<button class="btn ghost small" type="button" data-act="mvgo" data-v="${v}" ${why ? `data-cost="0" data-block="${esc(why)}"` : ''}>${t}</button>`).join('')}<span class="lab">of <b data-live="mvhave"></b></span></div>
    <p class="muted" style="font-size:12px">${why ? esc(why) + '. ' : ''}Money moved into a company doesn’t count toward its next level; what it makes with it does. A public company’s money leaves it as dividends instead.</p></section>` };
}
// v0.46: loans between your companies, for money Move money can't move (into or out of a public company)
function icPick() {
  const l = allCos(), f = UI.ic || (UI.ic = { from: String(Math.max(0, l.indexOf(S))), to: '' });
  if (!l[+f.from]) f.from = '0';
  const A = l[+f.from], tos = l.map((_, i) => String(i)).filter(k => l[+k] !== A && !!canMoveMoney(A, l[+k]));
  if (!tos.includes(f.to)) f.to = tos[0] || '';
  return { f, A, B: l[+f.to] || null, tos };
}
function loanCard() {
  const l = allCos(); if (!l.some(c => c.pub)) return { html: '', sig: '' };
  const { f, A, B, tos } = icPick(), why = B ? canLend(A, B) : `Money from ${A.company} can go anywhere with Move money`, list = icLoans();
  const rows = list.map((L, k) => { const a = coById(L.a), b = coById(L.b); if (!a || !b) return ''; return `<div class="mgrrow"><div class="nm"><b>${esc(b.company)} owes ${esc(a.company)} <span class="gold">${money(L.amt, false)}</span></b><span>pays ${money(L.amt * ICL_RATE * 60)} an hour interest</span></div>
      <div class="mgrbtns"><button class="btn ghost small" type="button" data-act="icpay" data-k="${k}" data-v=".5">Pay back half</button><button class="btn small" type="button" data-act="icpay" data-k="${k}" data-v="1">Pay back all</button></div></div>`; }).join('');
  const sig = `ic|${f.from}|${f.to}|${tos.join()}|${!!why}|${list.map(L => L.a + L.b + Math.round(L.amt)).join()}`;
  return { sig, html: `<section class="card"><h3>Lend between companies</h3>
    <p class="muted" style="font-size:12px">A public company’s money is partly its shareholders’, so it can’t simply move to another company. One can <b>lend</b> to another instead: the money arrives at once, and the borrower pays ${(ICL_RATE * 60 * 100).toFixed(0)}% an hour interest until it pays it back.</p>
    <div class="pickrow"><span class="lab">From</span>${chips('ic.from', l.map((c, i) => [String(i), esc(c.company)]), f.from, 'Lender')}</div>
    <div class="pickrow"><span class="lab">To</span>${tos.length ? chips('ic.to', tos.map(k => [k, esc(l[+k].company)]), f.to, 'Borrower') : '<span class="muted" style="font-size:12px">nowhere: use Move money</span>'}</div>
    <div class="trade"><span class="lab">Lend</span>${[[.25, '25%'], [.5, 'Half'], [1, 'All']].map(([v, t]) => `<button class="btn ghost small" type="button" data-act="iclend" data-v="${v}" ${why ? `data-cost="0" data-block="${esc(why)}"` : ''}>${t}</button>`).join('')}<span class="lab">of ${esc(A.company)}’s cash</span></div>
    ${rows ? `<h4>Loans</h4>${rows}` : ''}</section>` };
}
function coDetail(c, i, conf) {
  const multi = allCos().length > 1, m = mgrOf(c), P = parentOf(c), me = c === S;
  return `<section class="card codetail">
    <div class="corow"><h3>${esc(c.company)} <span class="muted">Level ${c.level} · ${LEVELS[c.level].name}</span></h3>${me ? '<span class="chip gold">YOU’RE HERE</span>' : `<button class="btn small gold" type="button" data-act="gogo" data-i="${i}">Go there</button>`}</div>
    <div class="kv"><span>Worth${subsOf(c).length ? ', with what it owns' : ''}</span><b data-live="cow:${i}"></b><span>Cash</span><b data-live="coc:${i}"></b><span>Profit</span><b data-live="cop:${i}" data-base=""></b>${c.level < TOP_LEVEL ? `<span>To Level ${c.level + 1}</span><b data-live="colv:${i}"></b>` : ''}<span>Yours</span><b>${P ? `${pcTxt(P)}, through ${esc(P.company)}` : c.pub ? `${pcTxt(c)} (public as ${c.pub.ticker})` : 'all of it'}</b></div>${c.level < TOP_LEVEL ? `<p class="muted" style="font-size:12px" data-live="colvo:${i}" hidden></p>` : ''}
    ${multi ? mgrPart(c, i, conf) : ''}
    <h4>Speciality</h4>${c.level < SPEC_LEVEL ? `<p class="muted" style="font-size:12px">Opens at Level ${SPEC_LEVEL}.</p>` : `
    <div class="seg wrap" role="group" aria-label="Speciality">${Object.keys(SPECS).map(k => `<button type="button" data-act="spec" data-i="${i}" data-v="${k}" aria-pressed="${c.spec === k}">${iconImg(SPECS[k].icon, 16)} ${SPECS[k].name}</button>`).join('')}</div>
    <p class="muted" style="font-size:12px">${c.spec ? `${SPECS[c.spec].about}.` : 'Pick one: the first is free.'}${c.specSet ? ` Changing it costs ${money(specCost(c), false)}.` : ''}</p>`}
    ${i > 0 && !c.pub ? `<h4>Close it</h4><p class="muted" style="font-size:12px">Its buildings, goods and property are sold, and the money goes to ${esc(P ? P.company : (allCos().filter(x => x !== c).find(allYours) || { company: 'your money' }).company)}.</p><button class="btn ${conf === 'close' + i ? 'danger' : 'ghost'} small" type="button" data-act="coclose" data-i="${i}" style="align-self:flex-start">${conf === 'close' + i ? 'Tap again: close it for ' : 'Close it for '}<b data-live="coclv:${i}"></b></button>` : ''}
  </section>`;
}

// v0.29: hire a manager (★ to ★★★, paid once from the company's cash), or for one that has one: its orders, promote, let go
function mgrPart(c, i, conf) {
  const k = mgrStar(c), m = mgrOf(c), me = c === S, stars = n => `<span class="stars">${mgrStarTxt(n)}</span>`;
  const buy = (n, txt, cls) => { const e = canHire(c, n); return `<button class="btn small ${cls}" type="button" data-act="mhire" data-i="${i}" data-v="${n}" ${e ? `data-cost="0" data-block="${esc(e)}"` : ''}>${txt}<b data-live="mgrp:${i}:${n}"></b></button>`; };
  if (!k) return `<h4>Manager</h4>
    <p class="muted" style="font-size:12px">None: while you’re in another company it runs at <b>half speed</b>, as you left it, and its cash piles up. A manager runs it faster, and grows it or sends you its profit. You hire one from ${esc(c.company)}’s cash, and the better ones cost a bigger share of what it’s worth. While it runs the company it takes a <b>salary</b>: ${MGR_PAY.slice(1).map((v, n) => `${mgrStarTxt(n + 1)} ${v * 100}%`).join(', ')} of the profit. One ★★★ Director at a time.</p>
    <div class="mgrlist">${MGR_STARS.map((T, n) => T ? `<div class="mgrrow"><div class="nm"><b>${stars(n)} ${T.name}</b><span>${T.does}</span></div>${buy(n, 'Hire ', n === 3 ? 'gold' : '')}</div>` : '').join('')}</div>`;
  const T = MGR_STARS[k], N = MGR_STARS[k + 1], sure = conf === 'mfire' + i;
  return `<h4>Manager</h4>
    <div class="mgrrow"><div class="nm"><b>${stars(k)} ${T.name}</b><span>${N ? `A ${N.name} ${N.does.charAt(0).toLowerCase() + N.does.slice(1)}` : 'The best manager there is'}</span></div></div>
    <div class="seg wrap" role="group" aria-label="What its manager does">${mgrOrders(c).map(o => `<button type="button" data-act="morder" data-i="${i}" data-v="${o}" aria-pressed="${m.order === o || (o === 'grow' && !(m.order === 'home' && !c.pub))}">${mgrLabel(c, o)}</button>`).join('')}</div>
    <p class="muted" style="font-size:12px">While you’re in another company, it runs it at <b>${Math.round(MGR_SPEED[k] * 100)}%</b> speed and ${mgrSays(c)}; for ${MGR_PAY[k] * 100}% of the profit (paid so far: ${money(m.paid || 0, false)}).${me ? ' While you’re here, you run it yourself at full speed, and pay it nothing.' : ''}</p>
    ${m.order === 'home' && !c.pub && c !== homeCo() ? '' : mgrRulesHTML(c, i)}
    <div class="mgrbtns">${N ? buy(k + 1, `Promote to ${mgrStarTxt(k + 1)} ${N.name} · `, 'gold') : ''}<button class="btn ${sure ? 'danger' : 'ghost'} small" type="button" data-act="mfire" data-i="${i}">${sure ? 'Tap again: let them go (no refund)' : 'Let go'}</button></div>`;
}

/* ---------- Supply lines ---------- */
// lines worth adding: one of your companies makes a good another one uses (and buys), and no line yet (v0.47: any owners)
function lineIdeas() {
  const l = allCos(), out = [];
  for (const B of l) { const use = useRates(B);
    for (const p in use) { if (!(use[p] > 0)) continue;
      for (const A of l) { if (A === B || !activeProducts(A).has(p) || canLine(A, B, p)) continue;
        const own = coFlows(B).made[p] * 60 || 0; if (own >= use[p]) continue;   // it makes all it needs itself
        out.push({ A, B, p, need: use[p] - own }); } } }
  return out.sort((x, y) => y.need * PRODUCTS[y.p].base - x.need * PRODUCTS[x.p].base).slice(0, 4);
}
function lineState(L) {
  const A = coById(L.a), B = coById(L.b);
  if (!lineOk(L)) return { t: 'paused: one of them isn’t yours now', c: 'red' };
  if (!(useRates(B)[L.p] > 0)) return { t: `${B.company} doesn’t use ${PRODUCTS[L.p].name}: stop it, or build something there that does`, c: 'red' };
  if (!activeProducts(A).has(L.p)) return { t: `${A.company} doesn’t make ${PRODUCTS[L.p].name} any more`, c: 'red' };
  return null;
}
function grpLinesTab() {
  const l = allCos(), f = lnPick(), A = l[f.a], B = l[f.b], goods = lineGoods(A, B); if (!goods.includes(f.p)) f.p = goods[0] || '';
  const ideas = lineIdeas(), e = f.p ? canLine(A, B, f.p) : 'Pick what it carries';
  const opt = (k, sel, lab) => chips(k, l.map((c, i) => [i, esc(c.company)]), sel, lab);
  const rows = lines().map((L, k) => { const a = coById(L.a), b = coById(L.b); if (!a || !b) return ''; const st = lineState(L);
    return `<div class="lnrow">${iconImg(L.p, 22)}<div class="nm"><b>${PRODUCTS[L.p].name}: ${esc(a.company)} → ${esc(b.company)}</b><span>${st ? `<b class="${st.c}">${esc(st.t)}</b>` : `moving <b data-live="lnr:${k}"></b> · <b data-live="lns:${k}" data-base=""></b>${lineSold(L) ? ` · <span class="gold">${esc(b.company)} pays market price</span>` : ''}`}</span></div><button class="btn ghost small" type="button" data-act="lndrop" data-k="${k}">Stop</button></div>`; }).join('');
  const sig = `lines|${lines().map(L => L.a + L.b + L.p + (lineState(L) ? lineState(L).t : '')).join()}|${ideas.map(x => x.A.company + x.B.company + x.p).join()}|${JSON.stringify(UI.ln || 0)}|${goods.join()}|${e}`;
  return { sig, html: `
    <p class="m-sub">A line sends a good from one of your companies to another as fast as it’s used there: free between companies with the same owners; between ones with different owners (two public companies, say) the one receiving pays the market price, so neither one’s shareholders lose. From Level 3 the sender makes it <b>in bulk</b>, and goods made from your own goods all the way down sell for more (★).</p>
    ${ideas.length ? `<section class="card"><h3>Worth adding</h3>${ideas.map(x => `<div class="lnrow">${iconImg(x.p, 22)}<div class="nm"><b>${PRODUCTS[x.p].name}: ${esc(x.A.company)} → ${esc(x.B.company)}</b><span>${esc(x.B.company)} uses ${rateTxt(x.need)} more than it makes, and buys the rest</span></div><button class="btn small" type="button" data-act="lnidea" data-a="${allCos().indexOf(x.A)}" data-b="${allCos().indexOf(x.B)}" data-p="${x.p}">Add</button></div>`).join('')}</section>` : ''}
    <section class="card"><h3>Your lines <span class="muted">${lines().length} of ${LINE_MAX}</span></h3>${rows || `<p class="muted" style="font-size:13px">None yet.${ideas.length ? '' : ' A line helps once one company makes a good another one uses: build those first.'}</p>`}</section>
    <details class="card"><summary><b>Add a line by hand</b></summary>
      <div class="pickrow"><span class="lab">From</span>${opt('ln.a', f.a, 'From')}</div><div class="pickrow"><span class="lab">To</span>${opt('ln.b', f.b, 'To')}</div>
      <div class="pickrow"><span class="lab">Good</span>${goods.length ? chips('ln.p', goods.map(p => [p, `${iconImg(p, 16)} ${PRODUCTS[p].name}${B && useRates(B)[p] ? ' ★' : ''}`]), f.p, 'Good') : '<span class="muted" style="font-size:12px">it makes nothing yet</span>'}</div>
      ${goods.some(p => B && useRates(B)[p]) ? `<p class="muted" style="font-size:12px">★ ${esc(B.company)} uses it</p>` : ''}
      <button class="btn small" type="button" data-act="lnadd" style="align-self:flex-start" ${e ? `data-cost="0" data-block="${esc(e)}"` : ''}>Add line</button></details>` };
}

/* ---------- New company ---------- */
function grpNewTab() {
  const l = allCos(), why = nextSlotWhy(), f = fndPick(), most = Math.max(GRP_MIN, Math.floor(foundMoney(f.by))), mine = allYours(S), own = parentOf(S), byCo = foundBy(f.by) === 'co';
  const top = foundTop(f.by), have = foundMoney(f.by), afford = v => FOUND_MIN[v] <= have;
  f.lv = clamp(f.lv || 1, 1, top); while (f.lv > 1 && !afford(f.lv)) f.lv--;   // never left on a level the money can't reach
  const lo = FOUND_MIN[f.lv], hi = Math.max(lo, most); f.amt = clamp(f.amt, lo, hi);
  const canMe = youHave() >= GRP_MIN, cantE = canFound('Name', f.start, f.amt, f.by, f.lv);   // (the name is checked when you tap)
  const goOwner = !byCo && !mine && own && !canMe;
  const sig = `new|${why}|${f.start}|${f.by}|${f.lv}|${top}|${canMe}|${cantE}|${Math.round(Math.log10(most) * 8)}|${mine}|${own ? own.company : ''}`;
  if (why) return { sig, html: l.length === 1 && topLevel() < GRP_LEVEL ? lockCard('house', 'A second company', `A second company is a second town of its own, with its own HQ and products. It can supply your first one, or make something else entirely. ${why}`, GRP_LEVEL) : lockCard('house', 'Found a company', why) };   // v0.31
  if (goOwner) return { sig, html: `<section class="card"><h3>Found a company</h3><p class="muted" style="font-size:13px">${esc(S.company)} belongs to ${esc(own.company)}, and ${esc(youWhere())} hasn’t the money. ${esc(own.company)} can found one with its money.</p>
    <button class="btn gold" type="button" data-act="gogo" data-i="${l.indexOf(own)}" style="align-self:flex-start">Go to ${esc(own.company)}</button></section>` };
  return { sig, html: `<section class="card"><h3>Found a company</h3>
    <p class="muted" style="font-size:13px">A new town of its own: its own HQ, five products and levels. You’ll go straight there.</p>
    ${S.pub ? `<div class="seg" role="group" aria-label="Whose money pays for it"><button type="button" data-act="fby" data-v="co" aria-pressed="${byCo}">${esc(S.company)}’s money</button><button type="button" data-act="fby" data-v="me" aria-pressed="${!byCo}" ${canMe ? '' : `data-cost="0" data-block="${esc(youWhere())} has ${money(youHave(), false)}"`}>${esc(youPayer() ? youPayer().company : 'Your money')}</button></div>
    <p class="muted" style="font-size:12px">${byCo ? `${esc(S.company)} pays and owns it, so its shareholders share it with you: you have ${pcTxt(S)} of it.` : `${esc(youPayer() ? youPayer().company : 'You')} pays (${money(youHave(), false)}), and it’s all yours.`}</p>`
    : own && !mine ? `<p class="muted" style="font-size:12px">${esc(youWhere())} pays (${money(youHave(), false)}), and it’s all yours. To found one with ${esc(own.company)}’s money, go there.</p>` : ''}
    <label class="sld"><span>Name</span><b></b><input type="text" data-slide="fnd.name" maxlength="24" autocomplete="off" spellcheck="false" style="text-transform:none" value="${esc(f.name)}" placeholder="e.g. Hilltop Timber" aria-label="Company name"></label>
    <span class="lab">It starts with</span><div class="seg" role="group" aria-label="What it starts with">${['wood', 'wheat', 'ore'].map(p => `<button type="button" data-act="fstart" data-p="${p}" aria-pressed="${f.start === p}">${iconImg(p, 18)} ${PRODUCTS[p].name}</button>`).join('')}</div>
    ${top > 1 ? `<span class="lab">It starts at</span><div class="seg wrap" role="group" aria-label="Where it starts">${[1, 2, 3].filter(v => v <= top).map(v => `<button type="button" data-act="flv" data-v="${v}" aria-pressed="${f.lv === v}" ${afford(v) ? '' : `data-cost="0" data-block="Starting at Level ${v} takes ${money(FOUND_MIN[v], false)}: there's ${money(have, false)} to found with"`}>Level ${v}${v > 1 ? ` · ${money(FOUND_MIN[v], false)}` : ''}</button>`).join('')}</div>
    <p class="muted" style="font-size:12px">${f.lv === 1 ? 'Main Street, with the startup boost.' : `${LEVELS[f.lv].name} open from the start, if you put in at least ${money(lo, false)}.`}</p>` : ''}
    <label class="sld"><span>Put in (there's <b data-live="fndhave"></b>)</span><b data-live="fndamt"></b><input type="range" data-slide="fnd.amt" min="${lo}" max="${hi}" step="${Math.max(1000, Math.round((hi - lo) / 40 / 1000) * 1000)}" value="${f.amt}" aria-label="How much to put in"></label>
    <p class="muted" style="font-size:12px">Money put in doesn’t count toward its next level, and spending it on buildings doesn’t set it back.</p>
    ${cantE ? `<p class="why">${cantE}</p>` : ''}
    <button class="btn gold" type="button" data-act="found" style="align-self:flex-start" ${cantE ? `data-cost="0" data-block="${esc(cantE)}"` : ''}>Found it</button></section>` };
}
