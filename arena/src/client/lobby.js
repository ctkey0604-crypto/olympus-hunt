// THE LOBBY: your own fort in the evening (fort.js), you and your party round the fire; what you wear (Customize) and the Friends page. Your look and name are saved
// on this device, and with your InspiraPixel account once you're signed in.

import { drawFort, fortView, fortSpot, aim, Fort, SEATS } from './fort.js';
import { skinTabs, skinTab, skinTiles, skinsShown, anyNewSkin, newHead, wear, crateSign } from './crates.js';
import { CUSTOM, DEFAULT_LOOK, lookFrom, unlockLevel, UNLOCKS, RARITY } from '../shared/data.js';
import { CRATE_LEVELS } from '../shared/progress.js';
import { myLevel, topLevel, Dev } from './menus.js';
import { drawSettings } from './settings.js';
import { guideOn } from './guide.js';
import { PLAYTEST } from '../shared/config.js';
import { bodyFrames } from './body.js';
import { ellipse, INK, makeSprite, PAL, flameURL } from './art.js';
import { chatMode, setChatMode, showPartyChat, partySounds } from './chatbox.js';
import { ITCH, HOME, APP, SELF, GUEST, copyText } from './itch.js';
import { Cloud, cloudLine, syncSave } from './cloud.js';
import { Net, Acct, checkOnline, newRoomCode, joinRoom, leaveRoom, send, iLead, signedIn, startAccount, searchNames, addFriend, answerFriend, removeFriend, inviteFriend, forgetProfile } from './online.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = { dir: 'fdiag', turnT: 0, t: 0, settings: null, save: null, lkTab: 'hat', tryOn: null };
const VIEWS = ['front', 'fdiag', 'side', 'bdiag', 'back', 'bdiag-', 'side-', 'fdiag-'];   // the turn on the stage: all the way round, an eighth at a time (-: the other side, the same picture flipped)

export const lookChoices = () => Object.assign({}, DEFAULT_LOOK, L.settings.look || {});

