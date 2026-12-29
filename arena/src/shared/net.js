// ONLINE: keeping every player's copy of a match the same as the server's.
// The server runs the match (these same rules). About 20 times a second it sends what changed since last time, as a
// list of small edits; a player joining gets the whole match once (a keyframe), then the edits. Both ends use the
// functions here, so they agree on what is sent and how it's applied.
//
// What isn't sent: bot brains (fighter.bot), last tick's buttons (fighter.prev), caches (any key starting with "_"),
// the rules' event list (sent separately, as the "ev" of each update), and where things were last tick (px, py: each
// phone works those out itself, to smooth movement between updates). Numbers are rounded to 1/100: plenty for drawing.
// The map's tile grids are typed arrays; only the tiles that changed are sent.
// Of a bot, what only the rules on the server need (how fast it's getting up to speed, when it last got tired) isn't sent either: a seventh of all there was.

const SKIP_TOP = new Set(['cfg', 'map', 'events']);
const SKIP_IN = new Set(['bot', 'prev', 'px', 'py']);
const BOT_OWN = new Set(['wx', 'wy', 'staminaT']);         // (a person's own screen works their fighter out ahead, so a person's are sent: netplay.js)
const GRIDS = ['tiles', 'sKind', 'sTeam', 'worn', 'prop'];   // (prop: chests and landed supply crates)
const round = v => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v);
// cooldowns count down past zero forever; below zero they all mean "ready", so they're sent as 0 (and stop changing)
// (rollCd: a roll needs it a little past zero, so it stops there: combat.js)
const COOL = { cd: 0, rollCd: -0.1, swapCd: 0, shieldT: 0, respawnT: 0 };

// A plain copy of what's sent, rounded. Deep, so the server can keep it as "what everyone has now".
function copy(v, top) {
  if (v === null || typeof v !== 'object') return round(v);
  if (ArrayBuffer.isView(v)) return undefined;                        // (grids go separately)
  if (Array.isArray(v)) return v.map(x => copy(x));
  const o = {}, bot = v.ctrl === 'bot';
  for (const k of Object.keys(v)) {
    if (k[0] === '_' || (top ? SKIP_TOP.has(k) : SKIP_IN.has(k)) || (bot && BOT_OWN.has(k))) continue;
    const c = k in COOL && typeof v[k] === 'number' ? Math.max(COOL[k], round(v[k])) : copy(v[k]);
    if (c !== undefined) o[k] = c;
  }
  return o;
}
export const syncCopy = m => copy(m, true);

// Arrays whose items have ids (fighters, drops, loot, ...) are matched up by id, so a drop picked up from the middle of
// the list sends one small edit instead of the whole list again.
const keyed = a => a.length > 0 && a.every(x => x && typeof x === 'object' && !Array.isArray(x) && x.id !== undefined);

// The edits that turn a into b: [path, value] sets a value, [path] deletes it, [path, {k: v, ...}, 1] sets several
// plain values in one object at once (a fighter's x, y and aim: one short edit). A path step "#12" means "the item with
// id 12" in a keyed array.
export function diff(a, b, path = [], out = []) {
  if (a === b) return out;
  const ao = a !== null && typeof a === 'object', bo = b !== null && typeof b === 'object';
  if (ao && bo && Array.isArray(a) === Array.isArray(b)) {
    if (!Array.isArray(b)) {
      let flat = null;
      for (const k of Object.keys(b)) {
        const x = a[k], y = b[k];
        if (x === y) continue;
        if (!(k in a) || y === null || typeof y !== 'object' || x === null || typeof x !== 'object') (flat || (flat = {}))[k] = y;
        else diff(x, y, [...path, k], out);
      }
      if (flat) out.push([path, flat, 1]);
      for (const k of Object.keys(a)) if (!(k in b)) out.push([[...path, k]]);
      return out;
    }
    if ((keyed(a) || !a.length) && keyed(b)) {
      const byId = new Map(a.map(x => [x.id, x]));
      const ids = new Set();
      for (const x of b) { ids.add(x.id); const p = [...path, '#' + x.id]; if (byId.has(x.id)) diff(byId.get(x.id), x, p, out); else out.push([p, x]); }
      for (const x of a) if (!ids.has(x.id)) out.push([[...path, '#' + x.id]]);
      return out;
    }
    if (JSON.stringify(a) === JSON.stringify(b)) return out;
  }
  out.push([path, b]);
  return out;
}

