// THE TUTORIAL: inside your first match, against gentle bots. One short line at a time under the scores, with an arrow in the world over what it's about; it goes the
// moment you've done it, and what you've already done never shows. Nothing stops the game. Two lines wait for their moment: rolling (somebody swings at you) and healing (you're
// hurt). Settings can start it again. Where you got to is saved with your records (guide: 20 and on, step by step; 99 done; 6 to 9: done, in the guide before this one).

import { piecesOf } from './pieces.js';
import { Records, saveRecords } from './menus.js';
import { play } from './audio.js';
import { cap } from './keys.js';
import { T } from '../shared/map.js';
import { PIECES } from '../shared/data.js';
import { pieceAt, claimOf } from '../shared/build.js';
import { lineClear, walkableTile } from '../shared/physics.js';

const $ = id => document.getElementById(id), K = a => `<kbd>${cap(a)}</kbd>`;
const mine = (m, me, kind) => piecesOf(m).find(b => b.team === me.team && b.kind === kind), mid = (m, b) => ({ x: (b.tx + (PIECES[b.kind].size || 1) / 2) * m.map.tile, y: (b.ty + (PIECES[b.kind].size || 1) / 2) * m.map.tile });
const safe = m => m.cfg.match.safeTime - (m.time - m.liveT), clock = s => Math.floor(s / 60) + ':' + String(Math.max(0, Math.ceil(s)) % 60).padStart(2, '0');
// What the picture shows (render.js): at: where the arrow points, way: a trail of dots from you to it.
export const Guide = { at: null, way: false, foe: 0 };
const G = { i: -1, tick: 0, from: null, near: 0, tree: null, treeT: 0, hint: null, shown: new Set(), key: '', swing: 0, m: null, gap: null };