// settings: the saved settings object (gets .look and .name); save(): writes it.
export function initLobby(settings, save) {
  L.settings = settings; L.save = save; document.documentElement.style.setProperty('--flame', flameURL('#c08a10', '#ffd23f', '#fff6c8'));   // (beside the word you're on: style.css)
  L.startOver = () => { settings.look = null; settings.name = ''; save(); drawLocker(); showName(); }; L.plainRules = () => { settings.pt = {}; save(); if (settings.redrawPlaytest) settings.redrawPlaytest(); drawModes(); drawParty(); };   // (Settings' buttons)
  $('shade').addEventListener('click', e => { if (Fort.view !== 'look' || e.clientX > innerWidth * 0.38) return; L.dir = VIEWS[(VIEWS.indexOf(L.dir) + 1) % VIEWS.length]; L.turnT = 6; });   // (a click on you turns you round)
  $('meName').addEventListener('click', () => { if ($('meName').classList.contains('pick')) setTimeout(() => { const i = $('lkName'); if (i) i.focus(); }, 60); });
  drawLocker(); drawFriends(); showName(); drawModes(); drawParty(); drawEmblem(); drawSettings(); drawUiIcons();
  $('friends').addEventListener('click', e => { const b = e.target.closest('[data-net]'); if (b) netAction(b.dataset.net, b.dataset.name); });
  $('friends').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'frName') { hideSug(); netAction('add'); } else if (e.key === 'Enter' && e.target.id === 'joinCode') netAction('join'); else if (e.key === 'Escape') hideSug(); });
  // As you type a name: the closest names of people who've played, to tap (it fills the box; then Add)
  let sugT = 0, sugQ = '';
  $('friends').addEventListener('input', e => {
    if (e.target.id !== 'frName') return;
    clearTimeout(sugT);
    const q = e.target.value.trim();
    if (!q) { hideSug(); return; }
    sugT = setTimeout(async () => {
      sugQ = q; const names = await searchNames(q).catch(() => []);
      const box = $('frSug'); if (!box || sugQ !== q || ($('frName').value || '').trim() !== q) return;
      box.innerHTML = names.map(n => `<button type="button" role="option" data-net="pick" data-name="${esc(n.name)}">${esc(n.name)}${n.friend ? '<small>friend</small>' : ''}</button>`).join('');
      box.hidden = !names.length;
    }, 180);
  });
  Acct.on.change = () => { showName(); drawSettings(true); if (!document.activeElement || document.activeElement.id !== 'frName') drawFriends(); };
  document.addEventListener('cratesleft', () => drawLocker());      // (one was opened: its skin is here now)
  document.addEventListener('cloud', e => { drawSettings(true); if (e.detail === 'new') { drawLocker(); showName(); } });   // (your account's save came in)
  settings.onPlaytest = () => { drawModes(); drawParty(); };
  // Team size, Fortnite style: Duos, Squads or Sixes (three teams by default; bots fill every empty seat).
  $('modePick').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (Net.room) { if (iLead()) send({ t: 'size', n: +b.dataset.n }); return; }   // in a room the leader picks for everyone
    settings.pt.teamSize = +b.dataset.n; save(); drawModes(); drawParty();
    if (settings.redrawPlaytest) settings.redrawPlaytest();
  });
  $('locker').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) { L.lkTab = b.dataset.tab; L.tryOn = null; drawLocker(); }
    else if (b.dataset.k && b.classList.contains('locked')) {   // not yours yet: try it on for a few seconds
      L.tryOn = { k: b.dataset.k, i: +b.dataset.i, until: performance.now() + 4500 }; L.dir = 'front'; L.turnT = 5; drawLocker();
    }
    else if (b.dataset.ck) { wear(b.dataset.ck, +b.dataset.ci); L.tryOn = null; drawLocker(); }
    else if (b.dataset.k) { settings.look = Object.assign(lookChoices(), { [b.dataset.k]: +b.dataset.i }, b.dataset.k === 'hat' ? { head: 0 } : {}); L.tryOn = null; save(); drawLocker(); }
    else if (b.dataset.view) { L.dir = b.dataset.view; L.turnT = 6; drawLocker(); }
    else if (b.id === 'lkRandom') {                  // a random look, from what you've unlocked
      const c = {}, lv = topLevel();
      for (const k of Object.keys(CUSTOM)) {
        const open = CUSTOM[k].options.map((o, i) => i).filter(i => unlockLevel(k, i) <= lv);
        c[k] = open[Math.floor(Math.random() * open.length)];
      }
      settings.look = Object.assign({}, settings.look || {}, c, { head: 0 }); save(); drawLocker();   // (the rest from crates stays on)
    }
  });
  $('crates').addEventListener('click', e => { const b = e.target.closest('[data-road]'); if (!b) return; const [k, i] = b.dataset.road.split(':'); L.lkTab = CLOTHES.find(t => t.parts.some(p => p[0] === k)).id;   // (a prize on the road: over to Customize, trying it on)
    document.querySelector('.lobby-nav [data-panel="locker"]').click(); if (unlockLevel(k, +i) > topLevel()) { L.tryOn = { k, i: +i, until: performance.now() + 4500 }; L.dir = 'front'; L.turnT = 5; } drawLocker(); });
  $('locker').addEventListener('input', e => {
    if (e.target.id !== 'lkName') return;
    settings.name = e.target.value.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 12); save(); showName();
  });
}
const hideSug = () => { const b = $('frSug'); if (b) { b.hidden = true; b.innerHTML = ''; } };
const MODES = { 2: 'Duos', 4: 'Squads', 6: 'Sixes' };
const teamSize = () => (L.settings.pt.teamSize !== undefined ? L.settings.pt.teamSize : PLAYTEST.teamSize.def);
function drawModes() {
  const R = Net.room, lead = !R || iLead(), n = R ? R.size : teamSize();
  $('modePick').innerHTML = PLAYTEST.teamSize.choices.map(c => `<button type="button" role="radio" aria-checked="${c === n}" class="${c === n ? 'on' : ''}" data-n="${c}" ${lead ? '' : 'disabled'}><b>${MODES[c] || c}</b></button>`).join('');
  if (R) {
    const host = R.people.find(p => p.leader);
    $('modeNote').textContent = `Your party of ${R.people.length}. Bots fill the rest`;
    $('playBtn').textContent = R.phase === 'match' ? 'Join the match' : lead ? 'Play' : `Waiting for ${host ? host.name : 'the leader'}`;
    $('playBtn').disabled = !lead && R.phase !== 'match';
  } else {
    $('modeNote').textContent = guideOn() ? 'Your first match shows you how to play' : '';
    $('playBtn').textContent = 'Play'; $('playBtn').disabled = false;
  }
}
// The room changed (someone came or went, the leader picked a team size): redraw the stage, the panel and Play.
export function showRoom() {
  drawModes(); drawParty(); drawFriends();
  const away = !!(Net.room && Net.room.auto) || (!Net.room && !!(Net.party || Net.ws));   // in a match, or between your party's room and one
  partySounds(Net.room, away); showPartyChat(Net.room, away);
}
// Who's round the fire: you, and the friends in your party, in their own looks (made once each: lookFrom).
let folk = [], known = new Set();
function drawParty() {
  const others = Net.room ? Net.room.people.filter(p => p.pid !== Net.you).slice(0, SEATS.length - 1) : [], full = others.length >= (Net.room ? Net.room.size : teamSize()) - 1, key = JSON.stringify([full, others.map(p => [p.pid, p.name, p.look, p.leader])]);
  if (key === L.partyKey) return; L.partyKey = key;
  folk = others.map((p, i) => ({ name: p.name, leader: p.leader, look: lookFrom(Object.assign({}, DEFAULT_LOOK, p.look || {})), aura: (p.look || {}).aura | 0, seat: i + 1, id: 'p' + p.pid, isNew: !known.has(p.pid) })); known = new Set(others.map(p => p.pid));
  // names under feet; a free place by the fire asks for a friend (one place: the rest would only be clutter)
  $('spots').innerHTML = folk.map(p => `<b data-seat="${p.seat}"${p.isNew ? ' class="came"' : ''}>${p.leader ? '<i>♦</i> ' : ''}${esc(p.name)}</b>`).join('') + (full ? '' : `<button type="button" class="add" data-panel="friends" data-seat="${folk.length + 1}">Invite</button>`);
  placeSpots();
}
let spotsFor = '';
function placeSpots() {
  const z = parseFloat($('menu').style.getPropertyValue('--z')) || 1; spotsFor = [innerWidth, innerHeight, Fort.view, Fort.px].join();
  for (const el of $('spots').children) { const [dx, dy] = SEATS[+el.dataset.seat], p = fortSpot(dx, el.className === 'add' ? dy - 26 : dy + 5); el.style.left = Math.round(p.x / z) + 'px'; el.style.top = Math.round(p.y / z) + 'px'; }
}
// Little pixel pictures for the menu buttons.
const UI_ICONS = {
  crate:   ['wwwwwwwww', 'w.......w', 'wwwwwwwww', 'w..www..w', 'w..w.w..w', 'w..www..w', 'wwwwwwwww'],
  shirt:   ['.ww...ww.', 'wwww.wwww', 'wwwwwwwww', '.wwwwwww.', '..wwwww..', '..wwwww..', '..wwwww..'],
  person:  ['..www..', '..www..', '..www..', '...w...', '.wwwww.', 'wwwwwww', 'wwwwwww'],
  friends: ['..ww...ww.', '.wwww.wwww', '.wwww.wwww', '..ww...ww.', '.wwww.wwww', 'wwwwwwwwww', 'wwwwwwwwww'],
  flask:   ['...ww...', '...ww...', '...ww...', '..wwww..', '.wwwwww.', 'wwyyyyww', 'wyyyyyyw', '.wwwwww.'],
  book:    ['wwww.www', 'wWWw.wWw', 'wwww.www', 'wWWw.wWw', 'wwww.www', 'wwwwwwww'],
  gear:    ['...ww...', '.w.ww.w.', '..wwww..', 'wwwWWwww', 'wwwWWwww', '..wwww..', '.w.ww.w.', '...ww...'],
  full:    ['www..www', 'w......w', 'w......w', '........', '........', 'w......w', 'w......w', 'www..www'],
  dice:    ['wwwwwww', 'wWwwwWw', 'wwwwwww', 'wwwWwww', 'wwwwwww', 'wWwwwWw', 'wwwwwww'],
  chat:    ['.wwwwwww.', 'wwwwwwwww', 'wwWwWwWww', 'wwwwwwwww', '.wwwwwww.', '..ww.....', '.w.......'],
  exit:    ['..w..w..', '..w..w..', 'www..www', '........', '........', 'www..www', '..w..w..', '..w..w..'],
};
function drawUiIcons() {
  for (const img of document.querySelectorAll('img[data-ui]')) {
    const rows = UI_ICONS[img.dataset.ui]; if (!rows) continue;
    img.src = makeSprite(rows, Object.assign({}, PAL, { w: '#e8dcc4', W: '#8f8470', y: '#ebc152' })).toDataURL();
  }
}
// The Hearth, as the game's emblem: a stone ring with flames in the three team colours.
// c: the canvas (24 wide; taller ones get room above for embers). t: a time in seconds, for flickering flames.
export function drawEmblem(c = $('emblem'), t = 0) {
  const x = c.getContext('2d'), oy = c.height - 24;
  x.clearRect(0, 0, c.width, c.height);
  ellipse(x, 12, 19 + oy, 10, 4, INK); ellipse(x, 12, 19 + oy, 9, 3, '#77716a'); ellipse(x, 12, 18 + oy, 6, 2, '#2a1e19');
  const flick = k => (t ? Math.round((Math.sin(t * 7 + k * 2.1) + Math.sin(t * 11.3 + k * 4)) * 0.8) : 0);
  const tongue = (cx, h, cols) => { for (let k = 0; k < h; k++) { const w = Math.max(1, Math.round((h - k) / 3)); x.fillStyle = k < 2 ? cols[0] : k < h - 3 ? cols[1] : cols[2]; x.fillRect(cx - (w >> 1), 18 + oy - k, w, 1); } };
  tongue(8, 10 + flick(0), ['#b8261c', '#ff5a3c', '#ffd2a8']); tongue(16, 11 + flick(1), ['#1f4fb0', '#4f9cff', '#d8f0ff']); tongue(12, 15 + flick(2), ['#c08a10', '#ffd23f', '#fff6c8']);
  if (t && oy > 0) for (let i = 0; i < 6; i++) {         // embers drifting up, one in each team's colour in turn
    const p = (t * 0.45 + i / 6) % 1, ex = 12 + Math.round(Math.sin(i * 2.4 + t * 1.7) * (3 + p * 4)), ey = Math.round(16 + oy - 6 - p * (oy + 8));
    x.globalAlpha = 1 - p; x.fillStyle = ['#ff5a3c', '#ffd23f', '#4f9cff'][i % 3]; x.fillRect(ex, ey, 1, 1);
  }
  x.globalAlpha = 1;
}
// Tips, one at a time, while you wait for a match.
const TIPS = [
  'Punch trees for wood in the first two minutes: nobody can hurt a Hearth yet.',
  'In build mode, walk along your walls pressing 1 (or tapping Place): the walls carry on and close up by themselves.',
  'Build an Armory: your whole team gets weapons at once. Upgrade it and they all get better.',
  'A Lumber mill gives your whole team wood and mends your wooden walls. A Quarry does the same for stone.',
  'Putting out an enemy Hearth is worth 25 points. Doors are the weak spot.',
  'Roll through an attack: for a moment nothing can hurt you.',
  'Tap one of your pieces in build mode to upgrade it or take it down.',
  'Build an Outpost near an enemy fort: your team comes back right there for the raid.',
  'Push into an enemy fort and keep at it: your teammates will come and help.',
  'Firebombs burn wooden walls down fast. Stone takes longer.',
  'Save up wood, stone and coins, and buy a Golem from Build. Then climb in and drive it.',
  'A Golem can hardly turn just after a slam. Get behind it and hit the crystal on its back.',
  'A Mortar lobs burning shells over any wall. Build one anywhere, walk up to it and get on.',
  'A Mortar wears walls down, wood faster than stone, but it can’t put out a Hearth: someone has to go in.',
  'Being shelled? Find the mortar and go for whoever is using it: it can’t hit anyone right beside it.',
  'Turrets are the answer to a Golem. One slows an attack down; two stop most of them.',
];
let tipI = Math.floor(Math.random() * TIPS.length);
export function nextTip() { const el = $('tip'); if (el) el.textContent = TIPS[tipI++ % TIPS.length]; }
// Your name under your fighter; with none yet (not signed in, none picked), an invitation to pick one (opens Customize).
const showName = () => {
  const n = (L.settings.name || '').trim() || Acct.name, el = $('meName');
  el.textContent = n || 'Pick a name'; el.classList.toggle('pick', !n);
  if (n) delete el.dataset.panel; else el.dataset.panel = 'locker';
};
export const startOver = () => L.startOver();
export const plainRules = () => L.plainRules();
export const playerName = () => (L.settings.name || '').trim() || Acct.name || GUEST;   // signed in: your account name, unless you picked one

