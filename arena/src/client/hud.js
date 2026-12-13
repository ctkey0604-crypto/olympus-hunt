// THE HUD: health and armor, weapons, heals, Favor, players left, the fog timer, the minimap, the kill feed,
// banners and the prompt for what "use" would do. It only touches the page when a value actually changes.

import { WEAPONS, RARITY, ITEMS } from '../shared/data.js';
import { aliveTeams, weaponOf } from '../shared/combat.js';
import { useTarget, shipCost, ownDrop } from '../shared/match.js';
import { iconURL } from './art.js';

const $ = id => document.getElementById(id);
const cache = {};
const set = (id, prop, v) => { const k = id + prop; if (cache[k] !== v) { cache[k] = v; const el = $(id); if (prop === 'text') el.textContent = v; else if (prop === 'html') el.innerHTML = v; else if (prop === 'hidden') el.hidden = v; else el.style[prop] = v; } };
const cls = (id, c, on) => { const k = id + '.' + c; if (cache[k] !== on) { cache[k] = on; $(id).classList.toggle(c, on); } };
export const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const weaponName = w => (w.r ? RARITY[w.r].name + ' ' : '') + WEAPONS[w.w].name;
export const itemName = it => it.k === 'weapon' ? weaponName(it) : it.k === 'herb' || it.k === 'elixir' ? `${ITEMS[it.k].name}${it.n > 1 ? ' x' + it.n : ''}` : ITEMS[it.k].name;

export function initHud() {
  for (const img of document.querySelectorAll('img[data-icon]')) img.src = iconURL(img.dataset.icon);
  for (const k of Object.keys(cache)) delete cache[k];
  $('feed').textContent = ''; $('toasts').textContent = '';
}

export function updateHud(m, me, viewer, o) {
  const teams = aliveTeams(m).size, people = m.fighters.filter(f => f.alive).length;
  set('hAlive', 'text', String(m.cfg.match.teamSize > 1 ? teams : people));
  document.querySelector('#hAlive + span').textContent = m.cfg.match.teamSize > 1 ? 'teams left' : 'left';
  set('hKills', 'text', String(me.kills));
  set('hKillsL', 'text', me.kills === 1 ? 'kill' : 'kills');
  set('hFavor', 'text', String(me.favor));
  // fog timer
  const g = m.ring;
  let ft = '', fv = '';
  if (m.phase === 'countdown') { ft = 'The Games begin in'; fv = fmtTime(m.countdown); }
  else if (m.phase === 'over') { ft = ''; fv = ''; }
  else if (g.state === 'wait') { ft = 'Fog moves in'; fv = fmtTime(g.t); }
  else if (g.state === 'shrink') { ft = 'The fog is closing'; fv = fmtTime(g.t); }
  else { ft = 'The fog has closed'; }
  set('hFogText', 'text', ft); set('hFogTime', 'text', fv);
  const outside = viewer && viewer.alive && Math.hypot(viewer.x - g.x, viewer.y - g.y) > g.r;
  cls('hFog', 'warn', g.state === 'shrink' || !!outside);
  if (outside) set('hFogText', 'text', 'You are in the fog!');

  // health and armor
  const hp = Math.max(0, me.hp), ar = me.armor;
  set('hpFill', 'width', (hp / me.maxHp) * 100 + '%'); set('hpGhost', 'width', (hp / me.maxHp) * 100 + '%');
  set('hpText', 'text', String(Math.ceil(hp)));
  set('armorFill', 'width', Math.min(100, ar) + '%'); set('armorText', 'text', ar > 0 ? String(Math.ceil(ar)) : '');
  cls('bars', 'dead', !me.alive);
  $('hpFill').parentElement.classList.toggle('low', hp < 30 && me.alive);
  // weapons
  for (let i = 0; i < 2; i++) {
    const w = me.weapons[i], id = 'slot' + i, el = $(id);
    const key = w ? w.w + w.r : 'none';
    if (cache[id + 'w'] !== key) {
      cache[id + 'w'] = key;
      el.querySelector('img').src = iconURL(w ? w.w : 'fists');
      el.querySelector('span').textContent = w ? weaponName(w) : 'Fists';
      el.className = 'slot' + (w ? ' r' + w.r : ' empty');
      cache[id + '.on'] = undefined;
    }
    cls(id, 'on', me.slot === i);
  }
  // heals and shipments
  set('itHerb', 'html', `<img class="ic" src="${iconURL('herb')}" alt="Herbs"><b>${me.items.herb}</b>`);
  set('itElixir', 'html', `<img class="ic" src="${iconURL('elixir')}" alt="Elixir"><b>${me.items.elixir}</b>`);
  cls('itHerb', 'zero', !me.items.herb); cls('itElixir', 'zero', !me.items.elixir);
  const cost = shipCost(m, me), can = m.cfg.shipment.on && me.favor >= cost && !ownDrop(m, me) && m.phase === 'live';
  set('shipCost', 'text', String(cost)); set('tShipCost', 'text', String(cost));
  cls('itShip', 'ready', can); cls('tShip', 'off', !can);
  set('itShip', 'display', m.cfg.shipment.on ? '' : 'none'); set('tShip', 'display', m.cfg.shipment.on ? '' : 'none');

  // what "use" would do
  let p = '', useLabel = '';
  if (me.alive && m.phase === 'live') {
    const t = useTarget(m, me), key = o.touch ? '' : '<kbd>E</kbd> ';
    if (me.act && me.act.type === 'open') { p = `${key}<span class="dim">Opening…</span>`; useLabel = 'Open'; }
    else if (t && t.kind === 'loot') {
      const w = t.o.item, old = me.weapons[me.slot];
      p = `${key}Take <span class="r${w.r}">${esc(weaponName(w))}</span>` + (old ? ` <span class="dim">(drops ${esc(weaponName(old))})</span>` : '');
      useLabel = 'Take';
    } else if (t && t.kind === 'chest') { p = `${key}Open ${t.o.kind === 'feast' ? 'Feast chest' : t.o.kind === 'big' ? 'golden chest' : 'chest'}`; useLabel = 'Open'; }
    else if (t && t.kind === 'drop') { p = t.busy ? '<span class="dim">Someone is opening this. Hit them to stop it!</span>' : `${o.touch ? 'Hold' : 'Hold <kbd>E</kbd>'} to open the shipment (3 s)`; useLabel = t.busy ? '' : 'Hold'; }
  }
  set('prompt', 'html', p); set('prompt', 'hidden', !p);
  set('tUse', 'text', useLabel); set('tUse', 'hidden', !useLabel);
}

