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
  cop(i) { const c = allCos()[+i]; if (!c) return ''; const v = withCo(c, profitPerMin); return { text: (v >= 0 ? '+' : '') + money(v) + '/min', cls: v >= 0 ? 'olive' : 'red' }; },
  fndamt: () => money(fndPick().amt, false), fndhave: () => money(foundMoney(fndPick().by), false),
  coclv: i => { const c = allCos()[+i]; return c ? money(closeValue(c), false) : ''; },
  // v0.21: supply lines
  lnr: k => { const L = lines()[+k]; return L ? rateTxt((L.rate || 0) * 60) : ''; },
  lns: k => { const L = lines()[+k]; if (!L) return ''; const s = (L.short || 0) * 60; return s >= .5 ? { text: `short ${rateTxt(s)}`, cls: 'red' } : { text: lineOk(L) ? 'enough' : 'paused: different owners', cls: lineOk(L) ? 'olive' : 'red' }; },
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
    const tabs = `<div class="seg gtabs" role="tablist" aria-label="Your companies">${[['cos', `Companies${multi ? ' · ' + l.length : ''}`], ...(multi ? [['lines', `Supply lines${lines().length ? ' · ' + lines().length : ''}`]] : []), ['new', 'New company']].map(([k, t]) => `<button type="button" role="tab" data-act="gtab" data-v="${k}" aria-pressed="${UI.gtab === k}">${t}</button>`).join('')}</div>`;
    const body = UI.gtab === 'lines' ? grpLinesTab() : UI.gtab === 'new' ? grpNewTab() : grpCosTab(sel);
    return { sig: `grp|${UI.gtab}|${body.sig}`, title: 'Your companies', html: tabs + body.html };
  },
});
const pcTxt = c => Math.round(ownFrac(c) * 1000) / 10 + '%';
function ownTxt(c) { const P = parentOf(c); return P ? `owned by ${esc(P.company)}` : c.pub ? `public · ${pcTxt(c)} yours` : 'all yours'; }

