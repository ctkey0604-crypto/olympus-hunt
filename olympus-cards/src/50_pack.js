/* ============================== THE PACK ==================================
   Tearing it open: grab the top edge and drag across. The tear follows your finger (it only ever goes forward),
   the foil crinkles faster as you drag faster, and warm light leaks out of the opening (brighter for a bigger build-up)
   inside: silver-blue for a Rare, gold for an Epic, white-hot for a Mythic.
   ========================================================================== */
const PK = { el: null, cv: null, body: null, sh: null, st: null, drag: null, clock: 0, glint: -1, glintT: 1.2, auto: null, gi: 0 };
const GLOW_I = { R: .55, E: .85, M: 1 };

function packInit() {
  PK.el = document.getElementById('pack'); PK.cv = document.getElementById('packCv');
  PK.cv.width = (PW + PAD_X * 2) * K; PK.cv.height = (PH + PAD_T) * K;
  Object.assign(PK.cv.style, { position: 'absolute', left: -PAD_X / PW * 100 + '%', top: -PAD_T / PH * 100 + '%', width: (PW + PAD_X * 2) / PW * 100 + '%', height: (PH + PAD_T) / PH * 100 + '%' });
  PK.body = new Body(PK.el, { y: -2000 });
  PK.sh = new Body(document.getElementById('packShadow'), { o: 0 });
  MO.hooks.add(packTick);
}

// A new pack drops in. What's inside isn't known until it's bought (the server rolls it): packArm() says.
function packNew() {
  PK.st = { t: 0, dir: 0, jag: jagLine(Math.random() * 1e9), gone: false, glow: '#f0e4cc', gi: 0, peel: 0, sheen: 0, best: null };
  PK.drag = null; PK.auto = null; PK.tapped = false; PK.gi = 0; PK.glint = -1; PK.glintT = 1.4;
  PK.el.style.display = ''; PK.el.style.pointerEvents = '';
  PK.body.jump({ x: 0, y: L.packY - L.H * .9, r: -10, s: 1, o: 1, rx: 0, ry: 0 }).to({ y: L.packY, r: 0 }, 'wobble');
  PK.sh.jump({ x: 0, y: L.packY + L.ph * .52, s: .3, o: 0 }).to({ s: 1, o: 1 }, 'soft');
  setTimeout(() => { SFX.drop(); shake(3); }, 170);
  drawPack(PK.cv, PK.st);
}

// The light from the opening is the same warm colour for every pack (13 Dec 2026: it used to be the best card's colour, which
// gave the pack away); only how bright it is, and a flicker, follow the last card's rolled build-up (G.tellLv, 60_reveal.js).
function packArm(pull) { G.tellLv = tellLevel(pull); PK.st.best = ['R', 'R', 'E', 'M'][G.tellLv]; PK.st.glow = '#fff2d8'; }

// a screen point in the pack's art pixels
function packLocal(e) {
  const r = PK.el.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * PW, y: (e.clientY - r.top) / r.height * PH, r };
}
function packHit(e) {
  const p = packLocal(e);
  return p.x > -8 && p.x < PW + 8 && p.y > -30 && p.y < PH + 4 ? p : null;
}

// A press anywhere on the pack: drag sideways to tear it yourself, or just click/tap to have it tear open.
// (Dragging across a thin edge is hard on a trackpad, so a click is enough.)
// Before it's bought, a press buys it first (G.buy): the drag starts once the server has said yes, or a tap tears it then.
function packDown(e) {
  const s = PK.st, p = packHit(e); if (!p || s.gone || PK.auto) return false;
  PK.drag = { id: e.pointerId, lx: p.x, last: performance.now(), x0: e.clientX, y0: e.clientY, wait: !G.pull };
  if (!G.pull) G.buy().then(ok => { const d = PK.drag; if (!ok) { PK.drag = null; PK.tapped = false; return; } if (d && d.wait) { d.wait = false; if (G.ptr) d.lx = packLocal({ clientX: G.ptr.x, clientY: G.ptr.y }).x; } else if (d === null && PK.tapped) { PK.tapped = false; autoTear(.55); } });
  return true;
}
function packMove(e) {
  const s = PK.st; if (!s) return;
  if (!PK.drag) {                                         // hovering: the pack leans towards the pointer
    if (G.mode !== 'pack' || REDUCED || !G.hover) return;
    const r = PK.el.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width - .5, ny = (e.clientY - r.top) / r.height - .5;
    const near = Math.abs(nx) < .9 && Math.abs(ny) < .8;
    PK.body.to({ ry: near ? nx * 16 : 0, rx: near ? -ny * 12 : 0 }, 'soft');
    return;
  }
  if (e.pointerId !== PK.drag.id || PK.drag.wait) return;
  const p = packLocal(e), dx = p.x - PK.drag.lx, tnow = performance.now(), dtm = Math.max(1, tnow - PK.drag.last);
  if (!s.dir) { if (Math.abs(dx) < 2) return; s.dir = Math.sign(dx); PK.gi = 0; G.setMode('tearing'); }
  PK.drag.lx = p.x; PK.drag.last = tnow;
  const adv = Math.max(0, dx * s.dir) * 1.15; if (!adv) return;
  tearBy(adv, adv / dtm);
}
function packUp(e) {
  const d = PK.drag; if (!d || e.pointerId !== d.id) return; PK.drag = null;
  const s = PK.st; if (s.gone) return;
  if (d.wait) { PK.tapped = true; return; }                // still buying: it tears open as soon as the server says yes
  if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 14) { autoTear(s.t ? .3 : .55); return; }   // a click or tap opens it
  if (s.t > PW * .45) autoTear(.14);                      // well along: finish it
  else if (!s.t) { s.dir = 0; G.setMode('pack'); }
}

