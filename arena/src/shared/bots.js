// BOT BRAINS. A bot looks at the match the way a player looks at the screen, decides what it wants, then presses the
// same buttons a player presses. No special powers: it can't see into bushes, reacts late, aims imperfectly (how late
// and how badly depends on the skill setting), and gets sharper the more real players it faces.
//
// Every bot has a job on its team: a BUILDER gathers wood and stone and keeps the fort's walls up (and turns them to
// stone), a GUARD stays home and defends, FIGHTERS go out to loot and fight. Anyone carrying a firebomb raids the
// team that's winning. Two speeds: a few times a second it DECIDES; every tick it ACTS on that decision.

import { rnd, rndRange, pickWeighted } from './rng.js';
import { clamp, lerp, angTo, angDiff } from './util.js';
import { WEAPONS, WEAPON_VALUE, RARITY, ITEMS, PIECES, BUILDINGS, SPELLS } from './data.js';
import { lineClear, pathClear, nearestOpen, firstBlock, tileAt, walkableTile, blocksMove, clearOfProps, legs } from './physics.js';
import { T, TILE_FLAGS, F } from './map.js';
import { findPath, golemPath } from './path.js';
import { hiddenFrom, weaponOf, manning } from './combat.js';
import { shipCost, ownDrop, useTarget } from './match.js';
import { mechCheck, mechWait } from './mech.js';
import { pieceAt, buildCheck, hearthSafe, claimOf, enemyClaim, countOf, footprint, sizeOf, isBuilding, buildingsOf } from './build.js';

export function botInputs(m, out) {
  m._paths = m.cfg.bots.pathsPerTick;
  if (m.phase === 'live' && m.tick % (15 * m.cfg.tickRate) === 0) adaptSkill(m);
  if (m.tick % TRACK === 0) track(m);
  for (const f of m.fighters) if (f.ctrl === 'bot') out[f.id] = think(m, f);
  return out;
}

// EYES AND HANDS. What a person does about somebody is about where they were a moment ago, and their hands don't change direction sixty
// times a second. Bots took a moment before going for somebody new, but then followed their every step at once (Connor, 25 Dec: "there is no
// input delay with bots", "a bit more natural", not slow). Now they fight what they saw a moment before (seen: about 0.16 s at the usual
// skill, 0.1 at the best, each a little different), guessing on from how it was moving, as people do, so a sudden turn or a stop
// makes them miss; and in a fight they keep to a direction for a tenth of a second or two (hands). A Golem's slams have a delay of their own.
const TRACK = 2, KEPT = 24;                              // where everybody was, every 2 ticks, for 0.8 s
function track(m) {
  const K = m._track || (m._track = new Map());
  for (const g of m.fighters) { let L = K.get(g.id); if (!L) K.set(g.id, L = { at: new Float64Array(KEPT * 2).fill(NaN), i: 0 }); L.i = (L.i + 1) % KEPT; L.at[L.i * 2] = g.x; L.at[L.i * 2 + 1] = g.y; }
}
function seen(m, b, g) {
  const L = m._track && m._track.get(g.id), rate = m.cfg.tickRate / TRACK, n = Math.max(1, Math.round(clamp(b.sk.react * b.lag, 0.07, 0.4) * rate));
  const S = b.saw || (b.saw = {}); S.r = g.r; S.vx = S.vy = 0; S.x = g.x; S.y = g.y;
  if (!L || g.mech) { S.vx = (g.x - g.px) * m.cfg.tickRate; S.vy = (g.y - g.py) * m.cfg.tickRate; return S; }
  const i = (L.i - n + KEPT) % KEPT, j = (i - 2 + KEPT) % KEPT, x = L.at[i * 2], y = L.at[i * 2 + 1];
  if (!(Math.hypot(x - g.x, y - g.y) < 60)) return S;     // (new here, or back from the dead somewhere else)
  S.vx = (x - L.at[j * 2]) * rate / 2 || 0; S.vy = (y - L.at[j * 2 + 1]) * rate / 2 || 0;
  S.x = x + S.vx * n / rate * 0.7; S.y = y + S.vy * n / rate * 0.7;
  return S;
}
function hands(m, b, I) {
  if (I.roll) { b.handT = 0; return; }
  if (m.time < b.handT && m.time > b.handT - 0.3) { I.mx = b.handX; I.my = b.handY; return; }
  b.handX = I.mx; b.handY = I.my; b.handT = m.time + 0.08 + rnd(m) * 0.1;
}

// Bows in both hands: nothing that cuts wood or breaks a wall (they used to stand there swapping one for the other).
const twoBows = f => !!(f.weapons[0] && f.weapons[1]) && f.weapons.every(w => WEAPONS[w.w].kind === 'bow');
const wv = w => (w ? WEAPON_VALUE[w.w] * RARITY[w.r].mult : WEAPON_VALUE.fists);
const gearValue = f => Math.max(wv(f.weapons[0]), wv(f.weapons[1]));
const byId = (m, id) => (id ? m.fighters.find(g => g.id === id) : null);
const TSZ = m => m.map.tile;
const leader = (m, f) => foesOf(m, f.team).sort((a, b) => b.score - a.score)[0];
// A FIRST MATCH (m.lesson, set by the tutorial, only in a match of your own: { id, team, calm, gap, armory, help }). While it's calm, enemies walk past the new player, unless
// they start it, and nobody comes for their fort; their own team leaves a gap in the wall (gap: tiles) and the Armory (armory) for them to build.
const lesson = (m, team) => (m.lesson && m.lesson.team === team ? m.lesson : null);
// The one enemy the tutorial sends them is theirs too: their team keeps out of it, unless they're losing (help).
const spared = (m, g, f) => { const L = m.lesson; return !!L && (g.id === L.id ? L.calm && !(f.hurtBy === g.id && m.time - f.hurtT < 8) : g.ctrl === 'visitor' && f.team === L.team && !L.help); };
const foesOf = (m, team) => { const L = m.teams.filter(t => t.id !== team); return m.lesson && m.lesson.calm && L.length > 1 ? L.filter(t => t.id !== m.lesson.team) : L; };

function brain(m, f) {
  const people = m.fighters.filter(g => g.ctrl === 'human');
  const foe = people.length > 0 && !people.some(g => g.team === f.team);
  const sk = skillFor(m, f, foe);
  // Jobs: one builder and one guard per team (when there are enough bots), the rest fight.
  const mates = m.fighters.filter(g => g.team === f.team && g !== f && g.bot);
  const role = !mates.some(g => g.bot.role === 'builder') ? 'builder' : !mates.some(g => g.bot.role === 'guard') && mates.length >= 2 ? 'guard' : 'fighter';
  const pick = role === 'guard' ? (rnd(m) < 0.5 ? 'bow' : 'spear') : pickWeighted(m, { sword: 3, spear: 2, bow: 2, axe: 1.5, dagger: 1, mace: 1.5, scythe: 1.5 });
  // Habits, so no two bots play quite alike (and none plays like a machine): some steer like keyboard players (eight
  // directions, a little zigzag on a long walk), some stop now and then to look around, some celebrate a takedown.
  const habits = { keys: rnd(m) < 0.6, look: rnd(m), pause: rnd(m), cheer: rnd(m) };
  return {
    lag: 0.24 + rnd(m) * 0.16, handT: 0, handX: 0, handY: 0,
    habits, idleT: 0, idleA: 0, lookT: 0, cheerT: 0, kills0: 0,
    sk, role, pick, aggro: rndRange(m, sk.aggro[0], sk.aggro[1]), thinkT: rnd(m) * 0.3, mode: 'roam', tgt: 0, react: 0,
    goal: null, gkind: '', gid: 0, path: null, pi: 0, pkey: -1, repath: 0, stuckT: 0.8, sx: f.x, sy: f.y, nudge: 0, nudgeA: 0,
    strafe: 1, strafeT: 0, err: 0, errT: 0, aimA: f.aim, drawGoal: 0.7, dodgeT: 0, lastSwing: null, seenProj: [],
    roamT: 0, callNow: false, swapT: 0, healT: 0, near: 999, errKey: '', tryT: 0, tryD: 0, ignore: {}, job: null, breach: null,
  };
}

function think(m, f) {
  if (!f.bot) f.bot = brain(m, f);
  const b = f.bot, dt = 1 / m.cfg.tickRate;
  const I = { mx: 0, my: 0, aim: b.aimA, atk: false, roll: false, sprint: false, use: false, swap: false, heal: false, call: false, fire: false, build: null, pick: b.pick === 'bow' && f.weapons.some(w => w && w.w === 'bow') ? 'sword' : b.pick };   // (a second hand: a blade beside the bow)
  const pushing = b.pushing = onPush(m, f);
  if (pushing) I.pick = 'axe';                           // back to a player's push: something that breaks walls
  if (!f.alive) {
    b.path = null; b.goal = null; b.tgt = 0;
    if (b.spawnFor !== f.deathT) {                     // where to come back: often the outpost nearest the middle, if there is one
      b.spawnFor = f.deathT;
      const outs = Object.values(m.builds).filter(p => p.team === f.team && p.kind === 'outpost');
      outs.sort((p, q) => Math.hypot(p.tx - m.map.cx / m.map.tile, p.ty - m.map.cy / m.map.tile) - Math.hypot(q.tx - m.map.cx / m.map.tile, q.ty - m.map.cy / m.map.tile));
      b.spawnPick = outs.length && b.role === 'fighter' && rnd(m) < 0.6 ? outs[0].id : 0;
      const camp = pushing && campOf(m, f.team, m.map.forts[m._plans[f.team].target]); if (camp) b.spawnPick = camp.id;
    }
    I.spawn = b.spawnPick;
    return I;
  }
  if (m.phase !== 'live') {                          // waiting for the start: nobody can move yet, so people look around
    b.lookT -= dt;
    if (b.lookT <= 0) { b.idleA = b.aimA + (rnd(m) - 0.5) * (b.habits.look > 0.7 ? 6 : 2.5); b.lookT = 0.4 + rnd(m) * (b.habits.look > 0.7 ? 0.8 : 2.2); }
    b.aimA += clamp(angDiff(b.aimA, b.idleA), -b.sk.turn * dt, b.sk.turn * dt);
    I.aim = b.aimA; return I;
  }
  if (f.mech) { driveMech(m, f, b, I, dt); return I; }
  if (m.golems.length) { const g = golemFor(m, f, b); if (g) { toGolem(m, f, b, I, g, dt); return I; } if (b.gkind === 'golem') { b.goal = null; b.gkind = ''; b.thinkT = 0; } }
  if (gunner(m, f, b, I, dt)) return I;
  b.thinkT -= dt;
  if (b.thinkT <= 0) { decide(m, f, b); b.thinkT = b.sk.think * (0.7 + rnd(m) * 0.6); habit(m, f, b); }
  const calm = b.near > 170 && m.time - f.hurtT > 2 && b.mode !== 'fight' && b.mode !== 'retreat' && b.mode !== 'raid';
  if (b.cheerT > 0 || b.idleT > 0) {
    if (!calm) { b.cheerT = b.idleT = 0; }
    else if (b.cheerT > 0) {                          // a takedown: a swing or two at the air
      b.cheerT -= dt;
      I.atk = Math.floor(b.cheerT * 3.5) % 2 === 0; I.aim = b.aimA; return I;
    } else {                                          // a moment to look around (at the map, at what's left to build...)
      b.idleT -= dt;
      b.aimA += clamp(angDiff(b.aimA, b.idleA), -b.sk.turn * 0.6 * dt, b.sk.turn * 0.6 * dt);
      I.aim = b.aimA; return I;
    }
  }
  act(m, f, b, I, dt);
  dodgeFire(m, f, b, I); dodgeMortar(m, f, b, I);
  useSpell(m, f, b, I);
  return I;
}

// HOW GOOD THE BOTS ARE goes by the levels of the real people in the match, averaged (Connor, 16 and 25 Dec: bots "match the difficulty of
// the XP that you're at", "newer players can actually get an easier game. Not significantly easier"; with other people in the match, "average
// that out"; and "don't rig it"). Level 1 meets the other teams' bots a bit softer than normal, level 3 normal ones, level 8 and up sharper ones.
// The bots on your own team are never worse than normal, and as sharp as the others from level 3 up: they used to stay at normal while the
// others got halfway to hard, so the better you got, the more your own team was behind. Then every 15 s the other teams' bots drift a
// little with how the match goes, "only slightly": looser if the people's team is being crushed, sharper if it's crushing them (DRIFT).
// Nothing on screen says so. Playtest's "Enemy bots" can still fix it for testing.
const LADDER = ['gentle', 'easy', 'steady', 'normal', 'hard'], DRIFT = 0.3;
const byLevel = m => { const P = m.fighters.filter(g => g.ctrl === 'human'); return P.length ? clamp((Math.log2(P.reduce((a, g) => a + (g.lv || 1), 0) / P.length) - 1.6) * 0.35, -0.55, 0.6) : 0; };
function rung(m) {
  if (m.cfg.bots.foes) return LADDER.indexOf(m.cfg.bots.foes);
  return clamp(3 + byLevel(m) + (m._adapt || 0), 1.2, 4);
}
function skillFor(m, f, foe) {
  const S = m.cfg.bots.skills, x = foe ? rung(m) : LADDER.indexOf(m.cfg.bots.skill) + (m.cfg.bots.foes ? 0 : Math.max(0, byLevel(m)));
  const i = Math.max(0, Math.min(LADDER.length - 2, Math.floor(x))), t = clamp(x - i, 0, 1);
  const A = S[LADDER[i]] || S.normal, B = S[LADDER[i + 1]] || A, out = {};
  for (const k of Object.keys(A)) out[k] = Array.isArray(A[k]) ? A[k].map((v, j) => lerp(v, B[k][j], t)) : lerp(A[k], B[k], t);
  const humans = m.fighters.filter(g => g.ctrl === 'human' && g.team !== f.team).length, k = 1 + m.cfg.bots.humanBoost * humans;
  return { ...out, react: out.react / k, aimErr: out.aimErr / k, dodge: Math.min(0.9, out.dodge * k), think: out.think / Math.min(k, 1.6) };
}
export function adaptSkill(m) {
  const people = m.fighters.filter(g => g.ctrl === 'human');
  if (!people.length || m.cfg.bots.foes) return;
  const mine = new Set(people.map(g => g.team));
  const ours = Math.max(...m.teams.filter(t => mine.has(t.id)).map(t => t.score)), theirs = Math.max(0, ...m.teams.filter(t => !mine.has(t.id)).map(t => t.score));
  const kd = people.reduce((a, g) => a + g.kills - g.deaths, 0) / people.length;
  const want = (clamp((ours - theirs) / 30, -1, 1) * 0.55 + clamp(kd / 6, -1, 1) * 0.45) * DRIFT;   // -DRIFT (crushed) .. +DRIFT (crushing)
  m._adapt = (m._adapt || 0) + clamp(want - (m._adapt || 0), -0.06, 0.06);
  for (const f of m.fighters) if (f.ctrl === 'bot' && f.bot) f.bot.sk = skillFor(m, f, !mine.has(f.team));   // (everybody's: people come and go)
}

// A spell scroll, used when it makes sense (with a moment's hesitation, like a person finding the key): heal when low,
// a ward in a close fight, frost when enemies crowd in, a blink to flee, to jump somebody or to get into a fort, a fireball at an enemy in range or at
// the wall in the way of a raid.
function useSpell(m, f, b, I) {
  if (!f.spell || f.act || f.prev.cast || rnd(m) > 0.06) return;
  const tgt = byId(m, b.tgt), d = tgt && tgt.alive ? Math.hypot(tgt.x - f.x, tgt.y - f.y) : 999, hp = f.hp / f.maxHp;
  const near = m.fighters.filter(g => g.alive && g.team !== f.team && Math.hypot(g.x - f.x, g.y - f.y) < 62).length;
  let go = false;
  if (f.spell === 'mend') go = hp < 0.4;
  else if (f.spell === 'ward') go = near > 0 && hp < 0.75;
  else if (f.spell === 'frost') go = near >= (b.mode === 'retreat' ? 1 : 2);
  else if (f.spell === 'blink') { // away when fleeing, onto somebody a jump off, or through the wall in the way of a raid
    if (b.mode === 'retreat') { go = d < 80; if (go) I.aim = angTo(tgt.x, tgt.y, f.x, f.y); }
    else if (hp > 0.6 && d > 100 && d < 155) { go = true; I.aim = angTo(f.x, f.y, tgt.x, tgt.y); }
    else if (hp > 0.6 && b.mode === 'raid' && b.job && b.job.kind === 'raid') { const pc = pieceAt(m, b.job.tx, b.job.ty), TS = TSZ(m), x = (b.job.tx + 0.5) * TS, y = (b.job.ty + 0.5) * TS; if (pc && pc.team !== f.team && (pc.kind === 'wall' || pc.kind === 'stone') && Math.hypot(x - f.x, y - f.y) < 60) { go = true; I.aim = angTo(f.x, f.y, x, y); } }
  }
  else if (f.spell === 'fireball') {
    if (tgt && tgt.alive && d > 45 && d < 230 && lineClear(m.map, f.x, f.y, tgt.x, tgt.y, f.team)) { const T = seen(m, b, tgt), lead = (d / SPELLS.fireball.speed + SPELLS.fireball.windup) * b.sk.lead; go = true; I.aim = angTo(f.x, f.y, T.x + T.vx * lead, T.y + T.vy * lead) + (rnd(m) - 0.5) * b.sk.aimErr; }      // (where they're going, as with a bow: as well as this bot can)
    else if (b.mode === 'raid' && b.job && b.job.kind === 'raid') {
      const pc = pieceAt(m, b.job.tx, b.job.ty), TS = TSZ(m);
      if (pc && pc.team !== f.team) { const x = (b.job.tx + 0.5) * TS, y = (b.job.ty + 0.5) * TS; if (Math.hypot(x - f.x, y - f.y) < 150) { go = true; I.aim = angTo(f.x, f.y, x, y); } }
    }
  }
  if (go) I.cast = true;
}