/* ---------- Companies: the list, then the one picked ---------- */
function grpCosTab(sel) {
  const l = allCos(), c = l[sel], conf = UI.confirm, hasW = !!(ROOT && ROOT.grp);
  const rows = l.map((x, i) => `<button type="button" class="corow2${i === sel ? ' sel' : ''}" data-act="gsel" data-i="${i}">
      <span class="nm"><b>${esc(x.company)}</b>${x === S ? '<span class="chip gold">HERE</span>' : ''}<small>Level ${x.level} · ${ownTxt(x)}${x === S ? '' : ` · ${Math.round(mgrSpeed(x) * 100)}% speed`}</small></span>
      <span class="fig"><b data-live="cop:${i}" data-base=""></b><small data-live="cow:${i}"></small></span></button>`).join('');
  const sig = `cos|${sel}|${l.map(x => x.company + x.level + (x === S) + (x.pub ? 1 : 0) + (x.subOf || '') + (x.spec || '') + JSON.stringify(x.mgr || 0).replace(/"(paid|t|a)":[^,}]*/g, '')).join()}|${conf}|${hasW}|${wallet() >= 1}|${c ? (MGR_TRAIN[mgrOf(c).tr] != null && c.cash >= MGR_TRAIN[mgrOf(c).tr]) + '' + (c.specSet ? specCost(c) : '') + (c.cash >= 1) : ''}|${nextSlotWhy()}`;
  return { sig, html: `
    <div class="gsum"><span>Your net worth <b data-live="nw"></b></span>${hasW ? `<span>Your own money <b class="gold" data-live="wallet"></b></span>` : ''}<span class="muted">${l.length < GRP_MAX ? (nextSlotWhy() || 'You can found another: New company.') : `${GRP_MAX} companies, the most there can be.`}</span></div>
    <div class="colist">${rows}</div>
    ${c ? coDetail(c, sel, conf) : ''}` };
}
function coDetail(c, i, conf) {
  const multi = allCos().length > 1, m = mgrOf(c), next = MGR_TRAIN[m.tr], P = parentOf(c), me = c === S;
  const say = m.order === 'grow' ? 'It spends the company’s own cash on room, products and buildings' : m.order === 'home' ? (c.pub ? 'It’s public, so its cash stays in it: it pays dividends instead' : P ? `It sends the spare cash to ${esc(P.company)}` : 'It sends the spare cash to your own money') : 'It keeps things running, and the cash piles up';
  // money between you (or its owner) and it: only for a company that's all yours, or one another company owns
  const from = P ? P.company : 'you', canMove = !c.pub;
  const money1 = !canMove ? `<p class="muted" style="font-size:12px">It’s public: money leaves it as dividends (Invest → Your company).</p>` : `
    <div class="trade"><span class="lab">To ${P ? esc(P.company) : 'your own money'}</span>${[[.25, '25%'], [.5, '50%'], [1, 'All']].map(([v, t]) => `<button class="btn ghost small" type="button" data-act="cotake" data-i="${i}" data-v="${v}">${t}</button>`).join('')}</div>
    <div class="trade"><span class="lab">In from ${P ? esc(P.company) : 'your own money'}</span>${[[.25, '25%'], [.5, '50%'], [1, 'All']].map(([v, t]) => `<button class="btn ghost small" type="button" data-act="coput" data-i="${i}" data-v="${v}">${t}</button>`).join('')}</div>
    <p class="muted" style="font-size:12px">Money put in doesn’t count toward its next level; what it makes with it does.</p>`;
  return `<section class="card codetail">
    <div class="corow"><h3>${esc(c.company)} <span class="muted">Level ${c.level} · ${LEVELS[c.level].name}</span></h3>${me ? '<span class="chip gold">YOU’RE HERE</span>' : `<button class="btn small gold" type="button" data-act="gogo" data-i="${i}">Go there</button>`}</div>
    <div class="kv"><span>Worth${subsOf(c).length ? ', with what it owns' : ''}</span><b data-live="cow:${i}"></b><span>Cash</span><b data-live="coc:${i}"></b><span>Profit</span><b data-live="cop:${i}" data-base=""></b><span>Yours</span><b>${P ? `${pcTxt(P)}, owned by ${esc(P.company)}` : c.pub ? `${pcTxt(c)} (public as ${c.pub.ticker})` : 'all of it'}</b></div>
    ${multi ? `<h4>When you’re not in it</h4>
    <div class="seg" role="group" aria-label="What its manager does">${Object.keys(MGR_ORDERS).map(o => `<button type="button" data-act="morder" data-i="${i}" data-v="${o}" aria-pressed="${m.order === o}">${MGR_ORDERS[o]}</button>`).join('')}</div>
    <p class="muted" style="font-size:12px">A manager runs it at <b>${Math.round(mgrSpeed(c) * 100)}% speed</b> for ${MGR_FEE * 100}% of its profit. ${say}.</p>
    ${next != null ? `<button class="btn ghost small" style="align-self:flex-start" type="button" data-act="mtrain" data-i="${i}" ${c.cash < next ? `data-cost="0" data-block="${esc(c.company)} needs ${money(next, false)}"` : ''}>Train the manager to ${Math.round(MGR_SPEED[m.tr + 1] * 100)}% · ${money(next, false)}</button>` : '<span class="chip olive" style="align-self:flex-start">Manager fully trained</span>'}` : ''}
    <h4>Speciality</h4>${c.level < SPEC_LEVEL ? `<p class="muted" style="font-size:12px">Opens at Level ${SPEC_LEVEL}.</p>` : `
    <div class="seg wrap" role="group" aria-label="Speciality">${Object.keys(SPECS).map(k => `<button type="button" data-act="spec" data-i="${i}" data-v="${k}" aria-pressed="${c.spec === k}">${iconImg(SPECS[k].icon, 16)} ${SPECS[k].name}</button>`).join('')}</div>
    <p class="muted" style="font-size:12px">${c.spec ? `${SPECS[c.spec].about}.` : 'Pick one: the first is free.'}${c.specSet ? ` Changing it costs ${money(specCost(c), false)}.` : ''}</p>`}
    ${multi || ROOT.grp ? `<h4>Money</h4>${money1}` : ''}
    ${i > 0 && !c.pub ? `<button class="btn ${conf === 'close' + i ? 'danger' : 'ghost'} small" type="button" data-act="coclose" data-i="${i}" style="align-self:flex-start">${conf === 'close' + i ? 'Tap again: close it for ' : 'Close it for '}<b data-live="coclv:${i}"></b></button>` : ''}
  </section>`;
}

