// COMBAT: swings, arrows, rolls, sprinting and stamina, healing, firebombs, damage, deaths, coins.
// Everything a fighter does with their buttons, except opening things and building (match.js, build.js).

import { WEAPONS, RARITY, ITEMS, PIECES, BUILDINGS, SPELLS } from './data.js';
import { clamp, lerp, angTo, angDiff, segDist2 } from './util.js';
import { firstBlock, lineClear, tileAt, bodies, propAt, solidAt } from './physics.js';
import { T } from './map.js';
import { spawnLoot } from './loot.js';
import { emit } from './events.js';
import { rnd } from './rng.js';
import { pieceAt, pieceDamage, damagePiece, startFire } from './build.js';
import { hitNature, fell } from './nature.js';
import { hurtMech } from './mech.js';

export { emit };
const SLAM = { w: 'slam', r: 0 };
export const weaponOf = f => (f.mech ? SLAM : f.weapons[f.slot] || { w: 'fists', r: 0 });
// The spell in hand: a scroll, or a Golem's fire blast.
export const spellOf = f => (f.mech ? 'bolt' : f.spell);
export const NO_INPUT = { mx: 0, my: 0, aim: undefined, atk: false, roll: false, sprint: false, use: false, swap: false, heal: false, call: false, fire: false, cast: false, build: null };
export const rolling = f => f.rollT > 0;
// The part of a roll where nothing can hurt you.
export function rollSafe(m, f) {
  if (f.rollT <= 0) return false;
  const age = m.cfg.fighter.rollTime - f.rollT, [a, b] = m.cfg.fighter.rollSafe;
  return age >= a && age <= b;
}

// Is `target` hidden from `viewer` (someone in a bush, not close, not just attacking or hit)?
export function hiddenFrom(m, target, viewer) {
  if (!target.inBush || target.mech || m.time < target.revealT) return false;
  if (viewer && viewer.team === target.team) return false;
  if (viewer && Math.hypot(viewer.x - target.x, viewer.y - target.y) < m.cfg.fighter.bushSeeRange) return false;
  return true;
}
export function gainCoins(m, f, n, why) {
  if (n <= 0) return;
  f.coins += n; f.coinsEarned += n;
  emit(m, 'coins', { id: f.id, amount: n, why });
}

// Out of any fight: nobody has hurt them, nor they anybody, for a while. Sprinting costs much less then.
export const calm = (m, f) => m.time - Math.max(f.hurtT, f.fightT ?? -99) > m.cfg.fighter.calm;

