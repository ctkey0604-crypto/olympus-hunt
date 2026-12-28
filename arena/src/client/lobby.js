// THE LOBBY: your fighter on show in the middle of the title screen (with room for friends beside you), the
// Customize panel where you make your look, and the Friends panel. Your look and name are saved on this device for
// now; once online play arrives they go with your InspiraPixel account (see PLAN.md, "Online play").

import { skinTabs, skinTab, skinTiles, skinsShown, anyNewSkin, newHead, wear } from './crates.js';
import { CUSTOM, DEFAULT_LOOK, lookFrom, unlockLevel, UNLOCKS, RARITY } from '../shared/data.js';
import { LEVEL_XP } from '../shared/progress.js';
import { myLevel, topLevel, Dev } from './menus.js';
import { guideOn, resetGuide } from './guide.js';
import { PLAYTEST } from '../shared/config.js';
import { bodyFrames, place } from './body.js';
import { ellipse, INK, makeSprite, PAL } from './art.js';
import { setMuted, isMuted, volume, setVolume } from './audio.js';
import { setMusic, isMusicOn } from './music.js';
import { chatMode, setChatMode, showPartyChat, partySounds } from './chatbox.js';
import { Land } from './land.js';
import { ITCH, HOME, APP, SELF, GUEST, copyText } from './itch.js';
import { Cloud, cloudLine, syncSave } from './cloud.js';
import { Net, Acct, checkOnline, newRoomCode, joinRoom, leaveRoom, send, iLead, signedIn, startAccount, searchNames, addFriend, answerFriend, removeFriend, inviteFriend, forgetProfile } from './online.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = { dir: 'front', turnT: 0, t: 0, walkT: 0, settings: null, save: null, lkTab: 'hat', tryOn: null };
const VIEWS = ['front', 'fdiag', 'side', 'bdiag', 'back', 'bdiag-', 'side-', 'fdiag-'];   // the turn on the stage: all the way round, an eighth at a time (-: the other side, the same picture flipped)

export const lookChoices = () => Object.assign({}, DEFAULT_LOOK, L.settings.look || {});

