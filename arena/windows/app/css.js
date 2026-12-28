// THE MENUS' STYLE RULES (src/page/style.css, the same file the web version uses): read once, then worked out for each part of the page.
// Every size becomes a number of page pixels, or a small function when it depends on the box round it (a percentage).

import { color } from './color.js';

// ---- reading the sheet ----
export const Sheet = { rules: [], frames: new Map(), byId: new Map(), byClass: new Map(), byTag: new Map(), rest: [], names: new Set(), has: [], n: 0 };
const put = (m, k, v) => { let l = m.get(k); if (!l) m.set(k, l = []); l.push(v); };
export function splitTop(s, sep) { const o = []; let d = 0, q = '', at = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (d === 0 && (sep === ' ' ? /\s/.test(c) : c === sep)) { if (sep !== ' ' || i > at) o.push(s.slice(at, i).trim()); at = i + 1; } } const l = s.slice(at).trim(); if (l || sep !== ' ') o.push(l); return o; }
export function readDecls(text) {
  const out = []; for (const d of splitTop(text, ';')) { const i = d.indexOf(':'); if (i < 0) continue; let k = d.slice(0, i).trim(), v = d.slice(i + 1).trim(), imp = false; if (!k.startsWith('--')) k = k.toLowerCase(); if (/!important$/i.test(v)) { imp = true; v = v.replace(/\s*!important$/i, ''); } if (v) out.push([k, v, imp]); } return out;
}
export function readSheet(text, origin = 1) {
  text = text.replace(/\/\*[\s\S]*?\*\//g, ''); let i = 0;
  const block = () => { let d = 1, q = '', s = ++i; for (; i < text.length; i++) { const c = text[i]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '{') d++; else if (c === '}' && --d === 0) return text.slice(s, i++); } return text.slice(s); };
  const read = (src, media) => { const t0 = text, i0 = i; text = src; i = 0; while (i < text.length) { const b = text.indexOf('{', i); if (b < 0) break; let head = text.slice(i, b).trim(); const semi = head.lastIndexOf(';'); if (semi >= 0) head = head.slice(semi + 1).trim(); i = b; const body = block();
    if (head.startsWith('@media')) read(body, media ? [...media, head.slice(6).trim()] : [head.slice(6).trim()]);
    else if (head.startsWith('@keyframes')) { const F = []; const t1 = text, i1 = i; text = body; i = 0; while (i < text.length) { const b2 = text.indexOf('{', i); if (b2 < 0) break; const at = text.slice(i, b2).trim(); i = b2; const D = readDecls(block()); for (const a of at.split(',')) { const p = a.trim() === 'from' ? 0 : a.trim() === 'to' ? 1 : parseFloat(a) / 100, had = F.find(f => f.at === p); if (had) had.d.push(...D); else F.push({ at: p, d: D }); } } text = t1; i = i1; Sheet.frames.set(head.slice(10).trim(), F.sort((a, b) => a.at - b.at)); }
    else if (head.startsWith('@')) continue;
    else { const decls = readDecls(body); if (decls.length) for (const sel of splitTop(head, ',')) addRule(sel, decls, media, origin); } } text = t0; i = i0; };
  read(text, null);
}
export function addRule(sel, decls, media, origin) {
  const pe = sel.match(/::?(before|after|placeholder|-webkit-scrollbar|marker|selection)$/); let pseudo = ''; if (pe) { pseudo = pe[1]; sel = sel.slice(0, pe.index) || '*'; if (/[\s>~+]$/.test(sel)) sel += '*'; }
  const C = selector(sel); if (!C) return; const r = { sel, C, spec: C.spec + (pseudo ? 1 : 0), n: Sheet.n++, decls, media, on: true, pseudo, origin }; Sheet.rules.push(r); const last = C.parts[C.parts.length - 1].c; const to = last.id ? put(Sheet.byId, last.id, r) : last.cls.length ? put(Sheet.byClass, last.cls[0], r) : last.tag ? put(Sheet.byTag, last.tag, r) : Sheet.rest.push(r);
  C.parts.forEach((p, i) => { if (i < C.parts.length - 1) named(p.c, Sheet.names); inner(p.c, i < C.parts.length - 1); }); return to;
}
const named = (c, set) => { if (c.id) set.add('#' + c.id); for (const k of c.cls) set.add('.' + k); for (const a of c.attrs) set.add('[' + a.name); for (const p of c.ps) { if (p.list) for (const L of p.list) for (const q of L.parts) named(q.c, set); else set.add(':' + p.name); } };
const inner = (c, up) => { for (const p of c.ps) if (p.name === 'has') { const set = new Set(); for (const L of p.list) for (const q of L.parts) named(q.c, set); Sheet.has.push({ c, set }); } else if (p.list && !up) for (const L of p.list) if (L.parts.length > 1) for (const q of L.parts) named(q.c, Sheet.names); };

