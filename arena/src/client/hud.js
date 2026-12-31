// THE HUD: the scoreboard and clock, health, armor and stamina, weapons, heals, coins, wood and stone, the build bar,
// the card while you're down (who got you, the countdown, your pick for when you're back), the minimap, the kill feed, banners and the "use" prompt.
// It only touches the page when a value actually changes.

import { piecesOf } from './pieces.js';
import { WEAPONS, RARITY, ITEMS, TEAMS, PIECES, BUILD_MENU, BUILDINGS, SPELLS, OLD_FOR } from '../shared/data.js';
import { weaponOf, spellOf } from '../shared/combat.js';
import { useTarget, shipCost, ownDrop, timeLeft, noBetter } from '../shared/match.js';
import { buildCheck, countOf, sizeOf, pieceAt } from '../shared/build.js';
import { ITCH } from './itch.js';
import { cap } from './keys.js';
const armory = (m, team) => piecesOf(m).find(b => b.team === team && b.kind === 'armory');
import { iconURL, palisadeSprite, wallSprite, doorSprite, buildingSprite, removeIcon, pixelsOf, flameURL, embersURL, heartURL, weaponURL, ARMS_LIST, ICON } from './art.js';

const $ = id => document.getElementById(id);
// The HUD's size: as designed on a phone held sideways, a step bigger on a laptop or Chromebook and more on a big
// monitor (1.2 at 1280x720, 1.28 at 1366x768, at most 1.6), so its text reads the same at arm's length.
let screenW = 0;                                         // (kept: asking the browser for it lays the page out again, and it's wanted every frame)
export function sizeHud() {
  screenW = innerWidth;
  const z = innerHeight <= 500 ? 1 : Math.max(0.8, Math.min(4, innerHeight / 600, innerWidth / 1000));
  for (const id of ['hud', 'pause', 'results']) { const el = $(id); if (el) { el.style.zoom = z; el.style.setProperty('--z', z); } }
  // the weapons' pictures: always a whole number of screen pixels to each of theirs, so they stay sharp (art.js, weaponURL): in your hand, the other one, the Armory's choice, the attack button
  // (--w…: with a mouse; --t…: on a touch screen, where the HUD isn't zoomed: style.css picks, for the game only learns which it is at the first touch)
  { const root = document.documentElement.style, d = devicePixelRatio || 1, w = (n, want, zoom) => root.setProperty(n, ICON * Math.max(1, Math.round((want * zoom * d) / ICON)) / (zoom * d) + 'px'); w('--w1', 66, z); w('--w2', 40, z); w('--w3', 46, z); w('--w5', 19, z); w('--t1', 42, 1); w('--t2', 28, 1); w('--t3', 20, 1); w('--w4', 38, 1); w('--t5', 16, 1); }
  // the lobby and what lies over it: laid out for 1067 by 600, drawn bigger the bigger the screen (a phone: as it is)
  { const lz = innerHeight <= 500 ? 1 : Math.max(0.8, Math.min(4, innerHeight / 600, innerWidth / 1000)), root = document.documentElement, dots = devicePixelRatio || 1; const edge = (n, k) => root.style.setProperty(n, Math.max(1, Math.round(k * lz * dots)) / (lz * dots) + 'px'); edge('--ow', 1.6); edge('--ow1', 0.9);   // (how thick the dark edge round words is, in whole screen pixels; --ow1: round small ones)
    for (const el of [document.querySelector('.lobby'), $('spots'), $('mmBox'), $('lobbyMsg'), $('partyChat'), $('inviteBox')]) if (el) { el.style.zoom = lz; el.style.setProperty('--z', lz); } $('menu').style.setProperty('--z', lz); }
  for (const id of ['account', 'setBox']) { const el = $(id), az = innerHeight <= 500 ? 1 : Math.max(0.8, Math.min(4, innerHeight / (id === 'account' ? 680 : 600), innerWidth / 1000)); if (el) { el.firstElementChild.style.zoom = az; el.style.setProperty('--z', az); } }
  return z;
}
// (what the HUD is really drawn at: on touch screens it stays 1, so it lines up with the thumb buttons, which aren't zoomed)
const hudZoom = () => parseFloat(getComputedStyle($('hud')).zoom) || 1;
const cache = {};
const set = (id, prop, v) => { const k = id + prop; if (cache[k] !== v) { cache[k] = v; const el = $(id); if (prop === 'text') el.textContent = v; else if (prop === 'html') el.innerHTML = v; else if (prop === 'hidden') el.hidden = v; else el.style[prop] = v; } };
const cls = (id, c, on) => { const k = id + '.' + c; if (cache[k] !== on) { cache[k] = on; $(id).classList.toggle(c, on); } };
export const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const weaponsIn = m => BUILDINGS.armory.weapons.filter(w => !(m.noNew && OLD_FOR[w]));   // (someone here has an older page: no mace, no scythe)
export const weaponName = w => (w.r ? RARITY[w.r].name + ' ' : '') + WEAPONS[w.w].name;
export const itemName = it => it.k === 'spell' ? (SPELLS[it.s] || { name: 'Spell scroll' }).name : it.k === 'weapon' ? weaponName(it) : it.k === 'coins' ? `${it.n} coins` : (it.k === 'herb' || it.k === 'elixir' || it.k === 'fire') ? `${ITEMS[it.k].name}${it.n > 1 ? ' x' + it.n : ''}` : ITEMS[it.k].name;

