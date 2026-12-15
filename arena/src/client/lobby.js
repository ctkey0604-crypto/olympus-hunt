// THE LOBBY: your fighter on show in the middle of the title screen (with room for friends beside you), the
// Customize panel where you make your look, and the Friends panel. Your look and name are saved on this device for
// now; once online play arrives they go with your InspiraPixel account (see PLAN.md, "Online play").

import { CUSTOM, DEFAULT_LOOK, lookFrom, unlockLevel } from '../shared/data.js';
import { myLevel } from './menus.js';
import { guideOn, resetGuide } from './guide.js';
import { PLAYTEST } from '../shared/config.js';
import { bodyFrames } from './body.js';
import { ellipse, INK, makeSprite, PAL } from './art.js';
import { setMuted, isMuted, setMusic, isMusicOn } from './audio.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = { dir: 'front', turnT: 0, t: 0, walkT: 0, settings: null, save: null };
const VIEWS = ['front', 'side', 'back'];

export const lookChoices = () => Object.assign({}, DEFAULT_LOOK, L.settings.look || {});

// settings: the saved settings object (gets .look and .name); save(): writes it.
export function initLobby(settings, save) {
  L.settings = settings; L.save = save;
  drawLocker(); drawFriends(); showName(); drawModes(); drawParty(); drawEmblem(); drawSettings(); nextTip(); drawUiIcons();
  $('settingsPanel').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'sound') setMuted(!isMuted());
    else if (b.dataset.act === 'music') setMusic(!isMusicOn());
    else if (b.dataset.act === 'guide') resetGuide();
    else if (b.dataset.act === 'look') { settings.look = null; settings.name = ''; save(); drawLocker(); showName(); }
    else if (b.dataset.act === 'playtest') { settings.pt = {}; save(); if (settings.redrawPlaytest) settings.redrawPlaytest(); drawModes(); drawParty(); }
    drawSettings();
  });
  settings.onPlaytest = () => { drawModes(); drawParty(); };
  // Team size, Fortnite style: Duos, Squads or Sixes (three teams by default; bots fill every empty seat).
  $('modePick').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    settings.pt.teamSize = +b.dataset.n; save(); drawModes(); drawParty();
    if (settings.redrawPlaytest) settings.redrawPlaytest();
  });
  $('locker').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k) { settings.look = Object.assign(lookChoices(), { [b.dataset.k]: +b.dataset.i }); save(); drawLocker(); }
    else if (b.dataset.view) { L.dir = b.dataset.view; L.turnT = 6; drawLocker(); }
    else if (b.id === 'lkRandom') {                  // a random look, from what you've unlocked
      const c = {}, lv = myLevel().level;
      for (const k of Object.keys(CUSTOM)) {
        const open = CUSTOM[k].options.map((o, i) => i).filter(i => unlockLevel(k, i) <= lv);
        c[k] = open[Math.floor(Math.random() * open.length)];
      }
      settings.look = c; save(); drawLocker();
    }
  });
  $('locker').addEventListener('input', e => {
    if (e.target.id !== 'lkName') return;
    settings.name = e.target.value.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 12); save(); showName();
  });
}
const MODES = { 2: 'Duos', 4: 'Squads', 6: 'Sixes' };
const teamSize = () => (L.settings.pt.teamSize !== undefined ? L.settings.pt.teamSize : PLAYTEST.teamSize.def);
const teams = () => (L.settings.pt.teams !== undefined ? L.settings.pt.teams : PLAYTEST.teams.def);
function drawModes() {
  const n = teamSize();
  $('modePick').innerHTML = PLAYTEST.teamSize.choices.map(c => `<button type="button" role="radio" aria-checked="${c === n}" class="${c === n ? 'on' : ''}" data-n="${c}"><b>${MODES[c] || c}</b><small>${c} a team</small></button>`).join('');
  $('modeNote').textContent = `${teams()} teams of ${n} · bots fill the empty seats`;
}
// Room beside you for your party: one Invite slot for each other seat on your team.
function drawParty() {
  const others = Math.max(0, teamSize() - 1), left = Math.floor(others / 2), right = others - left, P = $('party'), me = P.querySelector('.me');
  for (const el of [...P.querySelectorAll('.invite, .pside')]) el.remove();
  // two sides of equal width either side of you (the party is a grid: 1fr, you, 1fr), so you always stand in the middle
  const sideL = document.createElement('div'), sideR = document.createElement('div');
  sideL.className = 'pside l'; sideR.className = 'pside r';
  P.insertBefore(sideL, me); P.appendChild(sideR);
  const slot = () => {                               // an empty spot: a dark silhouette waiting for a friend
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pslot invite'; b.dataset.panel = 'friends';
    b.innerHTML = '<canvas width="96" height="96"></canvas><span><i>+</i> Invite</span>';
    drawGhost(b.querySelector('canvas'));
    return b;
  };
  for (let i = 0; i < left; i++) sideL.appendChild(slot());
  for (let i = 0; i < right; i++) sideR.appendChild(slot());
  P.classList.toggle('many', others > 3);
  L.placeKey = '';
  $('squadName').textContent = { 2: 'Your duo', 4: 'Your squad', 6: 'Your six' }[teamSize()] || 'Your team';
}
// A fighter's shape in shadow, for an empty party spot.
function drawGhost(cv) {
  const fr = bodyFrames(lookFrom(DEFAULT_LOOK)).front.idle, x = cv.getContext('2d'), k = 3, img = fr.n;
  x.imageSmoothingEnabled = false;
  x.globalAlpha = 0.5; ellipse(x, 48, 82, 14, 4, '#000'); x.globalAlpha = 1;
  x.drawImage(img, Math.round(48 - fr.ox * k - k), 82 - img.height * k, img.width * k, img.height * k);
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#1b1410'; x.fillRect(0, 0, 96, 96); x.globalCompositeOperation = 'source-over';
}
// The stage the party stands on: a low round dais of stone, its rim lit in your outfit colour. It's sized to the
// party: centred on you, wide enough that the friend at each end stands on it. Your friends stand a little further
// back than you (higher up the dais), as if in a half circle behind you.
let stageKey = '';
function drawStage(col, W, H) {
  const c = $('stage'), key = col + W + 'x' + H; if (!c || stageKey === key) return;
  stageKey = key; c.width = W; c.height = H;
  const x = c.getContext('2d'), side = 3, cx = W / 2, cy = (H - side - 2) / 2, rx = W / 2 - 1, ry = cy - 1;
  x.clearRect(0, 0, W, H);
  x.globalAlpha = 0.35; ellipse(x, cx, cy + side + 1, rx, ry, '#000'); x.globalAlpha = 1;
  ellipse(x, cx, cy + side, rx, ry, INK); ellipse(x, cx, cy + side, rx - 1, ry - 1, '#4f4a44');   // the side
  ellipse(x, cx, cy, rx, ry, INK); ellipse(x, cx, cy, rx - 1, ry - 1, '#8d8780'); ellipse(x, cx, cy - 1, rx - 7, ry - 2, '#a39d91');
  let sd = 7;
  for (let i = 0; i < W * 0.6; i++) { sd = (sd * 9301 + 49297) % 233280; const a = (sd / 233280) * Math.PI * 2, r = ((sd * 7) % 100) / 100; x.fillStyle = i % 3 ? '#8d8780' : '#b8b2a6'; x.fillRect(Math.round(cx + Math.cos(a) * (rx - 9) * r), Math.round(cy - 1 + Math.sin(a) * (ry - 3) * r), 2, 1); }
  const n = Math.round(W / 4);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; x.fillStyle = col; x.globalAlpha = i % 2 ? 1 : 0.55; x.fillRect(Math.round(cx + Math.cos(a) * (rx - 2)), Math.round(cy + Math.sin(a) * (ry - 1)), 2, 1); }
  x.globalAlpha = 1;
}
const FEET = 82 / 96;                                // where the feet are, down a fighter's canvas
function placeStage(col) {
  const P = $('party'), c = $('stage'), hero = $('meCanvas');
  if (!P || !c || !hero || $('menu').hidden) return;
  const key = innerWidth + 'x' + innerHeight + ':' + P.querySelectorAll('.invite').length + ':' + col + ':' + Math.floor(performance.now() / 1000);
  if (key === L.placeKey) return;
  L.placeKey = key;
  const pr = P.getBoundingClientRect(), hr = hero.getBoundingClientRect();
  if (!hr.width) return;
  const cx = hr.left + hr.width / 2 - pr.left, feet = hr.top + hr.height * FEET - pr.top;
  let half = hr.width * 0.36;
  const slots = [...P.querySelectorAll('.invite')].map(el => {
    const r = el.querySelector('canvas').getBoundingClientRect(), dy = +(el.dataset.dy || 0);
    const mid = r.left + r.width / 2 - pr.left;
    half = Math.max(half, Math.abs(mid - cx) + r.width * 0.24);
    return { el, feet: r.top - dy + r.height * FEET - pr.top };
  });
  half = Math.round(half + Math.max(10, hr.width * 0.04));
  const ry = Math.max(16, Math.round(Math.min(half * 0.15, hr.width * 0.26)));   // the dais's depth
  const px = Math.max(2, Math.round(hr.width / 96 * 1.5));                       // one dais pixel, in screen pixels
  const centre = feet - ry * 0.3;                     // you stand a little in front of the middle
  for (const s of slots) { const dy = Math.round(centre - ry * 0.12 - s.feet); s.el.dataset.dy = dy; s.el.style.transform = `translateY(${dy}px)`; }
  const W = Math.round((half * 2) / px), H = Math.round((ry * 2) / px) + 6;
  drawStage(col, W, H);
  Object.assign(c.style, { left: Math.round(cx - half) + 'px', top: Math.round(centre - ry) + 'px', width: W * px + 'px', height: H * px + 'px' });
}
// Little pixel pictures for the menu buttons.
const UI_ICONS = {
  shirt:   ['.ww...ww.', 'wwww.wwww', 'wwwwwwwww', '.wwwwwww.', '..wwwww..', '..wwwww..', '..wwwww..'],
  friends: ['..ww...ww.', '.wwww.wwww', '.wwww.wwww', '..ww...ww.', '.wwww.wwww', 'wwwwwwwwww', 'wwwwwwwwww'],
  flask:   ['...ww...', '...ww...', '...ww...', '..wwww..', '.wwwwww.', 'wwyyyyww', 'wyyyyyyw', '.wwwwww.'],
  book:    ['wwww.www', 'wWWw.wWw', 'wwww.www', 'wWWw.wWw', 'wwww.www', 'wwwwwwww'],
  gear:    ['...ww...', '.w.ww.w.', '..wwww..', 'wwwWWwww', 'wwwWWwww', '..wwww..', '.w.ww.w.', '...ww...'],
  full:    ['www..www', 'w......w', 'w......w', '........', '........', 'w......w', 'w......w', 'www..www'],
  exit:    ['..w..w..', '..w..w..', 'www..www', '........', '........', 'www..www', '..w..w..', '..w..w..'],
};
function drawUiIcons() {
  for (const img of document.querySelectorAll('img[data-ui]')) {
    const rows = UI_ICONS[img.dataset.ui]; if (!rows) continue;
    img.src = makeSprite(rows, Object.assign({}, PAL, { w: '#e8dcc4', W: '#8f8470', y: '#ebc152' })).toDataURL();
  }
}
// The Hearth, as the game's emblem: a stone ring with flames in the three team colours.
function drawEmblem() {
  const c = $('emblem'), x = c.getContext('2d');
  x.clearRect(0, 0, 24, 24);
  ellipse(x, 12, 19, 10, 4, INK); ellipse(x, 12, 19, 9, 3, '#77716a'); ellipse(x, 12, 18, 6, 2, '#2a1e19');
  const tongue = (cx, h, cols) => { for (let k = 0; k < h; k++) { const w = Math.max(1, Math.round((h - k) / 3)); x.fillStyle = k < 2 ? cols[0] : k < h - 3 ? cols[1] : cols[2]; x.fillRect(cx - (w >> 1), 18 - k, w, 1); } };
  x.fillStyle = INK;
  tongue(8, 10, ['#b8261c', '#ff5a3c', '#ffd2a8']); tongue(16, 11, ['#1f4fb0', '#4f9cff', '#d8f0ff']); tongue(12, 15, ['#c08a10', '#ffd23f', '#fff6c8']);
}
// Tips along the bottom, one at a time.
const TIPS = [
  'Punch trees for wood in the first two minutes: nobody can hurt a Hearth yet.',
  'Build an Armory: your team comes back with weapons, and you can swap weapons there.',
  'A Lumber mill or Quarry gives your whole team wood or stone every 10 seconds.',
  'Putting out an enemy Hearth is worth 25 points. Doors are the weak spot.',
  'Roll through an attack: for a moment nothing can hurt you.',
  'Tap one of your pieces in build mode to upgrade it or take it down.',
  'An Outpost lets your team come back closer to the fight.',
  'Firebombs burn wooden walls down fast. Stone takes longer.',
];
let tipI = Math.floor(Math.random() * TIPS.length);
function nextTip() {
  const el = $('tip'); if (!el) return;
  el.classList.remove('show'); void el.offsetWidth;
  el.textContent = 'Tip: ' + TIPS[tipI++ % TIPS.length]; el.classList.add('show');
  setTimeout(nextTip, 7000);
}
function drawSettings() {
  $('settingsPanel').innerHTML = `
    <div class="lk"><span>Sound</span><div class="lkopts"><button type="button" class="word${isMuted() ? '' : ' on'}" data-act="sound">${isMuted() ? 'Off' : 'On'}</button><small class="hint">M mutes during a match</small></div></div>
    <div class="lk"><span>Music</span><div class="lkopts"><button type="button" class="word${isMusicOn() ? ' on' : ''}" data-act="music">${isMusicOn() ? 'On' : 'Off'}</button></div></div>
    <div class="lk"><span>First-match guide</span><div class="lkopts"><button type="button" class="word${guideOn() ? ' on' : ''}" data-act="guide" ${guideOn() ? 'disabled' : ''}>${guideOn() ? 'On' : 'Show it again'}</button></div></div>
    <div class="lk"><span>Your look</span><div class="lkopts"><button type="button" class="word" data-act="look">Start over</button></div></div>
    <div class="lk"><span>Playtest</span><div class="lkopts"><button type="button" class="word" data-act="playtest">Back to normal</button></div></div>
    <p class="hint">Everything here is saved on this device.</p>`;
}
const showName = () => { $('meName').textContent = (L.settings.name || '').trim() || 'You'; };
export const playerName = () => (L.settings.name || '').trim() || 'You';

