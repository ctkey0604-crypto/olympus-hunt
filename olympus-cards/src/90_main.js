/* ============================== MAIN ======================================
   The game's state (G), the layout (L: where everything sits for this screen size), input, and start-up.
   Positions in L are offsets from the middle of the screen, which is where every card and the pack are anchored.
   ========================================================================== */
const G = {
  mode: 'boot', save: loadSave(), pull: null, cards: [], idx: 0, shown: null, trayN: 0, busy: false, fast: false,
  hover: matchMedia('(hover: hover) and (pointer: fine)').matches, ptr: null, library: false, dragCard: null, tapDown: null,
};
const L = {};
const $ = id => document.getElementById(id);

function layout() {
  const W = innerWidth, H = innerHeight, safeB = $('sbp').offsetHeight || 0;
  const topH = $('top').getBoundingClientRect().bottom + 10;
  const trayH = Math.max(58, Math.min(H * .13, 116)), band = trayH + 26 + safeB;
  // a short, wide screen (a phone on its side) puts the words beside the card instead of under it
  const side = W > H * 1.4 && H < 620, mainH = H - topH - band, capH = side ? 0 : 92;
  const ch = Math.max(150, Math.min(mainH - capH - 8, W * (side ? .4 : .72) * 1.4, 480)), cw = Math.round(ch / 1.4);
  const showCy = topH + (mainH - capH) / 2 + (side ? 0 : 4), showX = side ? -Math.round(Math.min(W * .2, cw * .8)) : 0;
  const ph = Math.max(180, Math.min((H - topH - 120) * .9, W * .7 * 1.5, 560)), pw = Math.round(ph / 1.5);
  const packCy = topH + (H - topH - 104) / 2;
  Object.assign(L, { W, H, cw, pw, ph, topH, side, showX, packY: packCy - H / 2, showY: showCy - H / 2, inPack: pw * .84 / cw,
    capY: side ? showCy - 44 : showCy + ch / 2 + 12, capX: side ? W / 2 + showX + cw / 2 + 28 : 0, packHintY: packCy + ph / 2 + 16, ts: trayH / (cw * 1.4) });
  const tw = trayH / 1.4, step = Math.min(tw * 1.2, (W - 32) / 5), ty = H - band / 2 - safeB / 2 - H / 2;
  L.tray = [0, 1, 2, 3, 4].map(j => ({ x: (j - 2) * step, y: ty }));
  // after a pack: the five in a gentle fan, the words under them, then the buttons
  const room = H - topH - 16 - safeB, ss = Math.max(.3, Math.min(((W - 24) / 4.9) / (cw * .86), (room - 150) / (cw * 1.4), .72));
  const sw = cw * ss, sh = sw * 1.4, gap = Math.min(sw * .86, (W - 24 - sw) / 4), top0 = topH + Math.max(8, (room - sh - 150) / 2);
  L.ss = ss;
  L.spread = [0, 1, 2, 3, 4].map(i => ({ x: (i - 2) * gap, y: top0 + sh / 2 + (i - 2) ** 2 * sw * .035 - H / 2, r: (i - 2) * 3.5 }));
  L.sumCapY = top0 + sh + sw * .14 + 18; L.actsY = L.sumCapY + 70;
  const br = $('bLibrary').getBoundingClientRect();
  L.libraryPt = { x: br.left + br.width / 2 - W / 2, y: br.top + br.height / 2 - H / 2 };
  const root = document.documentElement.style; root.setProperty('--cw', cw + 'px'); root.setProperty('--pw', pw + 'px');
  $('acts').style.top = L.actsY + 'px';
  $('skip').style.top = topH + 'px';
  $('bOpen').style.top = L.packHintY + 30 + 'px';
}
// put everything where the new layout says, at once (after a resize or a turn of the phone)
function relayout() {
  layout(); drawRoom($('bg'), L.W, L.H); fxResize();
  if (G.mode === 'pack' || G.mode === 'tearing') { PK.body.jump({ y: L.packY }); PK.sh.jump({ y: L.packY + L.ph * .52 }); }
  for (const [i, k] of G.cards.entries()) {
    if (k.state === 'stack') k.body.jump({ x: L.showX + (i - 2) * 1.5, y: L.showY + (i - 2) * -1.5, s: .94 });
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
  setHint();
};
function setHint() {
  const h = $('hint'), tap = G.hover ? 'Click' : 'Tap', first = G.save.packs <= 2;
  let t = '', y = L.packHintY;
  if (G.mode === 'pack') t = `${tap} the pack to open it, or <b>drag across it</b> to tear it yourself`;
  else if (G.mode === 'reveal' && !G.fast) {
    if (!G.shown && !G.busy && G.idx === 0) { t = `${tap} to turn over the first card`; y = L.side ? L.capY + 30 : L.capY; }
    else if (G.shown && first && !G.busy) { t = `${tap} or swipe for the next card`; y = L.capY + 60; }
  }
  const beside = L.side && G.mode === 'reveal';
  h.style.left = beside ? L.capX + 'px' : ''; h.style.textAlign = beside ? 'left' : '';
  h.innerHTML = t; h.style.top = y + 'px'; h.style.opacity = t ? '1' : '0';
}
function hintPulse() { $('hint').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)', color: '#f0e4cc' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }); }
function bumpProg(n = ownedCount(G.save)) {
  const p = $('prog'); p.textContent = `${n}/${CARDS.length}`;
  p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump');
}

function newPack() {
  const force = { '#mythic': 'M', '#epic': 'E' }[location.hash] || null;
  G.pull = rollPack(Math.random, force);
  G.pull.forEach(p => { p.isNew = !G.save.own[p.id]; });
  G.seen = ownedCount(G.save);            // what the library counter shows until each new card turns over
  G.fast = false; G.shown = null; G.idx = 0;
  packNew(G.pull); G.setMode('pack');
}
// the tear is done: the cards are yours now, even if you leave before turning them over
G.opened = () => {
  const s = G.save, t = Date.now();
  for (const p of G.pull) {
    const o = s.own[p.id] || (s.own[p.id] = { n: 0, f: 0, t });
    o.n++; if (p.foil) o.f++;
    if (!s.best || RAR[CARD[p.id].r].rank > RAR[CARD[s.best].r].rank) s.best = p.id;
  }
  s.packs++; storeSave(s); hideCap(); setHint();
};
function again() {
  if (G.mode !== 'summary') return;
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
    else if (G.mode === 'summary') { const el = e.target.closest('.card'), k = el && G.cards.find(q => q.el === el); if (k) inspectOpen(k.p.id, k.p.foil); }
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
  $('bLibrary').onclick = $('bLibrary2').onclick = () => { sndInit(); libraryOpen(); };
  $('bClose').onclick = libraryClose;
  $('bReset').onclick = e => libraryReset(e.currentTarget);
  $('bSound').onclick = () => { sndInit(); setMute(!G.save.mute); };
  $('skip').onclick = () => { if (G.mode !== 'reveal') return; G.fast = true; G.setMode('reveal'); advance(); };
  $('grid').onclick = e => { const b = e.target.closest('.slot'); if (!b || b.classList.contains('miss')) return; const o = G.save.own[b.dataset.id]; inspectOpen(b.dataset.id, o.f > 0); };
  $('insClose').onclick = inspectClose;
  $('inspect').addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    if (e.target.closest('.card')) { INS.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; $('inspect').setPointerCapture(e.pointerId); }
    else inspectClose();
  });
  addEventListener('keydown', e => {
    sndInit();
    if (e.key === 'Escape') { if (INS.k) inspectClose(); else if (G.library) libraryClose(); return; }
    if (INS.k || G.library || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'l') return libraryOpen();
    if (k === 'm') return setMute(!G.save.mute);
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
      const a = document.activeElement; if (a && a.tagName === 'BUTTON' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      if (G.mode === 'pack') autoTear(.75); else if (G.mode === 'reveal') advance(); else if (G.mode === 'summary') again();
    }
  });
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(relayout, 80); });
}

