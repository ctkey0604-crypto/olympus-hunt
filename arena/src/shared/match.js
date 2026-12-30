// ONE MATCH. createMatch() sets it up; stepMatch() moves it forward one tick, given every seat's buttons.
// Teams start in their forts; a fallen fighter comes back at the team's Hearth (or the camp behind the fort while the
// Hearth is out); the first team to the kill target wins, or the team ahead when time runs out.
// The match is plain data, so later a Cloudflare server can run it and send it to phones as it is.

import { rnd, pick, hash } from './rng.js';
import { generateMap } from './map.js';
import { moveCircle, nearestOpen, walkableTile, flagsAt, legs, bodies, propAt } from './physics.js';
import { F } from './map.js';
import { PIECES, WEAPONS, ITEMS, LOOKS, TEAMS, BUILDINGS, CUSTOM, SPELLS, SKINS, lookFrom, freshBotName, fits } from './data.js';
import { rollItems, shipItems, spawnLoot } from './loot.js';
import { emit } from './events.js';
import { clamp } from './util.js';
import { actFighter, updateProjectiles, updateFires, hurt, gainCoins, cancelAct, weaponOf, NO_INPUT, towerShot, turretShot, manMortar, manning, rememberPlaces, BACK_MOST } from './combat.js';
import { addPiece, pieceAt, damagePiece, pieceDamage, tryBuild, hearthSafe, buildingsOf, claimOf } from './build.js';
import { joinSeat } from './seats.js';
import { updateNature } from './nature.js';
import { updateFollow } from './follow.js';
import { say } from './chat.js';
import { updateMechs, mechWait, boardMech } from './mech.js';

// people: [{ name }] for the people playing (offline: just you). Bots take every other seat.
export function createMatch({ seed, cfg, people = [] }) {
  const map = generateMap(seed, cfg);
  const m = {
    seed, cfg, map, tick: 0, time: 0, phase: 'countdown', countdown: cfg.match.countdown, liveT: 0,
    rng: hash(seed, 1234), nextId: 1,
    fighters: [], golems: [], projectiles: [], loot: [], chests: [], drops: [], fires: [], builds: {}, cover: {}, claimV: 0, regrow: [],
    teams: [], events: [], winner: -1, stats: { kills: {} },
  };
  for (const fort of map.forts) {
    const T = TEAMS[fort.team];
    m.teams.push({ id: fort.team, name: T.name, color: T.color, score: 0, kills: 0, hearths: 0, bpoints: 0, hearth: true, hearthBackT: 0 });   // score: kills plus Hearths plus buildings
    for (const p of fort.posts) addPiece(m, p.tx, p.ty, 'wall', fort.team);   // just four corner posts: the team builds the rest, any way it likes
    addPiece(m, fort.tx, fort.ty, 'hearth', fort.team);
    for (let s = 0; s < cfg.match.teamSize; s++) {
      const sp = fort.spawns[s % fort.spawns.length];
      const f = makeFighter(m, { name: freshBotName(m, () => rnd(m)), team: fort.team, x: sp.x, y: sp.y,
        look: botLook(m, T) });
      f.aim = Math.atan2(map.cy - f.y, map.cx - f.x);
      m.fighters.push(f);
    }
  }
  for (const p of people) {                          // people wear the look they made (their team's colour on the tunic)
    const f = joinSeat(m, p.name);
    if (f && p.look) f.look = lookFrom(p.look, TEAMS[f.team]);
    if (f) f.lv = Math.max(1, Math.min(99, p.lv | 0 || 1));   // (their level: the other teams' bots adjust to it, quietly)
    if (f) f.party = p.party || 0;                    // friends who came as a party (online): shown with a gold marker
  }
  for (const f of m.fighters) arm(m, f);
  for (const c of map.chests) m.chests.push({ id: m.nextId++, x: c.x, y: c.y, kind: c.kind, opened: false, refillT: 0 });
  return m;
}

