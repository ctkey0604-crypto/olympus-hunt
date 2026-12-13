/* ============================== MAIN ======================================
   The page's state (G), the layout (L: where everything sits for this screen size), the tabs, input, and start-up.
   Positions in L are offsets from the middle of the screen, which is where every card and the pack are anchored.
   In a game this page runs inside an overlay (an iframe on the same site); it tells the game when to close and how
   many coins there are now (postMessage).
   ========================================================================== */
const G = {
  mode: 'boot', save: loadSave(), own: {}, gilt: {}, kind: 'pack', grand: 0, coins: 0, gems: 0, power: null, state: null, guest: false, tab: 'packs', pull: null, buying: null,
  set: SET, others: {}, achGame: CFG.game || null,
  cards: [], idx: 0, shown: null, trayN: 0, busy: false, fast: false,
  hover: matchMedia('(hover: hover) and (pointer: fine)').matches, ptr: null, dragCard: null, tapDown: null,
};
const L = {};
const $ = id => document.getElementById(id);

function layout() {
  const W = innerWidth, H = innerHeight, safeB = $('sbp').offsetHeight || 0;
  const topH = $('top').getBoundingClientRect().bottom + 4;
  document.documentElement.style.setProperty('--topH', Math.round(topH) + 'px');
  const trayH = Math.max(58, Math.min(H * .13, 116)), band = trayH + 26 + safeB;
  const setsH = CFG.sets.length > 1 ? (H < 520 ? 40 : 50) : 0;     // the row of packs to pick from, under the top bar
  // a short, wide screen (a phone on its side) puts the words beside the card instead of under it
  const side = W > H * 1.4 && H < 620, mainH = H - topH - band, capH = side ? 0 : 92;
  const ch = Math.max(150, Math.min(mainH - capH - 8, W * (side ? .4 : .72) * 1.4, 480)), cw = Math.round(ch / 1.4);
  const showCy = topH + (mainH - capH) / 2 + (side ? 0 : 4), showX = side ? -Math.round(Math.min(W * .2, cw * .8)) : 0;
  const kindH = H < 520 ? 0 : 46;                                     // the grand pack switch under the open button (beside it when short)
  const ph = Math.max(150, Math.min((H - topH - setsH - 120 - kindH) * .9, W * .7 * 1.5, 560)), pw = Math.round(ph / 1.5);
  const packCy = topH + setsH + (H - topH - setsH - 104 - kindH) / 2;
  Object.assign(L, { W, H, cw, pw, ph, topH, side, showX, packY: packCy - H / 2, showY: showCy - H / 2, inPack: pw * .84 / cw,
    capY: side ? showCy - 44 : showCy + ch / 2 + 12, capX: side ? W / 2 + showX + cw / 2 + 28 : 0, packHintY: packCy + ph / 2 + 16, ts: trayH / (cw * 1.4) });
  // n: the cards in this pack (five, or eight in a grand pack); c: the middle one
  const n = G.pull ? G.pull.length : (G.kind === 'grand' ? GRAND.slots : SLOTS).length, c = (n - 1) / 2;
  const tw = trayH / 1.4, step = Math.min(tw * 1.2, (W - 32) / n), ty = H - band / 2 - safeB / 2 - H / 2;
  L.n = n; L.tray = [...Array(n)].map((_, j) => ({ x: (j - c) * step, y: ty }));
  // after a pack: the cards in a gentle fan, the words under them, then the buttons
  // (the fan's width: n cards overlapping by .14, plus room for the tilted ends)
  const room = H - topH - setsH - 16 - safeB, ss = Math.max(.3, Math.min(((W - 40) / (.86 * (n - 1) + 1.12)) / cw, (room - 150) / (cw * 1.4), .72));
  const sw = cw * ss, sh = sw * 1.4, gap = Math.min(sw * .86, (W - 24 - sw) / (n - 1)), top0 = topH + setsH + Math.max(8, (room - sh - 150) / 2);
  L.ss = ss;
  L.spread = [...Array(n)].map((_, i) => ({ x: (i - c) * gap, y: top0 + sh / 2 + (i - c) ** 2 * sw * .14 / (c * c) - H / 2, r: (i - c) * 7 / c }));
  L.sumCapY = top0 + sh + sw * .14 + 18; L.actsY = L.sumCapY + 70;
  const br = $('bLibrary').getBoundingClientRect();
  L.libraryPt = { x: br.left + br.width / 2 - W / 2, y: br.top + br.height / 2 - H / 2 };
  const root = document.documentElement.style; root.setProperty('--cw', cw + 'px'); root.setProperty('--pw', pw + 'px');
  $('acts').style.top = L.actsY + 'px';
  $('skip').style.top = topH + 'px';
  $('sets').style.top = topH + 'px';
}
// put everything where the new layout says, at once (after a resize or a turn of the phone)
function relayout() {
  layout(); drawRoom($('bg'), L.W, L.H); fxResize();
  if (G.mode === 'pack' || G.mode === 'tearing') { PK.body.jump({ y: L.packY }); PK.sh.jump({ y: L.packY + L.ph * .52 }); }
  for (const [i, k] of G.cards.entries()) {
    if (k.state === 'stack') k.body.jump({ x: L.showX + (i - (G.cards.length - 1) / 2) * 1.5, y: L.showY + (i - (G.cards.length - 1) / 2) * -1.5, s: .94 });
    else if (k.state === 'shown') k.body.jump({ x: L.showX, y: L.showY, s: 1 });
    else if (k.state === 'tray') { const j = G.cards.filter((q, n) => n < i && q.state === 'tray').length; k.body.jump({ x: L.tray[j].x, y: L.tray[j].y, s: L.ts }); }
    else if (k.state === 'spread') k.body.jump({ x: L.spread[i].x, y: L.spread[i].y, s: L.ss, r: L.spread[i].r });
  }
  if (G.shown) showCap(G.shown); else if (G.mode === 'summary') $('cap').style.top = L.sumCapY + 'px';
  setHint();
}

