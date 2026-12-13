// BOT BRAINS. A bot looks at the match the way a player looks at the screen, decides what it wants, then presses the
// same buttons a player presses. It gets no special powers: it can't see into bushes, it reacts late, it aims imperfectly
// (how late and how badly depends on the skill setting). Online, the server runs these for every empty slot.
//
// Two speeds: a few times a second it DECIDES (what to do, where to go, who to fight); every tick it ACTS (steers,
// aims, swings, lets arrows go) on its latest decision.

import { rnd, rndRange } from './rng.js';
import { clamp, lerp, angTo, angDiff } from './util.js';
import { WEAPONS, WEAPON_VALUE, RARITY, ITEMS } from './data.js';
import { lineClear, pathClear, nearestOpen } from './physics.js';
import { findPath } from './path.js';
import { hiddenFrom, weaponOf } from './combat.js';
import { shipCost, ownDrop, useTarget } from './match.js';

export function botInputs(m, out) {
  m._paths = m.cfg.bots.pathsPerTick;
  for (const f of m.fighters) if (f.alive && f.ctrl === 'bot') out[f.id] = think(m, f);
  return out;
}

const wv = w => (w ? WEAPON_VALUE[w.w] * RARITY[w.r].mult : WEAPON_VALUE.fists);
const gearValue = f => Math.max(wv(f.weapons[0]), wv(f.weapons[1]));
const byId = (m, id) => (id ? m.fighters.find(g => g.id === id) : null);
const aliveTeamCount = m => { const s = new Set(); for (const f of m.fighters) if (f.alive) s.add(f.team); return s.size; };

function brain(m, f) {
  const sk = m.cfg.bots.skills[m.cfg.bots.skill] || m.cfg.bots.skills.normal;
  return {
    sk, aggro: rndRange(m, sk.aggro[0], sk.aggro[1]), thinkT: rnd(m) * 0.3, mode: 'loot', tgt: 0, react: 0,
    goal: null, gkind: '', gid: 0, path: null, pi: 0, pkey: -1, repath: 0, stuckT: 0.8, sx: f.x, sy: f.y, nudge: 0, nudgeA: 0,
    strafe: 1, strafeT: 0, err: 0, errT: 0, aimA: f.aim, drawGoal: 0.7, dodgeT: 0, lastSwing: null, seenProj: [],
    roamT: 0, callNow: false, swapT: 0, healT: 0, near: 999, avoidCentre: 0, errKey: '', errT: 0, ignore: {},
    // At the start: rush the Cornucopia, or run for the woods and come back armed.
    plan: 'scatter', scatterUntil: 0,
  };
}

function think(m, f) {
  let b = f.bot;
  if (!b) { b = f.bot = brain(m, f); b.plan = rnd(m) < 0.12 + (b.aggro - 0.35) * 0.6 ? 'rush' : 'scatter'; }
  const dt = 1 / m.cfg.tickRate;
  const I = { mx: 0, my: 0, aim: b.aimA, atk: false, dash: false, use: false, swap: false, heal: false, call: false };
  if (m.phase === 'countdown') {
    b.aimA = angTo(f.x, f.y, m.map.cx, m.map.cy); I.aim = b.aimA;
    if (b.plan === 'scatter' && !b.goal) {
      const a = angTo(m.map.cx, m.map.cy, f.x, f.y) + (rnd(m) - 0.5) * 0.9, d = m.map.pedR + 120 + rnd(m) * 120;
      b.goal = nearestOpen(m.map, m.map.cx + Math.cos(a) * d, m.map.cy + Math.sin(a) * d); b.gkind = 'scatter';
      b.scatterUntil = m.cfg.match.countdown + 8 + rnd(m) * 8;
      b.avoidCentre = m.cfg.match.countdown + 40 + rnd(m) * 40;
    }
    return I;
  }
  if (m.phase === 'over') return I;
  b.thinkT -= dt;
  if (b.thinkT <= 0) { decide(m, f, b); b.thinkT = b.sk.think * (0.7 + rnd(m) * 0.6); }
  act(m, f, b, I, dt);
  return I;
}

// ---------------- deciding ----------------