// The buttons one fighter pressed this tick: aim, roll, sprint, swap, heal, firebombs, attack.
export function actFighter(m, f, I, dt) {
  const C = m.cfg.fighter, P = f.prev, pressed = k => !!I[k] && !P[k];
  f.swapCd -= dt; f.cd -= dt; f.rollCd -= dt;
  if (f.act && f.act.type === 'blast') f.aim += clamp(angDiff(f.aim, f.act.aim), -m.cfg.mech.windTurn * dt, m.cfg.mech.windTurn * dt);   // (charging: round to where you aimed when you pressed)
  else if (f.act && f.act.type === 'spell') f.aim = f.act.aim;
  else if (typeof I.aim === 'number' && Number.isFinite(I.aim)) {
    const M = m.cfg.mech, most = f.mech ? (!f.act ? M.turn : f.act.struck ? M.slamTurn : M.windTurn) * dt : Infinity;   // (a Golem takes time to turn, most of all just after a slam: that's when you get behind it)
    f.aim = f.mech ? f.aim + clamp(angDiff(f.aim, I.aim), -most, most) : I.aim;
  }
  let mx = +I.mx || 0, my = +I.my || 0;
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  f.mx = mx; f.my = my;
  if (m.phase === 'countdown') { f.mx = f.my = 0; f.sprinting = false; return; }

  if (f.mech) {                                             // driving a Golem: walk, slam, and a fire blast now and then
    f.sprinting = false;
    if (I.atk && !f.act && f.cd <= 0) { f.act = { type: 'swing', w: 'slam', r: 0, t: 0, aim: f.aim, struck: false, hit: [], tiles: [], side: f.swings++ % 2 }; emit(m, 'raise', { id: f.id }); }
    if (pressed('cast') && !f.act && m.time >= f.mech.boltT) { f.act = { type: 'blast', t: 0, aim: Number.isFinite(I.aim) ? I.aim : f.aim, struck: false }; emit(m, 'charge', { id: f.id }); }
    if (f.act && f.act.type === 'blast') updateBlast(m, f, dt); else if (f.act) updateSwing(m, f, dt);
    return;
  }
  if (f.act && f.act.type === 'man') { useMortar(m, f, I, pressed, ml, dt); if (f.act) return; }   // (off it: the same press rolls, or walks on)
  const a = f.act, W = weaponOf(f), D = WEAPONS[W.w];
  const committed = a && a.type === 'swing' && a.t >= WEAPONS[a.w].windup;   // past the windup, a swing can't be cancelled

  // Roll: costs stamina, can't be done while exhausted, and the first part of it can't be hurt.
  if (pressed('roll') && f.rollT <= 0 && f.rollCd <= -0.05 && !f.exhausted && f.stamina > 0 && !committed) {
    if (a) cancelAct(m, f);
    const dir = ml > 0.2 ? Math.atan2(my, mx) : f.aim;
    f.rdx = Math.cos(dir); f.rdy = Math.sin(dir);
    f.rollT = C.rollTime; f.sprinting = false;
    useStamina(m, f, C.rollCost);
    emit(m, 'roll', { id: f.id });
  }
  if (f.rollT > 0) { f.rollT -= dt; if (f.rollT <= 0) f.rollCd = C.rollRecover; }
  // Sprint: held, while moving, with stamina left, not attacking.
  f.sprinting = !!I.sprint && ml > 0.3 && !f.exhausted && f.stamina > 0 && !f.act && f.rollT <= 0;
  if (f.sprinting) useStamina(m, f, (calm(m, f) ? C.sprintEasy : C.sprintCost) * dt);
  // Stamina comes back a moment after you stop using it. Run it dry and you're exhausted until it refills a way.
  if (!f.sprinting && f.rollT <= 0 && m.time - f.staminaT > C.regenDelay) f.stamina = Math.min(f.maxStamina, f.stamina + C.staminaRegen * dt);
  if (f.exhausted && f.stamina >= C.exhaustedUntil) f.exhausted = false;

  if (pressed('swap') && !committed && f.rollT <= 0) {
    if (f.act && f.act.type !== 'use') cancelAct(m, f);
    f.slot ^= 1; f.swapCd = C.swapTime;
    emit(m, 'swap', { id: f.id });
  }
  if (pressed('heal') && !f.act && f.rollT <= 0) startHeal(m, f, I.heal);
  if (pressed('fire') && !f.act && f.rollT <= 0) throwFire(m, f);
  if (pressed('cast') && f.spell && !f.act && f.rollT <= 0) {
    if (f.spell !== 'fireball') castSpell(m, f);
    else { f.act = { type: 'spell', t: 0, aim: f.aim }; f.shieldT = 0; f.sprinting = false; emit(m, 'charge', { id: f.id, s: 'fireball' }); }   // (gathers first, and goes where you aimed when you pressed; a roll or a swap calls it off, and the scroll is kept)
  }

  // Attacking stops healing and opening, and ends the shield you come back with.
  if (I.atk && f.act && (f.act.type === 'use' || f.act.type === 'open')) cancelAct(m, f);
  const ready = !f.act && f.cd <= 0 && f.swapCd <= 0 && f.rollT <= 0 && f.rollCd <= 0;
  if (D.kind === 'melee') {
    if (I.atk && ready) { f.act = { type: 'swing', w: W.w, r: W.r, t: 0, aim: f.aim, struck: false, hit: [], tiles: [], side: (f.swings++ % 2), run: Math.hypot(f.wx || 0, f.wy || 0) > C.speed * 1.3 }; f.shieldT = 0; f.sprinting = false; }
  } else if (D.kind === 'bow') {
    if (I.atk && ready) { f.act = { type: 'draw', w: W.w, r: W.r, t: 0 }; f.shieldT = 0; f.sprinting = false; emit(m, 'draw', { id: f.id }); }
    if (f.act && f.act.type === 'draw') {
      f.act.t += dt;
      if (!I.atk) fireArrow(m, f, f.act, clamp(f.act.t / D.drawTime, 0, 1));
    }
  }
  if (f.act && f.act.type === 'swing') updateSwing(m, f, dt, !!I.atk);
  if (f.act && f.act.type === 'spell') {
    const S = SPELLS.fireball; f.act.t += dt;
    if (f.act.t >= S.windup) { f.act = null; f.cd = Math.max(f.cd, 0.2); if (f.spell === 'fireball') { castSpell(m, f); f.vx -= Math.cos(f.aim) * S.kick; f.vy -= Math.sin(f.aim) * S.kick; } }
  }
  if (f.act && f.act.type === 'use') { f.act.t += dt; if (f.act.t >= f.act.dur) finishHeal(m, f); }
}
function useStamina(m, f, n) {
  f.stamina = Math.max(0, f.stamina - n); f.staminaT = m.time;
  if (f.stamina <= 0 && !f.exhausted) { f.exhausted = true; f.sprinting = false; emit(m, 'exhausted', { id: f.id }); }
}

export function cancelAct(m, f) {
  const a = f.act;
  if (!a) return;
  if (a.type === 'open' && a.kind === 'drop') { const o = m.drops.find(d => d.id === a.id); if (o && o.by === f.id) o.by = 0; }
  f.act = null;
}