// Little pictures of each piece for the build bar, in your team's colour.
const PIECE_URL = {};
// What a piece costs, a resource icon per part; red where you don't have enough.
// Is the build preview on one of your own pieces (that the piece in hand doesn't go onto)?
const I_OWN = (m, me, g) => { const p = pieceAt(m, g.tx, g.ty); return !!(p && p.team === me.team && p.kind !== 'hearth'); };
const SHORT = { wall: 'Wall', stone: 'Stone', door: 'Door', armory: 'Armory', mill: 'Mill', quarry: 'Quarry', tower: 'Tower', outpost: 'Outpost', turret: 'Turret', mech: 'Golem', mortar: 'Mortar' };   // names that fit a phone's build grid
const keyOf = i => (i < 9 ? i + 1 : i === 9 ? 0 : '-');   // the key for a card: 1 to 9, 0, and - for the eleventh
const costHTML = (cost, me) => Object.entries(cost).map(([r, n]) => `<i class="${(me[r] || 0) < n ? 'no' : ''}"><img src="${iconURL(r)}" alt="${r}">${n}</i>`).join('') || 'done';
export function pieceURL(kind, team) {
  const key = kind + team;
  if (PIECE_URL[key]) return PIECE_URL[key];
  const tm = TEAMS[team], col = tm.color;
  const s = kind === 'remove' ? removeIcon() : kind === 'wall' ? palisadeSprite(1, col) : kind === 'door' ? doorSprite(false, col)
    : PIECES[kind].size ? buildingSprite(kind, col, tm.shade, tm.light) : wallSprite(0, 1, col);
  // crop the empty space round the picture, so small pieces (a wall, a door) fill their card like big ones
  const W = s.c.width, H = s.c.height, px = pixelsOf(s.c);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
  // six times as big, sharp: every card shows its picture in the same box (style.css), so the browser only ever shrinks
  // it, and a wall fills its card like an armory does (it used to be half as big)
  const c = document.createElement('canvas'), k = 6, w = x1 - x0 + 1, h = y1 - y0 + 1; c.width = w * k; c.height = h * k;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(s.c, x0, y0, w, h, 0, 0, w * k, h * k);
  return (PIECE_URL[key] = c.toDataURL());
}

// Buttons in a box that a thumb presses mid-match. A phone's 'click' comes only when the finger lifts, not at all if it slid
// a little, and never for a second finger (your other thumb on the stick): so touches are read as they are. now: on the
// way down (picking a piece); else when it lifts still on the button (what spends or takes something).
function presses(box, sel, fn, now) {
  let from = null, last = -1e9;
  const at = e => { const el = document.elementFromPoint(e.clientX, e.clientY), b = el && el.closest(sel); return b && box.contains(b) ? b : null; };
  box.onpointerdown = e => { if (e.pointerType === 'mouse') return; const b = e.target.closest(sel); from = b ? { id: e.pointerId, k: JSON.stringify(b.dataset) } : null; last = performance.now(); if (b && now) fn(b); };
  box.onpointerup = e => {
    if (e.pointerType === 'mouse') return; last = performance.now();
    if (now || !from || from.id !== e.pointerId) return;
    const b = at(e); if (b && JSON.stringify(b.dataset) === from.k) fn(b);   // (the same button, though it may have been drawn anew under the finger)
    from = null;
  };
  box.onclick = e => { const b = e.target.closest(sel); if (b && performance.now() - last > 700) fn(b); };   // a mouse, or the keyboard
}

