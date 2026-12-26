// CONTROLS, turned into the same buttons a bot presses:
//   { mx, my, aim, atk, roll, sprint, use, swap, heal, call, fire, build }
//
// Phone (the main way to play): the stick appears wherever the left thumb lands on the left half (it rests bottom left
//   so you know it's there); push it all the way out to sprint.
//   Right thumb on the big attack button: a tap or a hold attacks the enemy with the red corners (the aim lock: the
//   nearest in reach, kept until they're out of reach or someone's clearly closer; with nobody there, the tree, rock or
//   enemy piece next to you); drag from where your thumb landed to aim by hand. Roll, Use, Heal, Swap, Fire, Spell, Ship
//   and Build are buttons around it. Fire and Spell: a tap throws at the best target in reach, a drag aims by hand (a line
//   shows where), sliding back onto the button calls it off. A press that comes a moment too early (mid-swing, still in
//   a roll) waits for its moment instead of being lost, on every device. In build mode the attack button is Place: it builds where the preview shows. The
//   pieces sit in a grid above it, Next steps the preview through the best spots, and a tap on the ground aims it.
// Laptop: WASD or arrows move, Shift sprints, Space (or right click) rolls, the mouse aims, click attacks, E uses,
//   Q or the wheel swaps, H heals, G throws a firebomb, T calls a shipment, B builds (1-4 pick a piece, click places).
//   Keyboard only: J attacks (auto-aim), K rolls, L swaps.
// Chromebook (keys and a trackpad, maybe a screen you can touch): a click near an enemy is helped onto them, more so when the pointer is
//   being left alone (you can't walk, point and click all at once on a trackpad: `aimHelp`); two fingers sliding swap once, not twenty times;
//   a palm brushing the pad doesn't take auto-aim away; and it goes between fingers, keys and pad by itself.

import { WEAPONS, BUILD_MENU, BUILDINGS, SPELLS } from '../shared/data.js';
import { hiddenFrom, weaponOf, spellOf, mortarReach } from '../shared/combat.js';
import { buildCheck, sizeOf, pieceAt, replaces } from '../shared/build.js';
import { angTo } from '../shared/util.js';
import { autoSpots } from '../shared/autobuild.js';
import { clamp } from '../shared/util.js';
import { T } from '../shared/map.js';
import { lineClear, bodies } from '../shared/physics.js';

const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  atk: ['KeyJ'], roll: ['Space', 'KeyK'], sprint: ['ShiftLeft', 'ShiftRight'], use: ['KeyE', 'KeyF'], swap: ['KeyQ', 'KeyL'],
  heal: ['KeyH', 'KeyC'], call: ['KeyT'], fire: ['KeyG'], upgrade: ['KeyU'], cast: ['KeyR'],
};
const CODE_ACTION = {};
for (const [a, codes] of Object.entries(KEYS)) for (const c of codes) CODE_ACTION[c] = a;
const PRESS = new Set(['roll', 'swap', 'heal', 'call', 'use', 'atk', 'fire', 'upgrade', 'cast']);

export const Input = {
  mode: 'mouse',                     // 'mouse' | 'keys' | 'touch'
  down: new Set(),
  latch: {},                         // presses waiting for the next rules tick (so a very quick tap still counts)
  held: { atk: false, use: false },  // touch buttons and mouse buttons
  mouse: { x: 0, y: 0, t: -99, hand: false, moveT: -99, run: 0, wheelT: -99 },
  stick: { id: null, ox: 0, oy: 0, x: 0, y: 0 },
  aimStick: { id: null, ox: 0, oy: 0, x: 0, y: 0, t0: 0, dragged: false, release: null },
  toss: { id: null, act: '', ox: 0, oy: 0, x: 0, y: 0, dragged: false, go: null, q: null, trail: [], auto: null },   // aiming a firebomb or a spell from its button (auto: the spot a mortar picked by itself)
  lag: 0,                            // online: how far behind what you see is, in seconds (netplay.js): auto-aim leads by it
  wait: {}, atkT: -9, back: null,                          // presses that came a moment too early
  face: 0,                           // last direction moved (keyboard aiming, the building spot on a phone)
  aimInfo: { manual: false, angle: 0, dragging: false, target: 0, lock: 0 },   // target: the enemy the red corners mark
  build: { on: false, piece: 'wall', lastTile: -1, anchor: null, axis: null, last: null, queue: [], cur: null, sel: null, pending: null, chain: null, plan: null, target: null, tap: null, pin: null, spots: [] },   // sel: one of your pieces, tapped (its panel is open)   // build mode: the piece, and the line being laid while held
  onKey: null,                       // menus and shortcuts (Escape, M, ...)
  onBuild: null,                     // build mode switched on/off
  enabled: false,
  vw: 0, vh: 0,                      // the screen's size, kept (asking the browser mid-frame makes it lay the page out)
  press(a, v = true) { this.latch[a] = v; },
};
export function setBuild(on, piece) {
  Input.build.on = on; if (piece) Input.build.piece = piece;
  Object.assign(Input.build, { lastTile: -1, anchor: null, axis: null, last: null, queue: [], cur: null, sel: null, pending: null, chain: null, plan: null, target: null, tap: null, pin: null, spots: [], lockKey: null });
  document.body.classList.toggle('building', on);
  if (Input.onBuild) Input.onBuild(on);
}