// How much of its blow a swing carries: 1, or up to charge.mul for a mace held all the way.
export const chargeOf = a => { const C = WEAPONS[a.w].charge; return C && a.ch ? Math.min(1, a.ch / C.time) : 0; };
const power = a => 1 + (WEAPONS[a.w].charge ? (WEAPONS[a.w].charge.mul - 1) * chargeOf(a) : 0);
function updateSwing(m, f, dt, held) {
  const a = f.act, D = WEAPONS[a.w], C = D.charge;
  a.t += dt;
  if (C && !a.off && a.t >= D.windup - C.lash) {            // a mace at the top: it waits there while you hold, and goes where you aim as you let go
    if (held && (a.ch || 0) < C.time + C.hold) { const was = a.ch || 0; a.ch = was + dt; a.t = D.windup - C.lash; if (was < C.time && a.ch >= C.time) emit(m, 'charged', { id: f.id }); }
    else { a.off = true; a.aim = f.aim; }
  }
  if (!a.struck && a.t >= D.windup) {                       // the swing lands: aim locks now, with a small step forward
    a.struck = true; if (!a.ch) a.aim = f.aim;
    f.vx += Math.cos(a.aim) * D.lunge; f.vy += Math.sin(a.aim) * D.lunge;
    f.revealT = m.time + m.cfg.fighter.revealTime;
    emit(m, 'swing', { id: f.id, w: a.w, aim: a.aim, side: a.side, pow: +chargeOf(a).toFixed(2) });
  }
  if (a.struck && a.t <= D.windup + D.active + dt * 0.5) meleeHits(m, f, a, D);
  if (a.t >= D.windup + D.active + D.recover) f.act = null;
}

// WHERE THEY WERE WHEN YOU SAW THEM. Online, people are on your screen a moment in the past: a blow counts where you saw them, so on a slow line what looked like a hit is one. How many
// ticks back (f._back) is worked out from the tick your screen was showing (match.js), at most a fifth of a second; a roll still saves whoever makes it in time. Bots, and matches
// of your own, see everything as it is.
export const BACK_MOST = 12;
export function rememberPlaces(m) { if (!m.fighters.some(f => f._back)) return; const P = m._past || (m._past = []), at = new Map(); for (const g of bodies(m)) at.set(g.id, [g.x, g.y]); P[m.tick % (BACK_MOST + 1)] = { tick: m.tick, at }; }
function sawAt(m, g, back) { if (!back || !m._past) return g; const q = m._past[(((m.tick - back) % (BACK_MOST + 1)) + BACK_MOST + 1) % (BACK_MOST + 1)], p = q && q.tick === m.tick - back && q.at.get(g.id); return p && Math.hypot(p[0] - g.x, p[1] - g.y) < 40 ? { x: p[0], y: p[1] } : g; }

function meleeHits(m, f, a, D) {
  if (m.guess) return;                                    // (your own screen, ahead of the server: match.js guessTick)
  const struck = [];
  for (const g of bodies(m)) {
    if (!g.alive || g === f || g.team === f.team || a.hit.includes(g.id)) continue;
    const s = sawAt(m, g, f._back || 0), d = Math.hypot(s.x - f.x, s.y - f.y);
    const ang = angTo(f.x, f.y, s.x, s.y), inArc = Math.abs(angDiff(a.aim, ang)) <= D.arc / 2 + 0.3;
    // Rolled clear of a swing that would have caught you: that's a dodge too (once per swing).
    if (g.rollT > 0 && inArc && d > D.reach + g.r && d < D.reach + g.r + 22 && !(a.dodged || (a.dodged = [])).includes(g.id)) { a.dodged.push(g.id); emit(m, 'dodge', { id: g.id, clear: true }); }
    if (d > D.reach + g.r) continue;
    if (Math.abs(angDiff(a.aim, ang)) > D.arc / 2 && d > f.r + g.r + 3) continue;
    if (!f.mech && !g.mech && !lineClear(m.map, f.x, f.y, s.x, s.y, f.team)) continue;     // no hitting through walls (your arrow slits are fine)
    a.hit.push(g.id);
    const far = D.tip && d >= D.reach * D.tip + g.r, push = far ? -D.hook : D.knock;   // (the scythe's outer half hooks)
    const dmg = D.dmg * RARITY[a.r].mult * (m.cfg.damageMul || 1) * power(a) * (far ? D.far : 1);
    if (!hurt(m, g, dmg, f, 'melee', a.w, Math.cos(ang) * push, Math.sin(ang) * push)) continue;
    if (far) a.hooked = true; f.hits++; struck.push(g);
    if (D.splash) emit(m, 'smash', { id: g.id, by: f.id, full: chargeOf(a) >= 1, x: g.x, y: g.y });
  }
  // The mace's splash: everyone else close to whoever it hit (once a swing each, not through walls).
  if (D.splash) for (const c of struck) for (const g of bodies(m)) {
    if (!g.alive || g.team === f.team || a.hit.includes(g.id) || Math.hypot(g.x - c.x, g.y - c.y) > D.splash.r + g.r || !lineClear(m.map, c.x, c.y, g.x, g.y, f.team)) continue;
    a.hit.push(g.id); const an = angTo(c.x, c.y, g.x, g.y);
    hurt(m, g, D.dmg * RARITY[a.r].mult * (m.cfg.damageMul || 1) * power(a) * D.splash.dmg, f, 'melee', a.w, Math.cos(an) * D.knock * 0.5, Math.sin(an) * D.knock * 0.5);
  }
  // Walls, doors and Hearths in reach take a share of the hit; a tree or rock gives wood or stone. Each line of the
  // swing (straight ahead first) is followed outward and stops at the first solid thing, so something right next to
  // you is hit, not skipped over.
  const TS = m.map.tile, far = a.w === 'slam' ? D.reach : Math.min(D.reach, 22) + 2;
  for (const k of [0, -0.5, 0.5, -1, 1]) {
    const an = a.aim + (k * D.arc) / 2, c = Math.cos(an), s = Math.sin(an);
    for (const dist of [far * 0.45, far * 0.72, far]) {
      const px = f.x + c * dist, py = f.y - 4 + s * dist;
      const tx = Math.floor(px / TS), ty = Math.floor(py / TS), key = ty * m.map.n + tx;
      const b = pieceAt(m, tx, ty), tile = b ? -1 : tileAt(m.map, tx, ty);
      if (!b && tile !== T.TREE && tile !== T.ROCK) continue;        // open ground: look further along
      if (!a.tiles.includes(key)) {
        a.tiles.push(key);
        if (b) { if (b.team !== f.team) damagePiece(m, b, pieceDamage(m, b, 'melee', a.w, D.dmg * RARITY[a.r].mult * power(a)), f, 'melee'); }
        else if (a.w === 'slam') fell(m, f, tx, ty);
        else if (!a.gathered) { a.gathered = true; hitNature(m, f, tx, ty, a.w, px, py, a.ch); }
      }
      break;
    }
  }
}