// The nearest tree you can walk to in a straight line, looked up twice a second. (Not one wedged in among rocks: it once sent people there.) The same one as long as it's
// about as near as any; with none in a straight line, the nearest you can stand beside.
function tree(m, me, now) {
  if (now < G.treeT && G.tree) return G.tree; G.treeT = now + 0.5; const n = m.map.n, S = m.map.tile, cx = Math.floor(me.x / S), cy = Math.floor(me.y / S), L = [];
  for (let y = Math.max(1, cy - 26); y <= Math.min(n - 2, cy + 26); y++) for (let x = Math.max(1, cx - 26); x <= Math.min(n - 2, cx + 26); x++) if (m.map.tiles[y * n + x] === T.TREE) L.push({ i: y * n + x, d: Math.hypot(x - cx, y - cy) - (G.tree && G.tree.i === y * n + x ? 2.5 : 0), tx: x, ty: y });
  L.sort((a, b) => a.d - b.d); const open = t => [[0, 1], [-1, 0], [1, 0], [0, -1]].filter(([a, b]) => walkableTile(m.map, t.tx + a, t.ty + b)), way = t => open(t).some(([a, b]) => lineClear(m.map, me.x, me.y, (t.tx + a + 0.5) * S, (t.ty + b + 0.5) * S, me.team));
  const near = L.slice(0, 60), t = near.find(way) || near.find(t => open(t).length > 1) || L[0]; return (G.tree = t ? { i: t.i, x: (t.tx + 0.5) * S, y: (t.ty + 1) * S, up: 34, say: 'TREE' } : null);
}
// The gap your team leaves for you: three tiles where the wall goes, left of the Hearth if there's room (the build bar covers what's below it, the scores what's above).
function gapIn(m, team) {
  const fo = m.map.forts[team], n = m.map.n;
  for (const [ax, ay] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) { const L = [-1, 0, 1].map(k => [fo.tx + ax * 5 + ay * k, fo.ty + ay * 5 + ax * k]); if (L.every(([x, y]) => walkableTile(m.map, x, y) && !pieceAt(m, x, y) && claimOf(m, team, x, y))) return L.map(([x, y]) => y * n + x); }
  return null;
}
const gapLeft = m => (G.gap || []).map(i => [i % m.map.n, Math.floor(i / m.map.n)]).filter(([x, y]) => !pieceAt(m, x, y));
const theirs = (m, me) => piecesOf(m).filter(b => b.kind === 'hearth' && b.team !== me.team && m.teams[b.team].hearth).map(b => mid(m, b)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] || null;
// Each step: what to do, how far along (val, of goal), where; begin: what happens as it starts (only in a match of your own: local).
const STEPS = [
  { text: t => (t ? 'Your left thumb walks' : `${K('up')} ${K('left')} ${K('down')} ${K('right')} to walk`), goal: 1, val: (m, me) => (G.from && Math.hypot(me.x - G.from.x, me.y - G.from.y) > 40 ? 1 : 0) },
  { text: t => (t ? 'Chop a tree with the red button' : 'Click a tree to chop it'), goal: 40, val: (m, me) => me.wood + me.built * 20, at: tree, way: true },
  { text: () => 'This is your Hearth. Keep it burning', goal: 1, val: () => (G.near > 1.6 ? 1 : 0), at: (m, me) => { const b = mine(m, me, 'hearth'); return b ? { ...mid(m, b), up: 44, say: 'HEARTH' } : null; }, way: true },
  { text: t => (G.gap ? (t ? 'Tap Build and close the gap' : `${K('build')}, then click: close the gap`) : t ? 'Tap Build and wall it in' : `${K('build')}, then <kbd>1</kbd>: wall it in`), goal: 3, val: (m, me) => (G.gap && !gapLeft(m).length ? 3 : me.built), begin: (m, me) => { me.wood = Math.max(me.wood, 60); },
    at: m => { const L = gapLeft(m); if (!L.length) return null; const S = m.map.tile, k = L[L.length >> 1]; return { x: (k[0] + 0.5) * S, y: (k[1] + 1) * S, up: 22, say: 'WALL' }; }, way: true },
  { text: t => (t ? 'Build an Armory' : `${K('build')}, then <kbd>4</kbd>: build an Armory`), goal: 1, val: (m, me) => (mine(m, me, 'armory') ? 1 : 0), begin: (m, me) => { for (const [r, n] of Object.entries(PIECES.armory.cost)) me[r] = Math.max(me[r] || 0, n); } },   // (your team gives what's missing: nobody waits)
  { text: t => (t ? 'Take a weapon at your Armory' : `Take a weapon at your Armory: ${K('use')}`), goal: 1, val: (m, me) => (me.weapons.some(w => w) ? 1 : 0), at: (m, me) => { const b = mine(m, me, 'armory'); return b ? { ...mid(m, b), up: 40, say: 'ARMORY' } : null; }, way: true },
  { text: t => (t ? 'An enemy! Hold the red button' : 'An enemy! Point and click'), goal: 1, val: (m, me) => me.kills, begin: visitor, at: (m, me) => { const g = m.fighters.find(f => f.id === Guide.foe && f.alive); return g ? { x: g.x, y: g.y, up: 30, say: 'ENEMY' } : null; } },
  { text: (t, m) => (safe(m) > 0 ? `Hearths can be hurt in ${clock(safe(m))}. Get ready` : 'Raid their Hearth. Put it out!'), goal: 1, val: (m, me) => m.teams[me.team].hearths || 0, at: (m, me) => (safe(m) > 0 ? null : (p => p && { ...p, up: 44, say: 'RAID' })(theirs(m, me))), way: true },
];
const HINTS = [
  { id: 'roll', text: t => (t ? 'Roll through a hit' : `${K('roll')} rolls through a hit`), when: (m, me) => m.fighters.some(f => f.alive && f.team !== me.team && f.act && f.act.type === 'swing' && Math.hypot(f.x - me.x, f.y - me.y) < 46), done: me => me.rollT > 0, secs: 6 },
  { id: 'heal', text: t => (t ? 'Hurt? Tap Heal' : `Hurt? ${K('heal')} heals`), when: (m, me) => me.hp < me.maxHp * 0.6, begin: (m, me) => { if (!me.items.herb && !me.items.elixir) me.items.herb = 1; }, done: me => !!me.act && me.act.type === 'use' || me.hp > me.maxHp * 0.85, secs: 9 },
];
const LAST = 99, now20 = g => (g >= 20 && g < 20 + STEPS.length + 1 ? g - 20 : 0);
export const guideOn = () => { const g = Records.guide || 0; return g < 6 || (g >= 20 && g < LAST); };
export function resetGuide() { Records.guide = 0; saveRecords(); }
// A whole first match played: no second one like it once you've had a weapon in hand (the raid is your team's to win, and the next match is with other people).
export function guideOver(local) { if (local && guideOn() && now20(Records.guide || 0) >= 6) { Records.guide = LAST; saveRecords(); } }
// What the bots go by meanwhile (bots.js, m.lesson): enemies leave you alone until the line about an enemy, your team leaves you a gap in the wall and the Armory. For so long at most.
const CALM = 270, WALL_WAITS = 200, ARMORY_WAITS = 75;
function teach(m, me, i) {
  const t = m.time - m.liveT; if (!m.lesson) { G.gap = i <= 3 ? gapIn(m, me.team) : null; m.lesson = { id: me.id, team: me.team, calm: false, gap: null, armory: false }; }
  const L = m.lesson; L.calm = i < 6 && t < CALM; L.gap = i <= 3 && t < WALL_WAITS ? G.gap : null; L.armory = i <= 4 && t < ARMORY_WAITS; L.help = me.hp < me.maxHp * 0.45;
}
// Your enemy is gone and it wasn't you (a tower, a passer-by): another one comes. After the third, on to the next line.
function again(m, me, now) {
  if (G.i !== 6 || G.tick || !me.alive || Guide.foe && m.fighters.some(f => f.id === Guide.foe && f.alive)) { G.foeT = 0; return false; }
  if (!G.foeT) { G.foeT = now + 4; return false; } if (now < G.foeT) return false;
  G.foeT = 0; if (++G.foes > 2) return true; visitor(m, me); return false;
}