/* ---------- Supply lines ---------- */
// lines worth adding: one of your companies makes a good another one uses (and buys), with the same owners, and no line yet
function lineIdeas() {
  const l = allCos(), out = [];
  for (const B of l) { const use = useRates(B);
    for (const p in use) { if (!(use[p] > 0)) continue;
      for (const A of l) { if (A === B || famOf(A) !== famOf(B) || !activeProducts(A).has(p) || canLine(A, B, p)) continue;
        const own = coFlows(B).made[p] * 60 || 0; if (own >= use[p]) continue;   // it makes all it needs itself
        out.push({ A, B, p, need: use[p] - own }); } } }
  return out.sort((x, y) => y.need * PRODUCTS[y.p].base - x.need * PRODUCTS[x.p].base).slice(0, 4);
}
function lineState(L) {
  const A = coById(L.a), B = coById(L.b);
  if (!lineOk(L)) return { t: 'paused: they don’t have the same owners now', c: 'red' };
  if (!(useRates(B)[L.p] > 0)) return { t: `${B.company} doesn’t use ${PRODUCTS[L.p].name}: stop it, or build something there that does`, c: 'red' };
  if (!activeProducts(A).has(L.p)) return { t: `${A.company} doesn’t make ${PRODUCTS[L.p].name} any more`, c: 'red' };
  return null;
}
function grpLinesTab() {
  const l = allCos(), f = lnPick(), A = l[f.a], B = l[f.b], goods = lineGoods(A, B); if (!goods.includes(f.p)) f.p = goods[0] || '';
  const ideas = lineIdeas(), e = f.p ? canLine(A, B, f.p) : 'Pick what it carries';
  const opt = sel => l.map((c, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(c.company)}</option>`).join('');
  const rows = lines().map((L, k) => { const a = coById(L.a), b = coById(L.b); if (!a || !b) return ''; const st = lineState(L);
    return `<div class="lnrow">${iconImg(L.p, 22)}<div class="nm"><b>${PRODUCTS[L.p].name}: ${esc(a.company)} → ${esc(b.company)}</b><span>${st ? `<b class="${st.c}">${esc(st.t)}</b>` : `moving <b data-live="lnr:${k}"></b> · <b data-live="lns:${k}" data-base=""></b>`}</span></div><button class="btn ghost small" type="button" data-act="lndrop" data-k="${k}">Stop</button></div>`; }).join('');
  const sig = `lines|${lines().map(L => L.a + L.b + L.p + (lineState(L) ? lineState(L).t : '')).join()}|${ideas.map(x => x.A.company + x.B.company + x.p).join()}|${JSON.stringify(UI.ln || 0)}|${goods.join()}|${e}`;
  return { sig, html: `
    <p class="m-sub">A line sends a good from one of your companies to another, free, as fast as it’s used there. From Level 3 the sender makes it <b>in bulk</b>, and goods made from your own goods all the way down sell for more (★).</p>
    ${ideas.length ? `<section class="card"><h3>Worth adding</h3>${ideas.map(x => `<div class="lnrow">${iconImg(x.p, 22)}<div class="nm"><b>${PRODUCTS[x.p].name}: ${esc(x.A.company)} → ${esc(x.B.company)}</b><span>${esc(x.B.company)} uses ${rateTxt(x.need)} more than it makes, and buys the rest</span></div><button class="btn small" type="button" data-act="lnidea" data-a="${allCos().indexOf(x.A)}" data-b="${allCos().indexOf(x.B)}" data-p="${x.p}">Add</button></div>`).join('')}</section>` : ''}
    <section class="card"><h3>Your lines <span class="muted">${lines().length} of ${LINE_MAX}</span></h3>${rows || `<p class="muted" style="font-size:13px">None yet.${ideas.length ? '' : ' A line helps once one company makes a good another one uses: build those first.'}</p>`}</section>
    <details class="card"><summary><b>Add a line by hand</b></summary>
      <div class="lnform"><label><span>From</span><select data-pick="ln.a" aria-label="From">${opt(f.a)}</select></label><label><span>To</span><select data-pick="ln.b" aria-label="To">${opt(f.b)}</select></label>
        <label><span>Good</span><select data-pick="ln.p" aria-label="Good">${goods.map(p => `<option value="${p}" ${p === f.p ? 'selected' : ''}>${PRODUCTS[p].name}${B && useRates(B)[p] ? ' (used there)' : ''}</option>`).join('') || '<option value="">it makes nothing yet</option>'}</select></label>
        <button class="btn small" type="button" data-act="lnadd" ${e ? `data-cost="0" data-block="${esc(e)}"` : ''}>Add line</button></div></details>` };
}

/* ---------- New company ---------- */
function grpNewTab() {
  const l = allCos(), why = nextSlotWhy(), f = fndPick(), most = Math.max(GRP_MIN, Math.floor(foundMoney(f.by))), mine = allYours(S), own = parentOf(S), byCo = foundBy(f.by) === 'co';
  const top = foundTop(f.by), have = foundMoney(f.by), afford = v => FOUND_MIN[v] <= have;
  f.lv = clamp(f.lv || 1, 1, top); while (f.lv > 1 && !afford(f.lv)) f.lv--;   // never left on a level the money can't reach
  const lo = FOUND_MIN[f.lv], hi = Math.max(lo, most); f.amt = clamp(f.amt, lo, hi);
  const canMe = wallet() >= GRP_MIN, cantE = canFound('Name', f.start, f.amt, f.by, f.lv);   // (the name is checked when you tap)
  const goOwner = !byCo && !mine && own && !canMe;
  const sig = `new|${why}|${f.start}|${f.by}|${f.lv}|${top}|${canMe}|${cantE}|${Math.round(Math.log10(most) * 8)}|${mine}|${own ? own.company : ''}`;
  if (why) return { sig, html: `<section class="card"><h3>Found a company</h3><p class="muted" style="font-size:13px">${why}</p></section>` };
  if (goOwner) return { sig, html: `<section class="card"><h3>Found a company</h3><p class="muted" style="font-size:13px">${esc(S.company)} belongs to ${esc(own.company)}, and you have no money of your own to found one with. ${esc(own.company)} can found one with its money.</p>
    <button class="btn gold" type="button" data-act="gogo" data-i="${l.indexOf(own)}" style="align-self:flex-start">Go to ${esc(own.company)}</button></section>` };
  return { sig, html: `<section class="card"><h3>Found a company</h3>
    <p class="muted" style="font-size:13px">A new town of its own: its own HQ, five products and levels. You’ll go straight there.</p>
    ${S.pub ? `<div class="seg" role="group" aria-label="Whose money pays for it"><button type="button" data-act="fby" data-v="co" aria-pressed="${byCo}">${esc(S.company)}’s money</button><button type="button" data-act="fby" data-v="me" aria-pressed="${!byCo}" ${canMe ? '' : `data-cost="0" data-block="You have ${money(wallet(), false)} of your own. Tick “Take my own part too” in Invest → Your company, and your part of the dividends becomes your own money."`}>Your own money</button></div>
    <p class="muted" style="font-size:12px">${byCo ? `${esc(S.company)} pays and owns it, so its shareholders share it with you: you have ${pcTxt(S)} of it.` : `You pay from your own money (${money(wallet(), false)}), and it’s all yours.`}</p>`
    : own && !mine ? `<p class="muted" style="font-size:12px">You pay from your own money (${money(wallet(), false)}), and it’s all yours. To found one with ${esc(own.company)}’s money, go there.</p>` : ''}
    <label class="sld"><span>Name</span><b></b><input type="text" data-slide="fnd.name" maxlength="24" autocomplete="off" spellcheck="false" style="text-transform:none" value="${esc(f.name)}" placeholder="e.g. Hilltop Timber" aria-label="Company name"></label>
    <span class="lab">It starts with</span><div class="seg" role="group" aria-label="What it starts with">${['wood', 'wheat', 'ore'].map(p => `<button type="button" data-act="fstart" data-p="${p}" aria-pressed="${f.start === p}">${iconImg(p, 18)} ${PRODUCTS[p].name}</button>`).join('')}</div>
    ${top > 1 ? `<span class="lab">It starts at</span><div class="seg wrap" role="group" aria-label="Where it starts">${[1, 2, 3].filter(v => v <= top).map(v => `<button type="button" data-act="flv" data-v="${v}" aria-pressed="${f.lv === v}" ${afford(v) ? '' : `data-cost="0" data-block="Starting at Level ${v} takes ${money(FOUND_MIN[v], false)}: there's ${money(have, false)} to found with"`}>Level ${v}${v > 1 ? ` · ${money(FOUND_MIN[v], false)}` : ''}</button>`).join('')}</div>
    <p class="muted" style="font-size:12px">${f.lv === 1 ? 'Main Street, with the startup boost.' : `${LEVELS[f.lv].name} open from the start, if you put in at least ${money(lo, false)}.`}</p>` : ''}
    <label class="sld"><span>Put in (there's <b data-live="fndhave"></b>)</span><b data-live="fndamt"></b><input type="range" data-slide="fnd.amt" min="${lo}" max="${hi}" step="${Math.max(1000, Math.round((hi - lo) / 40 / 1000) * 1000)}" value="${f.amt}" aria-label="How much to put in"></label>
    <p class="muted" style="font-size:12px">Money put in doesn’t count toward its next level, and spending it on buildings doesn’t set it back.</p>
    ${cantE ? `<p class="why">${cantE}</p>` : ''}
    <button class="btn gold" type="button" data-act="found" style="align-self:flex-start" ${cantE ? `data-cost="0" data-block="${esc(cantE)}"` : ''}>Found it</button></section>` };
}