// tear `adv` more art pixels; speed is art px per ms
function tearBy(adv, speed) {
  const s = PK.st, before = s.t; s.t = Math.min(PW, s.t + adv);
  const r = PK.el.getBoundingClientRect(), sc = r.width / PW, fx = s.dir > 0 ? s.t : PW - s.t;
  for (let k = Math.floor(before / 2.6); k < Math.floor(s.t / 2.6); k++) SFX.crinkle(Math.min(1, speed * 2.5));
  const n = Math.min(8, Math.ceil(adv / 1.5));
  burst(r.left + fx * sc, r.top + TY * sc, n, { cols: ['#cf6a2f', '#e8874a', '#ebc152', '#86391a'], cols2: ['#fff6d8'], speed: 90 + speed * 300, angle: -Math.PI / 2 - s.dir * .5, spread: 1.6, grav: 420, life: .7, size: [1, 2] });
  PK.body.push({ r: s.dir * adv * 7, ry: -s.dir * adv * 22 }).to({ rx: 6, ry: 0 }, 'soft');
  if (s.t >= PW) tearDone();
}
function autoTear(dur) {
  const s = PK.st; if (s.gone || PK.auto) return;
  if (!G.pull) { G.buy(true).then(ok => { if (ok) autoTear(dur); }); return; }   // (autoTear: the Open button, a key, or a tap once bought)
  if (!s.dir) s.dir = 1;
  G.setMode('tearing'); PK.auto = { from: s.t, t: 0, dur };
}
function tearDone() {
  const s = PK.st; if (s.gone) return; s.gone = true; s.t = PW; PK.auto = null; PK.drag = null;
  const r = PK.el.getBoundingClientRect(), sc = r.width / PW;
  flyImage(stripImage(s), r.left + r.width / 2, r.top + TY / 2 * sc, r.width, (TY + 3) * sc, s.dir * (220 + Math.random() * 200), -(420 + Math.random() * 160), s.dir * (4 + Math.random() * 4));
  for (let k = 0; k < 12; k++) burst(r.left + (k / 11) * r.width, r.top + TY * sc, 4, { cols: ['#e8874a', '#ebc152', '#f0e4cc'], cols2: ['#fff6d8'], speed: 220, angle: -Math.PI / 2, spread: 2.2, grav: 500, life: .9, size: [1, 2] });
  SFX.rip(); vibrate(25); shake(6);
  PK.gi = GLOW_I[s.best] || .4;
  G.opened();
  setTimeout(spill, REDUCED ? 60 : 240);
}
function packAway() {
  PK.body.to({ y: L.packY + L.H, r: (PK.st.dir || 1) * 9, rx: 0, ry: 0 }, 'soft');
  PK.sh.to({ o: 0, s: .5 }, 'soft');
  PK.el.style.pointerEvents = 'none';
  setTimeout(() => { if (G.mode !== 'pack') PK.el.style.display = 'none'; }, 900);
}

function packTick(dt, raw) {
  const s = PK.st; if (!s || PK.el.style.display === 'none') return;
  PK.clock += raw;
  if (G.mode === 'pack' && !PK.drag && !REDUCED) {        // breathing while it waits
    PK.body.p.y.t = L.packY + Math.sin(PK.clock * 1.6) * 4;
    if (!G.hover) PK.body.p.ry.t = Math.sin(PK.clock * .8) * 5;
  }
  if (PK.auto) {
    PK.auto.t += dt; const k = Math.min(1, PK.auto.t / PK.auto.dur), target = PK.auto.from + (PW - PK.auto.from) * (1 - (1 - k) ** 2);
    if (target > s.t) tearBy(target - s.t, (PW - PK.auto.from) / (PK.auto.dur * 1000));
  }
  // the light inside builds as the tear opens; the strip peels further the longer it gets
  const want = s.gone ? PK.gi : s.t > 0 ? (GLOW_I[s.best] || .4) * Math.min(1, s.t / PW * 1.4) * .8 : 0;
  s.gi += (want - s.gi) * Math.min(1, dt * 8);
  if (s.best === 'M' && s.t > PW * .3) s.gi *= .85 + Math.random() * .3;   // the biggest build-up flickers
  s.peel += (Math.min(1.15, .2 + s.t / PW * 1.1) - s.peel) * Math.min(1, dt * 12);
  s.sheen = (PK.body.p.ry.x / 14) - (PK.body.p.x.x / Math.max(300, L.W)) * .6;
  // a glint runs along the tear line now and then, to say "here"
  if (G.mode === 'pack' && !s.t) { if (PK.glint < 0 && (PK.glintT -= raw) < 0) { PK.glint = 0; PK.glintT = 2.8; } }
  if (PK.glint >= 0) { PK.glint += raw * 1.3; if (PK.glint > 1.2 || s.t) PK.glint = -1; }
  drawPack(PK.cv, s);
  if (PK.glint >= 0 && PK.glint <= 1) {
    const x = PK.cv.getContext('2d'), gx = Math.round(PK.glint * PW);
    x.save(); x.globalCompositeOperation = 'lighter';
    for (let k = -4; k <= 4; k++) { x.fillStyle = `rgba(255,240,190,${.75 - Math.abs(k) * .17})`; x.fillRect(gx + k, TY - 1, 1, 3); }
    x.restore();
  }
}
