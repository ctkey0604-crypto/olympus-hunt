// WHICH KEY DOES WHAT. Two keys for each thing at most; Settings can change them, and every hint on the screen asks here what to say.

const PLAIN = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'], roll: ['Space', 'KeyK'], atk: ['KeyJ'], use: ['KeyE', 'KeyF'], swap: ['KeyQ', 'KeyL'], heal: ['KeyH', 'KeyC'],
  build: ['KeyB'], cast: ['KeyR'], fire: ['KeyG'], call: ['KeyT'], upgrade: ['KeyU'], board: ['Tab'], mute: ['KeyM'],
};
export const KEY_NAMES = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', sprint: 'Sprint', roll: 'Roll', atk: 'Attack without the mouse', use: 'Open, take, use', swap: 'Swap weapons', heal: 'Heal', build: 'Build', cast: 'Cast a spell', fire: 'Throw a firebomb', call: 'Call a shipment', upgrade: 'Upgrade a weapon', board: 'Scoreboard', mute: 'Sound on and off' };
const FIXED = new Set(['Escape', 'Enter', 'NumpadEnter', 'F11', 'F12', 'F5', 'MetaLeft', 'MetaRight', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus']);   // (pause, chat, full screen, and the numbers for weapons and pieces stay as they are)
const SAVED = 'arena.keys.v1', own = (() => { try { return JSON.parse(localStorage.getItem(SAVED) || '{}') || {}; } catch (e) { return {}; } })();
export const Keys = { by: {}, n: 0 };                        // by: a key's code -> what it does. n goes up when they change
function learn() { Keys.by = {}; for (const a in PLAIN) for (const c of keysOf(a)) if (!(c in Keys.by)) Keys.by[c] = a; Keys.n++; for (const el of typeof document === 'undefined' ? [] : document.querySelectorAll('[data-key]')) el.textContent = cap(el.dataset.key); }
export function keysOf(a) { const o = own[a]; return Array.isArray(o) && o.every(c => typeof c === 'string') ? o : PLAIN[a]; }
export const keyChanged = () => Object.keys(own).length > 0;
// Puts a key on something (place: 0 or 1). Whatever had it gives it up. Returns what lost it, or false when that key is taken for good.
export function setKey(a, place, code) {
  if (FIXED.has(code)) return false; let lost = null; for (const b in PLAIN) { const l = keysOf(b); if (!l.includes(code)) continue; if (b === a && l.indexOf(code) === place) return a; own[b] = l.filter(c => c !== code); if (b !== a) lost = b; }
  const l = keysOf(a).slice(); l[Math.min(place, l.length)] = code; own[a] = l; keep(); return lost || a;
}
export function plainKeys() { for (const k in own) delete own[k]; keep(); }
const keep = () => { try { if (Object.keys(own).length) localStorage.setItem(SAVED, JSON.stringify(own)); else localStorage.removeItem(SAVED); } catch (e) { /* storage off: for now only */ } learn(); };
const SAY = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'Tab', CapsLock: 'Caps', Backquote: '`', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backspace: 'Back', Delete: 'Del', Insert: 'Ins', PageUp: 'PgUp', PageDown: 'PgDn' };
export const capOf = c => (!c ? '–' : SAY[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '));
export const cap = a => capOf(keysOf(a)[0]);                 // what a hint says
learn();