// The same edits as diff(sent, syncCopy(live)), found in one walk with no copy of the whole match made first, and `sent` brought up to date on the way: what the server does twenty times a second (test/net_check.mjs holds the two against each other).
export const follow = (sent, live) => { const out = []; walk(sent, live, [], out, true); return out; };
const value = (k, v) => (k in COOL && typeof v === 'number' ? Math.max(COOL[k], round(v)) : v === null || typeof v !== 'object' ? round(v) : v);
function walk(a, live, path, out, top) {
  const bot = live.ctrl === 'bot'; let flat = null, n = 0;
  for (const k in live) {
    if (k[0] === '_' || (top ? SKIP_TOP.has(k) : SKIP_IN.has(k)) || (bot && BOT_OWN.has(k))) continue; const v = value(k, live[k]); if (v === undefined || (v !== null && typeof v === 'object' && ArrayBuffer.isView(v))) continue; n++;
    const x = a[k]; if (v === null || typeof v !== 'object') { if (x !== v || (x === undefined && !(k in a))) { a[k] = v; (flat || (flat = {}))[k] = v; } continue; }
    if (x === undefined || x === null || typeof x !== 'object') { a[k] = copy(v); (flat || (flat = {}))[k] = copy(v); continue; }
    if (Array.isArray(v) !== Array.isArray(x)) { a[k] = copy(v); out.push([[...path, k], copy(v)]); continue; }
    if (!Array.isArray(v)) { walk(x, v, [...path, k], out, false); continue; }
    if ((keyed(x) || !x.length) && keyed(v)) list(a, k, x, v, [...path, k], out); else if (!alike(x, v)) { a[k] = copy(v); out.push([[...path, k], copy(v)]); }
  }
  if (flat) out.push([path, flat, 1]);
  let had = 0; for (const k in a) { had++; if (had > n) break; } if (had > n) for (const k of Object.keys(a)) if (!(k in live) || live[k] === undefined || (bot && BOT_OWN.has(k))) { delete a[k]; out.push([[...path, k]]); }
}
function list(own, key, a, live, path, out) {
  const byId = new Map(); for (const x of a) byId.set(x.id, x); const next = [];
  for (const x of live) { const o = byId.get(x.id); if (o) { byId.delete(x.id); walk(o, x, [...path, '#' + x.id], out, false); next.push(o); } else { next.push(copy(x)); out.push([[...path, '#' + x.id], copy(x)]); } }
  for (const x of a) if (byId.has(x.id)) out.push([[...path, '#' + x.id]]); own[key] = next;
}
// (is a list without ids still the same, as it would be sent?)
function alike(a, v) {
  if (v === null || typeof v !== 'object') return a === round(v); if (a === null || typeof a !== 'object' || Array.isArray(a) !== Array.isArray(v)) return false;
  if (Array.isArray(v)) { if (a.length !== v.length) return false; for (let i = 0; i < v.length; i++) if (!alike(a[i], v[i])) return false; return true; }
  return JSON.stringify(a) === JSON.stringify(copy(v));
}

// Apply edits from diff() to an object (the player's copy of the match, or the server's record of it).
export function apply(root, ops) {
  for (const op of ops) {
    const path = op[0], del = op.length === 1, merge = op[2] === 1;
    if (!path.length && !merge) continue;
    let o = root;
    for (let i = 0; i < path.length - (merge ? 0 : 1); i++) {
      const s = path[i];
      let next = s[0] === '#' && Array.isArray(o) ? o.find(x => x.id === +s.slice(1)) : o[s];
      if (next === undefined || next === null) { next = /^#/.test(path[i + 1] || '') ? [] : {}; if (s[0] === '#') { next = { id: +s.slice(1) }; o.push(next); } else o[s] = next; }
      o = next;
    }
    if (merge) { Object.assign(o, op[1]); continue; }
    const last = path[path.length - 1];
    if (last[0] === '#' && Array.isArray(o)) {
      const id = +last.slice(1), i = o.findIndex(x => x.id === id);
      if (del) { if (i >= 0) o.splice(i, 1); }
      else if (i >= 0) o[i] = op[1]; else o.push(op[1]);
    } else if (del) delete o[last];
    else o[last] = op[1];
  }
  return root;
}

// ---- the map's grids ----
const b64 = arr => { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (str, Type) => { const s = atob(str), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Type(u.buffer); };
const TYPES = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array };

// The whole match for someone joining: everything, the map's grids packed as text.
export function keyframe(m) {
  const map = {};
  for (const [k, v] of Object.entries(m.map)) map[k] = ArrayBuffer.isView(v) ? { $t: v.constructor.name, d: b64(v) } : v;
  return { state: syncCopy(m), cfg: m.cfg, map };
}
// ...and back into a match object to draw.
export function fromKeyframe(k) {
  const map = {};
  for (const [key, v] of Object.entries(k.map)) map[key] = v && v.$t ? unb64(v.d, TYPES[v.$t]) : v;
  const m = Object.assign(k.state, { cfg: k.cfg, map, events: [] });
  for (const f of m.fighters) { f.px = f.x; f.py = f.y; f.prev = {}; }
  return m;
}
const WORDS = new WeakMap(), words = a => { let w = WORDS.get(a); if (!w) WORDS.set(a, w = a.byteOffset % 4 ? new Uint32Array(0) : new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2)); return w; };
// Which grid tiles changed since the copies in `seen` (kept by the server): { tiles: [i, v, i, v, ...], ... }.
export function gridEdits(m, seen) {
  const out = {};
  for (const g of GRIDS) {
    const cur = m.map[g]; if (!cur) continue;
    const old = seen[g];
    if (!old) { seen[g] = cur.slice(); continue; }
    let list = null; const A = words(cur), B = words(old), W = 4 / cur.BYTES_PER_ELEMENT;      // (four bytes at a glance: nearly nothing ever changes)
    for (let w = 0; w < A.length; w++) if (A[w] !== B[w]) for (let i = w * W; i < w * W + W; i++) if (cur[i] !== old[i]) { (list || (list = [])).push(i, cur[i]); old[i] = cur[i]; }
    for (let i = A.length * W; i < cur.length; i++) if (cur[i] !== old[i]) { (list || (list = [])).push(i, cur[i]); old[i] = cur[i]; }
    if (list) out[g] = list;
  }
  return out;
}
export function applyGrids(m, edits) {
  for (const [g, list] of Object.entries(edits || {})) { const a = m.map[g]; if (a) for (let i = 0; i < list.length; i += 2) a[list[i]] = list[i + 1]; }
}

