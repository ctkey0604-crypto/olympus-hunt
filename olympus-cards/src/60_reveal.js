/* ============================== THE REVEAL ================================
   Five cards come out of the pack face down, commons on top and the best card at the bottom. Each tap (or swipe)
   sends the card you're looking at down to the tray and turns the next one over. Before the last card turns it builds
   up (TELL_LV): it lifts, trembles, glows and the hum climbs, the same for any card, its size only a hint. Once turned,
   an Epic flashes; a Mythic darkens the room and freezes time for a beat; a Divine does that and lets the stars out.
   ========================================================================== */
// The tell (13 Dec 2026, Connor: "don't spoil the rarity too much with the effects before you flip"). Only the last card
// builds up, every pack, in the same warm light whatever it is. How big the build-up is (level 1-3) leans on its rarity but
// is rolled (TELL_ODDS), so a big one is a hope, not a promise. The cards before it turn without warning, so a gilded one
// is a surprise. Everything that says what a card is (its colours, the flash, the sounds) happens once it has turned.
const TELL_LV = [null,
  { t: .8, dim: .4, gather: 22, shake: 1, snd: 'R', aura: .55 },
  { t: 1.15, dim: .65, gather: 45, shake: 1.6, snd: 'E', aura: .8 },
  { t: 1.6, dim: .85, gather: 80, shake: 2.4, snd: 'M', aura: .95 }];
const TELL_ODDS = { R: [.5, .35, .15], E: [.3, .45, .25], M: [.2, .4, .4], D: [.15, .4, .45] };
const TELL_COLS = ['#fff2d8', '#ffe9a8', '#ffffff', '#f0e4cc'], TELL_GLOW = '#fff2d8';
function tellLevel(pull) {
  const w = TELL_ODDS[CARD[pull[pull.length - 1].id].r] || [1, 0, 0]; let x = Math.random();
  for (let i = 0; i < 3; i++) if ((x -= w[i]) < 0) return i + 1;
  return 1;
}
const GOLD = ['#ffd463', '#fff2b8', '#e6b844', '#ffffff', '#c9a032'];
// once turned, a gilded card lands at least like an Epic, in gold
const tellOf = k => k.p.gild && RAR[k.c.r].rank < 3 ? 'E' : k.c.r;
const BURST = {
  R: { n: 36, cols: ['#9fd0ff', '#f2f6fa', '#5b9bd5'], speed: 340 },
  E: { n: 70, cols: ['#ffcf4a', '#fff2b8', '#e6b844', '#ffffff'], speed: 460 },
  M: { n: 150, cols: ['#ffffff', '#fff0b0', '#ffd6e0', '#c8f0ff', '#d8ffd0'], speed: 620 },
  D: { n: 220, cols: ['#ffffff', '#c8b8ff', '#8ae0ff', '#ffd88a', '#ff9ae0', '#9af0b0'], speed: 760 },
};

// solo: a card shown front-on only (the library's close-up), with no back to turn
function cardEl(p, solo) {
  const c = CARD[p.id], el = document.createElement('div');
  el.className = solo ? 'card solo' : 'card'; el.dataset.r = c.r;
  if (RAR[c.r].holo) el.dataset.h = c.r === 'D' ? 'divine' : isFull(c) ? 'full' : RAR[c.r].holo;
  if (p.foil) el.dataset.foil = '';
  if (p.gild) el.dataset.gild = '';
  el.style.setProperty('--glow', p.gild && RAR[c.r].rank < 3 ? '#ffd463' : RAR[c.r].glow);
  el.innerHTML = (solo ? '' : '<div class="aura"></div><div class="face back"></div>') + '<div class="face front"><div class="holo"></div><div class="glare"></div></div>'
    + `<div class="face tagw" style="overflow:visible;box-shadow:none;transform:${solo ? '' : 'rotateY(180deg) '}translateZ(1px)"><b class="tag">New</b></div>`;
  if (!solo) el.querySelector('.back').prepend(copyCv(cardBack(gameOf(c.set))));
  el.querySelector('.front').prepend(copyCv(cardFront(p.id, p.foil, p.gild)));
  return el;
}
function copyCv(src) { const c = mkCanvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; }