// Somebody weak walks up to you: an enemy with little health, slow and with only their fists, who swings now and then.
function visitor(m, me) {
  const g = m.fighters.find(f => f.team !== me.team && f.ctrl === 'bot' && f.bot); if (!g) return; const S = m.map.tile;
  for (const d of [130, 100, 70, 45]) for (let k = 0; k < 16; k++) { const a = Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8, x = me.x + Math.cos(a) * d, y = me.y + Math.sin(a) * d; if (x < S * 2 || y < S * 2 || x > m.map.w - S * 2 || y > m.map.h - S * 2 || !lineClear(m.map, me.x, me.y, x, y, -1)) continue;
    Object.assign(g, { x, y, px: x, py: y, alive: true, respawnT: 0, hp: 45, armor: 0, weapons: [null, null], slot: 0, act: null, cd: 0, shieldT: 0, ctrl: 'visitor' }); Guide.foe = g.id; G.swing = m.time + 1.2; return; }
}
export function guideInputs(m, me) {
  const g = Guide.foe && m.fighters.find(f => f.id === Guide.foe); if (!g) return null; if (!g.alive || !me.alive) { if (!g.alive) { g.ctrl = 'bot'; Guide.foe = 0; } return null; }
  const dx = me.x - g.x, dy = me.y - g.y, d = Math.hypot(dx, dy) || 1, aim = Math.atan2(dy, dx), go = d > 17 ? 0.75 : 0; let atk = false; if (d < 24 && m.time > G.swing) { G.swing = m.time + 1.7; atk = true; }
  return { [g.id]: { mx: dx / d * go, my: dy / d * go, aim, atk } };
}

const put = (el, cls, html) => { const key = cls + html; if (G.key === key) return; G.key = key; el.className = cls; el.innerHTML = html; };
export function updateGuide(m, me, touch, now, local) {
  const el = $('guide'), off = () => { if (!el.hidden) el.hidden = true; Guide.at = null; };
  if (G.m !== m) { Object.assign(G, { m, i: -1, tick: 0, from: null, hint: null, key: '', near: 0, gap: null, tree: null, foeT: 0, foes: 0 }); G.shown.clear(); Guide.foe = 0; Guide.at = null; }
  if (!me || m.phase !== 'live' || !guideOn()) return off();
  const i = now20(Records.guide || 0), dt = Math.min(0.1, now - (G.now ?? now)); G.now = now; if (local) teach(m, me, i); if (!me.alive || me.mech) return off();
  if (i >= STEPS.length) {                           // all done: what it's about, once
    if (G.i !== i) { G.i = i; G.tick = now; } el.hidden = false; Guide.at = null; put(el, 'done', '<b>25 points! First to 100 wins</b>'); if (now - G.tick > 6) { Records.guide = LAST; saveRecords(); off(); } return;
  }
  // a line for this moment only
  if (G.hint) { const h = G.hint; el.hidden = false; put(el, h.ok ? 'tick' : '', `<b>${h.of.text(touch)}</b>`); if (!h.ok && h.of.done(me)) { h.ok = now; play('favor', 0.7); } if (h.ok ? now - h.ok > 0.9 : now - h.at > h.of.secs) G.hint = null; return; }
  if (i > 3) for (const h of HINTS) if (!G.shown.has(h.id) && h.when(m, me)) { G.shown.add(h.id); if (h.begin && local) h.begin(m, me); G.hint = { of: h, at: now, ok: 0 }; return; }
  const S = STEPS[i], next = () => { Records.guide = 20 + i + 1; saveRecords(); };
  if (G.i !== i) { G.i = i; G.tick = 0; G.near = 0; G.from = { x: me.x, y: me.y }; if (S.val(m, me) >= S.goal) { G.i = -1; next(); return; } if (S.begin && local) S.begin(m, me); }   // (done already: it never shows)
  Guide.at = G.tick || !S.at ? null : S.at(m, me, now); Guide.way = !!S.way;
  if (i === 2 && Guide.at && Math.hypot(Guide.at.x - me.x, Guide.at.y - me.y) < 74) G.near += dt;
  if (local && again(m, me, now)) { next(); return; }
  const v = Math.min(S.goal, S.val(m, me)); el.hidden = false;
  put(el, G.tick ? 'tick' : '', `<b>${S.text(touch, m)}</b>` + (S.goal > 1 ? `<i style="--p:${Math.round((v / S.goal) * 100)}%"></i>` : ''));
  if (v >= S.goal) { if (!G.tick) { G.tick = now; play('favor', 0.8); } else if (now - G.tick > 1) next(); }
}