// ---- selectors ----
const SELS = new Map();
export function selector(s) { let c = SELS.get(s); if (c === undefined) { c = compileSel(s); SELS.set(s, c); } return c; }
export const selectors = s => splitTop(s, ',').map(selector).filter(Boolean);
function compileSel(s) {
  const parts = []; let i = 0, join = null, spec = 0; s = s.trim(); if (/^[>~+]/.test(s)) { join = s[0]; s = s.slice(1).trim(); }
  while (i < s.length) {
    const c = { tag: '', id: '', cls: [], attrs: [], ps: [] }; let any = false;
    for (;;) { const r = s.slice(i); let m; if ((m = r.match(/^\*/))) any = true; else if ((m = r.match(/^#([\w-]+)/))) { c.id = m[1]; spec += 10000; } else if ((m = r.match(/^\.([\w-]+)/))) { c.cls.push(m[1]); spec += 100; } else if ((m = r.match(/^\[([\w-]+)(?:([~^$*|]?=)["']?([^"'\]]*)["']?)?\]/))) { c.attrs.push({ name: m[1], op: m[2], v: m[3] }); spec += 100; }
      else if ((m = r.match(/^:([\w-]+)/))) { const p = { name: m[1] }; if (r[m[0].length] === '(') { let d = 0, j = m[0].length; for (; j < r.length; j++) { if (r[j] === '(') d++; else if (r[j] === ')' && --d === 0) break; } const arg = r.slice(m[0].length + 1, j); m = [r.slice(0, j + 1)]; if (/^nth/.test(p.name)) { const t = arg.replace(/\s/g, ''), k = t === 'odd' ? ['', 2, 1] : t === 'even' ? ['', 2, 0] : t.includes('n') ? t.match(/^([+-]?\d*)n([+-]\d+)?$/) : ['', 0, t]; p.a = k[1] === '' || k[1] === '+' ? 1 : k[1] === '-' ? -1 : +k[1]; p.b = +(k[2] || 0); spec += 100; } else { p.list = selectors(arg); if (p.name !== 'where') spec += Math.max(0, ...p.list.map(l => l.spec)); } } else spec += 100; c.ps.push(p); }
      else if ((m = r.match(/^[a-zA-Z][\w-]*/)) && !any && !c.tag && !c.id && !c.cls.length) { c.tag = m[0].toLowerCase(); spec += 1; } else break; i += m[0].length; any = true; }
    if (!any) return null; parts.push({ c, join }); const m = s.slice(i).match(/^\s*([>~+])\s*|^\s+/); if (!m) { if (i < s.length) return null; break; } join = m[1] || ' '; i += m[0].length;
  } return { parts, spec };
}
const State = { hover: null, active: null, focus: null, keys: false }; export { State };
const within = (root, el) => { for (; el; el = el.parentElement) if (el === root) return true; return false; };
const elKids = p => (p ? p.kids.filter(k => k.tag) : []);
function one(c, el) {
  if (c.id && el.id !== c.id) return false; if (c.tag && el.tag !== c.tag) return false; for (const k of c.cls) if (!el.cls.has(k)) return false;
  for (const a of c.attrs) { const v = el.getAttribute(a.name); if (v === null) return false; if (a.op === '=' && v !== a.v) return false; if (a.op === '^=' && !v.startsWith(a.v)) return false; if (a.op === '*=' && !v.includes(a.v)) return false; if (a.op === '$=' && !v.endsWith(a.v)) return false; if (a.op === '~=' && !v.split(' ').includes(a.v)) return false; }
  for (const p of c.ps) if (!pseudoOk(p, el)) return false; return true;
}
function pseudoOk(p, el) {
  switch (p.name) {
    case 'not': return !p.list.some(l => matches(l, el)); case 'is': case 'where': return p.list.some(l => matches(l, el)); case 'has': return p.list.some(l => holds(l, el));
    case 'hover': return !!State.hover && within(el, State.hover); case 'active': return !!State.active && within(el, State.active) && !!State.hover && within(el, State.hover); case 'focus': return State.focus === el; case 'focus-visible': return State.focus === el && (State.keys || el.tag === 'input'); case 'focus-within': return !!State.focus && within(el, State.focus);
    case 'disabled': return el.hasAttribute('disabled'); case 'enabled': return !el.hasAttribute('disabled'); case 'checked': return !!el.checked; case 'empty': return !el.kids.some(k => k.tag || k.data); case 'root': return el.tag === 'html';
    case 'first-child': return elKids(el.parent)[0] === el; case 'last-child': { const k = elKids(el.parent); return k[k.length - 1] === el; } case 'only-child': return elKids(el.parent).length === 1;
    case 'nth-child': case 'nth-last-child': { const k = elKids(el.parent), i = k.indexOf(el), n = p.name === 'nth-child' ? i + 1 : k.length - i; return p.a === 0 ? n === p.b : (n - p.b) / p.a >= 0 && (n - p.b) % p.a === 0; } default: return false;
  }
}
const holds = (L, root) => { const deep = e => { for (const k of e.kids) if (k.tag) { if (matches(L, k, root)) return true; if (deep(k)) return true; } return false; }; return deep(root); };
export function matches(C, el, scope) {
  const P = C.parts; let i = P.length - 1; if (!one(P[i].c, el)) return false;
  const up = (i, el) => { if (i === 0) return !scope || !P[0].join || (P[0].join === '>' ? el.parent === scope : true); const j = P[i].join; if (j === '>') { const p = el.parentElement; return !!p && one(P[i - 1].c, p) && up(i - 1, p); } if (j === ' ') { for (let p = el.parentElement; p; p = p.parentElement) if (one(P[i - 1].c, p) && up(i - 1, p)) return true; return false; } const S = elKids(el.parent); let k = S.indexOf(el) - 1; if (j === '+') return k >= 0 && one(P[i - 1].c, S[k]) && up(i - 1, S[k]); for (; k >= 0; k--) if (one(P[i - 1].c, S[k]) && up(i - 1, S[k])) return true; return false; };
  return up(i, el);
}

// ---- which screen it is ----
export const Media = { w: 1280, h: 720, calm: false, full: true };
export function mediaOk(q) { return splitTop(q, ',').some(one => one.split(/\s+and\s+/).every(t => { t = t.trim().replace(/^only\s+/, ''); if (t === 'screen' || t === 'all') return true; const m = t.match(/^\(([\w-]+)\s*:\s*([^)]+)\)$/); if (!m) return false; const v = m[2].trim(), n = parseFloat(v); switch (m[1]) { case 'max-width': return Media.w <= n; case 'min-width': return Media.w >= n; case 'max-height': return Media.h <= n; case 'min-height': return Media.h >= n; case 'orientation': return v === (Media.h >= Media.w ? 'portrait' : 'landscape'); case 'pointer': return v === 'fine'; case 'any-pointer': return v === 'fine'; case 'hover': return v === 'hover'; case 'prefers-reduced-motion': return v === (Media.calm ? 'reduce' : 'no-preference'); case 'display-mode': return v === 'fullscreen' && Media.full; default: return false; } })); }
export const setMedia = () => { for (const r of Sheet.rules) r.on = !r.media || r.media.every(mediaOk); };

// ---- sizes: "calc(var(--top) + 42px)" to a number, or to a function of the box round it ----
const SUMS = new Map();
function sumOf(s) { let a = SUMS.get(s); if (a === undefined) { a = parseSum(s); SUMS.set(s, a); } return a; }
function parseSum(s) {
  let i = 0; const ws = () => { while (/\s/.test(s[i] || '')) i++; };
  const atom = () => { ws(); let m = s.slice(i).match(/^(calc|min|max|clamp|env)?\(/); if (m) { i += m[0].length; if (m[1] === 'env') { let d = 1; const at = i; while (d && i < s.length) { if (s[i] === '(') d++; else if (s[i] === ')') d--; i++; } const k = splitTop(s.slice(at, i - 1), ','); return k[1] ? parseSum(k[1]) : { k: 'n', v: 0, u: 'px' }; } const a = [add()]; ws(); while (s[i] === ',') { i++; a.push(add()); ws(); } if (s[i] !== ')') return null; i++; return !m[1] || m[1] === 'calc' ? a[0] : { k: m[1], a }; }
    m = s.slice(i).match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px|%|vh|vw|em|rem|svh|dvh|lvh|vmin|vmax|ch|deg|rad|turn|ms|s|fr)?/i); if (!m) return null; i += m[0].length; return { k: 'n', v: +m[1], u: (m[2] || '').toLowerCase() }; };
  const prod = () => { let a = atom(); for (;;) { ws(); const c = s[i]; if (c !== '*' && c !== '/') return a; i++; const b = atom(); a = { k: c, a, b }; } };
  const add = () => { let a = prod(); for (;;) { ws(); const c = s[i]; if ((c !== '+' && c !== '-') || !a) return a; i++; const b = prod(); a = { k: c, a, b }; } };
  const r = add(); ws(); if (i < s.length || !r) return null; const pct = n => !!n && (n.k === 'n' ? n.u === '%' : Array.isArray(n.a) ? n.a.some(pct) : pct(n.a) || pct(n.b)); const bad = n => !n || (n.k !== 'n' && (Array.isArray(n.a) ? n.a.some(bad) : bad(n.a) || bad(n.b))); if (bad(r)) return null; r.pct = pct(r); return r;
}
function sum(n, c, base) {
  switch (n.k) { case 'n': switch (n.u) { case '': return n.v; case 'px': return n.v * c.z; case '%': return n.v * base / 100; case 'em': return n.v * c.em; case 'rem': return n.v * 16 * c.z; case 'vh': case 'svh': case 'dvh': case 'lvh': return n.v * Media.h / 100 * c.z; case 'vw': return n.v * Media.w / 100 * c.z; case 'vmin': return n.v * Math.min(Media.w, Media.h) / 100 * c.z; case 'vmax': return n.v * Math.max(Media.w, Media.h) / 100 * c.z; case 'ch': return n.v * c.em * 0.55; default: return n.v; }
    case '+': return sum(n.a, c, base) + sum(n.b, c, base); case '-': return sum(n.a, c, base) - sum(n.b, c, base); case '*': return sum(n.a, c, base) * sum(n.b, c, base); case '/': return sum(n.a, c, base) / sum(n.b, c, base);
    case 'min': return Math.min(...n.a.map(x => sum(x, c, base))); case 'max': return Math.max(...n.a.map(x => sum(x, c, base))); case 'clamp': return Math.max(sum(n.a[0], c, base), Math.min(sum(n.a[1], c, base), sum(n.a[2], c, base))); default: return 0; }
}
// c: { em, z }. Back: a number, a function of the box round it, or null (auto, none, or not a size)
export function len(s, c) { const n = sumOf(s); if (!n) return null; if (n.pct) { const k = { em: c.em, z: c.z }; return base => sum(n, k, base); } return sum(n, c, 0); }
export const num = s => { const n = sumOf(s); return n ? sum(n, { em: 16, z: 1 }, 1) : NaN; };
export const seconds = s => { const m = /^([\d.+-]+)(ms|s)$/.exec(s); return m ? +m[1] * (m[2] === 'ms' ? 0.001 : 1) : 0; };

// ---- one short rule for several ("margin: 0 auto") to one each ----
const SIDES = ['top', 'right', 'bottom', 'left'], four = (v, f) => { const p = splitTop(v, ' '); return SIDES.map((s, i) => [f(s), p[i] ?? p[i - 2] ?? p[0]]); };
const LONG = new Map();
export function longhands(k, v) { const key = k + ':' + v; let r = LONG.get(key); if (r) return r; if (LONG.size > 8000) LONG.clear(); r = expand(k, v); LONG.set(key, r); return r; }
const STYLES = /^(none|solid|dashed|dotted|double|outset|inset)$/;
function border(v) { let w = 'medium', s = 'none', c = 'currentcolor'; for (const p of splitTop(v, ' ')) if (STYLES.test(p)) s = p; else if (/^[\d.]|^calc|^(thin|medium|thick)$/.test(p)) w = p; else c = p; return [w === 'thin' ? '1px' : w === 'medium' ? '3px' : w === 'thick' ? '5px' : w, s, c]; }
function expand(k, v) {
  switch (k) {
    case 'margin': return four(v, s => 'margin-' + s); case 'padding': return four(v, s => 'padding-' + s); case 'inset': return four(v, s => s);
    case 'border': { const [w, s, c] = border(v); return SIDES.flatMap(d => [[`border-${d}-width`, s === 'none' ? '0' : w], [`border-${d}-style`, s], [`border-${d}-color`, c]]); }
    case 'border-top': case 'border-right': case 'border-bottom': case 'border-left': { const [w, s, c] = border(v); return [[k + '-width', s === 'none' ? '0' : w], [k + '-style', s], [k + '-color', c]]; }
    case 'border-width': return four(v, s => `border-${s}-width`); case 'border-style': return four(v, s => `border-${s}-style`); case 'border-color': return four(v, s => `border-${s}-color`);
    case 'border-radius': { const p = splitTop(v.split('/')[0], ' '); return ['top-left', 'top-right', 'bottom-right', 'bottom-left'].map((s, i) => [`border-${s}-radius`, p[i] ?? p[i - 2] ?? p[0]]); }
    case 'outline': { const [w, s, c] = border(v); return [['outline-width', s === 'none' ? '0' : w], ['outline-color', c]]; }
    case 'gap': case 'grid-gap': { const p = splitTop(v, ' '); return [['row-gap', p[0]], ['column-gap', p[1] ?? p[0]]]; }
    case 'overflow': { const p = splitTop(v, ' '); return [['overflow-x', p[0]], ['overflow-y', p[1] ?? p[0]]]; }
    case 'place-items': { const p = splitTop(v, ' '); return [['align-items', p[0]], ['justify-items', p[1] ?? p[0]]]; } case 'place-content': { const p = splitTop(v, ' '); return [['align-content', p[0]], ['justify-content', p[1] ?? p[0]]]; } case 'place-self': { const p = splitTop(v, ' '); return [['align-self', p[0]], ['justify-self', p[1] ?? p[0]]]; }
    case 'flex': { if (v === 'none') return [['flex-grow', '0'], ['flex-shrink', '0'], ['flex-basis', 'auto']]; if (v === 'auto') return [['flex-grow', '1'], ['flex-shrink', '1'], ['flex-basis', 'auto']]; if (v === 'initial') return [['flex-grow', '0'], ['flex-shrink', '1'], ['flex-basis', 'auto']]; const p = splitTop(v, ' '), n = p.filter(x => /^[\d.]+$/.test(x)), b = p.find(x => !/^[\d.]+$/.test(x)); return [['flex-grow', n[0] ?? '1'], ['flex-shrink', n[1] ?? '1'], ['flex-basis', b ?? '0%']]; }
    case 'flex-flow': return splitTop(v, ' ').map(p => [/wrap/.test(p) ? 'flex-wrap' : 'flex-direction', p]);
    case 'grid-area': { const p = v.split('/').map(x => x.trim()); return p.length === 1 && !/\d/.test(p[0]) ? [] : [['grid-row', p[0] + (p[2] ? ' / ' + p[2] : '')], ['grid-column', (p[1] ?? 'auto') + (p[3] ? ' / ' + p[3] : '')]]; }
    case 'background': { if (v === 'none') return [['background-color', 'transparent'], ['background-image', 'none']]; const L = splitTop(v, ','), last = splitTop(L[L.length - 1], ' '); let col = 'transparent'; const c = last.find(p => color(p)); if (c) { col = c; L[L.length - 1] = last.filter(p => p !== c).join(' '); } const im = L.filter(Boolean); return [['background-color', col], ['background-image', im.length && im.some(x => /\(/.test(x)) ? im.join(',') : 'none']]; }
    case 'font': { if (v === 'inherit') return ['font-style', 'font-weight', 'font-size', 'line-height', 'font-family'].map(x => [x, 'inherit']); const m = v.match(/^((?:(?:normal|italic|oblique|bold|\d{3})\s+)*)(\S*?(?:\([^)]*(?:\([^)]*\)[^)]*)*\))?\S*?)(?:\s*\/\s*(\S+))?\s+(.+)$/); if (!m) return []; const pre = m[1].trim().split(/\s+/).filter(Boolean); return [['font-style', pre.includes('italic') ? 'italic' : 'normal'], ['font-weight', pre.find(x => /^(bold|\d{3})$/.test(x)) || 'normal'], ['font-size', m[2]], ['line-height', m[3] || 'normal'], ['font-family', m[4]]]; }
    case 'text-decoration': { if (v === 'none') return [['text-decoration-line', 'none']]; const o = []; for (const p of splitTop(v, ' ')) if (/^(underline|line-through|overline)$/.test(p)) o.push(['text-decoration-line', p]); else if (/^(dashed|dotted|solid|wavy|double)$/.test(p)) o.push(['text-decoration-style', p]); else o.push(['text-decoration-color', p]); return o; }
    case 'list-style': case '-webkit-user-select': case '-webkit-tap-highlight-color': case '-webkit-touch-callout': case '-webkit-user-drag': case 'touch-action': case 'user-select': case 'will-change': case 'font-variant-ligatures': case 'color-scheme': case 'scrollbar-width': case 'overscroll-behavior': return [];
    case 'word-wrap': return [['overflow-wrap', v]]; case '-webkit-mask': return [['mask', v]]; case 'image-rendering': return v === 'crisp-edges' || v === 'pixelated' ? [[k, 'pixelated']] : [[k, 'auto']];
    default: return [[k, v]];
  }
}