// settings: the saved settings object (gets .look and .name); save(): writes it.
export function initLobby(settings, save) {
  L.settings = settings; L.save = save;
  document.body.classList.toggle('noperf', settings.perf === false);
  document.body.classList.add('lookB');            // the finished lobby look Connor picked (16 Dec): calm backdrop, firelight, one menu bar
  $('meCanvas').addEventListener('click', () => { L.dir = VIEWS[(VIEWS.indexOf(L.dir) + 1) % VIEWS.length]; L.turnT = 6; L.walkT = 0; });
  $('meName').addEventListener('click', () => { if ($('meName').classList.contains('pick')) setTimeout(() => { const i = $('lkName'); if (i) i.focus(); }, 60); });
  drawLocker(); drawFriends(); showName(); drawModes(); drawParty(); drawEmblem(); drawSettings(); nextTip(); drawUiIcons();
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
  Acct.on.change = () => { showName(); if (!document.querySelector('#settingsPanel :is(.sure, details[open])')) drawSettings(); if (!document.activeElement || document.activeElement.id !== 'frName') drawFriends(); };
  $('settingsPanel').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'vol') {                   // a volume step (0 is off)
      const k = b.dataset.k, v = +b.dataset.v;
      if (k === 'fx') { setVolume('fx', v || 1); setMuted(!v); }
      else { if (v) setVolume('music', v); setMusic(!!v); }
    }
    else if (b.dataset.act === 'shake') { settings.shake = settings.shake === false; save(); }
    else if (b.dataset.act === 'buzz') { settings.buzz = settings.buzz === false; save(); if (settings.buzz) navigator.vibrate(25); }
    else if (b.dataset.act === 'guide') resetGuide();
    else if (b.dataset.act === 'chat') { setChatMode(b.dataset.v); showRoom(); }
    else if (b.dataset.act === 'perf') { settings.perf = settings.perf === false; save(); document.body.classList.toggle('noperf', settings.perf === false); }
    else if (b.dataset.act === 'look') { settings.look = null; settings.name = ''; save(); drawLocker(); showName(); }
    else if (b.dataset.act === 'wipe') {        // two taps: the first asks, the second deletes everything this game saved here
      if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = Acct.name ? 'Tap again: delete what’s on this device' : 'Tap again: delete your look, level and records'; return; }
      Cloud.off = true;
      try { for (const k of Object.keys(localStorage)) if (k.startsWith('arena.') && k !== 'arena.itch.v1') localStorage.removeItem(k); } catch (e) { /* storage off: nothing saved */ }
      location.reload(); return;
    }
    else if (b.dataset.act === 'playtest') { settings.pt = {}; save(); if (settings.redrawPlaytest) settings.redrawPlaytest(); drawModes(); drawParty(); }
    drawSettings();
  });
  document.addEventListener('cratesleft', () => drawLocker());      // (one was opened: its skin is here now)
  document.addEventListener('cloud', e => { if (!document.querySelector('#settingsPanel :is(.sure, details[open])')) drawSettings(); if (e.detail === 'new') { drawLocker(); showName(); } });   // (your account's save came in)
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
  $('locker').addEventListener('input', e => {
    if (e.target.id !== 'lkName') return;
    settings.name = e.target.value.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 12); save(); showName();
  });
}
const hideSug = () => { const b = $('frSug'); if (b) { b.hidden = true; b.innerHTML = ''; } };
const MODES = { 2: 'Duos', 4: 'Squads', 6: 'Sixes' };
const teamSize = () => (L.settings.pt.teamSize !== undefined ? L.settings.pt.teamSize : PLAYTEST.teamSize.def);
const teams = () => (Dev.on && L.settings.pt.teams !== undefined ? L.settings.pt.teams : PLAYTEST.teams.def);
function drawModes() {
  const R = Net.room, lead = !R || iLead(), n = R ? R.size : teamSize();
  $('modePick').innerHTML = PLAYTEST.teamSize.choices.map(c => `<button type="button" role="radio" aria-checked="${c === n}" class="${c === n ? 'on' : ''}" data-n="${c}" ${lead ? '' : 'disabled'}><b>${MODES[c] || c}</b><small>${c} a team</small></button>`).join('');
  if (R) {
    const host = R.people.find(p => p.leader);
    $('modeNote').textContent = `Your party of ${R.people.length} · bots fill the rest`;
    $('playBtn').textContent = R.phase === 'match' ? 'Join the match' : lead ? 'Play' : `Waiting for ${host ? host.name : 'the leader'}`;
    $('playBtn').disabled = !lead && R.phase !== 'match';
  } else {
    $('modeNote').textContent = `${teams()} teams of ${n} · bots fill the empty seats`;
    $('playBtn').textContent = 'Play'; $('playBtn').disabled = false;
  }
}
// The room changed (someone came or went, the leader picked a team size): redraw the stage, the panel and Play.
export function showRoom() {
  drawModes(); drawParty(); drawFriends();
  const away = !!(Net.room && Net.room.auto) || (!Net.room && !!(Net.party || Net.ws));   // in a match, or between your party's room and one
  partySounds(Net.room, away); showPartyChat(Net.room, away);
}
// Your party on the stage: just you for now (no empty "Invite" silhouettes: they cluttered the lobby, and the team
// size picker already says how many play on a team). With online play, friends who join stand either side of you
// as .pslot.invite elements in the two .pside columns, and placeStage sizes the stage to fit them.
function drawParty() {
  const P = $('party'), me = P.querySelector('.me'), others = Net.room ? Net.room.people.filter(p => p.pid !== Net.you) : [], full = others.length >= (Net.room ? Net.room.size : teamSize()) - 1;
  // Swapping between Duos, Squads and Sixes changes nobody on the stage, so nothing on it is made anew (it made the ground jump: Connor, 25 Dec).
  const key = JSON.stringify(others.map(p => [p.pid, p.name, p.look, p.leader])), was = P.querySelector('.padd');
  if (was) was.style.visibility = full ? 'hidden' : '';
  if (key === L.partyKey) return;
  L.partyKey = key;
  for (const el of [...P.querySelectorAll('.invite, .pside')]) el.remove();
  const sideL = document.createElement('div'), sideR = document.createElement('div');   // two equal sides keep you centred
  sideL.className = 'pside l'; sideR.className = 'pside r';
  P.insertBefore(sideL, me); P.appendChild(sideR);
  others.forEach((p, i) => {                         // friends in your room, in their own looks, either side of you
    const el = document.createElement('div'); el.className = 'pslot invite friend';
    el.innerHTML = `<canvas width="96" height="96"></canvas><span>${p.leader ? '<i>♦</i> ' : ''}${esc(p.name)}</span>`;
    drawFriend(el.querySelector('canvas'), p.look);
    (i % 2 ? sideL : sideR).appendChild(el);
  });
  // room for more: a small "+ Invite friend" beside your party (opens Friends)
  if (others.length < Math.max(...PLAYTEST.teamSize.choices) - 1) {   // (a full party keeps its place free, unseen: the row stays put whichever mode is picked)
    const add = document.createElement('button'); add.type = 'button'; add.className = 'padd'; add.dataset.panel = 'friends';
    add.innerHTML = '<i aria-hidden="true"></i><span>Invite friend</span>';
    if (was) add.style.marginLeft = was.style.marginLeft;
    add.style.visibility = full ? 'hidden' : '';
    sideR.appendChild(add);
  }
  P.classList.toggle('many', others.length > 3);
  L.placeKey = '';
  $('squadName').textContent = others.length ? 'Your party' : '';
}
// A friend on the stage, in their look.
function drawFriend(cv, look) {
  const fr = bodyFrames(lookFrom(Object.assign({}, DEFAULT_LOOK, look || {}))).front.idle, x = cv.getContext('2d'), k = 3, img = fr.n;
  x.clearRect(0, 0, 96, 96); x.imageSmoothingEnabled = false;
  x.globalAlpha = 0.5; ellipse(x, 48, 82, 14, 4, '#000'); x.globalAlpha = 1;
  x.drawImage(img, Math.round(48 - fr.ox * k - k), 82 - img.height * k, img.width * k, img.height * k);
}
// The ground the party stands on: a patch of meadow with a worn, earthy middle where you stand, a few tufts and
// flowers, and a dark rim, sized to the party (centred on you, wide enough that the friend at each end stands on it).
// Your friends stand a little further back than you, in a half circle behind you.
let stageKey = '';
function drawStage(col, W, H) {
  const c = $('stage'), sn = Land.snow, de = Land.desert, key = W + 'x' + H + Land.id; if (!c || stageKey === key) return;
  // Another land behind the lobby: it spreads over the ground from under your feet, every spot the old one or the new one. (It faded one ground
  // out over the other, so for three seconds you stood on two at once: Connor, 25 Dec.)
  const was = stageKey && !stageKey.endsWith(Land.id) && c.width === W && c.height === H && !matchMedia('(prefers-reduced-motion: reduce)').matches ? c.getContext('2d').getImageData(0, 0, W, H) : null;
  stageKey = key; c.width = W; c.height = H;
  const x = c.getContext('2d'), side = 2, cx = W / 2, cy = (H - side - 2) / 2, rx = W / 2 - 1, ry = cy - 1;
  x.clearRect(0, 0, W, H);
  x.globalAlpha = 0.35; ellipse(x, cx, cy + side + 1, rx, ry, '#000'); x.globalAlpha = 1;
  ellipse(x, cx, cy + side, rx, ry, INK); ellipse(x, cx, cy + side, rx - 1, ry - 1, '#5a3d27');   // the earth under the turf
  ellipse(x, cx, cy, rx, ry, INK); ellipse(x, cx, cy, rx - 1, ry - 1, sn ? '#a6b6c8' : de ? '#b58f56' : '#3f7a36'); ellipse(x, cx, cy - 1, rx - 4, ry - 2, sn ? '#c0ccd9' : de ? '#cba86c' : '#4f8f3f');   // (snow, when what's behind the lobby is snow)
  ellipse(x, cx, cy + 1, Math.round(rx * 0.42), Math.round(ry * 0.5), '#6f5236'); ellipse(x, cx, cy, Math.round(rx * 0.42) - 2, Math.round(ry * 0.5) - 1, '#86653f');   // worn earth
  let sd = 11;
  const rand = () => (sd = (sd * 9301 + 49297) % 233280) / 233280;
  const inside = (px, py, k = 1) => ((px - cx) / (rx - 3)) ** 2 + ((py - cy) / (ry - 2)) ** 2 < k;
  for (let i = 0; i < W * 0.9; i++) {                 // grass blades and lighter spots
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()), px = Math.round(cx + Math.cos(a) * (rx - 4) * r), py = Math.round(cy + Math.sin(a) * (ry - 2) * r);
    if (inside(px, py, 0.18)) continue;
    x.fillStyle = sn ? (i % 4 === 0 ? '#9dafc2' : i % 4 === 1 ? '#ffffff' : '#dce5ee') : de ? (i % 4 === 0 ? '#a07c47' : '#dfbf85') : i % 4 === 0 ? '#2f5e2a' : i % 4 === 1 ? '#6aa64e' : '#5c9a47';
    x.fillRect(px, py, 1, i % 4 === 0 ? 2 : 1);
  }
  const FL = sn ? ['#8d7f5e', '#ffffff', '#776a4f', '#ffffff'] : de ? ['#7d9348', '#8f6c49', '#e6d2a0', '#678038'] : ['#f0e4cc', '#ebc152', '#e88aa8', '#9fb8ff'];
  for (let i = 0; i < Math.round(W / 18); i++) {      // a few flowers
    const a = rand() * Math.PI * 2, r = 0.45 + rand() * 0.5, px = Math.round(cx + Math.cos(a) * (rx - 5) * r), py = Math.round(cy + Math.sin(a) * (ry - 3) * r);
    x.fillStyle = FL[i % FL.length]; x.fillRect(px, py, 1, 1);
  }
  if (was) spreadOver(x, was, x.getImageData(0, 0, W, H), key);
}
const SPREAD_AT = 500, SPREAD_FOR = 1500;            // ms: after the land behind has begun to change, and done before it has
function spreadOver(x, was, now, key) {
  const W = now.width, H = now.height, A = new Uint32Array(was.data.buffer), B = new Uint32Array(now.data.buffer), mix = x.createImageData(W, H), M = new Uint32Array(mix.data.buffer), at = new Float32Array(W * H), t0 = performance.now();
  for (let y = 0, i = 0; y < H; y++) for (let px = 0; px < W; px++, i++) {   // when each spot changes: from the middle out, with a ragged edge
    let n = Math.imul((px >> 1) * 374761393 + (y >> 1) * 668265263, 1274126177); n = ((n ^ (n >>> 13)) >>> 0) % 1000 / 1000;
    at[i] = Math.min(1, Math.hypot((px - W / 2) / (W / 2), (y - H / 2) / (H / 2))) * 0.86 + n * 0.14;
  }
  x.putImageData(was, 0, 0);
  const step = () => {
    if (stageKey !== key) return;                    // (resized, or on to the next land)
    const k = (performance.now() - t0 - SPREAD_AT) / SPREAD_FOR;
    if (k >= 1) { x.putImageData(now, 0, 0); return; }
    if (k > 0) { for (let i = 0; i < M.length; i++) M[i] = at[i] < k ? B[i] : A[i]; x.putImageData(mix, 0, 0); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const FEET = 82 / 96;                                // where the feet are, down a fighter's canvas
function placeStage(col, again) {
  const P = $('party'), c = $('stage'), hero = $('meCanvas');
  if (!P || !c || !hero || $('menu').hidden) return;
  const key = innerWidth + 'x' + innerHeight + ':' + P.querySelectorAll('.invite').length + ':' + col + ':' + Land.id + ':' + Math.floor(performance.now() / 1000);
  if (key === L.placeKey) return;
  L.placeKey = key;
  const z = P.getBoundingClientRect().width / P.offsetWidth || 1;   // (the itch.io version draws the lobby bigger on big screens: measured in the lobby's own pixels)
  const box = el => { const r = el.getBoundingClientRect(); return { left: r.left / z, top: r.top / z, width: r.width / z, height: r.height / z }; };
  const pr = box(P), hr = box(hero);
  if (!hr.width) return;
  const cx = hr.left + hr.width / 2 - pr.left, feet = hr.top + hr.height * FEET - pr.top;
  let half = hr.width * 0.36;
  const slots = [...P.querySelectorAll('.invite')].map(el => {
    const r = box(el.querySelector('canvas')), dy = +(el.dataset.dy || 0);
    const mid = r.left + r.width / 2 - pr.left;
    half = Math.max(half, Math.abs(mid - cx) + r.width * 0.24);
    return { el, feet: r.top - dy + r.height * FEET - pr.top };
  });
  half = Math.round(Math.max(half + Math.max(10, hr.width * 0.04), hr.width * 0.6));   // a little room around you at least
  const ry = Math.max(18, Math.round(Math.min(half * 0.2, hr.width * 0.24)));   // the ground's depth
  const px = Math.max(2, Math.round(hr.width / 96 * 1.5));                       // one dais pixel, in screen pixels
  const centre = feet - ry * 0.3;                     // you stand a little in front of the middle
  for (const s of slots) { const dy = Math.round(centre - ry * 0.12 - s.feet); s.el.dataset.dy = dy; s.el.style.transform = `translateY(${dy}px)`; }
  const W = Math.round((half * 2) / px), H = Math.round((ry * 2) / px) + 6;
  drawStage(col, W, H);
  Object.assign(c.style, { left: Math.round(cx - half) + 'px', top: Math.round(centre - ry) + 'px', width: W * px + 'px', height: H * px + 'px' });
  // the Invite friend button: just past the ground's right edge (an empty spot, off the grass)
  const pa = P.querySelector('.padd');
  if (pa) {
    const m0 = parseFloat(pa.style.marginLeft) || 0, base = box(pa).left - m0, want = Math.max(0, Math.round(pr.left + cx + half + 8 - base));
    if (want !== m0) { pa.style.marginLeft = want + 'px'; if (!again) { L.placeKey = ''; placeStage(col, true); } }   // (moving it moves the row: measure the ground's place again, now, not at the next look)
  }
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
// Tips along the bottom, one at a time.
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
function nextTip() {
  const el = $('tip'); if (!el) return;
  el.classList.remove('show'); void el.offsetWidth;
  el.textContent = 'Tip: ' + TIPS[tipI++ % TIPS.length]; el.classList.add('show');
  setTimeout(nextTip, 7000);
}
function drawSettings() {
  $('settingsPanel').innerHTML = `
    ${HOME || Net.ok === false ? '' : `<div class="lk"><span>Account</span><div class="lkopts"><button type="button" class="word${Acct.name ? '' : ' on'}" data-account="login">${Acct.name ? esc(Acct.name) + ': email, log out' : 'Log in'}</button></div></div>`}
    ${[['fx', 'Effects'], ['music', 'Music']].map(([k, label]) => { const on = k === 'fx' ? !isMuted() : isMusicOn(), cur = on ? volume(k) : 0;
      return `<div class="lk"><span>${label}</span><div class="lkopts vol">${[[0, 'Off'], [0.25, '25%'], [0.5, '50%'], [0.75, '75%'], [1, '100%']].map(([v, n]) => `<button type="button" class="word${Math.abs(cur - v) < 0.01 ? ' on' : ''}" data-act="vol" data-k="${k}" data-v="${v}">${n}</button>`).join('')}</div></div>`; }).join('')}
    <div class="lk"><span>Screen shake</span><div class="lkopts"><button type="button" class="word${L.settings.shake !== false ? ' on' : ''}" data-act="shake">${L.settings.shake !== false ? 'On' : 'Off'}</button></div></div>
    ${navigator.vibrate && matchMedia('(pointer: coarse)').matches ? `<div class="lk"><span>Vibration</span><div class="lkopts"><button type="button" class="word${L.settings.buzz !== false ? ' on' : ''}" data-act="buzz">${L.settings.buzz !== false ? 'On' : 'Off'}</button></div></div>` : ''}
    <div class="lk"><span>Chat</span><div class="lkopts">${[['on', 'Everyone'], ['team', 'My team only'], ['off', 'Off']].map(([v, n]) => `<button type="button" class="word${chatMode() === v ? ' on' : ''}" data-act="chat" data-v="${v}">${n}</button>`).join('')}</div></div>
    <div class="lk"><span>FPS and ping</span><div class="lkopts"><button type="button" class="word${L.settings.perf !== false ? ' on' : ''}" data-act="perf">${L.settings.perf !== false ? 'Shown' : 'Hidden'}</button></div></div>
    <div class="lk"><span>Tutorial</span><div class="lkopts"><button type="button" class="word${guideOn() ? ' on' : ''}" data-act="guide" ${guideOn() ? 'disabled' : ''}>${guideOn() ? 'On' : 'Show it again'}</button></div></div>
    <div class="lk"><span>Your look</span><div class="lkopts"><button type="button" class="word" data-act="look">Start over</button></div></div>
    ${Dev.on ? `<div class="lk"><span>Playtest</span><div class="lkopts"><button type="button" class="word" data-act="playtest">Back to normal</button></div></div>` : ''}
    <div class="lk"><span>Saved data</span><div class="lkopts"><button type="button" class="word danger" data-act="wipe">Delete saved data</button></div></div>
    <p class="hint">${cloudLine()}${Acct.name ? ' Delete saved data clears this device; your account’s copy goes with Delete my online profile, in Friends.' : ''}</p>
    <details class="about"><summary>Privacy and credits</summary>${$('aboutTpl').innerHTML}</details>`;
}
// Your name under your fighter; with none yet (not signed in, none picked), an invitation to pick one (opens Customize).
const showName = () => {
  const n = (L.settings.name || '').trim() || Acct.name, el = $('meName');
  el.textContent = n || 'Pick a name'; el.classList.toggle('pick', !n);
  if (n) delete el.dataset.panel; else el.dataset.panel = 'locker';
};
export const playerName = () => (L.settings.name || '').trim() || Acct.name || GUEST;   // signed in: your account name, unless you picked one

// Customize's pictures: you, head and shoulders, wearing one choice (cached).
const PORTRAITS = new Map();
function portrait(c, k, i, s = 3) {                   // your fighter from the waist up, with choice i of k, s screen pixels a pixel
  const look = lookFrom(Object.assign({}, c, { [k]: i }, k === 'hat' ? { head: 0 } : {})), key = s + JSON.stringify(look);
  if (PORTRAITS.has(key)) return PORTRAITS.get(key);
  const fr = bodyFrames(look).front.idle, img = fr.n, h = Math.max(8, img.height - 9);   // head and shoulders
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
  { id: 'style', name: 'Hair', parts: [['style', 'tiles'], ['hair', 'colours', 'Colour']] },
  { id: 'outfit', name: 'Outfit', parts: [['outfit', 'tiles']] },
  { id: 'body', name: 'Body', parts: [['body', 'tiles'], ['skin', 'colours', 'Skin'], ['eyes', 'colours', 'Eyes']] },
];
const allTabs = () => [...CLOTHES, ...skinTabs()];
const tabNow = () => { const T = allTabs(); return T.find(t => t.id === L.lkTab) || T[0]; };
const tierOf = lv => (lv >= 13 ? 3 : lv >= 6 ? 2 : lv >= 2 ? 1 : 0);                 // Common (open from the start), Fine, Rare, Legendary
const pieceName = (k, i) => (CUSTOM[k].names ? CUSTOM[k].names[i] : `${CUSTOM[k].name} ${i + 1}`);
const UNLOCKABLE = Object.entries(UNLOCKS).flatMap(([k, lvs]) => lvs.map((lv, i) => ({ k, i, lv })).filter(u => u.lv > 1));
const seenKey = (k, i) => k + ':' + i;
const isNew = (k, i) => { const lv = unlockLevel(k, i); return lv > 1 && lv <= topLevel() && !(L.settings.seen || []).includes(seenKey(k, i)); };
export const anyNew = () => UNLOCKABLE.some(u => isNew(u.k, u.i));
export function drawLocker() {
  const c = lookChoices(), lvNow = topLevel(), ps = matchMedia('(max-height: 500px)').matches ? 3 : 4;   // (whole-pixel pictures: 4x, 3x on a phone)
  const tab = tabNow();
  const tile = (k, i, kind) => {
    const lv = unlockLevel(k, i), lock = lv > lvNow ? lv : 0, on = c[k] === i && !(k === 'hat' && c.head), trying = L.tryOn && L.tryOn.k === k && L.tryOn.i === i, tier = tierOf(lv), nw = !lock && isNew(k, i);
    const o = CUSTOM[k].options[i], col = Array.isArray(o) ? o : [o, o], name = pieceName(k, i);
    const pic = kind === 'tiles' ? `<img src="${portrait(c, k, i, ps)}" alt="">` : `<i class="chip" style="--c:${col[0]};--d:${col[1]}"></i>`;
    return `<button type="button" class="tile ${kind === 'tiles' ? 'pic' : 'col'}${on ? ' on' : ''}${lock ? ' locked' : ''}${trying ? ' trying' : ''}${nw ? ' new' : ''} t${tier}" data-k="${k}" data-i="${i}"` +
      ` aria-label="${esc(name)}${on ? ', wearing' : ''}${lock ? `, unlocks at level ${lock}` : ''}" title="${esc(name)}${lock ? ` · level ${lock}` : ''}">` +
      `${pic}<span>${esc(name)}</span>${on ? '<b class="eq" aria-hidden="true">✓</b>' : ''}${lock ? `<em><i class="lockic" aria-hidden="true"></i>Lv ${lock}</em>` : ''}${nw ? '<strong>New</strong>' : ''}${tier ? '<u aria-hidden="true"></u>' : ''}</button>`;
  };
  const part = ([k, kind, label]) => {
    return `<section class="lkpart">${label ? `<h4>${esc(label)}</h4>` : ''}` +
      `<div class="lkgrid ${kind}">${CUSTOM[k].options.map((o, i) => tile(k, i, kind)).join('')}${k === 'hat' ? skinTiles('head', true, i => portrait(c, 'head', i, ps)) : ''}</div></section>`;
  };
  // what a tapped locked piece is, while you try it on
  let info = '';
  if (L.tryOn) {
    const { k, i } = L.tryOn, lv = unlockLevel(k, i), R = RARITY[tierOf(lv)];
    info = `<p class="lkinfo"><b>${esc(pieceName(k, i))}</b> <span style="color:${R.color}">${R.name}</span> · unlocks at level ${lv}</p>`;
  }
  $('locker').innerHTML =
    (tab.crate ? '' : `<div class="lkname"><input id="lkName" type="text" maxlength="12" placeholder="${esc(Acct.name || 'Your name')}" value="${esc(L.settings.name || '')}" autocomplete="off" spellcheck="false" aria-label="Your name"><button type="button" id="lkRandom" class="word" title="A random look from what you've unlocked"><img data-ui="dice" alt="">Surprise me</button></div>`) +
    `<div class="lktabs" role="tablist">${allTabs().map(t => {
      const nw = t.crate ? t.fresh : (t.id === 'hat' && newHead()) || t.parts.some(([k]) => CUSTOM[k].options.some((o, i) => isNew(k, i)));
      return `<button type="button" role="tab" aria-selected="${t.id === tab.id}" class="${t.id === tab.id ? 'on' : ''}" data-tab="${t.id}">${esc(t.name)}${nw ? '<i class="newdot" aria-label="new"></i>' : ''}</button>`;
    }).join('')}</div>` +
    (tab.crate ? skinTab(tab.id) : tab.parts.map(part).join('') + info + (tab.id === 'outfit' ? '<p class="hint lkhint">In a match you wear your team’s colour, with your outfit on the trim.</p>' : ''));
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
document.addEventListener('panelopen', e => { if (e.detail === 'locker') { L.tryOn = null; drawLocker(); } });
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

// The title fits the room left beside the menu buttons: if "Hearthenfell" would run under them (a narrow window, such
// as the game beside a chat on a Chromebook), it shrinks; if even small it can't fit, the buttons move under it.
let titleFor = '';
function fitTitle() {
  const h1 = document.querySelector('.logo h1'), nav = document.querySelector('.lobby-nav'), top = document.querySelector('.lobby-top');
  if (!h1 || !nav || !top || !top.offsetWidth) return;
  const key = [innerWidth, innerHeight, document.fonts ? document.fonts.status : '', nav.scrollWidth].join('|');
  if (key === titleFor) return;
  titleFor = key;
  h1.style.fontSize = ''; top.classList.remove('stacked');
  // the menu's own full width (it gets squeezed while the title is too big), so the room is what's really left
  const T = top.getBoundingClientRect(), z = T.width / top.offsetWidth || 1, navW = Math.max(nav.scrollWidth, nav.offsetWidth) + 4;
  const room = (T.right - h1.getBoundingClientRect().left) / z - navW - 24, w = h1.scrollWidth;   // (z: the itch.io version draws the lobby bigger on big screens)
  if (w > room) {
    const size = Math.floor((parseFloat(getComputedStyle(h1).fontSize) * room) / w);
    if (size >= 20) h1.style.fontSize = size + 'px';
    else top.classList.add('stacked');
  }
  const panel = $('lobbyPanel'), stacked = top.classList.contains('stacked');   // a side panel opens under the menu, wherever it is
  if (panel) panel.style.top = stacked && nav.offsetParent === panel.offsetParent ? nav.offsetTop + nav.offsetHeight + 6 + 'px' : stacked ? Math.round((nav.getBoundingClientRect().bottom - top.parentElement.getBoundingClientRect().top) / z + 6) + 'px' : '';   // (offsets ignore the menu's slide-in)
  titleFor = [innerWidth, innerHeight, document.fonts ? document.fonts.status : '', nav.scrollWidth].join('|');
}

// Every frame while the lobby shows: your fighter, idling on a little stage, now and then turning or taking a step.
export function drawLobby(dt) {
  const cv = $('meCanvas'); if (!cv || !L.settings) return;
  fitTitle();
  L.t += dt;
  if (L.turnT > 0) L.turnT -= dt;
  else if (L.t > 4) { L.t = 0; L.dir = VIEWS[(VIEWS.indexOf(L.dir) + 1) % VIEWS.length]; L.walkT = 1.2; }   // a slow turn every few seconds
  if (L.walkT > 0) L.walkT -= dt;
  if (L.tryOn && performance.now() > L.tryOn.until) { L.tryOn = null; if (!$('lobbyPanel').hidden) drawLocker(); }
  const look = lookFrom(Object.assign(lookChoices(), L.tryOn ? { [L.tryOn.k]: L.tryOn.i, ...(L.tryOn.k === 'hat' ? { head: 0 } : {}) } : {})), F = bodyFrames(look), flip = L.dir.endsWith('-'), set = F[flip ? L.dir.slice(0, -1) : L.dir];
  placeStage(look.outfit[0]);
  const name = L.walkT > 0 ? (Math.floor(L.walkT * 6) % 2 ? 'walk' : (set.walk2 ? 'walk2' : 'idle')) : 'idle';
  const fr = set[name] || set.idle, x = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  x.clearRect(0, 0, W, H); x.imageSmoothingEnabled = false;
  // the stage: a soft glow in your outfit colour
  x.globalAlpha = 0.5; ellipse(x, W / 2, H - 14, 14, 4, '#000'); x.globalAlpha = 1;
  const k = 3, img = flip ? fr.f : fr.n, gw = img.width, gh = img.height;
  const bob = name === 'idle' ? Math.round(Math.sin(performance.now() / 500)) * 0 : 0;
  x.drawImage(img, Math.round(W / 2 + place(fr, 0, 0, flip).dx * k), H - 14 - gh * k + bob, gw * k, gh * k);
}
