// A LINE TO THE SERVER. In a browser: its own WebSocket, which reads and unpacks messages beside the page. The Windows program has one thread for everything: it draws a picture, then gives the internet one
// turn, and one message takes several. So it read slower than the server sends, at 60 pictures a second by a little, at 30 by half, and everything came later and later: a "ping" of 27000 on good internet
// (Connor, 31 Dec 2026). There the lines are held by a helper on another core (HF_NATIVE.helper, programs from 0.21 on), which hands over each message whole; all that have come are taken in one turn.
//   test/wire_check.mjs (needs the local server)
// (global: Node's own WebSocket asks for it the first time, and the program takes it away from helpers. A helper that can't open a line says so, and the page opens it itself, as before.)
const HOLDER = `globalThis.global = globalThis; const L = new Map(); onmessage = ({ data: o }) => {
  if (o.open) { let w; const say = (k, a, b) => postMessage({ id: o.id, k, a, b }); try { w = new WebSocket(o.open); } catch (e) { say('cannot'); return; } L.set(o.id, w);
    w.onopen = () => say('open'); w.onmessage = e => say('message', e.data); w.onerror = () => say('error'); w.onclose = e => { L.delete(o.id); say('close', e.code, e.reason); }; return; }
  const w = L.get(o.id); if (!w) return; if (o.text !== undefined) { if (w.readyState === 1) w.send(o.text); } else try { w.close(); } catch (e) { /* gone */ }
};`;
let holder = null, last = 0, no = false; const lines = new Map();
function itself(s) {
  no = true; let w; try { w = new WebSocket(s.url); } catch (e) { tell(s, 'close', 1006, ''); return; }
  s.own = w; w.onopen = () => tell(s, 'open'); w.onmessage = e => tell(s, 'message', e.data); w.onerror = () => tell(s, 'error'); w.onclose = e => tell(s, 'close', e.code, e.reason);
}
function tell(s, k, a, b) {
  if (k === 'cannot') { if (s.readyState === 0) itself(s); else tell(s, 'close', 1006, ''); return; }
  if (k === 'open') { if (s.readyState !== 0) return; s.readyState = 1; if (s.onopen) s.onopen({}); } else if (k === 'message') { if (s.readyState === 1 && s.onmessage) s.onmessage({ data: a }); } else if (k === 'error') { if (s.onerror) s.onerror({}); }
  else if (k === 'close') { lines.delete(s.id); s.readyState = 3; if (s.onclose) s.onclose({ code: a, reason: b }); }
}
export function openLine(url) {
  const N = globalThis.HF_NATIVE; if (no || !(N && N.helper)) return new WebSocket(url);
  if (!holder) { holder = N.helper(HOLDER); holder.onmessage = ({ data: o }) => { const s = lines.get(o.id); if (s) try { tell(s, o.k, o.a, o.b); } catch (e) { console.error(e); } }; holder.onerror = () => { holder = null; for (const s of [...lines.values()]) tell(s, s.readyState ? 'close' : 'cannot', 1006, ''); }; }      // (it broke: every open line counts as lost, and the next one starts a new helper)
  const id = ++last, h = holder, s = { id, url, own: null, readyState: 0, onopen: null, onmessage: null, onerror: null, onclose: null, send(text) { if (s.own) s.own.send(text); else h.postMessage({ id, text }); }, close() { if (s.readyState < 2) { s.readyState = 2; if (s.own) s.own.close(); else h.postMessage({ id }); } } };
  lines.set(id, s); h.postMessage({ id, open: String(url) }); return s;
}