// ---- what each part of the page looks like ----
export const KEEPS = new Set(['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'text-transform', 'white-space', 'visibility', 'cursor', 'pointer-events', 'text-shadow', 'overflow-wrap', 'image-rendering']);   // (passed on to what's inside)
const camel = {}; export const toCamel = k => camel[k] || (camel[k] = k.replace(/^-webkit-/, 'webkit-').replace(/-(\w)/g, (_, c) => c.toUpperCase()));
export const ROOT = { color: [0, 0, 0, 1], fontFamily: 'serif', fontSize: 16, fontWeight: 400, fontStyle: 'normal', lineHeight: 'normal', letterSpacing: 0, textAlign: 'start', textTransform: 'none', whiteSpace: 'normal', visibility: 'visible', cursor: 'auto', pointerEvents: 'auto', textShadow: null, overflowWrap: 'normal', imageRendering: 'auto', vars: {}, z: 1 };
const BARE = { display: 'inline', position: 'static', width: null, height: null, minWidth: null, minHeight: null, maxWidth: null, maxHeight: null, top: null, right: null, bottom: null, left: null, marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0, paddingTop: 0, paddingRight: 0, paddingBottom: 0, paddingLeft: 0, borderTopWidth: 0, borderRightWidth: 0, borderBottomWidth: 0, borderLeftWidth: 0, borderTopStyle: 'none', borderRightStyle: 'none', borderBottomStyle: 'none', borderLeftStyle: 'none', borderTopColor: null, borderRightColor: null, borderBottomColor: null, borderLeftColor: null,
  borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0, borderBottomLeftRadius: 0, boxSizing: 'content-box', backgroundColor: [0, 0, 0, 0], backgroundImage: null, boxShadow: null, opacity: 1, transform: null, translate: null, scale: null, rotate: null, transformOrigin: null, zIndex: null, overflowX: 'visible', overflowY: 'visible', textOverflow: 'clip', verticalAlign: 'baseline', flexDirection: 'row', flexWrap: 'nowrap', flexGrow: 0, flexShrink: 1, flexBasis: null, order: 0, justifyContent: 'normal', alignItems: 'normal', alignContent: 'normal', justifyItems: 'normal', alignSelf: 'auto', justifySelf: 'auto', rowGap: 0, columnGap: 0, gridTemplateColumns: null, gridTemplateRows: null, gridColumn: null, gridRow: null, gridAutoFlow: 'row', aspectRatio: null, objectFit: 'fill', filter: null, animation: null, transition: null, textDecorationLine: 'none', textDecorationStyle: 'solid', textDecorationColor: null, textDecorationThickness: null, textUnderlineOffset: null, outlineWidth: 0, outlineColor: null, outlineOffset: 0, content: null, animationDelay: null, animationPlayState: 'running', webkitLineClamp: null };
const SIZES = new Set(['width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight', 'top', 'right', 'bottom', 'left', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius', 'rowGap', 'columnGap', 'flexBasis', 'outlineWidth', 'outlineOffset', 'textDecorationThickness', 'textUnderlineOffset']);
const COLORS = new Set(['color', 'backgroundColor', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'outlineColor', 'textDecorationColor']), NUMBERS = new Set(['opacity', 'flexGrow', 'flexShrink', 'order', 'webkitLineClamp']);
const WORDS = { 'min-content': 'min', 'max-content': 'max', 'fit-content': 'fit' };
export const pair = s => splitTop(s, ' ');
function shadow(v, c, box) { if (v === 'none') return null; return splitTop(v, ',').map(s => { let inset = false, col = null; const n = []; for (const p of splitTop(s, ' ')) if (p === 'inset') inset = true; else { const l = /^[+-]?[\d.]|^calc|^min|^max|^clamp/.test(p) ? len(p, c) : null; if (l !== null) n.push(l); else col = color(p); } return { x: n[0] || 0, y: n[1] || 0, blur: n[2] || 0, grow: box ? n[3] || 0 : 0, col, inset }; }); }
export function moves(v, c) { if (v === 'none') return null; const o = []; for (const m of v.matchAll(/(\w+)\(((?:[^()]|\([^()]*(?:\([^()]*\)[^()]*)*\))*)\)/g)) { const a = splitTop(m[2], ',').map(x => x.trim()); const L = x => len(x, c) ?? 0, A = x => { const n = parseFloat(x); return /rad$/.test(x) ? n : /turn$/.test(x) ? n * 6.283185307 : n * 0.01745329252; }; switch (m[1]) { case 'translate': case 'translate3d': o.push(['t', L(a[0]), a[1] ? L(a[1]) : 0]); break; case 'translateX': o.push(['t', L(a[0]), 0]); break; case 'translateY': o.push(['t', 0, L(a[0])]); break; case 'scale': o.push(['s', num(a[0]), a[1] ? num(a[1]) : num(a[0])]); break; case 'scaleX': o.push(['s', num(a[0]), 1]); break; case 'scaleY': o.push(['s', 1, num(a[0])]); break; case 'rotate': case 'rotateZ': o.push(['r', A(a[0])]); break; default: } } return o; }
const fades = (v, c) => { if (v === 'none') return null; const o = []; for (const m of v.matchAll(/([\w-]+)\(((?:[^()]|\([^()]*\))*)\)/g)) o.push(m[1] === 'drop-shadow' ? ['drop', shadow(m[2], c)[0]] : [m[1], m[1] === 'blur' ? len(m[2], c) : /%$/.test(m[2]) ? parseFloat(m[2]) / 100 : num(m[2])]); return o; };
export function valueOf(p, v, c, up) {                       // p: the property's name here (camel), c: { em, z, parent: the style round it }
  if (SIZES.has(p)) { if (v in WORDS) return WORDS[v]; if (v === 'auto' || v === 'none' || v === 'normal') return p.startsWith('margin') ? 'auto' : p.endsWith('Gap') ? 0 : null; const l = len(v, c); return l === null && BARE[p] === 0 ? 0 : l; }
  if (COLORS.has(p)) return v.toLowerCase() === 'currentcolor' ? null : color(v);
  if (NUMBERS.has(p)) return +v;
  switch (p) {
    case 'zIndex': return v === 'auto' ? null : +v; case 'fontWeight': return v === 'normal' ? 400 : v === 'bold' || v === 'bolder' ? 700 : +v; case 'letterSpacing': return v === 'normal' ? 0 : len(v, c) || 0;
    case 'lineHeight': { if (v === 'normal') return 'normal'; if (/^[\d.]+$/.test(v)) return { k: +v }; const l = len(v, c); return typeof l === 'function' ? l(c.em) : l; }
    case 'boxShadow': return shadow(v, c, true); case 'textShadow': return shadow(v, c); case 'transform': return moves(v, c); case 'filter': return fades(v, c);
    case 'translate': { if (v === 'none') return null; const a = pair(v); return [len(a[0], c) ?? 0, a[1] ? len(a[1], c) ?? 0 : 0]; } case 'scale': { if (v === 'none') return null; const a = pair(v); return [num(a[0]), num(a[1] ?? a[0])]; } case 'rotate': return v === 'none' ? null : parseFloat(v) * 0.01745329252;
    case 'transformOrigin': { const at = (w, lo, hi) => (w === lo ? '0%' : w === hi ? '100%' : w === 'center' || w === undefined ? '50%' : w); let [a, b] = pair(v); if (a === 'top' || a === 'bottom' || b === 'left' || b === 'right') [a, b] = [b, a]; return [len(at(a, 'left', 'right'), c), len(at(b, 'top', 'bottom'), c)]; }
    case 'aspectRatio': { if (v === 'auto') return null; const a = v.replace('auto', '').split('/'); return +a[0] / +(a[1] || 1); } case 'backgroundImage': return v === 'none' ? null : v; case 'content': return v === 'none' || v === 'normal' ? null : v;
    case 'gridTemplateColumns': case 'gridTemplateRows': return v === 'none' ? null : v; case 'gridColumn': case 'gridRow': return v === 'auto' ? null : v; case 'verticalAlign': { const l = /^-?[\d.]/.test(v) ? len(v, c) : null; return typeof l === 'number' ? l : v; }
    case 'animation': case 'transition': return v === 'none' ? null : v; default: return v;
  }
}
const withVars = (v, vars, deep = 0) => { if (deep > 12) return ''; let i; while ((i = v.indexOf('var(')) >= 0) { let d = 0, j = i + 3; for (; j < v.length; j++) { if (v[j] === '(') d++; else if (v[j] === ')' && --d === 0) break; } const inside = v.slice(i + 4, j), c = splitTop(inside, ','), n = c[0]; let r = vars[n]; if (r === undefined) { if (c.length < 2) return null; r = inside.slice(inside.indexOf(',') + 1).trim(); } r = withVars(r, vars, deep + 1); if (r === null) return null; v = v.slice(0, i) + r + v.slice(j + 1); } return v; };
export { withVars };
export function rulesFor(el, pseudo) {
  const o = []; const look = l => { if (l) for (const r of l) if (r.on && r.pseudo === pseudo && matches(r.C, el)) o.push(r); }; if (el.id) look(Sheet.byId.get(el.id)); for (const k of el.cls) look(Sheet.byClass.get(k)); look(Sheet.byTag.get(el.tag)); look(Sheet.rest); return o.sort((a, b) => a.origin - b.origin || a.spec - b.spec || a.n - b.n);
}
export function compute(el, up, pseudo = '') {
  const rules = rulesFor(el, pseudo); if (pseudo && !rules.length) return null; const plain = new Map(), strong = new Map(), own = pseudo ? null : el.inline; let vars = up.vars, mine = null;
  const add = (k, v, imp) => { if (k[0] === '-' && k[1] === '-') { if (!mine) mine = {}; mine[k] = v; return; } (imp ? strong : plain).set(k, v); if (imp) { /* it wins over anything after it */ } };
  // (short names are opened up once their variables are filled in, in the order they were written)
  const list = []; for (const r of rules) for (const d of r.decls) list.push(d); if (own) for (const [k, v] of own) list.push([k, v.v, v.imp]);
  for (const [k, v] of list) if (k.startsWith('--')) add(k, v); if (mine) { vars = Object.assign(Object.create(null), up.vars, mine); for (const k in mine) { const v = withVars(mine[k], vars); vars[k] = v === null ? undefined : v; } }
  for (const [k, v0, imp] of list) { if (k.startsWith('--')) continue; const v = v0.includes('var(') ? withVars(v0, vars) : v0; if (v === null) continue; for (const [lk, lv] of longhands(k, v)) (imp ? strong : plain).set(lk, lv); }
  for (const [k, v] of strong) plain.set(k, v);
  const S = Object.assign({}, BARE, { color: up.color, fontFamily: up.fontFamily, fontSize: up.fontSize, fontWeight: up.fontWeight, fontStyle: up.fontStyle, lineHeight: up.lineHeight, letterSpacing: up.letterSpacing, textAlign: up.textAlign, textTransform: up.textTransform, whiteSpace: up.whiteSpace, visibility: up.visibility, cursor: up.cursor, pointerEvents: up.pointerEvents, textShadow: up.textShadow, overflowWrap: up.overflowWrap, imageRendering: up.imageRendering, vars, z: up.z });
  const zoom = plain.get('zoom'); if (zoom) { const k = /%$/.test(zoom) ? parseFloat(zoom) / 100 : parseFloat(zoom) || 1; S.z = up.z * k; if (k !== 1) { S.fontSize *= k; if (typeof S.lineHeight === 'number') S.lineHeight *= k; S.letterSpacing *= k; if (S.textShadow) S.textShadow = S.textShadow.map(t => ({ ...t, x: t.x * k, y: t.y * k, blur: t.blur * k })); } } S.zoom = zoom || '1';
  const fs = plain.get('font-size'); if (fs && fs !== 'inherit') { const w = { small: 13, medium: 16, large: 18, smaller: 0, larger: 0 }[fs]; if (w) S.fontSize = w * S.z; else { const l = len(fs, { em: up.fontSize * (zoom ? S.z / up.z : 1), z: S.z }); if (l !== null) S.fontSize = typeof l === 'function' ? l(up.fontSize) : l; } }
  const c = { em: S.fontSize, z: S.z };
  for (const [k, v] of plain) { if (k === 'font-size' || k === 'zoom') continue; const p = toCamel(k); if (v === 'inherit') { S[p] = up[p] ?? S[p]; continue; } if (v === 'initial' || v === 'unset') { S[p] = p in ROOT ? (v === 'unset' ? up[p] : ROOT[p]) : BARE[p]; continue; } if (!(p in BARE) && !(p in ROOT)) continue; const r = valueOf(p, v, c); S[p] = r === null && p === 'color' ? up.color : r; }
  S.raw = plain; return S;
}
