// THE MOUSE AND THE KEYBOARD, given to the page: what's under the pointer, clicks, typing in a box, going from button to button with Tab.
import { Doc, PageEvent, fire, press, restyle, again } from './page.js';
import { State } from './css.js';
import { under_, Ui } from './paint.js';
import { wide } from './type.js';
import { tall } from './type.js';
import { whereIs } from './paint.js';
import { clip } from './window.js';

const H = { x: -1, y: -1, down: null, buttons: 0, last: 0, typed: true }; export { H };
const chain = el => { const l = []; for (; el; el = el.parentElement) l.push(el); return l; };
function over(el) { const was = State.hover; if (was === el) return; const a = chain(was), b = chain(el); State.hover = el; for (const p of a) if (!b.includes(p)) { restyle(p, ':hover'); fire(p, new PageEvent('pointerleave', { with: ptrOf({}) })); } for (const p of b) if (!a.includes(p)) { restyle(p, ':hover'); fire(p, new PageEvent('pointerenter', { with: ptrOf({}) })); } }
const ptrOf = o => ({ clientX: H.x, clientY: H.y, x: H.x, y: H.y, pageX: H.x, pageY: H.y, pointerType: 'mouse', pointerId: 1, isPrimary: true, button: -1, buttons: H.buttons, detail: 0, pressure: H.buttons ? 0.5 : 0, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, getCoalescedEvents: () => [], ...o });
const at = () => Doc.caught || under_(H.x, H.y);
// (the page may have moved under a pointer that lies still)
export const lookUnder = () => { if (H.x >= 0) over(under_(H.x, H.y)); };
const canFocus = el => { for (let p = el; p; p = p.parentElement) if (!p.disabled && (/^(button|input|select|textarea|summary)$/.test(p.tag) || p.tag === 'a' && p.href || p.at.has('tabindex'))) return p; return null; };
const spotIn = (el, x) => { const M = whereIs(el), X = (x * 1 - M[4]) / M[0] - el.e.l + (el.off || 0), s = el.type === 'password' && !el.plain ? '•'.repeat(el._v.length) : el._v; let i = 0; while (i < s.length && (wide(s.slice(0, i), el.U) + wide(s.slice(0, i + 1), el.U)) / 2 < X) i++; return i; };
export function mouse(e) {
  const d = Ui.dpr; if (e.t === 'leave') { H.x = H.y = -1; over(null); fire(Doc.root, new PageEvent('pointerleave', { with: ptrOf({}) })); return; } if (e.x !== undefined) { H.x = e.x / d; H.y = e.y / d; } const mods = { shiftKey: !!e.shift, ctrlKey: !!e.ctrl, altKey: !!e.alt };
  if (e.t === 'move') { const t = at(); if (!Doc.caught) over(under_(H.x, H.y)); if (H.sel && H.sel.sel) { H.sel.sel[1] = spotIn(H.sel, H.x); Doc.needPaint = true; } fire(t, new PageEvent('pointermove', { bubbles: true, trusted: true, with: ptrOf(mods) })); return; }
  if (e.t === 'wheel') { const t = under_(H.x, H.y), ev = new PageEvent('wheel', { bubbles: true, trusted: true, with: ptrOf({ ...mods, deltaY: e.d, deltaX: 0, deltaMode: 0 }) }); if (fire(t, ev)) for (let p = t; p; p = p.parentElement) if (p.U && /auto|scroll/.test(p.U.overflowY) && p.fullH > p.H + 1) { const was = p._st; p.scrollTop = p._st + e.d * 0.8 * p.U.z; if (p._st !== was) break; } return; }
  if (e.t === 'down') { over(under_(H.x, H.y)); H.buttons |= 1 << e.b; const t = at(); H.down = t; H.downB = e.b; State.keys = false; if (e.b === 0) { State.active = t; for (const p of chain(t)) restyle(p, ':active'); } const now = performance.now(); H.many = H.many && now - H.last < 450 && H.many.el === t ? { el: t, n: H.many.n + 1 } : { el: t, n: 1 }; H.last = now;
    if (fire(t, new PageEvent('pointerdown', { bubbles: true, trusted: true, with: ptrOf({ ...mods, button: e.b }) })) && fire(t, new PageEvent('mousedown', { bubbles: true, trusted: true, with: ptrOf({ ...mods, button: e.b }) })) && e.b === 0) { const f = canFocus(t); if (f) { if (Doc.focus !== f) f.focus(); if (f.sel) { const i = spotIn(f, H.x); f.sel = H.many.n > 1 ? [0, f._v.length] : [i, i]; f.blink = Doc.time; H.sel = H.many.n > 1 ? null : f; Doc.needPaint = true; } } else if (Doc.focus) Doc.focus.blur(); } return; }
  if (e.t === 'up') { H.buttons &= ~(1 << e.b); const t = at(), dn = H.down; H.sel = null; if (e.b === 0 && State.active) { const a = State.active; State.active = null; for (const p of chain(a)) restyle(p, ':active'); } fire(t, new PageEvent('pointerup', { bubbles: true, trusted: true, with: ptrOf({ ...mods, button: e.b }) })); Doc.caught = null; if (e.b === 0 && dn && H.downB === 0) { const A = chain(dn), c = chain(under_(H.x, H.y)).find(p => A.includes(p)); if (c && !(c.closest('button') && c.closest('button').disabled)) press(c, ptrOf({ ...mods, button: 0, detail: H.many ? H.many.n : 1 })); } if (e.b === 2) fire(t, new PageEvent('contextmenu', { bubbles: true, trusted: true, with: ptrOf({ ...mods, button: 2 }) })); H.down = null; }
}
const type = (el, s) => { const [a, b] = [Math.min(...el.sel), Math.max(...el.sel)], most = el.maxLength, room = most > 0 ? most - (el._v.length - (b - a)) : 1e9; s = s.replace(/[\r\n\t]+/g, ' ').slice(0, Math.max(0, room)); if (el._was === undefined) el._was = el._v; el._v = el._v.slice(0, a) + s + el._v.slice(b); el.sel = [a + s.length, a + s.length]; el.blink = Doc.time; again(el); fire(el, new PageEvent('input', { bubbles: true, with: { data: s } })); };
const word = (s, i, d) => { i += d; while (i > 0 && i < s.length && !(/\s/.test(s[i - 1]) && /\S/.test(s[i]))) i += d; return Math.max(0, Math.min(s.length, i)); };
export function keyboard(e) {
  const mods = { shiftKey: e.shift, ctrlKey: e.ctrl, altKey: e.alt, metaKey: false }, t = Doc.focus || Doc.body; if (e.t === 'char') { if (H.typed && Doc.focus && Doc.focus.sel) type(Doc.focus, e.c); return; } State.keys = true;
  const ev = new PageEvent(e.t === 'key' ? 'keydown' : 'keyup', { bubbles: true, trusted: true, with: { key: e.key, code: e.code, repeat: !!e.rep, isComposing: false, ...mods } }), ok = fire(t, ev); if (e.t !== 'key') return; H.typed = ok; if (!ok) { e.no = true; return; } const el = Doc.focus;
  if (e.key === 'Tab') { const L = [...Doc.root.querySelectorAll('button,input,select,summary,a,[tabindex]')].filter(x => !x.disabled && x.tabIndex >= 0 && x.checkVisibility({ visibilityProperty: true }) && x.U.pointerEvents !== 'none'), i = L.indexOf(el), n = L[(i + (e.shift ? -1 : 1) + L.length) % L.length] || L[0]; if (n) n.focus(); e.no = true; return; }
  if (!el) return; if (!el.sel) { if ((e.key === 'Enter' || e.key === ' ') && !e.rep) { press(el, { clientX: 0, clientY: 0, detail: 0, pointerType: '' }); e.no = true; } return; }
  const v = el._v, [a, b] = el.sel, lo = Math.min(a, b), hi = Math.max(a, b), go = i => { el.sel = e.shift ? [a, i] : [i, i]; el.blink = Doc.time; Doc.needPaint = true; e.no = true; };
  switch (e.key) {
    case 'Enter': { e.no = true; const f = el.form; if (f) fire(f, new PageEvent('submit', { bubbles: true })); break; } case 'Backspace': e.no = true; if (lo === hi) { if (!lo) break; el.sel = [e.ctrl ? word(v, lo, -1) : lo - 1, lo]; } type(el, ''); break; case 'Delete': e.no = true; if (lo === hi) { if (hi >= v.length) break; el.sel = [lo, e.ctrl ? word(v, lo, 1) : lo + 1]; } type(el, ''); break;
    case 'ArrowLeft': go(!e.shift && lo !== hi ? lo : e.ctrl ? word(v, b, -1) : Math.max(0, b - 1)); break; case 'ArrowRight': go(!e.shift && lo !== hi ? hi : e.ctrl ? word(v, b, 1) : Math.min(v.length, b + 1)); break; case 'Home': case 'ArrowUp': go(0); break; case 'End': case 'ArrowDown': go(v.length); break;
    default: if (e.ctrl && !e.alt) { const k = e.code; if (k === 'KeyA') { el.sel = [0, v.length]; Doc.needPaint = true; e.no = true; } else if ((k === 'KeyC' || k === 'KeyX') && lo !== hi && el.type !== 'password') { clip.write(v.slice(lo, hi)); if (k === 'KeyX') type(el, ''); e.no = true; } else if (k === 'KeyV') { type(el, clip.read()); e.no = true; } }
  }
}
// The pointer's own picture, as the page asks for it ("url(...) 3 5, pointer")
export function pointerFor(W) { const el = State.hover, c = el && el.U ? el.U.cursor : 'auto', m = /url\(([^)]+)\)\s*([\d.]+)?\s*([\d.]+)?/.exec(c), k = Math.max(1, Math.round(Ui.dpr * (W.h / Ui.dpr > 1300 ? 1.5 : 1))); if (m) W.pointer(m[1], Doc.pics.get(m[1].replace(/["']/g, '')), +(m[2] || 0), +(m[3] || 0), k); else if (c === 'none') W.pointer('none', null, 0, 0, 1); }