function fireArrow(m, f, a, frac) {
  const D = WEAPONS.bow, speed = lerp(D.minSpeed, D.maxSpeed, frac), range = lerp(D.minRange, D.maxRange, frac);
  const dmg = lerp(D.minDmg, D.maxDmg, frac ** 1.4) * RARITY[a.r].mult * (m.cfg.damageMul || 1);
  const c = Math.cos(f.aim), s = Math.sin(f.aim);
  m.projectiles.push({ id: m.nextId++, kind: 'arrow', x: f.x + c * 6, y: f.y + s * 6, px: f.x, py: f.y, vx: c * speed, vy: s * speed,
    owner: f.id, team: f.team, dmg, life: range / speed, sx: f.x, sy: f.y, knock: D.knock * (0.5 + frac), r: a.r, full: frac >= 0.98, dodged: [] });
  f.cd = D.recover + 0.35 * (1 - frac); f.act = null; f.shots++;   // quick taps can't be spammed: the less drawn, the longer before the next
  f.revealT = m.time + m.cfg.fighter.revealTime;
  emit(m, 'shoot', { id: f.id, frac });
}
// A Golem's fire blast: it charges, a moment longer if it still has to come round, and lets go with a kick backwards.
function updateBlast(m, f, dt) {
  const a = f.act, S = SPELLS.bolt;
  a.t += dt;
  if (!a.struck && a.t >= S.windup && (Math.abs(angDiff(f.aim, a.aim)) < 0.12 || a.t >= S.windup + 0.2)) {
    a.struck = true; a.t = S.windup; castSpell(m, f);
    f.vx -= Math.cos(f.aim) * S.kick; f.vy -= Math.sin(f.aim) * S.kick;
  }
  if (a.struck && a.t >= S.windup + S.recover) f.act = null;
}
// Where a blink that way ends: as far as it goes, or the furthest open spot short of that. Through walls, trees, water and rocks, but never
// past the cliffs (T.WALL), so nobody lands where there's no way out.
export function blinkSpot(m, f, aim) {
  const c = Math.cos(aim), s = Math.sin(aim), map = m.map, TS = map.tile, r = f.r + 1; let best = { x: f.x, y: f.y };
  for (let d = 4; d <= SPELLS.blink.dist; d += 3) {
    const x = f.x + c * d, y = f.y + s * d, tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    if (tx < 1 || ty < 1 || tx >= map.n - 1 || ty >= map.n - 1 || tileAt(map, tx, ty) === T.WALL) break;
    if (!propAt(map, tx, ty) && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]].every(([a, b]) => !solidAt(map, x + a, y + b, f.team))) best = { x, y };
  }
  return best;
}
// A spell scroll, read: used up at once (a Fireball when it has gathered).
function castSpell(m, f) {
  const s = spellOf(f), S = SPELLS[s]; if (!S) return;
  if (f.mech) f.mech = Object.assign({}, f.mech, { boltT: m.time + m.cfg.mech.boltEvery }); else f.spell = '';
  f.shieldT = 0; f.revealT = m.time + m.cfg.fighter.revealTime;
  const c = Math.cos(f.aim), sn = Math.sin(f.aim), x0 = f.x, y0 = f.y;
  if (s === 'mend') { const before = f.hp; f.hp = Math.min(f.maxHp, f.hp + S.heal); emit(m, 'heal', { id: f.id, amount: Math.round(f.hp - before), item: 'mend' }); }
  else if (s === 'ward') f.wardT = m.time + S.time;
  else if (s === 'frost') { for (const g of m.fighters) if (g.alive && g.team !== f.team && Math.hypot(g.x - f.x, g.y - f.y) < S.r + g.r) g.slowT = m.time + S.time; }
  else if (s === 'blink') {
    const to = blinkSpot(m, f, f.aim); f.x = f.px = to.x; f.y = f.py = to.y; f.vx = f.vy = 0;
    if (!m.guess) for (const g of bodies(m)) if (g.alive && g.team !== f.team && Math.hypot(g.x - f.x, g.y - f.y) < S.r + g.r) { const a = angTo(f.x, f.y, g.x, g.y); hurt(m, g, S.dmg, f, 'fire', 'blink', Math.cos(a) * S.knock, Math.sin(a) * S.knock); }
  }
  else if (s === 'fireball' || s === 'bolt') m.projectiles.push({ id: m.nextId++, kind: 'fireball', x: f.x + c * 6, y: f.y + sn * 6, px: f.x, py: f.y, vx: c * S.speed, vy: sn * S.speed,
    owner: f.id, team: f.team, life: S.range / S.speed, dodged: [], s });
  emit(m, 'cast', { id: f.id, s, x: x0, y: y0, tx: f.x, ty: f.y });
}
// ---- the Mortar (a building: BUILDINGS.mortar) ----
// Whoever stands at it (act 'man') doesn't walk, swing or drink meanwhile: they turn it, and Spell (cast) fires at the spot sent with it. A step,
// a roll, Use or Swap takes them off it, and so does being knocked away or the mortar going down. They can be hurt like anyone.
// The act carries where the mortar is and when it's ready, so a person's own screen can play all of this at once (netplay.js).
export const MAN_REACH = 46;                             // from its middle to whoever is using it, at most
export function manMortar(m, f, b) {
  const S = BUILDINGS.mortar;
  f.act = { type: 'man', t: 0, id: b.id, i: b.i, x: (b.tx + 1) * m.map.tile, y: (b.ty + 1) * m.map.tile, ready: Math.max(b.ready || 0, m.time + S.ready), still: false };
  f.sprinting = false; f.wx = f.wy = 0;
  emit(m, 'man', { id: f.id, x: f.act.x, y: f.act.y });
}
// Who is at this mortar now, if anyone.
export const manning = (m, b) => m.fighters.find(g => g.alive && g.act && g.act.type === 'man' && g.act.id === b.id) || null;
// The nearest spot to the one asked for that a mortar at x, y can hit (it comes from a player's page, so it can be anything).
export function mortarReach(m, x, y, to, aim = 0) {
  const S = BUILDINGS.mortar, ok = to && Number.isFinite(to.x) && Number.isFinite(to.y); let dx = ok ? to.x - x : Math.cos(aim) * S.range * 0.6, dy = ok ? to.y - y : Math.sin(aim) * S.range * 0.6, d = Math.hypot(dx, dy);
  if (d < 1) { dx = Math.cos(aim); dy = Math.sin(aim); d = 1; }
  const k = clamp(d, S.near, S.range) / d;
  return { x: clamp(x + dx * k, 8, m.map.w - 8), y: clamp(y + dy * k, 8, m.map.h - 8) };
}
function useMortar(m, f, I, pressed, ml, dt) {
  const a = f.act, S = BUILDINGS.mortar, b = m.guess ? null : m.builds[a.i];
  f.sprinting = false;
  if (m.time - f.staminaT > m.cfg.fighter.regenDelay) f.stamina = Math.min(f.maxStamina, f.stamina + m.cfg.fighter.staminaRegen * dt);
  if (f.exhausted && f.stamina >= m.cfg.fighter.exhaustedUntil) f.exhausted = false;
  if (ml < 0.2) a.still = true;                            // (walking as they got on: they stay on until they let go and walk again)
  const off = (a.t > 0 && (pressed('use') || pressed('swap'))) || (a.still && ml > 0.35) || (pressed('roll') && f.rollCd <= -0.05 && !f.exhausted && f.stamina > 0);
  a.t = 1;
  if (off || Math.hypot(f.x - a.x, f.y - a.y) > MAN_REACH + 8 || (!m.guess && (!b || b.id !== a.id))) { f.act = null; f.cd = Math.max(f.cd, 0.15); return; }
  f.mx = f.my = 0;
  if (!pressed('cast') || m.time < a.ready + (m.guess ? 0.02 : 0)) return;
  const to = mortarReach(m, a.x, a.y, I.to, f.aim), x = a.x, y = a.y;
  a.ready = m.time + S.every; if (b) b.ready = a.ready;
  f.shieldT = 0; f.revealT = m.time + m.cfg.fighter.revealTime; f.shots++;
  m.projectiles.push({ id: m.nextId++, kind: 'mortar', x, y, px: x, py: y, vx: (to.x - x) / S.air, vy: (to.y - y) / S.air, high: true, owner: f.id, team: f.team, life: S.air, max: S.air, tx: to.x, ty: to.y, dodged: [] });
  emit(m, 'cast', { id: f.id, s: 'mortar', x, y, tx: to.x, ty: to.y, b: a.id });
}
// A mortar shell comes down: whoever is in the ring is hurt, most in the middle, and thrown outwards; so is what's built there, but never a Hearth.
function mortarBurst(m, p) {
  const S = BUILDINGS.mortar, owner = m.fighters.find(o => o.id === p.owner) || null;
  emit(m, 'mortar', { x: p.tx, y: p.ty, team: p.team });
  for (const g of bodies(m)) {
    const d = Math.hypot(g.x - p.tx, g.y - p.ty); if (!g.alive || g.team === p.team || d >= S.r + g.r) continue;
    const a = angTo(p.tx, p.ty, g.x, g.y), k = clamp(d / S.r, 0, 1);
    hurt(m, g, g.mech ? S.mech : S.dmg + (S.edge - S.dmg) * k, owner, 'fire', 'mortar', Math.cos(a) * S.knock, Math.sin(a) * S.knock);
  }
  const TS = m.map.tile, near = new Map(), n = Math.ceil(S.r / TS), cx = Math.floor(p.tx / TS), cy = Math.floor(p.ty / TS);   // (each piece once, by its nearest tile)
  for (let ty = cy - n; ty <= cy + n; ty++) for (let tx = cx - n; tx <= cx + n; tx++) {
    const b = pieceAt(m, tx, ty), d = Math.hypot((tx + 0.5) * TS - p.tx, (ty + 0.5) * TS - p.ty);
    if (b && b.team !== p.team && b.kind !== 'hearth' && d < S.r && !(near.get(b) <= d)) near.set(b, d);
  }
  for (const [b, d] of near) damagePiece(m, b, S[b.kind === 'stone' ? 'stone' : b.kind === 'wall' || b.kind === 'door' ? 'wood' : 'building'] * (1 - 0.5 * d / S.r), owner, 'mortar');
}
// The fireball bursts: everyone near hurt, and every enemy piece near takes a heavy blow (stone most of all), then it burns.
function fireballBurst(m, p, x, y, blk) {
  const S = p.s === 'ember' ? BUILDINGS.turret : p.s === 'cinder' ? SPELLS.bolt.cinder : SPELLS[p.s || 'fireball'], by = p.s === 'cinder' ? 'bolt' : p.s || 'fireball', TS = m.map.tile, owner = m.fighters.find(o => o.id === p.owner) || null;
  emit(m, 'fireball', { x, y, team: p.team, r: S.r, s: p.s || 'fireball', by: p.owner });
  for (const g of bodies(m)) if (g.alive && g.team !== p.team && (p.s !== 'ember' || g.mech) && Math.hypot(g.x - x, g.y - y) < S.r + g.r) { const a = angTo(x, y, g.x, g.y), k = S.knock || 0; hurt(m, g, g.mech && S.mech ? S.mech : S.dmg, owner, 'fire', by, Math.cos(a) * k, Math.sin(a) * k); }
  const seen = new Set(), r = Math.ceil((S.r + 8) / TS), cx = Math.floor(x / TS), cy = Math.floor(y / TS);
  for (let ty = cy - r; ty <= cy + r; ty++) for (let tx = cx - r; tx <= cx + r; tx++) {
    const b = pieceAt(m, tx, ty);
    if (!b && p.s === 'bolt' && owner && Math.hypot((tx + 0.5) * TS - x, (ty + 0.5) * TS - y) < 24) fell(m, owner, tx, ty);
    if (!b || b.team === p.team || seen.has(b.id)) continue;
    const near = (blk && blk.tx === tx && blk.ty === ty) || Math.hypot((tx + 0.5) * TS - x, (ty + 0.5) * TS - y) < S.r + 8;
    if (!near) continue;
    seen.add(b.id);
    const mat = PIECES[b.kind].mat;
    damagePiece(m, b, b.kind === 'hearth' ? S.hearth : mat === 'stone' ? S.stone : mat === 'wood' && (b.kind === 'wall' || b.kind === 'door') ? S.wood : S.building, owner, 'fire');
  }
  if (!p.s || p.s === 'fireball') startFire(m, x, y, p.team, p.owner); else if (S.fire) startFire(m, x, y, p.team, p.owner, S.fire);
  if (p.s === 'bolt') {                                    // the cinders: out all round, over walls, down a moment later
    const C = S.cinder, a0 = rnd(m) * Math.PI * 2;
    for (let i = 0; i < C.n; i++) {
      const a = a0 + ((i + rnd(m) * 0.6) / C.n) * Math.PI * 2, d = C.near + rnd(m) * (C.far - C.near);
      m.projectiles.push({ id: m.nextId++, kind: 'fireball', x, y, px: x, py: y, vx: (Math.cos(a) * d) / C.time, vy: (Math.sin(a) * d) / C.time, high: true, owner: p.owner, team: p.team, life: C.time, dodged: [], s: 'cinder' });
    }
  }
}
function throwFire(m, f) {
  if (!f.items.fire) { emit(m, 'noFire', { id: f.id }); return; }
  const B = m.cfg.build.fire, c = Math.cos(f.aim), s = Math.sin(f.aim);
  f.items.fire--; f.shieldT = 0;
  m.projectiles.push({ id: m.nextId++, kind: 'jar', x: f.x + c * 5, y: f.y + s * 5, px: f.x, py: f.y, vx: c * B.speed, vy: s * B.speed,
    owner: f.id, team: f.team, life: B.throw / B.speed, max: B.throw / B.speed, dodged: [] });
  f.revealT = m.time + m.cfg.fighter.revealTime;
  emit(m, 'throw', { id: f.id });
}

