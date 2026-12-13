// COMBAT: swings, arrows, dashes, healing, damage, deaths, Favor and the bounty.
// Everything a fighter does with their buttons, except opening things (that's in match.js).

import { WEAPONS, RARITY, ITEMS, mod } from './data.js';
import { clamp, lerp, angTo, angDiff, segDist2 } from './util.js';
import { lineClear } from './physics.js';
import { spawnLoot } from './loot.js';

export const emit = (m, type, data) => { data.type = type; m.events.push(data); };
export const weaponOf = f => f.weapons[f.slot] || { w: 'fists', r: 0 };
export const NO_INPUT = { mx: 0, my: 0, aim: undefined, atk: false, dash: false, use: false, swap: false, heal: false, call: false };

// Is `target` hidden from `viewer` (someone in a bush, too far away, not just attacking or hit)?
export function hiddenFrom(m, target, viewer) {
  if (!target.inBush || m.time < target.revealT) return false;
  if (viewer && viewer.team === target.team) return false;
  if (viewer && Math.hypot(viewer.x - target.x, viewer.y - target.y) < m.cfg.fighter.bushSeeRange) return false;
  return true;
}

export function gainFavor(m, f, amount, why) {
  const n = Math.round(amount * mod(f, 'favor'));
  f.favor += n; f.favorEarned += n;
  emit(m, 'favor', { id: f.id, amount: n, why });
}

// The buttons one fighter pressed this tick: aim, dash, swap, heal, attack.
export function actFighter(m, f, I, dt) {
  const C = m.cfg.fighter, P = f.prev, pressed = k => !!I[k] && !P[k];
  f.dashCd -= dt; f.swapCd -= dt; f.cd -= dt;
  if (typeof I.aim === 'number' && Number.isFinite(I.aim)) f.aim = I.aim;
  let mx = +I.mx || 0, my = +I.my || 0;
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  f.mx = mx; f.my = my;
  if (m.phase === 'countdown') { f.mx = f.my = 0; return; }

  const a = f.act, W = weaponOf(f), D = WEAPONS[W.w];
  const committed = a && a.type === 'swing' && a.t >= WEAPONS[a.w].windup;   // past the windup, a swing can't be cancelled

  if (pressed('dash') && f.dashCd <= 0 && f.dashT <= 0 && !committed) {
    if (a) cancelAct(m, f);
    const dir = ml > 0.2 ? Math.atan2(my, mx) : f.aim;
    f.dx = Math.cos(dir); f.dy = Math.sin(dir);
    f.dashT = C.dashTime; f.dashCd = C.dashCooldown * mod(f, 'dashCd');
    emit(m, 'dash', { id: f.id });
  }
  if (pressed('swap') && !committed) {
    if (f.act && f.act.type !== 'use') cancelAct(m, f);
    f.slot ^= 1; f.swapCd = C.swapTime;
    emit(m, 'swap', { id: f.id });
  }
  if (pressed('heal') && !f.act && f.dashT <= 0) startHeal(m, f, I.heal);

  // Attacking stops healing and opening.
  if (I.atk && f.act && (f.act.type === 'use' || f.act.type === 'open')) cancelAct(m, f);
  const ready = !f.act && f.cd <= 0 && f.swapCd <= 0 && f.dashT <= 0;
  if (D.kind === 'melee') {
    if (I.atk && ready) f.act = { type: 'swing', w: W.w, r: W.r, t: 0, aim: f.aim, struck: false, hit: [] };
  } else if (D.kind === 'bow') {
    if (I.atk && ready) { f.act = { type: 'draw', w: W.w, r: W.r, t: 0 }; emit(m, 'draw', { id: f.id }); }
    if (f.act && f.act.type === 'draw') {
      f.act.t += dt * mod(f, 'drawSpeed');
      if (!I.atk) fireArrow(m, f, f.act, clamp(f.act.t / D.drawTime, 0, 1));
    }
  }
  if (f.act && f.act.type === 'swing') updateSwing(m, f, dt);
  if (f.act && f.act.type === 'use') {
    f.act.t += dt;
    if (f.act.t >= f.act.dur) finishHeal(m, f);
  }
}

export function cancelAct(m, f) {
  const a = f.act;
  if (!a) return;
  if (a.type === 'open') { const o = a.kind === 'drop' ? m.drops.find(d => d.id === a.id) : null; if (o && o.by === f.id) o.by = 0; }
  f.act = null;
}