// ---- the Mortar (BUILDINGS.mortar) ----
// Every second or so a bot near one of its team's mortars looks whether it's worth getting on: enemies it could hit, nobody else at it, none close
// to itself. On it, it fires a moment after the mortar is ready, at someone in range, led and a little off like a person's, and gets off when
// somebody comes at it, when it's hurt badly, or when there has been nothing to shoot at for a while.
function gunner(m, f, b, I, dt) {
  const S = BUILDINGS.mortar, on = f.act && f.act.type === 'man';
  b.gunT = (b.gunT || 0) - dt;
  if (!on && !b.gun) {
    if (b.gunT > 0 || m.noMortar || f.act) return false;
    b.gunT = 0.8 + rnd(m) * 0.8;
    if (f.hp + f.armor < 45 || b.near < 75) return false;
    let best = null, bd = b.role === 'fighter' ? 130 : 190;
    for (const p of buildingsOf(m, f.team)) {
      if (p.kind !== 'mortar') continue;
      const x = (p.tx + 1) * m.map.tile, y = (p.ty + 1) * m.map.tile, d = Math.hypot(x - f.x, y - f.y);
      if (d < bd && (p.ready || 0) < m.time + 3 && !manning(m, p) && !m.fighters.some(g => g !== f && g.bot && g.bot.gun === p.id) && target(m, f, x, y)) { bd = d; best = p; }
    }
    if (!best || rnd(m) > 0.75) return false;
    b.gun = best.id; b.gunFor = m.time + 7;
  }
  const p = buildingsOf(m, f.team).find(q => q.id === b.gun);
  const stop = () => { b.gun = 0; b.gunT = 1.5 + rnd(m) * 2.5; b.path = null; b.goal = null; b.thinkT = 0; if (on) I.use = !f.prev.use; I.aim = b.aimA; return on; };
  if (!p) return stop();
  const x = (p.tx + 1) * m.map.tile, y = (p.ty + 1) * m.map.tile;
  if (f.hp + f.armor < 40 || m.fighters.some(g => g.alive && g.team !== f.team && !hiddenFrom(m, g, f) && Math.hypot(g.x - f.x, g.y - f.y) < 58)) return stop();
  if (!on) {                                              // over to it, and on
    if (m.time > b.gunFor || manning(m, p)) return stop();
    const t = useTarget(m, f);
    if (t && t.kind === 'mortar' && t.o === p) { I.use = !f.prev.use; b.seenT = m.time; b.shotT = -1; } else steer(m, f, b, I, x + clamp(f.x - x, -24, 24), y + clamp(f.y - y, -24, 24), dt, 3);
    finishAim(m, f, b, I, { x, y }, dt);
    return true;
  }
  const g = target(m, f, x, y);
  if (g) b.seenT = m.time; else if (m.time - b.seenT > 3) return stop();
  if (!g || m.time < f.act.ready) { b.shotT = -1; finishAim(m, f, b, I, g || { x: x + Math.cos(b.aimA) * 50, y: y + Math.sin(b.aimA) * 50 }, dt); return true; }
  if (b.shotT < 0) b.shotT = m.time + b.sk.react * 1.5 + rnd(m) * 0.7;   // (finding the spot takes a moment)
  finishAim(m, f, b, I, g, dt);
  if (m.time >= b.shotT && !f.prev.cast) {
    const run = S.air * b.sk.lead * 0.7 * m.cfg.tickRate, a = rnd(m) * Math.PI * 2, off = rnd(m) * (8 + b.sk.aimErr * 80);
    I.to = { x: g.x + (g.x - g.px) * run + Math.cos(a) * off, y: g.y + (g.y - g.py) * run + Math.sin(a) * off }; I.cast = true; b.shotT = -1;
  }
  return true;
}
// Who a mortar at x, y would go for, as whoever is at it sees it: the enemy in range with the most others about, a Golem before anyone; else what they've built.
function target(m, f, x, y) {
  const S = BUILDINGS.mortar; let best = null, bs = -Infinity;
  for (const g of m.fighters) {
    if (!g.alive || g.team === f.team || m.time < g.shieldT || hiddenFrom(m, g, f)) continue;
    const d = Math.hypot(g.x - x, g.y - y); if (d < S.near || d > S.range) continue;
    let v = (g.mech ? 200 : 0) - d * 0.3 + (g.id === f.bot.gunAt ? 25 : 0) - (g.moving ? 20 : 0);
    for (const h of m.fighters) if (h !== g && h.alive && Math.hypot(h.x - g.x, h.y - g.y) < S.r) v += h.team === f.team ? -10 : 40;
    if (v > bs) { bs = v; best = g; }
  }
  if (best) { f.bot.gunAt = best.id; return best; }
  // nobody: what they've built, what shoots back first, then where most of it stands together
  const TS = TSZ(m); bs = -Infinity;
  const near = Object.values(m.builds).filter(p => p.team !== f.team && p.kind !== 'hearth' && Math.hypot((p.tx + 1) * TS - x, (p.ty + 1) * TS - y) < S.range + 10);
  for (const p of near) {
    const h = (PIECES[p.kind].size || 1) * TS / 2, px = p.tx * TS + h, py = p.ty * TS + h, d = Math.hypot(px - x, py - y); if (d < S.near || d > S.range) continue;
    let v = (p.kind === 'mortar' ? 60 : p.kind === 'turret' || p.kind === 'tower' ? 35 : PIECES[p.kind].size ? 15 : 0) - d * 0.05 + (1 - p.hp / p.maxHp) * 25;
    for (const q of near) if (q !== p && Math.hypot(q.tx - p.tx, q.ty - p.ty) * TS < S.r) v += 6;
    if (v > bs) { bs = v; best = { id: 0, x: px, y: py, px, py }; }
  }
  return best;
}
// An enemy mortar that can hit our own Hearth's ground: someone has to go and break it.
function mortarOnUs(m, f) {
  const fo = m.map.forts[f.team]; let best = null, bd = 420;
  for (const t of m.teams) if (t.id !== f.team) for (const p of buildingsOf(m, t.id)) {
    if (p.kind !== 'mortar') continue;
    const x = (p.tx + 1) * m.map.tile, y = (p.ty + 1) * m.map.tile, d = Math.hypot(x - f.x, y - f.y);
    if (Math.hypot(x - fo.x, y - fo.y) > BUILDINGS.mortar.range + 60 && m.time - (f.bot.shelledT ?? -99) > 12) continue;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// Now and then, between decisions: a pause to look around, or (after taking someone down) a little celebration.
function habit(m, f, b) {
  if (f.kills > b.kills0) {
    b.kills0 = f.kills;
    if (rnd(m) < b.habits.cheer * 0.45) { b.cheerT = 0.6 + rnd(m) * 0.6; return; }
  }
  if (b.mode === 'fight' || b.mode === 'retreat' || b.mode === 'heal' || b.mode === 'raid' || b.near < 220 || f.act) return;
  const doing = b.mode + b.gkind; if (doing !== b.doing) { b.doing = doing; if (Math.hypot(f.x - f.px, f.y - f.py) < 0.3) { b.idleT = 0.08 + rnd(m) * 0.32; b.idleA = b.aimA + (rnd(m) - 0.5) * 1.4; } return; }   // on to something else: a beat first (standing; in mid-walk it looked like lag)
  if (rnd(m) < b.habits.pause * 0.018) { b.idleT = 0.35 + rnd(m) * 1.1; b.idleA = b.aimA + (rnd(m) - 0.5) * 3; }
}

// ---------------- deciding ----------------

function decide(m, f, b) {
  const C = m.cfg.fighter, view = C.view, TS = TSZ(m), fort = m.map.forts[f.team];
  const homeR = (m.cfg.map.buildRadius + 3) * TS, lead = leader(m, f);
  // Who can I see? (Guards also notice anyone inside the fort area.)
  let best = null, bestScore = Infinity, near = 999;
  for (const g of m.fighters) {
    if (!g.alive || g.team === f.team || hiddenFrom(m, g, f) || spared(m, g, f)) continue;
    const inFort = Math.hypot(g.x - fort.x, g.y - fort.y) < homeR;
    if ((Math.abs(g.x - f.x) > view.x || Math.abs(g.y - f.y) > view.y) && !(inFort && b.role !== 'fighter')) continue;
    const d = Math.hypot(g.x - f.x, g.y - f.y);
    near = Math.min(near, d);
    // A Golem: no use going at one alone, unless it's at our own gates.
    if (g.mech && !inFort && d > 60 && m.fighters.filter(h => h.alive && h.team === f.team && Math.hypot(h.x - g.x, h.y - g.y) < 150).length < 3) continue;
    const score = d - (100 - g.hp - g.armor * 0.5) * 0.6 - (g.id === b.tgt ? 50 : 0) - (g.team === lead.id ? 25 : 0) - (inFort ? 80 : 0);
    if (score < bestScore) { bestScore = score; best = g; }
  }
  b.near = near;
  if (best && best.id !== b.tgt) { b.tgt = best.id; b.react = b.sk.react * (0.7 + rnd(m) * 0.6); }
  if (!best) b.tgt = 0;
  const eff = f.hp + f.armor, heals = f.items.herb + f.items.elixir;
  b.callNow = !best && m.cfg.shipment.on && f.coins >= shipCost(m) + (wantsMech(m, f, b) && m.phase === 'live' && !hearthSafe(m) ? PIECES.mech.cost.coins : 0) && !ownDrop(m, f) && b.role !== 'builder' && rnd(m) < 0.4;
  b.breach = null;

  let mode = b.role !== 'builder' && !(m._plans && onPush(m, f)) ? backUp(m, f, b, eff, best) : null, early = null;   // the player on their team is being hit: to them
  const safe = hearthSafe(m);
  if (best && !mode) {
    const d = Math.hypot(best.x - f.x, best.y - f.y);
    const odds = (eff * (0.4 + gearValue(f))) / ((best.hp + best.armor) * (0.4 + gearValue(best)) + 1);
    const attacked = f.hurtBy === best.id && m.time - f.hurtT < 3;
    const inFort = Math.hypot(best.x - fort.x, best.y - fort.y) < homeR;
    const need = 1.15 - b.aggro * 0.6 - (best.team === lead.id ? 0.15 : 0);
    const range = WEAPONS[weaponOf(f).w].kind === 'bow' ? 240 : 170;
    const eh = enemyHearthNear(m, f, 70), j = b.job;
    const committed = b.mode === 'raid' && j && j.kind === 'raid' && eff > 35 && Math.hypot((j.tx + 0.5) * TS - f.x, (j.ty + 0.5) * TS - f.y) < 70;
    const plan = m._plans && m._plans[f.team], onRaid = b.mode === 'raid' && plan && plan.raid && m.time < plan.until && eff > 45;
    const helping = plan && plan.ping && plan.helpers && plan.helpers[f.id] !== undefined && m.time >= plan.helpers[f.id];   // one of the teammates coming to help a player's push (follow.js)
    const pinged = helping && plan.raid && m.time < plan.until;
    if (best.mech && eff > 35) mode = 'fight';                                   // a Golem in reach: everyone on it
    else if (pinged) mode = push(m, f, b, plan, best);
    if (mode) { /* decided */ }
    else if (committed && !(attacked && rnd(m) < 0.3)) mode = raid(m, f, b);     // at the wall or the Hearth: keep hacking
    else if (onRaid && !attacked && d > 40) mode = raid(m, f, b);                // on the way with the team: don't stop for every fight
    else if (eh && !safe && !attacked && eff > 40 && rnd(m) < 0.7) { b.raidTeam = eh.team; mode = raid(m, f, b); }
    else if (eff < 35 && heals && d > 90) mode = 'retreat';
    else if (odds < 0.6 - b.aggro * 0.3 && d > 55 && !attacked && !inFort && !mode) mode = 'retreat';
    else if (!mode && (d < 40 || attacked || (inFort && b.role !== 'fighter') || (odds > need && d < range))) mode = 'fight';
  }
  const pp = m._plans && m._plans[f.team];
  if (!mode && pp && pp.ping && pp.helpers && pp.helpers[f.id] !== undefined && m.time >= pp.helpers[f.id] && m.time < pp.until && !(heals && f.hp < f.maxHp * 0.45)) {
    if (pp.raid) mode = push(m, f, b, pp, null);      // helping a player's push: even with nobody about
    else if (!pp.raid) {                              // "defend here" / "go here": gather round the spot
      if (!b.goal || b.gkind !== 'rally' || Math.hypot(b.goal.x - pp.rally.x, b.goal.y - pp.rally.y) > 40) {
        const a = rnd(m) * Math.PI * 2, r = 10 + rnd(m) * 26;
        b.goal = nearestOpen(m.map, pp.rally.x + Math.cos(a) * r, pp.rally.y + Math.sin(a) * r, f.team); b.gkind = 'rally';
      }
      mode = 'go';
    }
  }
  if (!mode && b.role !== 'builder') mode = withPlayer(m, f, b, eff);
  if (!mode) {
    if (heals && (f.hp < f.maxHp * 0.45 || (f.hp < f.maxHp - 28 && f.items.herb && b.near > 200))) mode = 'heal';
    else if (b.role !== 'builder' && hearthSafe(m) && (early = buildJob(m, f, b, true))) mode = early;   // the safe start: everyone builds
    else if (callJob(m, f, b)) mode = 'build';
    else if (b.role === 'builder') mode = buildJob(m, f, b) || saveJob(m, f, b) || errand(m, f, b, 240) || patrol(m, f, b);
    else if (armoryUp(m, f, b)) mode = 'build';
    else if (b.role !== 'builder' && !twoBows(f) && f.hp + f.armor > 50 && breakMortar(m, f, b)) mode = 'raid';
    else if (b.role === 'guard') mode = (Math.hypot(f.x - fort.x, f.y - fort.y) > homeR ? goHome(m, f, b) : null) || buildJob(m, f, b) || saveJob(m, f, b) || patrol(m, f, b);
    else if (b.near > 200 && f.coins >= PIECES.mech.cost.coins * 0.6 && (early = saveJob(m, f, b))) mode = early;   // most of the coins saved: the rest is wood and stone
    else if (!safe && (f.items.fire || nearEnemyFort(m, f, b)) || joinRaid(m, f, b)) mode = raid(m, f, b) || errand(m, f, b, 460) || hunt(m, f, b);
    else if (gearValue(f) < 1.1 || !heals || (f.armor < 25 && rnd(m) < 0.5)) mode = errand(m, f, b, 460) || hunt(m, f, b);
    else mode = errand(m, f, b, 200) || hunt(m, f, b);   // well kitted out: only loot what's close, then go looking for a fight
  }
  b.mode = mode;
  if (mode === 'retreat') { b.goal = nearestOpen(m.map, fort.x, fort.y, f.team); b.gkind = 'home'; }
}

// A REAL PLAYER'S TEAMMATES play like people playing with them (Connor, 25 Dec: "more intelligent and more human like"). Only their own team's
// bots do this: enemies are as they were. In order: somebody is on the player, and one or two of those close by come and hit back; our Hearth
// is being hit, and the two nearest run home; else one of them tags along for a while, a few steps off and never quite the same, looting
// what's by the way, then goes off to do something of its own. Each after a moment of their own to notice.
const notice = (m, b, key, lo, more) => { if (b.seen !== key) { b.seen = key; b.seenAt = m.time + lo + rnd(m) * more; } return m.time >= b.seenAt; };
function backUp(m, f, b, eff, best) {
  if (f.ctrl !== 'bot' || eff < 40 || best && f.hurtBy === best.id && m.time - f.hurtT < 2 && Math.hypot(best.x - f.x, best.y - f.y) < 50) return null;   // (its own fight first)
  for (const h of m.fighters) {
    if (h.ctrl !== 'human' || h.team !== f.team || !h.alive || h.mech || !(m.time - h.hurtT < 3)) continue;
    const g = byId(m, h.hurtBy), dh = Math.hypot(h.x - f.x, h.y - f.y);
    if (dh > 300 || !g || !g.alive || g.team === f.team || g.mech || spared(m, g, f) || Math.hypot(g.x - h.x, g.y - h.y) > 260) continue;
    if (m.fighters.filter(q => q !== f && q.alive && q.team === f.team && q.bot && q.bot.aid === g.id && q.bot.aidT > m.time).length >= 2 || !notice(m, b, 'aid' + g.id, 0.2, 0.6)) continue;
    b.aid = g.id; b.aidT = m.time + 2;
    if (hiddenFrom(m, g, f) || Math.hypot(g.x - f.x, g.y - f.y) > 190) { b.job = null; b.goal = { x: h.x, y: h.y }; b.gkind = 'join'; return 'go'; }
    if (b.tgt !== g.id) { b.tgt = g.id; b.react = b.sk.react * (0.5 + rnd(m) * 0.5); }
    return 'fight';
  }
  return null;
}
function withPlayer(m, f, b, eff) {
  if (f.ctrl !== 'bot') return null;
  const mates = m.fighters.filter(g => g.team === f.team && g !== f && g.alive), h = mates.filter(g => g.ctrl === 'human' && !g.mech).sort((x, y) => Math.hypot(x.x - f.x, x.y - f.y) - Math.hypot(y.x - f.x, y.y - f.y))[0];
  if (!h && !m.fighters.some(g => g.team === f.team && g.ctrl === 'human')) return null;
  const run = (x, y, k) => { b.job = null; b.goal = { x, y }; b.gkind = k; return 'go'; }, dh = h ? Math.hypot(h.x - f.x, h.y - f.y) : 999;
  const fo = m.map.forts[f.team], hearth = pieceAt(m, fo.tx, fo.ty), away = Math.hypot(fo.x - f.x, fo.y - f.y);
  if (hearth && hearth.kind === 'hearth' && !hearthSafe(m) && m.time - (hearth.hitT ?? -99) < 5 && hearth.hp < hearth.maxHp && away > 130 && away < 900 && eff > 50) {
    if (mates.filter(q => q.bot && q.bot.role !== 'builder' && Math.hypot(fo.x - q.x, fo.y - q.y) < away).length < 2 && notice(m, b, 'home', 0.5, 1.6)) return run(fo.x, fo.y + 24, 'join');
  }
  if (!h || hearthSafe(m) || b.role !== 'fighter' || eff < 45 || twoBows(f)) return null;
  const HR = (m.cfg.map.buildRadius + 1) * TSZ(m), home = Math.hypot(h.x - fo.x, h.y - fo.y) < HR;   // (at home they don't need company)
  if (home || dh > 600 || mates.some(q => q.bot && q.bot.palT > m.time)) { b.palT = 0; return null; }
  if (!(b.palT > m.time)) { if (m.time < (b.palOff || 0)) return null; b.palT = m.time + 12 + rnd(m) * 14; b.palOff = b.palT + 25 + rnd(m) * 25; b.palA = rnd(m) * Math.PI * 2; b.palR = 38 + rnd(m) * 34; }
  if (dh < 130 && errand(m, f, b, 110)) return 'errand';
  if (dh < b.palR + 60 && b.gkind !== 'pal' && nearbyJob(m, f, b, h.x, h.y, 100)) return 'gather';   // near enough: makes itself useful till they move on
  if (dh < b.palR + 34 && b.gkind === 'pal') { if (nearbyJob(m, f, b, h.x, h.y, 100)) return 'gather'; if (rnd(m) < 0.7) { b.goal = { x: f.x, y: f.y }; return 'go'; } }
  if (rnd(m) < 0.25) { b.palA += (rnd(m) - 0.5) * 2; b.palR = 38 + rnd(m) * 34; }
  const to = nearestOpen(m.map, h.x + Math.cos(b.palA) * b.palR, h.y + Math.sin(b.palA) * b.palR, f.team);
  return run(to.x, to.y, 'pal');
}

// A PLAYER'S PUSH, AS A SQUAD (follow.js says who comes). They used to turn up one at a time, meet three defenders alone and be
// dead in 6 s, five times a push, so nothing got broken (Connor, 25 Dec). Now they come to the player's side, and with the player
// down they wait for each other out of the towers' reach. At the wall one keeps the defenders off while the rest break it, and with
// a way in and three of them there they rush the Hearth together. One with the wood and stone for it puts up an Outpost outside, so
// the fallen are back in seconds (the forts are 1000 px apart: a fall used to cost 16 s, and helpers spent a third of a push walking).
// Fighting the defenders first, or all together, got less broken than this. Numbers in NOTES.md, test/follow_check.mjs.
const onPush = (m, f) => { const p = m._plans && m._plans[f.team]; return !!(p && p.raid && p.ping && p.helpers && p.helpers[f.id] < Infinity && m.time < p.until); };
const NEAR = 105;                                        // px from the player: with the squad
function squad(m, p) {                                   // how it stands, looked at every 0.4 s for all of them
  if (p.sq && m.time < p.sq.t) return p.sq;
  const TS = TSZ(m), fo = m.map.forts[p.target], h = byId(m, p.by), lead = !!(h && h.alive && Math.hypot(h.x - fo.x, h.y - fo.y) < 270), old = p.sq;
  if (lead || !p.back) {                                 // where they meet: outside, on the side the player came from
    if (lead) p.stage = { x: h.x, y: h.y };
    const a = Math.atan2(p.stage.y - fo.y, p.stage.x - fo.x), r = (m.cfg.map.buildRadius + 1.5) * TS;
    p.back = nearestOpen(m.map, fo.x + Math.cos(a) * r, fo.y + Math.sin(a) * r, h ? h.team : -1);
  }
  const at = lead ? p.stage : p.back, all = m.fighters.filter(g => p.helpers[g.id] !== undefined && m.time >= p.helpers[g.id] && g.ctrl === 'bot');
  const here = all.filter(g => g.alive && Math.hypot(g.x - at.x, g.y - at.y) < NEAR + 25), eyes = lead ? [h, ...here] : here;
  const foes = m.fighters.filter(g => g.alive && !g.mech && g.team === p.target && Math.hypot(g.x - at.x, g.y - at.y) < 125 && eyes.some(e => !hiddenFrom(m, g, e)));
  const open = foes.filter(g => eyes.some(e => lineClear(m.map, e.x, e.y, g.x, g.y, e.team)));   // (not the ones behind their own walls)
  let focus = 0, bs = Infinity;
  for (const g of open) { const s = Math.hypot(g.x - at.x, g.y - at.y) + (g.hp + g.armor) * 0.5 - (lead && h.hurtBy === g.id && m.time - h.hurtT < 3 ? 45 : 0) - (old && old.focus === g.id ? 30 : 0); if (s < bs) { bs = s; focus = g.id; } }
  // In: with the player there, or two of them together (or nobody else to wait for). Once in, they stay in till there's one left.
  const n = here.length + (lead ? 1 : 0), was = old && old.go;
  if (!lead && !was && here.length && !p.waitT) p.waitT = m.time;
  const go = lead || (was ? here.length > 1 || !open.length && here.length > 0 : here.length >= Math.min(2, all.length) || !!p.waitT && m.time - p.waitT > 14);
  if (go) p.waitT = 0;
  return p.sq = { t: m.time + 0.4, at, lead, here, open, focus, n, go };
}
function push(m, f, b, p, best) {
  const TS = TSZ(m), fo = m.map.forts[p.target], eff = f.hp + f.armor, heals = f.items.herb + f.items.elixir, s = squad(m, p);
  const far = Math.hypot(f.x - s.at.x, f.y - s.at.y), near = best ? Math.hypot(best.x - f.x, best.y - f.y) : 999, hurt = best && f.hurtBy === best.id && m.time - f.hurtT < 2;
  const to = (x, y) => { b.job = null; b.goal = { x, y }; b.gkind = 'join'; return 'go'; };
  b.raidTeam = p.target;
  // The guard turns back when their own Hearth is going down behind them: one less at the wall, but somebody is home.
  if (b.role === 'guard' && m.fighters.some(g => g.team === f.team && g.bot && g.bot.role === 'fighter')) {
    const own = m.map.forts[f.team], q = pieceAt(m, own.tx, own.ty);
    if (q && q.kind === 'hearth' && !hearthSafe(m) && q.hp < q.maxHp * 0.75 && m.time - (q.hitT ?? -99) < 4) { p.helpers[f.id] = Infinity; return to(own.x, own.y + 24); }
  }
  if (heals && f.hp < f.maxHp * 0.5) return near > 95 ? 'heal' : to(p.back.x, p.back.y);   // out of reach first, then the herbs
  if (near > 75 && pushCamp(m, f, b, p, fo)) return 'build';
  if (far > NEAR && !s.here.includes(f)) return best && near < 42 && (hurt || near < 26) ? 'fight' : to(s.at.x, s.at.y);   // on the way: no fights of its own
  if (!s.go) return near < 60 ? 'fight' : to(s.at.x, s.at.y);
  if (p.open && s.n >= Math.min(3, Object.keys(p.helpers).length + 1)) p.inT = m.time + 7;   // a way in, and enough of them for it: go
  const tgt = onlyBow(f) ? null : pushAt(m, p, fo, f.team);
  // Whoever is nearest to the defender they've picked keeps them off (alone at the wall, nobody does: it's quicker down than they are). Some
  // turn on anybody who hits them, others go on hacking, more so with the wall nearly through.
  const foe = s.focus ? byId(m, s.focus) : null;
  if (foe && foe.alive) {
    const line = s.here.slice().sort((x, y) => Math.hypot(x.x - foe.x, x.y - foe.y) - Math.hypot(y.x - foe.x, y.y - foe.y) || x.id - y.id);
    const cover = onlyBow(f) || line.length > 1 && line[0] === f, turn = near < 32 && hurt && b.habits.look > 0.55 && !(tgt && tgt.hp < tgt.maxHp * 0.35);
    if (cover || turn) { const g = turn ? best : foe; if (b.tgt !== g.id) { b.tgt = g.id; b.react = b.sk.react * 0.5; } return 'fight'; }
  }
  if (onlyBow(f)) return best ? 'fight' : to(s.at.x, s.at.y);
  if (!tgt) return best && near < 170 ? 'fight' : to(s.at.x, s.at.y);
  const big = sizeOf(tgt.kind) > 1 ? 1 : 0.5, x = (tgt.tx + big) * TS, y = (tgt.ty + big) * TS, a = Math.atan2(f.y - y, f.x - x), fire = f.items.fire && tgt.kind !== 'stone' && (tgt.kind !== 'hearth' || !hearthSafe(m)), r = fire ? 46 : big === 1 ? 24 : 14;
  b.job = { kind: 'raid', tx: tgt.tx, ty: tgt.ty, melee: !fire };
  b.goal = nearestOpen(m.map, x + Math.cos(a) * r, y + Math.sin(a) * r, f.team); b.gkind = 'raid';
  return 'raid';
}
// Whoever has the wood and stone for it puts up an Outpost outside their walls, and the fallen come back right there.
const campOf = (m, team, fo) => buildingsOf(m, team).find(q => q.kind === 'outpost' && Math.hypot((q.tx + 1) * TSZ(m) - fo.x, (q.ty + 1) * TSZ(m) - fo.y) < 330);
function pushCamp(m, f, b, p, fo) {
  if (b.job && b.job.camp && m.time < b.job.camp && !pieceAt(m, b.job.tx, b.job.ty)) return true;
  if (m.time < (p.campT || 0) || Object.entries(PIECES.outpost.cost).some(([res, n]) => f[res] < n) || countOf(m, f.team, 'outpost') >= PIECES.outpost.max || campOf(m, f.team, fo)) return false;
  const TS = TSZ(m), fx = Math.floor(f.x / TS), fy = Math.floor(f.y / TS), D = Math.hypot(f.x - fo.x, f.y - fo.y);
  if (D < 165 || D > 300) return false;
  for (let r = 1; r < 5; r++) for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
    const d = Math.hypot((fx + ox + 1) * TS - fo.x, (fy + oy + 1) * TS - fo.y);
    if (Math.max(Math.abs(ox), Math.abs(oy)) !== r || d < 180 || d > 290 || !buildCheck(m, f, 'outpost', fx + ox, fy + oy).ok) continue;
    p.campT = m.time + 12; b.job = { kind: 'build', piece: 'outpost', tx: fx + ox, ty: fy + oy, camp: m.time + 5 }; b.goal = { x: f.x, y: f.y }; b.gkind = 'build';
    return true;
  }
  return false;
}
// What they break: the Hearth if there's a way in and enough of them (it's what the push is for), else what the player is hitting, else the wall nearest the player.
function pushAt(m, p, fo, team) {
  p.team = team; raidWay(m, p);
  const inside = p.open && p.inT > m.time && !hearthSafe(m) && m.teams[p.target].hearth;
  if (!inside) for (const w of [p.fixed, p.bld]) if (w) { const q = pieceAt(m, w.tx, w.ty); if (q && q.id === w.id) return q; }
  const q = inside ? pieceAt(m, fo.tx, fo.ty) : p.breach ? pieceAt(m, p.breach.tx, p.breach.ty) : null;
  if (!q) p.pathT = Math.min(p.pathT, m.time + 0.5);
  return q;
}

const onlyBow = f => twoBows(f) || (WEAPONS[weaponOf(f).w].kind === 'bow' && !f.weapons[f.slot ^ 1]);
function breakMortar(m, f, b) {
  if (onlyBow(f)) return false;                          // (it used to be sent, find a bow no use there, and be sent again, standing still)
  const p = mortarOnUs(m, f); if (!p) return false;
  if (m.fighters.filter(g => g !== f && g.alive && g.team === f.team && g.bot && g.bot.job && g.bot.job.gun === p.id).length >= 3) return false;
  const TS = TSZ(m), x = (p.tx + 1) * TS, y = (p.ty + 1) * TS, a = Math.atan2(f.y - y, f.x - x);
  b.job = { kind: 'raid', tx: p.tx, ty: p.ty, melee: true, gun: p.id };
  b.goal = nearestOpen(m.map, x + Math.cos(a) * 24, y + Math.sin(a) * 24, f.team); b.gkind = 'raid';
  return true;
}
// Whoever has the wood and stone for it puts one up where the raid gathers, in reach of their fort.
function raidMortar(m, f, b, fo) {
  if (Object.entries(PIECES.mortar.cost).some(([res, n]) => f[res] < n) || countOf(m, f.team, 'mortar') >= PIECES.mortar.max) return false;
  const TS = TSZ(m), fx = Math.floor(f.x / TS), fy = Math.floor(f.y / TS);
  for (let r = 2; r < 5; r++) for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
    if (Math.max(Math.abs(ox), Math.abs(oy)) !== r || Math.hypot((fx + ox + 1) * TS - fo.x, (fy + oy + 1) * TS - fo.y) > BUILDINGS.mortar.range || !buildCheck(m, f, 'mortar', fx + ox, fy + oy).ok) continue;
    b.job = { kind: 'build', piece: 'mortar', tx: fx + ox, ty: fy + oy }; b.goal = { x: f.x, y: f.y }; b.gkind = 'build';
    return true;
  }
  return false;
}
function goHome(m, f, b) {
  const fort = m.map.forts[f.team];
  b.goal = nearestOpen(m.map, fort.x + (rnd(m) - 0.5) * 60, fort.y + (rnd(m) - 0.5) * 60, f.team); b.gkind = 'home';
  return 'go';
}
function patrol(m, f, b) {
  const fort = m.map.forts[f.team], TS = TSZ(m);
  if (!b.goal || b.gkind !== 'patrol' || Math.hypot(b.goal.x - f.x, b.goal.y - f.y) < 16 || m.time > b.roamT) {
    const a = rnd(m) * Math.PI * 2, d = (5 + rnd(m) * 4) * TS;
    b.goal = nearestOpen(m.map, fort.x + Math.cos(a) * d, fort.y + Math.sin(a) * d, f.team); b.gkind = 'patrol'; b.roamT = m.time + 8;
  }
  return 'go';
}
// Fighters with nothing better to do go where the action is: the Agora, or the leading team's doorstep.
function hunt(m, f, b) {
  if (b.goal && b.gkind === 'hunt' && Math.hypot(b.goal.x - f.x, b.goal.y - f.y) > 24 && m.time < b.roamT) return 'go';
  const TS = TSZ(m), map = m.map, lead = leader(m, f), r = rnd(m);
  let gx, gy;
  if (r < 0.45) { const a = rnd(m) * Math.PI * 2, d = rnd(m) * map.agoraR * 1.2; gx = map.cx + Math.cos(a) * d; gy = map.cy + Math.sin(a) * d; }
  else {
    const foes = foesOf(m, f.team), ef = map.forts[r < 0.8 ? lead.id : foes[Math.floor(rnd(m) * foes.length)].id];
    const a = Math.atan2(map.cy - ef.y, map.cx - ef.x) + (rnd(m) - 0.5) * 1.4, d = (m.cfg.map.buildRadius + 2) * TS;
    gx = ef.x + Math.cos(a) * d; gy = ef.y + Math.sin(a) * d;
  }
  b.goal = nearestOpen(map, gx, gy, f.team); b.gkind = 'hunt'; b.roamT = m.time + 15 + rnd(m) * 10;
  return 'go';
}