// the cards come up out of the torn pack, then the pack drops away
function spill() {
  const stage = document.getElementById('stage');
  G.cards = G.pull.map((p, i) => {
    const el = cardEl(p); el.style.zIndex = String(1 + G.pull.length - i); stage.appendChild(el);   // the first to turn sits on top
    return { p, c: CARD[p.id], el, body: new Body(el, { x: 0, y: L.packY + L.ph * .08, s: L.inPack, r: 0 }, el.querySelectorAll('.face')), state: 'stack' };
  });
  PK.el.style.zIndex = '20';
  SFX.slide();
  G.cards.forEach((k, i) => setTimeout(() => k.body.to({ y: L.packY - L.ph * .36 - i * 3, r: (Math.random() - .5) * 3 }, 'snap'), i * 45));
  const out = REDUCED ? 80 : 430;
  setTimeout(() => { packAway(); SFX.whoosh(.18, .3, 400, 1600); }, out);
  setTimeout(() => {                    // the pack has fallen clear: the cards come forward to be turned
    PK.el.style.zIndex = '5';
    G.cards.forEach((k, i) => {
      k.el.style.zIndex = String(10 + (G.cards.length - i));
      const c = (G.cards.length - 1) / 2;
      setTimeout(() => k.body.to({ x: L.showX + (i - c) * 1.5, y: L.showY + (i - c) * -1.5, s: .94, r: (Math.random() - .5) * 4 }, 'base'), i * 35);
    });
    G.idx = 0; G.shown = null; G.trayN = 0; G.busy = false;
    G.setMode('reveal');
  }, out + (REDUCED ? 40 : 190));
}

// tap, swipe, Space: put away the card being shown and turn the next one
function advance(fling) {
  if (G.mode !== 'reveal' || G.busy) return;
  if (G.shown) { toTray(G.shown, fling); G.shown = null; }
  if (G.idx < G.cards.length) reveal(G.cards[G.idx++]);
  else setTimeout(summary, 380);
}

function cardScreen(k) {           // a card's centre on screen, CSS px
  return { x: L.W / 2 + k.body.p.x.x, y: L.H / 2 + k.body.p.y.x };
}
function reveal(k) {
  G.busy = true;
  const last = k === G.cards[G.cards.length - 1], T = last ? TELL_LV[G.tellLv || 1] : null, fast = G.fast;
  const tell = T ? T.t * (fast ? .55 : 1) * (REDUCED ? .5 : 1) : 0;
  k.el.style.zIndex = '40';
  k.body.to({ x: L.showX, y: L.showY - 6, s: 1.03, r: 0 }, 'snap');
  hideCap();
  if (!tell) { setTimeout(() => turn(k), fast ? 60 : 90); return; }
  // the tell: the same warm light for every card, only its size rolled
  k.told = true; k.el.style.setProperty('--glow', TELL_GLOW);
  const stop = SFX.tell(T.snd), aura = k.el.querySelector('.aura'), sc = cardScreen(k);
  aura.animate([{ opacity: 0, transform: 'translateZ(-1px) scale(.8)' }, { opacity: T.aura, transform: 'translateZ(-1px) scale(1.12)' }], { duration: tell * 1000, easing: 'ease-in', fill: 'forwards' });
  document.getElementById('dim').style.opacity = String(T.dim);
  gather(sc.x, sc.y, T.gather, TELL_COLS, Math.max(L.W, L.H) * .45);
  k.tremble = T.shake; k.trembleT = 0; k.trembleDur = tell;
  if (G.tellLv === 3) vibrate(15);
  setTimeout(() => { k.tremble = 0; stop(); turn(k); }, tell * 1000);
}
function turn(k) {
  SFX.flip();
  k.body.to({ f: 180, s: 1, y: L.showY }, 'flip');
  k.body.onFlip(90, () => landed(k));
}
function landed(k) {
  const r = k.c.r, gild = !!k.p.gild, rank = RAR[tellOf(k)].rank, sc = cardScreen(k), aura = k.el.querySelector('.aura');
  aura.getAnimations().forEach(a => a.cancel()); aura.style.opacity = '0';
  SFX.reveal(r);
  if (BURST[r]) burst(sc.x, sc.y, BURST[r].n, { cols: BURST[r].cols, speed: BURST[r].speed, grav: 140, drag: 2.2, life: 1.1, size: [1, 2], add: true });
  if (gild) {                // gilded: a shower of gold, whatever the card
    setTimeout(SFX.gild, 140);
    setTimeout(() => burst(sc.x, sc.y, 110, { cols: GOLD, speed: 700, grav: 220, drag: 1.8, life: 1.5, size: [1, 3], add: true }), 90);
    if (RAR[r].rank < 3) { hitStop(.09); shake(7); flash(.4); vibrate([30, 40, 60]); }
  }
  if (r === 'D') {           // Divine: time stops, the room goes white, and the stars come out
    hitStop(.26); shake(18); flash(.95); vibrate([40, 40, 40, 40, 140]);
    setTimeout(() => burst(sc.x, sc.y, 120, { cols: BURST.D.cols, speed: 1150, grav: 0, drag: 2.6, life: 1.1, add: true }), 160);
    setTimeout(() => burst(sc.x, sc.y, 90, { cols: ['#ffffff', '#c8b8ff', '#ffe9a8'], speed: 420, grav: -30, drag: 1, life: 2.4, size: [1, 2], add: true }), 600);
  } else if (r === 'M') { hitStop(.16); shake(14); flash(.75); vibrate([40, 50, 80]); setTimeout(() => burst(sc.x, sc.y, 60, { cols: BURST.M.cols, speed: 900, grav: 0, drag: 3, life: .8, add: true }), 160); }
  else if (r === 'E') { hitStop(.07); shake(7); flash(.35); vibrate(30); }
  else if (r === 'R') shake(2.5);
  if (r === 'D') setTimeout(() => note(`A Divine card! About 1 pack in ${Math.round(1 / rarOdds('D'))} has one.`, 4200), 900);
  else if (gild) setTimeout(() => note(`Gilded! Only about 1 card in ${Math.round(1 / GILD)} comes out gilded. This is No. ${k.p.gild}.`, 4200), 900);
  if (r === 'D' || r === 'M') document.getElementById('dim').style.opacity = '1';      // once turned: the room goes dark for the biggest
  if (k.told || r === 'D' || r === 'M') setTimeout(() => { document.getElementById('dim').style.opacity = '0'; }, r === 'D' ? 1500 : r === 'M' ? 900 : 300);   // only the card that dimmed the room lifts it
  k.body.push({ s: rank >= 2 ? .9 : .3 });
  k.state = 'shown'; G.shown = k;
  showCap(k);
  if (k.p.isNew) setTimeout(() => { k.el.querySelector('.tag').classList.add('on'); SFX.stamp(); G.seen++; bumpProg(G.seen); }, rank >= 3 ? 520 : 260);
  else setTimeout(SFX.dup, 200);
  setTimeout(() => {
    G.busy = false; setHint();
    if (G.fast) setTimeout(() => advance(), rank >= 3 ? 700 : 260);
  }, G.fast ? 120 : rank >= 3 ? 600 : 220);
}