export function bindInput(canvas, ui) {
  const I = Input, size = () => { I.vw = innerWidth; I.vh = innerHeight; };
  size(); addEventListener('resize', size);
  addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (I.onKey && I.onKey(e)) { e.preventDefault(); return; }
    const a = CODE_ACTION[e.code];
    if (!a || !I.enabled) return;
    e.preventDefault();
    if (!I.down.has(e.code) && PRESS.has(a)) I.press(a);
    I.down.add(e.code);
    // Keys alone, or keys and mouse? Whoever attacks with the mouse aims with it, however long they hold it still (after 2.5 s a
    // step aside turned you to face it: no sidestepping); an attack key means keys alone, and so does a mouse left alone.
    if (a === 'atk') { I.mouse.hand = false; setMode('keys'); }
    else if ((a === 'up' || a === 'down' || a === 'left' || a === 'right') && !I.mouse.hand && performance.now() / 1000 - I.mouse.t > 10) setMode('keys');
  });
  addEventListener('keyup', e => I.down.delete(e.code));
  addEventListener('blur', () => { I.down.clear(); I.held.atk = I.held.use = false; });
  addEventListener('wheel', e => {                         // (a slide of two fingers is one long stream of these: one swap, till it's been quiet a moment; a pinch isn't one)
    if (!I.enabled || e.ctrlKey || Math.abs(e.deltaY) <= 2) return;
    const now = performance.now() / 1000, on = now - I.mouse.wheelT < 0.18; I.mouse.wheelT = now; if (!on) I.press('swap');
  }, { passive: true });

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointermove', e => { 
    if (e.pointerType !== 'mouse') return;
    const M = I.mouse, now = performance.now() / 1000, far = Math.hypot(e.clientX - M.x, e.clientY - M.y);
    M.run = now - M.moveT > 0.25 ? far : M.run + far; M.x = e.clientX; M.y = e.clientY; if (far > 1) M.moveT = now;
    // on keys or fingers, the pointer takes over once it really goes somewhere (not a palm brushing the pad)
    if (I.mode !== 'mouse' && (M.run < 40 || I.stick.id !== null || I.aimStick.id !== null || I.toss.id !== null)) return;
    M.t = now; setMode('mouse');
  });
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    I.mouse.x = e.clientX; I.mouse.y = e.clientY; I.mouse.t = performance.now() / 1000; I.mouse.hand = true; setMode('mouse');
    if (e.button === 0) { I.held.atk = true; I.press('atk'); I.build.lastTile = -1; }
    if (e.button === 2) { if (I.build.on) I.build.rclick = { x: e.clientX, y: e.clientY }; else I.press('roll'); }   // (building: one of yours opens its panel, else stop building)
    if (e.button === 1) I.press('swap');
  });
  addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) I.held.atk = false; });

  // ---- touch ----
  // Building on a phone, the ground is for building (the stick keeps the left third of the screen meanwhile):
  //   a tap         builds the piece in hand right there (a building, centred on the finger)
  //   a drag        draws a straight line of walls from where the finger landed: shown as you drag (how many, what it
  //                 costs), built when you let go. A building follows the finger instead and goes down where you let go.
  //   a held finger on one of your pieces opens its panel (upgrade, take down); a ring fills under it first
  // Place still builds on the gold corners, for building with one thumb while you walk. (Before 22 Dec a tap only aimed
  // and a second tap built, a line meant holding Place while walking, and a tap on your own piece opened its panel.)
  const ring = ui.holdRing, DRAG = 12;
  I.holdDone = () => { if (ring) ring.hidden = true; };
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !I.build.on || I.build.draw) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    const own = I.ownAt ? I.ownAt(e.clientX, e.clientY) : null;   // (only a piece there as the finger lands opens)
    I.build.draw = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now() / 1000, moved: false, up: false,
      w0: I.toWorldNow ? I.toWorldNow(e.clientX, e.clientY) : null, own: own ? own.id : null };
    if (ring && own) { ring.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; ring.hidden = false; ring.classList.remove('go'); void ring.offsetWidth; ring.classList.add('go'); }
  });
  canvas.addEventListener('pointermove', e => {
    const D = I.build.draw;
    if (!D || e.pointerId !== D.id) return;
    D.x = e.clientX; D.y = e.clientY;
    if (!D.moved && Math.hypot(D.x - D.x0, D.y - D.y0) > DRAG) { D.moved = true; if (ring) ring.hidden = true; }
  });
  const endDraw = cancel => e => { const D = I.build.draw; if (!D || e.pointerId !== D.id) return; D.up = true; D.cancel = cancel; if (ring) ring.hidden = true; };
  canvas.addEventListener('pointerup', endDraw(false)); canvas.addEventListener('pointercancel', endDraw(true));
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.pointerType === 'pen') setMode('touch'); }, true);
  // The stick: it rests at the bottom left (faint), and jumps to wherever the left thumb lands.
  const zone = ui.moveZone, base = ui.stickBase, knob = ui.stickKnob, R = STICK_R;
  const rest = () => { base.classList.add('rest'); base.classList.remove('sprint', 'live'); base.style.transform = ''; knob.style.transform = ''; };
  rest(); base.hidden = false;
  zone.addEventListener('pointerdown', e => {
    if (I.stick.id !== null) return;
    zone.setPointerCapture(e.pointerId);
    Object.assign(I.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, sx: e.clientX, sy: e.clientY, t0: performance.now(), moved: false });
    base.classList.remove('rest'); base.classList.add('live');
    base.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; knob.style.transform = 'translate(0,0)';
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
    base.classList.toggle('sprint', Math.hypot(I.stick.x, I.stick.y) > SPRINT_AT);
  });
  const endStick = e => {
    if (e.pointerId !== I.stick.id) return;
    I.stick.id = null; I.stick.x = I.stick.y = 0; rest(); };
  zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);

  // The attack button. A drag is measured from where the thumb landed (not the button's middle, so a tap near its
  // edge never aims that way), and only counts once it's a real drag: far enough, or held a moment.
  const atk = ui.atkBtn, aimKnob = ui.atkKnob, AR = 46;
  atk.addEventListener('pointerdown', e => {
    e.preventDefault(); atk.setPointerCapture(e.pointerId);
    Object.assign(I.aimStick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, t0: performance.now(), dragged: false, release: null });
    I.held.atk = true; I.press('atk'); I.build.lastTile = -1; atk.classList.add('on');
  });
  atk.addEventListener('pointermove', e => {
    const s = I.aimStick;
    if (e.pointerId !== s.id || I.build.on) return;
    let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
    const d = Math.hypot(dx, dy);
    if (!s.dragged && (d > DRAG_FAR || (d > DRAG_NEAR && performance.now() - s.t0 > 140))) s.dragged = true;
    if (d > AR) { dx = (dx / d) * AR; dy = (dy / d) * AR; }
    s.x = dx; s.y = dy;
    if (s.dragged) aimKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const endAtk = e => {
    const s = I.aimStick;
    if (e.pointerId !== s.id) return;
    s.release = s.dragged && Math.hypot(s.x, s.y) > 4 ? Math.atan2(s.y, s.x) : null;   // a drawn bow lets go the way you dragged
    s.id = null; s.dragged = false; I.held.atk = false; aimKnob.style.transform = ''; atk.classList.remove('on'); };
  atk.addEventListener('pointerup', endAtk); atk.addEventListener('pointercancel', endAtk);

  const tap = (el, fn) => el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fn(); el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 120); });
  tap(ui.rollBtn, () => I.press('roll')); tap(ui.swapBtn, () => I.press('swap')); tap(ui.healBtn, () => I.press('heal'));
  if (ui.upBtn) tap(ui.upBtn, () => I.press('upgrade'));
  // Firebomb and spell: thrown when you let go. A tap goes for the best target in reach (tossAim), a drag aims by hand,
  // and letting go back on the button does nothing. A spell that isn't aimed is read at once.
  const tossBtn = (el, act) => {
    if (!el) return;
    const S = I.toss;
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); if (S.id !== null) return;
      if (act === 'cast' && !I.aimedSpell) { I.press('cast'); el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 120); return; }
      el.setPointerCapture(e.pointerId); el.classList.add('on');
      Object.assign(S, { id: e.pointerId, act, ox: e.clientX, oy: e.clientY, x: 0, y: 0, dragged: false, trail: [], auto: null });
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== S.id) return;
      S.x = e.clientX - S.ox; S.y = e.clientY - S.oy;
      const d = Math.hypot(S.x, S.y);
      S.trail.push([performance.now(), S.x, S.y]); if (S.trail.length > 12) S.trail.shift();
      if (d > DRAG_NEAR) S.dragged = true;
      el.classList.toggle('aim', S.dragged && d > DRAG_NEAR); el.classList.toggle('cancel', S.dragged && d <= DRAG_NEAR);
    });
    const end = ok => e => {
      if (e.pointerId !== S.id) return;
      const spot = act === 'cast' && I.spotSpell; if (spot && S.dragged) steady(S);
      const d = Math.hypot(S.x, S.y);
      if (ok && !(S.dragged && d <= DRAG_NEAR)) S.go = { act, aim: S.dragged ? Math.atan2(S.y, S.x) : null, off: spot && S.dragged ? dragSpot(S) : null };
      S.id = null; S.dragged = false; el.classList.remove('on', 'aim', 'cancel');
    };
    el.addEventListener('pointerup', end(true)); el.addEventListener('pointercancel', end(false));
  };
  tossBtn(ui.fireBtn, 'fire'); tossBtn(ui.spellBtn, 'cast');
  tap(ui.shipBtn, () => I.press('call')); tap(ui.buildBtn, () => setBuild(!I.build.on));
  if (ui.nextBtn) tap(ui.nextBtn, nextSpot);
  ui.useBtn.addEventListener('pointerdown', e => { e.preventDefault(); ui.useBtn.setPointerCapture(e.pointerId); I.held.use = true; I.press('use'); ui.useBtn.classList.add('on'); });
  const endUse = () => { I.held.use = false; ui.useBtn.classList.remove('on'); };
  ui.useBtn.addEventListener('pointerup', endUse); ui.useBtn.addEventListener('pointercancel', endUse);
  // The last finger is off the screen: nothing can still be held (some phones lose the "let go" of a button that was
  // hidden under the finger, and the stick would then stay dead).
  const allUp = e => {
    if (e.touches.length) return;
    I.held.atk = I.held.use = false; I.aimStick.id = null; I.aimStick.dragged = false; I.toss.id = null; I.toss.dragged = false;
    if (I.stick.id !== null) { I.stick.id = null; I.stick.x = I.stick.y = 0; rest(); }
    for (const el of [atk, ui.useBtn, ui.fireBtn, ui.spellBtn]) if (el) el.classList.remove('on', 'aim', 'cancel');
    aimKnob.style.transform = '';
  };
  addEventListener('touchend', allUp); addEventListener('touchcancel', allUp);
}

