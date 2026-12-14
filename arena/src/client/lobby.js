// THE LOBBY: your fighter on show in the middle of the title screen (with room for friends beside you), the
// Customize panel where you make your look, and the Friends panel. Your look and name are saved on this device for
// now; once online play arrives they go with your InspiraPixel account (see PLAN.md, "Online play").

import { CUSTOM, DEFAULT_LOOK, lookFrom } from '../shared/data.js';
import { PLAYTEST } from '../shared/config.js';
import { bodyFrames } from './body.js';
import { ellipse } from './art.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = { dir: 'front', turnT: 0, t: 0, walkT: 0, settings: null, save: null };
const VIEWS = ['front', 'side', 'back'];

export const lookChoices = () => Object.assign({}, DEFAULT_LOOK, L.settings.look || {});

// settings: the saved settings object (gets .look and .name); save(): writes it.
export function initLobby(settings, save) {
  L.settings = settings; L.save = save;
  drawLocker(); drawFriends(); showName(); drawModes(); drawParty();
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
  const slot = () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pslot invite'; b.dataset.panel = 'friends'; b.innerHTML = '<i>+</i><span>Invite</span>'; return b; };
  for (let i = 0; i < left; i++) P.insertBefore(slot(), me);
  for (let i = 0; i < right; i++) P.appendChild(slot());
  P.classList.toggle('many', others > 3);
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
  const name = L.walkT > 0 ? (Math.floor(L.walkT * 6) % 2 ? 'walk' : (set.walk2 ? 'walk2' : 'idle')) : 'idle';
  const fr = set[name] || set.idle, x = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  x.clearRect(0, 0, W, H); x.imageSmoothingEnabled = false;
  // the stage: a soft glow in your outfit colour
  x.globalAlpha = 0.35; ellipse(x, W / 2, H - 14, 22, 6, look.outfit[0]); x.globalAlpha = 0.5; ellipse(x, W / 2, H - 14, 14, 4, '#000'); x.globalAlpha = 1;
  const k = 3, img = fr.n, gw = img.width, gh = img.height;
  const bob = name === 'idle' ? Math.round(Math.sin(performance.now() / 500)) * 0 : 0;
  x.drawImage(img, Math.round(W / 2 - fr.ox * k - k), H - 14 - gh * k + bob, gw * k, gh * k);
}