function updateSwing(m, f, dt) {
  const a = f.act, D = WEAPONS[a.w];
  a.t += dt;
  if (!a.struck && a.t >= D.windup) {                       // the swing lands: aim locks now, with a small step forward
    a.struck = true; a.aim = f.aim;
    f.vx += Math.cos(a.aim) * D.lunge; f.vy += Math.sin(a.aim) * D.lunge;
    f.revealT = m.time + m.cfg.fighter.revealTime;
    emit(m, 'swing', { id: f.id, w: a.w, aim: a.aim });
  }
  if (a.struck && a.t <= D.windup + D.active + dt * 0.5) meleeHits(m, f, a, D);
  if (a.t >= D.windup + D.active + D.recover) f.act = null;
}

function meleeHits(m, f, a, D) {
  for (const g of m.fighters) {
    if (!g.alive || g === f || g.team === f.team || a.hit.includes(g.id)) continue;
    const d = Math.hypot(g.x - f.x, g.y - f.y);
    if (d > D.reach + g.r) continue;
    const ang = angTo(f.x, f.y, g.x, g.y);
    if (Math.abs(angDiff(a.aim, ang)) > D.arc / 2 && d > f.r + g.r + 3) continue;
    if (!lineClear(m.map, f.x, f.y, g.x, g.y)) continue;       // no hitting through walls
    a.hit.push(g.id);
    const dmg = D.dmg * RARITY[a.r].mult * mod(f, 'meleeDmg') * (m.cfg.damageMul || 1);
    if (hurt(m, g, dmg, f, 'melee', a.w, Math.cos(ang) * D.knock, Math.sin(ang) * D.knock)) f.hits++;
  }
}

function fireArrow(m, f, a, frac) {
  const D = WEAPONS.bow, speed = lerp(D.minSpeed, D.maxSpeed, frac), range = lerp(D.minRange, D.maxRange, frac);
  const dmg = lerp(D.minDmg, D.maxDmg, frac ** 1.4) * RARITY[a.r].mult * mod(f, 'bowDmg') * (m.cfg.damageMul || 1);
  const c = Math.cos(f.aim), s = Math.sin(f.aim);
  m.projectiles.push({ id: m.nextId++, x: f.x + c * 6, y: f.y + s * 6, px: f.x, py: f.y, vx: c * speed, vy: s * speed,
    owner: f.id, team: f.team, dmg, life: range / speed, knock: D.knock * (0.5 + frac), r: a.r, full: frac >= 0.98, dodged: [] });
  f.cd = D.recover; f.act = null; f.shots++;
  f.revealT = m.time + m.cfg.fighter.revealTime;
  emit(m, 'shoot', { id: f.id, frac });
}

export function updateProjectiles(m, dt) {
  const keep = [];
  for (const p of m.projectiles) {
    p.px = p.x; p.py = p.y;
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
    if (!lineClear(m.map, p.x, p.y, nx, ny)) { emit(m, 'thunk', { x: nx, y: ny }); continue; }
    let done = false;
    for (const g of m.fighters) {
      if (!g.alive || g.team === p.team || g.id === p.owner) continue;
      if (segDist2(g.x, g.y, p.x, p.y, nx, ny) > (g.r + 2) ** 2) continue;
      if (g.dashT > 0) { if (!p.dodged.includes(g.id)) { p.dodged.push(g.id); emit(m, 'dodge', { id: g.id }); } continue; }
      const owner = m.fighters.find(o => o.id === p.owner);
      const sp = Math.hypot(p.vx, p.vy);
      if (hurt(m, g, p.dmg, owner || null, 'arrow', 'bow', (p.vx / sp) * p.knock, (p.vy / sp) * p.knock) && owner) owner.hits++;
      done = true; break;
    }
    if (done) continue;
    p.x = nx; p.y = ny; p.life -= dt;
    if (p.life > 0) keep.push(p); else emit(m, 'arrowDrop', { x: p.x, y: p.y });
  }
  m.projectiles = keep;
}