function setMode(m) {
  if (Input.mode === m) return;
  Input.mode = m;
  document.body.classList.toggle('touch', m === 'touch');
}

const STICK_R = 46, SPRINT_AT = 1.02, DRAG_NEAR = 18, DRAG_FAR = 30;

// THE MORTAR: you're at it (your act is 'man': combat.js), and it takes a spot, not only a direction.
//   phone   its own big button, where the red one was: drag from it, the way you drag, and the further the further off (all the way at SPOT_FULL
//           px, which fits round the button on the smallest phones). Back on the button calls it off. A tap: at the best target.
//   mouse   the ring is under the pointer the whole time you're at it: click (or R) and it goes there.
//   keys    the ring is on the target it picked: J or R fires.
// Walk, roll or E (Leave) and you're off it.
const SPOT_FULL = 100, GUN = BUILDINGS.mortar;
export const atMortar = me => (me && me.alive && me.act && me.act.type === 'man' ? me.act : null);
function dragSpot(S) { const d = Math.hypot(S.x, S.y) || 1, far = GUN.near + clamp((d - DRAG_NEAR) / (SPOT_FULL - DRAG_NEAR), 0, 1) * (GUN.range - GUN.near); return { x: (S.x / d) * far, y: (S.y / d) * far }; }
// A finger rolls a little as it lifts: where it was a moment before is where it was aiming.
function steady(S) {
  const now = performance.now(); let o = null;
  for (const p of S.trail) if (!o || now - p[0] >= 50) o = p;
  if (o && Math.hypot(o[1] - S.x, o[2] - S.y) < 14) { S.x = o[1]; S.y = o[2]; }
}
// The spot being aimed at now (null: none, or it's being called off). Asked again every frame, so the ring glides.
export function mortarSpot(m, me, toWorld) {
  const S = Input.toss, a = atMortar(me), touch = S.id !== null && S.act === 'cast'; let to;
  if (!a || Input.build.on || (Input.mode === 'touch' && !touch)) return null;
  if (touch && S.dragged) { if (Math.hypot(S.x, S.y) <= DRAG_NEAR) return null; const o = dragSpot(S); to = { x: a.x + o.x, y: a.y + o.y }; }
  else if (!touch && Input.mode === 'mouse' && Input.mouse.t > 0) to = toWorld(Input.mouse.x, Input.mouse.y);
  else to = S.auto;
  return to ? mortarReach(m, a.x, a.y, to, me.aim) : null;
}
// Where it goes when you don't aim it: the nearest enemy on the screen it reaches, rather where several stand together, and half of the way
// they'll have gone by the time it lands (all the way missed more: people turn). Nobody: some way off, the way you face.
export function autoSpot(m, me, view) {
  const at = atMortar(me) || me, lead = GUN.air * 0.5 + Input.lag; let best = null, bs = Infinity;
  const foes = m.fighters.filter(g => g.alive && g.team !== me.team && !hiddenFrom(m, g, me) && !(view && (g.x < view.x0 || g.x > view.x1 || g.y < view.y0 || g.y > view.y1)));
  for (const g of foes) {
    const v = velocity(g), x = g.x + v.vx * lead, y = g.y + v.vy * lead, d = Math.hypot(x - at.x, y - at.y); if (d > GUN.range + GUN.r * 0.4 || d < GUN.near - GUN.r * 0.6) continue;
    const s = d - 30 * foes.filter(o => o !== g && Math.hypot(o.x - g.x, o.y - g.y) < GUN.r).length;
    if (s < bs) { bs = s; best = { x, y }; }
  }
  return best || { x: at.x + Math.cos(Input.face) * GUN.range * 0.6, y: at.y + Math.sin(Input.face) * GUN.range * 0.6 };
}

