'use strict';
/* ============================================================================
   MAIN — game loop, the camera, drawing the town, taps/drags and keys.
   ========================================================================== */
const canvas = $('#map'), ctx = canvas.getContext('2d');
let HOVER = -1, lastFrame = 0, simAcc = 0, uiAcc = 0, saveAcc = 0, hiddenAt = 0, running = false;
let lastInput = Date.now() + CLOCK_OFF, idleFrom = null;   // the idle rule: see frame()
function noteInput() {
  lastInput = nowMs();
  if (idleFrom && running) {   // back after being idle: say what happened while the game ran at the away rate
    const min = Math.round((lastInput - idleFrom.at) / 60000), d = S.cash - idleFrom.cash;
    if (min >= 1) toast(`You were idle for ${min} min: the game ran at ${Math.round(OFFLINE_RATE * 100)}% speed (${d >= 0 ? '+' : ''}${money(d, false)})`, 'good', 5000);
  }
  idleFrom = null; AWAY_RATE = 1; RENT_RATE = 1;
}
for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, noteInput, { passive: true, capture: true });
const CAM = { z: 1, x: TX, y: TY, s: 2, tx: null, ty: null, vw: MAP_W, vh: MAP_H, set: false };
const popAcc = {};
const isPhone = () => (VIEW.W <= 900 && VIEW.H > VIEW.W) || (VIEW.W > VIEW.H && VIEW.H <= 540);   // upright phone, or a phone on its side
const isFlat = () => VIEW.W > VIEW.H && VIEW.H <= 540;

/* ---------- camera ---------- */
function clampCam() {
  CAM.x = CAM.vw >= WORLD_W ? (WORLD_W - CAM.vw) / 2 : clamp(CAM.x, 0, WORLD_W - CAM.vw);
  CAM.y = CAM.vh >= WORLD_H ? (WORLD_H - CAM.vh) / 2 : clamp(CAM.y, 0, WORLD_H - CAM.vh);
}
function centerOn(wx, wy, smooth) {
  if (smooth) { CAM.tx = wx - CAM.vw / 2; CAM.ty = wy - CAM.vh / 2; }
  else { CAM.x = wx - CAM.vw / 2; CAM.y = wy - CAM.vh / 2; CAM.tx = CAM.ty = null; clampCam(); }
}
function camHome() { if (isPhone()) centerOn(TX + 240 - (isFlat() && tutActive() ? 34 : 0), TY + 146 - (tutActive() ? 14 : 0));   /* v0.54: clear of the tutorial's card */ else centerOn(TX + MAP_W / 2, TY + 136); }
function resize() {
  const wrap = $('#mapwrap'), cw = Math.max(50, wrap.clientWidth), ch = Math.max(50, wrap.clientHeight);
  let s;
  if (isFlat()) s = clamp(ch / 175, 1.5, 2.6);                                  // phone on its side: big lots, most of the town's height in view
  else if (isPhone()) s = clamp(Math.min(cw / 220, ch / 190), 1.5, 2.6);           // big enough to tap a lot with a thumb
  else { const fit = Math.min(cw / (MAP_W + 6), ch / (MAP_H + 6)); s = fit >= 1 ? Math.max(1, Math.floor(fit + .12)) : fit; }   // whole pixels look sharpest; crop a sliver rather than shrink
  const keepX = CAM.x + CAM.vw / 2, keepY = CAM.y + CAM.vh / 2;
  if (isPhone()) { const least = Math.max(1, cw / WORLD_W, ch / WORLD_H); CAM.z = clamp(CAM.z, least / s, Math.max(1, 4 / s)); s *= CAM.z; }   // v0.54: as far as two fingers have zoomed it
  CAM.s = Math.max(.5, s);
  CAM.vw = Math.ceil(cw / CAM.s); CAM.vh = Math.ceil(ch / CAM.s);
  canvas.width = CAM.vw; canvas.height = CAM.vh;
  canvas.style.width = CAM.vw * CAM.s + 'px'; canvas.style.height = CAM.vh * CAM.s + 'px';
  ctx.imageSmoothingEnabled = false;
  if (!CAM.set) { camHome(); CAM.set = true; } else centerOn(keepX, keepY);
  renderZoneLabels();
}
// v0.54: the map's space can change without the window changing (the news strip appearing under it): fit it again
if (window.ResizeObserver) { let was = ''; new ResizeObserver(() => { const w = $('#mapwrap'), now = w.clientWidth + 'x' + w.clientHeight; if (!running || !w.clientWidth || now === was) return; was = now; const { tx, ty } = CAM, hw = CAM.vw / 2, hh = CAM.vh / 2; resize(); if (tx != null) centerOn(tx + hw, ty + hh, true); }).observe($('#mapwrap')); }
function stepCamera(dt) {
  if (CAM.tx == null) return;
  const k = Math.min(1, dt * 9);
  CAM.x += (CAM.tx - CAM.x) * k; CAM.y += (CAM.ty - CAM.y) * k;
  const tx = CAM.tx, ty = CAM.ty; clampCam();
  const cx = CAM.vw >= WORLD_W ? CAM.x : clamp(tx, 0, WORLD_W - CAM.vw), cy = CAM.vh >= WORLD_H ? CAM.y : clamp(ty, 0, WORLD_H - CAM.vh);
  if (Math.abs(CAM.x - cx) < .5 && Math.abs(CAM.y - cy) < .5) { CAM.x = cx; CAM.y = cy; CAM.tx = CAM.ty = null; }
}
function spotXY(i) { return i >= 200 ? { x: LANDMARKS[i - 200].x, y: LM_Y } : i >= 100 ? PLOTS[i - 100] : lotXY(i); }
function hqTier() { return Math.min(5, 1 + Math.round(S.hqLv * 4 / 7)); }   // v0.14: five looks, the last from the 160-slot HQ on
function drawPlot(P, k, x, y, t) {
  const pr = S.props[k], type = PLOTS[k].t, locked = PROPS[type].lvl > S.level;
  ctx.drawImage(houseSprite(type, pr.own ? pr.reno : 1), x - 6, y - 14);
  if (pr.own) { P.r(x + PLOT - 6, y - 10, 1, 9, K); P.r(x + PLOT - 5, y - 10, 5, 4, K); P.r(x + PLOT - 5, y - 9, 4, 2, Math.sin(t * 4 + k) > 0 ? '#ebc152' : '#ffd463'); }
  else {
    const sx = x + 2, sy = y + PLOT - 12;
    P.r(sx + 4, sy + 5, 1, 7, K); P.r(sx, sy, 10, 6, K); P.r(sx + 1, sy + 1, 8, 4, locked ? '#85735d' : '#f0e4cc'); P.r(sx + 2, sy + 2, 6, 1, locked ? '#5a4c3d' : '#d9493b'); P.r(sx + 2, sy + 4, 4, 1, '#85735d');
  }
}
function offX() { return Math.round(TX - CAM.x); }
function offY() { return Math.round(TY - CAM.y); }

