// ONE MATCH. createMatch() sets it up; stepMatch() moves it forward one tick, given every fighter's buttons.
// The match is plain data, so later a Cloudflare server can run it and send it to phones as it is.

import { rnd, pick, hash } from './rng.js';
import { generateMap } from './map.js';
import { moveCircle, nearestOpen, walkableTile, flagsAt } from './physics.js';
import { F } from './map.js';
import { WEAPONS, ITEMS, NAMES, LOOKS, SPONSOR_IDS, mod } from './data.js';
import { rollItems, shipItems, spawnLoot } from './loot.js';
import { actFighter, updateProjectiles, hurt, emit, gainFavor, cancelAct, aliveTeams, weaponOf, NO_INPUT } from './combat.js';

// people: [{ name, sponsor }] for the human players (offline: just you). Bots fill every other slot.
export function createMatch({ seed, cfg, people = [] }) {
  const map = generateMap(seed, cfg);
  const m = {
    seed, cfg, map, tick: 0, time: 0, phase: 'countdown', countdown: cfg.match.countdown,
    rng: hash(seed, 1234), nextId: 1,
    fighters: [], projectiles: [], loot: [], chests: [], drops: [],
    ring: null, feast: { state: 'idle', t: 0 }, events: [], winner: -1, stats: { kills: {} },
  };
  // Fighters: teams of teamSize, people first. Teammates stand on neighbouring pedestals.
  const P = cfg.match.players, ts = cfg.match.teamSize;
  const names = NAMES.slice();
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rnd(m) * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  const offset = Math.floor(rnd(m) * P);
  for (let i = 0; i < P; i++) {
    const person = people[i], ped = map.pedestals[(i + offset) % P];
    const look = person
      ? { skin: pick(m, LOOKS.skin), hair: pick(m, LOOKS.hair), tunic: LOOKS.you }
      : { skin: pick(m, LOOKS.skin), hair: pick(m, LOOKS.hair), tunic: pick(m, LOOKS.tunic) };
    const f = makeFighter(m, {
      name: person ? person.name : names[i % names.length], team: Math.floor(i / ts), ctrl: person ? 'human' : 'bot',
      sponsor: person && person.sponsor ? person.sponsor : pick(m, SPONSOR_IDS), look, x: ped.x, y: ped.y,
    });
    f.aim = Math.atan2(map.cy - f.y, map.cx - f.x);
    m.fighters.push(f);
  }
  // Chests, and the weapons lying around the Cornucopia.
  for (const c of map.chests) m.chests.push({ id: m.nextId++, x: c.x, y: c.y, kind: c.kind, opened: false });
  for (const s of map.hornLoot) {
    const items = rollItems(m, 'ground');
    if (rnd(m) < 0.3) items.push({ k: 'herb', n: 1 });
    for (const it of items) m.loot.push({ id: m.nextId++, x: s.x, y: s.y, ox: s.x, oy: s.y, item: it, t: -1, lock: 0, lockT: 0 });
  }
  // The fog ring starts beyond the corners, then picks its first circle.
  const half = map.w / 2;
  m.ring = { stage: 0, state: 'wait', t: cfg.ring.stages[0].wait * cfg.ring.timeScale, dur: 1,
    x: map.cx, y: map.cy, r: half * 1.45, fx: 0, fy: 0, fr: 0, tx: 0, ty: 0, tr: 0, acc: 0 };
  chooseRingTarget(m);
  return m;
}

function makeFighter(m, o) {
  const C = m.cfg.fighter;
  const f = {
    id: m.nextId++, name: o.name, team: o.team, ctrl: o.ctrl, sponsor: o.sponsor, look: o.look,
    x: o.x, y: o.y, px: o.x, py: o.y, vx: 0, vy: 0, mx: 0, my: 0, aim: 0, r: C.radius, moving: false,
    hp: C.hp, maxHp: C.hp, armor: 0, alive: true, place: 0, killedBy: 0, killedWith: null, deathT: 0,
    weapons: [null, null], slot: 0, items: { herb: 0, elixir: 0 }, favor: 0,
    kills: 0, dmgDealt: 0, dmgTaken: 0, shots: 0, hits: 0, chests: 0, ships: 0, favorEarned: 0,
    act: null, cd: 0, dashT: 0, dashCd: 0, dx: 0, dy: 0, swapCd: 0,
    revealT: -9, hurtT: -9, hurtBy: 0, inBush: false, bounty: false, prev: {}, bot: null,
  };
  f.armor = mod(f, 'startArmor', 0);
  return f;
}