function decide(m, f, b) {
  const C = m.cfg.fighter, view = C.view, ring = m.ring;
  // Who can I see?
  let best = null, bestScore = Infinity, near = 999;
  for (const g of m.fighters) {
    if (!g.alive || g.team === f.team) continue;
    if (Math.abs(g.x - f.x) > view.x || Math.abs(g.y - f.y) > view.y || hiddenFrom(m, g, f)) continue;
    const d = Math.hypot(g.x - f.x, g.y - f.y);
    near = Math.min(near, d);
    const score = d - (100 - g.hp - g.armor * 0.5) * 0.6 - (g.id === b.tgt ? 50 : 0) - (g.bounty ? 30 * b.aggro : 0);
    if (score < bestScore) { bestScore = score; best = g; }
  }
  b.near = near;
  if (best && best.id !== b.tgt) { b.tgt = best.id; b.react = b.sk.react * (0.7 + rnd(m) * 0.6); }
  if (!best) b.tgt = 0;

  const eff = f.hp + f.armor, heals = f.items.herb + f.items.elixir;
  const dCur = Math.hypot(f.x - ring.x, f.y - ring.y), dNext = Math.hypot(f.x - ring.tx, f.y - ring.ty);
  const outside = dCur > ring.r - 10;
  const needNext = ring.state !== 'done' && dNext > ring.tr - 14;
  const runTime = Math.max(0, dNext - ring.tr) / C.speed + 12;
  const urgent = needNext && (ring.state === 'shrink' || ring.t < runTime);

  b.callNow = false;
  if (!best && m.cfg.shipment.on && f.favor >= shipCost(m, f) && !ownDrop(m, f) && !outside && rnd(m) < 0.4) b.callNow = true;

  let mode;
  const unarmed = !f.weapons[0] && !f.weapons[1];
  if (b.plan === 'scatter' && m.time < b.scatterUntil && (!best || near > 30)) {
    b.mode = 'scatter';
    if (b.goal && Math.hypot(b.goal.x - f.x, b.goal.y - f.y) < 24) b.scatterUntil = 0;
    return;
  }
  if (best) {
    const d = Math.hypot(best.x - f.x, best.y - f.y);
    const odds = (eff * (0.4 + gearValue(f))) / ((best.hp + best.armor) * (0.4 + gearValue(best)) + 1);
    const attacked = f.hurtBy === best.id && m.time - f.hurtT < 3;
    const early = m.time - m.cfg.match.countdown < 50, geared = gearValue(f) >= 0.95 && (f.armor > 0 || f.hp > 90);
    const need = 1.25 - b.aggro * 0.6 + (early ? 0.25 : 0) + (geared ? 0 : 0.3) - (best.bounty ? 0.2 : 0);
    const engageRange = WEAPONS[weaponOf(f).w].kind === 'bow' ? 230 : 160;
    if (outside && !(d < 50 && odds > 0.9)) mode = 'zone';
    else if (eff < 40 && heals && d > 100) mode = 'flee';
    else if (unarmed && !attacked && d > 22) mode = pickErrand(m, f, b) ? 'loot' : 'flee';
    else if (odds < 0.65 - b.aggro * 0.35 && d > 55) mode = 'flee';
    else if (d < 36 || attacked || (odds > need && d < engageRange)) mode = 'fight';
    else mode = urgent ? 'zone' : pickErrand(m, f, b) || 'roam';
  } else if (outside || urgent) mode = 'zone';
  else if (heals && (f.hp < 55 || (f.hp < f.maxHp - 22 && f.items.herb))) mode = 'heal';
  else mode = pickErrand(m, f, b) || (needNext ? 'zone' : 'roam');
  if (mode === 'heal' && f.act && f.act.type === 'use') mode = 'heal';
  b.mode = mode;

  // Where to go for this mode.
  if (mode === 'zone') {
    const tx = ring.state === 'shrink' || outside ? ring.x : ring.tx, ty = ring.state === 'shrink' || outside ? ring.y : ring.ty;
    const r = (ring.state === 'shrink' || outside ? ring.r : ring.tr) * 0.45;
    const a = angTo(tx, ty, f.x, f.y);
    b.goal = nearestOpen(m.map, tx + Math.cos(a) * r, ty + Math.sin(a) * r); b.gkind = 'zone';
  } else if (mode === 'flee' && best) {
    const a = angTo(best.x, best.y, f.x, f.y) + (rnd(m) - 0.5) * 0.8;
    let gx = f.x + Math.cos(a) * 140, gy = f.y + Math.sin(a) * 140;
    if (Math.hypot(gx - ring.tx, gy - ring.ty) > ring.tr) { gx = lerp(gx, ring.tx, 0.5); gy = lerp(gy, ring.ty, 0.5); }
    b.goal = nearestOpen(m.map, gx, gy); b.gkind = 'flee';
  } else if (mode === 'roam') {
    b.roamT -= m.cfg.bots.skills.normal.think;
    if (!b.goal || b.gkind !== 'roam' || b.roamT <= 0 || Math.hypot(b.goal.x - f.x, b.goal.y - f.y) < 20) {
      const few = aliveTeamCount(m) <= 3;
      const a = rnd(m) * Math.PI * 2, d = Math.sqrt(rnd(m)) * ring.tr * (few ? 0.3 : 0.8);
      b.goal = nearestOpen(m.map, ring.tx + Math.cos(a) * d, ring.ty + Math.sin(a) * d); b.gkind = 'roam'; b.roamT = 6 + rnd(m) * 5;
    }
  }
}