/* ---- start ---- */
function start(data) {
  if (data && data.save && data.save.v === 1) G.save = Object.assign(blankSave(), data.save);
  SND.muted = !!G.save.mute; setMute(SND.muted);
  document.documentElement.style.setProperty('--sparkimg', `url(${sparkTile()})`);
  layout(); drawRoom($('bg'), L.W, L.H); fxResize(); packInit(); bindInput();
  MO.hooks.add(revealTick); MO.hooks.add(inspectTick);
  $('prog').textContent = `${ownedCount(G.save)}/${CARDS.length}`;
  requestAnimationFrame(loop);
  // the card and pack lettering is drawn into canvases, so wait (briefly) for the fonts first
  const fonts = Promise.all([document.fonts.load('10px "Jersey 10"'), document.fonts.load('6px "Pixelify Sans"'), document.fonts.load('500 6px "Pixelify Sans"'), document.fonts.load('6px "Inspirapixel Digits"', '0123456789')]);
  let begun = false;
  const begin = () => { if (begun) return; begun = true; relayout(); newPack(); };
  Promise.race([fonts, new Promise(r => setTimeout(r, 2500))]).then(begin, begin);
  fonts.then(() => { if (!begun) return; for (const k in FRONTS) delete FRONTS[k]; for (const k in MISS) delete MISS[k]; BACK = null; PACK_IMG = null; }).catch(() => {});
}
window.__cards = { G, L, PK, newPack, autoTear, advance, libraryOpen, inspectOpen, rollPack, CARDS, RAR, art: { cardFront, cardBack, cardMissing, packImage } };   // for test/check.js
try { window.claude?.hot?.snapshot?.(() => ({ save: G.save })); } catch (e) {}
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
