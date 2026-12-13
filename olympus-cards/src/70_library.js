/* ============================== THE LIBRARY ===============================
   Every card in the set by number. Ones you have show with how many; ones you don't show as a shadow, so you can
   see what you're missing. Tap a card to hold it up to the light (it tilts with your finger and the foil moves).
   The pack odds sit underneath, always.
   ========================================================================== */
// one shelf per set: this game's first, then the other game's (cards belong to the account, so both games show both)
function libraryRender() {
  const box = document.getElementById('shelves'); box.textContent = '';
  for (const id of CFG.sets) box.appendChild(shelf(id));
  oddsRender();
}
function shelf(setId) {
  const own = G.own, set = SETS[setId], cards = set.base, have = ownedCount(own, setId), el = document.createElement('section');
  const dv = set.cards.filter(c => c.r === 'D'), dvHave = dv.filter(c => own[c.id]).length;
  el.className = 'shelf'; el.id = 'lib-' + setId;
  el.innerHTML = `<div class="bhead"><div><h2>${esc(set.name)}</h2><p>${G.guest ? 'Log in to start your library.'
    : `<b>${have}</b> of ${set.size} cards${dvHave ? ` · <b class="dv">${dvHave} of ${dv.length} Divine</b>` : ''} · ${set.cards.reduce((n, c) => n + (own[c.id] ? own[c.id].n : 0), 0)} pulled in all`}</p></div><span class="shelf-game">${esc(GAME_INFO[set.game].name)}</span></div>`
    // the progress bar, a segment per card in its rarity's colour
    + `<div class="bar">${cards.map(c => `<i style="width:${100 / cards.length}%;background:${own[c.id] ? RAR[c.r].base : 'transparent'}"></i>`).join('')}</div>`;
  const grid = document.createElement('div'); grid.className = 'grid'; el.appendChild(grid);
  for (const c of set.cards) {
    // the Divines come after the set, under their own line: a set is complete without them
    if (c.r === 'D' && c === dv[0]) grid.insertAdjacentHTML('beforeend', `<p class="beyond"><b>Divine</b> · beyond the set: about 1 pack in ${Math.round(1 / rarOdds('D'))}, and never forged</p>`);
    const o = own[c.id], g = gOf(o), b = document.createElement('button');
    b.className = 'slot' + (o ? '' : ' miss') + (c.r === 'D' ? ' dv' : ''); b.dataset.id = c.id;
    b.setAttribute('aria-label', o ? `${c.name}, ${RAR[c.r].name}${g.length ? ', gilded' : ''}, you have ${o.n}` : `Card ${c.no}, ${c.r === 'D' ? 'Divine, ' : ''}not found yet`);
    b.appendChild(copyCv(o ? (g.length ? cardFront(c.id, false, g[0]) : cardFront(c.id, o.f > 0 && o.f === o.n)) : cardMissing(c.id)));
    if (o && o.n > 1) b.insertAdjacentHTML('beforeend', `<span class="n">×${o.n}</span>`);
    if (o && o.f) b.insertAdjacentHTML('beforeend', `<span class="f">Foil${o.f > 1 ? ' ×' + o.f : ''}</span>`);
    if (g.length) b.insertAdjacentHTML('beforeend', `<span class="g">Gilded No. ${g.join(', ')}</span>`);
    if (!o) b.tabIndex = -1;
    grid.appendChild(b);
  }
  return el;
}
function oddsRender() {
  document.getElementById('odds').innerHTML = RARS.map(r => {
    const p = rarOdds(r), m = RAR[r], col = r === 'D' ? m.glow : m.base;
    return `<div><span style="color:${m.rank ? col : 'var(--clay-hi)'}">${m.name}</span><s style="width:${Math.max(3, p * 100)}%;background:${r === 'D' ? 'linear-gradient(90deg,#9ab0ff,#d09aff,#ff9ae0)' : col}"></s><em>${p > .98 ? 'every pack' : '1 in ' + (1 / p < 10 ? (1 / p).toFixed(1) : Math.round(1 / p))}</em></div>`;
  }).join('') + `<div><span>Foil</span><s style="width:${foilOdds() * 100}%;background:linear-gradient(90deg,#ff9a8a,#ffe08a,#9af0b0,#8ac8ff)"></s><em>1 in ${Math.round(1 / foilOdds())}</em></div>`
    + `<div><span style="color:#ffe08a">Gilded</span><s style="width:3%;background:linear-gradient(90deg,#c9a032,#fff2b8,#e6b844)"></s><em>1 in ${Math.round(1 / gildOdds())}</em></div>`
    + `<p class="grand-odds"><b>Grand pack</b> (${GRAND.gems} gems, ${GRAND.slots.length} cards): an Epic or better in every one · Mythic 1 in ${(1 / rarOdds('M', GRAND.slots)).toFixed(1)} · Divine 1 in ${Math.round(1 / rarOdds('D', GRAND.slots))} · a foil 1 card in ${Math.round(1 / GRAND.foil)} · gilded 1 card in ${Math.round(1 / GRAND.gild)}</p>`;
}