// One tick. inputs: { [fighterId]: buttons }. Events from this tick end up in m.events (read them before the next step).
export function stepMatch(m, inputs) {
  const cfg = m.cfg, dt = 1 / cfg.tickRate;
  m.events.length = 0;
  for (const f of m.fighters) { f.px = f.x; f.py = f.y; }

  if (m.phase === 'countdown') {
    const before = Math.ceil(m.countdown);
    m.countdown -= dt;
    if (Math.ceil(m.countdown) !== before && m.countdown > 0) emit(m, 'count', { n: Math.ceil(m.countdown) });
    if (m.countdown <= 0) { m.phase = 'live'; emit(m, 'start', {}); }
  }

  for (const f of m.fighters) {
    if (!f.alive) continue;
    const I = inputs[f.id] || NO_INPUT;
    interact(m, f, I, dt);
    if (I.call && !f.prev.call) callShipment(m, f);
    actFighter(m, f, I, dt);
    f.prev = { atk: !!I.atk, dash: !!I.dash, use: !!I.use, swap: !!I.swap, heal: !!I.heal, call: !!I.call };
  }
  moveFighters(m, dt);
  updateProjectiles(m, dt);
  autoPickup(m);
  if (m.phase === 'live') {
    updateRing(m, dt);
    updateDrops(m, dt);
    updateFeast(m, dt);
    checkWin(m);
  } else if (m.phase === 'over') {
    for (const d of m.drops) if (d.state === 'open') d.t += dt;
  }
  m.tick++; m.time += dt;
}

function moveFighters(m, dt) {
  const C = m.cfg.fighter, map = m.map, fr = Math.exp(-C.knockFriction * dt);
  for (const f of m.fighters) {
    if (!f.alive) continue;
    let sp = C.speed * mod(f, 'speed');
    const a = f.act;
    if (a) sp *= a.type === 'swing' ? WEAPONS[a.w].moveMul : a.type === 'draw' ? WEAPONS.bow.drawMove : a.type === 'use' ? C.healMoveMul : C.openMoveMul;
    let vx, vy;
    if (f.dashT > 0) { vx = f.dx * C.dashSpeed; vy = f.dy * C.dashSpeed; f.dashT -= dt; }
    else { vx = f.mx * sp; vy = f.my * sp; }
    vx += f.vx; vy += f.vy;
    moveCircle(map, f, vx * dt, vy * dt, f.r);
    f.vx *= fr; f.vy *= fr;
    if (Math.abs(f.vx) < 1) f.vx = 0;
    if (Math.abs(f.vy) < 1) f.vy = 0;
    f.moving = Math.hypot(f.x - f.px, f.y - f.py) > 0.2;
  }
  // Fighters don't stand inside each other.
  const fs = m.fighters;
  for (let i = 0; i < fs.length; i++) {
    const a = fs[i]; if (!a.alive) continue;
    for (let j = i + 1; j < fs.length; j++) {
      const b = fs[j]; if (!b.alive) continue;
      const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.01, push = (min - d) / 2, ux = d2 ? dx / d : 1, uy = d2 ? dy / d : 0;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
    }
  }
  for (const f of fs) if (f.alive) {
    moveCircle(map, f, 0, 0, f.r);
    f.inBush = (flagsAt(map, f.x, f.y) & F.HIDE) !== 0;
  }
}

// ---- Picking things up and opening things ----