// A watchtower's arrow: shot from up high, so it flies over walls; the kill counts for whoever built the tower.
export function towerShot(m, b, x, y, g) {
  const T = BUILDINGS.tower, lead = Math.hypot(g.x - x, g.y - y) / T.speed;
  const tx = g.x + g.vx * lead * 0.6, ty = g.y + g.vy * lead * 0.6, a = Math.atan2(ty - y, tx - x);
  m.projectiles.push({ id: m.nextId++, kind: 'arrow', x, y, px: x, py: y, vx: Math.cos(a) * T.speed, vy: Math.sin(a) * T.speed, high: true,
    owner: b.by, team: b.team, dmg: T.dmg * (m.cfg.damageMul || 1), life: (T.range + 30) / T.speed, knock: 60, r: 0, full: false, dodged: [] });
  emit(m, 'shoot', { tower: b.id, x, y, frac: 0.5 });
}

// A turret's ember: lobbed over the walls to where they're heading, and it bursts there.
export function turretShot(m, b, x, y, g) {
  const T = BUILDINGS.turret, lead = Math.hypot(g.x - x, g.y - y) / T.speed;
  const tx = g.x + g.mx * (g.moving ? 25 : 0) * lead, ty = g.y + g.my * (g.moving ? 25 : 0) * lead, d = Math.max(1, Math.hypot(tx - x, ty - y));
  m.projectiles.push({ id: m.nextId++, kind: 'fireball', x, y, px: x, py: y, vx: ((tx - x) / d) * T.speed, vy: ((ty - y) / d) * T.speed, high: true, owner: b.by, team: b.team, life: d / T.speed, dodged: [], s: 'ember' });
  emit(m, 'ember', { x, y, team: b.team, b: b.id, aim: Math.atan2(ty - y, tx - x) });
}

