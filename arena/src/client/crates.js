// CRATES: for levels (your highest: losing XP and climbing back gives none), wins and a day's challenges, and now and then one found in a match (shared/progress.js). Inside is a skin you don't have yet (SKINS in shared/data.js): never the same one twice, and never for money. The Crates
// panel in the lobby is for opening them, and Customize has what came out; opening one fills the screen: three taps, each shaking it harder; then it
// swells and hums, longer the better what's in it, and bursts.
import { SKINS, SKIN_TIERS, TEAMS, WEAPONS, DEFAULT_LOOK, lookFrom } from '../shared/data.js';
import { CRATE_LEVELS, CRATE_WINS } from '../shared/progress.js';
import { Records, saveRecords, Settings, saveSettings, daily, dailyHTML, topLevel, myLevel } from './menus.js';
import { dressed, fireCols, spellCols, drawSlash, drawStreak, slashTime } from './skins.js';
import { drawAura } from './auras.js';
import { drawWeaponNow } from './render.js';
import { mechSprite, mkCanvas, ellipse, INK } from './art.js';
import { bodyFrames, place } from './body.js';
import { drawComet, drawWard, drawSpell, drawSpellGround } from './spells.js';
import { play, unlockAudio } from './audio.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const KINDS = { golem: 'Golem', fire: 'Fireball', magic: 'Spells', trail: 'Trail', aura: 'Aura' };   // (their tabs in Customize; head is under Headwear)
const ONE = { golem: 'Golem skin', fire: 'Fireball skin', magic: 'Spell effects', trail: 'Weapon trail', aura: 'Aura', head: 'Headwear' };
const ODDS = SKIN_TIERS.map(t => t.odds), BEST = SKIN_TIERS.length - 1;
const all = Object.keys(SKINS).flatMap(k => SKINS[k].map((s, i) => ({ k, i, s })).filter(e => e.i));
const keyOf = (k, i) => k + ':' + i;
const has = (k, i) => !i || (Records.skins || []).includes(keyOf(k, i));
const left = () => all.filter(e => !has(e.k, e.i));
const worn = k => { const i = (Settings.look || {})[k] || 0; return has(k, i) ? i : 0; };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const C = { open: null, raf: 0 };

// What's in the next crate: a tier by its chance (only tiers with something left), then any of that tier you don't have.
export function pickSkin(r = Math.random) {
  const L = left(); if (!L.length) return null;
  const tiers = [1, 2, 3, 4, 5].filter(t => L.some(e => e.s.tier === t)); let q = r() * tiers.reduce((a, t) => a + ODDS[t], 0), tier = tiers[tiers.length - 1];
  for (const t of tiers) { q -= ODDS[t]; if (q < 0) { tier = t; break; } }
  const of = L.filter(e => e.s.tier === tier); return of[Math.min(of.length - 1, Math.floor(r() * of.length))];
}
function takeCrate() {
  const e = Records.crates > 0 ? pickSkin() : null; if (!e) return null;
  Records.crates--; Records.skins = [...(Records.skins || []), keyOf(e.k, e.i)]; if (!left().length) Records.crates = 0;
  saveRecords(); return e;                                        // (yours before the first shake: closing the page can't lose it)
}
export function wear(k, i) { if (!has(k, i)) return; Settings.look = Object.assign({}, DEFAULT_LOOK, Settings.look || {}, { [k]: i }); saveSettings(); }