function autoPickup(m) {
  const keep = [];
  for (const l of m.loot) {
    let gone = false;
    if (m.phase !== 'countdown' && m.time - l.t >= 0.3) {
      for (const f of m.fighters) {
        if (!f.alive || (l.lock === f.id && m.time < l.lockT)) continue;
        if (Math.hypot(f.x - l.x, f.y - l.y) > f.r + 7) continue;
        if (takeAuto(m, f, l)) { gone = true; break; }
      }
    }
    if (!gone) keep.push(l);
  }
  m.loot = keep;
}
// Heals and armor are picked up by walking over them (if there's room); a weapon too, if a hand is free.
function takeAuto(m, f, l) {
  const it = l.item;
  if (it.k === 'herb' || it.k === 'elixir') {
    const room = ITEMS[it.k].max - f.items[it.k];
    if (room <= 0) return false;
    const n = Math.min(room, it.n);
    f.items[it.k] += n; it.n -= n;
    emit(m, 'pickup', { id: f.id, item: { k: it.k, n } });
    return it.n <= 0;
  }
  if (it.k === 'scraps' || it.k === 'plate') {
    const cap = m.cfg.fighter.maxArmor;
    if (f.armor >= cap) return false;
    f.armor = Math.min(cap, f.armor + ITEMS[it.k].armor * mod(f, 'armorGain'));
    emit(m, 'pickup', { id: f.id, item: it });
    return true;
  }
  if (it.k === 'weapon') {
    const slot = !f.weapons[f.slot] ? f.slot : !f.weapons[f.slot ^ 1] ? f.slot ^ 1 : -1;
    if (slot < 0) return false;
    f.weapons[slot] = { w: it.w, r: it.r };
    emit(m, 'pickup', { id: f.id, item: it });
    return true;
  }
  return false;
}

// What "use" would do for this fighter right now (also used by the screen to show the prompt): the closest weapon on
// the ground, chest or landed shipment within reach.
export function useTarget(m, f) {
  const R = m.cfg.fighter.useRange;
  let best = null, bd = R;
  for (const l of m.loot) {
    if (l.item.k !== 'weapon' || (l.lock === f.id && m.time < l.lockT)) continue;   // not the one you just dropped
    const d = Math.hypot(f.x - l.x, f.y - l.y);
    if (d < bd) { bd = d; best = { kind: 'loot', o: l }; }
  }
  for (const c of m.chests) {
    if (c.opened) continue;
    const d = Math.hypot(f.x - c.x, f.y - c.y);
    if (d < bd) { bd = d; best = { kind: 'chest', o: c }; }
  }
  for (const d of m.drops) {
    if (d.state !== 'crate') continue;
    const dd = Math.hypot(f.x - d.x, f.y - d.y);
    if (dd < R + 4 && dd < bd + 4) { best = { kind: 'drop', o: d, busy: d.by && d.by !== f.id }; bd = dd; }
  }
  return best;
}

function interact(m, f, I, dt) {
  const a = f.act;
  if (a && a.type === 'open') {
    const o = a.kind === 'drop' ? m.drops.find(d => d.id === a.id) : m.chests.find(c => c.id === a.id);
    const far = !o || Math.hypot(f.x - o.x, f.y - o.y) > m.cfg.fighter.useRange + 6;
    if (!I.use || far || f.dashT > 0 || (a.kind === 'chest' && o.opened) || (a.kind === 'drop' && o.state !== 'crate')) { cancelAct(m, f); return; }
    a.t += dt;
    if (a.t >= a.dur) { f.act = null; a.kind === 'drop' ? openDrop(m, f, o) : openChest(m, f, o); }
    return;
  }
  if (!I.use || f.prev.use || a || f.dashT > 0 || m.phase === 'countdown') return;
  const tgt = useTarget(m, f);
  if (!tgt) return;
  if (tgt.kind === 'loot') {
    const l = tgt.o, old = f.weapons[f.slot];
    f.weapons[f.slot] = { w: l.item.w, r: l.item.r };
    m.loot.splice(m.loot.indexOf(l), 1);
    if (old) spawnLoot(m, f.x, f.y, [{ k: 'weapon', w: old.w, r: old.r }], f.id, 1.2);
    emit(m, 'pickup', { id: f.id, item: l.item });
  } else if (tgt.kind === 'chest') {
    f.act = { type: 'open', kind: 'chest', id: tgt.o.id, t: 0, dur: m.cfg.fighter.chestOpenTime };
  } else if (tgt.kind === 'drop' && !tgt.busy) {
    tgt.o.by = f.id;
    f.act = { type: 'open', kind: 'drop', id: tgt.o.id, t: 0, dur: m.cfg.shipment.openTime };
    emit(m, 'crateStart', { id: f.id, drop: tgt.o.id });
  }
}