export function initHud(m, me, onPiece, onSpawn, onPick, onAct, onTake) {
  presses($('armoryPick'), 'button', b => onTake(b.dataset.w));
  presses($('pmActs'), 'button', b => { if (!b.classList.contains('no')) onAct(b.dataset.k, +b.dataset.tx, +b.dataset.ty); });
  presses($('spawnPick'), 'button', b => onSpawn(+b.dataset.id));
  presses($('weaponPick'), 'button', b => onPick(b.dataset.w));
  for (const img of document.querySelectorAll('img[data-icon]')) img.src = iconURL(img.dataset.icon);
  for (const k of Object.keys(cache)) delete cache[k];
  $('feed').textContent = ''; $('toasts').textContent = ''; $('banner').hidden = true;
  $('teams').innerHTML = m.teams.map(t => `<div class="tm${t.id === me.team ? ' you' : ''}" id="tm${t.id}" style="--c:${t.color};--fl:${flameURL(TEAMS[t.id].shade, TEAMS[t.id].color, TEAMS[t.id].light)}"><i></i><b>0</b></div>`).join('');
  const R = document.documentElement.style; R.setProperty('--embers', embersURL()); R.setProperty('--heart', heartURL());
  $('buildPieces').innerHTML = BUILD_MENU.map((k, i) => {
    const P = PIECES[k];
    return `<button type="button" class="bp" data-k="${k}" title="${esc(P.name)}"><kbd>${keyOf(i)}</kbd><span class="pic"><img src="${pieceURL(k, me.team)}" alt=""></span><span class="txt"><b>${esc(P.name)}</b><span class="nm">${esc(SHORT[k] || P.name)}</span><em>${costHTML(P.cost, me)}</em></span></button>`;
  }).join('');
  presses($('buildPieces'), '.bp', b => onPiece(b.dataset.k), true);
}

// Your mats sit beside the pause buttons when they fit, and drop to a row under them when they'd reach the scores
// (a narrow screen, a big pile of coins). Checked a few times a second: a forced layout, but a small one.
let matsT = 0, matsFor = '';
function fitMats(key) {
  if (!document.body.classList.contains('touch')) { document.body.classList.remove('mats-low'); return; }   // (a computer has them at the bottom right)
  const now = performance.now();
  if (now - matsT < (key === matsFor ? 3000 : 250)) return;   // (only when a number or the screen changed; and now and then, in case)
  matsT = now; matsFor = key;
  const B = document.body, had = B.classList.contains('mats-low');
  if (had) B.classList.remove('mats-low');
  const a = $('hLeft').getBoundingClientRect(), b = $('score').getBoundingClientRect();
  const low = a.right > b.left - 10 || a.width > b.left;
  B.classList.toggle('mats-low', low);
}

