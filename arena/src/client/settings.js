// SETTINGS: one screen, opened from the lobby or from the pause menu. Every choice takes effect at once and is kept on this device.
// What only the Windows game has (its graphics, its window, how fast it draws) shows only there: `box` says what there is to set.

import { Settings, saveSettings, Dev } from './menus.js';
import { volume, setVolume, isMuted, setMuted, play } from './audio.js';
import { isMusicOn, setMusic } from './music.js';
import { esc } from './hud.js';
import { Keys, KEY_NAMES, keysOf, capOf, setKey, plainKeys, keyChanged } from './keys.js';
import { chatMode, setChatMode } from './chatbox.js';
import { guideOn, resetGuide } from './guide.js';
import { Acct, Net } from './online.js';
import { Cloud, cloudLine } from './cloud.js';
import { HOME, ITCH } from './itch.js';

const $ = id => document.getElementById(id);
const S = { tab: '', box: {}, ask: null, sure: false, note: '' };
export const settingsOpen = () => !$('setBox').hidden;
const TABS = [['graphics', 'Graphics'], ['sound', 'Sound'], ['controls', 'Controls'], ['game', 'Game'], ['account', 'Account'], ['about', 'About']];
const row = (name, inside, note = '') => `<div class="sline"><span>${name}${note ? `<small>${note}</small>` : ''}</span><div>${inside}</div></div>`;
const pick = (act, now, list) => `<div class="spick" role="radiogroup">${list.map(([v, n]) => `<button type="button" role="radio" aria-checked="${v === now}" class="${v === now ? 'on' : ''}" data-act="${act}" data-v="${v}">${n}</button>`).join('')}</div>`;
// A slider: act, where it is (0 to 100), and what it says beside it. stops: it goes from one to the next.
const slider = (act, at, says, stops = 0, label = '') => `<div class="slide" role="slider" tabindex="0" data-slide="${act}" data-stops="${stops}" aria-label="${label}" aria-valuemin="0" aria-valuemax="${stops || 100}" aria-valuenow="${stops ? Math.round(at / 100 * stops) : Math.round(at)}" aria-valuetext="${says}"><u></u><i style="width:${at}%"></i>${stops ? [...Array(stops + 1)].map((_, i) => `<s style="left:${i / stops * 100}%"></s>`).join('') : ''}<b style="left:${at}%"></b></div><output>${says}</output>`;
const FPS = [[0, 'Off'], [1, 'FPS'], [2, 'FPS and frame time']];
export const fpsMode = () => (Settings.fps !== undefined ? Settings.fps : ITCH || Settings.perf === false ? 0 : 1);