// Customize's pictures: you, head and shoulders, wearing one choice (cached).
const PORTRAITS = new Map();
function portrait(c, k, i, s = 3) {                   // your fighter from the waist up, with choice i of k, s screen pixels a pixel
  const look = lookFrom(Object.assign({}, c, { [k]: i }, k === 'hat' ? { head: 0 } : k === 'style' || k === 'hair' ? { hat: 0, head: 0 } : {})), all = k === 'outfit' || k === 'body', key = s + k + JSON.stringify(look);   // (hair without the hat over it, clothes with the legs)
  if (PORTRAITS.has(key)) return PORTRAITS.get(key);
  const fr = bodyFrames(look).front.idle, img = fr.n, h = all ? img.height : Math.max(8, img.height - 9);   // head and shoulders, or all of you
  const cv = document.createElement('canvas'); cv.width = (img.width + 2) * s; cv.height = (h + 1) * s;
  const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
  x.drawImage(img, 0, 0, img.width, h, s, s, img.width * s, h * s);
  const url = cv.toDataURL(); if (PORTRAITS.size > 400) PORTRAITS.clear(); PORTRAITS.set(key, url);
  return url;
}
// Customize: everything you can wear. Clothes first (levels open them), then what comes out of crates (skinTab, in crates.js).
// Each piece is a picture of you wearing it: gold and a tick for what you wear, a lock and its level for what you haven't
// reached (tap it to try it on for a few seconds), NEW for what you've just unlocked; a strip underneath in its rarity.
const CLOTHES = [
  { id: 'hat', name: 'Headwear', parts: [['hat', 'tiles']] },
  { id: 'style', name: 'Hair', parts: [['style', 'tiles'], ['hair', 'colours', 'Color']] },
  { id: 'outfit', name: 'Outfit', parts: [['outfit', 'tiles']] },
  { id: 'body', name: 'Body', parts: [['body', 'tiles'], ['skin', 'colours', 'Skin'], ['eyes', 'colours', 'Eyes']] },
];
const allTabs = () => [...CLOTHES, ...skinTabs()];
const tabNow = () => { const T = allTabs(); return T.find(t => t.id === L.lkTab) || T[0]; };
const pieceName = (k, i) => (CUSTOM[k].names ? CUSTOM[k].names[i] : `${CUSTOM[k].name} ${i + 1}`);
const UNLOCKABLE = Object.entries(UNLOCKS).flatMap(([k, lvs]) => lvs.map((lv, i) => ({ k, i, lv })).filter(u => u.lv > 1));
// The sign over what levels give, the same everywhere: a gold badge. (Crates have theirs in crates.js: crateSign.)
const levelSign = says => `<h4 class="sign lv"><i class="lvb">${myLevel().level}</i>Level rewards<small>${says}</small></h4>`;
// The road of level rewards, on the Rewards page: every level that gives something, what it is, and a crate at every third.
function drawRoad() {
  const el = $('road'); if (!el) return; const lvNow = topLevel(), M = myLevel(), c = lookChoices(), at = M.level + M.into / M.need, last = Math.max(...UNLOCKABLE.map(u => u.lv));
  el.innerHTML = Array.from({ length: last - 1 }, (_, n) => {
    const lv = n + 2, U = UNLOCKABLE.filter(u => u.lv === lv), crate = lv % CRATE_LEVELS === 0, got = lv <= lvNow, next = lv === Math.floor(at) + 1, k = Math.max(0, Math.min(1, at - lv + 1));
    return `<li class="${got ? 'got' : ''}${next ? ' next' : ''}${U.length ? ' prize' : ''}">${U.map(u => `<button type="button" data-road="${u.k}:${u.i}" aria-label="${esc(pieceName(u.k, u.i))}, level ${lv}"><img src="${portrait(c, u.k, u.i, 3)}" alt=""><span>${esc(pieceName(u.k, u.i))}</span></button>`).join('')}<u style="--p:${Math.round(k * 100)}%"></u><i class="lvb${got ? '' : ' far'}">${lv}</i>${crate ? '<i class="cratepic" title="and a crate"></i>' : ''}</li>`;
  }).join('');
}
document.addEventListener('drawroad', drawRoad);
const seenKey = (k, i) => k + ':' + i;
const isNew = (k, i) => { const lv = unlockLevel(k, i); return lv > 1 && lv <= topLevel() && !(L.settings.seen || []).includes(seenKey(k, i)); };
export const anyNew = () => UNLOCKABLE.some(u => isNew(u.k, u.i));
export function drawLocker() {
  const c = lookChoices(), lvNow = topLevel(), ps = matchMedia('(max-height: 500px)').matches ? 3 : 4;   // (whole-pixel pictures: 4x, 3x on a phone)
  const tab = tabNow();
  // Every piece says how you get it: a level's badge (gold once it's yours), or nothing for what everybody has from the start.
  const tile = (k, i, kind) => {
    const lv = unlockLevel(k, i), lock = lv > lvNow ? lv : 0, on = c[k] === i && !(k === 'hat' && c.head), trying = L.tryOn && L.tryOn.k === k && L.tryOn.i === i, nw = !lock && isNew(k, i);
    const o = CUSTOM[k].options[i], col = Array.isArray(o) ? o : [o, o], name = pieceName(k, i);
    const pic = kind === 'tiles' ? `<img src="${portrait(c, k, i, ps)}" alt="">` : `<i class="chip" style="--c:${col[0]};--d:${col[1]}"></i>`;
    return `<button type="button" class="tile ${kind === 'tiles' ? 'pic' : 'col'}${on ? ' on' : ''}${lock ? ' locked' : ''}${trying ? ' trying' : ''}${nw ? ' new' : ''}" data-k="${k}" data-i="${i}"` +
      ` aria-label="${esc(name)}${on ? ', wearing' : ''}${lock ? `, yours at level ${lock}` : ''}">` +
      `${pic}${lv > 1 ? `<i class="lvb${lock ? ' far' : ''}">${lv}</i>` : ''}<span>${esc(name)}</span>${lock ? `<small>Reach level ${lock}</small>` : ''}${nw ? '<strong>New</strong>' : ''}</button>`;
  };
  const part = ([k, kind, label]) => {
    const all = CUSTOM[k].options.map((o, i) => i), won = all.filter(i => unlockLevel(k, i) > 1).sort((a, b) => unlockLevel(k, a) - unlockLevel(k, b)), start = all.filter(i => unlockLevel(k, i) <= 1), grid = l => `<div class="lkgrid ${kind}">${l.map(i => tile(k, i, kind)).join('')}</div>`;
    return `<section class="lkpart">${label ? `<h4>${esc(label)}</h4>` : ''}${grid(start)}</section>` + (won.length ? `<section class="lkpart">${levelSign(`${won.filter(i => unlockLevel(k, i) <= lvNow).length} of ${won.length}`)}${grid(won)}</section>` : '') + (k === 'hat' ? `<section class="lkpart">${crateSign('head')}${skinTiles('head', true, i => portrait(c, 'head', i, ps)) ? `<div class="lkgrid tiles">${skinTiles('head', true, i => portrait(c, 'head', i, ps))}</div>` : ''}</section>` : '');
  };
  $('locker').innerHTML =
    `<div class="lkname"><input id="lkName" type="text" maxlength="12" placeholder="${esc(Acct.name || 'Your name')}" value="${esc(L.settings.name || '')}" autocomplete="off" spellcheck="false" aria-label="Your name"><button type="button" id="lkRandom" class="word" title="A random look from what you have"><img data-ui="dice" alt="">Surprise me</button></div>` +
    `<div class="lktabs" role="tablist">${allTabs().map(t => {
      const nw = t.crate ? t.fresh : (t.id === 'hat' && newHead()) || t.parts.some(([k]) => CUSTOM[k].options.some((o, i) => isNew(k, i)));
      return `<button type="button" role="tab" aria-selected="${t.id === tab.id}" class="${t.id === tab.id ? 'on' : ''}" data-tab="${t.id}">${esc(t.name)}${nw ? '<i class="newdot" aria-label="new"></i>' : ''}</button>`;
    }).join('')}</div><div class="lkpage">` +
    (tab.crate ? skinTab(tab.id) : tab.parts.map(part).join('') + (tab.id === 'outfit' ? '<p class="hint lkhint">In a match you wear your team’s color, with your outfit on the trim.</p>' : '')) + '</div>';
  drawUiIcons();
  if (lockerOpen()) markSeen();
  const navB = document.querySelector('.lobby-nav [data-panel="locker"]');
  if (navB) navB.classList.toggle('hasnew', anyNew() || anyNewSkin());
}
const lockerOpen = () => { const p = $('lobbyPanel'); return p && !p.hidden && p.dataset.open === 'locker'; };
// What's new in the tab you're looking at has now been seen (its badge stays until the panel is next drawn).
function markSeen() {
  const tab = tabNow(), seen = new Set(L.settings.seen || []);
  if (tab.crate) { skinsShown(tab.id); return; }
  if (tab.id === 'hat') skinsShown('head');
  let changed = false;
  for (const [k] of tab.parts) CUSTOM[k].options.forEach((o, i) => { if (isNew(k, i)) { seen.add(seenKey(k, i)); changed = true; } });
  if (changed) { L.settings.seen = [...seen]; L.save(); }
}
document.addEventListener('panelopen', e => { fortView({ locker: 'look', friends: 'friends', crates: 'far', howto: 'far', playtest: 'far' }[e.detail] || 'home'); L.t = 0; if (e.detail === 'locker') { L.tryOn = null; drawLocker(); } });
// The Friends panel: your party, your friends list, and what to do when there's no server behind the page.
function drawFriends() {
  const el = $('friends'), R = Net.room;
  if (ITCH && Net.ok !== false) { el.innerHTML = itchFriends(R) + (HOME ? '' : friendsHTML()); return; }
  if (Net.ok === false) { el.innerHTML = `<h3>Play with friends</h3>${ITCH || /^https?:$/.test(location.protocol) ? '<p>The game\'s server isn\'t answering right now, so every match is you and bots. ' + (SELF ? 'It goes back online by itself when it can.' : (APP ? 'Open the game again' : 'Load the page again') + ' in a little while.') + '</p>' : '<p>This copy of the game plays on its own: you and bots. To play with friends, get Hearthenfell on <b>itch.io</b>.</p>'}`; return; }
  const party = R && R.people.length > 1 ? `<h3>Your party</h3>
    <ul class="roomlist">${R.people.map(p => `<li>${p.leader ? '<i>♦</i>' : '<i></i>'}${esc(p.name)}${p.pid === Net.you ? ' <small>(you)</small>' : ''}</li>`).join('')}</ul>
    <p class="hint">${R.phase === 'match' ? 'A match is on: press Join the match.' : iLead() ? 'You lead: pick the team size and press Play. You all play on one team.' : `Waiting for ${esc((R.people.find(p => p.leader) || {}).name || 'the leader')} to press Play.`}</p>
    <div class="frbtns"><button type="button" class="word" data-net="leave">Leave the party</button></div>` : '';
  el.innerHTML = party + friendsHTML() + `<p class="hint" id="netMsg"></p>`;
}
// The itch.io version: a party has a 5-letter code that friends type in, so nobody needs an account to play together.
let typed = '';
function itchFriends(R) {
  const msg = '<p class="hint" id="netMsg" role="status"></p>';
  if (R && !R.auto) {
    const alone = R.people.length < 2;
    return `<h3>Your party</h3><p>Give your friends this code. They open Hearthenfell on itch.io or on Windows, press <b>Friends</b> and type it in.</p>
      <div class="codebox"><b id="partyCode">${esc(R.code)}</b><button type="button" class="word on" data-net="copy">Copy</button></div>
      <ul class="roomlist">${R.people.map(p => `<li>${p.leader ? '<i>♦</i>' : '<i></i>'}${esc(p.name)}${p.pid === Net.you ? ' <small>(you)</small>' : ''}</li>`).join('')}</ul>
      <p class="hint">${R.phase === 'match' ? 'A match is on: press Join the match.' : alone ? (typed === R.code ? 'Nobody else is in this party. Check the code, or wait for them here.' : 'Waiting for friends. You can press Play without them.') : iLead() ? 'You lead: pick the team size and press Play. You all play on one team.' : `Waiting for ${esc((R.people.find(p => p.leader) || {}).name || 'the leader')} to press Play.`}</p>
      <div class="frbtns"><button type="button" class="word" data-net="leave">Leave the party</button></div>${msg}`;
  }
  return `<h3>Play with friends</h3><p>Start a party and send your friends its code. You all play on one team.</p>
    <div class="frbtns"><button type="button" class="word on" data-net="party">Start a party</button></div>
    <h3>Join a party</h3><p>Got a code from a friend? Type it here.</p>
    <div class="joinrow"><input id="joinCode" type="text" maxlength="5" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Party code"><button type="button" class="word on" data-net="join">Join</button></div>${msg}
    <p class="hint">Press Play on your own and you meet whoever else is playing, with bots in the empty seats.</p>`;
}
// Your friends: who's online and in which room, requests to answer, and adding someone by name. Signed in with the
// InspiraPixel account (the same as Olympus Hunt's).
function friendsHTML() {
  if (!Acct.token && !signedIn()) return `<h3>Friends</h3><p>Log in with your <b>InspiraPixel account</b> (the same as Olympus Hunt) to add friends and invite them.</p><div class="frbtns"><button type="button" class="word on" data-account="login">Log in</button><button type="button" class="word" data-account="create">Create account</button></div>`;
  const D = Acct.data;
  if (Acct.forgot) return `<h3>Friends</h3><p>Your online profile is deleted: the server no longer keeps your name, look, progress, friends or requests. What’s on this device stays. The next time you open the game signed in, a new profile starts from it (to stop that, use Delete saved data in Settings too).</p>`;
  if (!Acct.name || !D) return `<h3>Friends</h3><p class="hint">Signing in…</p>`;
  const inv = 'Invite';
  return `<h3>Friends <small class="who">signed in as ${esc(Acct.name)}</small></h3>
    <div class="joinrow"><input id="frName" type="text" maxlength="24" placeholder="Add a friend by name" autocomplete="off" spellcheck="false" aria-label="Friend's name"><button type="button" class="word" data-net="add">Add</button></div><div id="frSug" role="listbox" hidden></div>
    ${D.incoming && D.incoming.length ? `<p class="cap">Want to be your friend</p><ul class="roomlist">${D.incoming.map(n => `<li>${esc(n)}<span class="sp"></span><button type="button" class="word on" data-net="yes" data-name="${esc(n)}">Accept</button><button type="button" class="word" data-net="no" data-name="${esc(n)}">No</button></li>`).join('')}</ul>` : ''}
    ${D.friends && D.friends.length ? `<ul class="roomlist">${D.friends.map(f => `<li><i class="dot${f.online ? ' on' : ''}"></i>${esc(f.name)}${Net.code && f.room === Net.code ? ' <small>in your room</small>' : f.online ? ' <small>online</small>' : ''}<span class="sp"></span>${f.online && !(Net.code && f.room === Net.code) ? `<button type="button" class="word on" data-net="invite" data-name="${esc(f.name)}">${inv}</button>` : ''}<button type="button" class="word x" data-net="remove" data-name="${esc(f.name)}" aria-label="Remove ${esc(f.name)}">×</button></li>`).join('')}</ul>` : '<p class="hint">No friends yet: add someone by the name they use on Olympus Hunt, then invite them to play with you.</p>'}
    ${D.outgoing && D.outgoing.length ? `<p class="hint">Waiting for: ${D.outgoing.map(esc).join(', ')}</p>` : ''}
    <p class="hint" id="frMsg"></p>
    <div class="frforget"><button type="button" class="word danger" data-net="forget">Delete my online profile</button></div>`;
}
async function netAction(act, name) {
  const msg = t => { const m = $('netMsg'); if (m) m.textContent = t; };
  const hello = () => ({ name: playerName(), look: lookChoices() });
  try {
    if (act === 'none') return;
    else if (act === 'leave') { typed = ''; leaveRoom(); showRoom(); }
    else if (act === 'copy') { msg(copyText(Net.code) ? 'Copied.' : 'Couldn’t copy it here: the code is ' + Net.code + '.'); }
    else if (act === 'party' || act === 'join') {      // (the itch.io version)
      const code = act === 'party' ? await newRoomCode() : ($('joinCode').value || '').toUpperCase().replace(/[^A-Z]/g, '');
      if (code.length !== 5) { msg('A party code has 5 letters.'); $('joinCode').focus(); return; }
      typed = act === 'join' ? code : ''; msg(act === 'join' ? 'Joining…' : 'Starting a party…');
      const ws = joinRoom(code, hello()); for (let i = 0; i < 60 && !Net.room && Net.ws === ws; i++) await new Promise(r => setTimeout(r, 100));
      if (!Net.room) { if (Net.ws === ws) leaveRoom(); msg('Couldn’t reach the server. Try again in a moment.'); }
    }
    else if (act === 'pick') { const i = $('frName'); i.value = name; hideSug(); i.focus(); return; }
    else if (act === 'add') {
      const n = ($('frName').value || '').trim(); if (!n) return;
      const r = await addFriend(n);
      drawFriends(); const fm = $('frMsg'); if (fm) fm.textContent = r.error || (r.friends ? `You and ${n} are friends` : `Asked ${n}`);
    }
    else if (act === 'yes' || act === 'no') { await answerFriend(name, act === 'yes'); drawFriends(); }
    else if (act === 'remove') { await removeFriend(name); drawFriends(); }
    else if (act === 'forget') {                      // two taps: the first asks
      const b = document.querySelector('[data-net="forget"]');
      if (b && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Delete it: tap again to be sure'; b.classList.add('danger', 'sure'); return; }
      const r = await forgetProfile(); if (r.error) { const fm = $('frMsg'); if (fm) fm.textContent = r.error; return; }
      drawFriends();
    }
    else if (act === 'invite') {                      // into your room (made now if you're not in one)
      if (!Net.room) { msg('Sending the invite…'); joinRoom(await newRoomCode(), hello()); for (let i = 0; i < 40 && !Net.room; i++) await new Promise(r => setTimeout(r, 100)); }
      if (!Net.room) { msg('Couldn’t start a room. Try again in a moment.'); return; }
      msg(inviteFriend(name, Net.code) ? `Inviting ${name}…` : 'Reconnecting to your friends list. Try again in a few seconds.');
    }
  } catch (e) { msg('Couldn’t reach the server. Try again in a moment.'); }
}
// Is there a server? Then the Friends panel works, and if you're signed in: friends, who's online, invites.
export async function autoJoin() {
  if (!(await checkOnline())) { drawFriends(); return false; }
  drawFriends();
  startAccount(lookChoices()).then(ok => { if (ok) syncSave(true); });                       // signed in? then friends, who's online, invites
  return false;
}


// Every frame while the lobby shows: you, by the fire, now and then looking round; turning when you're picking clothes.
let mine = '', me = null;
export function drawLobby(dt) {
  if (!L.settings) return; L.t += dt;
  if (L.tryOn && performance.now() > L.tryOn.until) { L.tryOn = null; if (!$('lobbyPanel').hidden) drawLocker(); }
  const c = Object.assign(lookChoices(), L.tryOn ? { [L.tryOn.k]: L.tryOn.i, ...(L.tryOn.k === 'hat' ? { head: 0 } : {}) } : {}), key = JSON.stringify(c); if (key !== mine) { mine = key; me = { look: lookFrom(c), aura: c.aura | 0, seat: 0, id: 'me' }; }
  const close = Fort.view === 'look';
  if (L.turnT > 0) L.turnT -= dt; else if (close ? L.t > 2.6 : L.dir !== 'fdiag') { L.t = 0; L.dir = close ? VIEWS[(VIEWS.indexOf(L.dir) + 1) % VIEWS.length] : 'fdiag'; }
  const flip = L.dir.endsWith('-');
  drawFort([close || L.turnT > 0 ? { ...me, dir: flip ? L.dir.slice(0, -1) : L.dir, flip } : me, ...folk]);
  if (spotsFor !== [innerWidth, innerHeight, Fort.view, Fort.px].join()) { aim(); placeSpots(); }
}
export { fortView };