export function updateHud(m, me, o) {
  // scoreboard
  const lead = Math.max(...m.teams.map(t => t.score));
  for (const t of m.teams) {
    const el = $('tm' + t.id);
    const k = 'tm' + t.id + ':' + t.score + (t.hearth ? '' : '*') + (t.score === lead && lead > 0 ? 'L' : '');
    if (cache['tm' + t.id] !== k) { cache['tm' + t.id] = k; el.querySelector('b').textContent = t.score; el.classList.toggle('lead', t.score === lead && lead > 0); el.classList.toggle('out', !t.hearth); for (const [c, at] of [['warm', 0.5], ['hot', 0.75], ['burning', 0.9]]) el.classList.toggle(c, t.score >= at * m.cfg.match.killsToWin); el.title = t.name + (t.hearth ? '' : ' (Hearth out)'); }
  }
  const safeLeft = m.phase === 'live' ? m.cfg.match.safeTime - (m.time - m.liveT) : m.phase === 'countdown' ? m.cfg.match.safeTime : 0;
  const left = timeLeft(m), line = m.phase === 'over' ? '' : safeLeft > 0 ? 'Hearths are safe · ' + fmtTime(safeLeft) : left < 120 ? fmtTime(left) + ' left' : '';   // (a clock only when time matters)
  set('target', 'text', line); set('target', 'hidden', !line);
  set('hCoins', 'text', String(me.coins)); set('hWood', 'text', String(me.wood)); set('hStone', 'text', String(me.stone));
  fitMats(me.coins + '|' + me.wood + '|' + me.stone + '|' + lead + '|' + screenW);

  // health, armor, stamina
  const ME = me.mech, hp = Math.max(0, ME ? ME.hp : me.hp), hpMax = ME ? ME.max : me.maxHp, ar = ME ? 0 : me.armor;   // (driving the Golem: its health, which is also how long its fire lasts)
  set('hpFill', 'width', Math.round((hp / hpMax) * 400) / 4 + '%'); set('hpGhost', 'width', Math.round((hp / hpMax) * 400) / 4 + '%');
  cls('hud', 'mech', !!ME); cls('touch', 'mech', !!ME);
  set('hpText', 'text', me.alive ? String(Math.ceil(hp)) : '');
  set('armorFill', 'width', Math.min(100, ar) + '%'); set('armorText', 'text', ar > 0 ? String(Math.ceil(ar)) : '');
  set('stamFill', 'transform', `scaleX(${Math.round((me.stamina / me.maxStamina) * 400) / 400})`);   // (it moves nearly every frame: stretched, not resized, so the page isn't laid out again)
  cls('stamBar', 'tired', me.exhausted);
  cls('hpFill', 'low', false); $('hpFill').parentElement.classList.toggle('low', hp < 30 && me.alive);
  // weapons
  set('slot1', 'hidden', !me.weapons[1] && me.slot !== 1); set('slot0', 'hidden', !me.weapons[0] && !!me.weapons[1] && me.slot !== 0);   // (nothing in it: nothing to show)
  for (let i = 0; i < 2; i++) {
    const w = me.weapons[i], id = 'slot' + i, el = $(id);
    const key = w ? w.w + w.r : 'none';
    if (cache[id + 'w'] !== key) {
      cache[id + 'w'] = key;
      el.querySelector('img').src = weaponURL(w ? w.w : 'fists');
      el.querySelector('span').textContent = w ? WEAPONS[w.w].name : 'Fists';   // (just the weapon: its colour says how rare; the full name fits nowhere small)
      el.title = w ? weaponName(w) : 'Fists';
      el.className = 'slot' + (w ? ' r' + w.r : ' empty');
      cache[id + '.on'] = undefined;
    }
    cls(id, 'on', me.slot === i);
  }
  set('itHerb', 'html', `<img class="ic" src="${iconURL('herb')}" alt="Herbs"><b>${me.items.herb}</b><kbd>${cap('heal')}</kbd>`);
  set('itElixir', 'html', `<img class="ic" src="${iconURL('elixir')}" alt="Elixir"><b>${me.items.elixir}</b>${me.items.herb ? '' : `<kbd>${cap('heal')}</kbd>`}`);
  set('itHerb', 'hidden', !me.items.herb); set('itElixir', 'hidden', !me.items.elixir);
  set('itFire', 'html', `<img class="ic" src="${iconURL('fire')}" alt="Firebomb"><b>${me.items.fire}</b><kbd>${cap('fire')}</kbd>`);
  set('itFire', 'hidden', !me.items.fire); set('tFire', 'hidden', !me.items.fire || !me.alive);
  // phones: what you carry shows on its button (no row of items there)
  if (o.touch) {
    const hh = me.items.herb, he = me.items.elixir;
    const ic = (k, label) => `<img class="bi${ARMS_LIST.includes(k) ? ' wp' : ''}" src="${ARMS_LIST.includes(k) ? weaponURL(k) : iconURL(k)}" alt=""><small>${label}</small>`, other = me.weapons[me.slot ^ 1];
    set('tRoll', 'html', ic('roll', 'Roll')); cls('tRoll', 'off', me.exhausted || me.stamina <= 0);
    set('tSwap', 'html', ic(other ? other.w : 'fists', 'Swap'));   // what you'd swap to
    set('tBuild', 'html', o.building ? 'Done' : ic('build', 'Build'));
    set('tHeal', 'html', `Heal<small>${hh ? `<img src="${iconURL('herb')}" alt="">${hh}` : ''}${he ? `<img src="${iconURL('elixir')}" alt="">${he}` : ''}</small>`);
    cls('tHeal', 'off', !hh && !he);
    set('tFire', 'html', ic('fire', '×' + me.items.fire));
  }
  // the spell scroll you carry (one at a time): R, or the Spell button. At a mortar: its own trigger (click, or the big button), with the seconds until it's loaded.
  const gun = me.alive && me.act && me.act.type === 'man' ? me.act : null; cls('hud', 'gun', !!gun); cls('touch', 'gun', !!gun);
  const sp = gun ? 'gun' : spellOf(me), S = gun ? { short: 'Mortar' } : sp && SPELLS[sp], wait = gun ? Math.max(0, Math.ceil(gun.ready - m.time)) : ME ? Math.max(0, Math.ceil(ME.boltT - m.time)) : 0, pic = gun ? 'mortar' : 'spell_' + sp;
  set('itSpell', 'html', S ? `<img class="ic" src="${iconURL(pic)}" alt="${S.short}">${wait ? `<b>${wait}</b>` : ''}<kbd>${gun ? 'Click' : cap('cast')}</kbd>` : '');
  set('itSpell', 'hidden', !S); set('tSpell', 'hidden', !S || !me.alive);
  if (S) set('tSpell', 'html', `<img class="bi" src="${iconURL(pic)}" alt=""><small>${wait || (gun ? 'Drag to aim' : S.short)}</small>`);
  cls('tSpell', 'off', wait > 0);
  const cost = shipCost(m), can = m.cfg.shipment.on && me.coins >= cost && !ownDrop(m, me) && m.phase === 'live';
  set('shipCost', 'text', String(cost)); set('tShipCost', 'text', String(cost));
  set('itShip', 'hidden', !can); cls('tShip', 'off', !can);

  // the build bar
  set('buildBar', 'hidden', !o.building || !me.alive);
  if (o.building) {
    const costs = {};
    for (const el of $('buildPieces').children) {
      const k = el.dataset.k, P = PIECES[k], a = k === 'armory' ? armory(m, me.team) : null, up = a ? BUILDINGS.armory.levels[a.level || 1] : null;
      const cost = costs[k] = up ? up.cost : P ? P.cost : {}, short = Object.entries(cost).some(([r, n]) => (me[r] || 0) < n);
      const off = k === 'mortar' && !!m.noMortar, full = off || (a ? !up : !!(P && P.max) && countOf(m, me.team, k) >= P.max);
      const lacks = Object.entries(cost).map(([r, n]) => ((me[r] || 0) < n ? 1 : 0)).join('');
      const key = k + (o.piece === k) + lacks + full + (a ? a.level : 0);
      if (cache['bp' + k] !== key) {
        cache['bp' + k] = key; el.classList.toggle('on', o.piece === k); el.classList.toggle('full', full); el.classList.toggle('short', short && !full);
        el.querySelector('em').innerHTML = full ? (off ? 'not now' : a ? 'max level' : 'all built') : costHTML(cost, me);
        if (k === 'armory') el.querySelector('b').textContent = el.querySelector('.nm').textContent = a ? (up ? `Armory ${(a.level || 1) + 1}` : 'Armory max') : 'Armory';
      }
    }
    const P = PIECES[o.piece], g = o.ghost;
    const why = g ? (g.ok ? (g.upgrade ? (g.kind === 'armory' ? `Upgrade the armory: ${RARITY[BUILDINGS.armory.levels[g.level - 1].r].name.toLowerCase()} weapons for everyone` : 'Upgrade this wall to stone') : g.locked ? (o.touch ? `Locked on: tap Place to build${sizeOf(o.piece) > 1 ? '' : ' (hold to keep going)'}, or tap the ground to aim` : `Locked on: press ${keyOf(BUILD_MENU.indexOf(o.piece))} to build here${sizeOf(o.piece) > 1 ? '' : ', again for the next'}`)
      : o.piece === 'remove' ? 'Take it down: you get half back' : P && P.blurb ? P.blurb
      : o.touch ? 'Tap the ground to aim, tap again to build. Hold Place and walk for a line' : 'Click to place. Hold and drag to build a line') : g.why) : '';
    const why2 = g && g.kind === 'select' ? 'One of yours: right-click it to upgrade or remove it' : why;
    set('buildWhy', 'text', why2); cls('buildWhy', 'bad', !!(o.ghost && !o.ghost.ok && o.ghost.kind !== 'select'));
    // phones: one short line over your health: the piece in hand, what it costs, and what Place will do
    if (o.touch) {
      const name = k => (k === 'armory' && $('buildPieces').querySelector('[data-k=armory] b')?.textContent) || (PIECES[k] ? PIECES[k].name : '');
      const bad = g && !g.ok && g.kind !== 'select';
      const yoursHere = g && !g.ok && g.kind !== 'select' && I_OWN(m, me, g);
      const tip = !g ? '' : yoursHere ? 'Yours already: hold it to upgrade or remove' : g.kind === 'select' ? 'Yours: hold it to upgrade or remove'
        : bad ? g.why : g.line ? `Let go to build ${g.count}` : o.piece === 'mech' ? 'Place calls it up here. Then drive it!' : sizeOf(o.piece) > 1 ? 'Tap the ground to build' : 'Tap the ground to build · drag for a line';
      const cost = costs[o.piece] && Object.keys(costs[o.piece]).length ? costHTML(costs[o.piece], me) : '';
      set('buildTip', 'html', `<b>${esc(name(o.piece))}</b><em>${cost}</em><span class="${bad ? 'bad' : ''}">${esc(tip)}</span>`);
    }
  }
  const inHand = weaponOf(me);
  set('tAtkLabel', 'html', o.building ? 'Place' : `<img src="${weaponURL(inHand ? inHand.w : 'fists')}" alt="">`);   // what a tap swings
  const hint = m.phase === 'live' && me.alive && !ME && !o.building && me.built === 0 && m.time - m.liveT < m.cfg.match.safeTime;   // nudge: go build
  cls('itBuild', 'hint', hint); cls('tBuild', 'hint', hint);
  const hurt = me.alive && !ME && me.hp < me.maxHp * 0.45 && !(me.act && me.act.type === 'use'); cls('itHerb', 'hint', hurt); cls('itElixir', 'hint', hurt && !me.items.herb); cls('tHeal', 'hint', hurt && !!(me.items.herb || me.items.elixir));      // (badly hurt with a heal on you: its key glows)
  cls('hud', 'down', !me.alive);

  // coming back after a fall
  const dead = !me.alive && m.phase === 'live';
  set('respawn', 'hidden', !dead); cls('hud', 'down', dead);
  if (dead) {
    // The card, kept short: who got you and with what, and when you're back.
    const tm = m.teams[me.team], d = o.death || {}, k = d.by ? m.fighters.find(f => f.id === d.by) : null;
    const how = !k ? (d.w === 'crate' ? 'Flattened by a shipment' : d.w === 'fire' ? 'Burned' : 'You fell')
      : `Taken down by <b style="color:${TEAMS[k.team].light}">${esc(k.name)}</b>${d.w && WEAPONS[d.w] ? ` <img class="ic wp" src="${weaponURL(d.w)}" alt="with ${WEAPONS[d.w].name.toLowerCase()}">` : d.w === 'fire' ? ' with fire' : d.w === 'mortar' ? ' with a mortar' : d.w === 'fireball' ? ' with a Fireball' : d.w === 'blink' ? ', blinking in' : ''}`;
    const lost = d.coins ? ` <i class="spill">-${d.coins} <img class="ic" src="${iconURL('coins')}" alt="coins"></i>` : '';   // (all that spills: the rest of what you had just breaks)
    set('respawnText', 'html', `<em class="how">${how}${lost}</em><span class="back">Back in ${Math.max(1, Math.ceil(me.respawnT))}</span>${tm.hearth || o.spawn ? '' : '<small>at the camp: your Hearth is out</small>'}`);
    // what the armory gives you when you're back (and when you take one there)
    const a = armory(m, me.team), wkey = a ? (a.level || 1) + o.pick : '';
    if (cache.weaponPick !== wkey) {
      cache.weaponPick = wkey;
      const r = a ? BUILDINGS.armory.levels[(a.level || 1) - 1].r : 0;
      $('weaponPick').innerHTML = a ? weaponsIn(m).map((w, i) => `<button type="button" data-w="${w}" class="${o.pick === w ? 'on' : ''}"><kbd>${i + 1}</kbd><img src="${weaponURL(w)}" alt=""><span>${WEAPONS[w].name}</span></button>`).join('') : '';
    }
    // where to come back: the Hearth or one of your outposts
    const outs = piecesOf(m).filter(b => b.team === me.team && b.kind === 'outpost'), fo = m.map.forts[me.team];
    const dir = b => { const a = Math.atan2(b.ty - fo.ty, b.tx - fo.tx), k = Math.round(a / (Math.PI / 4) + 8) % 8; return ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][k]; };
    const key = outs.map(b => b.id).join(',') + ':' + (o.spawn || 0);
    if (cache.spawnPick !== key) {
      cache.spawnPick = key;
      $('spawnPick').innerHTML = outs.length ? [`<button type="button" data-id="0" class="${o.spawn ? '' : 'on'}">${tm.hearth ? 'Hearth' : 'Camp'}</button>`]
        .concat(outs.map(b => `<button type="button" data-id="${b.id}" class="${o.spawn === b.id ? 'on' : ''}">Outpost, ${dir(b)}</button>`)).join('') : '';
    }
  }

  // what "use" would do
  let p = '', useLabel = '', upLabel = '', atArmory = null;
  if (me.alive && m.phase === 'live' && !o.building) {
    const t = useTarget(m, me), key = o.touch ? '' : `<kbd>${cap('use')}</kbd> `;
    if (gun) { p = `${key}Get off · <span class="dim">${wait ? `loading ${wait}` : 'click to fire'}</span>`; useLabel = 'Leave'; }
    else if (me.act && me.act.type === 'open') { p = `${key}<span class="dim">Opening…</span>`; useLabel = 'Open'; }
    else if (t && t.kind === 'loot') {
      const w = t.o.item, old = me.weapons[me.slot];
      p = `${key}Take <span class="r${w.r}">${esc(weaponName(w))}</span>` + (old ? ` <span class="dim">(drops ${esc(weaponName(old))})</span>` : '');
      useLabel = 'Take';
    } else if (t && t.kind === 'golem') {
      const by = m.fighters.find(g => g.id === t.o.by);
      if (t.wait) p = `<span class="dim">${esc(by ? by.name : 'A teammate')}’s Golem: anyone’s in ${Math.ceil(t.wait)} s</span>`;
      else { p = `${key}Drive the Golem!`; useLabel = 'Drive the Golem!'; }
    } else if (t && t.kind === 'mortar') { p = t.busy ? '<span class="dim">Someone’s at this mortar</span>' : `${key}Use the mortar`; useLabel = t.busy ? '' : 'Mortar'; }
    else if (t && t.kind === 'chest') { p = `${key}Open ${t.o.kind === 'big' ? 'golden chest' : 'chest'}`; useLabel = 'Open'; }
    else if (t && t.kind === 'armory') {
      const lv = t.o.level || 1, L = BUILDINGS.armory.levels[lv], cost = L ? Object.entries(L.cost).map(([r, n]) => `${n} ${r}`).join(' + ') : '';
      const can = L && Object.entries(L.cost).every(([r, n]) => (me[r] || 0) >= n);
      p = `${o.touch ? 'Tap a weapon to take it' : noBetter(me, t.item) ? 'Pick a weapon' : `Pick a weapon, or ${key.trim() ? key : ''}take a ${weaponName(t.item).toLowerCase()}`}` + (L ? ` <span class="${can ? '' : 'dim'}">· ${o.touch ? '' : '<kbd>U</kbd> '}Upgrade to level ${lv + 1}: ${cost}</span>` : ' · <span class="dim">armory at its best</span>');
      atArmory = t;
      useLabel = 'Take'; upLabel = L ? (can ? 'Upgrade' : '') : '';
    }
    else if (t && t.kind === 'drop') { p = t.busy ? '<span class="dim">Someone is opening this. Hit them to stop it!</span>' : `${o.touch ? 'Hold' : `Hold <kbd>${cap('use')}</kbd>`} to open the shipment (3 s)`; useLabel = t.busy ? '' : 'Hold'; }
  }
  set('prompt', 'html', p); set('prompt', 'hidden', !p);
  set('tUse', 'text', useLabel); set('tUse', 'hidden', !useLabel); cls('tUse', 'long', useLabel.length > 7);
  set('tUp', 'hidden', !upLabel);
  // at your armory: every weapon it makes, to take (or swap to) right there
  set('armoryPick', 'hidden', !atArmory);
  if (atArmory) {
    const r = atArmory.item.r, held = me.weapons.map(w => (w ? w.w + w.r : '')).join(','), key = r + ':' + o.pick + ':' + held;
    if (cache.armoryPick !== key) {
      cache.armoryPick = key;
      $('armoryPick').innerHTML = weaponsIn(m).map(w => {
        const has = me.weapons.some(x => x && x.w === w && x.r >= r);
        return `<button type="button" data-w="${w}" class="${o.pick === w ? 'on' : ''}${has ? ' has' : ''}" style="--r:${RARITY[r].color}"><img src="${weaponURL(w)}" alt=""><span>${WEAPONS[w].name}</span></button>`;
      }).join('');
    }
  }
}
export { buildCheck };
// ---- the panel over one of your pieces, tapped in build mode: what it is, and Upgrade / Remove ----
export function updatePieceMenu(m, me, sel, pos) {
  const b = sel && me.alive ? m.builds[sel.ty * m.map.n + sel.tx] : null;
  set('pieceMenu', 'hidden', !b);
  if (!b) return;
  const el = $('pieceMenu');
  const z = hudZoom();                                // (the HUD is scaled up on big screens: screen pixels to HUD pixels)
  el.style.left = Math.round(pos.x / z) + 'px'; el.style.top = Math.round(pos.y / z) + 'px'; el.classList.toggle('below', !!pos.below);
  const P = PIECES[b.kind], lv = b.level || 1, A = BUILDINGS.armory;
  const fmt = c => Object.entries(c).map(([r, n]) => `${n} ${r}`).join(' + ');
  const afford = c => Object.entries(c).every(([r, n]) => (me[r] || 0) >= n);
  const acts = [];
  if (b.kind === 'wall') acts.push({ k: 'stone', label: 'Make it stone', cost: PIECES.stone.cost });
  if (b.kind === 'armory' && A.levels[lv]) acts.push({ k: 'armory', label: `Upgrade to level ${lv + 1}`, cost: A.levels[lv].cost });
  const back = Object.entries(P.cost || {}).map(([r, n]) => `+${Math.floor(n * 0.5 * (b.hp / b.maxHp))} ${r}`).join(' ');
  acts.push({ k: 'remove', label: 'Remove', note: back });
  const info = b.kind === 'armory' ? `Level ${lv}: ${RARITY[A.levels[lv - 1].r].name.toLowerCase()} weapons for your team` : P.blurb || `${Math.ceil(b.hp)} / ${b.maxHp} health`;
  const key = b.id + ':' + lv + ':' + Math.ceil(b.hp) + ':' + acts.map(a => a.cost ? afford(a.cost) : 1).join('');
  if (cache.pieceMenu === key) return;
  cache.pieceMenu = key;
  set('pmTitle', 'text', b.kind === 'armory' ? `Armory · level ${lv}` : P.name);
  set('pmInfo', 'text', info);
  $('pmActs').innerHTML = acts.map(a => `<button type="button" data-k="${a.k}" data-tx="${b.tx}" data-ty="${b.ty}" class="${a.k === 'remove' ? 'rm' : ''}${a.cost && !afford(a.cost) ? ' no' : ''}">${a.label}<small>${a.cost ? fmt(a.cost) : a.note || ''}</small></button>`).join('');
}