export function updateProjectiles(m, dt) {
  const keep = [];
  for (const p of m.projectiles) {
    p.px = p.x; p.py = p.y;
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
    const blk = p.high ? null : firstBlock(m.map, p.x, p.y, nx, ny, p.team);   // tower arrows fly over walls
    if (blk) {
      if (p.kind === 'jar') { startFire(m, p.x, p.y, p.team, p.owner); continue; }
      if (p.kind === 'fireball') { fireballBurst(m, p, p.x, p.y, blk); continue; }
      const b = pieceAt(m, blk.tx, blk.ty);
      if (b && b.team !== p.team) damagePiece(m, b, pieceDamage(m, b, 'arrow', 'bow', p.dmg), m.fighters.find(o => o.id === p.owner) || null, 'arrow');
      emit(m, 'thunk', { x: nx, y: ny });
      continue;
    }
    p.x = nx; p.y = ny; p.life -= dt;
    if (p.kind === 'mortar') { if (p.life <= 0) mortarBurst(m, p); else keep.push(p); continue; }
    if (p.kind === 'fireball') {                           // bursts on the first enemy it touches, or at the end of its flight (a turret's ember is lobbed: only where it lands)
      const hit = !p.high && bodies(m).some(g => g.alive && g.team !== p.team && Math.hypot(g.x - p.x, g.y - p.y) < g.r + 5);
      if (hit || p.life <= 0) fireballBurst(m, p, p.x, p.y, null); else keep.push(p);
      continue;
    }
    if (p.kind === 'jar') {                                // a jar flies over people and bursts where it lands
      if (p.life > 0) keep.push(p); else startFire(m, p.x, p.y, p.team, p.owner);
      continue;
    }
    let done = false;
    for (const g of bodies(m)) {
      if (!g.alive || g.team === p.team) continue;
      if (segDist2(g.x, g.y, p.px, p.py, nx, ny) > (g.r + 2) ** 2) continue;
      if (rollSafe(m, g)) { if (!p.dodged.includes(g.id)) { p.dodged.push(g.id); emit(m, 'dodge', { id: g.id }); } continue; }
      const owner = m.fighters.find(o => o.id === p.owner);
      const sp = Math.hypot(p.vx, p.vy);
      const close = !p.high && Number.isFinite(p.sx) && Math.hypot(g.x - p.sx, g.y - p.sy) < 44 ? 0.6 : 1;   // point blank: a bow is no match for a blade
      if (hurt(m, g, p.dmg * close, owner || null, 'arrow', 'bow', (p.vx / sp) * p.knock, (p.vy / sp) * p.knock) && owner) owner.hits++;
      done = true; break;
    }
    if (done) continue;
    if (p.life > 0) keep.push(p); else emit(m, 'arrowDrop', { x: p.x, y: p.y });
  }
  m.projectiles = keep;
}