function openChest(m, f, c) {
  c.opened = true; f.chests++;
  const table = c.kind === 'chest' ? 'chest' : c.kind === 'big' ? 'big' : 'feast';
  spawnLoot(m, c.x, c.y - 2, rollItems(m, table));
  const fv = m.cfg.favor;
  gainFavor(m, f, c.kind === 'chest' ? fv.chest : c.kind === 'big' ? fv.bigChest : fv.feastChest, 'chest');
  emit(m, 'chest', { id: f.id, chest: c.id, kind: c.kind, x: c.x, y: c.y });
}

// ---- Shipments: Favor buys one; a blue beam marks where it lands; anyone can open it ----

export const shipCost = (m, f) => Math.round(m.cfg.shipment.cost * mod(f, 'shipCost'));
export const ownDrop = (m, f) => m.drops.find(d => d.owner === f.id && d.state !== 'open');

function callShipment(m, f) {
  const S = m.cfg.shipment;
  if (!S.on || m.phase !== 'live') return;
  const cost = shipCost(m, f);
  if (f.favor < cost) { emit(m, 'shipNo', { id: f.id, why: 'favor' }); return; }
  if (ownDrop(m, f)) { emit(m, 'shipNo', { id: f.id, why: 'busy' }); return; }
  let spot = null;
  for (let k = 0; k < 10 && !spot; k++) {
    const a = rnd(m) * Math.PI * 2, d = 10 + rnd(m) * 18, x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d;
    if (walkableTile(m.map, Math.floor(x / m.map.tile), Math.floor(y / m.map.tile))) spot = { x, y };
  }
  spot = spot || nearestOpen(m.map, f.x, f.y);
  f.favor -= cost; f.ships++;
  const d = { id: m.nextId++, x: spot.x, y: spot.y, owner: f.id, team: f.team, sponsor: f.sponsor, state: 'beam', t: S.beamTime, total: S.beamTime, by: 0 };
  m.drops.push(d);
  emit(m, 'beam', { id: f.id, drop: d.id, x: d.x, y: d.y });
}

function updateDrops(m, dt) {
  const S = m.cfg.shipment;
  for (const d of m.drops) {
    if (d.state === 'beam') {
      d.t -= dt;
      if (d.t <= 0) {
        d.state = 'crate'; d.t = 0;
        for (const g of m.fighters) {                       // the strike: don't stand in the beam
          const dd = Math.hypot(g.x - d.x, g.y - d.y);
          if (g.alive && dd < S.strikeRadius) hurt(m, g, S.strikeDamage, null, 'strike', null, ((g.x - d.x) / (dd || 1)) * 200, ((g.y - d.y) / (dd || 1)) * 200);
        }
        emit(m, 'strike', { drop: d.id, x: d.x, y: d.y });
      }
    } else if (d.state === 'crate') {
      if (d.by) { const o = m.fighters.find(f => f.id === d.by); if (!o || !o.alive || !o.act || o.act.type !== 'open' || o.act.id !== d.id) d.by = 0; }
    } else d.t += dt;
  }
  m.drops = m.drops.filter(d => d.state !== 'open' || d.t < 8);
}

function openDrop(m, f, d) {
  d.state = 'open'; d.t = 0; d.by = 0;
  spawnLoot(m, d.x, d.y, shipItems(m, d.sponsor));
  emit(m, 'crateOpen', { id: f.id, drop: d.id, stolen: d.owner !== f.id && d.team !== f.team, owner: d.owner, x: d.x, y: d.y });
}

// ---- The fog ring ----

function chooseRingTarget(m) {
  const g = m.ring, st = m.cfg.ring.stages[g.stage], map = m.map, half = map.w / 2, TS = map.tile;
  const tr = st.size * half;
  const keepCentre = m.cfg.feast.on && g.stage <= m.cfg.feast.stage;
  const maxShift = Math.min(Math.max(0, g.r - tr), half * 0.4);
  let tx = keepCentre ? map.cx : g.x, ty = keepCentre ? map.cy : g.y;
  for (let k = 0; k < 40; k++) {
    const a = rnd(m) * Math.PI * 2, d = Math.sqrt(rnd(m)) * maxShift, x = g.x + Math.cos(a) * d, y = g.y + Math.sin(a) * d;
    if (x < TS * 4 || y < TS * 4 || x > map.w - TS * 4 || y > map.h - TS * 4) continue;
    if (keepCentre && Math.hypot(x - map.cx, y - map.cy) > tr - TS * 4) continue;
    if (st.size < 0.2 && !walkableTile(map, Math.floor(x / TS), Math.floor(y / TS))) continue;   // the last circles end on dry land
    tx = x; ty = y; break;
  }
  g.tx = tx; g.ty = ty; g.tr = tr;
}