function makeFighter(m, o) {
  const C = m.cfg.fighter;
  return {
    id: m.nextId++, name: o.name, team: o.team, ctrl: 'bot', look: o.look,
    x: o.x, y: o.y, px: o.x, py: o.y, vx: 0, vy: 0, wx: 0, wy: 0, mx: 0, my: 0, aim: 0, r: C.radius, moving: false,
    hp: C.hp, maxHp: C.hp, armor: 0, alive: true, deathT: 0, killedBy: 0, killedWith: null, respawnT: 0, shieldT: 0,
    stamina: C.stamina, maxStamina: C.stamina, staminaT: -9, exhausted: false, sprinting: false, rollT: 0, rollCd: 0, rdx: 0, rdy: 0,
    weapons: [null, null], slot: 0, items: { herb: 0, elixir: 0, fire: 0 }, spell: '', wardT: -9, slowT: -9, coins: 0, wood: 0, stone: 0,
    kills: 0, assists: 0, deaths: 0, dmgDealt: 0, dmgTaken: 0, shots: 0, hits: 0, chests: 0, ships: 0, built: 0, coinsEarned: 0, swings: 0, wrecked: 0, hearthsOut: 0,
    act: null, cd: 0, swapCd: 0, revealT: -9, hurtT: -9, fightT: -9, hurtBy: 0, lastHitBy: 0, lastHitT: -9, inBush: false, prev: {}, bot: null, mech: null,
  };
}
// A bot's look: random choices from the customizing lists.
function botLook(m, T) {
  const c = {};
  for (const k of Object.keys(CUSTOM)) c[k] = Math.floor(rnd(m) * CUSTOM[k].options.length);
  if (c.style === 5 && rnd(m) < 0.6) c.style = 0;     // fewer bald heads
  c.hat = rnd(m) < 0.55 ? 0 : Math.min(c.hat, 4);      // bots wear the plainer hats (the horned helm and crown are earned)
  if (c.outfit >= 10) c.outfit -= 10;
  // about one in three has a skin from a crate, never better than Rare. Not from the match's dice.
  const q = Math.imul((m.seed | 0) ^ (m.nextId * 7919), 2654435761) >>> 0, on = ['golem', 'fire', 'magic', 'trail', 'head'][(q >>> 20) % 15]; if (on) { const ok = SKINS[on].map((s, i) => i).filter(i => i && SKINS[on][i].tier < 3); c[on] = ok[(q >>> 9) % ok.length]; }
  return lookFrom(c, T);
}
// The weapon your team's armory gives you (the kind you picked, at the armory's level), or null with no armory.
export function armoryWeapon(m, f) {
  const a = Object.values(m.builds).find(b => b.team === f.team && b.kind === 'armory');
  if (!a) return null;
  const A = BUILDINGS.armory;
  return { w: fits(m, A.weapons.includes(f.pick) ? f.pick : 'sword'), r: A.levels[(a.level || 1) - 1].r };
}
// What you come back with: your armory's weapon if your team has one standing, else nothing but fists.
function arm(m, f) {
  const w = armoryWeapon(m, f);
  f.weapons = [w, null]; f.slot = 0;
  f.items = { herb: 0, elixir: 0, fire: 0 };
}

export const timeLeft = m => (m.phase === 'countdown' ? m.cfg.match.timeLimit : Math.max(0, m.cfg.match.timeLimit - (m.time - m.liveT)));