// Something worth walking to: a chest, a better weapon, heals, armor, fire, coins, a shipment. Sets b.goal.
function errand(m, f, b, reach) {
  let best = null, bs = 0;
  const consider = (x, y, value, kind, id) => {
    if (id && b.ignore[id] > m.time) return;
    const d = Math.hypot(x - f.x, y - f.y);
    if (d > reach || value <= 0) return;
    const s = value / (d + 70);
    if (s > bs) { bs = s; best = { x, y, kind, id }; }
  };
  const gv = gearValue(f), worst = Math.min(wv(f.weapons[0]), wv(f.weapons[1]));
  for (const c of m.chests) if (!c.opened) consider(c.x, c.y, (c.kind === 'big' ? 1.8 : 1) * (gv < 1.2 ? 1.3 : 0.8), 'chest', c.id);
  if (!f.weapons[0] || !f.weapons[1]) {                // the team's armory hands out weapons: worth a walk when a hand is empty
    const a = Object.values(m.builds).find(p => p.team === f.team && p.kind === 'armory');
    if (a) { const TS = TSZ(m); consider((a.tx + 1) * TS, (a.ty + 2) * TS + 6, f.weapons[0] || f.weapons[1] ? 1.5 : 4, 'armory', a.id); }
  }
  for (const l of m.loot) {
    const it = l.item;
    let v = 0;
    if (it.k === 'weapon') {
      const nv = WEAPON_VALUE[it.w] * RARITY[it.r].mult, bow = WEAPONS[it.w].kind === 'bow';
      v = bow && f.weapons.some(w => w && WEAPONS[w.w].kind === 'bow') ? 0 : !bow && twoBows(f) ? 1.5 : nv > worst + 0.05 ? (nv - worst) * 2.2 : 0;   // one bow is enough
    }
    else if (it.k === 'herb' || it.k === 'elixir' || it.k === 'fire') v = f.items[it.k] < ITEMS[it.k].max ? (it.k === 'fire' ? 1.2 : 0.6) : 0;
    else if (it.k === 'coins') v = 0.5 + it.n / 60;
    else if (it.k === 'spell') v = f.spell ? 0 : 1.1;    // one scroll at a time
    else v = f.armor < 80 ? (it.k === 'plate' ? 1.1 : 0.7) : 0;
    consider(l.x, l.y, v, 'item', l.id);
  }
  if (b.role !== 'builder' && (f.hp + f.armor > 70 || b.aggro > 0.75)) for (const d of m.drops) {
    if (d.state === 'open') continue;
    consider(d.x, d.y, (d.team === f.team ? 3 : 2) * (0.5 + b.aggro), 'drop', d.id);
  }
  if (!best) return null;
  b.goal = { x: best.x, y: best.y }; b.gkind = best.kind; b.gid = best.id;
  return 'errand';
}