// Something worth walking to: a chest, a better weapon, heals or armor, a shipment, the Feast. Sets b.goal.
function pickErrand(m, f, b) {
  const ring = m.ring, reach = 460, gv = gearValue(f);
  const shy = m.time < b.avoidCentre, keepOut = m.map.pedR + 90;
  const inside = (x, y) => (Math.hypot(x - ring.tx, y - ring.ty) < ring.tr + 30 || Math.hypot(x - ring.x, y - ring.y) < ring.r - 40)
    && !(shy && Math.hypot(x - m.map.cx, y - m.map.cy) < keepOut);
  let best = null, bs = 0;
  const consider = (x, y, value, kind, id) => {
    if (id && b.ignore[id] > m.time) return;                 // gave up on this one a moment ago
    const d = Math.hypot(x - f.x, y - f.y);
    if (d > reach || value <= 0 || !inside(x, y)) return;
    const s = value / (d + 70);
    if (s > bs) { bs = s; best = { x, y, kind, id }; }
  };
  const worst = Math.min(wv(f.weapons[0]), wv(f.weapons[1]));
  const needHeals = f.items.herb < 3 || f.items.elixir < 1;
  for (const c of m.chests) {
    if (c.opened) continue;
    const v = c.kind === 'feast' ? 2.6 : c.kind === 'big' ? 1.6 : 1;
    consider(c.x, c.y, v * (gv < 1.2 ? 1.3 : 0.8), 'chest', c.id);
  }
  for (const l of m.loot) {
    const it = l.item;
    let v = 0;
    if (it.k === 'weapon') { const nv = WEAPON_VALUE[it.w] * RARITY[it.r].mult; v = nv > worst + 0.05 ? (nv - worst) * 2.2 : 0; }
    else if (it.k === 'herb' || it.k === 'elixir') v = f.items[it.k] < ITEMS[it.k].max ? (needHeals ? 0.9 : 0.35) : 0;
    else v = f.armor < 80 ? (it.k === 'plate' ? 1.1 : 0.7) : 0;
    consider(l.x, l.y, v, 'item', l.id);
  }
  // Shipments: worth a fight if I'm healthy.
  if (f.hp + f.armor > 70 || b.aggro > 0.75) for (const d of m.drops) {
    if (d.state === 'open') continue;
    const mine = d.team === f.team;
    consider(d.x, d.y, (mine ? 3 : 2) * (0.5 + b.aggro), 'drop', d.id);
  }
  if (m.feast.state === 'called' && f.hp + f.armor > 60) consider(m.map.cx, m.map.cy + 30, 1.8 * b.aggro, 'feast', 0);
  if (!best) return null;
  b.goal = { x: best.x, y: best.y }; b.gkind = best.kind; b.gid = best.id;
  return 'loot';
}

// ---------------- acting, every tick ----------------