function toTray(k, fling) {
  const j = G.trayN++, slot = L.tray[j];
  k.state = 'tray'; k.el.style.zIndex = String(10 + j);
  k.body.to({ x: slot.x, y: slot.y, s: L.ts, r: 0, rx: 0, ry: 0 }, 'base');
  if (fling) k.body.push({ x: fling.x * .6, y: fling.y * .6, r: fling.x * .05 });
  k.el.style.setProperty('--go', 0); k.el.style.setProperty('--hyp', 0);
  SFX.whoosh(.14, .2, 700, 2200); setTimeout(SFX.thud, 230);
  hideCap();
}

// the five cards rise into a fan, with buttons for another pack and the library
function summary() {
  if (G.mode !== 'reveal') return;
  G.fast = false; G.setMode('summary');
  G.cards.forEach((k, i) => {
    const s = L.spread[i]; k.state = 'spread'; k.el.style.zIndex = String(10 + i);
    setTimeout(() => k.body.to({ x: s.x, y: s.y, s: L.ss, r: s.r }, 'base'), i * 50);
  });
  const score = k => RAR[k.c.r].rank + (k.p.gild ? 4.5 : 0);         // a gilded card beats a Mythic, a Divine beats both
  const best = G.cards.reduce((a, k) => score(k) > score(a) ? k : a, G.cards[G.cards.length - 1]), news = G.cards.filter(k => k.p.isNew).length;
  setTimeout(() => {
    showCap(null, `Best pull: ${best.p.gild ? 'Gilded ' : ''}${best.c.name}`, `${RAR[best.c.r].name}${best.p.gild ? ` · No. ${best.p.gild}` : best.p.foil ? ' · Foil' : ''} · ${news ? `${news} new for your library` : 'nothing new this time'}`, L.sumCapY);
  }, 300);
  SFX.whoosh(.12, .35, 300, 1400);
}
// the cards fly up into the library, and a new pack drops in
function collect(then) {
  hideCap();
  const n = G.cards.length;
  G.cards.forEach((k, i) => setTimeout(() => {
    k.body.to({ x: L.libraryPt.x, y: L.libraryPt.y, s: .08, r: 25, o: .2 }, 'soft');
    SFX.whoosh(.06, .18, 900, 2600);
  }, i * 60));
  setTimeout(() => { G.cards.forEach(k => k.body.kill()); G.cards = []; bumpProg(); then && then(); }, n * 60 + 420);
}