const TURN = [['front', false], ['fdiag', false], ['side', false], ['bdiag', false], ['back', false], ['bdiag', true], ['side', true], ['fdiag', true]];
// ---- what a skin looks like: a small moving scene, w by h picture pixels ----
export function drawSkin(x, k, i, t, w, h) {
  const tm = TEAMS[1], cx = w >> 1, by = h - 12, S = (s, X, Y) => x.drawImage(s.c, Math.round(X - s.ax), Math.round(Y - s.ay));
  x.globalAlpha = 1;
  if (k === 'golem') { const v = ['front', 'fdiag', 'side', 'fdiag'][Math.floor(t / 1.1) % 4]; S(dressed(mechSprite(v, 0, 0, tm.color, tm.shade, tm.light), k, i, tm), cx, by); }
  else if (k === 'aura') { const F = bodyFrames(lookFrom(Settings.look || {}, null)).front.idle, X = cx >> 1, Y = (by - 2) >> 1, p = place(F, X, Y, false); x.save(); x.scale(2, 2); ellipse(x, X, Y, 6, 2, '#0005'); if (i) drawAura(x, i, X, Y, t, true); x.drawImage(F.n, Math.round(p.dx), Math.round(p.dy)); if (i) drawAura(x, i, X, Y, t, false); x.restore(); }
  else if (k === 'head') {                                      // on you, turning round
    const [v, flip] = TURN[Math.floor(t / 0.6) % 8], F = bodyFrames(lookFrom({ ...Settings.look, head: i }))[v].idle, X = Math.round(cx / 3), Y = Math.floor((h - 4) / 3), p = place(F, X, Y, flip);
    x.save(); x.scale(3, 3); ellipse(x, X, Y, 6, 2, '#0005'); x.drawImage(flip ? F.f : F.n, Math.round(p.dx), Math.round(p.dy)); x.restore();
  } else if (k === 'trail') {                                   // two swings, then an arrow overhead
    const q = t % 2.4, n = q < 0.9 ? 0 : 1, s = q - (n ? 0.9 : 0.3), side = n ? -1 : 1, arc = WEAPONS.sword.arc, S = bodyFrames(lookFrom(Settings.look || {})).side, F = s >= 0 && s < 0.22 ? S.hit : S.idle;
    const X = (cx >> 1) - 9, Y = (by - 2) >> 1, p = place(F, X, Y, false), a = s < 0 ? side * -arc / 2 : side * arc * (Math.min(1, s / 0.07) - 0.5), ax = (q - 1.5) * 130 - 8;
    x.save(); x.scale(2, 2); ellipse(x, X, Y, 6, 2, '#0005'); x.drawImage(F.n, Math.round(p.dx), Math.round(p.dy)); drawWeaponNow(x, 'sword', 0, p.hx, p.hy, a, 0, 0, side);
    if (s >= 0 && s < slashTime(i)) drawSlash(x, { x: X, y: Y, aim: 0, w: 'sword', side, age: s, max: slashTime(i), skin: i, col: '#d8ccb4' });
    if (ax > 0) { drawStreak(x, i, ax, 7, 0, t); x.fillStyle = INK; x.fillRect(Math.round(ax) - 8, 6, 12, 3); x.fillStyle = '#c09a63'; x.fillRect(Math.round(ax) - 7, 7, 8, 1); x.fillStyle = '#d5dbe5'; x.fillRect(Math.round(ax) + 1, 7, 2, 1); }
    x.restore();
  } else if (k === 'fire') {                                      // it flies across and goes off, again and again
    const T0 = 1.7, q = t % T0, from = cx - 48, to = cx + 14, go = 0.62;
    if (q < go) drawComet(x, { vx: 300, vy: 0, life: (260 - (q / go) * 120) / 300 }, from + (to - from) * (q / go), by - 8, t, i);
    else { const s = { k: 'fireball', x: to, y: by - 8, r: 22, turn: 1, skin: i, max: 0.95, life: 0.95 - (q - go) }; if (s.life > 0) { drawSpellGround(x, s, t); bloom(x, to, by - 12, 22, (q - go) / 0.45, fireCols(i, t)); drawSpell(x, s, t); } }
  } else {                                                        // Ward, Frost, Mending, one after another
    const T0 = 1.7, n = Math.floor(t / T0) % 3, q = t % T0, F = bodyFrames(lookFrom(Settings.look || {}, null)).front.idle, p = place(F, cx, by - 8, false), s = { k: ['ward', 'frost', 'mend'][n], x: cx, y: by - 8, skin: i, max: [0.24, 1.6, 1][n], life: 0 }; s.life = s.max - q;
    const small = n === 1; if (small) { x.save(); x.translate(cx, by - 8); x.scale(0.62, 0.62); x.translate(-cx, -(by - 8)); }
    if (s.life > 0) drawSpellGround(x, s, t); if (small) x.restore();
    x.drawImage(F.n, Math.round(p.dx), Math.round(p.dy));
    if (small) { x.save(); x.translate(cx, by - 8); x.scale(0.62, 0.62); x.translate(-cx, -(by - 8)); }
    if (s.life > 0) drawSpell(x, s, t); if (small) x.restore();
    if (!n) drawWard(x, cx, by - 8, t, 6 - q, false, i);
  }
  x.globalAlpha = 1;
}
function bloom(x, X, Y, r, k, F) {
  if (k >= 1) return; const o = 1 - (1 - k) ** 3;
  for (let j = 0; j < 7; j++) { const a = j * 0.9 + 1, d = r * 0.7 * o, z = r * (0.62 - 0.55 * k); [[1.15, INK], [1, F[4]], [0.82, F[3]], [0.6, F[1]], [0.35, F[0]]].forEach(([m, c]) => ellipse(x, X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.7, z * m, z * m * 0.9, c)); }
}
const PICS = new Map(), PIC_T = { golem: 0, fire: 0.3, magic: 1.98, aura: 0.21, trail: 0.36 };
function still(k, i) {                                            // one moment of it, for the tiles
  const key = keyOf(k, i); if (PICS.has(key)) return PICS.get(key);
  const c = mkCanvas(64, 76), x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  if (k === 'fire') { x.save(); x.translate(-13, -12); x.scale(1.4, 1.4); drawComet(x, { vx: 300, vy: 0, life: 0.4 }, 38, 40, PIC_T.fire, i); x.restore(); } else { if (k === 'magic') { x.translate(32, 38); x.scale(1.25, 1.25); x.translate(-32, -44); } else if (k === 'trail') x.translate(-8, 0); drawSkin(x, k, i, PIC_T[k], c.width, 76); }
  const url = c.toDataURL(); PICS.set(key, url); return url;
}

