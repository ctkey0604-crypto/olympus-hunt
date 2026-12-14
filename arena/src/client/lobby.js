// THE LOBBY: your fighter on show in the middle of the title screen (with room for friends beside you), the
// Customize panel where you make your look, and the Friends panel. Your look and name are saved on this device for
// now; once online play arrives they go with your InspiraPixel account (see PLAN.md, "Online play").

import { CUSTOM, DEFAULT_LOOK, lookFrom } from '../shared/data.js';
import { PLAYTEST } from '../shared/config.js';
import { bodyFrames } from './body.js';
import { ellipse, INK, makeSprite, PAL } from './art.js';
import { setMuted, isMuted } from './audio.js';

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
    else if (b.id === 'lkRandom') {
      const c = {};
      for (const k of Object.keys(CUSTOM)) c[k] = Math.floor(Math.random() * CUSTOM[k].options.length);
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
  for (const el of [...P.querySelectorAll('.invite')]) el.remove();
  const slot = () => {                               // an empty spot: a dark silhouette waiting for a friend
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pslot invite'; b.dataset.panel = 'friends';
    b.innerHTML = '<canvas width="96" height="96"></canvas><span><i>+</i> Invite</span>';
    drawGhost(b.querySelector('canvas'));
    return b;
  };
  for (let i = 0; i < left; i++) P.insertBefore(slot(), me);
  for (let i = 0; i < right; i++) P.appendChild(slot());
  P.classList.toggle('many', others > 3);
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
// The stage the party stands on: a low round dais of stone, its rim lit in your outfit colour.
let stageKey = '';
function drawStage(col) {
  const c = $('stage'); if (!c || stageKey === col) return;
  stageKey = col;
  const x = c.getContext('2d'), W = c.width, H = c.height;
  x.clearRect(0, 0, W, H);
  x.globalAlpha = 0.35; ellipse(x, W / 2, H / 2 + 6, 96, 14, '#000'); x.globalAlpha = 1;
  ellipse(x, W / 2, H / 2 + 3, 94, 14, INK); ellipse(x, W / 2, H / 2 + 3, 93, 13, '#4f4a44');   // the side
  ellipse(x, W / 2, H / 2, 94, 13, INK); ellipse(x, W / 2, H / 2, 93, 12, '#8d8780'); ellipse(x, W / 2, H / 2 - 1, 86, 10, '#a39d91');
  let s = 7;
  for (let i = 0; i < 70; i++) { s = (s * 9301 + 49297) % 233280; const a = (s / 233280) * Math.PI * 2, r = ((s * 7) % 100) / 100; x.fillStyle = i % 3 ? '#8d8780' : '#b8b2a6'; x.fillRect(Math.round(W / 2 + Math.cos(a) * 84 * r), Math.round(H / 2 - 1 + Math.sin(a) * 9 * r), 2, 1); }
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; x.fillStyle = col; x.globalAlpha = 0.55 + 0.45 * ((i % 2) ? 1 : 0); x.fillRect(Math.round(W / 2 + Math.cos(a) * 92), Math.round(H / 2 + Math.sin(a) * 12.5), 2, 1); }
  x.globalAlpha = 1;
}
// Little pixel pictures for the menu buttons.
const UI_ICONS = {
  shirt:   ['.ww...ww.', 'wwww.wwww', 'wwwwwwwww', '.wwwwwww.', '..wwwww..', '..wwwww..', '..wwwww..'],
  friends: ['..ww...ww.', '.wwww.wwww', '.wwww.wwww', '..ww...ww.', '.wwww.wwww', 'wwwwwwwwww', 'wwwwwwwwww'],
  flask:   ['...ww...', '...ww...', '...ww...', '..wwww..', '.wwwwww.', 'wwyyyyww', 'wyyyyyyw', '.wwwwww.'],
  book:    ['wwww.www', 'wWWw.wWw', 'wwww.www', 'wWWw.wWw', 'wwww.www', 'wwwwwwww'],
  gear:    ['...ww...', '.w.ww.w.', '..wwww..', 'wwwWWwww', 'wwwWWwww', '..wwww..', '.w.ww.w.', '...ww...'],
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
    <div class="lk"><span>Your look</span><div class="lkopts"><button type="button" class="word" data-act="look">Start over</button></div></div>
    <div class="lk"><span>Playtest</span><div class="lkopts"><button type="button" class="word" data-act="playtest">Back to normal</button></div></div>
    <p class="hint">Hearthenfell v0.2, an Inspirapixel game. Everything here is saved on this device.</p>`;
}
const showName = () => { $('meName').textContent = (L.settings.name || '').trim() || 'You'; };
export const playerName = () => (L.settings.name || '').trim() || 'You';

function swatch(k, i, opt, on) {
  const col = Array.isArray(opt) ? opt[0] : opt, dark = Array.isArray(opt) ? opt[1] : opt;
  return `<button type="button" class="sw${on ? ' on' : ''}" data-k="${k}" data-i="${i}" style="--c:${col};--d:${dark}" aria-label="${esc(CUSTOM[k].name)} ${i + 1}"></button>`;
}
function drawLocker() {
  const c = lookChoices(), row = (label, html) => `<div class="lk"><span>${esc(label)}</span><div class="lkopts">${html}</div></div>`;
  const words = k => CUSTOM[k].options.map((o, i) => `<button type="button" class="word${c[k] === i ? ' on' : ''}" data-k="${k}" data-i="${i}">${esc(CUSTOM[k].names[i])}</button>`).join('');
  const sws = k => CUSTOM[k].options.map((o, i) => swatch(k, i, o, c[k] === i)).join('');
  $('locker').innerHTML =
    row('Name', `<input id="lkName" type="text" maxlength="12" placeholder="You" value="${esc(L.settings.name || '')}" autocomplete="off" spellcheck="false">`) +
    row('Body', words('body')) + row('Skin', sws('skin')) + row('Hair', words('style')) + row('Hair colour', sws('hair')) +
    row('Eyes', sws('eyes')) + row('Outfit', sws('outfit')) +
    row('Turn', VIEWS.map(v => `<button type="button" class="word${L.dir === v ? ' on' : ''}" data-view="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')) +
    `<div class="lkfoot"><button type="button" id="lkRandom" class="word">Surprise me</button><p class="hint">In a match your tunic shows your team's colour and your outfit colour goes on the trim. Saved on this device; with online play it goes with your InspiraPixel account.</p></div>`;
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
  drawStage(look.outfit[0]);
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