function act(m, f, b, I, dt) {
  b.dodgeT -= dt; b.react -= dt; b.strafeT -= dt; b.errT -= dt; b.swapT -= dt; b.healT -= dt;
  if (b.errT <= 0) { b.err = (rnd(m) - 0.5) * 2 * b.sk.aimErr; b.errT = 0.25 + rnd(m) * 0.35; }
  if (b.strafeT <= 0) { b.strafe = rnd(m) < 0.5 ? -1 : 1; b.strafeT = 0.45 + rnd(m) * 1.0; }
  const tgt = byId(m, b.tgt);
  let aimAt = null;

  // Fists in hand but a weapon in the other: swap.
  if (!f.weapons[f.slot] && f.weapons[f.slot ^ 1] && !f.act && b.swapT <= 0) { I.swap = !f.prev.swap; b.swapT = 0.4; }
  dodgeArrows(m, f, b, I);

  if (b.mode === 'fight' && tgt && tgt.alive) aimAt = fight(m, f, b, I, tgt, dt);
  else {
    if (b.mode === 'heal') {
      if (!f.act && b.healT <= 0 && (f.items.herb || f.items.elixir)) { I.heal = !f.prev.heal; b.healT = 0.5; }
    } else if (b.goal) {
      // A safety net: an errand that takes far too long is dropped for a while (something was in the way).
      const key = b.gkind + b.gid;
      if (key !== b.errKey) { b.errKey = key; b.errT = 0; } else b.errT += dt;
      const drop = b.gkind === 'drop' ? m.drops.find(d => d.id === b.gid) : null;
      const limit = b.gkind === 'chest' ? 12 : b.gkind === 'item' ? 10 : b.gkind === 'drop' ? (drop && drop.state === 'beam' ? drop.t + 15 : 15) : 1e9;
      if (b.errT > limit) { if (b.gid) b.ignore[b.gid] = m.time + 25; b.goal = null; b.errKey = ''; b.thinkT = 0; return; }
      const arrived = steer(m, f, b, I, b.goal.x, b.goal.y, dt, b.gkind === 'drop' ? 26 : 3);
      if (b.gkind === 'chest' || b.gkind === 'drop' || b.gkind === 'item') doErrand(m, f, b, I, arrived);
    }
    if (b.mode === 'flee' && tgt && Math.hypot(tgt.x - f.x, tgt.y - f.y) < 55 && f.dashCd <= 0 && rnd(m) < 0.08) I.dash = true;
    if (b.callNow && !f.prev.call) { I.call = true; b.callNow = false; }
    // Keep an eye on a visible enemy while doing other things.
    if (tgt && tgt.alive && b.mode !== 'flee') aimAt = { x: tgt.x, y: tgt.y };
  }
  const want = aimAt ? angTo(f.x, f.y, aimAt.x, aimAt.y) : Math.hypot(I.mx, I.my) > 0.1 ? Math.atan2(I.my, I.mx) : b.aimA;
  const turn = b.sk.turn * dt;
  b.aimA += clamp(angDiff(b.aimA, want), -turn, turn);
  I.aim = b.aimA + (aimAt ? b.err : 0);
}

// Opening a chest or crate, or swapping a weapon in, once there.
function doErrand(m, f, b, I, arrived) {
  const R = m.cfg.fighter.useRange;
  if (b.gkind === 'chest') {
    const c = m.chests.find(c => c.id === b.gid);
    if (!c || c.opened) { b.goal = null; b.thinkT = 0; return; }
    if (Math.hypot(c.x - f.x, c.y - f.y) < R - 6) {
      const t = useTarget(m, f);
      if (t && t.kind === 'chest' && t.o === c) { I.use = !(f.prev.use && !f.act); I.mx = I.my = 0; }   // let go and press again if a press didn't take
      else { const a = angTo(f.x, f.y, c.x, c.y); I.mx = Math.cos(a) * 0.6; I.my = Math.sin(a) * 0.6; }
    }
  } else if (b.gkind === 'drop') {
    const d = m.drops.find(d => d.id === b.gid);
    if (!d || d.state === 'open') { b.goal = null; b.thinkT = 0; return; }
    if (d.state === 'beam') {                         // wait near the beam, not under it
      const dd = Math.hypot(d.x - f.x, d.y - f.y);
      if (dd < m.cfg.shipment.strikeRadius + 8) { const a = angTo(d.x, d.y, f.x, f.y); I.mx = Math.cos(a); I.my = Math.sin(a); }
      else if (dd < 40) { I.mx = I.my = 0; }
    } else if (Math.hypot(d.x - f.x, d.y - f.y) < R + 2) {
      const t = useTarget(m, f);
      if (t && t.kind === 'drop' && !t.busy) { I.use = !(f.prev.use && !f.act); I.mx = I.my = 0; }
      else if (t && t.kind !== 'drop') { const a = angTo(f.x, f.y, d.x, d.y); I.mx = Math.cos(a) * 0.6; I.my = Math.sin(a) * 0.6; }
    } else steer(m, f, b, I, d.x, d.y, 1 / m.cfg.tickRate, 2);
  } else if (b.gkind === 'item') {
    const l = m.loot.find(l => l.id === b.gid);
    if (!l) { b.goal = null; b.thinkT = 0; return; }
    if (l.item.k === 'weapon' && f.weapons[0] && f.weapons[1] && Math.hypot(l.x - f.x, l.y - f.y) < R - 4) {
      const worse = wv(f.weapons[0]) <= wv(f.weapons[1]) ? 0 : 1;
      if (f.slot !== worse) { if (b.swapT <= 0 && !f.act) { I.swap = !f.prev.swap; b.swapT = 0.35; } }
      else if (!f.act) { const t = useTarget(m, f); if (t && t.kind === 'loot' && t.o.id === l.id) I.use = !f.prev.use; }
    }
  }
}

