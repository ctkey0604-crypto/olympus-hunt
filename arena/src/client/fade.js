// SCREEN TO SCREEN: a quick dip through dark between the lobby, a match and the results, so nothing jumps.
// dip(fn): darken (0.17 s), switch screens (fn), then brighten (0.34 s). reveal(): only the brightening, for a switch
// that couldn't wait (an online match starting when the server says so). Each screen's parts then slide into place
// by themselves (style.css: "screens arriving").

const $ = id => document.getElementById(id);
const IN = 170, OUT = 340;
let busy = false;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function dip(fn) {
  const v = $('veil');
  if (busy) return;                                   // (a second press while one is under way: ignored)
  if (!v || calm()) { fn(); return; }
  busy = true;
  v.hidden = false; v.className = ''; void v.offsetWidth; v.className = 'in';
  setTimeout(() => {
    try { fn(); } finally {
      v.className = 'out';
      setTimeout(() => { v.hidden = true; v.className = ''; busy = false; }, OUT);
    }
  }, IN);
}
export function reveal() {
  const v = $('veil');
  if (!v || busy || calm()) return;
  v.hidden = false; v.className = 'in now'; void v.offsetWidth; v.className = 'out';
  setTimeout(() => { if (!busy) { v.hidden = true; v.className = ''; } }, OUT);
}
export const dipping = () => busy;