// How to get the next one: how far along each way is, with today's three challenges under theirs.
function waysHTML() {
  const top = topLevel(), next = (Math.floor(top / CRATE_LEVELS) + 1) * CRATE_LEVELS, L = myLevel(), up = (L.level + L.into / L.need - next + CRATE_LEVELS) / CRATE_LEVELS;
  const w = Records.wins % CRATE_WINS, D = daily(), d = D.done.filter(Boolean).length;
  const row = (text, say, k) => `<li${k >= 1 ? ' class="done"' : ''}><span>${text}</span><small>${say}</small><i style="--p:${Math.round(Math.max(0, Math.min(1, k)) * 100)}%"></i></li>`;
  return `<ul class="crways">${row(`Reach level ${next}`, `Level ${L.level}`, up)}${row(`Win ${CRATE_WINS} matches`, `${w} of ${CRATE_WINS}`, w / CRATE_WINS)}${row('Finish today’s challenges', d === 3 ? 'Done' : `${d} of 3`, d / 3)}</ul><ul id="daily">${dailyHTML()}</ul>`;
}
// The sign over what crates hold, the same everywhere: a little crate. (Levels have theirs in lobby.js: levelSign.)
export const crateSign = k => { const n = SKINS[k].filter((v, i) => i && has(k, i)).length; return `<h4 class="sign cr"><i class="cratepic"></i>Crate finds<small>${n ? `${n} found` : 'None yet: they come out of crates'}</small></h4>`; };
// ---- the Rewards page: what's sure (the road of levels, drawn in lobby.js) over what's a surprise (crates), and opening one. The skins themselves are in Customize ----
export function drawCrates() {
  const el = $('crates'); if (!el) return; const n = Records.crates || 0, more = left().length - n, L = myLevel(); badge();
  el.innerHTML = `<section class="rw lv"><h3 class="sign lv"><i class="lvb">${L.level}</i>Level rewards<small>Yours for sure when you reach the level · ${L.into} of ${L.need} XP to level ${L.level + 1}</small></h3><ol id="road"></ol></section>` +
    `<section class="rw cr"><h3 class="sign cr"><i class="cratepic"></i>Crates<small>A surprise inside, never one you already have</small></h3><div class="crbody"><div class="crnow"><canvas id="crMini" width="40" height="36" aria-hidden="true"></canvas><b>${n ? `${n} crate${n > 1 ? 's' : ''}` : more > 0 ? 'No crates yet' : 'You have every skin'}</b>${n ? '<button type="button" class="big" id="crOpen">Open</button>' : ''}</div>${more > 0 ? `<div class="crhow">${waysHTML()}</div>` : ''}</div></section>`;
  const x = $('crMini').getContext('2d'); if (!n) x.globalAlpha = 0.35; crateArt(x, 20, 33, 0, 0); document.dispatchEvent(new CustomEvent('drawroad'));
}
// Customize's tabs for what comes out of crates: the one you wear, moving; under it the ones you have, the rarest first.
const newSkin = k => SKINS[k].some((v, i) => i && has(k, i) && !(Records.skinsSeen || []).includes(keyOf(k, i)));
export const anyNewSkin = () => Object.keys(SKINS).some(newSkin);
export const newHead = () => newSkin('head');
export const skinTabs = () => Object.keys(KINDS).map(k => ({ id: k, name: KINDS[k], crate: true, fresh: newSkin(k) }));
export function skinTab(k) {
  const W = worn(k), s = SKINS[k][W], T0 = SKIN_TIERS[s.tier || 0];
  return `<section class="lkpart">${crateSign(k)}<div class="crshow"><canvas id="crView" data-kind="${k}" width="150" height="86"></canvas><div><b>${esc(s.name)}</b><span style="color:${T0.color}">${T0.name}</span></div></div>` +
    `<div class="lkgrid tiles crgrid">${skinTiles(k)}</div></section>`;
}
// A tile for each one you have, the rarest first (bare: only those out of crates, among tiles that say less).
export function skinTiles(k, bare, pic = i => still(k, i)) {
  const W = worn(k), seen = Records.skinsSeen || [], yours = SKINS[k].map((v, i) => i).filter(i => has(k, i) && (i || !bare)).sort((a, b) => (SKINS[k][b].tier || 0) - (SKINS[k][a].tier || 0) || a - b);
  return yours.map(i => { const v = SKINS[k][i], T = SKIN_TIERS[v.tier || 0], nw = i && !seen.includes(keyOf(k, i)); return `<button type="button" style="--tier:${T.color}" class="tile pic q${v.tier || 0}${i === W ? ' on' : ''}" data-ck="${k}" data-ci="${i}" aria-label="${esc(v.name)}, ${T.name}${i === W ? ', in use' : ''}"><img src="${pic(i)}" alt=""><span>${esc(v.name)}</span><small>${T.name}</small>${nw ? '<strong>New</strong>' : ''}${i ? '<i class="cratepic" aria-hidden="true"></i>' : ''}</button>`; }).join('');
}
export function skinsShown(k) {                                    // that tab is on the screen: what's new in it has been seen
  const now = SKINS[k].map((v, i) => i).filter(i => i && has(k, i)).map(i => keyOf(k, i)).filter(q => !(Records.skinsSeen || []).includes(q));
  if (now.length) { Records.skinsSeen = [...(Records.skinsSeen || []), ...now]; saveRecords(); }
  run();
}
const viewOpen = () => { const p = $('lobbyPanel'); return p && !p.hidden && p.dataset.open === 'locker' && $('crView'); };
const badge = () => { const b = document.querySelector('.lobby-nav [data-panel="crates"]'); if (!b) return; const n = Records.crates || 0; b.classList.toggle('hascrate', n > 0); b.dataset.n = n > 9 ? '9+' : n; };