G.setMode = m => {
  G.mode = m;
  $('acts').classList.toggle('on', m === 'summary');
  $('skip').classList.toggle('on', m === 'reveal' && !G.fast);
  $('bOpen').classList.toggle('on', m === 'pack');
  $('sets').classList.toggle('on', (m === 'pack' || m === 'summary') && CFG.sets.length > 1);
  setHint(); setButtons();
};
// the packs to pick from: one per set (each game's series)
function renderSets() {
  $('sets').innerHTML = CFG.sets.map(id => `<button type="button" data-set="${id}" aria-pressed="${id === G.set}">${esc(GAME_INFO[SETS[id].game].name)}<small>${esc(SETS[id].name)}</small></button>`).join('');
}
// (after a pack, picking another series sends these cards to the Library first)
function pickSet(id) {
  if (id === G.set || !SETS[id] || G.buying) return;
  if (G.mode === 'summary') { G.set = id; renderSets(); SFX.tap(); G.setMode('between'); collect(newPack); return; }
  if (G.mode !== 'pack' || G.pull) return;
  G.set = id; renderSets(); SFX.tap(); newPack();
}
// A pack is 100 coins; a grand pack (G.kind 'grand': eight cards, the last Epic or better) GRAND.gems gems, GRAND.perDay a day.
const grandLeft = () => Math.max(0, GRAND.perDay - (G.grand || 0));
const canBuy = () => !G.guest && (G.kind === 'grand' ? G.gems >= GRAND.gems && grandLeft() > 0 : G.coins >= PACK_PRICE);
const price = () => G.kind === 'grand' ? `${GRAND.gems}${gemSvg()}` : `${PACK_PRICE}${coinSvg()}`;
// The open button says the price; without the coins it says what's missing (and the tap goes to Achievements).
function setButtons() {
  const b = $('bOpen'), a = $('bAgain'), grand = G.kind === 'grand';
  b.classList.toggle('short', !canBuy() && !G.pull);
  b.innerHTML = G.pull ? `Open ${grand ? 'grand ' : ''}pack` : G.guest ? 'Log in to earn coins' : canBuy() ? `Open ${grand ? 'grand ' : ''}pack · ${price()}`
    : grand ? (grandLeft() ? 'Not enough gems' : 'No more grand packs today') : 'Earn coins to open';
  a.classList.toggle('short', !canBuy());
  a.innerHTML = canBuy() ? `Open another · ${price()}` : G.guest ? 'Log in to earn coins' : grand ? 'Back to packs' : 'Earn more coins';
  // the switch under the open button: a grand pack instead, or back to a pack
  const k = $('bKind'); k.hidden = !(G.mode === 'pack' && !G.pull && !G.guest); k.classList.toggle('on', grand);
  if (!k.hidden) k.innerHTML = grand ? `Back to a pack · ${PACK_PRICE}${coinSvg()}`
    : `<b>Grand pack</b> 8 cards, an Epic or better · ${GRAND.gems}${gemSvg()}${grandLeft() < GRAND.perDay ? ` <small>· ${grandLeft()} left today</small>` : ''}`;
}
function toggleKind() {
  if (G.pull || G.buying || G.mode !== 'pack' || G.guest) return;
  G.kind = G.kind === 'grand' ? 'pack' : 'grand'; SFX.pick(G.kind === 'grand');
  if (G.kind === 'grand' && !canBuy()) note(grandLeft() ? `A grand pack is ${GRAND.gems} gems and you have ${G.gems}. Sell cards in the Shop for more.` : `That’s ${GRAND.perDay} grand packs today. More tomorrow.`, 4200);
  layout(); newPack();
}
function setHint() {
  const h = $('hint'), tap = G.hover ? 'Click' : 'Tap', first = (G.state && G.state.packs || G.save.packs) <= 2;
  let t = '', y = L.packHintY;
  if (G.mode === 'pack') t = G.pull || canBuy() ? `${tap} the pack to open it, or <b>drag across it</b> to tear it yourself`
    : G.guest ? `Packs cost ${PACK_PRICE} coins. <b>Log in</b> to ${esc(CFG.gameName || 'the game')} to earn them.`
    : G.kind === 'grand' ? (grandLeft() ? `A grand pack costs ${GRAND.gems} gems. You have ${G.gems}. Sell cards in the <b>Shop</b> for gems.` : `That’s ${GRAND.perDay} grand packs today. More tomorrow.`)
    : `A pack costs ${PACK_PRICE} coins. You have ${G.coins}. <b>Achievements</b> shows how to earn more.`;
  else if (G.mode === 'reveal' && !G.fast) {
    if (!G.shown && !G.busy && G.idx === 0) { t = `${tap} to turn over the first card`; y = L.side ? L.capY + 30 : L.capY; }
    else if (G.shown && first && !G.busy) { t = `${tap} or swipe for the next card`; y = L.capY + 60; }
  }
  const beside = L.side && G.mode === 'reveal';
  h.style.left = beside ? L.capX + 'px' : ''; h.style.textAlign = beside ? 'left' : '';
  h.innerHTML = t; h.style.top = y + 'px'; h.style.opacity = t ? '1' : '0';
  if (G.mode === 'pack') {
    const under = !$('bKind').hidden && L.H >= 520;
    $('packBar').style.top = Math.min(y + (t ? h.offsetHeight : 0) + 12, L.H - 56 - (under ? 46 : 0) - ($('sbp').offsetHeight || 0)) + 'px';
  }
}
function hintPulse() { $('hint').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)', color: '#f0e4cc' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }); }
function bumpProg(n = ownedCount()) {
  const p = $('prog'); p.textContent = progText(n);
  p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump');
}
function setCoins(n, bump) {
  G.coins = n; $('coinN').textContent = n.toLocaleString('en-US');
  if (bump) { const c = $('coins'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
  if (EMBED) try { parent.postMessage({ tc: 'coins', coins: n }, location.origin); } catch (e) {}
  setButtons();
}
// gems: 'bump' when they go up, 'drop' when they're spent
function setGems(n, how) {
  G.gems = n; $('gemN').textContent = n.toLocaleString('en-US');
  if (how) { const g = $('gems'); g.classList.remove('bump', 'drop'); void g.offsetWidth; g.classList.add(how); }
}
let noteT = 0;
function note(text, ms = 3200) { const n = $('note'); n.textContent = text; n.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => n.classList.remove('on'), ms); }

// What the bank says: coins, the library, achievements. The welcome gift and catch-up coins get a note.
function applyState(st) {
  G.state = st; G.guest = !!st.guest; G.own = st.own || {}; if (CFG.game) G.others[CFG.game] = st;
  setCoins(st.coins || 0); setGems(st.gems || 0); G.power = st.power || G.power; G.gilt = Object.assign({}, st.gilt || {}); G.grand = st.grand || 0;
  $('prog').textContent = progText();
  $('tradeDot').hidden = !(st.trades > 0);
  const owed = (st.ach || []).some(a => !a.done && a.p >= a.t);
  $('achDot').hidden = !(st.caught && st.caught.length) && !owed;
  if (G.tab === 'library') libraryRender(); else if (G.tab === 'ach') achRender(); else if (G.tab === 'shop') shopRender();
  setHint();
}

/* ---- the tabs ---- */
function showTab(tab) {
  if (G.tab === tab) return;
  if (INS.k) inspectClose();
  G.tab = tab;
  for (const b of document.querySelectorAll('#tabs button')) { b.setAttribute('aria-selected', String(b.dataset.tab === tab)); if (b.dataset.tab === tab) try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
  $('library').hidden = tab !== 'library'; $('achSheet').hidden = tab !== 'ach'; $('shopSheet').hidden = tab !== 'shop'; $('tradeSheet').hidden = tab !== 'trades';
  if (tab === 'library') { libraryRender(); $('library').scrollTop = 0; }
  if (tab === 'ach') { achRender(); $('achSheet').scrollTop = 0; $('achDot').hidden = true; }
  if (tab === 'shop') { SHOP.armed = null; shopRender(); $('shopSheet').scrollTop = 0; }
  if (tab === 'trades') { TR.armed = null; tradesRender(); tradesLoad(); $('tradeSheet').scrollTop = 0; }
  if (tab === 'packs' && G.mode === 'summary') { /* the cards wait where they were */ }
  SFX.whoosh(.08, .2, 600, 1800);
  try { history.replaceState(null, '', tab === 'packs' ? location.pathname + location.search : '#' + (tab === 'ach' ? 'achievements' : tab)); } catch (e) {}
  if (EMBED) try { parent.postMessage({ tc: 'tab', tab }, location.origin); } catch (e) {}
}
// back to the game (or nowhere, on the standalone page)
function closeCards() {
  if (EMBED) { try { parent.postMessage({ tc: 'close', coins: G.coins }, location.origin); } catch (e) {} }
  else if (CFG.home) location.href = CFG.home;
}

/* ---- packs ---- */
function newPack() {
  G.pull = null; G.fast = false; G.shown = null; G.idx = 0;
  packNew(); G.setMode('pack');
}
// Buy the pack on show: the bank takes the coins and says what's inside. Resolves true once it has.
// explicit: a button or a key asked for it. A press or swipe on the pack never changes the tab (12 Dec 2026): it only says why.
G.buy = (explicit = false) => {
  if (G.pull) return Promise.resolve(true);
  if (G.buying) return G.buying;
  const grand = G.kind === 'grand';
  if (!canBuy()) {
    SFX.no(); hintPulse();
    if (grand) note(grandLeft() ? `A grand pack is ${GRAND.gems} gems and you have ${G.gems}. Sell cards in the Shop for more.` : `That’s ${GRAND.perDay} grand packs today. More tomorrow.`, 4200);
    else if (explicit && !G.guest) showTab('ach');
    else if (!G.guest) note(`A pack is ${PACK_PRICE} coins and you have ${G.coins}. Earn coins with achievements and bounties.`);
    return Promise.resolve(false);
  }
  if (grand) setGems(G.gems - GRAND.gems, 'drop'); else setCoins(G.coins - PACK_PRICE);   // shown at once; the server's number follows
  G.buying = Bank.open(G.set, G.kind).then(r => {
    G.pull = r.pull; G.seen = ownedCount(); layout(); packArm(r.pull); setCoins(r.coins); Object.assign(G.gilt, r.gilt || {});
    if (typeof r.gems === 'number') setGems(r.gems); if (typeof r.grand === 'number') G.grand = r.grand;
    setButtons(); return true;
  }).catch(e => {
    note(e.message);
    if (grand) setGems(e.data && typeof e.data.gems === 'number' ? e.data.gems : G.gems + GRAND.gems);
    else if (e.data && typeof e.data.coins === 'number') setCoins(e.data.coins); else setCoins(G.coins + PACK_PRICE);
    return false;
  }).finally(() => { G.buying = null; });
  return G.buying;
};
// the tear is done: the cards are in the library (the server put them there when it rolled them)
G.opened = () => {
  const t = Date.now();
  for (const p of G.pull) { const o = G.own[p.id] || (G.own[p.id] = { n: 0, f: 0, g: [], t }); if (Bank === ServerBank) { o.n++; if (p.gild) (o.g = o.g || []).push(p.gild); else if (p.foil) o.f++; } }
  if (G.state) G.state.packs = (G.state.packs || 0) + 1;
  hideCap(); setHint();
};
function again() {
  if (G.mode !== 'summary') return;
  if (!canBuy()) {
    if (G.kind === 'grand') G.kind = 'pack';               // out of gems or grand packs: the next is a pack
    else { SFX.tap(); if (!G.guest) showTab('ach'); return; }
  }
  SFX.tap(); G.setMode('between'); collect(newPack);
}
function setMute(m) {
  G.save.mute = m; storeSave(G.save); sndMute(m);
  const b = $('bSound'); b.setAttribute('aria-pressed', String(!m)); b.setAttribute('aria-label', m ? 'Sound off' : 'Sound on');
  b.querySelector('.on').style.display = m ? 'none' : ''; b.querySelector('.off').style.display = m ? '' : 'none';
}

/* ---- input ---- */
function bindInput() {
  const st = $('stage');
  st.addEventListener('pointerdown', e => {
    sndInit(); G.ptr = { x: e.clientX, y: e.clientY };
    if (e.target.closest('button')) return;
    if (G.mode === 'pack' || G.mode === 'tearing') { if (packDown(e)) st.setPointerCapture(e.pointerId); }
    else if (G.mode === 'reveal') { if (cardDown(e)) st.setPointerCapture(e.pointerId); else G.tapDown = { id: e.pointerId, x: e.clientX, y: e.clientY }; }
    else if (G.mode === 'summary') { const el = e.target.closest('.card'), k = el && G.cards.find(q => q.el === el); if (k) inspectOpen(k.p.id, k.p.foil, k.p.gild); }
  });
  addEventListener('pointermove', e => {
    G.ptr = { x: e.clientX, y: e.clientY };
    if (INS.drag && INS.drag.id === e.pointerId) { INS.drag.x = e.clientX; INS.drag.y = e.clientY; return; }
    packMove(e); cardMove(e);
  });
  const up = e => {
    if (INS.drag && INS.drag.id === e.pointerId) { INS.drag = null; return; }
    packUp(e);
    if (!cardUp(e) && G.tapDown && G.tapDown.id === e.pointerId) {
      if (G.mode === 'reveal' && Math.hypot(e.clientX - G.tapDown.x, e.clientY - G.tapDown.y) < 14) advance();
      G.tapDown = null;
    }
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  document.documentElement.addEventListener('pointerleave', () => { G.ptr = null; if (G.mode === 'pack') PK.body.to({ rx: 0, ry: 0 }, 'soft'); });

  $('bAgain').onclick = again;
  $('bOpen').onclick = () => { sndInit(); if (G.mode === 'pack') autoTear(.55); };
  $('bKind').onclick = () => { sndInit(); toggleKind(); };
  for (const b of document.querySelectorAll('#tabs button')) b.onclick = () => { sndInit(); showTab(b.dataset.tab); };
  $('bLibrary2').onclick = () => { sndInit(); showTab('library'); };
  $('coins').onclick = () => { sndInit(); showTab('ach'); };
  $('gems').onclick = () => { sndInit(); showTab('shop'); };
  $('shopBody').onclick = e => { sndInit(); shopClick(e); };
  $('tradeBody').onclick = e => { sndInit(); tradeClick(e); };
  $('tradeBody').addEventListener('submit', tradeSubmit);
  $('bBack').onclick = closeCards;
  $('bSound').onclick = () => { sndInit(); setMute(!G.save.mute); };
  $('skip').onclick = () => { if (G.mode !== 'reveal') return; G.fast = true; G.setMode('reveal'); advance(); };
  $('sets').onclick = e => { const b = e.target.closest('[data-set]'); if (b) pickSet(b.dataset.set); };
  $('shelves').onclick = e => { const b = e.target.closest('.slot'); if (!b || b.classList.contains('miss')) return; const o = G.own[b.dataset.id], g = gOf(o); inspectOpen(b.dataset.id, !g.length && o.f > 0, g[0] || 0); };
  $('achBody').onclick = e => { const b = e.target.closest('[data-swap]'); if (b) swapBounty(Number(b.dataset.swap), b); const g = e.target.closest('[data-game]'); if (g) achGame(g.dataset.game); };
  $('insClose').onclick = inspectClose;
  $('inspect').addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    if (e.target.closest('.card')) { INS.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; $('inspect').setPointerCapture(e.pointerId); }
    else inspectClose();
  });
  addEventListener('keydown', e => {
    sndInit();
    if (e.target && e.target.tagName === 'INPUT') { if (e.key === 'Escape') e.target.blur(); return; }   // typing a player's name
    if (e.key === 'Escape') { if (INS.k) inspectClose(); else if (G.tab !== 'packs') showTab('packs'); else closeCards(); return; }
    if (INS.k || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'l') return showTab(G.tab === 'library' ? 'packs' : 'library');
    if (k === 'm') return setMute(!G.save.mute);
    if (G.tab !== 'packs') return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
      const a = document.activeElement; if (a && a.tagName === 'BUTTON' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      if (G.mode === 'pack') autoTear(.75); else if (G.mode === 'reveal') advance(); else if (G.mode === 'summary') again();
    }
  });
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(relayout, 80); });
  // back from another tab or app: coins may have come in meanwhile
  document.addEventListener('visibilitychange', () => { if (!document.hidden && G.mode === 'pack' && !G.pull && !G.buying) refresh(); });
}
async function refresh() {
  try { applyState(await Bank.load()); } catch (e) { note(e.message); }
}