// Fires burn for a few seconds: enemies standing in them get hurt, enemy pieces in reach burn down.
export function updateFires(m, dt) {
  const B = m.cfg.build.fire, TS = m.map.tile;
  for (const fi of m.fires) {
    fi.t -= dt; fi.acc += dt;
    if (fi.acc < 0.25) continue;
    fi.acc -= 0.25;
    const owner = m.fighters.find(o => o.id === fi.owner) || null;
    for (const g of bodies(m)) if (g.alive && g.team !== fi.team && Math.hypot(g.x - fi.x, g.y - fi.y) < fi.r + g.r) hurt(m, g, B.people * 0.25 * (fi.hot || 1), owner, 'fire', 'fire');
    const r = Math.ceil((fi.r + 8) / TS), cx = Math.floor(fi.x / TS), cy = Math.floor(fi.y / TS);
    for (let ty = cy - r; ty <= cy + r; ty++) for (let tx = cx - r; tx <= cx + r; tx++) {
      const b = pieceAt(m, tx, ty);
      if (!b || b.team === fi.team) continue;
      if (Math.hypot((tx + 0.5) * TS - fi.x, (ty + 0.5) * TS - fi.y) > fi.r + 9) continue;
      damagePiece(m, b, pieceDamage(m, b, 'fire', null, 0.25) * (fi.hot || 1), owner, 'fire');
    }
  }
  m.fires = m.fires.filter(fi => fi.t > 0);
}

