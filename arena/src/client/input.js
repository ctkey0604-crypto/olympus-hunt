// CONTROLS, turned into the same buttons a bot presses:
//   { mx, my, aim, atk, roll, sprint, use, swap, heal, call, fire, build }
//
// Phone (the main way to play): left thumb anywhere on the left side = move; push the stick all the way out to sprint.
//   Right thumb on the big attack button: hold it still = attack whoever's nearest (auto-aim); drag it = aim yourself.
//   Roll, Use, Heal, Swap, Fire, Ship and Build are buttons around it. In build mode the attack button places the piece
//   shown in front of you; hold it and walk to lay a line of walls.
// Laptop: WASD or arrows move, Shift sprints, Space (or right click) rolls, the mouse aims, click attacks, E uses,
//   Q or the wheel swaps, H heals, G throws a firebomb, T calls a shipment, B builds (1-4 pick a piece, click places).
//   Keyboard only: J attacks (auto-aim), K rolls, L swaps.

import { WEAPONS, BUILD_MENU } from '../shared/data.js';
import { hiddenFrom, weaponOf } from '../shared/combat.js';
import { buildCheck, sizeOf, pieceAt, replaces } from '../shared/build.js';
import { angTo } from '../shared/util.js';
import { autoSpot } from '../shared/autobuild.js';

const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  atk: ['KeyJ'], roll: ['Space', 'KeyK'], sprint: ['ShiftLeft', 'ShiftRight'], use: ['KeyE', 'KeyF'], swap: ['KeyQ', 'KeyL'],
  heal: ['KeyH', 'KeyC'], call: ['KeyT'], fire: ['KeyG'], upgrade: ['KeyU'], ping: ['KeyV', 'KeyR'],
};
const CODE_ACTION = {};
for (const [a, codes] of Object.entries(KEYS)) for (const c of codes) CODE_ACTION[c] = a;
const PRESS = new Set(['roll', 'swap', 'heal', 'call', 'use', 'atk', 'fire', 'upgrade', 'ping']);

export const Input = {
  mode: 'mouse',                     // 'mouse' | 'keys' | 'touch'
  down: new Set(),
  latch: {},                         // presses waiting for the next rules tick (so a very quick tap still counts)
  held: { atk: false, use: false },  // touch buttons and mouse buttons
  mouse: { x: 0, y: 0, t: -99 },
  stick: { id: null, ox: 0, oy: 0, x: 0, y: 0 },
  aimStick: { id: null, ox: 0, oy: 0, x: 0, y: 0, dragged: false },
  face: 0,                           // last direction moved (keyboard aiming, the building spot on a phone)
  aimInfo: { manual: false, angle: 0, dragging: false, target: 0 },
  build: { on: false, piece: 'wall', lastTile: -1, anchor: null, axis: null, last: null, queue: [], cur: null, sel: null, pending: null, chain: null, plan: null, target: null, tap: null },   // sel: one of your pieces, tapped (its panel is open)   // build mode: the piece, and the line being laid while held
  onKey: null,                       // menus and shortcuts (Escape, M, ...)
  onBuild: null,                     // build mode switched on/off
  enabled: false,
  press(a, v = true) { this.latch[a] = v; },
};
export function setBuild(on, piece) {
  Input.build.on = on; if (piece) Input.build.piece = piece;
  Object.assign(Input.build, { lastTile: -1, anchor: null, axis: null, last: null, queue: [], cur: null, sel: null, pending: null, chain: null, plan: null, target: null, tap: null });
  document.body.classList.toggle('building', on);
  if (Input.onBuild) Input.onBuild(on);
}