function updateRing(m, dt) {
  const g = m.ring, R = m.cfg.ring, stages = R.stages;
  if (g.state === 'wait') {
    g.t -= dt;
    if (g.t <= 0) {
      g.state = 'shrink'; g.dur = g.t = stages[g.stage].shrink * R.timeScale;
      g.fx = g.x; g.fy = g.y; g.fr = g.r;
      emit(m, 'ringShrink', { stage: g.stage });
    }
  } else if (g.state === 'shrink') {
    g.t -= dt;
    const k = Math.min(1, 1 - g.t / g.dur);
    g.x = g.fx + (g.tx - g.fx) * k; g.y = g.fy + (g.ty - g.fy) * k; g.r = g.fr + (g.tr - g.fr) * k;
    if (g.t <= 0) {
      g.stage++;
      if (g.stage < stages.length) {
        g.state = 'wait'; g.t = stages[g.stage].wait * R.timeScale;
        chooseRingTarget(m);
        emit(m, 'ringWait', { stage: g.stage });
        if (m.cfg.feast.on && g.stage === m.cfg.feast.stage && m.feast.state === 'idle') {
          m.feast.state = 'called'; m.feast.t = m.cfg.feast.delay;
          emit(m, 'feastCall', { t: m.cfg.feast.delay });
        }
      } else { g.state = 'done'; g.t = 0; }
    }
  }
  // Damage outside the circle, a little at a time.
  g.acc += dt;
  if (g.acc >= R.damageEvery) {
    g.acc -= R.damageEvery;
    const dps = g.state === 'done' ? R.finalDps : stages[Math.min(g.stage, stages.length - 1)].dps;
    for (const f of m.fighters) if (f.alive && Math.hypot(f.x - g.x, f.y - g.y) > g.r) hurt(m, f, dps * R.damageEvery, null, 'fog');
  }
}
// Seconds until the fog next moves (or 0 while it's moving).
export const ringTimer = m => (m.ring.state === 'wait' ? m.ring.t : 0);

// ---- The Feast: called halfway through, the best chests appear at the Cornucopia ----

function updateFeast(m, dt) {
  const fe = m.feast;
  if (fe.state !== 'called') return;
  fe.t -= dt;
  if (fe.t > 0) return;
  fe.state = 'spawned';
  const map = m.map, n = m.cfg.feast.chests + Math.floor(m.cfg.match.players / 8);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4, d = map.tile * 2.4 + (map.pedR - map.tile * 2.4) * 0.45;
    const p = nearestOpen(map, map.cx + Math.cos(a) * d, map.cy - 8 + Math.sin(a) * d);
    m.chests.push({ id: m.nextId++, x: p.x, y: p.y, kind: 'feast', opened: false });
  }
  const herbs = [];
  for (let i = 0; i < n; i++) herbs.push({ k: 'herb', n: 2 });
  spawnLoot(m, map.cx, map.cy + map.tile * 1.5, herbs);
  emit(m, 'feast', { x: map.cx, y: map.cy });
}

// ---- The end ----

function checkWin(m) {
  const alive = aliveTeams(m);
  if (alive.size > 1 && m.time < m.cfg.match.maxTime) return;
  let team;
  if (alive.size === 1) team = [...alive][0];
  else if (alive.size === 0) {                     // everyone fell on the same tick: the last to fall wins
    let last = null;
    for (const f of m.fighters) if (!last || f.deathT >= last.deathT) last = f;
    team = last.team;
  } else {                                          // out of time: the healthiest team wins
    let best = null;
    for (const f of m.fighters) if (f.alive && (!best || f.hp + f.armor > best.hp + best.armor)) best = f;
    team = best.team;
  }
  m.phase = 'over'; m.winner = team;
  for (const f of m.fighters) if (f.team === team) f.place = 1;
  for (const f of m.fighters) if (f.alive && f.team !== team) f.place = 2;
  for (const f of m.fighters) cancelAct(m, f);
  emit(m, 'win', { team });
}

export { weaponOf };