// Raiding: carry the fire to the leading team's fort and throw it at a wall (or the Hearth, if it's in reach).
// Team plans: every minute or two a bot team decides whether to raid (usually the team that's winning). While the
// plan lasts, its fighters who are healthy and armed head over together, so a raid has a real chance.
// How well a fort is held: its walls (stone counts double, a watchtower for eight), and anyone home.
function defence(m, team) {
  const fo = m.map.forts[team]; let n = 0;
  for (const b of Object.values(m.builds)) if (b.team === team && b.kind !== 'hearth' && Math.hypot(b.tx - fo.tx, b.ty - fo.ty) < 10) n += b.kind === 'stone' ? 2 : b.kind === 'tower' || b.kind === 'turret' || b.kind === 'mortar' ? 8 : 1;
  for (const f of m.fighters) if (f.alive && f.team === team && Math.hypot(f.x - fo.x, f.y - fo.y) < 170) n += 6;
  return n;
}
function teamPlan(m, team) {
  m._plans = m._plans || {};
  let p = m._plans[team];
  if (!p || m.time > p.until) {
    const others = foesOf(m, team).sort((a, b) => b.score - a.score);
    const raid = m.phase === 'live' && m.time - m.liveT > m.cfg.match.safeTime - 25 && rnd(m) < 0.85;   // muster near the end of the safe start
    // Whose fort: mostly the team in the lead; often the one with the thinnest defences, so a fort nobody looks after
    // gets hit again and again (Connor, 21 Dec: a Hearth can be farmed if it isn't defended); now and then anyone's.
    const lit = others.filter(t => t.hearth), pick = rnd(m), any = lit.length ? lit : others;
    const target = (pick < 0.4 ? any[0] : pick < 0.85 ? any.slice().sort((a, b) => defence(m, a.id) - defence(m, b.id))[0] : any[Math.floor(rnd(m) * any.length)]).id;
    p = m._plans[team] = { raid, target, until: m.time + (raid ? 95 : 25 + rnd(m) * 30), last: m.time + 170 };
    if (raid) {                                        // meet outside their fort, on our side, then go in together
      const fo = m.map.forts[target], home = m.map.forts[team], a = Math.atan2(home.y - fo.y, home.x - fo.x), d = (m.cfg.map.buildRadius + 3) * TSZ(m);
      p.stage = nearestOpen(m.map, fo.x + Math.cos(a) * d, fo.y + Math.sin(a) * d, team);
      p.gun = !m.noMortar && rnd(m) < 0.6;               // ...some of them with a mortar outside it, to shell whoever comes out to meet them
      p.go = false; p.stageT = m.time; p.breach = null; p.open = false; p.pathT = 0;
      // ...or, often, go for one of their buildings out in the open (a mill, a quarry, an outpost): quicker points
      const soft = Object.values(m.builds).filter(b => b.team === target && (b.kind === 'mill' || b.kind === 'quarry' || b.kind === 'outpost' || b.kind === 'mortar'));
      if (soft.length && rnd(m) < (m.teams[target].hearth ? 0.3 : 0.9)) {
        soft.sort((x, y) => Math.hypot(x.tx - home.tx, x.ty - home.ty) - Math.hypot(y.tx - home.tx, y.ty - home.ty));
        p.bld = { tx: soft[0].tx, ty: soft[0].ty, id: soft[0].id };
      }
    }
  }
  return p;
}
// The raid's way in: straight to the Hearth if there's a gap, else everyone hacks at the same wooden piece (the one
// nearest the muster point), so their blows add up. Worked out for the whole team every few seconds.
function raidWay(m, p) {
  if (m.time < p.pathT || m._paths <= 0) return;
  m._paths--; p.pathT = m.time + 3;
  const fo = m.map.forts[p.target], TS = TSZ(m);
  p.open = !!findPath(m.map, p.stage.x, p.stage.y, fo.x, fo.y + TS, 5, p.team ?? -1, 2500);
  if (p.open) { p.breach = null; return; }
  let best = null, bd = Infinity;
  for (const pc of Object.values(m.builds)) {
    if (pc.team !== p.target || pc.kind === 'hearth' || Math.hypot(pc.tx - fo.tx, pc.ty - fo.ty) > 7) continue;
    const wood = pc.kind === 'wall' || pc.kind === 'door', dd = Math.hypot((pc.tx + 0.5) * TS - p.stage.x, (pc.ty + 0.5) * TS - p.stage.y) * (wood ? 1 : 3) - (pc.kind === 'door' ? 90 : 0);   // the door is the weak spot
    if (dd < bd) { bd = dd; best = pc; }
  }
  p.breach = best ? { tx: best.tx, ty: best.ty } : null;
}
function joinRaid(m, f, b) {
  const p = teamPlan(m, f.team);
  if (!p.raid || f.hp + f.armor < 60 || gearValue(f) < 0.95 || !m.teams[p.target].hearth) return false;
  b.raidTeam = p.target;
  return true;
}
function enemyHearthNear(m, f, r) {
  for (const fo of m.map.forts) {
    if (fo.team === f.team || Math.hypot(fo.x - f.x, fo.y - f.y) > r) continue;
    const h = pieceAt(m, fo.tx, fo.ty);
    if (h) return h;
  }
  return null;
}
function nearEnemyFort(m, f, b) {
  const TS = TSZ(m), R = (m.cfg.map.buildRadius + 4) * TS;
  for (const fo of m.map.forts) if (fo.team !== f.team && !(m.lesson && m.lesson.calm && fo.team === m.lesson.team) && Math.hypot(fo.x - f.x, fo.y - f.y) < R && m.teams[fo.team].hearth && rnd(m) < 0.3 + b.aggro * 0.6) { b.raidTeam = fo.team; return true; }
  return false;
}
function raid(m, f, b) {
  const lead = f.items.fire ? leader(m, f) : m.teams[b.raidTeam ?? leader(m, f).id], TS = TSZ(m);
  let target = null, bd = Infinity;
  if (!f.items.fire) {                                 // no fire: the Hearth itself, or whatever wall stands in the way
    if (onlyBow(f)) return null;   // a bow alone can't hack walls: fight instead
    const fo = m.map.forts[lead.id], hearth = pieceAt(m, fo.tx, fo.ty);
    if (!hearth) return null;
    const p = m._plans && m._plans[f.team];
    if (p && p.raid && p.bld && p.target === lead.id && m.time < p.until) {   // a raid on a building out in the open
      const tgt = pieceAt(m, p.bld.tx, p.bld.ty);
      if (!tgt || tgt.id !== p.bld.id) { p.until = m.time; return null; }       // it's down: the raid's done
      b.job = { kind: 'raid', tx: tgt.tx, ty: tgt.ty, melee: true };
      const TS2 = TSZ(m), x = (tgt.tx + 1) * TS2, y = (tgt.ty + 1) * TS2, a = Math.atan2(f.y - y, f.x - x);
      b.goal = nearestOpen(m.map, x + Math.cos(a) * 24, y + Math.sin(a) * 24, f.team); b.gkind = 'raid';
      return 'raid';
    }
    if (p && p.raid && p.target === lead.id && m.time < p.until) {   // a team raid: muster, then in together
      p.team = f.team;
      // Beaten back (nobody's left at their fort): gather outside again instead of running in one at a time.
      if (p.go && !p.ping && m.time - p.goT > 9 && !m.fighters.some(g => g.alive && g.team === f.team && g.bot && g.bot.role === 'fighter' && Math.hypot(g.x - fo.x, g.y - fo.y) < 190)) {
        p.go = false; p.stageT = m.time; p.until = Math.max(p.until, Math.min(p.last, m.time + 55));
      }
      if (!p.go) {
        const here = m.fighters.filter(g => g.alive && g.team === f.team && Math.hypot(g.x - p.stage.x, g.y - p.stage.y) < 56).length;
        const pinger = p.ping ? m.fighters.find(g => g.id === p.by) : null;
        const leading = pinger && pinger.alive && (Math.hypot(pinger.x - p.stage.x, pinger.y - p.stage.y) < 90 || Math.hypot(pinger.x - fo.x, pinger.y - fo.y) < 150);
        const canHit = !hearthSafe(m) || (p.fixed && p.ping);   // (in the safe start only walls and buildings can be hit)
        // wait for whoever is coming (up to three), not a fixed number: in small teams that's one or two
        const coming = m.fighters.filter(g => g.alive && g.team === f.team && g.ctrl === 'bot' && g.bot && (p.ping ? g.bot.role !== 'builder' : g.bot.role === 'fighter') && g.hp + g.armor > 35).length;
        if (canHit && (here >= Math.min(3, Math.max(1, coming)) || leading || m.time - p.stageT > (p.ping ? 20 : 16))) { p.go = true; p.goT = m.time; }
        else {
          if (p.gun && !p.ping && Math.hypot(p.stage.x - f.x, p.stage.y - f.y) < 90 && raidMortar(m, f, b, fo)) { p.gun = false; return 'build'; }
          if (!p.ping && Math.hypot(p.stage.x - f.x, p.stage.y - f.y) < 50 && nearbyJob(m, f, b, p.stage.x, p.stage.y, 55)) return 'gather';   // (waiting for the others: a tree or a rock right there)
          b.job = null; b.goal = { x: p.stage.x, y: p.stage.y }; b.gkind = 'raid'; return 'raid';
        }
      }
      const fixed = p.fixed ? pieceAt(m, p.fixed.tx, p.fixed.ty) : null;     // the wall a player pinged: that one
      if (!fixed || fixed.id !== p.fixed.id) raidWay(m, p);
      const tgt = fixed && fixed.id === p.fixed.id ? fixed : p.open ? hearth : p.breach ? pieceAt(m, p.breach.tx, p.breach.ty) : null;
      if (!tgt) { p.pathT = 0; return null; }
      b.job = { kind: 'raid', tx: tgt.tx, ty: tgt.ty, melee: true };
      const x = (tgt.tx + 0.5) * TS, y = (tgt.ty + 0.5) * TS, a = Math.atan2(f.y - y, f.x - x);
      if (p.last && Math.hypot(f.x - x, f.y - y) < 40) p.until = Math.max(p.until, Math.min(p.last, m.time + 12));   // somebody's at the wall or the Hearth: the raid isn't called off now
      b.goal = nearestOpen(m.map, x + Math.cos(a) * 14, y + Math.sin(a) * 14, f.team); b.gkind = 'raid';
      return 'raid';
    }
    if (Math.hypot(fo.x - f.x, fo.y - f.y) > 220) {   // far away: walk to the fort first, work out the way in once there
      const a = Math.atan2(f.y - fo.y, f.x - fo.x);
      b.job = null; b.goal = nearestOpen(m.map, fo.x + Math.cos(a) * 110, fo.y + Math.sin(a) * 110, f.team); b.gkind = 'raid';
      return 'raid';
    }
    // Is there a way in (a broken wall, an open gap)? Checked every few seconds, not every decision.
    const rc = b.raidCache;
    let tgt = rc && rc.team === lead.id && m.time < rc.until ? pieceAt(m, rc.tx, rc.ty) : null;
    if (!tgt) {
      const way = m._paths > 0 && (m._paths--, findPath(m.map, f.x, f.y, fo.x, fo.y + TS, f.r, f.team, 1500));
      tgt = way ? hearth : null;
      if (!tgt) {                                       // walled in: hack at the nearest wooden piece (stone only with an axe)
        let bw = Infinity;
        for (const pc of Object.values(m.builds)) {
          if (pc.team !== lead.id || pc.kind === 'hearth' || Math.hypot(pc.tx - fo.tx, pc.ty - fo.ty) > 7) continue;
          const wood = pc.kind === 'wall' || pc.kind === 'door', dd = Math.hypot((pc.tx + 0.5) * TS - f.x, (pc.ty + 0.5) * TS - f.y) * (wood ? 1 : weaponOf(f).w === 'axe' ? 2 : 6);
          if (dd < bw) { bw = dd; tgt = pc; }
        }
        if (!tgt) return null;
      }
      b.raidCache = { team: lead.id, tx: tgt.tx, ty: tgt.ty, until: m.time + 4 };
    }
    b.job = { kind: 'raid', tx: tgt.tx, ty: tgt.ty, melee: true };
    const x = (tgt.tx + 0.5) * TS, y = (tgt.ty + 0.5) * TS, a = Math.atan2(f.y - y, f.x - x);
    b.goal = nearestOpen(m.map, x + Math.cos(a) * 14, y + Math.sin(a) * 14, f.team); b.gkind = 'raid';
    return 'raid';
  }
  for (const pc of Object.values(m.builds)) {
    if (pc.team !== lead.id) continue;
    const x = (pc.tx + 0.5) * TS, y = (pc.ty + 0.5) * TS, d = Math.hypot(x - f.x, y - f.y) - (pc.kind === 'hearth' ? 80 : pc.kind === 'wall' || pc.kind === 'door' ? 30 : 0);
    if (d < bd) { bd = d; target = pc; }
  }
  if (!target) return null;
  b.job = { kind: 'raid', tx: target.tx, ty: target.ty };
  const x = (target.tx + 0.5) * TS, y = (target.ty + 0.5) * TS, a = Math.atan2(f.y - y, f.x - x);
  b.goal = nearestOpen(m.map, x + Math.cos(a) * 44, y + Math.sin(a) * 44, f.team); b.gkind = 'raid';
  return 'raid';
}