const PAGES = {
  graphics: () => {
    const g = S.box.gfx, w = S.box.window; let out = '';
    if (g) { const at = g.level(), L = g.steps[at]; out += row('Quality', slider('gfx', at / (g.steps.length - 1) * 100, L.name, g.steps.length - 1, 'Graphics quality')) + `<p class="snote">${esc(L.says)}</p>` + row('Choose for me', pick('auto', !!g.auto(), [[true, 'On'], [false, 'Off']]), 'Finds the best your PC runs smoothly'); }
    if (w) out += row('Screen', pick('full', w.isFull(), [[true, 'Full screen'], [false, 'Window']]), 'F11 switches too') + row('Frame rate', pick('cap', w.cap(), [[0, 'Match my screen'], [60, '60'], [120, '120'], [-1, 'No limit']]));
    out += row('Show', pick('fps', fpsMode(), FPS)); if (S.box.fullBtn) out += row('Screen', '<button type="button" class="word" data-act="web-full">Full screen</button>');
    return out + (g ? '' : '<p class="snote">The Windows game has its own graphics: moving light and shadows, weather, and a slider for how much of it you want.</p>');
  },
  sound: () => [['fx', 'Effects'], ['music', 'Music']].map(([k, n]) => { const on = k === 'fx' ? !isMuted() : isMusicOn(), v = on ? Math.round(volume(k) * 100) : 0; return row(n, slider(k, v, v ? v + '%' : 'Off', 0, n)); }).join(''),
  controls: () => { const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; if (touch) return '<p class="snote">On a touch screen: your left thumb walks, the big button attacks, and the rest sit round it. How to play has them all.</p>';
    return `<div class="keys">${Object.entries(KEY_NAMES).map(([a, n]) => `<div class="kline"><span>${n}</span>${[0, 1].map(i => { const c = keysOf(a)[i], w = S.ask && S.ask.a === a && S.ask.i === i; return `<button type="button" class="kcap${w ? ' wait' : ''}${c ? '' : ' none'}" data-act="key" data-a="${a}" data-i="${i}">${w ? 'Press a key' : capOf(c)}</button>`; }).join('')}</div>`).join('')}</div><p class="snote">${S.note || 'The mouse aims, a click attacks, right click rolls. Esc opens the menu, Enter chats, 1 to 0 pick a weapon or a piece.'}</p>${keyChanged() ? '<div class="sfoot"><button type="button" class="word" data-act="keys-plain">Back to the usual keys</button></div>' : ''}`; },
  game: () => row('Screen shake', pick('shake', Settings.shake !== false, [[true, 'On'], [false, 'Off']])) + (S.box.gfx ? row('Lightning flashes', pick('flash', Settings.flash !== false, [[true, 'On'], [false, 'Off']])) : '') + (navigator.vibrate && matchMedia('(pointer: coarse)').matches ? row('Vibration', pick('buzz', Settings.buzz !== false, [[true, 'On'], [false, 'Off']])) : '')
    + row('Chat from', pick('chat', chatMode(), [['on', 'Everyone'], ['team', 'My team'], ['off', 'Nobody']])) + row('Tutorial', guideOn() ? '<em>It’s on: your next match shows you</em>' : '<button type="button" class="word" data-act="guide">Show it again</button>') + row('Your look', '<button type="button" class="word" data-act="look">Start over</button>') + (Dev.on ? row('Playtest', '<button type="button" class="word" data-act="playtest">Back to normal</button>') : ''),
  account: () => (HOME || Net.ok === false ? '<p class="snote">There’s no connection right now, so accounts have to wait. Everything you earn is kept on this device.</p>' : row(Acct.name ? esc(Acct.name) : 'Not logged in', `<button type="button" class="word on" data-account="login">${Acct.name ? 'Email, log out' : 'Log in'}</button>`)) + `<p class="snote">${cloudLine()}</p>` + row('Saved data', `<button type="button" class="word danger${S.sure ? ' sure' : ''}" data-act="wipe">${S.sure ? (Acct.name ? 'Tap again: delete what’s on this device' : 'Tap again: delete your look, level and records') : 'Delete saved data'}</button>`) + (Acct.name ? '<p class="snote">That clears this device. Your account’s copy goes with Delete my online profile, in Friends.</p>' : ''),
  about: () => `<div class="sabout">${$('aboutTpl').innerHTML}</div>`,
};
export function drawSettings(quiet) {
  if (!settingsOpen() || (quiet && (S.ask || S.sure))) return; const g = !!S.box.gfx, w = Math.round(($('setBody').scrollTop || 0));
  $('setTabs').innerHTML = TABS.map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === S.tab}" class="${k === S.tab ? 'on' : ''}" data-tab="${k}">${k === 'graphics' && !g ? 'Display' : n}</button>`).join('');
  const had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.slide : ''; $('setBody').innerHTML = PAGES[S.tab](); $('setBody').scrollTop = w; if (had) { const el = $('setBody').querySelector(`[data-slide="${had}"]`); if (el) el.focus(); }
}
export function openSettings(tab) { S.tab = tab || S.tab || 'graphics'; S.ask = null; S.sure = false; S.note = ''; $('setBox').hidden = false; drawSettings(); $('setBody').scrollTop = 0; $('setX').focus(); $('setX').blur(); if (S.box.opened) S.box.opened(); }
export function closeSettings() { if (!settingsOpen()) return false; S.ask = null; $('setBox').hidden = true; if (S.box.closed) S.box.closed(); return true; }

