// MENUS: the title screen (Playtest settings, how to play), the results after a match, and pause.
// Choices and records are kept in this browser (localStorage), and the game works without them. Signed in, cloud.js shares them with your account.

import { PLAYTEST } from '../shared/config.js';
import { SKINS, TEAMS, CUSTOM, UNLOCKS, DEFAULT_LOOK, lookFrom } from '../shared/data.js';
import { cratesFor, CRATE_WINS, winsPaid, matchXP, levelOf, lossXP, settleXP, quitXP, challengesFor, CHALLENGE_XP, FIRST_WIN_XP } from '../shared/progress.js';
import { esc, fmtTime } from './hud.js';
import { bodyFrames } from './body.js';
import { play } from './audio.js';
import { flameURL } from './art.js';
import { cap } from './keys.js';

const $ = id => document.getElementById(id);
const KEY = 'arena.settings.v2', REC = 'arena.records.v2';
const load = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off: fine */ } };

export const Settings = load(KEY, { pt: {}, pick: 'sword', look: null, name: '' });
// Developer mode: the Playtest panel (match rules to experiment with) shows only here. Players never see it, and saved
// Playtest rules are ignored outside it, so nobody gets stuck on odd rules. Turn it on with ?dev=1 in the address or
// five quick taps on the version number; ?dev=0 turns it off.
const devFlag = (() => { try { const q = new URLSearchParams(location.search).get('dev'); if (q === '1') localStorage.setItem('arena.dev', '1'); if (q === '0') localStorage.removeItem('arena.dev'); return localStorage.getItem('arena.dev') === '1'; } catch (e) { return false; } })();
export const Dev = { on: devFlag };
export function setDev(on) { Dev.on = on; try { if (on) localStorage.setItem('arena.dev', '1'); else localStorage.removeItem('arena.dev'); } catch (e) { /* fine */ } document.body.classList.toggle('dev', on); }
// The match rules in use: all the Playtest ones in developer mode; for players, only the team size they picked.
// (How good the other teams' bots are adjusts by itself, out of sight: see adaptSkill in bots.js.)
export const matchRules = () => {
  const r = Dev.on ? { ...Settings.pt } : Settings.pt.teamSize !== undefined ? { teamSize: Settings.pt.teamSize } : {};
  if (r.foes === 'level') delete r.foes;
  return r;
};
export const Records = load(REC, { matches: 0, wins: 0, kills: 0, bestKills: 0, built: 0, xp: 0, daily: null, winDay: '', guide: 0, top: 0, crates: 0, crated: 0, cratedWins: 0, days: 0, skins: [], skinsSeen: [] });
// Building skins went in 0.12.0: each one somebody had is a crate to open instead.
{ const gone = (Records.skins || []).filter(k => k.startsWith('build:')).length; if (gone) { Records.skins = Records.skins.filter(k => !k.startsWith('build:')); Records.crates += gone; save(REC, Records); } }
export const SaveHook = { saved: null };                    // (cloud.js: something was saved)
export const saveKeep = save;
export const saveLoad = load;
export const saveRecords = () => { save(REC, Records); if (SaveHook.saved) SaveHook.saved(); };
export const saveSettings = () => { save(KEY, Settings); if (SaveHook.saved) SaveHook.saved(); };

