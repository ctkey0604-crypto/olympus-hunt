// CONTROLS, turned into the same buttons a bot presses: { mx, my, aim, atk, dash, use, swap, heal, call }.
//
// Phone (the main way to play): left thumb anywhere on the left side = move. Right thumb on the big attack button:
//   hold it still = attack whoever's nearest (auto-aim); drag it = aim yourself. A bow draws while held and shoots on
//   release. Dash, Use, Heal, Swap and Shipment are buttons around it.
// Laptop: WASD or arrows move, the mouse aims, click attacks (hold to draw a bow), right click or Space dashes,
//   E uses (hold for crates), Q or the wheel swaps, H heals, B calls a shipment.
//   Keyboard only: J attacks (auto-aim), K dashes, L swaps.

import { WEAPONS } from '../shared/data.js';
import { hiddenFrom, weaponOf } from '../shared/combat.js';
import { angTo } from '../shared/util.js';

const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  atk: ['KeyJ'], dash: ['Space', 'ShiftLeft', 'ShiftRight', 'KeyK'], use: ['KeyE', 'KeyF'], swap: ['KeyQ', 'KeyL'],
  heal: ['KeyH', 'KeyC'], call: ['KeyB', 'KeyG'],
};
const CODE_ACTION = {};
for (const [a, codes] of Object.entries(KEYS)) for (const c of codes) CODE_ACTION[c] = a;

export const Input = {
  mode: 'mouse',                     // 'mouse' | 'keys' | 'touch'
  down: new Set(),
  latch: {},                         // presses waiting for the next rules tick (so a very quick tap still counts)
  held: { atk: false, use: false },  // touch buttons and mouse buttons
  mouse: { x: 0, y: 0, t: -99 },
  stick: { id: null, ox: 0, oy: 0, x: 0, y: 0 },
  aimStick: { id: null, ox: 0, oy: 0, x: 0, y: 0, dragged: false },
  face: 0,                           // last direction moved (keyboard aiming)
  aimInfo: { manual: false, angle: 0, dragging: false, target: 0 },
  onKey: null,                       // menus and shortcuts (Escape, M, ...)
  enabled: false,
  press(a, v = true) { this.latch[a] = v; },
};

export function bindInput(canvas, ui) {
  const I = Input;
  addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const a = CODE_ACTION[e.code];
    if (I.onKey && I.onKey(e)) { e.preventDefault(); return; }
    if (!a || !I.enabled) return;
    e.preventDefault();
    if (!I.down.has(e.code) && (a === 'dash' || a === 'swap' || a === 'heal' || a === 'call' || a === 'use' || a === 'atk')) I.press(a);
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
    if (e.button === 0) { I.held.atk = true; I.press('atk'); }
    if (e.button === 2) I.press('dash');
    if (e.button === 1) I.press('swap');
  });
  addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) I.held.atk = false; });

  // ---- touch ----
  const any = e => { if (e.pointerType === 'touch' || e.pointerType === 'pen') setMode('touch'); };
  addEventListener('pointerdown', any, true);
  const zone = ui.moveZone, base = ui.stickBase, knob = ui.stickKnob, R = 44;
  zone.addEventListener('pointerdown', e => {
    if (I.stick.id !== null) return;
    zone.setPointerCapture(e.pointerId);
    Object.assign(I.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
    base.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; base.hidden = false; knob.style.transform = 'translate(0,0)';
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== I.stick.id) return;
    let dx = e.clientX - I.stick.ox, dy = e.clientY - I.stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > R) { // the stick follows a thumb that slides past its edge
      I.stick.ox += (dx / d) * (d - R); I.stick.oy += (dy / d) * (d - R);
      dx = e.clientX - I.stick.ox; dy = e.clientY - I.stick.oy;
      base.style.transform = `translate(${I.stick.ox}px, ${I.stick.oy}px)`;
    }
    I.stick.x = dx / R; I.stick.y = dy / R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const endStick = e => { if (e.pointerId !== I.stick.id) return; I.stick.id = null; I.stick.x = I.stick.y = 0; base.hidden = true; };
  zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);

  const atk = ui.atkBtn, aimKnob = ui.atkKnob, AR = 46;
  atk.addEventListener('pointerdown', e => {
    e.preventDefault(); atk.setPointerCapture(e.pointerId);
    const r = atk.getBoundingClientRect();
    Object.assign(I.aimStick, { id: e.pointerId, ox: r.left + r.width / 2, oy: r.top + r.height / 2, x: 0, y: 0, dragged: false });
    I.held.atk = true; I.press('atk'); atk.classList.add('on');
  });
  atk.addEventListener('pointermove', e => {
    const s = I.aimStick;
    if (e.pointerId !== s.id) return;
    let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
    const d = Math.hypot(dx, dy);
    if (d > 16) s.dragged = true;
    if (d > AR) { dx = (dx / d) * AR; dy = (dy / d) * AR; }
    s.x = dx; s.y = dy;
    aimKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const endAtk = e => { if (e.pointerId !== I.aimStick.id) return; I.aimStick.id = null; I.held.atk = false; aimKnob.style.transform = ''; atk.classList.remove('on'); };
  atk.addEventListener('pointerup', endAtk); atk.addEventListener('pointercancel', endAtk);

  const tap = (el, action) => el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); I.press(action); el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 120); });
  tap(ui.dashBtn, 'dash'); tap(ui.swapBtn, 'swap'); tap(ui.healBtn, 'heal'); tap(ui.shipBtn, 'call');
  ui.useBtn.addEventListener('pointerdown', e => { e.preventDefault(); ui.useBtn.setPointerCapture(e.pointerId); I.held.use = true; I.press('use'); ui.useBtn.classList.add('on'); });
  const endUse = () => { I.held.use = false; ui.useBtn.classList.remove('on'); };
  ui.useBtn.addEventListener('pointerup', endUse); ui.useBtn.addEventListener('pointercancel', endUse);
}