// ---------------- building, as a team ----------------
// Bots don't follow a fixed blueprint: every couple of seconds each team looks at what actually stands (whoever built
// it, in whatever shape) and lists what its base needs, in order:
//  1. Close the gaps. A walk outward from the Hearth (and armory) that gets out is a gap; wall the spot on that walk
//     that best joins walls already there (so bots finish what people started, in their shape), or else at the
//     distance the team's walls already keep (4 tiles if there are none). The team's first piece out there is a door,
//     on the side facing the middle.
//  2. The buildings the team doesn't have yet: armory, lumber mill by trees, a watchtower facing the nearest enemy,
//     a quarry by rocks, a second tower; and, once the match is under way, an outpost out toward the enemy.
//  3. Turn the wooden walls round the Hearth to stone.
// Each bot takes the first job nobody else has taken (seals, then buildings, then stone), nearest first.
const SEAL_R = 7;
function teamBuildPlan(m, team) {
  m._bplan = m._bplan || {};
  let p = m._bplan[team];
  if (p && m.time < p.until) return p;
  if (m._bplanT === m.tick) return p || { jobs: [], pref: 5, sealed: false };   // one team a tick: all of them at once is a hitch you can see on a phone
  m._bplanT = m.tick;
  p = m._bplan[team] = { until: m.time + 2, jobs: [] };
  const L = lesson(m, team), seals = sealJobs(m, team, 4, L && L.gap);
  p.sealed = seals.sealed; p.pref = seals.pref;
  for (const j of seals.jobs) p.jobs.push({ ...j, order: 0 });
  if (seals.door) p.jobs.push({ kind: 'door', tx: seals.door.tx, ty: seals.door.ty, order: 0 });
  if (!hearthSafe(m) || m.time - m.liveT > m.cfg.match.safeTime - 75) {      // buildings once the walls are under way
    const have = k => countOf(m, team, k), wish = [];
    if (have('turret') < PIECES.turret.max && m.fighters.some(g => g.mech && g.alive && g.team !== team)) wish.push('turret');   // a Golem is out: up goes its answer
    if (!have('armory') && !(L && L.armory)) wish.push('armory');
    if (!have('mill')) wish.push('mill');
    if (!have('tower')) wish.push('tower');
    if (!have('quarry')) wish.push('quarry');
    if (!have('turret') && have('armory') && !wish.includes('turret')) wish.push('turret');
    if (have('tower') < 2 && have('armory')) wish.push('tower');
    const more = () => { if (have('armory') && have('mill') && have('quarry')) { if (have('quarry') < PIECES.quarry.max) wish.push('quarry'); if (have('mill') < PIECES.mill.max) wish.push('mill'); } };   // a second of each
    if (have('tower')) more();
    if (!have('mortar') && have('armory') && have('tower') && !m.noMortar) wish.push('mortar');   // (at home; the second goes up outside a fort being raided: raidMortar)
    if (!have('outpost') && m.phase === 'live' && m.time - m.liveT > 240) wish.push('outpost');
    const taken = new Set(p.jobs.map(j => j.tx + ',' + j.ty));
    for (const d of [...Object.values(m.builds).filter(q => q.team === team), ...p.jobs]) if (d.kind === 'door') for (const [x, y] of inFront(m.map.forts[team], d)) taken.add(x + ',' + y);   // (nothing goes up in front of a door)
    const folk = new Set();                          // (nor where a player is standing. Only the building itself keeps off them, not the free tile round it: inside a fort that left no room at all)
    for (const g of m.fighters) if (g.alive && g.ctrl === 'human' && g.team === team) { const x = Math.floor(g.x / TSZ(m)), y = Math.floor(g.y / TSZ(m)); for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) folk.add((x + ox) + ',' + (y + oy)); }
    let k = 0;
    for (const kind of wish) {                       // the first two on the list that have somewhere to go
      if (k >= 2) break;
      const at = findSpot(m, team, kind, p.pref, taken, folk) || (folk.size ? findSpot(m, team, kind, p.pref, taken) : null);   // (no other room: there all the same, for when they step aside)
      if (!at) { if (kind === 'tower' && !have('tower')) more(); continue; }   // (a fort too small for a tower: on to the second quarry and mill)
      p.jobs.push({ kind, tx: at.tx, ty: at.ty, order: 1 + k++ });
      for (const [x, y] of footprint(kind, at.tx, at.ty)) taken.add(x + ',' + y);
    }
  }
  const arm = Object.values(m.builds).find(b => b.team === team && b.kind === 'armory');
  if (arm && (arm.level || 1) < BUILDINGS.armory.levels.length) p.jobs.push({ kind: 'armory', tx: arm.tx, ty: arm.ty, order: 3, upgrade: true });
  if (p.sealed) {                                    // the ring is closed: stone it up, nearest the Hearth first
    const fo = m.map.forts[team];
    const walls = Object.values(m.builds).filter(b => b.team === team && b.kind === 'wall' && Math.max(Math.abs(b.tx - fo.tx), Math.abs(b.ty - fo.ty)) <= SEAL_R);
    walls.sort((a, b) => Math.hypot(a.tx - fo.tx, a.ty - fo.ty) - Math.hypot(b.tx - fo.tx, b.ty - fo.ty));
    for (const w of walls.slice(0, 3)) p.jobs.push({ kind: 'stone', tx: w.tx, ty: w.ty, order: 4 });
  }
  return p;
}
// Up to `max` gap-closing pieces, found one at a time (each one found counts as built while looking for the next).
export function sealJobs(m, team, max, leave) {   // (also used by auto-lock building: shared/autobuild.js; leave: tiles somebody else will close)
  const map = m.map, n = map.n, fo = map.forts[team], ct = { x: map.cx / map.tile, y: map.cy / map.tile };
  const cheb = (x, y) => Math.max(Math.abs(x - fo.tx), Math.abs(y - fo.ty));
  const mine = (x, y) => { const b = pieceAt(m, x, y); return b && b.team === team; };
  const ds = [];
  let door = false;
  for (const b of Object.values(m.builds)) {
    if (b.team !== team || isBuilding(b.kind) || b.kind === 'hearth') continue;
    const d = cheb(b.tx, b.ty);
    if (d > SEAL_R) continue;
    if (b.kind === 'door') door = true;
    if (Math.abs(b.tx - fo.tx) !== Math.abs(b.ty - fo.ty)) ds.push(d);   // (not the corner posts: every fort starts with four of them, a tile further in than its walls, and with two walls up they made it a ring of 4, too small for a tower)
  }
  ds.sort((a, b) => a - b);
  const pref = ds.length >= 4 ? Math.max(3, Math.min(SEAL_R - 1, ds[ds.length >> 1])) : 5;   // 5 leaves room inside for buildings
  const planned = new Set(leave || []), jobs = [], byDoor = new Set(Object.values(m.builds).filter(b => b.team === team && b.kind === 'door').flatMap(b => inFront(fo, b).map(([x, y]) => y * n + x)));
  const core = [[fo.tx, fo.ty]];
  for (const b of Object.values(m.builds)) if (b.team === team && b.kind === 'armory' && cheb(b.tx, b.ty) <= SEAL_R - 2) core.push([b.tx, b.ty]);
  for (let k = 0; k < max; k++) {
    // walk out from the core as an enemy would (doors shut, nothing built passable)
    const prev = new Map(), q = [];
    for (const [cx0, cy0] of core) for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
      const x = cx0 + ox, y = cy0 + oy, i = y * n + x;
      if (!prev.has(i) && !blocksMove(map, x, y, -1) && !planned.has(i)) { prev.set(i, -1); q.push(i); }
    }
    let out = -1;
    for (let h = 0; h < q.length && out < 0; h++) {
      const i = q[h], x = i % n, y = (i - x) / n;
      if (cheb(x, y) > SEAL_R) { out = i; break; }
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ox, ny = y + oy, j = ny * n + nx;
        if (prev.has(j) || blocksMove(map, nx, ny, -1) || planned.has(j)) continue;
        prev.set(j, i); q.push(j);
      }
    }
    if (out < 0) {                                    // no way out for an enemy: walled in
      if (k === 0 && !teamCanLeave(m, team, core)) {   // ...but none for us either (no door, or one that's walled up): a door into the wall facing the middle
        const good = doorSpot(m, team, prev);
        if (good) return { jobs: [{ kind: 'door', tx: good.tx, ty: good.ty }], sealed: k === 0, pref };
        let best = null, bs = -Infinity;
        const toMid = Math.atan2(ct.y - fo.ty, ct.x - fo.tx);
        for (const b of Object.values(m.builds)) {
          if (b.team !== team || isBuilding(b.kind) || b.kind === 'hearth' || b.kind === 'door') continue;
          const d = cheb(b.tx, b.ty);
          if (d < 2 || d > SEAL_R || !prev.has((b.ty - 1) * n + b.tx) && !prev.has((b.ty + 1) * n + b.tx) && !prev.has(b.ty * n + b.tx - 1) && !prev.has(b.ty * n + b.tx + 1)) continue;
          const sc = Math.cos(angDiff(Math.atan2(b.ty - fo.ty, b.tx - fo.tx), toMid));
          if (sc > bs) { bs = sc; best = b; }
        }
        if (best) jobs.push({ kind: 'door', tx: best.tx, ty: best.ty });   // (a door goes straight into a wall; taking the wall down only got it walled up again)
      }
      return { jobs, sealed: k === 0, pref, door: k === 0 && !jobs.length ? doorSpot(m, team, prev) : null };
    }
    // the best spot on that walk to close
    let best = -1, bs = -Infinity;
    const toMid = Math.atan2(ct.y - fo.ty, ct.x - fo.tx);
    for (let i = prev.get(out); i >= 0; i = prev.get(i)) {
      const x = i % n, y = (i - x) / n, d = cheb(x, y);
      if (d < 2 || !claimOf(m, team, x, y) || map.tiles[i] === T.MARBLE) continue;
      if (m.chests.some(c => Math.abs(Math.floor(c.x / map.tile) - x) <= 1 && Math.abs(Math.floor(c.y / map.tile) - y) <= 1)) continue;
      let nb = 0, rough = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const j = (y + oy) * n + x + ox, side = !ox || !oy;   // pieces beside it count more than ones at a corner: straight runs
        if (mine(x + ox, y + oy) || planned.has(j)) nb += side ? 2.5 : 1;
        else if (TILE_FLAGS[map.tiles[j]] & F.SOLID) rough++;
      }
      let sc = nb * 4 + rough * 5 - Math.abs(d - pref) * 6;
      if (!door) sc += 6 * Math.cos(angDiff(Math.atan2(y - fo.ty, x - fo.tx), toMid)) + (doorFits(m, team, x, y) ? 12 : 0);   // (the first one a door: facing the middle, with room to walk through)
      if (byDoor.has(i)) sc -= 25;                     // (not right in front of a door)
      if (sc > bs) { bs = sc; best = i; }
    }
    if (best < 0) return { jobs, sealed: false, pref };
    planned.add(best);
    const x = best % n, y = (best - x) / n;
    const kind = door || !doorFits(m, team, x, y) ? 'wall' : 'door';   // (no room for a door there: a wall, and the door goes in once the ring is closed)
    jobs.push({ kind, tx: x, ty: y });
    if (kind === 'door') door = true;
  }
  return { jobs, sealed: false, pref };
}
// DOORS go where somebody can walk through them: open ground for two tiles in front and behind, no tree, rock, wall or building in the way
// (Connor, 25 Dec: "they kinda suck at placing doors", "making sure that you don't place doors that are obstructed"), and nothing goes up
// there later. A closed ring gets a front door facing the middle, then a back door well away from it.
const roomy = (map, x, y, ax, ay) => [-2, -1, 1, 2].every(k => !blocksMove(map, x + ax * k, y + ay * k, -1));
const outward = (fo, x, y) => (Math.abs(x - fo.tx) >= Math.abs(y - fo.ty) ? [1, 0] : [0, 1]);          // which way you walk through a door in a ring round this fort
export const doorFits = (m, team, x, y) => roomy(m.map, x, y, ...outward(m.map.forts[team], x, y));
const DOORS = 2;
const inFront = (fo, d) => { const [ax, ay] = outward(fo, d.tx, d.ty); return [-2, -1, 1, 2].map(k => [d.tx + ax * k, d.ty + ay * k]); };
// inside: the tiles an enemy inside the ring could walk to (a Map).
function doorSpot(m, team, inside) {
  const map = m.map, n = map.n, fo = map.forts[team], mid = Math.atan2(map.cy / map.tile - fo.ty, map.cx / map.tile - fo.tx), doors = [], walls = [];
  for (const b of Object.values(m.builds)) {
    if (b.team !== team || isBuilding(b.kind) || b.kind === 'hearth') continue;
    const d = Math.max(Math.abs(b.tx - fo.tx), Math.abs(b.ty - fo.ty));
    if (d < 3 || d > SEAL_R) continue;
    if (b.kind !== 'door') walls.push(b); else if (doorFits(m, team, b.tx, b.ty)) doors.push(b);
  }
  if (doors.length >= DOORS || walls.length < 8) return null;
  const shut = (x, y) => { const p = pieceAt(m, x, y); return blocksMove(map, x, y, -1) && !(p && p.kind === 'door'); }, at = (x, y) => y * n + x;
  let best = null, bs = -Infinity;
  for (const b of walls) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {   // (ax, ay): the way out
    if (!shut(b.tx + ay, b.ty + ax) || !shut(b.tx - ay, b.ty - ax) || !roomy(map, b.tx, b.ty, ax, ay)) continue;   // a straight bit of wall
    if (!inside.has(at(b.tx - ax, b.ty - ay)) || inside.has(at(b.tx + ax, b.ty + ay))) continue;                   // from inside to outside
    const far = Math.min(...doors.map(d => Math.hypot(d.tx - b.tx, d.ty - b.ty)));                                 // (Infinity: no door yet)
    if (far < 6) continue;
    const sc = (doors.length ? far : Math.cos(angDiff(Math.atan2(b.ty - fo.ty, b.tx - fo.tx), mid)) * 10) - (b.kind === 'stone' ? 2 : 0);
    if (sc > bs) { bs = sc; best = b; }
  }
  return best;
}
// Can the team itself get from its Hearth out past the walls (its own doors open for it)?
function teamCanLeave(m, team, core) {
  const map = m.map, n = map.n, fo = map.forts[team], seen = new Set(), q = [];
  for (const [cx0, cy0] of core) for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
    const x = cx0 + ox, y = cy0 + oy, i = y * n + x;
    if (!seen.has(i) && !blocksMove(map, x, y, team)) { seen.add(i); q.push(i); }
  }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % n, y = (i - x) / n;
    if (Math.max(Math.abs(x - fo.tx), Math.abs(y - fo.ty)) > SEAL_R) return true;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (y + oy) * n + x + ox; if (!seen.has(j) && !blocksMove(map, x + ox, y + oy, team)) { seen.add(j); q.push(j); } }
  }
  return false;
}
// Somewhere a 2x2 building of this kind fits and does its job.
export function findSpot(m, team, kind, pref, taken, folk = null) {
  const map = m.map, n = map.n, fo = map.forts[team], P = PIECES[kind];
  const cheb = (x, y) => Math.max(Math.abs(x - fo.tx), Math.abs(y - fo.ty));
  let near = null;
  for (const t of m.teams) if (t.id !== team) { const o = map.forts[t.id]; if (!near || Math.hypot(o.tx - fo.tx, o.ty - fo.ty) < Math.hypot(near.tx - fo.tx, near.ty - fo.ty)) near = o; }
  // An outpost is somewhere to come back to near the fighting: three fifths of the way to the enemy they're after, or the one in the lead (it
  // stood just outside their own walls, where the Hearth brings them back anyway. Connor, 25 Dec: "the bots like to put the outpost close to the base which is dumb").
  const pl = m._plans && m._plans[team], foe = kind !== 'outpost' ? null : pl && pl.raid ? map.forts[pl.target] : map.forts[m.teams.filter(t => t.id !== team).sort((a, b) => b.hearth - a.hearth || b.score - a.score || a.id - b.id)[0].id];
  const cx = foe ? fo.tx + (foe.tx - fo.tx) * 0.6 : fo.tx, cy = foe ? fo.ty + (foe.ty - fo.ty) * 0.6 : fo.ty;
  const R = foe ? 8 : P.anywhere ? 22 : m.cfg.map.buildRadius + (P.free ? 3 : 0);   // mills and quarries go out to the trees and rocks
  // (Lookups made once per search, not once per spot: this runs every 2 s for each kind of building each team lacks,
  // over up to 45x45 spots, and on the server too; building strings and small arrays for every spot made a match stall
  // for a moment. The spots, their order and their scores are exactly as before.)
  const x0 = Math.round(cx - R), y0 = Math.round(cy - R), sz = sizeOf(kind);
  const tk = new Uint8Array(n * n);
  const mark = (L, v) => { for (const k of L) { const c = k.indexOf(','), x = +k.slice(0, c), y = +k.slice(c + 1); if (x >= 0 && y >= 0 && x < n && y < n && !tk[y * n + x]) tk[y * n + x] = v; } };
  mark(taken, 1); if (folk) mark(folk, 2);
  const byChest = new Uint8Array(n * n);                 // top-left spots that would put a 2x2 beside a chest (a tile all round)
  for (const c of m.chests) { const x = Math.floor(c.x / map.tile), y = Math.floor(c.y / map.tile); for (let yy = y - 2; yy <= y + 1; yy++) for (let xx = x - 2; xx <= x + 1; xx++) if (xx >= 0 && yy >= 0 && xx < n && yy < n) byChest[yy * n + xx] = 1; }
  let wantSum = null;                                   // mills and quarries: how many trees (or rocks) in any 6x6 square, at once
  if (P.near) {
    const want = P.near === 'tree' ? T.TREE : T.ROCK, N1 = n + 1;
    wantSum = new Int32Array(N1 * N1);
    for (let y = 0; y < n; y++) { let row = 0; for (let x = 0; x < n; x++) { row += map.tiles[y * n + x] === want ? 1 : 0; wantSum[(y + 1) * N1 + x + 1] = wantSum[y * N1 + x + 1] + row; } }
  }
  const wantIn = (ax, ay, bx, by) => {                  // trees (or rocks) in tiles ax..bx-1, ay..by-1 (clipped to the map)
    const N1 = n + 1; ax = Math.max(0, ax); ay = Math.max(0, ay); bx = Math.min(n, bx); by = Math.min(n, by);
    return bx <= ax || by <= ay ? 0 : wantSum[by * N1 + bx] - wantSum[ay * N1 + bx] - wantSum[by * N1 + ax] + wantSum[ay * N1 + ax];
  };
  let best = null, bs = Infinity;
  for (let ty = y0; ty <= cy + R; ty++) for (let tx = x0; tx <= cx + R; tx++) {
    if (tx < 2 || ty < 2 || blocksMove(map, tx, ty, -1)) continue;   // (most spots fall here: before any real work)
    let ok = true, dmax = 0;
    for (let fy = 0; fy < sz && ok; fy++) for (let fx = 0; fx < sz; fx++) {
      const x = tx + fx, y = ty + fy;
      if (x < 2 || y < 2 || x >= n - 2 || y >= n - 2 || tk[y * n + x] || pieceAt(m, x, y) || blocksMove(map, x, y, -1) || map.tiles[y * n + x] === T.MARBLE) { ok = false; break; }
      const d = cheb(x, y); dmax = Math.max(dmax, d);
      if (d <= 1) { ok = false; break; }
      if (P.anywhere || P.free ? enemyClaim(m, team, x, y) : !claimOf(m, team, x, y)) { ok = false; break; }
    }
    if (!ok || byChest[ty * n + tx]) continue;
    if (P.near && !wantIn(tx - 2, ty - 2, tx + 4, ty + 4)) continue;
    const mid = { x: tx + 1, y: ty + 1 };
    let sc;
    if (kind === 'armory' || kind === 'tower' || kind === 'turret' || kind === 'mortar') {        // inside the walls, with a tile of room all round (never blocking a door)
      let tight = false;
      for (let y = ty - 1; y <= ty + 2 && !tight; y++) for (let x = tx - 1; x <= tx + 2 && !tight; x++) if (pieceAt(m, x, y) || (x >= 0 && y >= 0 && x < n && y < n && tk[y * n + x] === 1)) tight = true;
      if (tight) continue;
    }
    if (kind === 'armory') { if (dmax > pref - 1) continue; sc = Math.hypot(mid.x - fo.tx, mid.y - fo.ty); }
    else if (kind === 'tower' || kind === 'turret' || kind === 'mortar') {
      const out = kind === 'mortar' && dmax > pref - 1;    // (a mortar with no room for it inside: just outside the walls)
      if (out ? dmax < pref + 3 || dmax > pref + 6 : dmax > pref - 1) continue;
      const a = Math.atan2(mid.y - fo.ty, mid.x - fo.tx), toE = Math.atan2(near.ty - fo.ty, near.tx - fo.tx); sc = Math.abs(angDiff(a, toE)) * 6 + (out ? 100 + dmax : -dmax);
    }
    else if (kind === 'outpost') sc = Math.hypot(mid.x - cx, mid.y - cy);
    else { if (dmax === pref) continue; sc = Math.hypot(mid.x - fo.tx, mid.y - fo.ty); }   // mills and quarries: off the ring
    if (sc < bs) { bs = sc; best = { tx, ty }; }
  }
  return best;
}
function buildJob(m, f, b, wallsOnly = false) {
  const p = teamBuildPlan(m, f.team), TS = TSZ(m);
  const claimed = new Set();
  for (const g of m.fighters) if (g !== f && g.team === f.team && g.bot && g.bot.job && g.bot.job.kind === 'build') claimed.add(g.bot.job.tx + ',' + g.bot.job.ty);
  let want = null, wd = Infinity;
  for (const j of p.jobs) {
    if (wallsOnly && j.order > 0) continue;
    if (j.upgrade) {                                  // an armory upgrade: only for whoever has the stone and coins on them
      const arm = pieceAt(m, j.tx, j.ty), lv = arm ? arm.level || 1 : 9, L = BUILDINGS.armory.levels[lv];
      if (!L || Object.entries(L.cost).some(([res, n]) => (f[res] || 0) < n)) continue;
    }
    if (claimed.has(j.tx + ',' + j.ty) || b.ignore['t' + j.tx + ',' + j.ty] > m.time) continue;
    const d = j.order * 600 + Math.hypot((j.tx + 0.5) * TS - f.x, (j.ty + 0.5) * TS - f.y);
    if (d < wd) { wd = d; want = j; }
  }
  if (want) {
    const short = want.upgrade ? null : Object.entries(PIECES[want.kind] ? PIECES[want.kind].cost : {}).find(([res, n]) => f[res] < n);
    if (!short) { b.job = { kind: 'build', piece: want.kind, tx: want.tx, ty: want.ty }; b.goal = standBy(m, f, want.tx, want.ty, sizeOf(want.kind)); b.gkind = 'build'; return 'build'; }
    return gatherJob(m, f, b, short[0]);
  }
  if (wallsOnly) return null;
  if (f.wood < 120) return gatherJob(m, f, b, 'wood');
  if (f.stone < 100) return gatherJob(m, f, b, 'stone');
  return null;
}
// Anyone passing their armory with the stone and coins for its next level puts them in.
function armoryUp(m, f, b) {
  const a = Object.values(m.builds).find(p => p.team === f.team && p.kind === 'armory');
  if (!a) return false;
  const L = BUILDINGS.armory.levels[a.level || 1];
  if (!L || Object.entries(L.cost).some(([res, n]) => (f[res] || 0) < n)) return false;
  const TS = TSZ(m);
  if (Math.hypot((a.tx + 1) * TS - f.x, (a.ty + 1) * TS - f.y) > 320) return false;
  b.job = { kind: 'build', piece: 'armory', tx: a.tx, ty: a.ty }; b.goal = standBy(m, f, a.tx, a.ty, 2); b.gkind = 'build';
  return true;
}
// A spot to stand while building at (tx, ty): beside it, on the Hearth's side.
function standBy(m, f, tx, ty, s = 1) {
  const fort = m.map.forts[f.team], TS = TSZ(m);
  let best = null, bd = Infinity;
  for (let ny = ty - 1; ny <= ty + s; ny++) for (let nx = tx - 1; nx <= tx + s; nx++) {
    if (nx >= tx && nx < tx + s && ny >= ty && ny < ty + s) continue;
    if (!walkableTile(m.map, nx, ny, f.team) || pieceAt(m, nx, ny)) continue;
    const d = Math.hypot(nx - fort.tx, ny - fort.ty) + Math.hypot((nx + 0.5) * TS - f.x, (ny + 0.5) * TS - f.y) / TS * 0.3;
    if (d < bd) { bd = d; best = { x: (nx + 0.5) * TS, y: (ny + 0.5) * TS }; }
  }
  return best || nearestOpen(m.map, (tx + 0.5) * TS, (ty + 0.5) * TS, f.team);
}
function gatherJob(m, f, b, res) {
  if (twoBows(f)) return null;
  const spot = nearestResource(m, f, b, res === 'wood' ? T.TREE : T.ROCK);
  if (!spot) return null;
  b.job = { kind: 'gather', res, tx: spot.tx, ty: spot.ty }; b.goal = { x: spot.x, y: spot.y }; b.gkind = 'gather';
  return 'gather';
}
// Something to chop within r of a spot, for a bot with nothing else to do just there.
function nearbyJob(m, f, b, x, y, r) {
  const TS = TSZ(m), full = m.cfg.gather.max * 0.7;
  for (const res of f.wood <= f.stone ? ['wood', 'stone'] : ['stone', 'wood']) {
    if (f[res] > full || twoBows(f)) continue;
    const s = nearestResource(m, f, b, res === 'wood' ? T.TREE : T.ROCK);
    if (!s || Math.hypot((s.tx + 0.5) * TS - x, (s.ty + 0.5) * TS - y) > r) continue;
    b.job = { kind: 'gather', res, tx: s.tx, ty: s.ty }; b.goal = { x: s.x, y: s.y }; b.gkind = 'gather'; return true;
  }
  return false;
}
// The closest tree (or rock) to me with open ground beside it, that fewer than two teammates are already working on
// (a whole team on one tree just crowds round it). Kept for a while unless it falls.
function nearestResource(m, f, b, kind) {
  const TS = TSZ(m), c = b.res && b.res[kind];
  if (c && m.time < c.until && tileAt(m.map, c.tx, c.ty) === kind) return c;
  const busy = new Map();
  for (const g of m.fighters) if (g !== f && g.team === f.team && g.bot && g.bot.job && g.bot.job.kind === 'gather') { const k = g.bot.job.tx + ',' + g.bot.job.ty; busy.set(k, (busy.get(k) || 0) + 1); }
  const fx = Math.floor(f.x / TS), fy = Math.floor(f.y / TS);
  let spot = null;
  for (let r = 1; r < 36 && !spot; r++) for (let oy = -r; oy <= r && !spot; oy++) for (let ox = -r; ox <= r && !spot; ox++) {
    if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
    const tx = fx + ox, ty = fy + oy;
    if (tileAt(m.map, tx, ty) !== kind || tx < 3 || ty < 3 || tx > m.map.n - 4 || ty > m.map.n - 4 || (busy.get(tx + ',' + ty) || 0) >= 2) continue;
    let bd = Infinity;
    for (const [nx, ny] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) {
      if (!walkableTile(m.map, nx, ny, f.team)) continue;
      const d = Math.hypot((nx + 0.5) * TS - f.x, (ny + 0.5) * TS - f.y);
      if (d < bd) { bd = d; spot = { tx, ty, x: (nx + 0.5) * TS, y: (ny + 0.5) * TS, until: m.time + 15 }; }
    }
  }
  b.res = b.res || {}; b.res[kind] = spot;
  return spot;
}