// ---- the minimap ----
let miniImg = null;
export function setMiniMap(img) { miniImg = img; }
export function drawMini(m, me, t) {
  const c = $('mini'), x = c.getContext('2d'), S = c.width, map = m.map, k = S / map.w;
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#0b0806'; x.fillRect(0, 0, S, S);
  if (miniImg) x.drawImage(miniImg, 0, 0, S, S);
  for (const b of piecesOf(m)) { const sz = (PIECES[b.kind].size || 1) * map.tile * k; x.fillStyle = b.kind === 'hearth' ? '#ffd463' : PIECES[b.kind].size ? TEAMS[b.team].light : TEAMS[b.team].shade; x.fillRect(Math.floor(b.tx * map.tile * k), Math.floor(b.ty * map.tile * k), Math.max(1, Math.ceil(sz)), Math.max(1, Math.ceil(sz))); }
  for (const b of piecesOf(m)) if (b.kind === 'mortar' && b.team !== me.team && m.time < (b.ready || 0) && Math.floor(t * 5) % 2) { x.fillStyle = '#ff8a2b'; x.fillRect(Math.floor((b.tx + 1) * map.tile * k) - 3, Math.floor((b.ty + 1) * map.tile * k) - 3, 7, 7); }   // an enemy mortar that has just fired: where it's coming from
  for (const f of map.forts) {                              // each fort: a ring in its colour, your own brighter
    const tm = TEAMS[f.team];
    x.strokeStyle = f.team === me.team ? tm.light : tm.color; x.lineWidth = f.team === me.team ? 2 : 1;
    x.beginPath(); x.arc(f.x * k, f.y * k, m.cfg.map.buildRadius * map.tile * k, 0, Math.PI * 2); x.stroke();
    if (!m.teams[f.team].hearth && Math.floor(t * 3) % 2) { x.fillStyle = '#d9493b'; x.fillRect(Math.round(f.x * k) - 2, Math.round(f.y * k) - 2, 5, 5); }
  }
  for (const d of m.drops) if (d.state !== 'open') { x.fillStyle = Math.floor(t * 4) % 2 ? '#e6f2ff' : '#5b9bd5'; x.fillRect(Math.round(d.x * k) - 2, Math.round(d.y * k) - 2, 5, 5); }
  for (const f of m.fighters) if (f.alive && f.mech) {      // a Golem: too big to hide from anyone's map
    const px = Math.round(f.x * k), py = Math.round(f.y * k);
    x.fillStyle = '#000'; x.fillRect(px - 4, py - 4, 9, 9); x.fillStyle = f.team !== me.team && Math.floor(t * 3) % 2 ? '#ffffff' : TEAMS[f.team].light; x.fillRect(px - 3, py - 3, 7, 7); x.fillStyle = '#ff8a2b'; x.fillRect(px - 1, py - 1, 3, 3);
  }
  for (const g of m.golems) {                               // one with nobody in it: hollow
    const px = Math.round(g.x * k), py = Math.round(g.y * k);
    x.fillStyle = '#000'; x.fillRect(px - 4, py - 4, 9, 9); x.fillStyle = TEAMS[g.team].light; x.fillRect(px - 3, py - 3, 7, 7); x.fillStyle = '#000'; x.fillRect(px - 2, py - 2, 5, 5);
  }
  for (const f of m.fighters) {
    if (!f.alive || f.mech || f.team !== me.team) continue;
    const px = f.x * k, py = f.y * k;
    if (f === me) {
      x.fillStyle = '#000'; x.fillRect(Math.round(px) - 2, Math.round(py) - 2, 5, 5);
      x.fillStyle = '#ebc152'; x.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3);
      x.fillStyle = '#fff'; x.fillRect(Math.round(px + Math.cos(f.aim) * 4), Math.round(py + Math.sin(f.aim) * 4), 1, 1);
    } else { x.fillStyle = TEAMS[f.team].light; x.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3); }
  }
}