export function bindInput(canvas, ui) {
  const I = Input;
  addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (I.onKey && I.onKey(e)) { e.preventDefault(); return; }
    const a = CODE_ACTION[e.code];
    if (!a || !I.enabled) return;
    e.preventDefault();
    if (!I.down.has(e.code) && PRESS.has(a)) I.press(a);
    I.down.add(e.code);
    if (a === 'up' || a === 'down' || a === 'left' || a === 'right' || a === 'atk') { if (performance.now() / 1000 - I.mouse.t > 2.5 || a === 'atk') setMode('keys'); }
  });
  addEventListener('keyup', e => I.down.delete(e.code));
  addEventListener('blur', () => { I.down.clear(); I.held.atk = I.held.use = false; });
  addEventListener('wheel', e => { if (I.enabled && Math.abs(e.deltaY) > 2) I.press('swap'); }, { passive: true });

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { I.mouse.x = e.clientX; I.mouse.y = e.clientY; I.mouse.t = performance.now() / 1000; if (I.mode === 'keys') setMode('mouse'); } });
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    I.mouse.x = e.clientX; I.mouse.y = e.clientY; I.mouse.t = performance.now() / 1000; setMode('mouse');
    if (e.button === 0) { I.held.atk = true; I.press('atk'); I.build.lastTile = -1; }
    if (e.button === 2) { if (I.build.on) setBuild(false); else I.press('roll'); }
    if (e.button === 1) I.press('swap');
  });
  addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) I.held.atk = false; });

  // ---- touch ----
  // In build mode, tapping the ground aims the preview there (tap the same spot again to build it).
  const buildTap = (x, y) => { I.build.tap = { x, y }; };
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && I.build.on) buildTap(e.clientX, e.clientY); });
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.pointerType === 'pen') setMode('touch'); }, true);
  const zone = ui.moveZone, base = ui.stickBase, knob = ui.stickKnob, R = 44;
  zone.addEventListener('pointerdown', e => {
    if (I.stick.id !== null) return;
    zone.setPointerCapture(e.pointerId);
    Object.assign(I.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, sx: e.clientX, sy: e.clientY, t0: performance.now(), moved: false });
    base.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; base.hidden = false; knob.style.transform = 'translate(0,0)';
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== I.stick.id) return;
    let dx = e.clientX - I.stick.ox, dy = e.clientY - I.stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > R * 1.15) {                                   // the stick follows a thumb that slides past its edge
      const over = d - R * 1.15;
      I.stick.ox += (dx / d) * over; I.stick.oy += (dy / d) * over;
      dx = e.clientX - I.stick.ox; dy = e.clientY - I.stick.oy;
      base.style.transform = `translate(${I.stick.ox}px, ${I.stick.oy}px)`;
    }
    I.stick.x = dx / R; I.stick.y = dy / R;
    if (!I.stick.moved && Math.hypot(e.clientX - I.stick.sx, e.clientY - I.stick.sy) > 12) { I.stick.moved = true; I.build.target = null; I.build.tap = null; }   // walking: the preview goes back in front of you
    const k = Math.min(1, R / Math.max(1, Math.hypot(dx, dy)));
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    base.classList.toggle('sprint', Math.hypot(I.stick.x, I.stick.y) > 1.02);
  });
  const endStick = e => {
    if (e.pointerId !== I.stick.id) return;
    if (I.build.on && !I.stick.moved && performance.now() - I.stick.t0 < 300) buildTap(e.clientX, e.clientY);   // a tap, not a walk
    I.stick.id = null; I.stick.x = I.stick.y = 0; base.hidden = true; base.classList.remove('sprint'); };
  zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);

  const atk = ui.atkBtn, aimKnob = ui.atkKnob, AR = 46;
  atk.addEventListener('pointerdown', e => {
    e.preventDefault(); atk.setPointerCapture(e.pointerId);
    const r = atk.getBoundingClientRect();
    Object.assign(I.aimStick, { id: e.pointerId, ox: r.left + r.width / 2, oy: r.top + r.height / 2, x: 0, y: 0, dragged: false });
    I.held.atk = true; I.press('atk'); I.build.lastTile = -1; atk.classList.add('on');
  });
  atk.addEventListener('pointermove', e => {
    const s = I.aimStick;
    if (e.pointerId !== s.id || I.build.on) return;
    let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
    const d = Math.hypot(dx, dy);
    if (d > 16) s.dragged = true;
    if (d > AR) { dx = (dx / d) * AR; dy = (dy / d) * AR; }
    s.x = dx; s.y = dy;
    aimKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const endAtk = e => { if (e.pointerId !== I.aimStick.id) return; I.aimStick.id = null; I.held.atk = false; aimKnob.style.transform = ''; atk.classList.remove('on'); };
  atk.addEventListener('pointerup', endAtk); atk.addEventListener('pointercancel', endAtk);

  const tap = (el, fn) => el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fn(); el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 120); });
  tap(ui.rollBtn, () => I.press('roll')); tap(ui.swapBtn, () => I.press('swap')); tap(ui.healBtn, () => I.press('heal'));
  if (ui.upBtn) tap(ui.upBtn, () => I.press('upgrade'));
  tap(ui.shipBtn, () => I.press('call')); if (ui.pingBtn) tap(ui.pingBtn, () => I.press('ping')); tap(ui.fireBtn, () => I.press('fire')); tap(ui.buildBtn, () => setBuild(!I.build.on));
  ui.useBtn.addEventListener('pointerdown', e => { e.preventDefault(); ui.useBtn.setPointerCapture(e.pointerId); I.held.use = true; I.press('use'); ui.useBtn.classList.add('on'); });
  const endUse = () => { I.held.use = false; ui.useBtn.classList.remove('on'); };
  ui.useBtn.addEventListener('pointerup', endUse); ui.useBtn.addEventListener('pointercancel', endUse);
}

