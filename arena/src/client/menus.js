// MENUS: the title screen (Playtest settings, how to play), the results after a match, and pause.
// Choices and records are kept in this browser only (localStorage), and the game works without them.

import { PLAYTEST } from '../shared/config.js';
import { SKINS, TEAMS, CUSTOM, UNLOCKS, DEFAULT_LOOK, lookFrom } from '../shared/data.js';
import { matchXP, levelOf, lossXP, settleXP, quitXP, challengesFor, CHALLENGE_XP, FIRST_WIN_XP } from '../shared/progress.js';
import { esc, fmtTime } from './hud.js';
import { bodyFrames } from './body.js';
import { play } from './audio.js';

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
export const Records = load(REC, { matches: 0, wins: 0, kills: 0, bestKills: 0, built: 0, xp: 0, daily: null, winDay: '', guide: 0, top: 0, crates: 0, crated: 0, skins: [], skinsSeen: [] });
export const saveRecords = () => save(REC, Records);
export const saveSettings = () => save(KEY, Settings);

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
// Crates (opened in crates.js): one for each level above the last one that gave one, never more than there are skins left. A save from before
// there were crates starts with up to five.
const SKIN_N = Object.values(SKINS).reduce((a, l) => a + l.length - 1, 0);
export function giveCrates(extra = 0) {
  const lv = topLevel(); if (!Records.crated) Records.crated = Math.max(1, lv - 5);
  const n = Math.max(0, Math.min(Math.max(0, lv - Records.crated) + extra, SKIN_N - Records.skins.length - Records.crates));
  Records.crated = Math.max(Records.crated, lv); Records.crates += n; return n;
}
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
  let res = null;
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
    const daily3 = D.done.every(Boolean) && !Records.daily.crate; if (daily3) Records.daily.crate = true;
    const crates = giveCrates(daily3 ? 1 : 0);
    const after = levelOf(Records.xp);
    res = { lines, total, xp0, before, after, unlocked: unlocksBetween(top0, Records.top), challenges, crates, place: r.place, won };
  }
  save(REC, Records);
  return res;
}