// ---- progress: XP, levels, unlocks and today's challenges (the rules are in shared/progress.js) ----
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const myLevel = () => levelOf(Records.xp || 0);
// The highest level you've reached. What you've unlocked goes by this one, so losing XP never takes anything away.
export const topLevel = () => Math.max(Records.top || 1, myLevel().level);
export function daily() {
  const day = today();
  if (!Records.daily || Records.daily.day !== day) Records.daily = { day, prog: [0, 0, 0], done: [false, false, false] };
  return { day, list: challengesFor(day), prog: Records.daily.prog, done: Records.daily.done };
}
const unlockName = (k, i) => (CUSTOM[k].names ? CUSTOM[k].names[i] : `${CUSTOM[k].name} ${i + 1}`) + (k === 'outfit' ? ' outfit' : k === 'style' ? ' hair' : '');
// Crates (opened in crates.js): for levels and wins (shared/progress.js), and extra: why, for each other one. Never more than there are skins
// left. A save from before there were crates counts its last five levels. Returns why, for each one it gave.
const SKIN_N = Object.values(SKINS).reduce((a, l) => a + l.length - 1, 0);
export const cratesLeft = () => Math.max(0, SKIN_N - Records.skins.length - Records.crates);   // (how many more there can be)
export function giveCrates(extra = []) {
  const lv = topLevel(); if (!Records.crated) Records.crated = Math.max(1, lv - 5); if (!Records.cratedWins) Records.cratedWins = winsPaid(Records.wins);
  const why = [...Array(cratesFor(Records.crated, lv)).fill(`Level ${lv}`), ...Array(cratesFor(Records.cratedWins, Records.wins, CRATE_WINS)).fill(`${CRATE_WINS} wins`), ...extra].slice(0, cratesLeft());
  Records.crated = Math.max(Records.crated, lv); Records.cratedWins = Math.max(Records.cratedWins, Records.wins); Records.crates += why.length; return why;
}
// One you came across in a match: yours at once, whatever becomes of the match.
const FOUND = [];
export function foundCrate() { if (!cratesLeft()) return false; Records.crates++; FOUND.push('Found one'); saveRecords(); return true; }
// Everything that unlocks above level a, up to and including level b.
export function unlocksBetween(a, b) {
  const out = [];
  for (const [k, lv] of Object.entries(UNLOCKS)) lv.forEach((L, i) => { if (L > a && L <= b) out.push({ k, i, level: L, name: unlockName(k, i) }); });
  return out.sort((x, y) => x.level - y.level);
}
const signed = n => (n < 0 ? '−' + -n : '+' + n);
export const nextUnlock = level => unlocksBetween(level, 999)[0] || null;

// A match is over, or left early (quit: counts as last place, unless the connection or the match itself broke). Returns what it did to your XP.
export const leaveCost = (m, me) => quitXP(m, me, Records.xp || 0);
export function recordMatch(m, me, won, quit = false) {
  Records.matches++; Records.kills += me.kills; Records.built += me.built;
  if (won) Records.wins++;
  Records.bestKills = Math.max(Records.bestKills, me.kills);
  const found = FOUND.splice(0); let res = null;
  const top0 = Records.top = topLevel();
  if (quit) Records.xp = Math.max(0, (Records.xp || 0) + (quit === 'broken' ? 0 : leaveCost(m, me)));
  else {
    const xp0 = Records.xp || 0, before = levelOf(xp0), r = matchXP(m, me), lines = r.lines.slice();
    if (won && Records.winDay !== today()) { Records.winDay = today(); lines.push({ label: 'First win of the day', xp: FIRST_WIN_XP, gold: true }); }
    const D = daily(), challenges = [];
    D.list.forEach((c, i) => {
      const was = D.done[i];
      if (!was) {
        D.prog[i] = Math.min(c.n, D.prog[i] + c.stat(me, m, won));
        if (D.prog[i] >= c.n) { D.done[i] = true; lines.push({ label: c.text, xp: CHALLENGE_XP, gold: true }); }
      }
      challenges.push({ text: c.text, n: c.n, prog: D.prog[i], done: D.done[i], now: D.done[i] && !was });
    });
    const earned = lines.reduce((a, l) => a + l.xp, 0), cost = lossXP(before.level, r.place, m.teams.length, won);
    Records.xp = settleXP(xp0, earned, cost);
    const total = Records.xp - xp0;
    if (cost) lines.push({ label: `${r.place >= m.teams.length ? 'Last place' : 'Didn’t win'} (level ${before.level})`, xp: total - earned, bad: true });
    Records.top = topLevel();
    const daily3 = D.done.every(Boolean) && !Records.daily.crate; if (daily3) { Records.daily.crate = true; Records.days++; }
    const crates = [...giveCrates(daily3 ? ['Today’s challenges'] : []), ...found];
    const after = levelOf(Records.xp);
    res = { lines, total, xp0, before, after, unlocked: unlocksBetween(top0, Records.top), challenges, crates, place: r.place, won };
  }
  saveRecords();
  return res;
}