function setMode(m) {
  if (Input.mode === m) return;
  Input.mode = m;
  document.body.classList.toggle('touch', m === 'touch');
}

// The nearest enemy worth aiming at: in range, not hidden, preferring the one you're facing.
export function autoAim(m, me, facing) {
  const W = WEAPONS[weaponOf(me).w], range = W.kind === 'bow' ? 270 : W.reach + 60;
  let best = null, bs = Infinity;
  for (const g of m.fighters) {
    if (!g.alive || g.team === me.team || hiddenFrom(m, g, me)) continue;
    const d = Math.hypot(g.x - me.x, g.y - me.y);
    if (d > range) continue;
    const da = Math.abs(((angTo(me.x, me.y, g.x, g.y) - facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const s = d + da * 40;
    if (s < bs) { bs = s; best = g; }
  }
  return best;
}

// Auto-lock building: on keys only (no mouse moving), or on a phone when you haven't tapped a spot, the preview locks
// onto the best spot in reach that follows your walls (shared/autobuild.js), and a number key or Place builds it.
export const buildLocking = () => Input.build.on && !(Input.mode === 'mouse' && Input.mouse.t > 0) && !(Input.mode === 'touch' && Input.build.target);
export function buildLock(m, me) {
  const B = Input.build;
  if (!buildLocking()) return (B.lock = null);
  const key = m.time + B.piece + Math.round(Input.face * 8);
  if (B.lockKey !== key) { B.lockKey = key; B.lock = autoSpot(m, me, B.piece, Input.face); }
  return B.lock;
}
// Where a ping goes: the spot tapped on the minimap; under the mouse; else (keys or a phone) the enemy fort or building
// you're facing, nearest first (its Hearth counts a little nearer than it is).
export function pingPoint(m, me, toWorld) {
  const I = Input;
  if (I.pingAt) { const p = I.pingAt; I.pingAt = null; return p; }
  if (I.mode === 'mouse' && I.mouse.t > 0) return toWorld(I.mouse.x, I.mouse.y);
  const face = Math.hypot(me.mx, me.my) > 0.1 ? Math.atan2(me.my, me.mx) : me.aim, TS = m.map.tile;
  let best = null, bs = Infinity;
  for (const b of Object.values(m.builds)) {
    if (b.team === me.team) continue;
    const s = PIECE_SIZE(b.kind), x = (b.tx + s / 2) * TS, y = (b.ty + s / 2) * TS, d = Math.hypot(x - me.x, y - me.y);
    if (d > 1400) continue;
    const da = Math.abs(((Math.atan2(y - me.y, x - me.x) - face + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const sc = (d - (b.kind === 'hearth' ? 120 : 0)) * (1 + da * 1.2);
    if (sc < bs) { bs = sc; best = { x, y }; }
  }
  return best || { x: me.x + Math.cos(face) * 120, y: me.y + Math.sin(face) * 120 };
}
const PIECE_SIZE = kind => sizeOf(kind);
// The tile build mode points at: under the mouse, the spot you tapped, the auto-locked spot, or just in front of you.
// The tile under the pointer (or just ahead of you on touch). A 2x2 building is centred on it: this gives its top-left.
export function buildTile(m, me, toWorld, size = 1) {
  const TS = m.map.tile, half = ((size - 1) * TS) / 2;
  if (Input.mode === 'mouse' && Input.mouse.t > 0) { const w = toWorld(Input.mouse.x, Input.mouse.y); return [Math.floor((w.x - half) / TS), Math.floor((w.y - half) / TS)]; }
  const T0 = Input.build.target;
  if (Input.mode === 'touch' && T0) return [Math.floor((T0.x - half) / TS), Math.floor((T0.y - half) / TS)];
  if (size === sizeOf(Input.build.piece)) { const L = buildLock(m, me); if (L) return [L.tx, L.ty]; }   // auto-lock: the spot that follows your walls
  const a = Input.face, r = 18 + (size - 1) * 14, x = me.x + Math.cos(a) * r - half, y = me.y + Math.sin(a) * r - half;
  return [Math.floor(x / TS), Math.floor(y / TS)];
}

// This tick's buttons for the person playing. toWorld(clientX, clientY) turns a screen point into a map point.
export function sample(m, me, toWorld) {
  const I = Input, b = { mx: 0, my: 0, aim: me.aim, atk: false, roll: false, sprint: false, use: false, swap: false, heal: false, call: false, fire: false, build: null, pick: I.pick };
  if (!I.enabled) { I.latch = {}; return b; }
  const k = a => KEYS[a].some(c => I.down.has(c));
  let mx = (k('right') ? 1 : 0) - (k('left') ? 1 : 0), my = (k('down') ? 1 : 0) - (k('up') ? 1 : 0);
  let sprint = k('sprint');
  if (I.stick.id !== null) {
    const d = Math.hypot(I.stick.x, I.stick.y);
    if (d > 0.18) { const s = Math.min(1, (d - 0.12) / 0.7); mx = (I.stick.x / d) * s; my = (I.stick.y / d) * s; }
    if (d > 1.02) sprint = true;                         // pushed all the way out: sprint
  }
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  b.mx = mx; b.my = my; b.sprint = sprint;
  if (ml > 0.1) I.face = Math.atan2(my, mx);

  const latch = I.latch;
  b.upgrade = !!latch.upgrade || I.held.upgrade;
  if (latch.ping) b.ping = pingPoint(m, me, toWorld);   // a ping for your team (shared/ping.js)
  b.roll = !!latch.roll; b.swap = !!latch.swap; b.heal = latch.heal || false; b.call = !!latch.call; b.fire = !!latch.fire;
  b.use = I.held.use || k('use') || !!latch.use;
  // In build mode the attack button places the piece. Held, it lays a straight line: the first move picks a row or a
  // column, every tile along it is filled in (even when the pointer jumps ahead), and spots that can't take a piece are
  // skipped quietly. Pieces join up with their neighbours by themselves.
  // With a mouse or touchpad there's a way without holding: place a wall, then point further along the same row or
  // column and the line between shows; click and it's built (a touchpad makes holding and dragging awkward).
  if (I.build.on && I.build.tap) {
    const w = toWorld(I.build.tap.x, I.build.tap.y), TS = m.map.tile, B = I.build;
    const same = B.target && Math.floor(B.target.x / TS) === Math.floor(w.x / TS) && Math.floor(B.target.y / TS) === Math.floor(w.y / TS);
    B.target = { x: w.x, y: w.y }; B.tap = null;
    if (same) latch.atk = true;                            // tapped the spot it's already on: build it
  }
  // Auto-lock: a number key (or Place, or J) builds on the locked spot at once; held, it builds the next spot along
  // every 0.3 s, so walking beside your walls with the key down grows them.
  if (I.build.on && buildLocking() && !I.build.pending && !I.build.sel && (I.build.key || latch.atk || I.held.atk || k('atk'))) {
    const B = I.build, fresh = B.key === 'press' || latch.atk;
    if (fresh || m.time - (B.autoT || -9) >= 0.3) {
      const [tx, ty] = buildTile(m, me, toWorld, sizeOf(B.piece));
      B.autoT = m.time;
      // nothing locked: the spot in front of you, if it takes the piece; else a short reason (once per press)
      if (B.lock || buildCheck(m, me, B.piece, tx, ty).ok) b.build = { kind: B.piece, tx, ty };
      else if (fresh && I.onNoSpot) I.onNoSpot(B.piece);
    }
    B.key = null; B.plan = null; B.cur = null; B.anchor = null;
  } else if (I.build.on) {
    I.build.key = null;
    const B = I.build, holding = !!(latch.atk || I.held.atk || k('atk')), single = sizeOf(B.piece) > 1 || B.piece === 'remove';
    let [tx, ty] = buildTile(m, me, toWorld, sizeOf(B.piece));
    if (B.pending) { b.build = B.pending; B.pending = null; B.sel = null; }   // a button on a piece's panel
    const [px, py] = buildTile(m, me, toWorld, 1), mine = pieceAt(m, px, py);
    // Tapping one of your own pieces opens its panel (upgrade, remove), unless the piece in hand goes onto it directly.
    const tapsPiece = mine && mine.team === me.team && mine.kind !== 'hearth' && !replaces(B.piece, mine.kind) && !(B.piece === 'armory' && mine.kind === 'armory');
    const lineable = B.piece === 'wall' || B.piece === 'stone';
    B.plan = null;
    if ((I.mode === 'mouse' || B.target) && lineable && B.chain && B.chain.kind === B.piece && m.time - B.chain.t < 12 && (!B.anchor || B.anchor === 'plan')) {
      const [cx, cy] = B.chain.at, dx = tx - cx, dy = ty - cy;
      if ((dx === 0) !== (dy === 0) && Math.abs(dx + dy) >= 2 && Math.abs(dx + dy) <= 16) {
        B.plan = [];
        for (let i = 1, n = Math.abs(dx + dy); i <= n; i++) B.plan.push([cx + Math.sign(dx) * i, cy + Math.sign(dy) * i]);
        const open = ([x, y]) => { const p = pieceAt(m, x, y); return !p || (p.team === me.team && replaces(B.piece, p.kind)); };
        if (!B.plan.some(open)) B.plan = null;           // nothing to fill (all built already): a click does the usual thing
      }
    }
    if (!holding) { B.anchor = null; B.axis = null; B.cur = null; }   // (a line already started keeps going, one piece a tick)
    else if (!B.anchor && B.plan) { B.anchor = 'plan'; B.sel = null; B.queue = B.plan.map(([x, y]) => [x, y, false]); B.chain = { at: [tx, ty], t: m.time, kind: B.piece }; B.plan = null; }
    else if (B.anchor === 'plan') { B.plan = null; /* holding after a line click: nothing more */ }
    else if (!B.anchor && tapsPiece) { B.anchor = 'sel'; B.sel = { tx: mine.tx, ty: mine.ty }; }
    else if (B.anchor === 'sel') { /* holding after opening a panel: nothing more */ }
    else if (!B.anchor) {
      B.sel = null; B.anchor = [tx, ty]; B.last = [tx, ty]; B.axis = null; B.queue = [[tx, ty, true]];
      B.chain = lineable ? { at: [tx, ty], t: m.time, kind: B.piece } : null;
    }
    else if (single) { tx = B.anchor[0]; ty = B.anchor[1]; }   // buildings: one per press
    else {
      const [ax, ay] = B.anchor;
      if (!B.axis && (tx !== ax || ty !== ay)) B.axis = Math.abs(tx - ax) >= Math.abs(ty - ay) ? 'x' : 'y';
      if (B.axis === 'x') ty = ay; else if (B.axis === 'y') tx = ax;
      let [lx, ly] = B.last;
      while ((lx !== tx || ly !== ty) && B.queue.length < 24) { lx += Math.sign(tx - lx); ly += Math.sign(ty - ly); B.queue.push([lx, ly, false]); }
      B.last = [tx, ty];
      if (lineable) B.chain = { at: [tx, ty], t: m.time, kind: B.piece };
    }
    B.cur = B.anchor && B.anchor !== 'sel' && B.anchor !== 'plan' ? [tx, ty] : null;
    while (B.queue.length) {
      const [qx, qy, first] = B.queue.shift();
      if (first || buildCheck(m, me, B.piece, qx, qy).ok) { b.build = { kind: B.piece, tx: qx, ty: qy }; break; }
    }
  } else b.atk = I.held.atk || k('atk') || !!latch.atk;
  I.latch = {};

  const info = I.aimInfo;
  info.manual = false; info.dragging = false; info.target = 0;
  if (I.mode === 'mouse' && I.mouse.t > 0) {
    const w = toWorld(I.mouse.x, I.mouse.y);
    b.aim = Math.atan2(w.y - (me.y - 6), w.x - me.x); info.manual = true;
  } else if (I.mode === 'touch' && I.aimStick.id !== null && I.aimStick.dragged) {
    b.aim = Math.atan2(I.aimStick.y, I.aimStick.x); info.manual = true; info.dragging = true;
  } else {
    const t = autoAim(m, me, ml > 0.1 ? I.face : me.aim);
    if (t && !I.build.on && (b.atk || I.mode !== 'touch' || Math.hypot(t.x - me.x, t.y - me.y) < 200)) {
      const lead = WEAPONS[weaponOf(me).w].kind === 'bow' ? Math.hypot(t.x - me.x, t.y - me.y) / 330 : 0.05;
      b.aim = Math.atan2(t.y + (t.y - t.py) * 60 * lead - me.y, t.x + (t.x - t.px) * 60 * lead - me.x); info.target = t.id;
    } else b.aim = ml > 0.1 ? I.face : me.aim;
  }
  info.angle = b.aim;
  return b;
}
export { BUILD_MENU };