function setMode(m) {
  if (Input.mode === m) return;
  Input.mode = m;
  document.body.classList.toggle('touch', m === 'touch');
}
export const setInputMode = setMode;

// The nearest enemy worth aiming at: in range, not hidden, preferring the one you're facing.
export function autoAim(m, me, facing) {
  const W = WEAPONS[weaponOf(me).w], range = W.kind === 'bow' ? 270 : W.reach + 60;
  let best = null, bs = Infinity;
  for (const g of m.fighters) {
    if (!g.alive || g.team === me.team || hiddenFrom(m, g, me)) continue;
    const d = Math.hypot(g.x - me.x, g.y - me.y);
    if (d > range) continue;
    let da = Math.abs(((angTo(me.x, me.y, g.x, g.y) - facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const s = d + da * 40;
    if (s < bs) { bs = s; best = g; }
  }
  return best;
}

// This tick's buttons for the person playing. toWorld(clientX, clientY) turns a screen point into a map point.
export function sample(m, me, toWorld) {
  const I = Input, b = { mx: 0, my: 0, aim: me.aim, atk: false, dash: false, use: false, swap: false, heal: false, call: false };
  if (!I.enabled) { I.latch = {}; return b; }
  const k = a => KEYS[a].some(c => I.down.has(c));
  let mx = (k('right') ? 1 : 0) - (k('left') ? 1 : 0), my = (k('down') ? 1 : 0) - (k('up') ? 1 : 0);
  if (I.stick.id !== null) {
    const d = Math.hypot(I.stick.x, I.stick.y);
    if (d > 0.18) { const s = Math.min(1, (d - 0.12) / 0.7); mx = (I.stick.x / d) * s; my = (I.stick.y / d) * s; }
  }
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  b.mx = mx; b.my = my;
  if (ml > 0.1) I.face = Math.atan2(my, mx);

  const latch = I.latch;
  b.atk = I.held.atk || k('atk') || !!latch.atk;
  b.dash = !!latch.dash; b.swap = !!latch.swap; b.heal = latch.heal || false; b.call = !!latch.call;
  b.use = I.held.use || k('use') || !!latch.use;
  I.latch = {};

  // Aim.
  const info = I.aimInfo;
  info.manual = false; info.dragging = false; info.target = 0;
  if (I.mode === 'mouse') {
    const w = toWorld(I.mouse.x, I.mouse.y);
    b.aim = Math.atan2(w.y - (me.y - 6), w.x - me.x); info.manual = true;
  } else if (I.mode === 'touch' && I.aimStick.id !== null && I.aimStick.dragged) {
    b.aim = Math.atan2(I.aimStick.y, I.aimStick.x); info.manual = true; info.dragging = true;
  } else {
    const t = autoAim(m, me, ml > 0.1 ? I.face : me.aim);
    if (t && (b.atk || I.mode !== 'touch' || Math.hypot(t.x - me.x, t.y - me.y) < 200)) {
      const lead = WEAPONS[weaponOf(me).w].kind === 'bow' ? Math.hypot(t.x - me.x, t.y - me.y) / 330 : 0.05;
      b.aim = Math.atan2(t.y + (t.y - t.py) * 60 * lead - me.y, t.x + (t.x - t.px) * 60 * lead - me.x); info.target = t.id;
    } else b.aim = ml > 0.1 ? I.face : me.aim;
  }
  info.angle = b.aim;
  return b;
}