// The aim lock: the nearest enemy worth aiming at (in reach, on screen, not hidden), the one you face winning a close
// call. Once locked, it stays on them while they're in reach (a little past it, so it doesn't flicker at the edge)
// and only moves to someone clearly closer: you know who the red button goes for.
export function autoAim(m, me, facing, view, lockId = 0) {
  const W = WEAPONS[weaponOf(me).w], range = W.kind === 'bow' ? 270 : W.reach + 60;
  let best = null, bs = Infinity, bd = 0, cur = null, cd = 0;
  for (const g of bodies(m)) {
    if (!g.alive || g.team === me.team || hiddenFrom(m, g, me)) continue;
    if (view && (g.x < view.x0 || g.x > view.x1 || g.y - 10 < view.y0 || g.y > view.y1)) continue;
    const d = Math.hypot(g.x - me.x, g.y - me.y);
    if (g.id === lockId && d <= range * 1.15) { cur = g; cd = d; }
    if (d > range) continue;
    const da = Math.abs(((angTo(me.x, me.y, g.x, g.y) - facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const s = d + da * 40 + (g.empty ? 80 : 0);           // (a Golem nobody is in: only with nobody else about)
    if (s < bs) { bs = s; best = g; bd = d; }
  }
  if (cur && (!best || best === cur || bd > cd * 0.6)) return cur;
  return best;
}

// Pointing and clicking: an attack that's nearly on an enemy is helped the rest of the way. `still`: the pointer has been left alone for half a
// second (on a trackpad, because your fingers are on the keys or clicking). Never far: you have to point at them, and a bow only goes part of
// the way and leads them by half, so hitting someone who dodges is still up to you. Gives the aim, and whom it helped with (0: nobody).
export const AIM_HELP = { blade: [0.2, 0.7], bow: [0.08, 0.17], pull: 0.8, lead: 0.5 };   // (either side, in radians: pointing, and left alone)
export function aimHelp(m, me, ang, still, view) {
  const W = WEAPONS[weaponOf(me).w], bow = W.kind === 'bow', range = bow ? 270 : W.reach + 14, cone = (bow ? AIM_HELP.bow : AIM_HELP.blade)[still ? 1 : 0];
  let best = null, bs = cone;
  for (const g of bodies(m)) {
    if (!g.alive || g.empty || g.team === me.team || hiddenFrom(m, g, me)) continue;
    if (view && (g.x < view.x0 || g.x > view.x1 || g.y - 10 < view.y0 || g.y > view.y1)) continue;
    if (Math.hypot(g.x - me.x, g.y - me.y) > range + (g.mech ? g.r : 0) || (bow && !lineClear(m.map, me.x, me.y, g.x, g.y, me.team))) continue;
    const da = turnTo(ang, bow ? leadAim(me, g, AIM_HELP.lead) : leadAim(me, g));
    if (Math.abs(da) < bs) { bs = Math.abs(da); best = { id: g.id, da }; }
  }
  return best ? { id: best.id, aim: ang + best.da * (bow ? AIM_HELP.pull : 1) } : { id: 0, aim: ang };
}
const turnTo = (a, b) => ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

// With no enemy to lock onto, a swing goes for what's next to you that it can hit: a tree, a rock, an enemy piece (the
// one you face first). Fists and blades only. Gives the aim, or null.
function hitAssist(m, me, facing) {
  const W = WEAPONS[weaponOf(me).w];
  if (W.kind === 'bow') return null;
  // (as updateSwing in combat.js looks for them: from just above your feet, out to a little past the blade)
  const TS = m.map.tile, n = m.map.n, reach = Math.min(W.reach, 22) + 2, r = Math.ceil(reach / TS) + 1, ox = me.x, oy = me.y - 4;
  const cx = Math.floor(ox / TS), cy = Math.floor(oy / TS);
  let best = null, bs = Infinity;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (x < 0 || y < 0 || x >= n || y >= n) continue;
    const tile = m.map.tiles[y * n + x], b = pieceAt(m, x, y);
    if (!(tile === T.TREE || tile === T.ROCK || (b && b.team !== me.team))) continue;
    // how far along the line to the tile's middle the swing meets it (its probes follow that line: a tile whose corner
    // is close but whose middle is round a bend would be missed)
    const an = Math.atan2((y + 0.5) * TS - oy, (x + 0.5) * TS - ox), c = Math.cos(an), sn = Math.sin(an);
    const slab = (o, v, lo, hi) => (Math.abs(v) < 1e-9 ? (o >= lo && o <= hi ? [-Infinity, Infinity] : [Infinity, -Infinity]) : [Math.min((lo - o) / v, (hi - o) / v), Math.max((lo - o) / v, (hi - o) / v)]);
    const [ax0, ax1] = slab(ox, c, x * TS, (x + 1) * TS), [ay0, ay1] = slab(oy, sn, y * TS, (y + 1) * TS);
    const d = Math.max(0, ax0, ay0);
    if (d > Math.min(ax1, ay1) || d > reach) continue;
    const da = Math.abs(((an - facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const s = d + da * 10;
    if (s < bs) { bs = s; best = an; }
  }
  return best;
}

// How fast a fighter is going, from where they've been seen over the last moment (real time: online, positions come
// 20 times a second, so a fighter's last step says little).
const trail = new Map();
function velocity(g) {
  const now = performance.now() / 1000;
  let h = trail.get(g.id);
  if (!h || !h.length || now - h[h.length - 1].t > 0.5) trail.set(g.id, h = []);
  if (!h.length || now - h[h.length - 1].t >= 0.03) { h.push({ x: g.x, y: g.y, t: now }); if (h.length > 10) h.shift(); }
  let o = h[0];
  for (const p of h) if (now - p.t >= 0.12) o = p;      // the newest sample at least 0.12 s old (else the oldest)
  const dt = now - o.t;
  return dt > 0.05 ? { vx: (g.x - o.x) / dt, vy: (g.y - o.y) / dt } : { vx: 0, vy: 0 };
}
// Where to aim at a target: with a bow, where they'll be when the arrow gets there (it flies faster the longer it's
// drawn, as in fireArrow); with a blade, a touch ahead.
function leadAim(me, t, part = 1) {
  const W = WEAPONS[weaponOf(me).w], v = velocity(t);
  let lead = 0;
  if (W.kind === 'bow') {
    const B = WEAPONS.bow, frac = me.act && me.act.type === 'draw' ? clamp(me.act.t / B.drawTime, 0, 1) : 0, speed = B.minSpeed + (B.maxSpeed - B.minSpeed) * frac;
    lead = Math.hypot(t.x - me.x, t.y - me.y) / speed;
    lead = Math.min(0.9, Math.hypot(t.x + v.vx * lead - me.x, t.y + v.vy * lead - me.y) / speed);   // once more, from where they'll be
  }
  else lead = 0.05;
  lead = (lead + Input.lag) * part;
  return Math.atan2(t.y + v.vy * lead - me.y, t.x + v.vx * lead - me.x);
}

// Where a firebomb or spell goes when you don't aim it yourself (a tap on its button, or keys only): someone it can hit
// (led a little, as they move), else the nearest enemy piece in reach, else the way you face. A blink goes the way you
// last walked, never into whoever the red button is locked onto.
export function tossAim(m, me, act, view) {
  const s = act === 'fire' ? 'fire' : spellOf(me), F = m.cfg.build.fire, B = SPELLS[s === 'bolt' ? 'bolt' : 'fireball'];
  if (s !== 'fire' && s !== 'fireball' && s !== 'bolt') return Input.face;
  // (a jar flies over people and lands a set way off: someone near that spot. A fireball bursts on whoever it meets.)
  const jar = s === 'fire', speed = jar ? F.speed : B.speed, far = jar ? F.throw + F.radius : B.range - 10, near = jar ? F.throw - F.radius - 8 : 0;
  let best = null, bs = Infinity;
  for (const g of m.fighters) {
    if (!g.alive || g.team === me.team || hiddenFrom(m, g, me)) continue;
    if (view && (g.x < view.x0 || g.x > view.x1 || g.y - 10 < view.y0 || g.y > view.y1)) continue;
    const v = velocity(g), d0 = Math.hypot(g.x - me.x, g.y - me.y), ahead = d0 / speed + Input.lag + (s === 'bolt' ? B.windup : 0), x = g.x + v.vx * ahead, y = g.y + v.vy * ahead, d = Math.hypot(x - me.x, y - me.y);
    if (d > far || d < near || !lineClear(m.map, me.x, me.y, x, y, me.team)) continue;
    const k = jar ? Math.abs(d - F.throw) : d;
    if (k < bs) { bs = k; best = Math.atan2(y - me.y, x - me.x); }
  }
  if (best !== null) return best;
  const TS = m.map.tile, reach = jar ? F.throw + 6 : 170;
  for (const b of Object.values(m.builds)) {
    if (b.team === me.team) continue;
    const h = (sizeOf(b.kind) * TS) / 2, x = b.tx * TS + h, y = b.ty * TS + h, d = Math.hypot(x - me.x, y - me.y) - h;
    const turn = Math.abs(((Math.atan2(y - me.y, x - me.x) - Input.face + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (d < reach && d + turn * 20 < bs) { bs = d + turn * 20; best = Math.atan2(y - me.y, x - me.x); }
  }
  return best === null ? Input.face : best;
}

// Auto-lock building: on keys only (no mouse moving), or on a phone when you haven't tapped a spot, the preview locks
// onto the best spot in reach that follows your walls (shared/autobuild.js), and a number key or Place builds it.
export const buildLocking = () => Input.build.on && !(Input.mode === 'mouse' && Input.mouse.t > 0) && !(Input.mode === 'touch' && Input.build.target);
export function buildLock(m, me) {
  const B = Input.build;
  if (!buildLocking()) return (B.lock = null);
  const key = m.time + B.piece + Math.round(Input.face * 8);
  if (B.lockKey !== key) {
    B.lockKey = key;
    const list = autoSpots(m, me, B.piece, Input.face, 6), pin = B.pin;
    // a spot picked with Next stays picked while it's still one of the best few (built, or out of reach: back to the best)
    const kept = pin && pin.piece === B.piece ? list.find(s => s.tx === pin.tx && s.ty === pin.ty) : null;
    if (!kept) B.pin = null;
    B.lock = kept || list[0] || null; B.spots = list;
  }
  return B.lock;
}
// Next (phones): the preview steps to the next of the best spots, round and round. After a tap on the ground it goes
// back to the best one.
export function nextSpot() {
  const B = Input.build;
  if (!B.on) return;
  B.sel = null;
  if (B.target) { B.target = null; B.tap = null; B.pin = null; B.lockKey = null; return; }
  const list = B.spots || [];
  if (list.length < 2) { if (Input.onNoSpot && !list.length) Input.onNoSpot(B.piece); return; }
  const i = B.lock ? list.findIndex(s => s.tx === B.lock.tx && s.ty === B.lock.ty) : -1, n = list[(i + 1) % list.length];
  B.pin = { tx: n.tx, ty: n.ty, piece: B.piece }; B.lockKey = null;
}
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
    if (d > SPRINT_AT) sprint = true;                    // pushed all the way out: sprint
  }
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  b.mx = mx; b.my = my; b.sprint = sprint;
  if (ml > 0.1) I.face = Math.atan2(my, mx);

  const latch = I.latch;
  // At a mortar, everything that attacks or casts fires it, and nothing else does anything.
  const gun = I.build.on ? null : atMortar(me);
  I.spotSpell = !!gun; I.aimedSpell = I.spotSpell || ['fireball', 'blink', 'bolt'].includes(spellOf(me));
  if (gun) { if (latch.atk || latch.cast) latch.cast = 'gun'; for (const k of ['atk', 'swap', 'heal', 'fire', 'call', 'upgrade']) latch[k] = false; }
  // A press that comes a moment too early (in the middle of a swing, still in a roll) waits for its moment, up to 0.3 s.
  const a = me.act, busy = me.rollT > 0 || (a && a.type === 'swing' && a.t >= WEAPONS[a.w].windup), W = I.wait;
  for (const [k, no] of [['roll', busy || me.rollCd > -0.034], ['swap', busy], ['heal', busy || a]]) {
    if (latch[k] && no) { W[k] = { t: m.time, v: latch[k] }; latch[k] = false; }
    else if (W[k] && (!no || m.time - W[k].t > 0.3 || m.time < W[k].t)) { if (Math.abs(m.time - W[k].t) < 0.6) latch[k] = latch[k] || W[k].v; delete W[k]; }   // (older: you fell since)
  }
  // (the same for a tapped swing: it follows straight on. A held button does that by itself.)
  const canHit = !a && !(me.cd > 0 || me.swapCd > 0 || me.rollT > 0 || me.rollCd > 0);
  if (latch.atk && !I.build.on && !canHit && WEAPONS[weaponOf(me).w].kind === 'melee' && !(a && (a.type === 'use' || a.type === 'open'))) W.atk = m.time;
  else if (W.atk !== undefined && (canHit || Math.abs(m.time - W.atk) > 0.3)) { if (canHit) I.atkT = m.time + 0.05; delete W.atk; }
  b.upgrade = !!latch.upgrade || I.held.upgrade;
  b.roll = !!latch.roll; b.swap = !!latch.swap; b.heal = latch.heal || false; b.call = !!latch.call;
  b.use = I.held.use || k('use') || !!latch.use;
  // In build mode the attack button places the piece. Held, it lays a straight line: the first move picks a row or a
  // column, every tile along it is filled in (even when the pointer jumps ahead), and spots that can't take a piece are
  // skipped quietly. Pieces join up with their neighbours by themselves.
  // With a mouse or touchpad there's a way without holding: place a wall, then point further along the same row or
  // column and the line between shows; click and it's built (a touchpad makes holding and dragging awkward).
  // One of your pieces at a point on the screen (for the panel: held finger, right click), or null.
  const yours = (x, y) => { const w = toWorld(x, y), p = pieceAt(m, Math.floor(w.x / m.map.tile), Math.floor(w.y / m.map.tile)); return p && p.team === me.team && p.kind !== 'hearth' ? p : null; };
  I.ownAt = yours;
  I.toWorldNow = toWorld;
  const D = I.build.draw;
  if (D && !I.build.on) { I.build.draw = null; if (I.holdDone) I.holdDone(); }
  else if (D) {                                            // a finger on the ground, building (see bindInput)
    const B = I.build, TS = m.map.tile, size = sizeOf(B.piece), half = ((size - 1) * TS) / 2, lineable = B.piece === 'wall' || B.piece === 'stone';
    const w0 = D.w0 || toWorld(D.x0, D.y0), w = toWorld(D.x, D.y);
    const t0 = [Math.floor((w0.x - half) / TS), Math.floor((w0.y - half) / TS)], t1 = [Math.floor((w.x - half) / TS), Math.floor((w.y - half) / TS)];
    if (!D.moved && !D.sel && D.own !== null && performance.now() / 1000 - D.t0 >= 0.45) {   // held still on one of yours: its panel
      const p = yours(D.x0, D.y0);
      if (p && p.id === D.own) { B.sel = { tx: p.tx, ty: p.ty }; D.sel = true; }
      if (I.holdDone) I.holdDone();
    }
    let line = null;
    if (D.moved && lineable) {                             // a straight line from where the finger landed, along the longer way
      const dx = t1[0] - t0[0], dy = t1[1] - t0[1], n = Math.min(16, Math.max(Math.abs(dx), Math.abs(dy))), alongX = Math.abs(dx) >= Math.abs(dy);
      line = [];
      for (let i = 0; i <= n; i++) line.push(alongX ? [t0[0] + Math.sign(dx) * i, t0[1]] : [t0[0], t0[1] + Math.sign(dy) * i]);
    }
    B.drawPlan = line && line.length > 1 ? line : null; B.drawFrom = t0;
    B.target = D.sel ? null : line ? null : { x: (D.moved ? w : w0).x, y: (D.moved ? w : w0).y };   // the preview under the finger
    if (D.up) {
      I.build.draw = null; B.drawPlan = null; B.target = null;
      if (!D.cancel && !D.sel) {
        const tiles = line || [D.moved ? t1 : t0];
        B.drawQ = tiles.map(([x, y]) => [x, y, tiles.length === 1]);   // one piece says why it won't go; a line skips quietly
        B.sel = null;
      }
    }
  }
  // what a tap or a drawn line asked for: one piece a tick (spots that are yours already, or can't take one, are passed by)
  if (I.build.on && I.build.drawQ && I.build.drawQ.length) {
    const B = I.build;
    while (B.drawQ.length) {
      const [qx, qy, say] = B.drawQ.shift(), own = pieceAt(m, qx, qy);
      if (own && own.team === me.team && !replaces(B.piece, own.kind) && !(B.piece === 'armory' && own.kind === 'armory')) continue;
      if (say || buildCheck(m, me, B.piece, qx, qy).ok) { b.build = { kind: B.piece, tx: qx, ty: qy }; break; }
    }
  } else if (I.build.drawQ && !I.build.on) I.build.drawQ = null;
  if (I.build.rclick) {                                    // right click: one of yours opens its panel; elsewhere, stop building
    const p = yours(I.build.rclick.x, I.build.rclick.y); I.build.rclick = null;
    if (p) I.build.sel = I.build.sel && I.build.sel.tx === p.tx && I.build.sel.ty === p.ty ? null : { tx: p.tx, ty: p.ty };
    else if (I.build.on) setBuild(false);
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
    // (Clicking or placing on one of your own pieces doesn't open its panel any more: that's a held finger or a right
    // click. A line started on one of your walls just carries on from it.)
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
    B.cur = B.anchor && B.anchor !== 'plan' ? [tx, ty] : null;
    while (B.queue.length) {
      const [qx, qy, first] = B.queue.shift();
      const own = pieceAt(m, qx, qy), already = own && own.team === me.team && !replaces(B.piece, own.kind) && !(B.piece === 'armory' && own.kind === 'armory');
      if ((first && !already) || buildCheck(m, me, B.piece, qx, qy).ok) { b.build = { kind: B.piece, tx: qx, ty: qy }; break; }   // (the first spot says why it won't take a piece, unless it's yours already)
    }
  } else b.atk = !gun && (I.held.atk || k('atk') || !!latch.atk || Math.abs(I.atkT - m.time) < 0.05);
  I.latch = {};

  const info = I.aimInfo, S = I.aimStick;
  info.manual = false; info.dragging = false; info.target = 0;
  if (I.mode === 'mouse' && I.mouse.t > 0) {
    const w = toWorld(I.mouse.x, I.mouse.y);
    b.aim = Math.atan2(w.y - (me.y - 6), w.x - me.x); info.manual = true; info.lock = 0;
    if (!I.build.on && !gun && (b.atk || (me.act && (me.act.type === 'draw' || (me.act.ch && !me.act.struck))))) {   // (a bow, or a mace, is let go on the tick after the button)
      const a0 = toWorld(0, 0), a1 = toWorld(I.vw, I.vh), h = aimHelp(m, me, b.aim, performance.now() / 1000 - I.mouse.moveT > 0.5, { x0: a0.x, y0: a0.y, x1: a1.x, y1: a1.y });
      b.aim = h.aim; info.target = h.id;
    }
  } else if (I.mode === 'touch' && S.id !== null && S.dragged) {
    b.aim = Math.atan2(S.y, S.x); info.manual = true; info.dragging = true; info.lock = 0;
  } else if (I.mode === 'touch' && S.release !== null) {
    b.aim = S.release; info.manual = true; info.lock = 0;          // the moment you let go of a drag (a drawn bow fires this way)
  } else {
    const a0 = toWorld(0, 0), a1 = toWorld(I.vw, I.vh), view = { x0: a0.x + 4, y0: a0.y + 4, x1: a1.x - 4, y1: a1.y - 4 };
    const t = I.build.on || gun ? null : autoAim(m, me, ml > 0.1 ? I.face : me.aim, view, info.lock);
    info.lock = t ? t.id : 0;
    const attacking = b.atk || I.held.atk;
    const running = sprint && ml > 0.1 && !attacking && !me.act && !me.mech && me.stamina > 0 && !me.exhausted;   // (a run is face first; to back away facing them, walk)
    if (t && !running && (attacking || I.mode !== 'touch' || Math.hypot(t.x - me.x, t.y - me.y) < 200)) b.aim = leadAim(me, t);
    else {
      b.aim = ml > 0.1 ? I.face : me.aim;
      const h = !t && attacking && ml <= 0.1 && !I.build.on ? hitAssist(m, me, b.aim) : null;   // standing still: the tree, rock or wall beside you
      if (h !== null) b.aim = h;
    }
    info.target = t ? t.id : 0;
    // A roll standing still goes away from whoever you're locked onto (it went the way you aim: straight into them).
    if (b.roll && ml <= 0.2 && t) { I.back = { t: m.time, a: Math.atan2(me.y - t.y, me.x - t.x) }; }
  }
  if (I.back && Math.abs(m.time - I.back.t) < 0.08) { if (ml <= 0.2) { b.mx = Math.cos(I.back.a); b.my = Math.sin(I.back.a); } } else I.back = null;
  S.release = null;
  // Firebomb and spell: aimed by a drag from their button, by the mouse, or by tossAim. One thrown a moment too early
  // waits like the other presses, and the aim holds for a moment so it goes out together with the throw.
  const Z = I.toss, spot = I.spotSpell;
  if (spot) {                                              // (the target it picks by itself, eased: they never walk quite evenly)
    const p0 = toWorld(0, 0), p1 = toWorld(I.vw, I.vh), at = autoSpot(m, me, { x0: p0.x, y0: p0.y, x1: p1.x, y1: p1.y }), A = Z.auto;
    Z.auto = A && Math.hypot(at.x - A.x, at.y - A.y) < 40 ? { x: A.x + (at.x - A.x) * 0.3, y: A.y + (at.y - A.y) * 0.3 } : at;
  } else Z.auto = null;
  const early = latch.fire || latch.cast;
  if (Z.go) { const o = Z.go.off; Z.q = { act: Z.go.act, aim: Z.go.aim, to: o && spot ? { x: gun.x + o.x, y: gun.y + o.y } : null, gun: spot, t: m.time, sent: false }; Z.go = null; }
  else if (early) { const act = latch.fire ? 'fire' : 'cast'; Z.q = { act, aim: (I.mode === 'mouse' && !spot) || (act === 'cast' && !I.aimedSpell) ? undefined : null, to: spot ? mortarSpot(m, me, toWorld) : null, gun: spot, t: m.time, sent: false }; }
  if (Z.q && (Math.abs(m.time - Z.q.t) > 1.6 || !!Z.q.gun !== spot)) Z.q = null;       // (you fell since, or got off the mortar)
  const q = Z.q;
  if (q) {
    // (a mortar that's all but ready: it goes the moment it is; else the press is dropped)
    const wait = spot ? gun.ready + 0.03 - m.time : 0;
    if (spot && !q.sent && wait > 0.35) { Z.q = null; if (I.onNotReady) I.onNotReady(); }
    else if (!q.sent && (spot ? wait <= 0 : !(busy || a) || m.time - q.t > (me.mech ? 1.4 : 0.3))) {   // (a Golem's slam takes that long)
      if (spot) {
        q.to = mortarReach(m, gun.x, gun.y, q.to || Z.auto, me.aim);
        q.aim = Math.atan2(q.to.y - me.y, q.to.x - me.x); b.to = { x: Math.round(q.to.x * 10) / 10, y: Math.round(q.to.y * 10) / 10 };
      }
      if (q.aim === null) { const p0 = toWorld(0, 0), p1 = toWorld(I.vw, I.vh); q.aim = tossAim(m, me, q.act, { x0: p0.x, y0: p0.y, x1: p1.x, y1: p1.y }); }
      b[q.act] = true; q.sent = true; q.t = m.time;
    }
    if (q.sent && q.aim !== undefined) b.aim = q.aim;
    if ((q.sent && m.time - q.t > 0.1) || m.time < q.t) Z.q = null;
  }
  info.toss = null;
  const at = mortarSpot(m, me, toWorld);
  if (at) {
    info.toss = { act: 'cast', angle: Math.atan2(at.y - me.y, at.x - me.x), spot: at, from: gun, wait: Math.max(0, gun.ready - m.time) };
    if (!q) b.aim = info.toss.angle;
  } else if (!(spot && Z.act === 'cast') && Z.id !== null && Z.dragged && Math.hypot(Z.x, Z.y) > DRAG_NEAR) {
    const an = Math.atan2(Z.y, Z.x); info.toss = { act: Z.act, angle: an };
    if (!b.atk && !q) b.aim = an;                          // (you turn to face it)
  }
  info.angle = b.aim;
  return b;
}
export { BUILD_MENU };