// A choice you haven't reached the level for shows a lock and the level it opens at.
const locked = (k, i) => { const L = unlockLevel(k, i); return L > myLevel().level ? L : 0; };
function swatch(k, i, opt, on) {
  const col = Array.isArray(opt) ? opt[0] : opt, dark = Array.isArray(opt) ? opt[1] : opt, L = locked(k, i);
  const name = CUSTOM[k].names ? CUSTOM[k].names[i] : `${CUSTOM[k].name} ${i + 1}`;
  return `<button type="button" class="sw${on ? ' on' : ''}${L ? ' locked' : ''}" ${L ? `disabled title="Unlocks at level ${L}"` : ''} data-k="${k}" data-i="${i}" style="--c:${col};--d:${dark}" aria-label="${esc(name)}${L ? `, unlocks at level ${L}` : ''}">${L ? `<small>${L}</small>` : ''}</button>`;
}
export function drawLocker() {
  const c = lookChoices(), row = (label, html) => `<div class="lk"><span>${esc(label)}</span><div class="lkopts">${html}</div></div>`;
  const words = k => CUSTOM[k].options.map((o, i) => { const L = locked(k, i); return `<button type="button" class="word${c[k] === i ? ' on' : ''}${L ? ' locked' : ''}" ${L ? 'disabled' : ''} data-k="${k}" data-i="${i}">${esc(CUSTOM[k].names[i])}${L ? `<small>Lv ${L}</small>` : ''}</button>`; }).join('');
  const sws = k => CUSTOM[k].options.map((o, i) => swatch(k, i, o, c[k] === i)).join('');
  $('locker').innerHTML =
    row('Name', `<input id="lkName" type="text" maxlength="12" placeholder="You" value="${esc(L.settings.name || '')}" autocomplete="off" spellcheck="false">`) +
    row('Body', words('body')) + row('Skin', sws('skin')) + row('Hair', words('style')) + row('Hair colour', sws('hair')) +
    row('Eyes', sws('eyes')) + row('Outfit', sws('outfit')) + row('Headwear', words('hat')) +
    row('Turn', VIEWS.map(v => `<button type="button" class="word${L.dir === v ? ' on' : ''}" data-view="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')) +
    `<div class="lkfoot"><button type="button" id="lkRandom" class="word">Surprise me</button><p class="hint">Play matches to level up: new headwear, hair and outfit colours unlock as you go. In a match your tunic shows your team's colour and your outfit colour goes on the trim. Saved on this device; with online play it goes with your InspiraPixel account.</p></div>`;
}
function drawFriends() {
  $('friends').innerHTML = `
    <h3>Your party</h3>
    <p>Just you for now. Friends who join your party play on your team, and bots fill every other seat.</p>
    <h3>Friends</h3>
    <p>Online play is on its way. You'll sign in with your <b>InspiraPixel account</b> (the same one as Olympus Hunt), add friends by name, and invite them into your party with a link or from this list.</p>
    <div class="frbtns"><button type="button" class="word" disabled>Sign in</button><button type="button" class="word" disabled>Copy invite link</button></div>
    <p class="hint">Coming with online play.</p>`;
}

// Every frame while the lobby shows: your fighter, idling on a little stage, now and then turning or taking a step.
export function drawLobby(dt) {
  const cv = $('meCanvas'); if (!cv || !L.settings) return;
  L.t += dt;
  if (L.turnT > 0) L.turnT -= dt;
  else if (L.t > 4) { L.t = 0; L.dir = VIEWS[(VIEWS.indexOf(L.dir) + 1) % 3]; L.walkT = 1.2; }   // a slow turn every few seconds
  if (L.walkT > 0) L.walkT -= dt;
  const look = lookFrom(lookChoices()), F = bodyFrames(look), set = F[L.dir];
  placeStage(look.outfit[0]);
  const name = L.walkT > 0 ? (Math.floor(L.walkT * 6) % 2 ? 'walk' : (set.walk2 ? 'walk2' : 'idle')) : 'idle';
  const fr = set[name] || set.idle, x = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  x.clearRect(0, 0, W, H); x.imageSmoothingEnabled = false;
  // the stage: a soft glow in your outfit colour
  x.globalAlpha = 0.5; ellipse(x, W / 2, H - 14, 14, 4, '#000'); x.globalAlpha = 1;
  const k = 3, img = fr.n, gw = img.width, gh = img.height;
  const bob = name === 'idle' ? Math.round(Math.sin(performance.now() / 500)) * 0 : 0;
  x.drawImage(img, Math.round(W / 2 - fr.ox * k - k), H - 14 - gh * k + bob, gw * k, gh * k);
}