/* ---- the shown card leans towards the pointer, and its foil moves with it ---- */
function tilt(k, nx, ny, hyp, foil = true) {
  k.body.to({ ry: nx * 22, rx: -ny * 18 }, 'soft');
  if (!foil) return;
  k.el.style.setProperty('--mx', (.5 + nx * .9).toFixed(3)); k.el.style.setProperty('--my', (.5 + ny * .9).toFixed(3));
  k.el.style.setProperty('--hyp', hyp.toFixed(3)); k.el.style.setProperty('--go', (.18 + hyp * .5).toFixed(3));
}
function revealTick(dt, raw) {
  for (const k of G.cards) {
    if (k.tremble) { k.trembleT += raw; const a = k.tremble * Math.min(1, k.trembleT / k.trembleDur); k.body.p.r.x = (Math.random() - .5) * a * 2; k.body.p.y.x += (Math.random() - .5) * a; }
  }
  const k = G.shown; if (!k || G.dragCard) return;
  if (G.hover && G.ptr) {
    const sc = cardScreen(k), w = L.cw, nx = Math.max(-1, Math.min(1, (G.ptr.x - sc.x) / w)), ny = Math.max(-1, Math.min(1, (G.ptr.y - sc.y) / (w * 1.4)));
    tilt(k, nx * .6, ny * .6, Math.min(1, Math.hypot(nx, ny)));
  } else if (!REDUCED) {           // on a phone, a slow sway shows off the foil
    G.sway = (G.sway || 0) + raw;
    G.fr = (G.fr || 0) + 1;
    tilt(k, Math.sin(G.sway * 1.1) * .35, Math.sin(G.sway * .7) * .25, .45 + Math.sin(G.sway * 1.3) * .3, !LITE || G.fr % 3 === 0);
  }
}

/* ---- dragging the shown card: throw it away to see the next ---- */
function cardDown(e) {
  const k = G.shown; if (!k || G.busy) return false;
  const sc = cardScreen(k), w = L.cw * k.body.p.s.x, h = w * 1.4;
  if (Math.abs(e.clientX - sc.x) > w / 2 + 10 || Math.abs(e.clientY - sc.y) > h / 2 + 10) return false;
  G.dragCard = { id: e.pointerId, k, ox: e.clientX - k.body.p.x.x, oy: e.clientY - k.body.p.y.x, x0: e.clientX, y0: e.clientY, vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, lt: performance.now() };
  return true;
}
function cardMove(e) {
  const d = G.dragCard; if (!d || e.pointerId !== d.id) return;
  const t = performance.now(), dtm = Math.max(1, t - d.lt);
  d.vx = d.vx * .6 + (e.clientX - d.lx) / dtm * 1000 * .4; d.vy = d.vy * .6 + (e.clientY - d.ly) / dtm * 1000 * .4;
  d.lx = e.clientX; d.ly = e.clientY; d.lt = t;
  d.k.body.to({ x: e.clientX - d.ox, y: e.clientY - d.oy, r: Math.max(-20, Math.min(20, d.vx * .02)) }, 'drag');
  const nx = (e.clientX - d.x0) / L.cw; tilt(d.k, Math.max(-1, Math.min(1, nx)) * .5, 0, Math.min(1, Math.abs(nx)));
}
function cardUp(e) {
  const d = G.dragCard; if (!d || e.pointerId !== d.id) return false;
  G.dragCard = null;
  const dist = Math.hypot(e.clientX - d.x0, e.clientY - d.y0), speed = Math.hypot(d.vx, d.vy);
  if (dist < 8 || dist > L.cw * .3 || speed > 650) { advance(dist < 8 ? null : { x: d.vx, y: d.vy }); return true; }
  d.k.body.to({ x: L.showX, y: L.showY, r: 0 }, 'wobble');
  return true;
}

/* ---- the words under the card ---- */
function showCap(k, title, sub, y) {
  const cap = document.getElementById('cap'), b = cap.querySelector('b'), s = cap.querySelector('span');
  if (k) {
    const own = G.own[k.p.id], m = RAR[k.c.r];
    title = k.c.name;
    sub = `${m.name}${k.p.gild ? ` · Gilded No. ${k.p.gild}` : k.p.foil ? ' · Foil' : ''} · ${k.p.isNew ? 'new to your library' : `you have ${own ? own.n : 1}`}`;
    b.style.color = k.p.gild ? '#ffe08a' : m.rank >= 2 ? m.glow : 'var(--bone)';
    y = L.capY;
  } else b.style.color = 'var(--bone)';
  const beside = k && L.side;                  // a phone on its side: the words sit to the right of the card
  cap.style.left = beside ? L.capX + 'px' : '0'; cap.style.textAlign = beside ? 'left' : 'center';
  b.textContent = title; s.textContent = sub; cap.style.top = y + 'px';
  cap.style.opacity = '1';
}
function hideCap() { document.getElementById('cap').style.opacity = '0'; }