// One tick. inputs: { [fighterId]: buttons }. Events from this tick end up in m.events (read them before the next step).
export function stepMatch(m, inputs) {
  const cfg = m.cfg, dt = 1 / cfg.tickRate;
  m.events.length = 0;
  for (const f of m.fighters) { f.px = f.x; f.py = f.y; }

  if (m.phase === 'countdown') {
    const before = Math.ceil(m.countdown);
    m.countdown -= dt;
    if (Math.ceil(m.countdown) !== before && m.countdown > 0) emit(m, 'count', { n: Math.ceil(m.countdown) });
    if (m.countdown <= 0) { m.phase = 'live'; m.liveT = m.time; emit(m, 'start', {}); }
  }

  let still = null;                                       // (online: whose buttons haven't arrived yet. They wait: net.js)
  for (const f of m.fighters) {
    const given = inputs[f.id], list = Array.isArray(given) ? given : [given || NO_INPUT];   // (a list: a person online, catching up)
    if (given && given.say && f.ctrl === 'human' && typeof given.say.text === 'string') say(m, f, given.say.text, !!given.say.all);   // chat (fallen people can talk too)
    for (const I of list) if (typeof I.pick === 'string' && BUILDINGS.armory.weapons.includes(I.pick)) f.pick = I.pick;   // the armory weapon you want
    if (!f.alive) {
      for (const I of list) if (I.spawn !== undefined) f.spawnAt = I.spawn;   // where to come back: 0 the Hearth, or an outpost's id
      if (m.phase === 'live') { f.respawnT -= dt; if (f.respawnT <= 0) respawn(m, f); }
      continue;
    }
    if (!list.length) { (still || (still = new Set())).add(f); continue; }
    if (f.ctrl === 'human') { const v = list[list.length - 1].v; f._back = Number.isFinite(v) ? Math.max(0, Math.min(BACK_MOST, m.tick - Math.round(v))) : 0; }   // (online: how far in the past their screen shows everybody else)
    for (let k = 0; k < list.length && f.alive; k++) { if (k) moveFighter(m, f, dt); doButtons(m, f, list[k], dt); }
  }
  moveFighters(m, dt, still);
  rememberPlaces(m);
  updateProjectiles(m, dt);
  updateFires(m, dt);
  if (cfg.rich && m.tick % 300 === 0) for (const f of m.fighters) if (f.alive) for (const k of ['wood', 'stone', 'coins']) f[k] = Math.max(f[k], 200);   // (Playtest)
  if (cfg.freeScroll && m.tick % 300 === 0) for (const f of m.fighters) if (f.alive && !f.spell) f.spell = cfg.freeScroll;   // (Playtest)
  autoPickup(m);
  if (m.phase === 'live') {
    updateDrops(m, dt);
    updateMechs(m, dt);
    updateWorld(m);
    updateFollow(m);
    checkWin(m);
  } else if (m.phase === 'over') {
    for (const d of m.drops) if (d.state === 'open') d.t += dt;
  }
  m.tick++; m.time += dt;
}

const pressed = I => ({ atk: !!I.atk, roll: !!I.roll, use: !!I.use, swap: !!I.swap, heal: !!I.heal, call: !!I.call, fire: !!I.fire, upgrade: !!I.upgrade, cast: !!I.cast });
// One living fighter's buttons for one tick (the moving comes after).
function doButtons(m, f, I, dt) {
  if (f.mech) { actFighter(m, f, I, dt); f.prev = pressed(I); return; }   // (its hands are too big for anything else)
  interact(m, f, I, dt);
  if (I.call && !f.prev.call) callShipment(m, f);
  if (I.build && m.phase === 'live') tryBuild(m, f, I.build);
  if (I.upgrade && !f.prev.upgrade && m.phase === 'live') {   // at your armory: upgrade it
    const t = useTarget(m, f);
    if (t && t.kind === 'armory') tryBuild(m, f, { kind: 'armory', tx: t.o.tx, ty: t.o.ty });
  }
  actFighter(m, f, I, dt);
  f.prev = pressed(I);
}
// Online, a person's own screen plays their buttons at once, on its own copy of their fighter (client/netplay.js): the
// moving, rolling, swinging and stamina above, without touching anything or anyone else. w: a stand-in for the match
// (w.guess: swings don't land). before: the buttons of the tick before, when starting from the server's copy.
export function guessTick(w, f, I, dt, before) {
  if (before || !f.prev) f.prev = pressed(before || {});
  const a = f.act;
  if (a && a.type === 'open') { if (!I.use || f.rollT > 0) f.act = null; else a.t = Math.min(a.dur, a.t + dt); }
  actFighter(w, f, I, dt);
  f.prev = pressed(I);
  moveFighter(w, f, dt);
}

function respawn(m, f) {
  const fort = m.map.forts[f.team], tm = m.teams[f.team];
  let x, y;
  const out = f.spawnAt ? Object.values(m.builds).find(b => b.id === f.spawnAt && b.team === f.team && b.kind === 'outpost') : null;
  if (out) { const a = rnd(m) * Math.PI * 2; x = (out.tx + 1) * m.map.tile + Math.cos(a) * 26; y = (out.ty + 1) * m.map.tile + Math.sin(a) * 26; }
  else if (tm.hearth) {                              // somewhere open in your territory, picked at random (Connor, 15 Dec)
    const at = randomHome(m, f.team) || fort.spawns[Math.floor(rnd(m) * fort.spawns.length)]; x = at.x; y = at.y;
  }
  else { x = fort.camp.x + (rnd(m) - 0.5) * 24; y = fort.camp.y + (rnd(m) - 0.5) * 24; }
  const p = nearestOpen(m.map, x, y, f.team);
  const C = m.cfg.fighter;
  Object.assign(f, { x: p.x, y: p.y, px: p.x, py: p.y, vx: 0, vy: 0, wx: 0, wy: 0, alive: true, hp: f.maxHp, armor: 0, mech: null, r: C.radius, stamina: C.stamina, exhausted: false,
    sprinting: false, rollT: 0, rollCd: 0, act: null, cd: 0, swapCd: 0, shieldT: m.time + m.cfg.match.spawnShield, lastHitBy: 0, prev: {} });
  f.aim = Math.atan2(m.map.cy - f.y, m.map.cx - f.x);
  arm(m, f);
  emit(m, 'respawn', { id: f.id, x: f.x, y: f.y, camp: !tm.hearth && !out, outpost: !!out });
}