// ---- the minimap ----
let miniImg = null;
export function setMiniMap(img) { miniImg = img; }
export function drawMini(m, me, viewer, t) {
  const c = $('mini'), x = c.getContext('2d'), S = c.width, map = m.map, k = S / map.w;
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#0b0806'; x.fillRect(0, 0, S, S);
  if (miniImg) x.drawImage(miniImg, 0, 0, S, S);
  const g = m.ring;
  // fog outside the circle
  x.save(); x.beginPath(); x.rect(0, 0, S, S); x.arc(g.x * k, g.y * k, Math.max(0, g.r * k), 0, Math.PI * 2, true);
  x.fillStyle = 'rgba(170,184,150,.55)'; x.fill('evenodd'); x.restore();
  x.strokeStyle = '#ffffff'; x.lineWidth = 1; x.beginPath(); x.arc(g.x * k, g.y * k, g.r * k, 0, Math.PI * 2); x.stroke();
  if (g.state === 'wait' && m.phase === 'live') { x.setLineDash([3, 3]); x.strokeStyle = '#ffffffbb'; x.beginPath(); x.arc(g.tx * k, g.ty * k, g.tr * k, 0, Math.PI * 2); x.stroke(); x.setLineDash([]); }
  // shipments (everyone sees the beams), the Feast
  for (const d of m.drops) if (d.state !== 'open') { x.fillStyle = Math.floor(t * 4) % 2 ? '#e6f2ff' : '#5b9bd5'; x.fillRect(Math.round(d.x * k) - 2, Math.round(d.y * k) - 2, 5, 5); }
  if (m.feast.state === 'called' || (m.feast.state === 'spawned' && m.chests.some(c2 => c2.kind === 'feast' && !c2.opened))) { x.fillStyle = '#ebc152'; x.fillRect(Math.round(map.cx * k) - 3, Math.round(map.cy * k) - 3, 7, 7); }
  // you and your team
  for (const f of m.fighters) {
    if (!f.alive || f.team !== (viewer || me).team) continue;
    const px = f.x * k, py = f.y * k;
    if (f === (viewer || me)) {
      x.fillStyle = '#000'; x.fillRect(Math.round(px) - 2, Math.round(py) - 2, 5, 5);
      x.fillStyle = '#ebc152'; x.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3);
      x.fillStyle = '#fff'; x.fillRect(Math.round(px + Math.cos(f.aim) * 4), Math.round(py + Math.sin(f.aim) * 4), 1, 1);
    } else { x.fillStyle = '#9fc8ef'; x.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3); }
  }
}

// ---- kill feed, toasts, banners ----
export function feed(html, cls2 = '') {
  const el = document.createElement('div');
  el.innerHTML = html; if (cls2) el.className = cls2;
  const f = $('feed'); f.appendChild(el);
  while (f.children.length > 5) f.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 600); }, 6000);
}
export function toast(text, kind = '') {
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