function startHeal(m, f, which) {
  if (f.hp >= f.maxHp) { emit(m, 'healFull', { id: f.id }); return; }
  const missing = f.maxHp - f.hp;
  let item = which === 'herb' || which === 'elixir' ? which : null;
  if (!item) item = missing > 45 && f.items.elixir ? 'elixir' : f.items.herb ? 'herb' : f.items.elixir ? 'elixir' : null;
  if (!item || !f.items[item]) { emit(m, 'noHeal', { id: f.id }); return; }
  f.act = { type: 'use', item, t: 0, dur: ITEMS[item].useTime / mod(f, 'healSpeed') };
  emit(m, 'healStart', { id: f.id, item });
}
function finishHeal(m, f) {
  const item = f.act.item, amt = ITEMS[item].heal * mod(f, 'healAmt');
  f.items[item]--; f.act = null;
  const before = f.hp;
  f.hp = Math.min(f.maxHp, f.hp + amt);
  emit(m, 'heal', { id: f.id, amount: Math.round(f.hp - before), item });
}

// Damage. Armor takes it first (the fog ignores armor). Returns the damage done (0 if dodged).
export function hurt(m, g, amount, src, cause, w = null, kx = 0, ky = 0) {
  if (!g.alive || m.phase === 'over') return 0;
  if (g.dashT > 0 && cause !== 'fog') { emit(m, 'dodge', { id: g.id }); return 0; }
  amount = Math.max(1, Math.round(amount));
  let toArmor = 0;
  if (cause !== 'fog') { toArmor = Math.min(g.armor, amount); g.armor -= toArmor; }
  g.hp -= amount - toArmor;
  g.dmgTaken += amount;
  if (src) src.dmgDealt += amount;
  g.vx += kx; g.vy += ky;
  g.hurtT = m.time; g.revealT = Math.max(g.revealT, m.time + 0.6);
  if (src) g.hurtBy = src.id;
  if (g.act && g.act.type === 'open') cancelAct(m, g);
  emit(m, 'hit', { id: g.id, by: src ? src.id : 0, amount, armor: toArmor, broke: toArmor > 0 && g.armor <= 0, cause, w, x: g.x, y: g.y });
  if (g.hp <= 0) kill(m, g, src, cause, w);
  return amount;
}

function kill(m, g, src, cause, w) {
  g.alive = false; g.hp = 0; g.deathT = m.time; g.act = null; g.dashT = 0;
  g.killedBy = src ? src.id : 0; g.killedWith = w || cause;
  // Everything they carried falls to the ground.
  const items = [];
  for (const wp of g.weapons) if (wp) items.push({ k: 'weapon', w: wp.w, r: wp.r });
  if (g.items.herb) items.push({ k: 'herb', n: g.items.herb });
  if (g.items.elixir) items.push({ k: 'elixir', n: g.items.elixir });
  if (g.armor >= 40) items.push({ k: 'scraps' });
  g.weapons = [null, null]; g.items = { herb: 0, elixir: 0 }; g.armor = 0;
  if (items.length) spawnLoot(m, g.x, g.y, items);
  const key = w || cause;
  m.stats.kills[key] = (m.stats.kills[key] || 0) + 1;
  const wasBounty = g.bounty, victimKills = g.kills;
  g.bounty = false;
  if (src && src !== g && src.team !== g.team) {
    src.kills++;
    gainFavor(m, src, m.cfg.favor.kill, 'kill');
    if (wasBounty) gainFavor(m, src, m.cfg.favor.bountyPerKill * victimKills, 'bounty');
  }
  // Placing: when the last of a team falls, the team's place is the number of teams still standing, plus one.
  const alive = aliveTeams(m);
  if (!alive.has(g.team)) for (const t of m.fighters) if (t.team === g.team) t.place = alive.size + 1;
  emit(m, 'death', { id: g.id, by: g.killedBy, w: key, x: g.x, y: g.y, bounty: wasBounty });
  updateBounty(m);
}

export function aliveTeams(m) {
  const s = new Set();
  for (const f of m.fighters) if (f.alive) s.add(f.team);
  return s;
}

// The crown goes to whoever leads in kills (at least bountyMinKills). The holder keeps it on a tie.
function updateBounty(m) {
  const cur = m.fighters.find(f => f.alive && f.bounty) || null;
  let best = null;
  for (const f of m.fighters) if (f.alive && f.kills >= m.cfg.favor.bountyMinKills && (!best || f.kills > best.kills)) best = f;
  if (cur && best && cur.kills >= best.kills) best = cur;
  for (const f of m.fighters) f.bounty = f === best;
  if (best && best !== cur) emit(m, 'bounty', { id: best.id });
}