// ---- buttons, from a player to the server ----
// A player sends their buttons 30 times a second, each packet for two ticks: what's held (moving, aiming) counts for
// both, a tap (roll, swap, heal, ...) or a build request for the first. Every tick has a number, and the server plays
// them in order, each one exactly once. So a player's own screen, which plays the same buttons with the same rules
// straight away (client/netplay.js), ends up where the server does, however unevenly the packets arrive.
const TAPS = ['roll', 'swap', 'heal', 'call', 'fire', 'upgrade', 'cast'];
export function ticksOf(i, s, n = 2) {
  const out = [], builds = Array.isArray(i.builds) ? i.builds.slice(0, 8) : [i.build || null];   // (builds: a page from before 0.9)
  for (let k = 0; k < n; k++) {
    const b = Object.assign({}, i, { build: builds[k] || null });
    delete b.builds;
    if (k) for (const t of TAPS) b[t] = false;
    out.push({ i: b, s: s - (n - 1 - k) });
  }
  return out;
}
// One person's buttons on the server: a queue of ticks.
//   Late (a wobbly connection): their fighter waits, up to WAIT ticks, and then catches up, up to 3 ticks at a time. Nothing
//   is guessed, so nothing gets pulled back. (bank: the ticks they are owed; nobody can play faster than the clock.)
//   Later than that: the last buttons they held carry on, for a second, then they stand still.
//   More waiting than they're owed: the oldest are skipped (build requests are kept), so old buttons don't pile up.
const WAIT = 15, HOLD = 75, SPARE = 3;
export const newLine = () => ({ q: [], held: null, seq: undefined, top: -1, bank: 0, quiet: 0, late: [], low: 9, n: 0 });
export function pushInput(L, msg) {
  const s = Number.isFinite(msg.s) ? msg.s : undefined;
  if (s !== undefined) { if (s <= L.top) return; L.top = s; }   // (they come over a second line too on an uneven connection: the first copy counts)
  for (const t of ticksOf(msg.i, s === undefined ? NaN : s, msg.n === 1 ? 1 : 2)) L.q.push(t);
  while (L.q.length > 240) skip(L);
}
function skip(L) { const t = L.q.shift(); if (t.i.build && L.late.length < 8) L.late.push(t.i.build); if (t.s === t.s) L.seq = t.s; L.held = t.i; }
// The buttons to play this tick: none (waiting for them), one, or a few (catching up).
export function takeInputs(L) {
  L.bank = Math.min(WAIT, L.bank + 1);
  if (!L.q.length) {
    if (++L.quiet <= WAIT || !L.held) return [];
    L.bank = Math.max(0, L.bank - 1);
    const h = Object.assign({}, L.held, { build: L.late.shift() || null });
    for (const t of TAPS) h[t] = false;
    if (L.quiet > HOLD) { h.mx = h.my = 0; h.atk = h.use = h.sprint = false; }
    return [h];
  }
  L.quiet = 0;
  while (L.q.length > L.bank + SPARE) skip(L);
  const out = [];
  while (out.length < 3 && L.bank >= 1 && L.q.length) {
    const t = L.q.shift(); L.bank--;
    if (t.s === t.s) L.seq = t.s;
    if (!t.i.build && L.late.length) t.i.build = L.late.shift();
    L.held = t.i; out.push(t.i);
  }
  // Always a tick or more left over, for a whole second: one extra now, so their buttons aren't always that late.
  L.low = Math.min(L.low, L.q.length);
  if (++L.n >= 60) { if (L.low > 0) L.bank++; L.low = 9; L.n = 0; }
  return out;
}
// Fallen (or not playing yet): nothing to play in order, only the latest matters.
export function lastInput(L) { while (L.q.length) skip(L); L.late.length = 0; L.quiet = 0; return L.held; }