const put = { fx: v => { if (v) setVolume('fx', v / 100); setMuted(!v); }, music: v => { if (v) setVolume('music', v / 100); setMusic(v > 0); }, gfx: (v, stop) => { S.box.gfx.set(stop, true); } };
// box: { gfx: { steps, level(), set(n, byHand), auto(), setAuto(on) }, window: { isFull(), full(on), cap(), setCap(n) }, fullBtn(), look(), playtest(), opened(), closed(), fps() }
export function initSettings(box) {
  S.box = box; const el = $('setBox'), body = $('setBody'); $('setX').addEventListener('click', () => { play('click', 0.5); closeSettings(); }); el.addEventListener('click', e => { if (e.target === el) closeSettings(); });
  $('setTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; S.tab = b.dataset.tab; S.ask = null; S.sure = false; S.note = ''; body.scrollTop = 0; play('click', 0.4); drawSettings(); });
  // sliders: press anywhere on one and drag; or the arrow keys
  let held = null; const to = (sl, x) => { const r = sl.getBoundingClientRect(), n = +sl.dataset.stops, k = Math.max(0, Math.min(1, (x - r.left) / r.width)), stop = n ? Math.round(k * n) : 0, v = n ? stop / n * 100 : Math.round(k * 20) * 5; if (sl.dataset.at === String(v)) return; sl.dataset.at = v; put[sl.dataset.slide](v, stop); show(sl, v); };
  const show = (sl, v) => { sl.querySelector('i').style.width = v + '%'; sl.querySelector('b').style.left = v + '%'; const g = S.box.gfx, says = sl.dataset.slide === 'gfx' ? g.steps[g.level()].name : v ? v + '%' : 'Off'; sl.nextElementSibling.textContent = says; if (sl.dataset.slide === 'gfx') { const n = body.querySelector('.snote'); if (n) n.textContent = g.steps[g.level()].says; } };
  body.addEventListener('pointerdown', e => { const sl = e.target.closest('.slide'); if (!sl) return; held = sl; sl.classList.add('held'); try { sl.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } to(sl, e.clientX); }); addEventListener('pointermove', e => { if (held) to(held, e.clientX); }); const drop = () => { if (!held) return; const k = held.dataset.slide; held.classList.remove('held'); held = null; if (k !== 'music') play('click', 0.6); drawSettings(); }; addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  body.addEventListener('keydown', e => { const sl = e.target.closest && e.target.closest('.slide'); if (!sl) return; const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = +sl.dataset.stops, now = +sl.getAttribute('aria-valuenow'), stop = Math.max(0, Math.min(n, now + d)), v = n ? stop / n * 100 : Math.max(0, Math.min(100, now + d * 5)); put[sl.dataset.slide](v, stop); drawSettings(); });
  addEventListener('keydown', e => {                       // choosing a key; Esc goes back
    if (!settingsOpen()) return; if (S.ask) { e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (e.code !== 'Escape') { const { a, i } = S.ask, r = setKey(a, i, e.code); if (r === false) { S.note = `${esc(capOf(e.code))} can’t be changed: the game needs it. Press another, or Esc.`; drawSettings(); return; } S.note = r !== a ? `${KEY_NAMES[r]} had that key, and has none there now.` : ''; play('click', 0.6); } S.ask = null; drawSettings(); return; }
    if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeSettings(); }
  }, true);
  body.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !b.dataset.act) return; const v = b.dataset.v, on = v === 'true'; let quiet = false;
    switch (b.dataset.act) {
      case 'auto': box.gfx.setAuto(on); break; case 'full': box.window.full(on); break; case 'cap': box.window.setCap(+v); break; case 'fps': Settings.fps = +v; saveSettings(); if (box.fps) box.fps(); break; case 'web-full': box.fullBtn(); break;
      case 'key': S.ask = { a: b.dataset.a, i: +b.dataset.i }; S.note = 'Esc keeps it as it was.'; break; case 'keys-plain': plainKeys(); S.note = ''; break;
      case 'shake': Settings.shake = on; saveSettings(); break; case 'flash': Settings.flash = on; saveSettings(); break; case 'buzz': Settings.buzz = on; saveSettings(); if (on) navigator.vibrate(25); break;
      case 'chat': setChatMode(v); break; case 'guide': resetGuide(); if (box.guide) box.guide(); break; case 'look': box.look(); break; case 'playtest': box.playtest(); break;
      case 'wipe': if (!S.sure) { S.sure = true; quiet = true; break; } Cloud.off = true; try { for (const k of [...Array(localStorage.length)].map((_, i) => localStorage.key(i))) if (k && k.startsWith('arena.') && k !== 'arena.itch.v1') localStorage.removeItem(k); } catch (err) { /* storage off: nothing saved */ } location.reload(); return;
      default: return;
    } if (!quiet) play('click', 0.5); drawSettings();
  });
}