function startHeal(m, f, which) {
  if (f.hp >= f.maxHp) { emit(m, 'healFull', { id: f.id }); return; }
  const missing = f.maxHp - f.hp;
  let item = which === 'herb' || which === 'elixir' ? which : null;
  if (!item) item = missing > 45 && f.items.elixir ? 'elixir' : f.items.herb ? 'herb' : f.items.elixir ? 'elixir' : null;
  if (!item || !f.items[item]) { emit(m, 'noHeal', { id: f.id }); return; }
  f.act = { type: 'use', item, t: 0, dur: ITEMS[item].useTime };
  f.sprinting = false;
  emit(m, 'healStart', { id: f.id, item });
}
function finishHeal(m, f) {
  const item = f.act.item, amt = ITEMS[item].heal;
  f.items[item]--; f.act = null;
  const before = f.hp;
  f.hp = Math.min(f.maxHp, f.hp + amt);
  emit(m, 'heal', { id: f.id, amount: Math.round(f.hp - before), item });
}

// Damage. Armor takes it first. A roll's safe moment and the shield you come back with stop it. Returns the damage done.
export function hurt(m, g, amount, src, cause, w = null, kx = 0, ky = 0) {
  if (!g.alive || m.phase === 'over') return 0;
  if (g.mech) return hurtMech(m, g, amount, src, cause, w, kx, ky);
  if (rollSafe(m, g)) { emit(m, 'dodge', { id: g.id }); return 0; }
  if (m.time < g.shieldT) return 0;
  if (m.time < g.wardT) amount *= SPELLS.ward.take;           // a ward: half damage
  if (g.act && g.act.type === 'man') amount *= BUILDINGS.mortar.cover;   // behind the barrel of a mortar
  amount = Math.max(1, Math.round(amount));
  const toArmor = Math.min(g.armor, amount);
  g.armor -= toArmor;
  g.hp -= amount - toArmor;
  g.dmgTaken += amount;
  if (src) { src.dmgDealt += amount; src.fightT = m.time; const H = g._hits || (g._hits = {}), h = H[src.id]; H[src.id] = { t: m.time, n: (h && m.time - h.t < 8 ? h.n : 0) + amount }; }   // (who did how much lately: assists)
  g.vx += kx; g.vy += ky;
  g.hurtT = m.time; g.revealT = Math.max(g.revealT, m.time + 0.6);
  if (src) { g.hurtBy = src.id; g.lastHitBy = src.id; g.lastHitT = m.time; }
  if (g.act && g.act.type === 'open') cancelAct(m, g);
  emit(m, 'hit', { id: g.id, by: src ? src.id : 0, amount, armor: toArmor, broke: toArmor > 0 && g.armor <= 0, cause, w, x: g.x, y: g.y });
  if (g.hp <= 0) kill(m, g, src, cause, w);
  return amount;
}

function kill(m, g, src, cause, w) {
  g.alive = false; g.hp = 0; g.deathT = m.time; g.act = null; g.rollT = 0; g.sprinting = false; g.deaths++;
  // Credit: whoever hit them, or whoever hit them in the last few seconds if something else finished them.
  let killer = src && src.team !== g.team ? src : null;
  if (!killer && g.lastHitBy && m.time - g.lastHitT < 6) { const k = m.fighters.find(o => o.id === g.lastHitBy); if (k && k.team !== g.team) killer = k; }
  g.killedBy = killer ? killer.id : 0; g.killedWith = w || cause;
  // What they carried breaks: weapons, heals and fire are gone (so nothing piles up on the ground). Some coins spill.
  const items = [];
  g.spell = ''; g.wardT = g.slowT = -9;
  const spill = Math.floor(g.coins * m.cfg.coins.dropShare);
  if (spill > 0) { items.push({ k: 'coins', n: spill }); g.coins -= spill; }
  g.weapons = [null, null]; g.items = { herb: 0, elixir: 0, fire: 0 }; g.armor = 0;
  if (items.length) spawnLoot(m, g.x, g.y, items);
  const key = w || cause;
  m.stats.kills[key] = (m.stats.kills[key] || 0) + 1;
  if (killer) {
    killer.kills++;
    m.teams[killer.team].kills++; m.teams[killer.team].score++;
    gainCoins(m, killer, m.cfg.coins.kill, 'kill');
  }
  for (const h of m.fighters) {                          // and whoever helped gets something for it
    const H = g._hits && g._hits[h.id];
    if (!H || h === killer || h.team === g.team || m.time - H.t > 8 || H.n < m.cfg.coins.assistFrom) continue;
    h.assists++; emit(m, 'assist', { id: h.id, of: g.id }); gainCoins(m, h, m.cfg.coins.assist, 'assist');
  }
  g._hits = null;
  const tm = m.teams[g.team];
  g.respawnT = tm.hearth ? m.cfg.match.respawn : m.cfg.match.fallbackRespawn;
  emit(m, 'death', { id: g.id, by: g.killedBy, w: key, x: g.x, y: g.y, team: g.team, byTeam: killer ? killer.team : -1, coins: spill });
}
