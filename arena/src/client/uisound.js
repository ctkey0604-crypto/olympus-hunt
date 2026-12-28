// WHAT THE MENUS SOUND LIKE: one place that listens for a press on any button and answers with a sound for what it does: a page opened or left, a choice made, something put on,
// something that's not yours yet. And, with a mouse, the lightest tap of wood as the pointer comes onto a button. (28 Dec, Connor: there was no sound going through the menus.)
// What a match's own buttons do (building, weapons) sounds elsewhere: main.js.

import { play } from './audio.js';

const MENUS = '#menu,#results,#pause,#setBox,#account,#mmBox,#inviteBox,#crateBox', PRESS = 'button,[data-panel],[role=button],[role=tab],select', SILENT = '#crTap,#pResume,#pcForm button';
const soundOf = b => {
  if (b.matches('.goback,#acSkip,#crKeep,#mmCancel,#inviteNo,#rMenu,[data-net=leave],[data-net=no],[data-net=remove]')) return ['menuBack', 0.8];
  if (b.matches('.locked')) return ['deny', 0.6];
  if (b.matches('.tile,#lkRandom,#crUse')) return ['menuWear', 0.8];
  if (b.matches('#playBtn,#rAgain,#inviteJoin,#rCrate')) return ['menuGo', 0.9];
  if (b.dataset.panel && b.id !== 'panelClose' || b.matches('[data-account],#pSettings,#pControls,[data-net=party],[data-net=join],[data-net=invite],[data-net=yes]')) return ['menuOpen', 0.8];
  return ['menuTick', 0.8];
};
export const UiSaid = { n: 0, name: '', over: 0 };             // (tests: the last sound, how many so far, and how many for the pointer)
export function uiSounds() {
  addEventListener('click', e => { const b = e.target.closest && e.target.closest(PRESS); if (!b || b.disabled || !b.closest(MENUS) || b.matches(SILENT)) return; const [name, vol] = soundOf(b); if (play(name, vol)) { UiSaid.n++; UiSaid.name = name; } }, true);
  let on = null, at = 0;
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || e.buttons) return; const b = e.target.closest ? e.target.closest(PRESS) : null; if (b === on) return; on = b;
    const now = performance.now(); if (!b || b.disabled || now - at < 45 || !b.closest(MENUS) || b.matches(SILENT)) return; at = now; if (play('menuOver', 0.5)) UiSaid.over++;
  }, { passive: true });
}
