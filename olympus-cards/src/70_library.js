/* ============================== THE LIBRARY ===============================
   Every card in Series I by number. Ones you have show with how many; ones you don't show as a shadow, so you can
   see what you're missing. Tap a card to hold it up to the light (it tilts with your finger and the foil moves).
   ========================================================================== */
function libraryOpen() {
  if (G.library) return;
  G.library = true; G.prevMode = G.mode;
  const sh = document.getElementById('library'), own = G.save.own, have = ownedCount(G.save);
  document.getElementById('bProg').innerHTML = `<b>${have}</b> of ${CARDS.length} cards · ${CARDS.reduce((n, c) => n + (own[c.id] ? own[c.id].n : 0), 0)} pulled in all`;
  // the progress bar, a segment per card in its rarity's colour
  document.getElementById('bBar').innerHTML = CARDS.map(c => `<i style="width:${100 / CARDS.length}%;background:${own[c.id] ? RAR[c.r].base : 'transparent'}"></i>`).join('');
  const grid = document.getElementById('grid'); grid.textContent = '';
  for (const c of CARDS) {
    const o = own[c.id], b = document.createElement('button');
    b.className = 'slot' + (o ? '' : ' miss'); b.dataset.id = c.id;
    b.setAttribute('aria-label', o ? `${c.name}, ${RAR[c.r].name}, you have ${o.n}` : `Card ${c.no}, not found yet`);
    b.appendChild(copyCv(o ? cardFront(c.id, o.f > 0 && o.f === o.n) : cardMissing(c.id)));
    if (o && o.n > 1) b.insertAdjacentHTML('beforeend', `<span class="n">×${o.n}</span>`);
    if (o && o.f) b.insertAdjacentHTML('beforeend', `<span class="f">Foil${o.f > 1 ? ' ×' + o.f : ''}</span>`);
    if (!o) b.tabIndex = -1;
    grid.appendChild(b);
  }
  document.getElementById('odds').innerHTML = RARS.map(r => {
    const p = rarOdds(r), m = RAR[r];
    return `<div><span style="color:${m.rank ? m.base : 'var(--clay-hi)'}">${m.name}</span><s style="width:${Math.max(3, p * 100)}%;background:${m.base}"></s><em>${p > .98 ? 'every pack' : '1 in ' + (1 / p < 10 ? (1 / p).toFixed(1) : Math.round(1 / p))}</em></div>`;
  }).join('') + `<div><span>Foil</span><s style="width:${(1 - (1 - FOIL) ** SLOTS.length) * 100}%;background:linear-gradient(90deg,#ff9a8a,#ffe08a,#9af0b0,#8ac8ff)"></s><em>1 in ${Math.round(1 / (1 - (1 - FOIL) ** SLOTS.length))}</em></div>`;
  const best = G.save.best ? CARD[G.save.best] : null;
  document.getElementById('bStats').textContent = G.save.packs
    ? `${G.save.packs} pack${G.save.packs > 1 ? 's' : ''} opened.${best ? ` Best pull so far: ${best.name} (${RAR[best.r].name}).` : ''}`
    : 'No packs opened yet.';
  const rb = document.getElementById('bReset'); rb.classList.remove('armed'); rb.textContent = 'Erase this library';
  sh.hidden = false; sh.scrollTop = 0;
  document.getElementById('bClose').focus({ preventScroll: true });
  SFX.whoosh(.1, .25, 600, 1800);
}
function libraryClose() {
  if (!G.library) return;
  G.library = false; document.getElementById('library').hidden = true; SFX.tap();
}
function libraryReset(btn) {
  if (!btn.classList.contains('armed')) { btn.classList.add('armed'); btn.textContent = 'Tap again to erase every card'; return; }
  const mute = G.save.mute; G.save = blankSave(); G.save.mute = mute; storeSave(G.save);
  G.library = false; libraryOpen(); bumpProg();
}

/* ---- one card, up close ---- */
const INS = { k: null, drag: null };
function inspectOpen(id, foil) {
  const o = G.save.own[id], c = CARD[id], m = RAR[c.r], ov = document.getElementById('inspect');
  if (INS.k) INS.k.body.kill();
  const el = cardEl({ id, foil }, true); ov.appendChild(el);          // front only: nothing to flip, no back to flash
  const big = Math.min(L.W * .8, (L.H - 150) / 1.4, 470) / L.cw;
  INS.k = { el, body: new Body(el, { y: 60, s: big * .7, o: 0 }, el.querySelectorAll('.face')), big };
  INS.k.body.to({ y: -24, s: big, o: 1 }, 'base');
  ov.querySelector('#insInfo b').textContent = c.name;
  ov.querySelector('#insInfo b').style.color = m.rank >= 2 ? m.glow : 'var(--bone)';
  ov.querySelector('#insInfo span').textContent = `${m.name} · No. ${c.no} of ${CARDS.length} · ` + (o ? `you have ${o.n}${o.f ? ` (${o.f} foil)` : ''}` : 'not found yet') + ` · comes in ${oneIn(cardOdds(c))}`;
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