// ---- the crate itself: oak, iron bands and a lock; lit from inside through the cracks as it gives (crack 0 to 3) ----
function crateArt(x, cx, by, crack, lift, col = '#ffd463') {
  const L = cx - 15, T = by - 22; const B = (l, t, w, h, c) => { x.fillStyle = c; x.fillRect(l, t, w, h); };
  B(L - 1, T - 1, 32, 24, INK); B(L, T, 30, 22, '#8a5a34'); for (let i = 0; i < 4; i++) B(L, T + 5 + i * 5, 30, 1, '#5a3a22'); B(L, T, 30, 1, '#c09a63'); B(L + 1, T + 9, 7, 1, '#a8713f'); B(L + 19, T + 14, 6, 1, '#a8713f');
  const y = Math.round(T - 7 - lift);
  if (lift > 0) B(L + 1, y + 8, 28, Math.max(1, Math.round(lift)), col);
  B(L - 2, y - 1, 34, 9, INK); B(L - 1, y, 32, 7, '#9c6a3e'); B(L - 1, y, 32, 2, '#d8b98a'); B(L - 1, y + 6, 32, 1, '#5a3a22');
  for (const X of [L + 3, L + 23]) { B(X, y, 4, 7, '#6b6f75'); B(X, y, 1, 7, '#a7adb3'); B(X, T, 4, 22, '#6b6f75'); B(X, T, 1, 22, '#a7adb3'); B(X + 1, T + 3, 1, 1, INK); B(X + 1, T + 18, 1, 1, INK); }
  B(cx - 4, y + 4, 8, 8, INK); B(cx - 3, y + 5, 6, 6, '#ebc152'); B(cx - 3, y + 5, 6, 1, '#fff0a8'); B(cx - 1, y + 7, 2, 3, INK);
  const cracks = [[[9, 4], [10, 6], [9, 8], [11, 10]], [[20, 12], [19, 14], [21, 16], [20, 19]], [[13, 14], [15, 16], [14, 18], [16, 20], [17, 6], [16, 8]]];
  for (let c = 0; c < crack; c++) for (const [a, b] of cracks[c]) B(L + a, T + b, 2, 2, col);
}
// Open one: it fills the screen till it's put away.
export function openCrate() {
  unlockAudio(); const e = takeCrate(); if (!e) return;
  C.open = { e, taps: 0, chargeT: 0, shakeT: -9, burstT: 0, t0: performance.now() / 1000 };
  $('crateBox').hidden = false; $('crName').hidden = true; $('crSay').textContent = 'Tap the crate'; $('crBtns').hidden = true; $('crateBox').style.setProperty('--r', '#ffd463');
  play('crate', 0.8); run(); $('crTap').focus({ preventScroll: true });
}
function tapCrate() {
  const O = C.open; if (!O || O.burstT || O.chargeT) return;
  const now = performance.now() / 1000; if (now - O.shakeT < 0.16) return;
  O.taps++; O.shakeT = now; hum(O.taps < 3 ? 20 + O.taps * 12 : [...Array(O.e.s.tier * 2 + 1)].flatMap((_, i) => [14 + i * 4, 150 - i * 6]));
  if (O.taps < 3) { play(O.taps === 1 ? 'crateKnock1' : 'crateKnock2'); $('crSay').textContent = O.taps === 1 ? 'Again!' : 'Once more!'; return; }
  O.chargeT = now; O.charge = calm() ? 0.15 : CHARGE[O.e.s.tier]; $('crSay').textContent = ''; play('crateKnock3'); play(CHARGES[O.e.s.tier - 1]);
  setTimeout(() => { if (C.open === O) burst(O); }, O.charge * 1000);
}
// It swells before it goes, and its light climbs from colour to colour, a note for each, and stops at the skin's own: the longer, the better.
const CLIMB = 0.32, CHARGE = [0, 0.7, 1.02, 1.36, 1.74, 2.3];
const CHARGES = ['crateCharge1', 'crateCharge2', 'crateCharge3', 'crateCharge4', 'crateCharge5'], REVEALS = ['reveal1', 'reveal2', 'reveal3', 'reveal4', 'reveal5'];
const hum = v => { if (navigator.vibrate && Settings.buzz !== false) navigator.vibrate(v); };
function burst(O) {
  const T = O.e.s.tier, R = SKIN_TIERS[T], box = $('crateBox'); O.burstT = performance.now() / 1000;
  play('crateOpen'); setTimeout(() => play(REVEALS[T - 1]), 170); hum(T >= 4 ? [90, 40, 60, 40, 60 + T * 25] : [70, 40, 60 + T * 20]);
  box.style.setProperty('--r', R.color); box.classList.remove('hit'); void box.offsetWidth; if (!calm()) box.classList.add('hit');   // the whole screen jumps
  setTimeout(() => {
    if (C.open !== O) return;
    play('crateName', 0.8); $('crName').className = 't' + T; $('crName').innerHTML = `<small>${R.name} · ${ONE[O.e.k]}</small><b>${esc(O.e.s.name)}</b>`; $('crName').hidden = false;
    $('crNext').hidden = !Records.crates; $('crNext').textContent = `Next crate (${Records.crates})`; $('crBtns').hidden = false; $('crUse').focus({ preventScroll: true });
  }, calm() ? 100 : 620);
}
function closeCrate(use) {
  const O = C.open; if (!O || !O.burstT) return;
  if (use) wear(O.e.k, O.e.i);
  C.open = null; $('crateBox').hidden = true; play('click'); drawCrates(); document.dispatchEvent(new CustomEvent('cratesleft'));
}
// The moving pictures: only while one is on the screen.
function run() { if (!C.raf) C.raf = requestAnimationFrame(step); }
function step() {
  C.raf = 0; const t = performance.now() / 1000;
  if (C.open) drawOpening(t); else { const c = viewOpen(); if (!c) return; const x = c.getContext('2d'), k = c.dataset.kind; x.clearRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = false; drawSkin(x, k, worn(k), t, c.width, c.height); }
  run();
}
function drawOpening(t) {
  const c = $('crCanvas'), x = c.getContext('2d'), O = C.open, w = c.width, h = c.height, cx = w >> 1, by = h - 26, tier = O.e.s.tier, col = SKIN_TIERS[tier].color;
  x.clearRect(0, 0, w, h); x.imageSmoothingEnabled = false;
  const glow = O.burstT ? 1 : O.taps / 3; x.globalAlpha = 0.12 + 0.2 * glow; ellipse(x, cx, by + 1, 34 + 20 * glow, 8 + 4 * glow, O.burstT ? col : O.step ? SKIN_TIERS[O.step].color : '#ffd463'); x.globalAlpha = 0.4; ellipse(x, cx, by + 1, 19, 4, '#000'); x.globalAlpha = 1;
  if (!O.burstT) {
    const s = t - O.shakeT, ch = O.chargeT ? Math.min(1, (t - O.chargeT) / O.charge) : 0, still = calm();
    const amp = still ? 0 : ch ? 1 + ch * 4.5 : s < 0.45 ? (1 - s / 0.45) * (1 + O.taps * 1.5) : 0, idle = !O.taps && !still ? Math.max(0, Math.sin(t * 2.4) - 0.86) * 10 : 0, drop = Math.max(0, 1 - (t - O.t0) / 0.28);
    const step = O.chargeT ? Math.min(tier, 1 + Math.floor((t - O.chargeT) / CLIMB)) : 0, lit = step ? SKIN_TIERS[step].color : '#ffd463', since = step ? t - O.chargeT - (step - 1) * CLIMB : 9;
    if (step !== O.step) { O.step = step; if (step) $('crateBox').style.setProperty('--r', lit); }
    if (since < 0.3 && !still) { const v = since / 0.3; x.globalAlpha = 0.8 * (1 - v); x.strokeStyle = lit; x.lineWidth = 2; x.beginPath(); x.ellipse(cx, by - 2, 20 + 44 * v, 8 + 15 * v, 0, 0, 6.2832); x.stroke(); x.globalAlpha = 1; }   // (a ring as it steps up)
    const beam = x.createRadialGradient(cx, by - 12, 10, cx, by - 12, 22 + O.taps * 6 + ch * 46); beam.addColorStop(0, lit); beam.addColorStop(1, lit + '00');
    if (O.taps && !still) {                                        // light leaking out of the cracks, more with each tap; drawn in as it charges
      for (let i = 0; i < O.taps * 2 + (ch ? 4 : 0); i++) { const a = -0.25 - (i * 0.71) % 2.7, L = (12 + O.taps * 6 + ch * 46) * (0.7 + 0.3 * Math.sin(t * 9 + i * 2)); x.globalAlpha = 0.3 + ch * 0.35; x.fillStyle = beam; x.beginPath(); x.moveTo(cx, by - 12); x.lineTo(cx + Math.cos(a - 0.09) * L, by - 12 + Math.sin(a - 0.09) * L); x.lineTo(cx + Math.cos(a + 0.09) * L, by - 12 + Math.sin(a + 0.09) * L); x.fill(); }
      if (ch) for (let i = 0; i < 20; i++) { const v = (t * 1.8 + i * 0.173) % 1, a = i * 2.4, d = 74 * (1 - v); x.globalAlpha = v; x.fillStyle = i % 3 ? lit : '#ffffff'; x.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(by - 12 + Math.sin(a) * d * 0.7), 2, 2); }
      if (s < 0.4) for (let i = 0; i < 4 + O.taps * 2; i++) { const v = s / 0.4, a = -0.3 - (i * 0.9) % 2.6; x.globalAlpha = 1 - v; x.fillStyle = i % 2 ? '#c09a63' : '#ffd463'; x.fillRect(Math.round(cx + Math.cos(a) * (12 + 30 * v)), Math.round(by - 14 + Math.sin(a) * 26 * v + 26 * v * v), 2, 2); }   // splinters off each knock
      x.globalAlpha = 1;
    }
    const hop = s < 0.24 && !ch && !still && O.taps ? Math.sin((s / 0.24) * Math.PI) * (3 + O.taps * 2) : 0, sq = s < 0.1 && O.taps && !still ? 0.1 : -ch * 0.16;   // hops at a knock, squashes, and swells while it charges
    x.save(); x.translate(cx, by); x.scale(1 + sq - Math.min(0, sq) * 2, 1 - sq); x.translate(-cx, -by);
    crateArt(x, cx + Math.round(Math.sin(t * 70) * (amp + idle)), by - Math.round(drop * drop * 60 + hop), O.taps, amp > 2 ? amp - 1 : 0, lit); x.restore(); return;
  }
  const q = t - O.burstT, out = 1 - (1 - Math.min(1, q / 0.5)) ** 3;
  if (!calm()) {                                                   // a beam in its colour (rays turn behind the better ones, red and gold behind a Mythic), planks flying, bits of light
    x.save(); const fade = x.createRadialGradient(cx, by - 34, 14, cx, by - 34, 84); fade.addColorStop(0, col); fade.addColorStop(1, col + '00');
    const rays = [0, 0, 8, 10, 12, 18][tier], gold = x.createRadialGradient(cx, by - 34, 14, cx, by - 34, 84); gold.addColorStop(0, '#ffd463'); gold.addColorStop(1, '#ffd46300'); x.fillStyle = fade;
    for (let i = 0; i < rays; i++) { const a = (i / rays) * 6.2832 + t * 0.35; x.fillStyle = tier === BEST && i % 2 ? gold : fade; x.globalAlpha = 0.34 * out; x.beginPath(); x.moveTo(cx, by - 34); x.lineTo(cx + Math.cos(a - 0.1) * 130, by - 34 + Math.sin(a - 0.1) * 130); x.lineTo(cx + Math.cos(a + 0.1) * 130, by - 34 + Math.sin(a + 0.1) * 130); x.fill(); }
    x.restore();
    const bw = q < 0.8 ? 46 * out * (1 - q / 0.8) + 3 : 3; for (const [m, C2, a] of [[1.7, col, 0.22], [1, col, 0.4], [0.4, '#ffffff', 0.8]]) { if (q > 0.8) break; x.globalAlpha = a; x.fillStyle = C2; x.fillRect(Math.round(cx - bw * m / 2), 0, Math.max(1, Math.round(bw * m)), by); }
    x.globalAlpha = 1; for (let i = 0; i < 16; i++) { const T = 0.7 + (i % 4) * 0.12, v = q / T; if (v > 1) continue; const a = (i / 16) * 6.2832, X = cx + Math.cos(a) * (30 + (i % 5) * 14) * v, Y = by - 12 + Math.sin(a) * 18 * v - Math.sin(v * 2.6) * 34; x.fillStyle = INK; x.fillRect(Math.round(X) - 1, Math.round(Y) - 1, i % 3 ? 8 : 5, 5); x.fillStyle = i % 3 ? (i % 2 ? '#8a5a34' : '#c09a63') : '#a7adb3'; x.fillRect(Math.round(X), Math.round(Y), i % 3 ? 6 : 3, 3); }
    if (q < 0.5) { const v = q / 0.5, o = 1 - (1 - v) ** 3; x.globalAlpha = 1 - v; x.strokeStyle = '#ffffff'; x.lineWidth = 3 * (1 - v) + 1; x.beginPath(); x.ellipse(cx, by - 8, 88 * o, 32 * o, 0, 0, 6.2832); x.stroke(); }
    if (tier >= 4 && q > 0.3 && q < 1.5) for (let n = 0; n < (tier === BEST ? 5 : 3); n++) { const v = (q - 0.3 - n * 0.17) / 0.5; if (v < 0 || v > 1) continue; const X = cx + [-62, 58, -34, 40, 2][n], Y = [30, 24, 14, 44, 10][n]; x.globalAlpha = 1 - v; for (let i = 0; i < 12; i++) { const a = i * 0.5236, d = 22 * (1 - (1 - v) ** 2); x.fillStyle = i % 2 ? col : i % 4 ? '#ffffff' : '#ffd463'; x.fillRect(Math.round(X + Math.cos(a) * d), Math.round(Y + Math.sin(a) * d + 8 * v * v), 2, 2); } }   // fireworks
    const paper = [col, '#ffffff', '#ffd463', '#57c2b0', '#ff82bc'];   // confetti: more of it the better the skin
    for (let i = 0; i < 12 + tier * 13; i++) { const T = 1.5 + (i % 5) * 0.22, v = q / T; if (v > 1) break; const a = -1.571 + ((i * 0.618) % 1 - 0.5) * 2.5, sp = 60 + (i * 37) % 80, d = sp * (1 - (1 - v) ** 2.2); x.globalAlpha = v > 0.75 ? (1 - v) * 4 : 1; x.fillStyle = paper[i % (tier > 2 ? 5 : 3)]; const flip = Math.abs(Math.sin(t * 9 + i)); x.fillRect(Math.round(cx + Math.cos(a) * d + Math.sin(t * 4 + i) * 3), Math.round(by - 14 + Math.sin(a) * d + 78 * v * v), 2 + (i & 1), Math.max(1, Math.round(3 * flip))); }
    for (let i = 0; i < 6 + tier * 6; i++) { const v = (t * (0.35 + (i % 5) * 0.07) + i * 0.137) % 1; x.globalAlpha = (1 - v) * out; x.fillStyle = i % 3 ? col : '#ffffff'; const z = i % 4 ? 1 : 2; x.fillRect(Math.round(cx + Math.sin(i * 2.4 + v * 2) * (18 + (i * 7) % 48)), Math.round(by + 4 - v * 90), z, z); }
  }
  if (q > 0.22 || calm()) { x.globalAlpha = 1; x.save(); const z = Math.min(1, (q - 0.22) / 0.25), k = calm() ? 1 : 0.4 + 0.6 * (1 + 2.7 * (z - 1) ** 3 + 1.7 * (z - 1) ** 2); x.translate(cx, by); x.scale(k, k); x.translate(-cx, -by); drawSkin(x, O.e.k, O.e.i, Math.max(0, q - 0.4), w, by + 12); x.restore(); }
  x.globalAlpha = 1;
}
export function initCrates() {
  $('crates').addEventListener('click', e => { if (e.target.closest('#crOpen')) openCrate(); });
  $('crTap').addEventListener('click', tapCrate);
  $('crUse').addEventListener('click', () => closeCrate(true)); $('crKeep').addEventListener('click', () => closeCrate(false)); $('crNext').addEventListener('click', () => { closeCrate(false); openCrate(); });
  document.addEventListener('cloud', () => { if (!C.open) drawCrates(); });
  document.addEventListener('panelopen', e => { if (e.detail === 'crates') drawCrates(); });
  $('rCrate').addEventListener('click', openCrate); document.addEventListener('cratesleft', resultCrates);
  drawCrates();
}
// On the results screen: the crates you have, to open there and then.
export function resultCrates() { const n = Records.crates || 0, b = $('rCrate'); b.hidden = !n; b.textContent = n > 1 ? `Open a crate (${n})` : 'Open your crate'; }