// Walks toward (gx, gy): straight if the way is clear, otherwise along a route. Returns true once there.
function steer(m, f, b, I, gx, gy, dt, stopAt = 3) {
  const d = Math.hypot(gx - f.x, gy - f.y);
  b.stuckT -= dt;
  if (b.stuckT <= 0) {
    const moved = Math.hypot(f.x - b.sx, f.y - b.sy);
    if (moved < 4 && d > stopAt + 4) { b.nudge = 0.35; b.nudgeA = rnd(m) * Math.PI * 2; b.path = null; }
    b.sx = f.x; b.sy = f.y; b.stuckT = 0.8;
  }
  if (d <= stopAt) return true;
  if (b.nudge > 0) { b.nudge -= dt; I.mx = Math.cos(b.nudgeA); I.my = Math.sin(b.nudgeA); return false; }
  let tx = gx, ty = gy;
  if (!pathClear(m.map, f.x, f.y, gx, gy, f.r)) {
    const key = Math.floor(gy / 16) * 4096 + Math.floor(gx / 16);
    b.repath -= dt;
    if ((!b.path || b.pkey !== key || b.repath <= 0) && m._paths > 0) {
      m._paths--;
      b.path = findPath(m.map, f.x, f.y, gx, gy, f.r); b.pi = 0; b.pkey = key; b.repath = 1.6;
    }
    if (b.path) {
      while (b.pi < b.path.length - 1 && Math.hypot(b.path[b.pi].x - f.x, b.path[b.pi].y - f.y) < 6) b.pi++;
      if (b.pi < b.path.length) { tx = b.path[b.pi].x; ty = b.path[b.pi].y; }
    }
  } else b.path = null;
  const a = angTo(f.x, f.y, tx, ty);
  I.mx = Math.cos(a); I.my = Math.sin(a);
  return false;
}