/* ---------- drawing ---------- */
function render(t) {
  if (BG_LEVEL !== S.level || BG_SITES !== lmSitesKey() || !BG) { drawBackground(S.level); renderZoneLabels(); }   // v0.24: and when a landmark plot opens
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0706'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(1, 0, 0, 1, offX(), offY());
  ctx.drawImage(BG, -TX, -TY);
  const P = Painter(ctx);
  for (const L of LANDMARKS) if (lmOpen(L)) drawLandmarkSite(P, L, lmStage(L.id), t);   // v0.23: north of town
  const order = []; for (let i = 0; i < LOTS; i++) order.push(i); for (let k = 0; k < PLOTS.length; k++) order.push(100 + k);
  order.sort((a, b) => spotXY(a).y - spotXY(b).y);
  let walkersDrawn = false;
  for (const i of order) {
    const { x, y } = spotXY(i);
    if (!walkersDrawn && y > ROAD_H.y) { for (const w of WALKERS) drawWalker(P, w, t); walkersDrawn = true; }
    if (i >= 100) { drawPlot(P, i - 100, x, y, t); continue; }
    const l = S.lots[i];
    if (!l) {
      if (lotUnlocked(i)) {
        for (const [dx, dy] of [[1, 1], [37, 1], [1, 35], [37, 35]]) { P.r(x + dx, y + dy, 2, 4, K); P.p(x + dx, y + dy, '#8a5a34'); }
        if (HOVER === i || (UI.sel && UI.sel.i === i)) { ctx.fillStyle = 'rgba(235,193,82,.16)'; ctx.fillRect(x, y, LOT, LOT); P.r(x + 18, y + 13, 4, 14, '#ebc152'); P.r(x + 13, y + 18, 14, 4, '#ebc152'); }
      }
      continue;
    }
    const type = l.b, tier = type === 'hq' ? hqTier() : l.lv;
    ctx.drawImage(buildingSprite(type, tier), x - SPR_OX, y - SPR_OY);
    if (BUILD[type].anim) BUILD[type].anim(Painter(ctx, x, y), (l.running || type === 'hq' ? t : 0.35) + i * .37);
    if (tier >= 2) decorAnim(Painter(ctx, x, y), type, tier, t + i * .37);
    if (UI.tear && type !== 'hq') {   // v0.36: what a tap would tear down
      if (HOVER === i) { ctx.fillStyle = 'rgba(217,73,59,.28)'; ctx.fillRect(x, y, LOT, LOT); }
      const c = '#d9493b', x0 = x - 1, y0 = y - 1, x1 = x + LOT, y1 = y + LOT;
      for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { P.r(sx > 0 ? cx : cx - 5, cy, 6, 2, c); P.r(sx > 0 ? cx : cx - 1, sy > 0 ? cy : cy - 5, 2, 6, c); }
    }
    if (type !== 'hq') {
      for (let k = 0; k < l.lv; k++) { P.r(x + 1 + k * 4, y + LOT - 4, 4, 4, K); P.r(x + 2 + k * 4, y + LOT - 3, 2, 2, '#ebc152'); }
      if (l.stall) { const bx = x + LOT - 11, by = y - 8 + Math.round(Math.sin(t * 4)); P.r(bx, by, 9, 10, K); P.r(bx + 1, by + 1, 7, 8, '#f0e4cc'); P.r(bx + 4, by + 2, 1, 4, '#d9493b'); P.p(bx + 4, by + 7, '#d9493b'); }
      const sm = BUILD[type].smoke;
      if (sm && l.running) { l._sm = (l._sm || 0) - 1 / 60; if (l._sm <= 0) { l._sm = .45 / Math.sqrt(l.lv); for (const [sx, sy] of sm) emitSmoke(x + sx, y + sy, type === 'steel' || type === 'iron'); } }
    }
  }
  if (!walkersDrawn) for (const w of WALKERS) drawWalker(P, w, t);
  drawParticles(P);
  for (const p of POPS) { const { x, y } = lotXY(p.i); ctx.globalAlpha = Math.min(1, 2.2 - p.age * 2); ctx.drawImage(iconCanvas(p.icon), x + 11, y - 6 - p.age * 14); ctx.globalAlpha = 1; }
  const sel = UI.sel ? UI.sel.i : -1;
  for (const i of [sel, HOVER]) {
    if (i < 0) continue;
    const { x, y } = spotXY(i), sz = i >= 200 ? LM_W : i >= 100 ? PLOT : LOT, sh = i >= 200 ? LM_H : sz, c = i === sel ? '#ffd463' : 'rgba(255,212,99,.6)', o = i === sel ? Math.round(Math.sin(t * 6)) : 0;
    const x0 = x - 2 - o, y0 = y - 2 - o, x1 = x + sz + 1 + o, y1 = y + sh + 1 + o;
    for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { P.r(sx > 0 ? cx : cx - 4, cy, 5, 1, c); P.r(cx, sy > 0 ? cy : cy - 4, 1, 5, c); }
  }
  if (TUTLOT >= 0) {   // tutorial: a flashing lot and a bouncing arrow
    const { x, y } = lotXY(TUTLOT), l = S.lots[TUTLOT];
    if (!l) { ctx.fillStyle = `rgba(255,212,99,${.12 + .16 * (Math.sin(t * 6) + 1) / 2})`; ctx.fillRect(x, y, LOT, LOT); }
    drawCoachArrow(P, x + LOT / 2, l ? y - 22 : y - 3, t);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const ov = $('#overlay'), tr = `translate(${offX() * CAM.s}px,${offY() * CAM.s}px)`;
  if (ov.style.transform !== tr) { ov.style.transform = tr; signsFit(); }
  // which area is in the middle of the view (for the jump buttons)
  const mid = CAM.x + CAM.vw / 2 - TX, midY = CAM.y + CAM.vh / 2 - TY, b = midY > HILL.y + 20 ? 3 : mid < 165 ? 0 : mid < 318 ? 1 : 2;
  for (const btn of document.querySelectorAll('.dist button')) btn.classList.toggle('on', +btn.dataset.b === b);
  setMusicArea(ZONE_LEVEL[b] <= S.level ? b : 1);   // locked areas keep the Main Street tune
}
function renderZoneLabels() {
  if (!S) return;
  let html = '';
  for (let b = 0; b < ZONE_LEVEL.length; b++) {
    if (ZONE_LEVEL[b] <= S.level) continue;
    const L = ZONE_LEVEL[b];
    for (const [x, y] of zoneLabelSpots(b))
      html += `<div class="zlabel" style="left:${x * CAM.s}px;top:${y * CAM.s}px">${ZONE_NAME[b].toUpperCase()}<small>Opens at Level ${L} · ${money(LEVELS[L].nw, false)}</small></div>`;
  }
  $('#overlay').querySelectorAll('.zlabel').forEach(e => e.remove());
  $('#overlay').insertAdjacentHTML('beforeend', html); signsFit();
}
// v0.54: a sign half off the map's edge read as a bug on a phone ("T ROW, el 2"): it shows once nearly all of it is in view
function signsFit() {
  if (!isPhone()) return; const w = CAM.vw * CAM.s, h = CAM.vh * CAM.s, ox = offX() * CAM.s, oy = offY() * CAM.s, tool = isFlat() ? 62 : 58, foot = isFlat() ? 24 : 4;   // (the hammer's corner, and the news strip along the bottom)
  for (const e of document.querySelectorAll('#overlay .zlabel')) {
    const x = parseFloat(e.style.left) + ox, y = parseFloat(e.style.top) + oy, half = (e._w || (e._w = e.offsetWidth)) / 2, up = (e._h || (e._h = e.offsetHeight)) / 2;
    e.classList.toggle('off', x - half < -10 || x + half > w + 10 || (y + up > h - foot - tool && (y + up > h - foot || x + half > w - tool)));
  }
}
function floatText(i, text) {
  const { x, y } = lotXY(i), el = document.createElement('div');
  el.className = 'pop'; el.textContent = text; el.style.left = (x + LOT / 2) * CAM.s + 'px'; el.style.top = (y - 4) * CAM.s + 'px';
  $('#overlay').appendChild(el); setTimeout(() => el.remove(), 1150);
}
function renderGoalPill() {
  const g = curGoal(mainCo()), el = $('#goalPill'), P = goalProgress(g), h = S === mainCo() ? hintTxt(saveHint()) : '';   // v0.31: level goals say how far you've got, and what you're saving for
  const txt = g ? (P && P.have < P.need ? `<b>Goal:</b> ${g.lv ? `Open ${LEVELS[g.lv].name}` : 'Grow your company'}: ${moneyS(P.have)} of ${moneyS(P.need)}` : `<b>Goal:</b> ${esc(noKeys(g.text))}`) : '<b>All goals done!</b>';
  const key = txt + '|' + h;
  if (el.dataset.g !== key) { el.innerHTML = `${iconImg('trophy', 27)}<div class="gp"><span>${txt}</span>${h ? `<small class="ghint">${esc(h)}</small>` : ''}</div>`; el.dataset.g = key; }
  el.hidden = (!!UI.sheet && isPhone()) || !!UI.tear || tutActive() || pubTutActive() || grpTutActive() || S !== mainCo();   // the tutorial card takes its place
}

/* ---------- bottom sheet (phones) ---------- */
function setSheet(open) { UI.sheet = open; $('#side').classList.toggle('open', open); $('#mapwrap').classList.toggle('panel', open); renderGoalPill(); }
{ let at = null; const side = $('#side');
  side.addEventListener('touchstart', e => { at = e.touches.length === 1 && e.target.closest('.sheet-bar') && !e.target.closest('button') ? ptOf(e.touches[0]) : null; }, { passive: true });
  side.addEventListener('touchend', e => { if (!at) return; const q = ptOf(e.changedTouches[0]), d = isFlat() ? q.x - at.x : q.y - at.y; at = null; if (d > 36) { sfx('tap'); selectLot(-1); } });
}
function selectLot(i) {
  UI.sel = i >= 0 ? { i } : null; UI.confirm = ''; UI.rep = null;
  renderSide(true);
  if (isPhone()) {
    setSheet(i >= 0);
    if (i >= 0) showSpot(i);
  } else if (i >= 0) showSpot(i, 0);   // a laptop: only if it's out of sight
}
// on a phone: slide the map until this lot can be seen, clear of an open panel and of the tutorial's card
function showSpot(i, edge = 24) {
  const { x, y } = spotXY(i), flat = isFlat(), side = UI.sheet ? $('#side') : null, sx = TX + x + LOT / 2, sy = TY + y + LOT / 2;
  const W = CAM.vw - (side && flat ? side.offsetWidth / CAM.s : 0), H = CAM.vh - (side && !flat ? Math.min(side.offsetHeight / CAM.s, CAM.vh * .7) : 0);
  const top = $('#coach').hidden ? 0 : (flat ? 78 : side ? 58 : 100) / CAM.s;
  const ox = sx - CAM.x > W - edge || sx - CAM.x < edge, oy = sy - CAM.y > H - edge || sy - CAM.y < (edge ? top + edge + 2 : 0);
  if (ox || oy) centerOn(ox ? sx + CAM.vw / 2 - W / 2 : CAM.x + CAM.vw / 2, oy ? sy + CAM.vh / 2 - (top + H) / 2 : CAM.y + CAM.vh / 2, true);
}

/* ---------- loop ---------- */
function frame(now) {
  if (!running) return;
  const dt = Math.min(.25, (now - (lastFrame || now)) / 1000); lastFrame = now;
  // keep the shared world on the world clock: nudge small slips, start over after a big one (a sleeping tab, a clock fix)
  const slip = worldNow() - WT;
  if (Math.abs(slip) > 3) { WT = worldNow(); worldReset(); prefillGoodsHist(); renderTicker(); } else if (Math.abs(slip) > .5) WT += slip;
  // idle: no input for IDLE_AFTER seconds. Then it runs like a closed game: a quarter speed, and after OFFLINE_MAX it waits.
  const idle = (nowMs() - lastInput) / 1000 - IDLE_AFTER;
  AWAY_RATE = idle <= 0 ? 1 : idle <= OFFLINE_MAX ? OFFLINE_RATE : 0; RENT_RATE = idle <= RENT_MAX ? 1 : 0;
  if (AWAY_RATE < 1 && !idleFrom) idleFrom = { at: lastInput + IDLE_AFTER * 1000, cash: S.cash };
  simAcc += dt; let n = 0;
  while (simAcc >= .2 && n < 10) { step(.2); simAcc -= .2; n++; }
  stepWalkers(dt); stepParticles(dt); stepCamera(dt);
  for (const i in popAcc) { popAcc[i].t -= dt; if (popAcc[i].t <= 0) { if (popAcc[i].v >= 1) { floatText(+i, '+' + money(popAcc[i].v, false)); sfx('cash'); } delete popAcc[i]; } }
  render(now / 1000);
  uiAcc += dt; if (uiAcc >= .25) { uiAcc = 0; updateTop(); renderSide(); renderModal(); updateCoach(); renderGoalPill(); if ($('#toasts').firstChild) placeToasts(); netTick(); pubSampleTick(); }
  saveAcc += dt; if (saveAcc >= 15) { saveAcc = 0; saveLocal(); }
  requestAnimationFrame(frame);
}
LOG.onPop = (i, p, rev) => {
  if (rev > 0) { const a = popAcc[i] || (popAcc[i] = { v: 0, t: 1.2 }); a.v += rev; }
  else if (POPS.filter(x => x.i === i).length < 1) POPS.push({ i, icon: p, age: 0 });
};
LOG.onNews = () => { if (running) renderTicker(); };
LOG.onToast = (text, kind, snd) => { toast(text, kind); if (snd) sfx(snd); };   // v0.31: and a sound for the ones that need one
LOG.onGoal = () => sfx('goal');
LOG.onLevel = L => {
  toast(`Level ${L}! ${LEVELS[L].name} is open`, 'big', 4200);   // v0.23: and one note on what it opens
  { const lm = LANDMARKS.find(x => x.lvl === L), say = [LEVEL_PERKS[L] && LEVEL_PERKS[L].perk, lm && `New landmark north of town: the ${lm.name}`].filter(Boolean).join('. '); if (say) setTimeout(() => toast(say, 'good', 5000), 900); } sfx('level'); drawBackground(L); renderZoneLabels(); UI.sideSig = ''; UI.modalSig = '';
  if (L === 4 && running) { const [x, y] = zoneCenter(3); centerOn(TX + x, TY + y, true); }   // Gold Hill is out of sight to the south: go and look
};

/* ---------- input: tap to select, drag to look around ---------- */
let drag = null;
function lotAt(ev) {
  const r = boxOf(canvas), q = ptOf(ev), x = (q.x - r.left) / CAM.s - offX(), y = (q.y - r.top) / CAM.s - offY();
  for (let i = 0; i < LOTS; i++) { const p = lotXY(i); if (x >= p.x - 2 && x < p.x + LOT + 2 && y >= p.y - 2 && y < p.y + LOT + 2) return i; }
  for (let k = 0; k < PLOTS.length; k++) { const p = PLOTS[k]; if (x >= p.x - 2 && x < p.x + PLOT + 2 && y >= p.y - 6 && y < p.y + PLOT + 2) return 100 + k; }
  for (let k = 0; k < LANDMARKS.length; k++) { const L = LANDMARKS[k]; if (lmOpen(L) && x >= L.x - 2 && x < L.x + LM_W + 2 && y >= LM_Y - 2 && y < LM_Y + LM_H + 8) return 200 + k; }   // v0.23
  return -1;
}
// v0.54: two fingers zoom (a second finger used to make the map jump to it)
const FING = new Map(); let pinch = null;
function pinchNow() { const [a, b] = [...FING.values()], r = boxOf(canvas); return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }; }
function zoomMap(z, px, py, wx, wy) {   // keep the spot of town (wx, wy) under the point (px, py) of the map
  CAM.z = z; CAM.tx = CAM.ty = null; resize(); CAM.x = wx - px / CAM.s; CAM.y = wy - py / CAM.s; clampCam();
}
canvas.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  if (e.pointerType === 'touch') { if (e.isPrimary) FING.clear(); FING.set(e.pointerId, ptOf(e)); }
  CAM.tx = CAM.ty = null;
  if (FING.size === 2) { const n = pinchNow(); drag = null; pinch = { d: n.d, z: CAM.z, wx: CAM.x + n.x / CAM.s, wy: CAM.y + n.y / CAM.s }; }
  else if (FING.size < 2) { const q = ptOf(e); drag = { x: q.x, y: q.y, cx: CAM.x, cy: CAM.y, moved: false }; }
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
});
canvas.addEventListener('pointermove', e => {
  if (FING.has(e.pointerId)) FING.set(e.pointerId, ptOf(e));
  if (pinch && FING.size === 2) { const n = pinchNow(); zoomMap(pinch.z * n.d / pinch.d, n.x, n.y, pinch.wx, pinch.wy); return; }
  if (drag) {
    const q = ptOf(e), dx = q.x - drag.x, dy = q.y - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 8) { drag.moved = true; canvas.classList.add('dragging'); }
    if (drag.moved) { CAM.x = drag.cx - dx / CAM.s; CAM.y = drag.cy - dy / CAM.s; clampCam(); }
  }
  if (e.pointerType === 'mouse') HOVER = drag && drag.moved ? -1 : lotAt(e);
});
function fingerUp(e) {   // a finger lifted: the one still down carries on dragging, and never counts as a tap
  FING.delete(e.pointerId); if (!pinch) return false;
  if (FING.size < 2) { pinch = null; const q = [...FING.values()][0]; drag = q ? { x: q.x, y: q.y, cx: CAM.x, cy: CAM.y, moved: true } : null; }
  return true;
}
canvas.addEventListener('pointerup', e => { if (fingerUp(e)) return; if (drag && !drag.moved) { const i = lotAt(e); if (UI.tear) tearTap(i); else { if (i >= 0) sfx('select'); selectLot(i); } } drag = null; canvas.classList.remove('dragging'); });
canvas.addEventListener('pointercancel', e => { FING.delete(e.pointerId); pinch = null; drag = null; canvas.classList.remove('dragging'); });
canvas.addEventListener('pointerleave', () => { HOVER = -1; });
canvas.addEventListener('wheel', e => { e.preventDefault(); CAM.tx = CAM.ty = null; CAM.x += e.deltaX / CAM.s; CAM.y += e.deltaY / CAM.s; clampCam(); }, { passive: false });