/* ---- one card, up close ---- */
const INS = { k: null, drag: null };
function inspectOpen(id, foil, gild = 0) {
  const o = G.own[id], c = CARD[id], m = RAR[c.r], ov = document.getElementById('inspect');
  if (INS.k) INS.k.body.kill();
  const el = cardEl({ id, foil, gild }, true); ov.appendChild(el);          // front only: nothing to flip, no back to flash
  const big = Math.min(L.W * .8, (L.H - 150) / 1.4, 470) / L.cw;
  INS.k = { el, body: new Body(el, { y: 60, s: big * .7, o: 0 }, el.querySelectorAll('.face')), big };
  INS.k.body.to({ y: -24, s: big, o: 1 }, 'base');
  ov.querySelector('#insInfo b').textContent = c.name;
  ov.querySelector('#insInfo b').style.color = gild ? '#ffe08a' : m.rank >= 2 ? m.glow : 'var(--bone)';
  const spares = o ? o.n - 1 : 0, S = SETS[c.set];
  ov.querySelector('#insInfo span').textContent = `${m.name} · ${S.name} No. ${c.no}${c.r === 'D' ? `, beyond the set’s ${S.size}` : ` of ${S.size}`} · `
    + (gild ? `Gilded No. ${gild}${G.gilt[id] ? ` of ${G.gilt[id]} pulled so far` : ''} · ` : '')
    + (o ? `you have ${o.n}${spares ? ` (${spares} spare${spares > 1 ? 's' : ''})` : ''}${o.f ? ` · ${o.f} foil` : ''}` : 'not found yet') + ` · comes in ${oneIn(cardOdds(c))}`;
  ov.hidden = false; INS.sway = 0;
  SFX.whoosh(.08, .18, 900, 2400);
}
function inspectClose() {
  if (!INS.k) return;
  const k = INS.k; INS.k = null; k.body.to({ y: 80, s: k.big * .7, o: 0 }, 'snap');
  setTimeout(() => { k.body.kill(); if (!INS.k) document.getElementById('inspect').hidden = true; }, 220);
}
function inspectTick(dt, raw) {
  const k = INS.k; if (!k) return;
  const pt = INS.drag || (G.hover ? G.ptr : null);
  if (pt) {
    const nx = Math.max(-1, Math.min(1, (pt.x - L.W / 2) / (L.cw * k.big * .6))), ny = Math.max(-1, Math.min(1, (pt.y - (L.H / 2 - 24)) / (L.cw * k.big * .8)));
    tilt(k, nx * .8, ny * .8, Math.min(1, Math.hypot(nx, ny)));
  } else if (!REDUCED) { INS.sway += raw; tilt(k, Math.sin(INS.sway * .9) * .4, Math.sin(INS.sway * .6) * .3, .5 + Math.sin(INS.sway) * .3); }
}