// Fighting one target. Returns the point to aim at.
function fight(m, f, b, I, tgt, dt) {
  const W = weaponOf(f), D = WEAPONS[W.w], d = Math.hypot(tgt.x - f.x, tgt.y - f.y), toT = angTo(f.x, f.y, tgt.x, tgt.y);
  const other = f.weapons[f.slot ^ 1], otherD = other ? WEAPONS[other.w] : null;
  const isBow = D.kind === 'bow', clear = lineClear(m.map, f.x, f.y, tgt.x, tgt.y);
  // The right weapon for the distance.
  if (!f.act && f.swapCd <= 0 && b.swapT <= 0 && other) {
    if ((isBow && d < 55 && otherD.kind === 'melee') || (!isBow && d > 130 && otherD.kind === 'bow')) { I.swap = !f.prev.swap; b.swapT = 0.6; }
  }
  const tvx = (tgt.x - tgt.px) * m.cfg.tickRate, tvy = (tgt.y - tgt.py) * m.cfg.tickRate;
  const perp = toT + Math.PI / 2 * b.strafe;
  dodgeSwings(m, f, b, I, tgt, d);

  if (isBow) {
    const speed = lerp(D.minSpeed, D.maxSpeed, b.drawGoal), lead = (d / speed) * b.sk.lead;
    const ax = tgt.x + tvx * lead, ay = tgt.y + tvy * lead;
    let mvA = null;
    if (!clear) { steer(m, f, b, I, tgt.x, tgt.y, dt, 0); }
    else if (d < 85) mvA = toT + Math.PI + (b.strafe * 0.6);                  // too close: back off
    else if (d > 200) mvA = toT + b.strafe * 0.5;
    else if (b.sk.strafe > rnd(m) * 1.2) mvA = perp;
    if (mvA !== null) { I.mx = Math.cos(mvA); I.my = Math.sin(mvA); }
    if (b.react <= 0 && clear && f.cd <= 0) {
      if (!f.act) { I.atk = true; b.drawGoal = d < 80 ? 0.12 : clamp(b.sk.draw * (0.65 + rnd(m) * 0.5), 0.15, 1); }
      else if (f.act.type === 'draw') {
        const aimed = Math.abs(angDiff(b.aimA, angTo(f.x, f.y, ax, ay))) < 0.15 + b.sk.aimErr;
        I.atk = !(f.act.t >= D.drawTime * b.drawGoal && aimed);
      }
    }
    return { x: ax, y: ay };
  }

  const want = D.reach + tgt.r - 4;
  if (!clear && d > want) steer(m, f, b, I, tgt.x, tgt.y, dt, 0);
  else if (d > want) {
    const weave = d > want + 30 ? b.sk.strafe * 0.55 : 0;
    const ax = Math.cos(toT) + Math.cos(perp) * weave, ay = Math.sin(toT) + Math.sin(perp) * weave;
    I.mx = ax; I.my = ay;
    // A dash to close the gap on someone running or shooting.
    if (d > want + 20 && d < want + 75 && f.dashCd <= 0 && b.react <= 0 && rnd(m) < 1.6 * dt * b.aggro) { I.dash = true; I.mx = Math.cos(toT); I.my = Math.sin(toT); }
  } else {
    // In reach: circle a little, back off after a swing if skilled.
    const back = f.act && f.act.type === 'swing' && f.act.struck && b.sk.strafe > 0.8;
    const a = back ? toT + Math.PI : perp;
    I.mx = Math.cos(a) * 0.5; I.my = Math.sin(a) * 0.5;
  }
  if (b.react <= 0 && d < want + 6 && clear && Math.abs(angDiff(b.aimA, toT)) < 0.6) I.atk = true;
  return { x: tgt.x + tvx * 0.06, y: tgt.y + tvy * 0.06 };
}

// Seeing an enemy wind up a swing nearby, a skilled bot may dash out of the way.
function dodgeSwings(m, f, b, I, tgt, d) {
  const a = tgt.act;
  if (!a || a.type !== 'swing' || a.struck || a === b.lastSwing) return;
  const D = WEAPONS[a.w];
  if (d > D.reach + 16) return;
  b.lastSwing = a;
  if (f.dashCd > 0 || b.dodgeT > 0 || rnd(m) > b.sk.dodge) return;
  const away = angTo(tgt.x, tgt.y, f.x, f.y) + b.strafe * 0.9;
  I.dash = true; I.mx = Math.cos(away); I.my = Math.sin(away); I.atk = false;
  b.dodgeT = 0.8;
}
function dodgeArrows(m, f, b, I) {
  if (f.dashCd > 0 || b.dodgeT > 0) return;
  for (const p of m.projectiles) {
    if (p.team === f.team || b.seenProj.includes(p.id)) continue;
    const dx = f.x - p.x, dy = f.y - p.y, sp = Math.hypot(p.vx, p.vy), d = Math.hypot(dx, dy);
    if (d > 90 || (dx * p.vx + dy * p.vy) / (sp * d) < 0.96) continue;
    b.seenProj.push(p.id); if (b.seenProj.length > 8) b.seenProj.shift();
    if (rnd(m) > b.sk.dodge * 0.8) continue;
    const a = Math.atan2(p.vy, p.vx) + (Math.PI / 2) * (rnd(m) < 0.5 ? 1 : -1);
    I.dash = true; I.mx = Math.cos(a); I.my = Math.sin(a); b.dodgeT = 0.8;
    return;
  }
}