function toggleFullscreen() {
  const d = document, el = d.documentElement;
  const fail = () => toast(isHandset() ? 'Full screen isn’t available in this browser. On an iPhone, use Share → Add to Home Screen, then open it from there.' : 'Full screen is blocked here. Open the game in its own browser tab.', 'bad', 5000);
  try {
    if (fullNow()) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
    if (!canFull()) return fail();
    const p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' });
    if (p && p.then) p.then(viewLock, fail); else viewLock();   // v0.54: on a phone, sideways again (12_view.js)
  } catch (e) { fail(); }
}
// v0.54: the turn button: from sideways to upright and back, kept on this device
function flipView() {
  const up = VIEW.want === 'side'; VIEW.want = up ? 'up' : 'side';
  try { localStorage.setItem(VIEW_KEY, VIEW.want); } catch (e) {}
  viewLock(); viewFit(); dispatchEvent(new Event('resize'));
  setTimeout(() => {
    const flat = VIEW.W > VIEW.H;
    toast(up ? (flat ? 'Now turn your phone upright' : 'Playing upright. The same button turns it back') : VIEW.turned ? 'Playing sideways: turn your phone' : flat ? 'Playing sideways' : 'Now turn your phone sideways', '', 3000);
  }, up ? 500 : 60);
}
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => setTimeout(() => { viewFit(); dispatchEvent(new Event('resize')); UI.modalSig = ''; if (!running && UI.tpage === 'settings') renderTitle(); }, 60)));

