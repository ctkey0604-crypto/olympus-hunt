// ONLINE: keeping every player's copy of a match the same as the server's.
// The server runs the match (these same rules). About 20 times a second it sends what changed since last time, as a
// list of small edits; a player joining gets the whole match once (a keyframe), then the edits. Both ends use the
// functions here, so they agree on what is sent and how it's applied.
//
// What isn't sent: bot brains (fighter.bot), last tick's buttons (fighter.prev), caches (any key starting with "_"),
// the rules' event list (sent separately, as the "ev" of each update), and where things were last tick (px, py: each
// phone works those out itself, to smooth movement between updates). Numbers are rounded to 1/100: plenty for drawing.
// The map's tile grids are typed arrays; only the tiles that changed are sent.

const SKIP_TOP = new Set(['cfg', 'map', 'events']);
const SKIP_IN = new Set(['bot', 'prev', 'px', 'py']);
const GRIDS = ['tiles', 'sKind', 'sTeam', 'worn'];
const round = v => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v);
// cooldowns count down past zero forever; below zero they all mean "ready", so they're sent as 0 (and stop changing)
const COOL = new Set(['cd', 'rollCd', 'swapCd', 'shieldT', 'respawnT']);

// A plain copy of what's sent, rounded. Deep, so the server can keep it as "what everyone has now".
function copy(v, top) {
  if (v === null || typeof v !== 'object') return round(v);
  if (ArrayBuffer.isView(v)) return undefined;                        // (grids go separately)
  if (Array.isArray(v)) return v.map(x => copy(x));
  const o = {};
  for (const k of Object.keys(v)) {
    if (k[0] === '_' || (top ? SKIP_TOP.has(k) : SKIP_IN.has(k))) continue;
    const c = COOL.has(k) && typeof v[k] === 'number' ? Math.max(0, round(v[k])) : copy(v[k]);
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
// Which grid tiles changed since the copies in `seen` (kept by the server): { tiles: [i, v, i, v, ...], ... }.
export function gridEdits(m, seen) {
  const out = {};
  for (const g of GRIDS) {
    const cur = m.map[g]; if (!cur) continue;
    const old = seen[g];
    if (!old) { seen[g] = cur.slice(); continue; }
    let list = null;
    for (let i = 0; i < cur.length; i++) if (cur[i] !== old[i]) { (list || (list = [])).push(i, cur[i]); old[i] = cur[i]; }
    if (list) out[g] = list;
  }
  return out;
}
export function applyGrids(m, edits) {
  for (const [g, list] of Object.entries(edits || {})) { const a = m.map[g]; if (a) for (let i = 0; i < list.length; i += 2) a[list[i]] = list[i + 1]; }
}

// ---- buttons, from a player to the server ----
// Moving and aiming are "what's held now"; a tap (roll, swap, heal, ...) must never get lost between two sends, so taps
// are kept until sent; build requests queue up.
const TAPS = ['roll', 'swap', 'heal', 'call', 'fire', 'upgrade'];
export function mergeInput(acc, b) {
  const o = acc || { builds: [] };
  for (const [k, v] of Object.entries(b)) {
    if (k === 'ping') { if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) o.ping = { x: v.x, y: v.y }; continue; }   // kept until sent
    if (k === 'build') { if (v) o.builds.push(v); continue; }
    if (k === 'builds') { if (Array.isArray(v)) o.builds.push(...v.slice(0, 8)); continue; }   // (what a player sends: a few at most)
    if (TAPS.includes(k)) o[k] = o[k] || !!v; else o[k] = v;
  }
  return o;
}
// The server takes one tick's buttons out of what a player sent: taps once, one build request at a time.
export function takeInput(held) {
  if (!held) return null;
  const b = Object.assign({}, held);
  b.build = held.builds && held.builds.length ? held.builds.shift() : null;
  delete b.builds;
  for (const k of TAPS) held[k] = false;
  held.ping = null;
  return b;
}