// ---------------- the Golem (mech.js) ----------------
// Saving up for one: gathering whatever it still lacks. About half of them want one; the rest spend it on other things.
const wantsMech = (m, f, b) => { if (b.saver === undefined) b.saver = rnd(m) < 0.5; return b.saver && m.cfg.mech.on; };
function saveJob(m, f, b) {
  const C = PIECES.mech.cost, lackW = C.wood - f.wood, lackS = C.stone - f.stone;
  if (hearthSafe(m) || !wantsMech(m, f, b) || (lackW <= 0 && lackS <= 0)) return null;
  return gatherJob(m, f, b, lackS >= lackW ? 'stone' : 'wood') || gatherJob(m, f, b, lackS >= lackW ? 'wood' : 'stone');
}
// Enough saved: call it up, at home. One bot a team at a time, so there's always room for a person's.
function callJob(m, f, b) {
  if (f.hp < 50 || Object.entries(PIECES.mech.cost).some(([res, n]) => (f[res] || 0) < n) || mechCheck(m, f.team, f)) return false;
  if (m.fighters.filter(g => g.team === f.team && g.ctrl !== 'human' && (g.mech || m.golems.some(e => e.by === g.id))).length >= m.cfg.mech.bots) return false;
  const at = golemSpot(m, f); if (!at) return false;
  b.job = { kind: 'build', piece: 'mech', tx: at.tx, ty: at.ty }; b.goal = { x: f.x, y: f.y }; b.gkind = 'build';
  return true;
}
// Room for one within reach that it can walk out of (its top left tile), or null: closed in by our own buildings, with only gaps
// a person fits through, it would stand there till it burnt out.
export function golemSpot(m, f) {
  const TS = TSZ(m), fx = Math.floor(f.x / TS), fy = Math.floor(f.y / TS);
  if (!claimOf(m, f.team, fx, fy)) return null;
  const to = m.map.forts.filter(o => o.team !== f.team && m.teams[o.team].hearth).sort((p, q) => Math.hypot(p.x - f.x, p.y - f.y) - Math.hypot(q.x - f.x, q.y - f.y))[0] || { x: m.map.cx, y: m.map.cy };
  let tries = 3;
  for (let r = 1; r < 5; r++) for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
    if (Math.max(Math.abs(ox), Math.abs(oy)) !== r || !buildCheck(m, f, 'mech', fx + ox, fy + oy).ok) continue;
    const way = golemPath(m.map, (fx + ox + 1) * TS, (fy + oy + 1) * TS, to.x, to.y, f.team);
    if (way && way.reached) return { tx: fx + ox, ty: fy + oy };
    if (--tries <= 0) return null;
  }
  return null;
}
// An empty one to climb into: its own, or one another bot left standing (it fell on the way) if it's the nearest of them to it.
function golemFor(m, f, b) {
  const near = (h, g) => Math.hypot(h.x - g.x, h.y - g.y), ok = g => !(b.ignore['g' + g.id] > m.time);
  return m.golems.find(g => g.by === f.id && ok(g)) || m.golems.find(g => ok(g) && mechWait(m, f, g) === 0 && near(f, g) < 320 &&
    !m.fighters.some(h => h !== f && h.alive && !h.mech && h.team === f.team && h.ctrl === 'bot' && near(h, g) < near(f, g))) || null;
}
function toGolem(m, f, b, I, g, dt) {
  if (b.gkind !== 'golem' || b.gid !== g.id) { b.mode = 'go'; b.gkind = 'golem'; b.gid = g.id; b.goToT = 0; b.path = null; }
  b.goal = { x: g.x, y: g.y }; b.siege = null; b.path2T = b.mt = 0; b.goToT += dt;
  if (b.goToT > 15) b.ignore['g' + g.id] = m.time + 30;    // (no way to it: leave it a while)
  const t = useTarget(m, f);
  if (t && t.o === g) I.use = !f.prev.use; else steer(m, f, b, I, g.x, g.y, dt, g.r + 4);
  finishAim(m, f, b, I, g, dt);
}
// Driving it: to a lit enemy Hearth, the shortest way there is, through whatever stands in between; its own team comes along.
function driveMech(m, f, b, I, dt) {
  const TS = TSZ(m);
  b.mt = (b.mt || 0) - dt; b.path2T = (b.path2T || 0) - dt; b.stuckT -= dt; b.nudge -= dt; b.near = 0;
  if (b.mt <= 0) {                                       // where to, looked at again every 2 s
    b.mt = 2;
    const lit = m.map.forts.filter(o => o.team !== f.team && m.teams[o.team].hearth);
    const away = o => Math.hypot(o.x - f.x, o.y - f.y) - m.teams[o.team].score * 4;
    if (!b.siege || !lit.some(o => o.team === b.siege.team)) { b.siege = lit.sort((p, q) => away(p) - away(q))[0] || null; b.path = null; b.path2T = 0; }
    if (b.siege) {
      const fo = b.siege;
      m._plans = m._plans || {};
      m._plans[f.team] = { raid: true, target: fo.team, until: m.time + 8, last: m.time + 8, stage: { x: f.x, y: f.y }, go: true, goT: m.time, breach: null, open: false, pathT: 0, team: f.team };
    }
  }
  const to = b.siege ? { x: b.siege.x, y: b.siege.y } : { x: m.map.cx, y: m.map.cy };
  if (b.path2T <= 0 && m._paths > 0) { m._paths--; b.path2T = 3; b.path = golemPath(m.map, f.x, f.y, to.x, to.y, f.team); b.pi = 0; }
  let go = to;
  if (b.path) { while (b.pi < b.path.length - 1 && Math.hypot(b.path[b.pi].x - f.x, b.path[b.pi].y - f.y) < 12) b.pi++; go = b.path[b.pi] || to; }
  let a = angTo(f.x, f.y, go.x, go.y);
  if (b.stuckT <= 0) { if (Math.hypot(f.x - b.sx, f.y - b.sy) < 5 && !f.act) { b.nudge = 0.7; b.nudgeA = a + (rnd(m) < 0.5 ? 1.4 : -1.4); } b.sx = f.x; b.sy = f.y; b.stuckT = 1.2; }
  // What to hit: someone within its fists' reach, the Hearth, or the piece in the way.
  let face = a, hit = false, far = null;
  const R = WEAPONS.slam.reach;
  let bd = R + 6, who = null, fd = 200;
  for (const g of m.fighters) {
    if (!g.alive || g.team === f.team || hiddenFrom(m, g, f)) continue;
    const d = Math.hypot(g.x - f.x, g.y - f.y);
    if (d < bd) { bd = d; who = g; }
    if (d > 60 && d < fd) { fd = d; far = g; }
  }
  let piece = null, pd = Infinity;
  const cx = Math.floor(f.x / TS), cy = Math.floor(f.y / TS);
  for (let ty = cy - 3; ty <= cy + 3; ty++) for (let tx = cx - 3; tx <= cx + 3; tx++) {
    const p = pieceAt(m, tx, ty);
    if (!p || p.team === f.team) continue;
    const x = (tx + 0.5) * TS, y = (ty + 0.5) * TS, d = Math.hypot(x - f.x, y - f.y), off = Math.abs(angDiff(a, angTo(f.x, f.y, x, y)));
    if (d > R + 4 || (p.kind !== 'hearth' && off > 0.9)) continue;
    const v = d - (p.kind === 'hearth' ? 100 : 0) + off * 14;
    if (v < pd) { pd = v; piece = { x, y, hearth: p.kind === 'hearth' }; }
  }
  if (piece && (piece.hearth || !who || bd > 26)) { face = angTo(f.x, f.y, piece.x, piece.y); hit = true; }
  else if (who) { face = angTo(f.x, f.y, who.x, who.y); hit = true; }
  if (hit && Math.abs(angDiff(f.aim, face)) < 0.4 + m.cfg.mech.windTurn * WEAPONS.slam.windup * 0.6) I.atk = true;   // (it comes round while its fists go up)
  if (!hit && !f.act && m.time >= f.mech.boltT && b.siege) {   // a fire blast: at their walls, or whoever is out of reach
    const h = Math.hypot(to.x - f.x, to.y - f.y), t = h < 200 ? to : far;
    if (t) { face = angTo(f.x, f.y, t.x, t.y); if (Math.abs(angDiff(f.aim, face)) < 1.5) I.cast = !f.prev.cast; }
  }
  if (b.nudge > 0) a = b.nudgeA;
  if (!(piece && piece.hearth)) { I.mx = Math.cos(a); I.my = Math.sin(a); }
  I.aim = b.aimA = face;
}