// actions with their own sound (played once they succeed); every other button just clicks
const ACT_SND = { build: 'build', replace: 'build', fillall: 'build', upgrade: 'upgrade', upall: 'upgrade', hqup: 'upgrade', whup: 'upgrade', preno: 'upgrade', unlock: 'unlock',
  stbuy: 'buy', pbuy: 'buy', buy: 'buy', sell: 'sell', stsell: 'sell', psell: 'sell', demolish: 'demolish', tearall: 'demolish', tearundo: 'build', mvgo: 'coins', otake: 'order' };   // v0.31: moving money, taking an order
function act(el) {
  const a = el.dataset.act, p = el.dataset.p, snd = ACT_SND[a]; let err = '';
  if (!snd) sfx('tap');
  if (a !== 'demolish' && a !== 'replace' && a !== 'reset' && a !== 'psell' && a !== 'ipo' && a !== 'pubfloat' && a !== 'reclaim' && a !== 'pubtender' && a !== 'pubtend' && a !== 'coclose' && a !== 'odrop' && a !== 'mfire' && a !== 'ofrmake' && a !== 'ofrcancel' && a !== 'ofryes' && a !== 'clashkeep' && a !== 'bakuse' && a !== 'tearall' && a !== 'pubpriv' && a !== 'pubspec' && a !== 'simoffer' && a !== 'simask' && a !== 'simcounter') UI.confirm = '';
  switch (a) {
    case 'sound': toggleAllSound(); renderSoundBtn(); sfx('tap'); saveSound(); saveLocal(); UI.modalSig = ''; return;
    case 'aset': AUD.set[el.dataset.k] = el.dataset.v === '1'; audioLevels(); if (running) renderSoundBtn(); saveSound(); saveLocal(); break;
    case 'tpage': UI.confirm = ''; if (el.dataset.v === 'saves') bakOnlineFetch(); renderTitle(el.dataset.v); { const f = $('#tbox .tpanel input, #tbox .tbtn'); if (f && !matchMedia('(pointer: coarse)').matches) f.focus({ preventScroll: true }); } return;
    case 'helppg': UI.helpPg += +el.dataset.v; if (!running) { renderTitle(); return; } break;
    case 'mtab': UI.mtab = el.dataset.v; $('#modal .sheet').scrollTop = 0; break;
    case 'mainmenu': saveLocal(); netSaveNow(); closeModal(); selectLot(-1); running = false; showTitle(); return;
    case 'acctpage': saveLocal(); netSaveNow(); closeModal(); selectLot(-1); running = false; showTitle('account'); return;   // v0.07: log in from the game's Menu
    case 'register': doLogin(true); return;
    case 'logout': netSaveNow(); netLogout().then(() => { if (running) { UI.modalSig = ''; renderModal(); toast('Logged out. Your company stays saved in this browser.', 'good'); } else showTitle('home'); }); return;
    case 'netsave': netSaveNow(); toast('Saved online', 'good'); return;
    case 'lbtab': UI.lbTab = el.dataset.v; break;
    case 'pubsel': UI.pubSel = el.dataset.t; if (isPhone()) $('#modal .sheet').scrollTop = 0; break;   // v0.08: going public, players' shares
    case 'ipof': ipoPick().f = Math.round(+el.dataset.v * 100); UI.confirm = ''; break;
    case 'ipo': if (UI.confirm !== 'ipo') { UI.confirm = 'ipo'; break; } UI.confirm = ''; pubAct(pubGoPublic(pubPick()), 'ipo'); return;
    case 'pubco': UI.pubCo = +el.dataset.i; UI.confirm = ''; UI.ipo = UI.flt = UI.divp = UI.tnd = null; break;   // v0.38: pick a company in Invest → Your companies
    case 'pubgo': { const c = allCos().find(x => x.pub && x.pub.ticker === el.dataset.t); UI.investTab = 'mine'; if (c) UI.pubCo = allCos().indexOf(c); UI.flt = UI.divp = UI.tnd = null; break; }
    case 'pubspec': { const f = +el.dataset.v, k = 'spec' + f; if (UI.confirm !== k) { UI.confirm = k; break; } UI.confirm = ''; err = pubSpecial(f, pubPick()); if (!err) { toast(UI.specMsg, 'good', 4000); sfx('coins'); } break; }   // v0.41
    case 'pubpriv': if (UI.confirm !== 'priv') { UI.confirm = 'priv'; break; } UI.confirm = ''; pubAct(pubPrivate(pubPick()), 'ipo'); return;
    case 'pubfloat': { const c = pubPick(), [v, now] = withCo(c, () => [fltPick() / 100, 1 - ownFrac()]); if (Math.abs(v - now) < .0051) { toast('Slide it first', 'bad'); return; } if (UI.confirm !== 'float') { UI.confirm = 'float'; break; } UI.confirm = ''; pubAct(pubFloat(v, c), 'float'); return; }
    case 'pubdiv': { const c = pubPick(); pubAct(pubDividend(withCo(c, divPick) / 100, c), 'div'); return; }   // v0.18
    case 'pubtender': if (UI.confirm !== 'tender') { UI.confirm = 'tender'; break; } UI.confirm = ''; pubAct(pubTender(pubPick()), 'buy'); return;
    case 'pubtend': if (UI.confirm !== 'tend') { UI.confirm = 'tend'; break; } UI.confirm = ''; pubAct(pubTenderEnd(pubPick()), 'float'); return;
    case 'pubtsell': pubAct(pubTenderSell(UI.pubSel, +el.dataset.v), 'sell'); return;
    case 'pubtutdone': mainCo().pubTut = 1; updateCoach(); saveLocal(); return;
    case 'chaintutdone': mainCo().chainTut = 1; updateCoach(); saveLocal(); return;   // v0.21
    // v0.19: your companies
    case 'group': mainCo().grpTut = 1; UI.gsel = null; openModal('group'); return;
    case 'chpick': { const k = el.dataset.pick, v = el.dataset.v; if (k.startsWith('mv.')) mvPick().f[k.slice(3)] = v; else if (k.startsWith('ln.')) { const f = lnPick(), n = k.slice(3); f[n] = n === 'p' ? v : +v; } else if (k.startsWith('ic.')) icPick().f[k.slice(3)] = v; break; }   // v0.31: the pixel pickers
    case 'gtab': UI.gtab = el.dataset.v; UI.confirm = ''; $('#modal .sheet').scrollTop = 0; break;   // v0.24
    case 'gsel': UI.gsel = +el.dataset.i; UI.confirm = ''; break;
    case 'grphow': mainCo().grpHow = el.dataset.v === '0' ? 0 : 1; saveLocal(); break;   // v0.28
    case 'mvgo': { const { from, to } = mvPick(), have = from ? moneyIn(from) : 0, w = from === 'wallet' ? 'your money' : from && from.company, t = to === 'wallet' ? 'your money' : to && to.company; err = moveMoney(from, to, have * +el.dataset.v); if (!err) toast(`${money(have * +el.dataset.v, false)} moved from ${w} to ${t}`, 'good'); break; }
    case 'lnidea': { const l = allCos(), A = l[+el.dataset.a], B = l[+el.dataset.b]; err = addLine(A, B, p); if (!err) toast(`Supply line: ${PRODUCTS[p].name} from ${A.company} to ${B.company}`, 'good'); break; }
    case 'iclend': { const { A, B } = icPick(), amt = Math.min(A.cash * +el.dataset.v, B ? icRoom(B) : 0); err = lend(A, B, amt); if (!err) { toast(`${A.company} lent ${money(amt, false)} to ${B.company}: ${(ICL_RATE * 6000).toFixed(0)}% an hour interest until it pays it back`, 'good', 4000); sfx('coins'); saveLocal(); } break; }   // v0.46
    case 'icpay': { const L = icLoans()[+el.dataset.k], amt = L ? L.amt * +el.dataset.v : 0, B = L && coById(L.b), A = L && coById(L.a), c0 = B ? B.cash : 0; err = icRepay(+el.dataset.k, amt); if (!err) { toast(`${B.company} paid ${money(c0 - B.cash, false)} back to ${A.company}`, 'good'); sfx('coins'); saveLocal(); } break; }
    case 'gogo': enterCo(allCos()[+el.dataset.i]); return;
    case 'grptutdone': mainCo().grpTut = Math.max(mainCo().grpTut || 0, allCos().length > 1 ? 2 : 1); updateCoach(); saveLocal(); return;
    case 'found': err = foundCo((UI.fnd.name || '').trim().replace(/\s+/g, ' '), UI.fnd.start, UI.fnd.amt, UI.fnd.by, UI.fnd.lv || 1); if (!err) { const c = allCos()[allCos().length - 1]; UI.fnd = null; UI.gtab = 'cos'; UI.gsel = null; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); closeModal(); enterCo(c); setTimeout(() => toast(`${c.company} opens for business`, 'big', 3200), 250); sfx('level'); return; } break;   // v0.36: once the keyboard has gone
    case 'fstart': fndPick().start = p; break;
    case 'fby': fndPick().by = el.dataset.v; break;
    case 'flv': fndPick().lv = +el.dataset.v; break;   // v0.20
    case 'spec': { const c = allCos()[+el.dataset.i]; err = setSpec(c, el.dataset.v); if (!err) toast(`${c.company}: ${SPECS[el.dataset.v].name} speciality`, 'good'); break; }   // v0.21
    case 'lnadd': { const l = allCos(), f = lnPick(); err = addLine(l[f.a], l[f.b], f.p); if (!err) toast(`Supply line: ${PRODUCTS[f.p].name} from ${l[f.a].company} to ${l[f.b].company}`, 'good'); break; }
    case 'lndrop': err = dropLine(+el.dataset.k); break;
    case 'morder': mgrOf(allCos()[+el.dataset.i]).order = el.dataset.v; break;
    case 'mrule': { const c = allCos()[+el.dataset.i]; err = setMgrRule(c, el.dataset.k, el.dataset.v); mgrOf(c).rulesOpen = 1; if (!err) saveLocal(); break; }   // v0.41
    case 'mhire': { const c = allCos()[+el.dataset.i], k = +el.dataset.v, was = mgrStar(c); err = hireMgr(c, k); if (!err) { toast(`${c.company} ${was ? 'promotes its manager to' : 'hires a'} ${mgrStarTxt(k)} ${MGR_STARS[k].name}`, 'good'); sfx('upgrade'); saveLocal(); } break; }   // v0.29
    case 'mfire': { const k = 'mfire' + el.dataset.i; if (UI.confirm !== k) { UI.confirm = k; break; } UI.confirm = ''; const c = allCos()[+el.dataset.i]; err = fireMgr(c); if (!err) { toast(`${c.company} lets its manager go`, 'good'); saveLocal(); } break; }
    case 'cotake': { const c = el.dataset.i != null ? allCos()[+el.dataset.i] : S, P = parentOf(c), w = c.cash; err = takeMoney(c, w * +el.dataset.v); if (!err) toast(`${money(w - c.cash, false)} sent to ${P ? P.company : youWhere()}`, 'good'); break; }
    case 'coput': { const c = el.dataset.i != null ? allCos()[+el.dataset.i] : S, P = parentOf(c), w = c.cash; err = putMoney(c, (P ? P.cash : wallet() + (homeCo() && homeCo() !== c ? homeCo().cash : 0)) * +el.dataset.v); if (!err) toast(`${money(c.cash - w, false)} put into ${c.company}`, 'good'); break; }
    case 'coclose': { const k = 'close' + el.dataset.i; if (UI.confirm !== k) { UI.confirm = k; break; } UI.confirm = ''; const c = allCos()[+el.dataset.i], was = S; err = closeCo(c); if (!err) { toast(`${c.company} is closed`, 'good'); if (was === c) afterSwitch(); saveLocal(); netSaveNow(); } break; }
    case 'pubbuy': { const v = el.dataset.v, H = S; pubAct(pubTrade(UI.pubSel, 'buy', v === 'all' ? H.cash : v === 'half' ? H.cash / 2 : +v), 'buy'); return; }   // v0.33: half, all
    case 'reclaim': if (UI.confirm !== 'reclaim') { UI.confirm = 'reclaim'; break; } UI.confirm = ''; pubAct(pubReclaim(pubPick()), 'float'); return;   // v0.33
    // v0.30: offers for a whole company
    case 'simsel': UI.simSel = el.dataset.t; if (isPhone()) $('#modal .sheet').scrollTop = 0; break;   // v0.50: the made-up companies for sale
    case 'simoffer': if (UI.confirm !== 'simo') { UI.confirm = 'simo'; break; } UI.confirm = ''; pubAct(simTalkAct('offer'), 'buy'); return;
    case 'simask': if (UI.confirm !== 'sima') { UI.confirm = 'sima'; break; } UI.confirm = ''; pubAct(simTalkAct('ask'), 'buy'); return;
    case 'simcounter': if (UI.confirm !== 'simc') { UI.confirm = 'simc'; break; } UI.confirm = ''; pubAct(simTalkAct('counter'), 'buy'); return;
    case 'ofrmake': if (UI.confirm !== 'ofr') { UI.confirm = 'ofr'; break; } UI.confirm = ''; pubAct(offerMake(UI.pubSel), 'buy'); return;
    case 'ofrcancel': if (UI.confirm !== 'ofrx') { UI.confirm = 'ofrx'; break; } UI.confirm = ''; pubAct(offerCancel(), 'sell'); return;
    case 'ofryes': { const k = 'ofry' + el.dataset.k; if (UI.confirm !== k) { UI.confirm = k; break; } UI.confirm = ''; pubAct(offerAnswer(+el.dataset.k, true).then(m => { if (running) afterSwitch(); return m; }), 'ipo'); return; }
    case 'ofrno': pubAct(offerAnswer(+el.dataset.k, false), 'sell'); return;
    case 'ofrby': UI.ofrBy = el.dataset.v; break;   // v0.35: who pays for an offer
    case 'shopbuy': { const k = el.dataset.v; err = shopBuy(S, k); if (!err) { toast(`${SHOP[k].name} for ${S.company}: level ${shopLv(S, k)}`, 'good'); sfx('coins'); } break; }   // v0.35: the Business shop
    case 'shopall': { const k = el.dataset.v, q = shopAllQuote(k); err = shopBuyAll(k); if (!err) { toast(`${SHOP[k].name}: ${q.n} compan${q.n === 1 ? 'y' : 'ies'} upgraded for ${money(q.cost, false)}`, 'good'); sfx('coins'); } break; }
    case 'mktq': mainCo().mktQ = el.dataset.v === 'max' ? 'max' : +el.dataset.v; break;   // v0.35: how many the Market's Buy and Sell move
    case 'pubsell': pubAct(pubTrade(UI.pubSel, 'sell', +el.dataset.v), 'sell'); return;
    case 'usesave': { viewStart(); const o = el.dataset.v === 'cloud' ? NET.cloud : loadLocal(); if (o) { NET.base = netBaseFor(o); adopt(JSON.parse(JSON.stringify(o))); begin(true); } return; }   // saved (here and online) once time away is paid
    // v0.34: this copy was behind another tab or device (the "Saved somewhere else" page): load the newer one, or keep this one
    case 'clashload': { const e = $('#clashErr'); if (e) e.textContent = 'Loading…';
      netFetchSave().then(() => { if (!NET.cloud || !NET.cloud.company) throw new Error('There’s no company saved online any more.'); if (S) bakLocalPush(serialize(), 'older'); LOCAL_ID = saveId(NET.cloud); NET.clash = null; UI.confirm = ''; NET.base = NET.cloudAt; adopt(JSON.parse(JSON.stringify(NET.cloud))); begin(true); })
        .catch(er => { if (e) e.textContent = er.message; sfx('error'); }); return; }
    case 'bakuse': {   // v0.48: restore an earlier save (two taps); what's here now becomes an earlier save itself
      const v = el.dataset.v; if (UI.confirm !== 'bak' + v) { UI.confirm = 'bak' + v; sfx('tap'); renderTitle('saves'); return; } UI.confirm = '';
      const e = $('#bakErr'), go = str => {
        const o = JSON.parse(str); if (!o || !o.company) throw new Error('That save didn’t load.');
        bakLocalNow('restore'); NET.base = NET.cloudAt; NET.clash = null; NET.restore = true;
        adopt(o); mainCo().savedAt = nowMs(); LOCAL_ID = saveId(mainCo()); saveLocal(); netSaveNow(false, true); sfx('goal'); begin(false);
        toast(`${mainCo().company} is back`, 'good', 3000);
      };
      try {
        if (v[0] === 'l') { const b = bakLocalList()[+v.slice(2)]; if (!b) throw new Error('That earlier save is gone.'); go(b.save); }
        else { if (e) e.textContent = 'Loading…'; netCall('/backups?id=' + +v.slice(2)).then(d => go(d.save)).catch(er => { if (e) e.textContent = er.message; sfx('error'); }); }
      } catch (er) { if (e) e.textContent = er.message; sfx('error'); }
      return; }
    case 'clashkeep': { if (UI.confirm !== 'clashkeep') { UI.confirm = 'clashkeep'; sfx('tap'); renderTitle('clash'); return; } UI.confirm = ''; const e = $('#clashErr'); if (e) e.textContent = 'Saving…';
      netSaveNow(false, true).then(ok => { if (ok) { saveLocal(); begin(false); } else { if (e) e.textContent = 'Couldn’t reach the server. Try again in a moment.'; sfx('error'); } }); return; }
    case 'tutdone': S.tut = TUT_DONE; updateCoach(); saveLocal(); return;
    case 'tutreplay': S.tut = 0; S.pubTut = 0; UI.tutT = S.t; closeModal(); selectLot(-1); updateCoach(); return;
    case 'resetno': break;
    case 'close': closeModal(); return;
    case 'menu': openModal('menu'); return;
    case 'community': openModal('community'); return;   // v0.50
    case 'cards': cardsOpen(); return;                     // v0.52: Trading Cards
    case 'owner': openModal('owner'); return;
    case 'full': toggleFullscreen(); return;
    case 'flip': flipView(); return;   // v0.54
    case 'lvinfo': toast(S.level < TOP_LEVEL ? `Level ${S.level + 1} opens at ${money(LEVELS[S.level + 1].nw, false)}. You’re at ${money(levelValue(), false)}: your company’s value, plus all you’ve put into your HQ, storage and research` : `Level ${TOP_LEVEL}: the Tycoon of Millbrook`, '', 4500); return;
    case 'prod': UI.webSel = UI.webSel || S.start; openModal('prod'); return;
    case 'market': openModal('market'); return;
    case 'stocks': openInvest(); return;
    case 'board': openModal('board'); return;
    case 'orders': openModal('orders'); return;   // v0.22
    case 'otake': err = takeOrder(+el.dataset.k); if (!err) toast('Order taken: your companies send it what they make until it’s filled', 'good'); break;
    case 'odrop': { const k = 'odrop' + el.dataset.k; if (UI.confirm !== k) { UI.confirm = k; break; } UI.confirm = ''; err = dropOrder(+el.dataset.k); break; }
    case 'odeliver': { const r = deliver(+el.dataset.k); err = r.err; if (!err) { toast(r.done ? `Order delivered: ${money(r.paid, false)} and +${r.rep} reputation` : `Delivered ${qty(r.sent)} for ${money(r.paid, false)}`, r.done ? 'big' : 'good', r.done ? 3200 : 2200); sfx(r.done ? 'deliver' : 'sell'); } break; }
    case 'lmgive': { const r = lmGive(el.dataset.k); err = r.err; if (!err) { toast(r.done ? `Stage ${r.st} of the ${LANDMARKS.find(x => x.id === el.dataset.k).name} is finished!` : `Put in ${r.cash ? money(r.cash, false) : ''}${r.cash && r.gave ? ' and ' : ''}${r.gave ? qty(r.gave) + ' goods' : ''}`, r.done ? 'big' : 'good', r.done ? 4000 : 2200); sfx(r.done ? 'level' : 'lay'); } break; }   // v0.23 (v0.31: a sound for each part)
    case 'lmholdset': lmPart(el.dataset.k).hold = el.dataset.v === '1'; saveLocal(); break;   // v0.45: the switch (it was a checkbox)
    case 'lmgo': { const k = LANDMARKS.findIndex(x => x.id === el.dataset.k); closeModal(); const L = LANDMARKS[k]; centerOn(TX + L.x + LM_W / 2, TY + LM_Y + LM_H / 2, true); setTimeout(() => selectLot(200 + k), 350); return; }
    case 'borrow': err = borrow(loanRoom() * +el.dataset.v); if (!err) toast('Borrowed: interest is 3% an hour', 'good'); break;
    case 'repay': err = repay(Infinity); if (!err) toast(loanOf() ? 'Paid back what you could' : 'Loan paid off', 'good'); break;
    case 'ordtutdone': mainCo().ordTut = 1; updateCoach(); saveLocal(); return;
    case 'hq': closeModal(); selectLot(HQ_LOT); return;
    case 'tbfact': {   // v0.09: the top bar's Factories: a factory that's waiting for materials if any, else the HQ
      closeModal(); const k = S.lots.findIndex(l => l && l.b !== 'hq' && l.stall && l.stall !== 'storage full');
      if (k >= 0) { const { x, y } = lotXY(k); centerOn(TX + x + LOT / 2, TY + y + LOT / 2, true); selectLot(k); } else selectLot(HQ_LOT);
      return;
    }
    case 'sellspare': { const r = sellAllSpare(); if (r.n) toast(`Sold ${qty(r.n)} goods for ${money(r.got, false)}`, 'good'); else toast('Nothing spare to sell: your factories need what’s in storage', ''); break; }
    case 'pfgo': UI.investTab = el.dataset.v; if (el.dataset.v === 'stocks') UI.stockSel = el.dataset.t; else UI.pubSel = el.dataset.t; $('#modal .sheet').scrollTop = 0; break;
    case 'goals': UI.sel = null; renderSide(true); setSheet(true); return;
    case 'sheetclose': UI.sel = null; setSheet(false); renderSide(true); return;
    case 'jump': { const [x, y] = zoneCenter(+el.dataset.b); centerOn(TX + x, TY + y, true); return; }
    case 'deselect': UI.sel = null; if (isPhone()) setSheet(false); break;
    case 'build': err = build(UI.sel.i, p); if (!err) { toast(`${PRODUCTS[p].bld} built`, 'good'); } break;
    case 'upgrade': err = upgrade(UI.sel.i); break;
    case 'repopen': UI.rep = UI.sel.i; UI.confirm = ''; break;   // v0.16
    case 'repclose': UI.rep = null; UI.repAll = false; UI.confirm = ''; break;
    case 'replace': { const was = S.lots[UI.sel.i], all = !!UI.repAll && lotsOf(was.b).length > 1, k = `rep${UI.sel.i}${p}${all ? 'all' : ''}`, n = lotsOf(was.b).length; if (UI.confirm !== k) { UI.confirm = k; break; } err = all ? replaceAll(was.b, p) : replaceBld(UI.sel.i, p); UI.confirm = ''; if (!err) { UI.rep = null; UI.repAll = false; toast(all ? `${n} ${PRODUCTS[was.b].bld}s replaced by ${PRODUCTS[p].bld}s` : `${PRODUCTS[was.b].bld} replaced by ${PRODUCTS[p].bld}`, 'good'); } break; }
    case 'repall': UI.repAll = el.dataset.v === '1'; UI.confirm = ''; break;   // v0.20
    case 'upall': { const n = upgradeAllPlan().lots.length; err = upgradeAll(); if (!err) toast(`${n} building${n === 1 ? '' : 's'} upgraded`, 'good'); break; }
    case 'fillall': { const n = fillAll(); if (n) toast(`${n} building${n === 1 ? '' : 's'} built`, 'good'); else err = !hqRoom() ? HQ_FULL : 'Not enough cash for any of them'; break; }
    case 'demolish': { const i = UI.sel.i, l = S.lots[i]; if (!l || l.b === 'hq') { err = 'No building'; break; } tearDone(tearDown([i]), PRODUCTS[l.b].bld, true); UI.sel = null; if (isPhone()) setSheet(false); break; }   // v0.36: one tap, with an Undo
    case 'tearall': { const k = 'tearall' + p, n = lotsOf(p).length; if (n > 1 && UI.confirm !== k) { UI.confirm = k; break; } UI.confirm = ''; if (UI.sel && S.lots[UI.sel.i] && S.lots[UI.sel.i].b === p) { UI.sel = null; if (isPhone()) setSheet(false); } tearDone(tearDown(lotsOf(p)), n === 1 ? PRODUCTS[p].bld : `${n} ${PRODUCTS[p].bld}s`, true); break; }
    case 'tearmode': tearMode(!UI.tear); return;
    case 'tearundo': err = tearUndo(); break;
    case 'flow': S.flow[p] = el.dataset.v; break;
    case 'fixbuy': { const l = S.lots[+el.dataset.i]; if (l) l.autoBuy = true; break; }
    case 'unlock': err = unlock(p); if (!err) toast(`${PRODUCTS[p].name} unlocked`, 'good'); break;
    case 'webnode': UI.webSel = p;
      if (treeW() && !isFlat()) setTimeout(() => {   // v0.54: on an upright phone its details are under the chart: bring them up (a tap seemed to do nothing)
        const sh = $('#modal .sheet'), d = $('.web-detail'); if (!d) return;
        const y = d.offsetTop - sh.clientHeight * .52; if (sh.scrollTop < y) sh.scrollTo({ top: y, behavior: 'smooth' });
      }, 30);
      break;
    case 'sell': err = manualSell(p, el.dataset.q === 'all' || el.dataset.q === 'max' ? Infinity : +el.dataset.q); break;
    case 'buy': { const q = el.dataset.q === 'max' ? maxBuy(p) : +el.dataset.q; err = q > 0 ? manualBuy(p, q) : whUsed() >= whMax() ? 'Storage full' : 'Not enough cash'; if (!err && el.dataset.q === 'max') toast(`Bought ${qty(q)} ${PRODUCTS[p].name}`, 'good'); break; }   // v0.35: Max
    case 'mktf': UI.mktFilter = el.dataset.v; break;
    case 'stsel': UI.stockSel = el.dataset.t; if (isPhone()) $('#modal .sheet').scrollTop = 0; break;
    case 'sttf': UI.stockTF = el.dataset.v; break;
    case 'pubtf': UI.pubTF = el.dataset.v; break;   // v0.12: a player company's chart range
    case 'stbuy': err = buyAsset(UI.stockSel, el.dataset.v === 'half' ? S.cash / 2 : el.dataset.v === 'all' ? S.cash : +el.dataset.v); break;   // v0.33: all
    case 'stsell': err = sellAsset(UI.stockSel, +el.dataset.v); break;
    case 'pbuy': err = buyProp(+el.dataset.k); if (!err) toast('Property bought. Rent starts now.', 'good'); break;
    case 'psell': { const k = +el.dataset.k; if (UI.confirm === 'psell' + k) { err = sellProp(k); UI.confirm = ''; if (!err) toast('Property sold', 'good'); } else UI.confirm = 'psell' + k; break; }
    case 'preno': err = renovate(+el.dataset.k); if (!err) toast('Renovated: higher rent and value', 'good'); break;
    case 'pshow': { const k = +el.dataset.k; closeModal(); centerOn(TX + PLOTS[k].x + PLOT / 2, TY + PLOTS[k].y + PLOT / 2, true); setTimeout(() => selectLot(100 + k), 350); return; }
    case 'itab': UI.investTab = el.dataset.v; $('#modal .sheet').scrollTop = 0; break;
    case 'hqup': err = upgradeHQ(+el.dataset.n || 1); if (!err) toast(`HQ upgraded: ${capMax()} factory slots`, 'good'); break;
    case 'whup': err = upgradeWH(); if (!err) toast(`Warehouse holds ${whMax()} now`, 'good'); break;
    case 'savenow': { const ok = saveLocal(); toast(ok ? 'Saved' : 'This browser blocked saving. Use Copy save code.', ok ? 'good' : 'bad'); return; }
    case 'copysave': {
      const code = encodeSave();
      const box = $('#loadBox'); if (box) { box.value = code; box.select(); }
      try { navigator.clipboard.writeText(code).then(() => toast('Save code copied', 'good'), () => toast('Copy blocked: the code is in the box, copy it by hand', 'bad')); }
      catch (e) { toast('Copy blocked: the code is in the box, copy it by hand', 'bad'); }
      return;
    }
    case 'loadsave': {
      try { const o = decodeSave($('#loadBox').value); saveLocal(); bakLocalNow('code'); LOCAL_ID = saveId(o); adopt(o); saveLocal(); closeModal(); UI.sel = null; afterLoad(); toast('Save loaded', 'good'); }
      catch (e) { toast('That save code didn’t work', 'bad'); }
      return;
    }
    case 'reset': if (UI.confirm === 'reset') { UI.confirm = ''; saveLocal(); bakLocalNow('over'); LOCAL_ID = ''; /* v0.48: kept under Earlier saves */ try { localStorage.removeItem(SAVE_KEY); } catch (e) {} netClearSave(); running = false; closeModal(); S = ROOT = null; showTitle('new'); return; } UI.confirm = 'reset'; break;
    case 'pick': UI.startPick = p; for (const b of document.querySelectorAll('.pick')) b.setAttribute('aria-pressed', b.dataset.p === p); return;
    case 'continue': { viewStart();   // no save before begin(): saving stamps the time, and time away is worked out from it
      const go = () => { if (running) return; el.disabled = false; refreshTitleSave(); const o = TITLE_SAVE; if (o === 'both') { renderTitle('pick'); return; } if (o) { NET.base = netBaseFor(o); adopt(JSON.parse(JSON.stringify(o))); begin(true); } };
      if (NET.token && NET_API) { el.disabled = true; netFetchSave().then(go, go); } else go();   // v0.34: the server's latest copy first (another device may have played since)
      return; }
  }
  if (err) { toast(err, 'bad'); sfx('error'); }
  else if (snd) sfx(UI.confirm ? 'tap' : snd);   // first tap of a two-tap action only clicks
  if (!running) { if (!$('#start').hidden) renderTitle(); return; }   // on the starting menu: no company to redraw
  UI.sideSig = ''; UI.modalSig = '';
  renderSide(); renderModal(); updateTop();
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'INPUT') return; if (el.disabled) return;
  if (el.classList.contains('off')) {   // can't afford it (or not allowed): say so
    sfx('error');
    toast(el.dataset.block ? el.dataset.block : `Not enough cash: this costs ${money(+el.dataset.cost, false)}`, 'bad');
    return;
  }
  act(el);
});
// v0.41: the managers' fold-out remembers being open (the screen redraws under it)
document.addEventListener('toggle', e => { const d = e.target; if (d && d.classList && d.classList.contains('mgrrules')) { const c = allCos()[+d.dataset.i]; if (c && !!mgrOf(c).rulesOpen !== d.open) mgrOf(c).rulesOpen = d.open ? 1 : 0; } }, true);
document.addEventListener('change', e => {
  const el = e.target; if (!el.dataset) return;
  if (el.dataset.pick && el.dataset.pick.startsWith('mv.')) { const { f } = mvPick(); f[el.dataset.pick.slice(3)] = el.value; sfx('tap'); UI.modalSig = ''; renderModal(); return; }   // v0.28
  if (el.dataset.pick && el.dataset.pick.startsWith('ln.')) { const f = lnPick(), k = el.dataset.pick.slice(3); f[k] = k === 'p' ? el.value : +el.value; sfx('tap'); UI.modalSig = ''; renderModal(); return; }   // v0.21
  if (el.dataset.act === 'takediv') { if (el.checked) grp(); pubPick().takeDiv = el.checked; UI.modalSig = ''; sfx('tap'); saveLocal(); return; }   // v0.19
  if (el.dataset.act === 'lmhold') { lmPart(el.dataset.k).hold = el.checked; UI.sideSig = ''; sfx('tap'); saveLocal(); return; }   // v0.23
  if (el.dataset.act === 'autobuy') { const l = S.lots[+el.dataset.i]; if (l) l.autoBuy = el.checked; UI.sideSig = ''; sfx('tap'); }
  if (el.dataset.set) { if (el.dataset.set === 'sfx') sfx('tap'); saveSound(); saveLocal(); }
});
// v0.18: the sliders on Your company: they change a number, and the quotes round them follow
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.slide; if (!k || !S) return;
  if (k === 'ipo.t') { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); ipoPick().t = e.target.value; }
  else if (k.startsWith('ipo.')) ipoPick()[k.slice(4)] = +e.target.value;
  else if (k === 'fnd.name') fndPick().name = e.target.value;
  else if (k === 'fnd.amt') fndPick().amt = +e.target.value;
  else if (k === 'tnd.p') (UI.tnd || (UI.tnd = { p: 10, q: 100 })).p = +e.target.value;
  else UI[k] = +e.target.value;
  if (UI.confirm) { UI.confirm = ''; UI.modalSig = ''; }
  modalLive();
});
document.addEventListener('input', e => { const el = e.target; if (el.dataset && el.dataset.set) { AUD.set[el.dataset.set] = clamp(+el.value / 10, 0, 1); audioLevels(); } });
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => {
  if (!running) { if (e.key === 'Escape' && !$('#start').hidden && UI.tpage !== 'home') renderTitle('home'); return; }   // starting menu: Esc goes back
  if (e.key === 'Enter' && e.target.closest('.tb-co')) { mainCo().grpTut = 1; openModal('group'); return; }   // v0.19
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.slide === 'fnd.name') { e.preventDefault(); e.target.blur(); const b = $('#mBody [data-act=found]'); if (b) b.click(); return; }   // v0.27: Enter founds it
  if (e.target.closest('input,textarea')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { if (UI.tear && !UI.modal) { tearMode(false); return; } if (UI.modal) closeModal(); else if (UI.sel || UI.sheet) selectLot(-1); else { sfx('tap'); openModal('menu'); } return; }   // nothing open: Esc opens the menu
  const map = { p: 'prod', m: 'market', s: 'stocks', l: 'board', o: 'orders' };
  if (map[k]) { sfx('tap'); if (UI.modal === map[k]) closeModal(); else { if (k === 'p') UI.webSel = UI.webSel || S.start; if (k === 's') openInvest(); else openModal(map[k]); } }
  if (k === 'h') { sfx('tap'); closeModal(); selectLot(HQ_LOT); }
  if (k === 'f') toggleFullscreen();
  if (k === 'd' && !UI.modal) { sfx('tap'); tearMode(!UI.tear); }   // v0.36
  if (/^[1-5]$/.test(k) && !UI.modal && allCos().length > 1 && allCos()[+k - 1]) enterCo(allCos()[+k - 1]);   // v0.19
  const pan = { arrowleft: [-40, 0], arrowright: [40, 0], arrowup: [0, -40], arrowdown: [0, 40] }[k];
  if (pan && !UI.modal) { e.preventDefault(); CAM.tx = CAM.ty = null; CAM.x += pan[0]; CAM.y += pan[1]; clampCam(); }
});
let wasMode = isFlat() ? 'flat' : isPhone() ? 'phone' : 'desk';   // (set again by begin())
const modeNow = () => isFlat() ? 'flat' : isPhone() ? 'phone' : 'desk';
addEventListener('resize', () => {
  if (!running) return;
  const md = modeNow();
  if (md !== wasMode) {   // the phone was turned: the same spot of town, the same building and the same window, laid out anew
    const mx = CAM.x + CAM.vw / 2, my = CAM.y + CAM.vh / 2, open = UI.sheet && !!UI.sel, i = open ? UI.sel.i : -1;
    wasMode = md; FING.clear(); pinch = drag = null; CAM.z = 1; UI.sideSig = ''; renderNav(); setSheet(false); resize(); centerOn(mx, my);
    if (open) selectLot(i); else renderSide(true);
    if (UI.modal && !typingIn($('#mBody'))) { UI.modalSig = ''; renderModal(true); }
    renderCobar(); renderGoalPill(); placeToasts();
  } else resize();
});
document.addEventListener('visibilitychange', () => {
  if (!running) return;
  if (document.hidden) { hiddenAt = nowMs(); saveLocal(); netSaveNow(true); }
  else if (hiddenAt) { const r = offlineCatchUp((nowMs() - hiddenAt) / 1000); hiddenAt = 0; lastFrame = 0; NET.lastSync = 0; if (r) toast(awayText(r), 'good', 5000); }   // v0.34: and tell the server at once (another copy may have saved meanwhile)
});
addEventListener('pagehide', () => { if (running) { saveLocal(); netSaveNow(true); } });

