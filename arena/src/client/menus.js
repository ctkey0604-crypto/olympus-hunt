// MENUS: the title screen (sponsor, Playtest settings, how to play), the results after a match, and pause.
// Choices and records are kept in this browser only (localStorage), and the game works without them.

import { PLAYTEST } from '../shared/config.js';
import { SPONSORS, SPONSOR_IDS } from '../shared/data.js';
import { esc } from './hud.js';

const $ = id => document.getElementById(id);
const KEY = 'arena.settings.v1', REC = 'arena.records.v1';
const load = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off: fine */ } };

export const Settings = load(KEY, { sponsor: 'sparta', pt: {} });
export const Records = load(REC, { matches: 0, wins: 0, kills: 0, bestKills: 0, bestPlace: 0 });
export const saveSettings = () => save(KEY, Settings);
export function recordMatch(me, won) {
  Records.matches++; Records.kills += me.kills;
  if (won) Records.wins++;
  Records.bestKills = Math.max(Records.bestKills, me.kills);
  Records.bestPlace = Records.bestPlace ? Math.min(Records.bestPlace, me.place) : me.place;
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
  // tabs
  for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => {
    for (const o of document.querySelectorAll('.tabs button')) o.classList.toggle('on', o === b);
    for (const t of document.querySelectorAll('.tab')) t.hidden = t.id !== 'tab-' + b.dataset.tab;
  });
  // sponsors
  const sp = $('sponsors');
  sp.innerHTML = SPONSOR_IDS.map(id => { const s = SPONSORS[id]; return `<button type="button" class="sp" data-id="${id}" style="--c:${s.color}"><b style="color:${s.color}">${esc(s.name)}</b><span>${esc(s.bonus)}</span></button>`; }).join('');
  const mark = () => { for (const b of sp.children) b.classList.toggle('on', b.dataset.id === Settings.sponsor); };
  sp.addEventListener('click', e => { const b = e.target.closest('.sp'); if (!b) return; Settings.sponsor = b.dataset.id; saveSettings(); mark(); });
  mark();
  // playtest settings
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
    const k = b.parentElement.dataset.k; Settings.pt[k] = PLAYTEST[k].choices[+b.dataset.i]; saveSettings(); drawPt();
  });
  $('ptReset').addEventListener('click', () => { Settings.pt = {}; saveSettings(); drawPt(); });
  drawPt();
  $('playBtn').addEventListener('click', onPlay);
  showRecords();
}
export function showRecords() {
  const r = Records;
  $('records').textContent = r.matches ? `${r.matches} match${r.matches > 1 ? 'es' : ''} · ${r.wins} win${r.wins === 1 ? '' : 's'} · ${r.kills} kills · best ${r.bestKills} in one match` : 'Your first Games await.';
}

export function howtoHTML(touch) {
  const rows = touch ? [
    ['Move', 'Left thumb, anywhere on the left side'],
    ['Attack', 'Hold the red button to attack the nearest enemy. Drag it to aim yourself. A bow draws while held and shoots when you let go'],
    ['Dash', 'Dash button. You can’t be hurt mid-dash'],
    ['Open / take', 'The blue button that appears near chests and weapons. Hold it on a shipment crate'],
    ['Heal', 'Heal button (uses Elixir when badly hurt, otherwise Herbs)'],
    ['Swap', 'Swap button, or tap a weapon'],
    ['Shipment', 'Ship button, when you have the Favor'],
  ] : [
    ['Move', '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows'],
    ['Attack', 'Click (aims at the mouse), or <kbd>J</kbd> to auto-aim. Hold to keep swinging, or to draw a bow'],
    ['Dash', 'Right click, <kbd>Space</kbd>, <kbd>Shift</kbd> or <kbd>K</kbd>. You can’t be hurt mid-dash'],
    ['Open / take', '<kbd>E</kbd>. Hold it on a shipment crate'],
    ['Heal', '<kbd>H</kbd> or <kbd>C</kbd>'],
    ['Swap weapon', '<kbd>Q</kbd>, <kbd>L</kbd> or the mouse wheel'],
    ['Shipment', '<kbd>B</kbd> (costs Favor)'],
    ['Pause', '<kbd>Esc</kbd> · <kbd>M</kbd> mutes'],
  ];
  return rows.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('') +
    (touch ? '' : '') + `<p>Kills, chests and the crowned leader earn Favor. Spend it on a shipment: a blue beam shows everyone where it lands, so guard it. The fog closes in: stay inside the white circle. Bushes hide you until you attack.</p>`;
}

const STAT = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
export function showResults(m, me, opts) {
  const won = m.phase === 'over' && m.winner === me.team;
  const total = m.cfg.match.teamSize > 1 ? new Set(m.fighters.map(f => f.team)).size : m.fighters.length;
  const place = won ? 1 : me.place || '?';
  $('rPlace').textContent = '#' + place;
  $('rPlace').className = won ? 'win' : '';
  $('rTitle').textContent = won ? (m.cfg.match.teamSize > 1 ? 'Champions!' : 'Champion!') : me.alive ? 'Still standing' : 'Fallen';
  let sub = `${place === '?' ? '' : 'out of ' + total + (m.cfg.match.teamSize > 1 ? ' teams' : '')}`;
  if (!won && !me.alive) {
    const k = m.fighters.find(f => f.id === me.killedBy);
    const how = me.killedWith === 'fog' ? 'lost in the fog' : me.killedWith === 'strike' ? 'struck by a shipment’s lightning' : k ? `to ${k.name}${me.killedWith && me.killedWith !== 'fists' ? '’s ' + me.killedWith : '’s fists'}` : '';
    sub += how ? ' · ' + how : '';
  }
  $('rSub').textContent = sub;
  const acc = me.shots ? Math.round((me.hits / Math.max(1, me.shots)) * 100) + '%' : '-';
  const alive = (me.alive ? m.time : me.deathT) - m.cfg.match.countdown;
  $('rStats').innerHTML = STAT(me.kills, 'kills') + STAT(Math.round(me.dmgDealt), 'damage') + STAT(Math.round(me.dmgTaken), 'taken') +
    STAT(Math.floor(Math.max(0, alive) / 60) + ':' + String(Math.floor(Math.max(0, alive) % 60)).padStart(2, '0'), 'survived') +
    STAT(me.favorEarned, 'Favor earned') + STAT(me.chests, 'chests') + STAT(me.ships, 'shipments') + STAT(acc, 'bow accuracy');
  $('rWatch').hidden = !opts.canWatch;
  $('results').hidden = false;
}