// ---- kill feed, toasts, banners ----
export function feed(html, cls2 = '') {
  const el = document.createElement('div');
  el.innerHTML = html; if (cls2) el.className = cls2;
  const f = $('feed'); f.appendChild(el);
  while (f.children.length > 4) f.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 600); }, 5000);
}
let lastToast = '', lastToastT = 0;
export function toast(text, kind = '') {
  const now = performance.now();
  if (text === lastToast && now - lastToastT < 900) return;      // the same message twice in a row is noise
  lastToast = text; lastToastT = now;
  const el = document.createElement('div');
  el.textContent = text; if (kind) el.className = kind;
  const t = $('toasts'); t.appendChild(el);
  while (t.children.length > 3) t.firstChild.remove();
  setTimeout(() => el.remove(), 1800);
}
let bannerT = null;
export function banner(main, sub = '', kind = '', secs = 2.6) {
  const b = $('banner');
  $('bannerMain').textContent = main; $('bannerSub').textContent = sub;
  b.className = kind; b.hidden = false;
  const m2 = $('bannerMain'); m2.style.animation = 'none'; void m2.offsetWidth; m2.style.animation = '';
  clearTimeout(bannerT); bannerT = setTimeout(() => { b.hidden = true; }, secs * 1000);
}
export function bump(id) { const el = $(id).parentElement; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
export { weaponOf };