// The InspiraPixel wordmark, from the same pixel letters as the Olympus Hunt splash (the i's dots are gold pixels).
const GLYPH = {
  I: [0, ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###']], n: [2, ['#.##.', '##..#', '#...#', '#...#', '#...#']],
  s: [2, ['.####', '#....', '.###.', '....#', '####.']], p: [2, ['#.##.', '##..#', '#...#', '##..#', '#.##.', '#....', '#....']],
  P: [0, ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....']],
  i: [2, ['#', '#', '#', '#', '#']], r: [2, ['#.##', '##..', '#...', '#...', '#...']], a: [2, ['.###.', '....#', '.####', '#...#', '.####']],
  x: [2, ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']], e: [2, ['.###.', '#...#', '#####', '#....', '.###.']], l: [0, ['#', '#', '#', '#', '#', '#', '#']],
};
// The InspiraPixel name in its own pixel letters, s screen pixels to a letter pixel. upto: how many letters to show
// (the start screen spells it out); dots: the gold dots on the i's.
export function drawWordmark(c, s = 2, upto = 99, dots = true, col = '#b9a78b') {
  const word = 'InspiraPixel';
  let w = 0; for (const ch of word) w += GLYPH[ch][1][0].length + 1;
  c.width = (w - 1) * s; c.height = 9 * s + 4;
  const x = c.getContext('2d');
  let ox = 0;
  [...word].forEach((ch, n) => {
    const [top, rows] = GLYPH[ch];
    if (n < upto) {
      x.fillStyle = col;
      rows.forEach((r, j) => { for (let k = 0; k < r.length; k++) if (r[k] === '#') x.fillRect((ox + k) * s, (top + j + 1) * s, s, s); });
      if (ch === 'i' && dots) { x.fillStyle = '#ebc152'; x.fillRect(ox * s, 0, s, s); }
    }
    ox += rows[0].length + 1;
  });
}
export function buildMenu(onPlay) {
  // The lobby's pages: Customize, Rewards, Friends, How to play. One at a time, over the whole screen; the view of your fort moves with them (fort.js, lobby.js).
  const TITLES = { locker: 'Customize', friends: 'Friends', playtest: 'Playtest', howto: 'How to play', crates: 'Rewards' };
  let closing = 0;
  const open = name => {
    if (name === 'settings') { document.dispatchEvent(new CustomEvent('opensettings')); return; }
    const panel = $('lobbyPanel'), same = !panel.hidden && !panel.classList.contains('closing') && panel.dataset.open === name;
    clearTimeout(closing); panel.classList.remove('closing');
    if (same) { panel.classList.add('closing'); closing = setTimeout(() => { panel.hidden = true; panel.classList.remove('closing'); panel.dataset.open = ''; }, 200); }   // (it fades out just as it is, and only then is it emptied)
    else { panel.hidden = false; panel.dataset.open = name; $('panelTitle').textContent = TITLES[name] || ''; for (const t of document.querySelectorAll('.lobby-panel .tab')) t.hidden = t.id !== 'tab-' + name; }
    $('menu').classList.toggle('panel-open', !same); $('menu').dataset.page = same ? '' : name;
    document.dispatchEvent(new CustomEvent('panelopen', { detail: same ? '' : name }));
  };
  $('menu').addEventListener('click', e => { const b = e.target.closest('[data-panel]'); if (b) open(b.dataset.panel); });
  $('panelClose').addEventListener('click', () => { const p = $('lobbyPanel'); if (!p.hidden && !p.classList.contains('closing')) open(p.dataset.open); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('menu').hidden && !$('lobbyPanel').hidden && $('setBox').hidden && $('crateBox').hidden && $('account').hidden) { e.preventDefault(); if (/^(INPUT)$/.test((document.activeElement || {}).tagName || '')) document.activeElement.blur(); else $('panelClose').click(); } });
  const rows = $('ptRows');
  const drawPt = () => {
    rows.innerHTML = Object.entries(PLAYTEST).map(([k, p]) => {
      const cur = Settings.pt[k] !== undefined ? Settings.pt[k] : p.def;
      return `<div class="pt"><span>${esc(p.label)}</span><div class="seg" data-k="${k}">${p.choices.map((c, i) =>
        `<button type="button" data-i="${i}" class="${c === cur ? 'on' : ''}">${esc(p.names ? p.names[i] : c)}</button>`).join('')}</div></div>`;
    }).join('');
  };
  rows.addEventListener('click', e => {
    const b = e.target.closest('.seg button'); if (!b) return;
    const k = b.parentElement.dataset.k; Settings.pt[k] = PLAYTEST[k].choices[+b.dataset.i]; saveSettings(); drawPt(); if (Settings.onPlaytest) Settings.onPlaytest();
  });
  $('ptReset').addEventListener('click', () => { Settings.pt = {}; saveSettings(); drawPt(); if (Settings.onPlaytest) Settings.onPlaytest(); });
  drawPt();
  Settings.redrawPlaytest = drawPt;                 // (the lobby's mode picker changes the same setting)
  $('playBtn').addEventListener('click', onPlay);
  showRecords();
}
export const dailyHTML = () => { const D = daily(); return D.list.map((c, i) => `<li class="${D.done[i] ? 'done' : ''}"><span>${esc(c.text)}</span><small>${D.done[i] ? 'Done' : `${D.prog[i]} of ${c.n}`}</small></li>`).join(''); };
export function showRecords() {
  const L = myLevel(), D = daily(), n = D.done.filter(Boolean).length;
  $('lvText').textContent = 'Level ' + L.level; $('lvFill').style.width = Math.round((L.into / L.need) * 100) + '%';
  $('dayLine').innerHTML = `Today’s challenges <b>${n === 3 ? 'done' : `${n} of 3`}</b>`; $('dayLine').hidden = !Records.matches;   // (they wait for your first match)
}

export function howtoHTML(touch) {
  const K = a => `<kbd>${cap(a)}</kbd>`;
  const rows = touch ? [
    ['Move', 'Left thumb. Push past the ring to sprint'],
    ['Attack', 'Tap or hold the red button. Drag it to aim by hand'],
    ['Roll', 'Dodges anything for a moment. Costs stamina'],
    ['Build', 'Pick a piece, then tap the ground, or drag a line of walls. Hold one of your pieces to upgrade or remove it'],
    ['Open · take', 'The button that shows up near chests, weapons and your armory. Hold it on a shipment'],
    ['Firebomb', 'Tap to throw, or drag to aim. Burns wooden walls'],
    ['Spells', 'One use each: Mending heals, Fireball smashes stone, Blink jumps you through walls, Ward halves damage, Frost slows'],
    ['The Mortar', 'Get on, drag its button to aim, let go to fire. It hits anything where its shell lands, over walls, but not right beside it'],
    ['The Golem', 'A stone giant you drive. Buy it from Build, then get in. Slow and very tough: to stop one, build Turrets and hit the crystal on its back'],
    ['Shipment', 'Ship button, when you have the coins'],
    ['Scoreboard', 'Tap the scores at the top'],
  ] : [
    ['Move', `${K('up')}${K('left')}${K('down')}${K('right')} or arrows · ${K('sprint')} sprint`],
    ['Attack', `Click, or ${K('atk')}: it goes where you point. Hold to keep swinging or draw a bow`],
    ['Roll', `${K('roll')} or right click. Dodges anything for a moment. Costs stamina`],
    ['Build', `${K('build')}, then <kbd>1</kbd>-<kbd>9</kbd>, <kbd>0</kbd> or <kbd>-</kbd> for a piece. Click to place, drag for a line, or press its number again. Right-click one of yours to upgrade or remove it`],
    ['Open · take', `${K('use')}. Hold it on a shipment. ${K('upgrade')} upgrades a weapon at your armory`],
    ['Heal · swap', `${K('heal')} · ${K('swap')}, the mouse wheel, or <kbd>1</kbd> <kbd>2</kbd>`],
    ['Firebomb', `${K('fire')}. Burns wooden walls`],
    ['Spells', `${K('cast')}. One use each: Mending heals, Fireball smashes stone, Blink jumps you through walls, Ward halves damage, Frost slows`],
    ['The Mortar', `${K('use')} to get on, aim and click. It hits anything where its shell lands, over walls, but not right beside it`],
    ['The Golem', 'A stone giant you drive. Buy it from Build, then get in. Slow and very tough: to stop one, build Turrets and hit the crystal on its back'],
    ['Shipment', `${K('call')} (costs coins)`],
    ['Scoreboard', `Hold ${K('board')}`],
    ['Chat', '<kbd>Enter</kbd>'],
    ['Menu', `<kbd>Esc</kbd> · ${K('mute')} mutes`],
  ];
  return rows.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('') +
    `<p>Win on points: 1 a takedown, a few for wrecking a building, and a lot for putting out an enemy Hearth. For the first two minutes no Hearth can be hurt, so chop trees, wall in your Hearth and build an armory (weapons for your team), a lumber mill and a quarry. Weapons break when you fall. While your Hearth burns you come back somewhere in your territory (or at an outpost you pick: build one anywhere, even near an enemy fort, for a raid); if it's out, at the camp behind your fort until it lights again. Every match earns XP toward new looks.</p>`;
}

// ---- the end of a match: who won and how, every team's players, the match's best player, and what you earned ----
const ord = n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
// A player's share of their team's points: takedowns, Hearths put out, buildings wrecked.
const contrib = (m, f) => f.kills + f.hearthsOut * (typeof m.cfg.match.hearthPoints === 'number' ? m.cfg.match.hearthPoints : 25) + f.wrecked * 4;
// A fighter, drawn small onto a canvas (front view), for the MVP and unlock pictures.
function portrait(cv, look) {
  const fr = bodyFrames(look).front.idle, x = cv.getContext('2d'), W = cv.width, H = cv.height, img = fr.n;
  x.clearRect(0, 0, W, H); x.imageSmoothingEnabled = false;
  x.drawImage(img, Math.round(W / 2 - fr.ox - 1), H - 2 - img.height);
}
// Every team, best first, each with its players (best first): takedowns and falls. live: during the match (the
// scoreboard), which also says whose Hearth is out.
export function teamTables(m, me, live = false) {
  const order = m.teams.slice().sort((a, b) => b.score - a.score);
  return order.map(t => {
    const T = TEAMS[t.id], place = 1 + order.filter(o => o.score > t.score).length;
    const ppl = m.fighters.filter(f => f.team === t.id).sort((a, b) => contrib(m, b) - contrib(m, a) || b.kills - a.kills);
    const out = live && !t.hearth ? `<p class="hout">Hearth out${t.hearthBackT ? ', back in ' + fmtTime(t.hearthBackT - m.time) : ''}</p>` : '';
    return `<div class="rteam${t.id === me.team ? ' you' : ''}" style="--c:${T.color};--c-light:${T.light}"><header><span>${esc(t.name)} <em>${ord(place)}</em></span><b>${t.score}</b></header>${out}<ol><li class="head"><i></i><i title="takedowns">got</i><i title="falls">fell</i></li>`
      + ppl.map(f => `<li class="${f === me ? 'me' : ''}${f.party && f !== me ? ' party' : ''}${live && !f.alive ? ' down' : ''}"><span>${esc(f.name)}</span><b>${f.kills}</b><s>${f.deaths}</s></li>`).join('') + '</ol></div>';
  }).join('');
}
let anim = 0;
const up = n => 2 ** (n / 12);                             // (so many notes higher)
// What the results sound like: [when, in seconds from their opening, which sound, how loud, how much higher]. They stop the moment you leave the page.
let cueRun = 0;
function playCues(cues) {
  const run = ++cueRun, t0 = performance.now(); cues.sort((a, b) => a[0] - b[0]);
  const go = () => { if (run !== cueRun || $('results').hidden) return; const t = (performance.now() - t0) / 1000; while (cues.length && cues[0][0] <= t) { const [at, name, vol, high] = cues.shift(); if (t - at < 0.4) play(name, vol, 0, 0, high || 1); } if (cues.length) setTimeout(go, Math.max(8, Math.min(250, cues[0][0] * 1000 - (performance.now() - t0)))); }; go();
}
export function showResults(m, me, prog, moment) {
  const won = m.winner === me.team, draw = m.winner === -2;
  $('rTitle').textContent = draw ? 'A draw' : won ? 'Victory!' : 'Defeat';
  $('rTitle').className = won ? 'win' : draw ? '' : 'lose';
  const wt = m.winner >= 0 ? m.teams[m.winner] : null;
  let how = 'Time ran out';
  if (m.hearthWin && wt) how = `${wt.name} put out the ${m.teams[m.hearthWin.team].name} Hearth`;
  else if (wt && wt.score >= m.cfg.match.killsToWin) how = `${wt.name} reached ${m.cfg.match.killsToWin} points`;
  $('rSub').textContent = `${how} · ${fmtTime(m.time - m.liveT)}`;

  $('rScores').innerHTML = m.teams.slice().sort((a, b) => b.score - a.score).map(t => `<span class="tm${t.id === me.team ? ' you' : ''}" style="--fl:${flameURL(TEAMS[t.id].shade, TEAMS[t.id].color, TEAMS[t.id].light)}"><i></i><b>${t.score}</b></span>`).join('');
  $('rBest').innerHTML = moment ? `Best moment: <b>${esc(moment.text)}</b>` : ''; $('rBest').hidden = !moment;

  // every team, best first, with its players: behind "Everyone"
  $('rTeams').hidden = true; $('rAll').classList.remove('on'); $('rTeams').style.setProperty('--n', m.teams.length);
  $('rTeams').innerHTML = teamTables(m, me);

  // the match's best player
  const best = m.fighters.slice().sort((a, b) => contrib(m, b) - contrib(m, a) || b.kills - a.kills)[0];
  const mvp = $('rMvp');
  mvp.hidden = !best || contrib(m, best) <= 0;
  if (!mvp.hidden) mvp.innerHTML = best === me ? 'You were the best player of the match' : `Best player: <b style="color:${TEAMS[best.team].light}">${esc(best.name)}</b>, ${best.kills} takedown${best.kills === 1 ? '' : 's'}`;

  // your match in numbers
  const st = (v, l, i) => `<span style="--d:${(0.10 + i * 0.07).toFixed(2)}s"><b>${v}</b>${l}</span>`;
  const got = [[me.kills, 'takedown'], [me.deaths, 'fall'], [me.hearthsOut, 'Hearth put out', 'Hearths put out'], [me.wrecked, 'building wrecked', 'buildings wrecked'], [me.built, 'piece built', 'pieces built'], [me.coinsEarned, 'coin'], [Math.round(me.dmgDealt), 'damage', 'damage']];
  $('rStats').innerHTML = got.filter(([v], i) => v || i < 2).map(([v, one, many], i) => st(v, v === 1 ? one : many || one + 's', i)).join('');
  const cues = [[0, draw ? 'resOpen' : won ? 'resWin' : 'resLose', 0.8]]; got.filter(([v], i) => v || i < 2).forEach((g, i) => cues.push([0.12 + i * 0.07, 'statIn', 0.5, up(i)]));

  // what you earned: the lines one by one, then the bar fills (and levels up)
  const box = document.querySelector('.res-xp');
  box.hidden = !prog;
  $('results').hidden = false;
  cancelAnimationFrame(anim);
  if (!prog) { playCues(cues); return; }
  const step = 0.12, lines = prog.lines.map((l, i) => `<li class="${l.gold ? 'gold' : l.bad ? 'bad' : ''}" style="--d:${(0.25 + i * step).toFixed(2)}s"><span>${esc(l.label)}</span><b>${signed(l.xp)}</b></li>`);
  const tEnd = 0.25 + prog.lines.length * step;
  lines.push(`<li class="total${prog.total < 0 ? ' down' : ''}" style="--d:${tEnd.toFixed(2)}s"><span>${prog.total < 0 ? 'This match' : 'XP earned'}</span><b>${signed(prog.total)}</b></li>`);
  if (prog.after.level < prog.before.level) lines.push(`<li class="keep" style="--d:${(tEnd + 0.12).toFixed(2)}s"><span>You keep everything you've unlocked</span></li>`);
  $('rLines').innerHTML = lines.join('');
  prog.lines.forEach((l, i) => cues.push([0.28 + i * step, l.gold ? 'lineGold' : l.bad ? 'lineBad' : 'lineIn', 0.7, l.bad ? 1 : up([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, i)])])); cues.push([tEnd + 0.03, prog.total < 0 ? 'sumDown' : 'sumUp', 0.8]);
  const myLook = Object.assign({}, DEFAULT_LOOK, Settings.look || {}), fillAt = tEnd + 0.2, dur = 1.1 + Math.min(1.4, Math.abs(prog.after.level - prog.before.level) * 0.5);
  // what's new, each under its own sign: a level's prize, or a crate
  $('rUnlocks').innerHTML = prog.unlocked.map((u, i) => `<div class="unlock lv" style="--d:${(fillAt + dur + i * 0.15).toFixed(2)}s"><i class="lvb">${u.level}</i><canvas width="24" height="24"></canvas><span><small>Level reward</small>${esc(u.name)}</span></div>`).join('') + (prog.crates.length ? `<div class="unlock cr" style="--d:${(fillAt + dur + 0.2).toFixed(2)}s"><i class="cratepic" aria-hidden="true"></i><span><small>${esc([...new Set(prog.crates)].join(', '))}</small>${prog.crates.length > 1 ? prog.crates.length + ' crates' : 'A crate'}</span></div>` : '');
  [...$('rUnlocks').querySelectorAll('canvas')].forEach((cv, i) => { const u = prog.unlocked[i]; portrait(cv, lookFrom(Object.assign({}, myLook, { [u.k]: u.i }))); });
  prog.unlocked.forEach((u, i) => cues.push([fillAt + dur + i * 0.15 + 0.03, 'prize', 0.75, up(i * 2)])); if (prog.crates.length) cues.push([fillAt + dur + 0.22, 'crateSet', 0.8]); playCues(cues);
  const badge = $('rLv'), label = $('rLvLabel'), fill = $('rFill'), text = $('rXpText');
  // the bar's own sound: a pluck every so far along it, higher the fuller it is (lower and duller on the way down); fast at first, then slower as it settles
  const along = xp => { const L = levelOf(xp); return L.level + L.into / L.need; }, all = Math.abs(along(prog.xp0 + prog.total) - along(prog.xp0)), every = Math.max(0.004, Math.min(0.035, all / 14)); let was = along(prog.xp0), heard = 0, rose = 0;
  const tickle = (xp, now) => { const at = along(xp); if (Math.abs(at - was) < every || now - heard < 46) return; const down = at < was; was = at; heard = now; play(down ? 'xpDown' : 'xpUp', 0.55, 0, 0, up((at % 1) * 12 - (down ? 5 : 0))); };
  const show = xp => { const L = levelOf(xp); badge.textContent = L.level; fill.style.width = ((L.into / L.need) * 100).toFixed(1) + '%'; text.textContent = `${L.into} / ${L.need} XP`; return L.level; };
  fill.style.transition = 'none';
  let shown = show(prog.xp0);
  label.textContent = 'Level'; label.className = ''; badge.classList.remove('up');
  const t0 = performance.now();
  const tick = now => {
    if ($('results').hidden) return;
    const t = (now - t0) / 1000 - fillAt;
    if (t >= 0) {
      const k = Math.min(1, t / dur), e = 1 - (1 - k) ** 3, xp = Math.round(prog.xp0 + prog.total * e), lv = show(xp); tickle(xp, now);
      if (lv < shown) { shown = lv; play('levelDown', 0.8); }                         // (down a level: the number changes, and that's all)
      if (lv > shown) {
        shown = lv; label.textContent = 'Level up!'; label.className = 'up';
        badge.classList.remove('up'); void badge.offsetWidth; badge.classList.add('up'); play('levelup'); rose = now;
      }
      if (k >= 1) { if (prog.total < 0) play('xpRest', 0.6); else if (prog.total > 0 && now - rose > 700) play('xpFull', 0.7); return; }
    }
    anim = requestAnimationFrame(tick);
  };
  anim = requestAnimationFrame(tick);
}