/* ---------- start: the starting menu, then the game ---------- */
let titleTimer = 0;
// what Continue opens: this browser's company, or (logged in) the server's copy, or a choice between them (v0.07)
function refreshTitleSave() { const o = loadLocal(); TITLE_SAVE = pickSave(o && o.company ? o : null, NET.token && NET.cloud && NET.cloud.company ? NET.cloud : null); }
function showTitle(page) {
  refreshTitleSave();
  $('#app').hidden = true; $('#start').hidden = false;
  if (!WS.ready || Math.abs(worldNow() - WT) > 3) { WT = worldNow(); worldReset(); }
  renderTitle(page || 'home');
  clearInterval(titleTimer);
  titleTimer = setInterval(() => { if (running) return; WT = worldNow(); worldTick(); renderTitleMarket(); }, 1000);   // the live market keeps ticking
  AUD.want = AUD.cand = 1;   // the Main Street tune
}
function startNew() {
  const name = ($('#coInput').value || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2) { $('#startErr').textContent = 'Give your company a name (2–24 letters).'; $('#coInput').focus(); return; }
  const ex = TITLE_SAVE === 'both' ? NET.cloud : TITLE_SAVE;
  if (ex && UI.confirm !== 'tnew') { UI.confirm = 'tnew'; sfx('tap'); $('#tgo').textContent = `Tap again to replace ${ex.company}`; $('#tgo').classList.replace('gold', 'danger'); return; }
  UI.confirm = '';
  NET.base = NET.cloudAt; NET.clash = null; NET.fresh = true;   // v0.34: a new company replaces the one online, on purpose (v0.48: kept as an earlier save)
  bakLocalNow('new'); viewStart(); newGame(name, UI.startPick); LOCAL_ID = saveId(ROOT); S.settings = AUD.set; saveLocal(); netSaveNow(); sfx('goal'); netHit('new'); begin(false);
}
// v0.07: log in or create an account from the starting menu's Play Online page
async function doLogin(create) {
  const name = ($('#acName') ? $('#acName').value : '').trim(), pw = $('#acPw') ? $('#acPw').value : '', err = $('#acErr'), btns = [$('#acGo'), $('#acNew')];
  if (!err) return;
  if (!name || !pw) { err.textContent = 'Enter a name and a password.'; sfx('error'); return; }
  err.textContent = create ? 'Creating your account…' : 'Logging in…'; btns.forEach(b => { if (b) b.disabled = true; });
  try {
    await netLogin(name, pw, create);
    try { await netFetchSave(); } catch (e) {}
    sfx('goal'); refreshTitleSave(); renderTitle(TITLE_SAVE === 'both' ? 'pick' : 'home');
  } catch (e) { err.textContent = e.message; btns.forEach(b => { if (b) b.disabled = false; }); sfx('error'); }
}
// v0.09: Invest opens on your Portfolio once you own something, and on Stocks until then
function openInvest() {
  const owns = Object.values(S.hold).some(h => h.q > 0) || allCos().some(c => Object.keys(c.pubHold || {}).length > 0) || S.props.some(p => p.own);
  if (UI.investTab === 'portfolio' && !owns) UI.investTab = 'stocks';
  UI.pubCo = allCos().indexOf(S); UI.ipo = UI.flt = UI.divp = UI.tnd = null;   // v0.38: Your companies opens on the one you're in
  openModal('stocks');
}
// v0.19: step into another of your companies
function enterCo(c) { if (!goCo(c)) { closeModal(); return; } afterSwitch(); closeModal(); sfx('tap'); saveLocal(); }
function afterSwitch() {
  UI.sel = null; UI.confirm = ''; UI.rep = null; UI.flt = UI.divp = UI.ipo = UI.tnd = null; UI.webSel = S.start; idleFrom = null; if (UI.tear) tearMode(false);
  for (const k in popAcc) delete popAcc[k]; POPS.length = 0; document.querySelectorAll('#overlay .pop').forEach(e => e.remove());
  setSheet(false); afterLoad(); updateCoach(); const p = lotXY(HQ_LOT); centerOn(TX + p.x + LOT / 2, TY + p.y + LOT / 2, false);
}
function afterLoad() { UI.sideSig = ''; UI.modalSig = ''; drawBackground(S.level); TICK.key = ''; renderTicker(); renderZoneLabels(); updateTop(); renderSide(true); renderGoalPill(); }
function begin(loaded) {
  mainCo().settings = AUD.set;   // sound settings belong to the device (SOUND_KEY); the save keeps a copy for older versions
  clearInterval(titleTimer);
  $('#start').hidden = true; $('#app').hidden = false;
  UI.sel = null; UI.sheet = false; UI.tutT = S.t; CAM.set = false; CAM.z = 1; wasMode = modeNow(); $('#tearIcon').innerHTML = iconImg('hammer', 27); tearMode(false); renderNav(); resize(); afterLoad(); setSheet(false); updateCoach();
  musicStart();
  WT = worldNow(); worldReset(); simBuysTake(null); prefillGoodsHist(); renderTicker();   // v0.50: the made-up companies you've bought
  lastInput = nowMs(); idleFrom = null;
  if (loaded) {   // time away is measured on the server's clock once it has answered (so moving a device's clock doesn't pay)
    const savedAt = mainCo().savedAt || nowMs();
    Promise.race([clockReady, new Promise(r => setTimeout(r, 2500))]).then(() => {
      const r = offlineCatchUp((nowMs() - savedAt) / 1000);
      if (r) toast(awayText(r), 'good', 5000);
    });
  }
  NET.lastSync = 0; NET.lastSave = 0;   // tell the server (or ask it) straight away
  netHit('play');   // v0.50: the owner's daily counts
  if (!running) { running = true; lastFrame = 0; requestAnimationFrame(frame); }
}
function boot() {
  netLoad();   // v0.07: logged in on this device? Then ask the server for the company saved there.
  if (NET.token) netFetchSave().then(() => { refreshTitleSave(); if (!running && UI.tpage === 'home' && !$('#start').hidden) renderTitle('home'); }, () => {});
  const existing = loadLocal();
  applyAudioSettings(loadSound() || (existing && existing.settings));   // this device's sound settings (an older save's, the first time)
  showTitle();
  netHit('visit');   // v0.50: once a day per browser, for the owner's dashboard
  SPLASH.done.then(() => { if (!running) musicStart(); });   // the menu music once the splash has gone (that press lets the browser play sound)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (running) resize(); });
  addEventListener('resize', () => { if (!running && !$('#start').hidden) { paintTitleTown(); if (UI.tpage === 'home' || UI.tpage === 'settings') renderTitle(); } });
}
// test hook for automated playtests
window.__game = { get S() { return S; }, CAM, step, build, upgrade, unlock, upgradeHQ, upgradeWH, netWorth, price, buyAsset, sellAsset, playerRank, capUsed, capMax, efficiency, profitPerMin, AUD, sfx, TUT,
  get ROOT() { return ROOT; }, allCos, withCo, NET, netTake, crowdMult, crowdOthersMult, simBoard, simsAlive, sellGoods, simCo, simTerms, simQuote, simOffer, simBuy, simTalkAct, simBySid, simSid, simBuysTake, SIM_BOUGHT, simOf, companyValue, pubPrice, pubListing, ownFrac };
boot();