// ---------------- acting, every tick ----------------

function act(m, f, b, I, dt) {
  b.dodgeT -= dt; b.react -= dt; b.strafeT -= dt; b.errT -= dt; b.swapT -= dt; b.healT -= dt;
  if (b.errT <= 0) { b.err = (rnd(m) - 0.5) * 2 * b.sk.aimErr; b.errT = 0.25 + rnd(m) * 0.35; }
  if (b.strafeT <= 0) { b.strafe = rnd(m) < 0.5 ? -1 : 1; b.strafeT = 0.45 + rnd(m) * 1.0; }
  const tgt = byId(m, b.tgt);
  let aimAt = null;
  if (!f.weapons[f.slot] && f.weapons[f.slot ^ 1] && !f.act && b.swapT <= 0 && b.mode !== 'gather' && !b.cut) { I.swap = !f.prev.swap; b.swapT = 0.4; }
  dodgeArrows(m, f, b, I);

  if (b.mode === 'fight' && tgt && tgt.alive) aimAt = fight(m, f, b, I, tgt, dt);
  else {
    if (b.mode === 'heal') {
      if (!f.act && b.healT <= 0 && (f.items.herb || f.items.elixir)) { I.heal = !f.prev.heal; b.healT = 0.5; }
    } else if (b.goal) {
      if (b.mode === 'errand') {
        const key = b.gkind + b.gid;
        // How long it's been since it got any closer (tryT; b.errT is the aim's wobble: they shared a name until 21 Dec, so
        // no bot ever gave up on something it couldn't reach).
        const gap = Math.hypot(b.goal.x - f.x, b.goal.y - f.y);
        if (key !== b.errKey) { b.errKey = key; b.tryT = 0; b.tryD = gap; } else if (gap < b.tryD - 8) { b.tryT = 0; b.tryD = gap; } else b.tryT += dt;
        const drop = b.gkind === 'drop' ? m.drops.find(d => d.id === b.gid) : null;
        const limit = b.gkind === 'chest' ? 12 : b.gkind === 'item' ? 10 : drop && drop.state === 'flying' ? drop.t + 15 : 15;
        if (b.tryT > limit) { if (b.gid) b.ignore[b.gid] = m.time + 25; b.goal = null; b.errKey = ''; b.thinkT = 0; return finishAim(m, f, b, I, null, dt); }
      }
      const far = Math.hypot(b.goal.x - f.x, b.goal.y - f.y);
      const arrived = steer(m, f, b, I, b.goal.x, b.goal.y, dt, b.gkind === 'drop' ? 26 : b.gkind === 'raid' ? 10 : 3);
      if (b.noPath && b.mode === 'raid' && !arrived) { b.raidCache = null; b.goal = null; b.thinkT = 0; }
      b.boxedT = b.noPath && !arrived ? (b.boxedT || 0) + dt : 0;
      if (b.boxedT > 5 && !f.act) {                     // boxed in by our own walls: take the nearest one down, as a person would
        const TS = TSZ(m), tx = Math.floor(f.x / TS), ty = Math.floor(f.y / TS);
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const pc = pieceAt(m, tx + ox, ty + oy);
          if (pc && pc.team === f.team && (pc.kind === 'wall' || pc.kind === 'stone')) { I.build = { kind: 'remove', tx: pc.tx, ty: pc.ty }; b.boxedT = 0; break; }
        }
      }
      // Sprint on long walks when nobody's around, keeping some stamina back for a roll.
      if ((far > 220 && b.near > 220 || b.gkind === 'join' && far > 60 || b.gkind === 'pal' && far > 130 || b.pushing && b.mode === 'raid' && far > 34) && f.stamina > 55) I.sprint = true;
      if (b.mode === 'errand') doErrand(m, f, b, I, arrived);
      else if (b.mode === 'build' || b.mode === 'gather' || b.mode === 'raid') aimAt = doJob(m, f, b, I, arrived);
    }
    if (b.mode === 'retreat' && tgt && Math.hypot(tgt.x - f.x, tgt.y - f.y) < 55 && f.stamina >= m.cfg.fighter.rollCost && rnd(m) < 0.025) I.roll = true;
    if (b.mode === 'retreat' && f.stamina > 30) I.sprint = true;
    if (b.callNow && !f.prev.call) { I.call = true; b.callNow = false; }
    if (!aimAt && tgt && tgt.alive && b.mode !== 'retreat') aimAt = { x: tgt.x, y: tgt.y };
  }
  aimAt = cutOut(m, f, b, I, tgt) || aimAt;
  finishAim(m, f, b, I, aimAt, dt);
}
// Shut in between the trees and a building of ours (put up in a gap it had just cut): with no way through and nowhere gone for 8 seconds, it
// cuts its way out, towards wherever it's going, as a person would. (Bots stood in there for the rest of the match.)
function cutOut(m, f, b, I, tgt) {
  if (Math.hypot(f.x - (b.stX ?? -99), f.y - (b.stY ?? -99)) > 24 || !b.noPath || ['gather', 'build', 'heal'].includes(b.mode) || (f.act && f.act.type !== 'swing' && f.act.type !== 'draw')) { b.stX = f.x; b.stY = f.y; b.stT = m.time; b.cut = null; return null; }
  if (m.time - b.stT < 8) return null;
  const TS = TSZ(m), n = m.map.n, tx = Math.floor(f.x / TS), ty = Math.floor(f.y / TS), wood = (x, y) => Math.min(x, y, n - 1 - x, n - 1 - y) >= 2 && (tileAt(m.map, x, y) === T.TREE || tileAt(m.map, x, y) === T.ROCK);
  if (!b.cut || !wood(b.cut.tx, b.cut.ty)) {
    const to = b.goal || (tgt && tgt.alive ? tgt : { x: m.map.cx, y: m.map.cy }), a = angTo(f.x, f.y, to.x, to.y); let best = Infinity; b.cut = null;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = Math.abs(angDiff(a, Math.atan2(oy, ox))); if (wood(tx + ox, ty + oy) && v < best) { best = v; b.cut = { tx: tx + ox, ty: ty + oy }; } }
    if (!b.cut) return null;
  }
  const cx = (b.cut.tx + 0.5) * TS, cy = (b.cut.ty + 0.5) * TS, at = angTo(f.x, f.y - 4, cx, cy);
  I.mx = Math.cos(at) * 0.3; I.my = Math.sin(at) * 0.3; I.atk = false;
  if (WEAPONS[weaponOf(f).w].kind === 'bow') { if (!f.act && b.swapT <= 0) { I.swap = !f.prev.swap; b.swapT = 0.5; } }
  else if (Math.abs(angDiff(b.aimA, at)) < 0.5) I.atk = true;
  return { x: cx, y: cy + 4 };
}
function finishAim(m, f, b, I, aimAt, dt) {
  const want = aimAt ? angTo(f.x, f.y, aimAt.x, aimAt.y) : Math.hypot(I.mx, I.my) > 0.1 ? Math.atan2(I.my, I.mx) : b.aimA;
  const A = f.act; if (A && A.ch && !b.waits && A.ch >= WEAPONS[A.w].charge.time) I.atk = false;   // (on a wall, a tree: up, and down)
  b.waits = false;
  const turn = b.sk.turn * dt;
  b.aimA += clamp(angDiff(b.aimA, want), -turn, turn);
  I.aim = b.aimA + (aimAt && b.mode === 'fight' ? b.err : 0);
}