// The Inspirapixel wordmark, from the same pixel letters as the Olympus Hunt splash (the i's dots are gold pixels).
const GLYPH = {
  I: [0, ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###']], n: [2, ['#.##.', '##..#', '#...#', '#...#', '#...#']],
  s: [2, ['.####', '#....', '.###.', '....#', '####.']], p: [2, ['#.##.', '##..#', '#...#', '##..#', '#.##.', '#....', '#....']],
  i: [2, ['#', '#', '#', '#', '#']], r: [2, ['#.##', '##..', '#...', '#...', '#...']], a: [2, ['.###.', '....#', '.####', '#...#', '.####']],
  x: [2, ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']], e: [2, ['.###.', '#...#', '#####', '#....', '.###.']], l: [0, ['#', '#', '#', '#', '#', '#', '#']],
};
// The Inspirapixel name in its own pixel letters, s screen pixels to a letter pixel. upto: how many letters to show
// (the start screen spells it out); dots: the gold dots on the i's.
export function drawWordmark(c, s = 2, upto = 99, dots = true, col = '#b9a78b') {
  const word = 'Inspirapixel';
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
export function drawBrand() { drawWordmark($('brand'), 2); }

export function buildMenu(onPlay) {
  drawBrand();
  // The lobby's panels: Customize, Friends, Playtest, How to play. One at a time, over the right side.
  const TITLES = { locker: 'Customize', friends: 'Friends', playtest: 'Playtest', howto: 'How to play', settings: 'Settings', progress: 'Your progress', crates: 'Crates' };
  let closing = 0;
  const open = name => {
    const panel = $('lobbyPanel'), same = !panel.hidden && !panel.classList.contains('closing') && panel.dataset.open === name;
    clearTimeout(closing); panel.classList.remove('closing');
    if (same) { panel.classList.add('closing'); closing = setTimeout(() => { panel.hidden = true; panel.classList.remove('closing'); }, 160); }   // slides away, then goes
    else panel.hidden = false;
    panel.dataset.open = same ? '' : name;
    $('panelTitle').textContent = TITLES[name] || '';
    for (const t of document.querySelectorAll('.lobby-panel .tab')) t.hidden = t.id !== 'tab-' + name;
    for (const b of document.querySelectorAll('.lobby-nav button')) b.classList.toggle('on', !same && b.dataset.panel === name);
    $('menu').classList.toggle('panel-open', !same);
    $('menu').classList.toggle('lk-open', !same && name === 'locker');   // Customize is wider
    if (!same) document.dispatchEvent(new CustomEvent('panelopen', { detail: name }));
    // Your progress (level, next unlock, today's challenges): the same cards as the lobby's left side, moved into the
    // panel while it's open (on a phone the left side has no room, so this is where they're seen)
    const inPanel = !same && name === 'progress', side = document.querySelector('.lobby-side'), tab = $('tab-progress');
    for (const id of ['levelCard', 'dailyCard']) (inPanel ? tab : side).appendChild($(id));
  };
  $('menu').addEventListener('click', e => { const b = e.target.closest('[data-panel]'); if (b) open(b.dataset.panel); });   // (Invite slots come and go)
  $('panelClose').addEventListener('click', () => open($('lobbyPanel').dataset.open));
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
export function showRecords() {
  const r = Records, L = myLevel(), nx = nextUnlock(topLevel());
  const fresh = !r.matches; $('welcome').hidden = !fresh; $('dailyCard').classList.toggle('later', fresh);   // a first visit: a welcome instead of challenges
  $('records').innerHTML = r.matches ? `<span><b>${r.matches}</b> match${r.matches > 1 ? 'es' : ''}</span><span><b>${r.wins}</b> win${r.wins === 1 ? '' : 's'}</span><span><b>${r.kills}</b> kills</span>` : 'Your first match awaits.';
  $('lvBadge').textContent = L.level; $('meLv').textContent = 'Level ' + L.level;
  $('lvFill').style.width = Math.round((L.into / L.need) * 100) + '%';
  $('lvText').textContent = `${L.into} / ${L.need} XP`;
  $('lvNext').innerHTML = nx ? `Next: <b>${esc(nx.name)}</b> at level ${nx.level}` : 'Everything unlocked';
  const D = daily();
  $('daily').innerHTML = D.list.map((c, i) => `<li class="${D.done[i] ? 'done' : ''}"><span>${esc(c.text)}</span><i style="--p:${Math.round((D.prog[i] / c.n) * 100)}%"></i><small>${D.done[i] ? 'Done' : `${D.prog[i]} / ${c.n}`} · ${CHALLENGE_XP} XP</small></li>`).join('');
}

export function howtoHTML(touch) {
  const rows = touch ? [
    ['Move', 'Left thumb, anywhere on the left half: the stick appears under it. Push past its ring to sprint'],
    ['Attack', 'Tap or hold the red button: it goes for the enemy with red corners (the nearest in reach), or the tree or rock beside you. Drag from where your thumb lands to aim by hand. A bow draws while held, leads a runner, and shoots when you let go'],
    ['Roll', 'Roll button: the way you\'re moving, or away from your target if you stand still. A roll dodges anything for a moment. Costs stamina'],
    ['Build', 'Build, then pick a piece from the grid above Place. Tap the ground to build there; drag your finger to draw a line of walls (it\'s built when you let go). Place builds on the gold corners, the next good spot along your walls (Next picks another), so one thumb can build while the other walks. Hold your finger on one of your pieces to upgrade or remove it. Done to stop'],
    ['Open · take', 'The button that shows up near chests, weapons and your armory. Hold it on a supply crate'],
    ['Heal · swap', 'Their buttons. Swap shows the weapon you\'d change to'],
    ['Firebomb · spells', 'Tap to throw at the nearest target, or drag from the button to aim by hand (slide back onto it to call it off). A firebomb burns wooden walls. A spell scroll has one use: Mending heals, Fireball smashes stone, Blink jumps you through walls with a blast where you land, Ward halves damage, Frost slows'],
    ['The Mortar', 'Build one anywhere, even in their territory. Walk up to it and tap Mortar to get on, then drag its big button: the way you drag, and the further the further off. Let go and a burning shell comes down there, over any wall. It hurts people, Golems, walls and buildings (never a Hearth), and can\'t reach right beside itself. Walk to get off. Theirs you can only break'],
    ['The Golem', 'A stone giant you climb into and drive. Buy one from Build with your own wood, stone and coins, in your own territory (an Outpost counts), then walk up to it and get in. Nobody else can for 20 seconds; after that, any teammate. Slow, very tough, and hard on forts. Its fire burns out by itself. To stop one, build Turrets and hit the crystal on its back'],
    ['Shipment', 'Ship button, when you have the coins'],
    ['Scoreboard', 'Tap the scores at the top'],
  ] : [
    ['Move', '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows · <kbd>Shift</kbd> sprint'],
    ['Attack', 'Click (aims at the pointer, with a little help onto an enemy), or <kbd>J</kbd> to auto-aim: easiest on a trackpad, no pointing needed. Hold to keep swinging, or to draw a bow'],
    ['Roll', '<kbd>Space</kbd>, right click or <kbd>K</kbd>. A roll dodges anything for a moment. Costs stamina'],
    ['Build', '<kbd>B</kbd>, then <kbd>1</kbd>-<kbd>9</kbd>, <kbd>0</kbd> or <kbd>-</kbd> for a piece. Without the mouse, the preview locks onto the next spot along your walls: press the piece\'s number again to build it, and again for the next (walk along your walls pressing <kbd>1</kbd>). With the mouse: click to place, drag for a line. Right-click one of your pieces to upgrade or remove it. <kbd>B</kbd> (or right-click open ground) to stop'],
    ['Open · take', '<kbd>E</kbd>. At your armory, pick a weapon; <kbd>U</kbd> upgrades it. Hold <kbd>E</kbd> on a supply crate'],
    ['Heal · swap', '<kbd>H</kbd> · <kbd>Q</kbd>, the mouse wheel, two fingers on a trackpad, or <kbd>1</kbd> <kbd>2</kbd>'],
    ['Firebomb', '<kbd>G</kbd>. It burns wooden walls'],
    ['Spell scroll', '<kbd>R</kbd>. One use, one at a time: Mending heals, Fireball smashes stone, Blink jumps you through walls with a blast where you land, Ward halves damage, Frost slows. Most at the golden chests in the middle'],
    ['The Mortar', 'Build one anywhere, even in their territory. Walk up to it and press <kbd>E</kbd> to get on, aim with the mouse and click: a burning shell comes down there, over any wall. It hurts people, Golems, walls and buildings (never a Hearth), and can\'t reach right beside itself. Walk to get off. Theirs you can only break'],
    ['The Golem', 'A stone giant you climb into and drive. Buy one from Build with your own wood, stone and coins, in your own territory (an Outpost counts), then walk up to it and get in. Nobody else can for 20 seconds; after that, any teammate. Slow, very tough, and hard on forts. Its fire burns out by itself. To stop one, build Turrets and hit the crystal on its back'],
    ['Shipment', '<kbd>T</kbd> (costs coins)'],
    ['Scoreboard', 'Hold <kbd>Tab</kbd>'],
    ['Pause', '<kbd>Esc</kbd> · <kbd>M</kbd> mutes'],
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
    return `<div class="rteam${t.id === me.team ? ' you' : ''}" style="--c:${T.color};--c-light:${T.light}"><header><span>${esc(t.name)} <em>${ord(place)}</em></span><b>${t.score}</b></header>${out}<ol>`
      + ppl.map(f => `<li class="${f === me ? 'me' : ''}${f.party && f !== me ? ' party' : ''}${live && !f.alive ? ' down' : ''}"><span>${esc(f.name)}</span><small title="takedowns · falls">${f.kills} · ${f.deaths}</small></li>`).join('') + '</ol></div>';
  }).join('');
}
let anim = 0;
export function showResults(m, me, prog) {
  const won = m.winner === me.team, draw = m.winner === -2;
  $('rTitle').textContent = draw ? 'A draw' : won ? 'Victory!' : 'Defeat';
  $('rTitle').className = won ? 'win' : draw ? '' : 'lose';
  const wt = m.winner >= 0 ? m.teams[m.winner] : null;
  let how = 'Time ran out';
  if (m.hearthWin && wt) how = `${wt.name} put out the ${m.teams[m.hearthWin.team].name} Hearth`;
  else if (wt && wt.score >= m.cfg.match.killsToWin) how = `${wt.name} reached ${m.cfg.match.killsToWin} points`;
  $('rSub').textContent = `${how} · ${fmtTime(m.time - m.liveT)}`;

  // every team, best first, with its players
  $('rTeams').style.setProperty('--n', m.teams.length);
  $('rTeams').innerHTML = teamTables(m, me);

  // the match's best player
  const best = m.fighters.slice().sort((a, b) => contrib(m, b) - contrib(m, a) || b.kills - a.kills)[0];
  const mvp = $('rMvp');
  mvp.hidden = !best || contrib(m, best) <= 0;
  if (!mvp.hidden) {
    const bits = [];
    if (best.kills) bits.push(`${best.kills} takedown${best.kills === 1 ? '' : 's'}`);
    if (best.hearthsOut) bits.push(`${best.hearthsOut} Hearth${best.hearthsOut === 1 ? '' : 's'} put out`);
    if (best.wrecked) bits.push(`${best.wrecked} building${best.wrecked === 1 ? '' : 's'} wrecked`);
    mvp.innerHTML = `<canvas width="24" height="24"></canvas><div><b>BEST PLAYER</b><strong style="color:${TEAMS[best.team].light}">${best === me ? 'You!' : esc(best.name)}</strong><small>${bits.join(' · ')}</small></div>`;
    portrait(mvp.querySelector('canvas'), best.look);
  }

  // your match in numbers
  const st = (v, l) => `<span><b>${v}</b>${l}</span>`;
  $('rStats').innerHTML = st(me.kills, me.kills === 1 ? 'takedown' : 'takedowns') + st(me.deaths, me.deaths === 1 ? 'fall' : 'falls') + st(Math.round(me.dmgDealt), 'damage') + st(me.built, 'built') + st(me.chests, me.chests === 1 ? 'chest' : 'chests') + st(me.coinsEarned, 'coins');

  // what you earned: the lines one by one, then the bar fills (and levels up)
  const box = document.querySelector('.res-xp');
  box.hidden = !prog;
  $('results').hidden = false;
  cancelAnimationFrame(anim);
  if (!prog) return;
  const step = 0.12, lines = prog.lines.map((l, i) => `<li class="${l.gold ? 'gold' : l.bad ? 'bad' : ''}" style="--d:${(0.25 + i * step).toFixed(2)}s"><span>${esc(l.label)}</span><b>${signed(l.xp)}</b></li>`);
  const tEnd = 0.25 + prog.lines.length * step;
  lines.push(`<li class="total${prog.total < 0 ? ' down' : ''}" style="--d:${tEnd.toFixed(2)}s"><span>${prog.total < 0 ? 'This match' : 'XP earned'}</span><b>${signed(prog.total)}</b></li>`);
  if (prog.after.level < prog.before.level) lines.push(`<li class="keep" style="--d:${(tEnd + 0.12).toFixed(2)}s"><span>You keep everything you've unlocked</span></li>`);
  $('rLines').innerHTML = lines.join('');
  const myLook = Object.assign({}, DEFAULT_LOOK, Settings.look || {}), fillAt = tEnd + 0.2, dur = 1.1 + Math.min(1.4, Math.abs(prog.after.level - prog.before.level) * 0.5);
  $('rUnlocks').innerHTML = (prog.crates ? `<div class="unlock" style="--d:${(fillAt + dur).toFixed(2)}s"><i class="cratepic" aria-hidden="true"></i><div><b>NEW</b><span>${prog.crates > 1 ? prog.crates + ' crates' : 'A crate'}</span></div></div>` : '') + prog.unlocked.map((u, i) => `<div class="unlock" style="--d:${(fillAt + dur + i * 0.15).toFixed(2)}s"><canvas width="24" height="24"></canvas><div><b>UNLOCKED</b><span>${esc(u.name)}</span></div></div>`).join('');
  [...$('rUnlocks').querySelectorAll('canvas')].forEach((cv, i) => { const u = prog.unlocked[i]; portrait(cv, lookFrom(Object.assign({}, myLook, { [u.k]: u.i }))); });
  const badge = $('rLv'), label = $('rLvLabel'), fill = $('rFill'), text = $('rXpText');
  const show = xp => { const L = levelOf(xp); badge.textContent = L.level; fill.style.width = ((L.into / L.need) * 100).toFixed(1) + '%'; text.textContent = `${L.into} / ${L.need} XP`; return L.level; };
  fill.style.transition = 'none';
  let shown = show(prog.xp0);
  label.textContent = 'Level'; label.className = ''; badge.classList.remove('up');
  const t0 = performance.now();
  const tick = now => {
    const t = (now - t0) / 1000 - fillAt;
    if (t >= 0) {
      const k = Math.min(1, t / dur), e = 1 - (1 - k) ** 3, lv = show(Math.round(prog.xp0 + prog.total * e));
      if (lv < shown) shown = lv;                         // (down a level: the number changes, and that's all)
      if (lv > shown) {
        shown = lv; label.textContent = 'Level up!'; label.className = 'up';
        badge.classList.remove('up'); void badge.offsetWidth; badge.classList.add('up'); play('levelup');
      }
      if (k >= 1) return;
    }
    anim = requestAnimationFrame(tick);
  };
  anim = requestAnimationFrame(tick);
}
