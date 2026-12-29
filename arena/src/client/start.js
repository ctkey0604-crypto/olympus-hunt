// THE START: InspiraPixel's name spells itself out, then the game's title over the lobby, waiting for a tap or a key.
// That first touch is also what lets phone browsers play sound. A tap while the name shows skips to the title.
// Shown once, when the page opens (not when you come back from a match).

import { drawWordmark } from './menus.js';
import { drawEmblem } from './lobby.js';
import { unlockAudio, play } from './audio.js';
import { ITCH, needFull, goFull } from './itch.js';

const $ = id => document.getElementById(id);
const IGNORE = new Set(['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'CapsLock', 'Escape', 'F5', 'F11', 'F12']);
const STUDIO_TIME = 1.9;                              // seconds the name shows before the title

// back: the page loaded again by itself (the Windows app got a newer game: news in itch.js), so it goes on where it was.
export function showStart(onStart, afterTitle, back) {
  const el = $('startScreen');
  if (!el) { if (onStart) onStart(); return; }
  if (back && back.at === 'lobby') { unlockAudio(); if (onStart) onStart(); if (afterTitle) afterTitle(); return; }
  const studio = el.querySelector('.ss-studio'), title = el.querySelector('.ss-title'), brand = $('ssBrand'), emb = $('ssEmblem');
  const touch = matchMedia('(pointer: coarse)').matches;
  const say = () => { $('ssTap').textContent = needFull() ? (touch ? 'Tap to play full screen' : 'Click to play full screen') : touch ? 'Tap to start' : 'Click or press a key to start'; };
  say();
  document.body.classList.add('starting');
  el.hidden = false;
  const tap = ITCH ? 'click' : 'pointerdown';         // (a browser only allows full screen from a finished tap)
  let phase = 'studio', t0 = performance.now(), raf = 0, done = false, last = 0;
  // whole-pixel sizes, so the pixel art stays crisp: the name about half the screen wide, the emblem a big square
  const fit = () => {
    const s = Math.max(2, Math.min(ITCH ? 18 : 8, Math.floor(Math.min(innerWidth * 0.5, ITCH ? 1200 : 520) / 68)));
    brand.dataset.s = s;
    const k = Math.max(3, Math.min(ITCH ? 20 : 8, Math.floor(Math.min(innerHeight * 0.15, innerWidth * 0.12) / 24)));
    emb.style.width = 24 * k + 'px'; emb.style.height = emb.height * k + 'px';
    say();
  };
  fit(); addEventListener('resize', fit);
  const tick = () => {
    if (done) return;
    const now = performance.now(); if (phase === 'studio') { if (!last) last = t0; if (now - last > 60) startedAt = t0 += now - last - 16; last = now; }   // (a slow moment while the game gets ready: the name waits, it doesn't skip letters)
    const t = (now - t0) / 1000;
    if (phase === 'studio') {
      drawWordmark(brand, +brand.dataset.s, Math.floor(t * 20) + 1, t > 0.8);
      if (t > STUDIO_TIME) { studio.classList.add('out'); if (t > STUDIO_TIME + 0.35) toTitle(); }
    } else drawEmblem(emb, t + 1);
    raf = requestAnimationFrame(tick);
  };
  const toTitle = () => {
    if (phase !== 'studio') return;
    phase = 'title'; t0 = performance.now();
    studio.hidden = true; title.hidden = false; el.classList.add('title');
  };
  let asked = false, no = 0;
  const go = async () => {
    if (phase === 'studio') { toTitle(); say(); return; }
    if (phase !== 'title' || asked) return;
    if (needFull()) {                                 // the itch.io version: into full screen first, then the title glides (at the screen's own size)
      asked = true; unlockAudio();
      const full = await goFull();
      fit();
      if (!full && ++no < 2) { asked = false; $('ssTap').textContent = touch ? 'Tap again to go full screen' : 'Click again to go full screen'; return; }   // (refused twice: on to the lobby, behind the screen that asks for it: itch.js)
    }
    phase = 'gone';
    unlockAudio(() => play('begin'));
    removeEventListener('keydown', onKey); el.removeEventListener(tap, go); removeEventListener('resize', fit);
    // The title glides up into its place in the lobby (the emblem with it) while the lobby fades in round it.
    const flew = fly(title.querySelector('h1'), document.querySelector('.lobby-brand .logo h1'), true) | fly(emb, $('emblem'), false);
    el.classList.add(flew ? 'leaving' : 'out');
    document.body.classList.remove('starting');
    if (flew) document.body.classList.add('flying');
    setTimeout(() => { done = true; cancelAnimationFrame(raf); el.hidden = true; document.body.classList.remove('flying'); }, flew ? 620 : 600);
    if (onStart) onStart();
    if (afterTitle) afterTitle();
  };
  const onKey = e => { if (!IGNORE.has(e.key) && !e.repeat) { e.preventDefault(); go(); } };
  el.addEventListener(tap, go);
  addEventListener('keydown', onKey);
  if (back && back.at === 'title') toTitle(); else if (back && back.at === 'studio') t0 -= Math.min(back.t || 0, STUDIO_TIME) * 1000;
  startedAt = t0;
  raf = requestAnimationFrame(tick);
}
let startedAt = 0;
// Where it is now, to come back to.
export const startPlace = () => (!starting() ? { at: 'lobby' } : $('startScreen').classList.contains('title') ? { at: 'title' } : { at: 'studio', t: (performance.now() - startedAt) / 1000 });
// Moves element a onto where element b is (same size and place), in 0.6 s. text: match the words' own width, not the
// boxes (a title's box can be narrower or wider than its words); otherwise line up the bottom middles (the emblems).
function fly(a, b, text) {
  if (!a || !b || !a.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const box = el => { if (!text) return el.getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
  const A = box(a), B = box(b), E = a.getBoundingClientRect();
  if (!A.width || !B.width) return false;
  const k = B.width / A.width, ax = A.left + A.width / 2, ay = text ? A.top + A.height / 2 : A.bottom, bx = B.left + B.width / 2, by = text ? B.top + B.height / 2 : B.bottom;
  a.style.transformOrigin = `${ax - E.left}px ${ay - E.top}px`;
  a.animate([{ transform: 'none' }, { transform: `translate(${bx - ax}px, ${by - ay}px) scale(${k})` }], { duration: 560, easing: 'cubic-bezier(.55,0,.25,1)', fill: 'forwards' });
  return true;
}
export const starting = () => document.body.classList.contains('starting');