// Building, gathering and raiding once there.
function doJob(m, f, b, I, arrived) {
  const j = b.job, TS = TSZ(m);
  if (!j) return null;
  const big = j.kind === 'raid' && pieceAt(m, j.tx, j.ty) && sizeOf(pieceAt(m, j.tx, j.ty).kind) > 1;   // a building: aim at its middle
  const cx = (j.tx + (big ? 1 : 0.5)) * TS, cy = (j.ty + (big ? 1 : 0.5)) * TS, d = Math.hypot(cx - f.x, cy - f.y) - (big ? 12 : 0);
  if (j.kind === 'build') {
    if (d > Math.min(m.cfg.fighter.buildReach, 60) - 8 && !arrived) return null;   // (bots walk up close, as a person would)
    I.mx = I.my = 0;
    const ok = buildCheck(m, f, j.piece, j.tx, j.ty);
    if (ok.ok) { I.build = { kind: j.piece, tx: j.tx, ty: j.ty }; b.goal = null; b.job = null; b.thinkT = 0.2; }
    else if (/standing|in the way/.test(ok.why) && (b.blockT = (b.blockT || 0) + 1 / m.cfg.tickRate) > 1) { b.blockT = 0; b.ignore['t' + j.tx + ',' + j.ty] = m.time + 6; b.goal = null; b.job = null; b.thinkT = 0; }   // (somebody else is standing there, a player most likely: on to something else. The builder waited there for good, and nothing got built)
    else if (/standing|in the way/.test(ok.why)) { const a = angTo(cx, cy, f.x, f.y); I.mx = Math.cos(a); I.my = Math.sin(a); }
    else { b.ignore['t' + j.tx + ',' + j.ty] = m.time + 20; b.goal = null; b.thinkT = 0; }
    return { x: cx, y: cy };
  }
  if (j.kind === 'gather') {
    if (tileAt(m.map, j.tx, j.ty) !== (j.res === 'wood' ? T.TREE : T.ROCK)) { b.goal = null; b.job = null; b.thinkT = 0; return null; }   // it fell: find another
    if (d > 28 && !arrived) return null;
    if (f[j.res] >= m.cfg.gather.max - 5) { b.goal = null; b.thinkT = 0; return null; }
    if (WEAPONS[weaponOf(f).w].kind === 'bow' && b.swapT <= 0 && !f.act) { I.swap = !f.prev.swap; b.swapT = 0.5; }
    I.mx = (cx - f.x) / (d || 1) * 0.3; I.my = (cy - f.y) / (d || 1) * 0.3;
    if (Math.abs(angDiff(b.aimA, angTo(f.x, f.y - 4, cx, cy))) < 0.5) I.atk = true;
    return { x: cx, y: cy + 4 };
  }
  if (j.kind === 'raid') {
    if (!pieceAt(m, j.tx, j.ty)) { b.goal = null; b.thinkT = 0; const p = m._plans && m._plans[f.team]; if (p) p.pathT = 0; return null; }
    if (j.melee) {                                     // hack at it, swapping a bow for something with an edge
      if (WEAPONS[weaponOf(f).w].kind === 'bow') {
        if (!f.weapons[f.slot ^ 1] || twoBows(f)) { b.goal = null; b.job = null; b.thinkT = 0; return null; }   // only a bow: no use against walls
        if (f.act) { I.atk = false; return { x: cx, y: cy }; }                                     // let the draw go first
        if (b.swapT <= 0) { I.swap = !f.prev.swap; b.swapT = 0.5; }
        return { x: cx, y: cy };
      }
      const alt = f.weapons[f.slot ^ 1];
      if (alt && alt.w === 'axe' && weaponOf(f).w !== 'axe' && !f.act && b.swapT <= 0) { I.swap = !f.prev.swap; b.swapT = 0.6; }   // an axe breaks walls twice as fast
      if (d < 30) { I.mx = I.my = 0; if (Math.abs(angDiff(b.aimA, angTo(f.x, f.y - 4, cx, cy))) < 0.5) I.atk = true; }
      return { x: cx, y: cy + 4 };
    }
    if (d < 80 && Math.abs(angDiff(b.aimA, angTo(f.x, f.y, cx, cy))) < 0.15 && f.items.fire && !f.prev.fire) { I.fire = true; b.thinkT = 0.6; }
    return { x: cx, y: cy };
  }
  return null;
}
// Opening a chest or crate, or swapping a weapon in, once there.
function doErrand(m, f, b, I) {
  const R = m.cfg.fighter.useRange;
  if (b.gkind === 'armory') {
    const a = Object.values(m.builds).find(p => p.id === b.gid);
    if (!a || (f.weapons[0] && f.weapons[1])) { b.goal = null; b.thinkT = 0; return; }
    const t = useTarget(m, f);
    if (t && t.kind === 'armory') { I.use = !f.prev.use; I.mx = I.my = 0; }
    return;
  }
  if (b.gkind === 'chest') {
    const c = m.chests.find(c2 => c2.id === b.gid);
    if (!c || c.opened) { b.goal = null; b.thinkT = 0; return; }
    if (Math.hypot(c.x - f.x, c.y - f.y) < R - 6) {
      const t = useTarget(m, f);
      if (t && t.kind === 'chest' && t.o === c) { I.use = !(f.prev.use && !f.act); I.mx = I.my = 0; }
      else { const a = angTo(f.x, f.y, c.x, c.y); I.mx = Math.cos(a) * 0.6; I.my = Math.sin(a) * 0.6; }
    }
  } else if (b.gkind === 'drop') {
    const d = m.drops.find(d2 => d2.id === b.gid);
    if (!d || d.state === 'open') { b.goal = null; b.thinkT = 0; return; }
    if (d.state === 'flying') {
      const dd = Math.hypot(d.x - f.x, d.y - f.y);
      if (dd < m.cfg.shipment.crushRadius + 8) { const a = angTo(d.x, d.y, f.x, f.y); I.mx = Math.cos(a); I.my = Math.sin(a); }
      else if (dd < 40) { I.mx = I.my = 0; }
    } else if (Math.hypot(d.x - f.x, d.y - f.y) < R + 2) {
      const t = useTarget(m, f);
      if (t && t.kind === 'drop' && !t.busy) { I.use = !(f.prev.use && !f.act); I.mx = I.my = 0; }
      else if (t && t.kind !== 'drop') { const a = angTo(f.x, f.y, d.x, d.y); I.mx = Math.cos(a) * 0.6; I.my = Math.sin(a) * 0.6; }
    } else steer(m, f, b, I, d.x, d.y, 1 / m.cfg.tickRate, 2);
  } else if (b.gkind === 'item') {
    const l = m.loot.find(l2 => l2.id === b.gid);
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
  const G = { x: gx, y: gy };
  if (clearOfProps(m.map, G, f.r + 0.5)) { gx = G.x; gy = G.y; }   // a spot on (or hard by) a chest: just beside it, where you can stand
  const d = Math.hypot(gx - f.x, gy - f.y);
  b.stuckT -= dt;
  if (b.stuckT <= 0) {
    const moved = Math.hypot(f.x - b.sx, f.y - b.sy);
    if (moved < 4 && d > stopAt + 4 && m.golems.some(g => g.team === f.team && Math.hypot(g.x - f.x, g.y - f.y) < g.r + f.r + 4)) b.slipT = m.time + 1.5;   // an empty Golem of ours in the way (in a gate, say): squeeze past it (match.js)
    else if (moved < 4 && d > stopAt + 4) { b.nudge = 0.35; b.nudgeA = rnd(m) * Math.PI * 2; b.path = null; b.exactT = m.time + 3; }
    b.sx = f.x; b.sy = f.y; b.stuckT = 0.8;
  }
  if (d <= stopAt) return true;
  if (b.nudge > 0) { b.nudge -= dt; I.mx = Math.cos(b.nudgeA); I.my = Math.sin(b.nudgeA); return false; }
  let tx = gx, ty = gy;
  if (!pathClear(m.map, f.x, f.y, gx, gy, f.r, f.team)) {
    const key = Math.floor(gy / 16) * 4096 + Math.floor(gx / 16);
    b.repath -= dt;
    // No way there last time: look again after 1.6 s (0.5 s for somewhere else), not every tick. A search that fails is
    // the slowest kind, and three a tick made whole matches stutter on phones.
    const wait = b.noPath && !b.path && b.repath > (b.pkey === key ? 0 : 1.1);
    if (!wait && (!b.path || b.pkey !== key || b.repath <= 0) && m._paths > 0) {
      m._paths--; m._looks = (m._looks || 0) + 1;            // (counted for sim_check)
      b.path = findPath(m.map, f.x, f.y, gx, gy, f.r, f.team); b.pi = 0; b.pkey = key; b.repath = 1.6;
      b.noPath = !b.path;
    }
    if (b.path) {
      while (b.pi < b.path.length - 1 && Math.hypot(b.path[b.pi].x - f.x, b.path[b.pi].y - f.y) < 6) b.pi++;
      if (b.pi < b.path.length) { tx = b.path[b.pi].x; ty = b.path[b.pi].y; }
    }
  } else { b.path = null; b.noPath = false; }
  let a = angTo(f.x, f.y, tx, ty);
  if (b.habits && b.habits.keys && m.time > (b.exactT || 0) && d > 28 && Math.hypot(tx - f.x, ty - f.y) > (b.path ? 40 : 28)) {   // keyboard steering: eight directions, switching only once it's well off (caught on a corner that way: straight along the route for a while)
    const step = Math.PI / 4;
    if (b.keyA === undefined || Math.abs(angDiff(b.keyA, a)) > 0.5) b.keyA = Math.round(a / step) * step;
    a = b.keyA;
  } else b.keyA = undefined;
  I.mx = Math.cos(a); I.my = Math.sin(a);
  return false;
}

// Fighting one target. Returns the point to aim at.
function fight(m, f, b, I, tgt, dt) {
  const T = seen(m, b, tgt), W = weaponOf(f), D = WEAPONS[W.w], d = Math.hypot(T.x - f.x, T.y - f.y), toT = angTo(f.x, f.y, T.x, T.y);
  const other = f.weapons[f.slot ^ 1], otherD = other ? WEAPONS[other.w] : null;
  const isBow = D.kind === 'bow', clear = lineClear(m.map, f.x, f.y, tgt.x, tgt.y, f.team);
  if (!f.act && f.swapCd <= 0 && b.swapT <= 0 && other) {
    if ((isBow && d < 55 && otherD.kind === 'melee') || (!isBow && d > 130 && otherD.kind === 'bow')) { I.swap = !f.prev.swap; b.swapT = 0.6; }
  }
  const tvx = T.vx, tvy = T.vy;
  const perp = toT + (Math.PI / 2) * b.strafe;
  dodgeSwings(m, f, b, I, tgt, d);

  // The way to them is walled off (they're inside a fort): hack through the wall in between.
  if (!clear && !isBow) {
    const blk = firstBlock(m.map, f.x, f.y, tgt.x, tgt.y, f.team), pc = blk && pieceAt(m, blk.tx, blk.ty);
    if (pc && pc.team !== f.team && (b.noPath || d < 90)) {
      const TS = TSZ(m), px = (pc.tx + 0.5) * TS, py = (pc.ty + 0.5) * TS, pd = Math.hypot(px - f.x, py - f.y);
      if (pd > D.reach + 6) steer(m, f, b, I, px, py, dt, D.reach);
      else if (b.react <= 0) I.atk = true;
      return { x: px, y: py + 4 };
    }
  }
  if (isBow) {
    const speed = lerp(D.minSpeed, D.maxSpeed, b.drawGoal), lead = (d / speed) * b.sk.lead;
    const ax = T.x + tvx * lead, ay = T.y + tvy * lead;
    let mvA = null;
    if (!clear) steer(m, f, b, I, tgt.x, tgt.y, dt, 0);
    else if (d < 85) mvA = toT + Math.PI + b.strafe * 0.6;
    else if (d > 210) mvA = toT + b.strafe * 0.5;
    else if (b.sk.strafe > rnd(m) * 1.2) mvA = perp;
    if (mvA !== null) { I.mx = Math.cos(mvA); I.my = Math.sin(mvA); }
    if (clear) hands(m, b, I);
    if (b.react <= 0 && clear && f.cd <= 0) {
      if (!f.act) { I.atk = true; b.drawGoal = d < 80 ? 0.12 : clamp(b.sk.draw * (0.65 + rnd(m) * 0.5), 0.15, 1); }
      else if (f.act.type === 'draw') {
        const aimed = Math.abs(angDiff(b.aimA, angTo(f.x, f.y, ax, ay))) < 0.12 + b.sk.aimErr;
        I.atk = !(f.act.t >= D.drawTime * b.drawGoal && aimed);
      }
    }
    return { x: ax, y: ay };
  }
  // A Golem: out from under its fists while they go up, if it sees the slam coming (once a slam, better bots more often:
  // running from every one of them made it no fun to drive), then in: just after a slam it can hardly turn. Else round to
  // the crystal on its back, out of reach, and only then in. X, Y: where its own feet will be once they've followed
  // (fighter.ease): steering by where it is now, it kept overshooting, and hit the Golem a quarter less.
  const e = 1 / m.cfg.fighter.ease, X = f.x + (f.wx || 0) * e, Y = f.y + (f.wy || 0) * e;
  if (tgt.mech) {
    const A = tgt.act, S = WEAPONS.slam, out = angTo(tgt.x, tgt.y, f.x, f.y);
    const fists = A && A.type === 'swing' && !A.struck && d < S.reach + f.r + 10;
    if (fists && A.t > b.sk.react * 0.5 && b.slam !== A) { b.slam = A; b.clear = rnd(m) < m.cfg.mech.seen + b.sk.dodge; }
    if (fists && b.slam === A && b.clear) {
      I.mx = Math.cos(out); I.my = Math.sin(out); I.sprint = f.stamina > 15; I.atk = false;
      return { x: tgt.x, y: tgt.y };
    }
    const back = tgt.aim + Math.PI, off = angDiff(back, angTo(tgt.x, tgt.y, X, Y));
    if (Math.abs(off) > m.cfg.mech.backArc * 0.75 && d < 130) {
      const a = back + off - Math.sign(off) * Math.min(Math.abs(off), 0.8), R = WEAPONS.slam.reach + 14;
      I.mx = tgt.x + Math.cos(a) * R - X; I.my = tgt.y + Math.sin(a) * R - Y;
      const l = Math.hypot(I.mx, I.my) || 1; I.mx /= l; I.my /= l;
      if (f.stamina > 45) I.sprint = true;
      return { x: tgt.x, y: tgt.y };
    }
  }
  if (f.act && f.act.hooked) b.inT = m.time + 1.2;             // a scythe that hooked them: step in, where the next one lands in full
  const want = D.tip && b.inT > m.time ? D.reach * D.tip + tgt.r - 6 : D.reach + tgt.r - 4;
  if (!clear && d > want) steer(m, f, b, I, tgt.x, tgt.y, dt, 0);
  else if ((tgt.mech ? Math.hypot(tgt.x - X, tgt.y - Y) : d) > want) {
    const weave = d > want + 30 ? b.sk.strafe * 0.55 : 0;
    I.mx = Math.cos(toT) + Math.cos(perp) * weave; I.my = Math.sin(toT) + Math.sin(perp) * weave;
    if (d > want + 90 && f.stamina > 50) I.sprint = true;                  // close the gap, keep stamina for a roll
  } else {
    const back = f.act && f.act.type === 'swing' && f.act.struck && b.sk.strafe > 0.8;
    const a = back ? toT + Math.PI : perp;
    I.mx = Math.cos(a) * 0.5; I.my = Math.sin(a) * 0.5;
  }
  if (f.act && f.act.type === 'swing') b.swung = true;
  else if (b.swung) { b.swung = false; b.holdT = rnd(m) * b.sk.pause * (D.windup + D.active + D.recover) / 0.46; }   // a breather after each swing, longer for weaker bots, and as long as the weapon is slow (the sword's swing: 0.46 s). It was the same for all, which made quick weapons useless to them
  b.holdT = (b.holdT || 0) - dt;
  if (b.react <= 0 && b.holdT <= 0 && d < want + 6 && clear && Math.abs(angDiff(b.aimA, toT)) < 0.6) I.atk = true;
  // A mace: it starts to charge on the way in, and lets go once they're in reach and it's up (all the way, or nearly).
  if (D.charge) {
    const A = f.act;
    if (A && A.type === 'swing' && !A.struck) { I.atk = !((A.ch || 0) >= D.charge.time * b.maceGoal && d < want + 2 && Math.abs(angDiff(b.aimA, toT)) < 0.6); b.waits = true; }
    else if (!A && b.react <= 0 && b.holdT <= 0 && clear && d < want + 28) { I.atk = true; b.maceGoal = clamp(b.sk.draw * (0.7 + rnd(m) * 0.6), 0.1, 1); }
  }
  if (clear && !tgt.mech) hands(m, b, I);
  return { x: T.x + tvx * 0.06, y: T.y + tvy * 0.06 };
}

// Seeing an enemy wind up a swing nearby, a skilled bot may roll out of the way, if it has the stamina.
function dodgeSwings(m, f, b, I, tgt, d) {
  const a = tgt.act;
  if (!a || a.type !== 'swing' || a.struck || a === b.lastSwing || tgt.mech) return;   // (a Golem's slam: see above)
  if (d > WEAPONS[a.w].reach + 16) return;
  if (a.t < b.sk.react * 0.45) return;                 // it takes a moment to see a swing coming: quick ones often land
  b.lastSwing = a;
  if (f.rollT > 0 || f.exhausted || f.stamina < m.cfg.fighter.rollCost || b.dodgeT > 0 || rnd(m) > b.sk.dodge) return;
  const away = angTo(tgt.x, tgt.y, f.x, f.y) + b.strafe * 0.9;
  I.roll = true; I.mx = Math.cos(away); I.my = Math.sin(away); I.atk = false;
  b.dodgeT = 0.8;
}
// A mortar shell coming down on it: it runs out of the ring, if it noticed in time (once a shell, better bots more often).
function dodgeMortar(m, f, b, I) {
  for (const p of m.projectiles) {
    if (p.kind !== 'mortar' || p.team === f.team) continue;
    const S = BUILDINGS.mortar, dx = f.x - p.tx, dy = f.y - p.ty, d = Math.hypot(dx, dy);
    if (d > S.r + f.r + 4 || p.max - p.life < 0.15 + b.sk.react * 0.4) continue;
    b.shelledT = m.time;
    if (b.shell !== p.id) { b.shell = p.id; b.outA = d > 2 ? Math.atan2(dy, dx) : rnd(m) * Math.PI * 2; b.flee = rnd(m) < S.seen + b.sk.dodge; }
    if (!b.flee) continue;
    I.mx = Math.cos(b.outA); I.my = Math.sin(b.outA); I.sprint = f.stamina > 15; I.atk = false;
    return;
  }
}
// FIRE. Bots didn't know what it was: they stood in burning ground till it went out, walked into it, and watched firebombs and fireballs come. Now, as a person would: a moment after they
// notice (better bots sooner, and more often), they get out from under what's coming; off burning ground by the shortest way that's open; and round a fire, not through it. No quicker than their eyes and hands are for everything else.
function dodgeFire(m, f, b, I) {
  if (f.act && f.act.type === 'man') return; const slow = b.sk.react;
  for (const p of m.projectiles) {
    if ((p.kind !== 'jar' && p.kind !== 'fireball') || p.team === f.team || p.s === 'ember') continue;      // (an ember only hurts Golems)
    let x, y, reach; const falls = p.kind === 'jar' || p.high;
    if (falls) { x = p.x + p.vx * p.life; y = p.y + p.vy * p.life; reach = (p.kind === 'jar' ? m.cfg.build.fire.radius : SPELLS.bolt.cinder.r) + f.r + 4; }
    else { const sp = Math.hypot(p.vx, p.vy) || 1, ux = p.vx / sp, uy = p.vy / sp, on = (f.x - p.x) * ux + (f.y - p.y) * uy; if (on < 0 || on > sp * p.life + 20) continue; x = p.x + ux * on; y = p.y + uy * on; reach = f.r + 16; }      // (one that flies straight: off its line)
    const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy); if (d > reach) continue;
    if (!b.hot || b.hot.id !== p.id) b.hot = { id: p.id, t: m.time, go: rnd(m) < 0.2 + b.sk.dodge, a: d > 1.5 ? Math.atan2(dy, dx) : falls ? rnd(m) * Math.PI * 2 : Math.atan2(p.vy, p.vx) + (Math.PI / 2) * b.strafe };
    if (!b.hot.go || m.time - b.hot.t < slow * 0.5) continue;
    I.mx = Math.cos(b.hot.a); I.my = Math.sin(b.hot.a); I.sprint = f.stamina > 15; return;
  }
  let inside = false;
  for (const fi of m.fires) {
    if (fi.team === f.team) continue; const dx = f.x - fi.x, dy = f.y - fi.y, d = Math.hypot(dx, dy) || 0.01, edge = fi.r + f.r + 2; if (d > edge + 26) continue;
    if (d < edge) {                                       // in it: out
      inside = true; if (!b.burnT) b.burnT = m.time; if (m.time - b.burnT < 0.1 + slow * 0.4) continue;
      const a0 = d > 2 ? Math.atan2(dy, dx) : b.aimA, far = edge - d + 8; let a = a0;
      for (const o of [0, 0.7, -0.7, 1.5, -1.5, 2.4, -2.4, 3.1]) if (pathClear(m.map, f.x, f.y, f.x + Math.cos(a0 + o) * far, f.y + Math.sin(a0 + o) * far, f.r, f.team)) { a = a0 + o; break; }
      I.mx = Math.cos(a); I.my = Math.sin(a); I.sprint = f.stamina > 15; return;
    }
    const l = Math.hypot(I.mx, I.my), nx = dx / d, ny = dy / d, into = I.mx * nx + I.my * ny; if (l < 0.1 || into > -0.2 * l || d + (into / l) * 26 > edge) continue;      // (beside it, and not about to walk in)
    const side = -I.mx * ny + I.my * nx; if (b.round !== fi.id) { b.round = fi.id; b.roundS = Math.abs(side) > 0.15 * l ? Math.sign(side) : b.strafe; }
    I.mx = (-ny * b.roundS + nx * 0.15) * l; I.my = (nx * b.roundS + ny * 0.15) * l;                   // round it, by the side it was going anyway
  }
  if (!inside) b.burnT = 0;
}
function dodgeArrows(m, f, b, I) {
  if (b.rollAt && m.time >= b.rollAt) {
    const late = m.time - b.rollAt > 0.1; b.rollAt = 0;
    if (!late && !(f.rollT > 0) && !f.exhausted && f.stamina >= m.cfg.fighter.rollCost) { I.roll = true; I.mx = Math.cos(b.rollA); I.my = Math.sin(b.rollA); b.dodgeT = 0.8; return; }
  }
  if (f.rollT > 0 || f.exhausted || f.stamina < m.cfg.fighter.rollCost || b.dodgeT > 0) return;
  for (const p of m.projectiles) {
    if (p.kind !== 'arrow' || p.team === f.team || b.seenProj.includes(p.id)) continue;
    const dx = f.x - p.x, dy = f.y - p.y, sp = Math.hypot(p.vx, p.vy), d = Math.hypot(dx, dy);
    if (d > 90 || (dx * p.vx + dy * p.vy) / (sp * d) < 0.96) continue;
    b.seenProj.push(p.id); if (b.seenProj.length > 8) b.seenProj.shift();
    if (rnd(m) > b.sk.dodge * 0.8) continue;
    b.rollA = Math.atan2(p.vy, p.vx) + (Math.PI / 2) * (rnd(m) < 0.5 ? 1 : -1); b.rollAt = m.time + b.sk.react * b.lag * 0.6;   // (it takes a moment)
    return;
  }
}