// A random open spot in a team's territory (near its Hearth or one of its buildings), not on top of the Hearth and not
// where an enemy is standing close by.
function randomHome(m, team) {
  const map = m.map, TS = map.tile, fo = map.forts[team], R = m.cfg.map.buildRadius + 6;
  for (let i = 0; i < 60; i++) {
    const tx = fo.tx + Math.round((rnd(m) * 2 - 1) * R), ty = fo.ty + Math.round((rnd(m) * 2 - 1) * R);
    if (Math.max(Math.abs(tx - fo.tx), Math.abs(ty - fo.ty)) < 2 || !claimOf(m, team, tx, ty) || !walkableTile(map, tx, ty) || pieceAt(m, tx, ty)) continue;
    const x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
    if (m.fighters.some(g => g.alive && g.team !== team && Math.hypot(g.x - x, g.y - y) < 90)) continue;
    return { x, y };
  }
  return null;
}
function moveFighter(m, f, dt) {
  const C = m.cfg.fighter, fr = Math.exp(-C.knockFriction * dt);
  let vx, vy;
  if (f.rollT > 0) {                                     // a roll: fast at first, slowing to a stop
    const k = 1 - f.rollT / C.rollTime, sp = C.rollSpeed * (1 - 0.8 * k);
    vx = f.rdx * sp; vy = f.rdy * sp;
    if (!f.mech) { f.wx = vx; f.wy = vy; }                 // (and out of it into a walk, with no jerk)
  } else {
    let sp = f.mech ? (m.time < f.mech.wakeT ? 0 : m.cfg.mech.speed) : C.speed;
    const a = f.act;
    if (a) sp *= a.type === 'man' ? 0 : a.type === 'swing' ? (carried(f, a) ? C.carry : a.ch && !a.struck ? WEAPONS[a.w].charge.move : WEAPONS[a.w].moveMul) : a.type === 'draw' ? WEAPONS.bow.drawMove : a.type === 'use' ? C.healMoveMul : a.type === 'blast' ? SPELLS.bolt.moveMul : a.type === 'spell' ? SPELLS.fireball.moveMul : C.openMoveMul;
    if (m.time < f.slowT) sp *= SPELLS.frost.slow;            // frost
    if (f.sprinting) sp *= C.sprintMul;
    else if (f.exhausted) sp *= C.exhaustedSpeed;
    vx = f.mx * sp; vy = f.my * sp;
    if (!f.mech) {                                       // on foot: up to speed, down again and round corners in a moment, never in one jump
      const k = 1 - Math.exp(-C.ease * dt), x = f.wx || 0, y = f.wy || 0;
      f.wx = Math.abs(vx - x) < 1 ? vx : x + (vx - x) * k; f.wy = Math.abs(vy - y) < 1 ? vy : y + (vy - y) * k;
      vx = f.wx; vy = f.wy;
    }
  }
  vx += f.vx; vy += f.vy;
  moveCircle(m.map, f, vx * dt, vy * dt, f.r, legs(f));
  f.vx *= fr; f.vy *= fr;
  if (Math.abs(f.vx) < 1) f.vx = 0;
  if (Math.abs(f.vy) < 1) f.vy = 0;
}
// Swinging out of a run: you keep going until the blow has landed (act.run: you were really running when it began, so never on swing after swing).
const carried = (f, a) => a.run && a.t + (a.ch || 0) < WEAPONS[a.w].windup + WEAPONS[a.w].active && f.mx * Math.cos(f.aim) + f.my * Math.sin(f.aim) > 0.5;
function moveFighters(m, dt, still) {
  const map = m.map;
  for (const f of m.fighters) {
    if (!f.alive) continue;
    if (!still || !still.has(f)) moveFighter(m, f, dt);
    f.moving = Math.hypot(f.x - f.px, f.y - f.py) > 0.2;
  }
  // Fighters don't stand inside each other (rolling slips past).
  const fs = bodies(m);
  for (let i = 0; i < m.fighters.length; i++) {
    const a = fs[i]; if (!a.alive) continue;
    for (let j = i + 1; j < fs.length; j++) {
      const b = fs[j]; if (!b.alive || a.rollT > 0 || b.rollT > 0 || (b.empty && a.bot && a.bot.slipT > m.time)) continue;
      const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.01, push = min - d, ka = b.empty ? 1 : a.mech ? (b.mech ? 0.5 : 0) : b.mech ? 1 : 0.5, ux = d2 ? dx / d : 1, uy = d2 ? dy / d : 0;
      a.x -= ux * push * ka; a.y -= uy * push * ka; b.x += ux * push * (1 - ka); b.y += uy * push * (1 - ka);   // (nobody shoves a Golem)
    }
  }
  for (const f of m.fighters) if (f.alive) {
    moveCircle(map, f, 0, 0, f.r, legs(f));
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
        if (!f.alive || f.mech || (l.lock === f.id && m.time < l.lockT)) continue;
        if (Math.hypot(f.x - l.x, f.y - l.y) > f.r + 7) continue;
        if (takeAuto(m, f, l)) { gone = true; break; }
      }
    }
    if (!gone) keep.push(l);
  }
  m.loot = keep;
}
// Coins, heals, fire and armor are picked up by walking over them (if there's room); a weapon too, if a hand is free.
function takeAuto(m, f, l) {
  const it = l.item;
  if (it.k === 'coins') { gainCoins(m, f, it.n, 'pickup'); return true; }
  if (it.k === 'herb' || it.k === 'elixir' || it.k === 'fire') {
    const room = ITEMS[it.k].max - f.items[it.k];
    if (room <= 0) return false;
    const n = Math.min(room, it.n);
    f.items[it.k] += n; it.n -= n;
    emit(m, 'pickup', { id: f.id, item: { k: it.k, n } });
    return it.n <= 0;
  }
  if (it.k === 'spell') {                              // a scroll: one at a time (walk over another and it stays there)
    if (f.spell) return false;
    f.spell = it.s; emit(m, 'pickup', { id: f.id, item: it });
    return true;
  }
  if (it.k === 'scraps' || it.k === 'plate') {
    const cap = m.cfg.fighter.maxArmor;
    if (f.armor >= cap) return false;
    f.armor = Math.min(cap, f.armor + ITEMS[it.k].armor);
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

// What "use" would do for this fighter right now (also used by the screen for the prompt): the closest weapon on
// the ground, chest or landed shipment within reach.
export function useTarget(m, f) {
  if (f.mech) return null;
  const R = m.cfg.fighter.useRange;
  let best = null, bd = R, later = null;
  // An empty Golem you may climb into comes before anything else in reach, your own first; one you can't yet, after it all.
  if (m.golems.length && (f.ctrl !== 'bot' || (f.bot && f.bot.gkind === 'golem'))) {
    let gd = Infinity, got = null;
    for (const g of m.golems) {
      const wait = mechWait(m, f, g), d = Math.hypot(f.x - g.x, f.y - g.y) - g.r, v = d + wait * 100 - (g.by === f.id ? 1000 : 0);
      if (wait < Infinity && d < R && v < gd) { gd = v; got = { kind: 'golem', o: g, wait }; }
    }
    if (got && !got.wait) return got;
    later = got;
  }
  for (const l of m.loot) {
    if (l.item.k !== 'weapon' || (l.lock === f.id && m.time < l.lockT)) continue;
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
  for (const b of Object.values(m.builds)) {          // your armory: take a weapon
    if (b.kind !== 'armory' || b.team !== f.team) continue;
    const TS = m.map.tile, nx = Math.max(b.tx * TS, Math.min(f.x, (b.tx + 2) * TS)), ny = Math.max(b.ty * TS, Math.min(f.y, (b.ty + 2) * TS));
    const d = Math.hypot(f.x - nx, f.y - ny);
    if (d < R && d < bd) { bd = d; best = { kind: 'armory', o: b, item: armoryWeapon(m, f) }; }
  }
  if (!m.noMortar) for (const b of buildingsOf(m, f.team)) {   // your team's mortar, with nobody at it (one that's taken: only with nothing else in reach)
    if (b.kind !== 'mortar') continue;
    const TS = m.map.tile, d = Math.hypot(f.x - clamp(f.x, b.tx * TS, (b.tx + 2) * TS), f.y - clamp(f.y, b.ty * TS, (b.ty + 2) * TS));
    if (d >= Math.min(R, bd)) continue;
    const who = manning(m, b);
    if (who && best) continue;
    bd = d; best = { kind: 'mortar', o: b, busy: !!who };
  }
  return best || later;
}

// Would the armory only take away what you hold for the same thing, no better? (Both hands full, and what's in your hand is that weapon already.)
export const noBetter = (f, item) => { const old = f.weapons[f.slot]; return !!(old && item && f.weapons[f.slot ^ 1] && old.w === item.w && old.r >= item.r); };
function interact(m, f, I, dt) {
  const a = f.act;
  if (a && a.type === 'open') {
    const o = a.kind === 'drop' ? m.drops.find(d => d.id === a.id) : m.chests.find(c => c.id === a.id);
    const far = !o || Math.hypot(f.x - o.x, f.y - o.y) > m.cfg.fighter.useRange + 6;
    if (!I.use || far || f.rollT > 0 || (a.kind === 'chest' && o.opened) || (a.kind === 'drop' && o.state !== 'crate')) { cancelAct(m, f); return; }
    a.t += dt;
    if (a.t >= a.dur) { f.act = null; a.kind === 'drop' ? openDrop(m, f, o) : openChest(m, f, o); }
    return;
  }
  if (!I.use || f.prev.use || a || f.rollT > 0 || m.phase === 'countdown') return;
  const tgt = useTarget(m, f);
  if (!tgt) return;
  if (tgt.kind === 'loot') {
    const l = tgt.o, old = f.weapons[f.slot];
    f.weapons[f.slot] = { w: l.item.w, r: l.item.r };
    m.loot.splice(m.loot.indexOf(l), 1);
    if (old) spawnLoot(m, f.x, f.y, [{ k: 'weapon', w: old.w, r: old.r }], f.id, 1.2);
    emit(m, 'pickup', { id: f.id, item: l.item });
  } else if (tgt.kind === 'armory') {                 // into an empty hand if there is one, else in place of what you hold
    if (m.time < (f.armoryT || 0)) return;
    const slot = !f.weapons[f.slot] ? f.slot : !f.weapons[f.slot ^ 1] ? f.slot ^ 1 : f.slot;
    if (noBetter(f, tgt.item)) return;                // (it used to take a Fine sword off you for a Common one)
    f.armoryT = m.time + BUILDINGS.armory.takeEvery;
    f.weapons[slot] = { ...tgt.item }; f.slot = slot;
    emit(m, 'pickup', { id: f.id, item: { k: 'weapon', ...tgt.item }, armory: true });
  } else if (tgt.kind === 'golem') {
    if (!tgt.wait) boardMech(m, f, tgt.o);
  } else if (tgt.kind === 'mortar') {
    if (!tgt.busy) manMortar(m, f, tgt.o);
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
  c.refillT = m.time + (c.kind === 'big' ? m.cfg.chests.bigRefill : m.cfg.chests.refill);
  const table = c.kind === 'big' ? 'big' : 'chest';
  spawnLoot(m, c.x, c.y - 2, rollItems(m, table, c.kind === 'big' ? m.cfg.coins.bigChest : m.cfg.coins.chest), 0, 0, f);
  emit(m, 'chest', { id: f.id, chest: c.id, kind: c.kind, x: c.x, y: c.y });
}

// ---- Shipments: coins buy a supply crate, flung in by catapult; its shadow marks where it lands; anyone can open it ----

export const shipCost = m => m.cfg.shipment.cost;
export const ownDrop = (m, f) => m.drops.find(d => d.owner === f.id && d.state !== 'open');

// Could a crate land on this tile? With `round` 1, only with open ground all round it, so it never plugs a doorway or a gap in a wall.
function dropRoom(m, tx, ty, round) {
  const map = m.map, i = ty * map.n + tx;
  for (let y = ty - round; y <= ty + round; y++) for (let x = tx - round; x <= tx + round; x++) if (!walkableTile(map, x, y) || propAt(map, x, y)) return false;
  return !m.drops.some(d => d.state !== 'open' && Math.floor(d.y / map.tile) * map.n + Math.floor(d.x / map.tile) === i);
}
// The nearest tile with room, open ground all round if there's any close by.
function dropNear(m, x, y) {
  const TS = m.map.tile, tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  for (const round of [1, 0]) for (let r = 1; r <= 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && dropRoom(m, tx + dx, ty + dy, round)) return { x: (tx + dx + 0.5) * TS, y: (ty + dy + 0.5) * TS };
  return nearestOpen(m.map, x, y);
}
// Landed, a crate is solid (nobody walks through it); opened, it's out of the way.
const dropSolid = (m, d, on) => { m.map.prop[Math.floor(d.y / m.map.tile) * m.map.n + Math.floor(d.x / m.map.tile)] = on ? 1 : 0; };

function callShipment(m, f) {
  const S = m.cfg.shipment, TS = m.map.tile;
  if (!S.on || m.phase !== 'live') return;
  if (f.coins < S.cost) { emit(m, 'shipNo', { id: f.id, why: 'coins' }); return; }
  if (ownDrop(m, f)) { emit(m, 'shipNo', { id: f.id, why: 'busy' }); return; }
  let spot = null;
  for (let k = 0; k < 12 && !spot; k++) {
    const a = rnd(m) * Math.PI * 2, d = S.crushRadius + 12 + rnd(m) * 16, x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d;   // a few steps away, not on your head
    if (dropRoom(m, Math.floor(x / TS), Math.floor(y / TS), 1)) spot = { x, y };
  }
  spot = spot || dropNear(m, f.x, f.y);
  spot.x = (Math.floor(spot.x / TS) + 0.5) * TS; spot.y = (Math.floor(spot.y / TS) + 0.5) * TS;   // (the middle of a tile: once down it's solid, like a chest)
  f.coins -= S.cost; f.ships++;
  const d = { id: m.nextId++, x: spot.x, y: spot.y, owner: f.id, team: f.team, state: 'flying', t: S.flightTime, total: S.flightTime, by: 0,
    from: Math.atan2(m.map.forts[f.team].y - spot.y, m.map.forts[f.team].x - spot.x) };   // it comes from the direction of home
  m.drops.push(d);
  emit(m, 'shipCall', { id: f.id, drop: d.id, x: d.x, y: d.y });
}

function updateDrops(m, dt) {
  const S = m.cfg.shipment, TS = m.map.tile;
  for (const d of m.drops) {
    if (d.state === 'flying') {
      d.t -= dt;
      if (d.t <= 0) {
        d.state = 'crate'; d.t = 0; dropSolid(m, d, true);
        for (const g of m.fighters) {                       // don't stand where it lands
          const dd = Math.hypot(g.x - d.x, g.y - d.y);
          if (g.alive && dd < S.crushRadius) hurt(m, g, S.crushDamage, null, 'crate', null, ((g.x - d.x) / (dd || 1)) * 200, ((g.y - d.y) / (dd || 1)) * 200);
        }
        const cx = Math.floor(d.x / TS), cy = Math.floor(d.y / TS);
        for (let ty = cy - 1; ty <= cy + 1; ty++) for (let tx = cx - 1; tx <= cx + 1; tx++) { const b = pieceAt(m, tx, ty); if (b) damagePiece(m, b, pieceDamage(m, b, 'crate'), null, 'crate'); }
        emit(m, 'crateLand', { drop: d.id, x: d.x, y: d.y });
      }
    } else if (d.state === 'crate') {
      if (d.by) { const o = m.fighters.find(f => f.id === d.by); if (!o || !o.alive || !o.act || o.act.type !== 'open' || o.act.id !== d.id) d.by = 0; }
    } else d.t += dt;
  }
  m.drops = m.drops.filter(d => d.state !== 'open' || d.t < 8);
}
function openDrop(m, f, d) {
  d.state = 'open'; d.t = 0; d.by = 0; dropSolid(m, d, false);
  spawnLoot(m, d.x, d.y, shipItems(m), 0, 0, f);
  emit(m, 'crateOpen', { id: f.id, drop: d.id, stolen: d.team !== f.team, owner: d.owner, x: d.x, y: d.y });
}

// ---- The world ticking along: chests refill, old loot fades, Hearths relight ----

// A mill or quarry sees to what's worn: each wooden (or stone) piece of the team's that nobody has hit for a moment. Returns where, for the screen.
function mend(m, team, mat) {
  const M = BUILDINGS.mend, out = [];
  for (const b of Object.values(m.builds)) {
    if (b.team !== team || b.hp >= b.maxHp || b.kind === 'hearth' || PIECES[b.kind].mat !== mat || m.time - b.hitT < M.quiet) continue;
    b.hp = Math.min(b.maxHp, b.hp + Math.round(b.maxHp * M.share)); if (out.length < 24) out.push([b.tx, b.ty]);
  }
  return out;
}
// The buildings at work: mills and quarries hand out wood and stone, watchtowers and turrets shoot.
function updateBuildings(m, dt) {
  const B = BUILDINGS, payday = m.tick % Math.round(B.income.every * m.cfg.tickRate) === 0;
  for (const tm of m.teams) for (const b of buildingsOf(m, tm.id)) {
    if (payday && (b.kind === 'mill' || b.kind === 'quarry')) {
      const res = b.kind === 'mill' ? 'wood' : 'stone', n = B.income[res], low = [];
      for (const f of m.fighters) if (f.team === tm.id && f.alive) { const k = f[res] < B.income.low ? B.income.more : 1; if (k > 1) low.push(f.id); f[res] = Math.min(m.cfg.gather.max, f[res] + n * k); }
      const mended = mend(m, tm.id, res);
      emit(m, 'income', { id: b.id, team: tm.id, res, n, low, mended, x: (b.tx + 1) * m.map.tile, y: (b.ty + 1) * m.map.tile });
    }
    if (b.kind === 'tower' || b.kind === 'turret') {
      const D = B[b.kind];
      b.cd = (b.cd || 0) - dt;
      if (b.cd > 0) continue;
      const x = (b.tx + 1) * m.map.tile, y = (b.ty + 1) * m.map.tile - 20;     // the archer stands up top, the brazier burns up there
      let tgt = null, bd = Infinity;
      for (const g of b.kind === 'turret' ? bodies(m) : m.fighters) { if (!g.alive || g.team === tm.id || (b.kind === 'turret' && !g.mech)) continue; const d = Math.hypot(g.x - x, g.y - y); if (d >= D.range) continue; const v = d - (g.empty ? -1000 : 0); if (v < bd) { bd = v; tgt = g; } }
      if (!tgt) { b.cd = 0.3; continue; }
      (b.kind === 'tower' ? towerShot : turretShot)(m, b, x, y, tgt);
      b.cd = D.every;
    }
  }
}

function updateWorld(m) {
  updateNature(m);
  updateBuildings(m, 1 / m.cfg.tickRate);
  if (m.phase === 'live' && !m.safeOver && !hearthSafe(m)) { m.safeOver = true; emit(m, 'safeOver', {}); }
  for (const c of m.chests) if (c.opened && m.time >= c.refillT) { c.opened = false; emit(m, 'chestRefill', { chest: c.id, x: c.x, y: c.y }); }
  if (m.tick % 30 === 0) m.loot = m.loot.filter(l => l.t < 0 || m.time - l.t < m.cfg.loot.despawn);
  for (const tm of m.teams) {
    if (tm.hearth || m.time < tm.hearthBackT) continue;
    const fort = m.map.forts[tm.id];
    const had = pieceAt(m, fort.tx, fort.ty);
    if (had) continue;
    addPiece(m, fort.tx, fort.ty, 'hearth', tm.id, 0.6);
    tm.hearth = true;
    for (const g of m.fighters) if (g.alive) moveCircle(m.map, g, 0, 0, g.r, legs(g));   // nobody stands inside it
    emit(m, 'hearthUp', { team: tm.id, x: fort.x, y: fort.y });
  }
}

// ---- The end: the points target, a Hearth put out (if that's set to win), or the clock ----

function checkWin(m) {
  const target = m.cfg.match.killsToWin;
  let winner = -1;
  const top = m.teams.slice().sort((a, b) => b.score - a.score);
  if (m.hearthWin) winner = m.hearthWin.by;
  else if (top[0].score >= target) winner = top[0].id;
  else if (m.time - m.liveT >= m.cfg.match.timeLimit) winner = top[0].score > top[1].score ? top[0].id : -2;   // -2: a draw
  else return;
  m.phase = 'over'; m.winner = winner;
  for (const f of m.fighters) cancelAct(m, f);
  emit(m, 'win', { team: winner });
}

export { weaponOf };
