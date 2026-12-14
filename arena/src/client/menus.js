// MENUS: the title screen (Playtest settings, how to play), the results after a match, and pause.
// Choices and records are kept in this browser only (localStorage), and the game works without them.

import { PLAYTEST } from '../shared/config.js';
import { TEAMS } from '../shared/data.js';
import { esc } from './hud.js';

const $ = id => document.getElementById(id);
const KEY = 'arena.settings.v2', REC = 'arena.records.v2';
const load = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off: fine */ } };

export const Settings = load(KEY, { pt: {}, pick: 'sword', look: null, name: '' });
export const Records = load(REC, { matches: 0, wins: 0, kills: 0, bestKills: 0, built: 0 });
export const saveSettings = () => save(KEY, Settings);
export function recordMatch(me, won) {
  Records.matches++; Records.kills += me.kills; Records.built += me.built;
  if (won) Records.wins++;
  Records.bestKills = Math.max(Records.bestKills, me.kills);
  save(REC, Records);
}

// The Inspirapixel wordmark, from the same pixel letters as the Olympus Hunt splash (the i's dots are gold pixels).
const GLYPH = {
  I: [0, ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###']], n: [2, ['#.##.', '##..#', '#...#', '#...#', '#...#']],
  s: [2, ['.####', '#....', '.###.', '....#', '####.']], p: [2, ['#.##.', '##..#', '#...#', '##..#', '#.##.', '#....', '#....']],
  i: [2, ['#', '#', '#', '#', '#']], r: [2, ['#.##', '##..', '#...', '#...', '#...']], a: [2, ['.###.', '....#', '.####', '#...#', '.####']],
  x: [2, ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']], e: [2, ['.###.', '#...#', '#####', '#....', '.###.']], l: [0, ['#', '#', '#', '#', '#', '#', '#']],
};
export function drawBrand() {
  const c = $('brand'), word = 'Inspirapixel', s = 2;
  let w = 0; for (const ch of word) w += GLYPH[ch][1][0].length + 1;
  c.width = (w - 1) * s; c.height = 9 * s + 4;
  const x = c.getContext('2d');
  let ox = 0;
  for (const ch of word) {
    const [top, rows] = GLYPH[ch];
    x.fillStyle = '#b9a78b';
    rows.forEach((r, j) => { for (let k = 0; k < r.length; k++) if (r[k] === '#') x.fillRect((ox + k) * s, (top + j + 1) * s, s, s); });
    if (ch === 'i') { x.fillStyle = '#ebc152'; x.fillRect(ox * s, 0, s, s); }
    ox += rows[0].length + 1;
  }
}

export function buildMenu(onPlay) {
  drawBrand();
  // The lobby's panels: Customize, Friends, Playtest, How to play. One at a time, over the right side.
  const TITLES = { locker: 'Customize', friends: 'Friends', playtest: 'Playtest', howto: 'How to play', settings: 'Settings' };
  const open = name => {
    const panel = $('lobbyPanel'), same = !panel.hidden && panel.dataset.open === name;
    panel.hidden = same; panel.dataset.open = same ? '' : name;
    $('panelTitle').textContent = TITLES[name] || '';
    for (const t of document.querySelectorAll('.lobby-panel .tab')) t.hidden = t.id !== 'tab-' + name;
    for (const b of document.querySelectorAll('.lobby-nav button')) b.classList.toggle('on', !same && b.dataset.panel === name);
    $('menu').classList.toggle('panel-open', !same);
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
  const r = Records;
  $('records').innerHTML = r.matches ? `<span><b>${r.matches}</b> match${r.matches > 1 ? 'es' : ''}</span><span><b>${r.wins}</b> win${r.wins === 1 ? '' : 's'}</span><span><b>${r.kills}</b> kills</span><span><b>${r.built}</b> built</span>` : 'Your first match awaits.';
}

export function howtoHTML(touch) {
  const rows = touch ? [
    ['Move', 'Left thumb, anywhere on the left side. Push all the way out to sprint'],
    ['Attack', 'Hold the red button to attack the nearest enemy. Drag it to aim yourself. A bow draws while held and shoots when you let go'],
    ['Roll', 'Roll button. Nothing can hurt you for the first part of a roll. Costs stamina'],
    ['Build', 'Build button, then pick a piece. The preview in front of you turns green where it fits; the red button places it. Hold it and walk to build a line'],
    ['Open / take', 'The blue button that appears near chests and weapons. Hold it on a shipment crate'],
    ['Heal · Swap · Fire', 'Their buttons. Fire throws a firebomb, which burns walls down'],
    ['Shipment', 'Ship button, when you have the coins'],
  ] : [
    ['Move', '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows · <kbd>Shift</kbd> sprint'],
    ['Attack', 'Click (aims at the mouse), or <kbd>J</kbd> to auto-aim. Hold to keep swinging, or to draw a bow'],
    ['Roll', '<kbd>Space</kbd>, right click or <kbd>K</kbd>. Nothing can hurt you for the first part of a roll. Costs stamina'],
    ['Build', '<kbd>B</kbd>, then <kbd>1</kbd>-<kbd>4</kbd> for a piece. Click to place, hold and drag for a line. Right click or <kbd>B</kbd> to stop'],
    ['Open / take', '<kbd>E</kbd>. Hold it on a shipment crate'],
    ['Heal · Swap', '<kbd>H</kbd> · <kbd>Q</kbd> or the mouse wheel'],
    ['Firebomb', '<kbd>G</kbd> throws one. It burns walls down'],
    ['Shipment', '<kbd>T</kbd> (costs coins)'],
    ['Pause', '<kbd>Esc</kbd> · <kbd>M</kbd> mutes'],
  ];
  return rows.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('') +
    `<p>Points win the match: 1 for a kill, a lot more for putting out an enemy Hearth. Your fort starts as four posts: for the first two minutes no Hearth can be hurt, so chop trees and build walls any shape you like. Build an armory for weapons (pick yours when you fall, or take one there); tap one of your pieces in build mode to upgrade or remove it. Weapons break when you fall. While your Hearth burns you come back next to it; if it's destroyed you come back at the camp behind the fort until it lights again.</p>`;
}

const STAT = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
export function showResults(m, me) {
  const won = m.winner === me.team, draw = m.winner === -2;
  $('rTitle').textContent = draw ? 'A draw' : won ? 'Victory!' : 'Defeat';
  $('rTitle').className = won ? 'win' : '';
  const order = m.teams.slice().sort((a, b) => b.score - a.score);
  $('rTeams').innerHTML = order.map(t => `<div class="${t.id === me.team ? 'you' : ''}" style="--c:${TEAMS[t.id].color}"><b>${t.score}</b><span>${esc(t.name)}${t.id === me.team ? ' (you)' : ''}</span></div>`).join('');
  $('rStats').innerHTML = STAT(me.kills, 'kills') + STAT(me.deaths, 'falls') + STAT(Math.round(me.dmgDealt), 'damage') + STAT(me.built, 'pieces built') +
    STAT(me.coinsEarned, 'coins earned') + STAT(me.chests, 'chests') + STAT(me.ships, 'shipments') + STAT(me.shots ? Math.round((me.hits / me.shots) * 100) + '%' : '-', 'bow accuracy');
  $('results').hidden = false;
}