/* ---- turned a quarter (a game shows this page upright on a sideways phone, 12 Dec 2026) ----
   The phone's browser still thinks it's sideways, so it reads an upright swipe as a sideways one and won't scroll. Here the
   page scrolls itself: a swipe moves whatever can scroll under the finger (a sheet, the tab bar, a card picker) along the
   way the finger went, with a little glide after. Only while turned: otherwise the browser scrolls as usual. */
const ROT = { t: null, raf: 0 };
const turnedNow = () => Math.min(screen.width, screen.height) < 700 && (screen.width > screen.height) !== (innerWidth > innerHeight);
function turnedCheck() { document.documentElement.classList.toggle('rot', turnedNow()); }
function scrollerAt(el, axis) {
  for (; el && el !== document.documentElement; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (axis === 'y' ? /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1 : /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) return el;
  }
  return null;
}
function turnedScroll() {
  addEventListener('touchstart', e => {
    cancelAnimationFrame(ROT.raf); if (!document.documentElement.classList.contains('rot') || e.touches.length !== 1) { ROT.t = null; return; }
    const t = e.touches[0]; ROT.t = { x: t.clientX, y: t.clientY, axis: null, el: null, v: 0, last: performance.now(), target: e.target };
  }, { passive: true });
  addEventListener('touchmove', e => {
    const r = ROT.t; if (!r) return;
    const t = e.touches[0], dx = t.clientX - r.x, dy = t.clientY - r.y;
    if (!r.axis) { if (Math.hypot(dx, dy) < 6) return; r.axis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x'; r.el = scrollerAt(r.target, r.axis); }
    if (!r.el) return;
    if (e.cancelable) e.preventDefault();
    const d = r.axis === 'y' ? dy : dx, now = performance.now();
    if (r.axis === 'y') r.el.scrollTop -= d; else r.el.scrollLeft -= d;
    r.v = d / Math.max(8, now - r.last); r.last = now; r.x = t.clientX; r.y = t.clientY;
  }, { passive: false });
  const end = () => {
    const r = ROT.t; ROT.t = null; if (!r || !r.el || Math.abs(r.v) < .05 || REDUCED) return;
    let v = r.v * 16;
    const glide = () => { if (Math.abs(v) < .4) return; if (r.axis === 'y') r.el.scrollTop -= v; else r.el.scrollLeft -= v; v *= .93; ROT.raf = requestAnimationFrame(glide); };
    ROT.raf = requestAnimationFrame(glide);
  };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
  addEventListener('resize', turnedCheck); turnedCheck();
}

/* ---- start ---- */
function start(data) {
  if (data && data.save && data.save.v === 1) G.save = Object.assign(blankSave(), data.save);
  const q = new URLSearchParams(location.search);
  if (q.get('sound') === '0') G.save.mute = true; else if (q.get('sound') === '1') G.save.mute = false;   // the game passes its own sound setting
  SND.muted = !!G.save.mute; setMute(SND.muted);
  $('brandSub').textContent = CFG.api ? `${CFG.gameName} · ${SETS[SET].short}` : 'Test page · test coins';
  $('bBack').hidden = !EMBED && !CFG.home;
  renderSets(); layout(); drawRoom($('bg'), L.W, L.H); fxResize(); packInit(); bindInput(); turnedScroll();
  MO.hooks.add(revealTick); MO.hooks.add(inspectTick);
  $('prog').textContent = `0/${CARDS.length}`;
  requestAnimationFrame(loop);
  // the card and pack lettering is drawn into canvases, so wait (briefly) for the fonts first
  const fonts = Promise.all([document.fonts.load('10px "Jersey 10"'), document.fonts.load('6px "Pixelify Sans"'), document.fonts.load('500 6px "Pixelify Sans"'), document.fonts.load('6px "Inspirapixel Digits"', '0123456789')]);
  const loaded = Bank.load().then(st => {
    applyState(st);
    if (st.welcome) setTimeout(() => note(`Welcome! Here are ${st.welcome} coins to start your collection.`, 5000), 900);
    else if (st.caught && st.caught.length) setTimeout(() => note(`+${st.caught.reduce((n, a) => n + a.coins, 0)} coins for what you’ve already done in ${CFG.gameName}. See Achievements.`, 5000), 900);
  }).catch(e => { G.guest = false; note(e.message, 6000); });
  let begun = false;
  const begin = () => {
    if (begun) return; begun = true; relayout(); newPack();
    const h = location.hash; if (h === '#library') showTab('library'); else if (h === '#achievements' || h === '#ach') showTab('ach');
    else if (h === '#shop') showTab('shop'); else if (h === '#trades') showTab('trades');
  };
  Promise.race([Promise.all([fonts, loaded]), new Promise(r => setTimeout(r, 2500))]).then(begin, begin);
  fonts.then(() => { if (!begun) return; for (const k in FRONTS) delete FRONTS[k]; for (const k in MISS) delete MISS[k]; BACK = null; PACK_IMG = null; BACK_BC = null; PACK_BC = null; for (const k in GRAND_IMG) delete GRAND_IMG[k]; }).catch(() => {});
  if (EMBED) try { parent.postMessage({ tc: 'ready' }, location.origin); } catch (e) {}
}
window.__cards = { G, L, PK, newPack, autoTear, advance, showTab, inspectOpen, refresh, rollPack, CARDS, CARD, RAR, SETS, SELL, GILD_SELL, Bank, SHOP, TR, shopRender, tradesLoad, POWERUPS, art: { cardFront, cardBack, cardMissing, packImage, artScale, sprCanvas, subject, SPR_K, TIGHT } };   // for test/check.js
try { window.claude?.hot?.snapshot?.(() => ({ save: G.save })); } catch (e) {}
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
